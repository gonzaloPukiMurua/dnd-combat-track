"use server";

import { prisma } from "@/lib/prisma";
import { currentVisit, dmAdventure, revalidateAdventure, type Result } from "@/lib/actions/internal/adventurePlay";
import { getRollCandidates } from "@/lib/actions/queries/adventures";
import { MAX_DC, parseClues } from "@/domain/adventure/structure";
import { exhaustionAfterFatigue, resolveRoll, revealError } from "@/domain/adventure/rolls";

// Fase B, tramo B4 (H13, H15) — en la aventura activa, el DM anota tiradas de
// las pruebas del bloque, el resultado de una deducción, revela pistas y pide
// salvaciones de CON por fatiga. Todo queda en el historial (AdventureAttempt).
// El bono sale de getRollCandidates (buildSheet), el mismo que ve el DM.

const MAX_NOTE = 500;

/** Aventura activa de este DM con su visita en curso, o el error para devolver. */
type ActiveAdventure = { campaignId: string; visit: { id: string; blockId: string; revealedClues: number } };

async function activeAdventure(adventureId: string): Promise<ActiveAdventure | { ok: false; error: string }> {
  const adv = await dmAdventure(adventureId);
  if ("ok" in adv) return adv;
  if (adv.status !== "ACTIVE") return { ok: false, error: "La aventura no está en juego" };
  const visit = await currentVisit(adventureId);
  if (!visit) return { ok: false, error: "La aventura no tiene bloque actual" };
  return { campaignId: adv.campaignId, visit };
}

/** Tirada de una prueba del bloque actual (H13): d20 del DM + bono del personaje, total editable. */
export async function recordCheckAttempt(
  adventureId: string,
  input: { checkId: string; templateId: string; roll: number; total?: number | null },
): Promise<Result> {
  const adv = await activeAdventure(adventureId);
  if ("ok" in adv) return adv;
  const check = await prisma.adventureCheck.findUnique({ where: { id: input.checkId } });
  if (!check || check.blockId !== adv.visit.blockId) return { ok: false, error: "Esa prueba no es del bloque actual" };
  const [candidate] = await getRollCandidates(adv.campaignId, [input.templateId]);
  if (!candidate) return { ok: false, error: "Ese personaje no es un jugador de la campaña" };

  const bonus = check.kind === "SKILL" ? candidate.skills[check.skill ?? ""] : candidate.saves[check.ability ?? ""];
  if (bonus === undefined) return { ok: false, error: "La prueba tiene una habilidad o característica desconocida" };
  const r = resolveRoll({ roll: input.roll, bonus, dc: check.dc, total: input.total });
  if (!r.ok) return r;

  await prisma.adventureAttempt.create({
    data: {
      adventureId, visitId: adv.visit.id, checkId: check.id, templateId: candidate.id,
      kind: "CHECK", roll: input.roll, bonus, total: r.total, dc: check.dc, success: r.success,
    },
  });
  revalidateAdventure(adv.campaignId, adventureId);
  return { ok: true };
}

/** Deducción (H13): quién dio la respuesta del grupo y si fue correcta. */
export async function recordDeduction(
  adventureId: string,
  input: { templateId: string; success: boolean; note?: string | null },
): Promise<Result> {
  const adv = await activeAdventure(adventureId);
  if ("ok" in adv) return adv;
  const block = await prisma.adventureBlock.findUnique({ where: { id: adv.visit.blockId }, select: { kind: true } });
  if (block?.kind !== "DEDUCTION") return { ok: false, error: "El bloque actual no es de deducción" };
  const [candidate] = await getRollCandidates(adv.campaignId, [input.templateId]);
  if (!candidate) return { ok: false, error: "Ese personaje no es un jugador de la campaña" };
  const note = input.note?.trim() || null;
  if (note && note.length > MAX_NOTE) return { ok: false, error: `La respuesta anotada tiene más de ${MAX_NOTE} caracteres` };

  await prisma.adventureAttempt.create({
    data: { adventureId, visitId: adv.visit.id, templateId: candidate.id, kind: "DEDUCTION", success: input.success === true, note },
  });
  revalidateAdventure(adv.campaignId, adventureId);
  return { ok: true };
}

/** Revela la siguiente pista del bloque actual, u oculta la última (§4.9). */
export async function revealClue(adventureId: string, step: 1 | -1): Promise<Result> {
  if (step !== 1 && step !== -1) return { ok: false, error: "Paso inválido" };
  const adv = await activeAdventure(adventureId);
  if ("ok" in adv) return adv;
  const block = await prisma.adventureBlock.findUnique({ where: { id: adv.visit.blockId }, select: { clues: true } });
  const error = revealError(adv.visit.revealedClues, parseClues(block?.clues ?? null).length, step);
  if (error) return { ok: false, error };
  // Condicionado al valor leído: dos clics seguidos no saltean una pista.
  const r = await prisma.adventureVisit.updateMany({
    where: { id: adv.visit.id, revealedClues: adv.visit.revealedClues },
    data:  { revealedClues: adv.visit.revealedClues + step },
  });
  if (r.count === 0) return { ok: false, error: "Las pistas cambiaron mientras tanto: recargá la página" };
  revalidateAdventure(adv.campaignId, adventureId);
  return { ok: true };
}

/**
 * Fatiga (H15): salvación de CON con una CD para los personajes que elija el
 * DM; quien falla sube un nivel de agotamiento. Si una tirada es inválida no se
 * guarda ninguna.
 */
export async function recordFatigue(
  adventureId: string,
  input: { dc: number; rolls: { templateId: string; roll: number; total?: number | null }[] },
): Promise<Result & { failed?: string[] }> {
  const adv = await activeAdventure(adventureId);
  if ("ok" in adv) return adv;
  if (!Number.isInteger(input.dc) || input.dc < 1 || input.dc > MAX_DC) return { ok: false, error: `La CD va de 1 a ${MAX_DC}` };
  if (input.rolls.length === 0) return { ok: false, error: "Anotá al menos una tirada" };
  const ids = input.rolls.map((r) => r.templateId);
  if (new Set(ids).size !== ids.length) return { ok: false, error: "Un personaje aparece dos veces" };

  const candidates = new Map((await getRollCandidates(adv.campaignId, ids)).map((c) => [c.id, c]));
  const results = [];
  for (const row of input.rolls) {
    const c = candidates.get(row.templateId);
    if (!c) return { ok: false, error: "Uno de los personajes no es un jugador de la campaña" };
    const bonus = c.saves.con;
    const r = resolveRoll({ roll: row.roll, bonus, dc: input.dc, total: row.total });
    if (!r.ok) return { ok: false, error: `${c.name}: ${r.error}` };
    results.push({ c, row, bonus, ...r });
  }

  await prisma.$transaction(
    results.flatMap(({ c, row, bonus, total, success }) => [
      prisma.adventureAttempt.create({
        data: {
          adventureId, visitId: adv.visit.id, templateId: c.id, kind: "FATIGUE",
          roll: row.roll, bonus, total, dc: input.dc, success,
          note: success ? null : `Agotamiento ${c.exhaustionLevel} → ${exhaustionAfterFatigue(c.exhaustionLevel, false)}`,
        },
      }),
      ...(success
        ? []
        : [prisma.characterTemplate.update({ where: { id: c.id }, data: { exhaustionLevel: exhaustionAfterFatigue(c.exhaustionLevel, false) } })]),
    ]),
  );
  revalidateAdventure(adv.campaignId, adventureId);
  return { ok: true, failed: results.filter((r) => !r.success).map((r) => r.c.name) };
}
