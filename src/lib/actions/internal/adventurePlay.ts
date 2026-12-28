import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireCampaignDmAction, UnauthorizedError } from "@/lib/auth/action-guards";
import { createCombatRecord } from "@/lib/actions/internal/combat-records";
import { addParticipant } from "@/lib/actions/combat";

// T17 — funciones de servidor que NO son Server Actions (sin "use server"):
// las comparten adventurePlay.ts (B2/B3/B5) y adventureRolls.ts (B4). Nada de acá
// se puede llamar desde el navegador.

/** `warning`: salió bien, pero hay algo que el DM tiene que saber (B5: no se pudo crear el combate). */
export type Result = { ok: true; warning?: string } | { ok: false; error: string };

export const STALE: Result = { ok: false, error: "La aventura cambió mientras tanto: recargá la página" };

/** Corre un guard y convierte "No autorizado" en el resultado para devolver. */
export async function unauthorizedToResult(run: () => Promise<unknown>): Promise<{ ok: false; error: string } | null> {
  try {
    await run();
    return null;
  } catch (err) {
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    throw err;
  }
}

/** Aventura de una campaña donde quien llama es DM, o el error para devolver. */
export async function dmAdventure(adventureId: string) {
  const adv = await prisma.adventure.findUnique({
    where:  { id: adventureId },
    select: { id: true, campaignId: true, status: true, startBlockId: true, currentBlockId: true },
  });
  if (!adv) return { ok: false, error: "Aventura no encontrada" } as const;
  const denied = await unauthorizedToResult(() => requireCampaignDmAction(adv.campaignId));
  if (denied) return denied;
  return adv;
}

/** La visita en curso: la última del historial (el bloque actual). */
export async function currentVisit(adventureId: string) {
  return prisma.adventureVisit.findFirst({
    where:   { adventureId },
    orderBy: { order: "desc" },
    select:  { id: true, blockId: true, revealedClues: true },
  });
}

/** Estado del combate de la visita en curso, si el bloque actual tiene uno (§4.10). */
export async function currentCombatStatus(adventureId: string) {
  const visit = await prisma.adventureVisit.findFirst({
    where:   { adventureId },
    orderBy: { order: "desc" },
    select:  { combat: { select: { status: true } } },
  });
  return visit?.combat?.status ?? null;
}

/**
 * B5 (D-18) — crea el combate de un bloque de combate: en preparación, con el
 * título del bloque y los enemigos no opcionales; queda enlazado a la visita.
 * Quien llama ya verificó que es DM de la campaña (addParticipant lo vuelve a
 * verificar). Si ya hay otro combate abierto en la campaña, no lo crea y lo
 * dice: el DM lo crea después desde la pantalla de juego.
 */
export async function startBlockCombat(visitId: string): Promise<{ ok: true; combatId: string } | { ok: false; error: string }> {
  const visit = await prisma.adventureVisit.findUnique({
    where:  { id: visitId },
    select: {
      combatId:  true,
      adventure: { select: { campaignId: true } },
      block:     {
        select: {
          kind: true, title: true,
          enemies: { where: { optional: false }, select: { monsterTemplateId: true, templateId: true, quantity: true } },
        },
      },
    },
  });
  if (!visit || visit.block.kind !== "COMBAT") return { ok: false, error: "El bloque actual no es de combate" };
  if (visit.combatId) return { ok: false, error: "Este bloque ya tiene su combate" };

  const open = await prisma.combat.findFirst({
    where:  { campaignId: visit.adventure.campaignId, status: { in: ["SETUP", "ACTIVE"] } },
    select: { id: true },
  });
  if (open) return { ok: false, error: "Ya hay un combate abierto en la campaña: cerralo y después creá el de este bloque" };

  const combat = await createCombatRecord(visit.adventure.campaignId, visit.block.title);
  await prisma.adventureVisit.update({ where: { id: visitId }, data: { combatId: combat.id } });

  try {
    for (const e of visit.block.enemies) {
      const fd = new FormData();
      fd.set("combatId", combat.id);
      if (e.monsterTemplateId) fd.set("monsterTemplateId", e.monsterTemplateId);
      else if (e.templateId) fd.set("templateId", e.templateId);
      else continue;
      fd.set("quantity", String(e.quantity));
      await addParticipant(fd);
    }
  } catch (err) {
    console.error("[startBlockCombat]", err);
    return { ok: false, error: "El combate se creó, pero no se pudieron agregar todos los enemigos: sumalos desde la preparación" };
  }
  return { ok: true, combatId: combat.id };
}

export function revalidateAdventure(campaignId: string, adventureId: string) {
  revalidatePath("/campaigns");
  revalidatePath(`/campaigns/${campaignId}`);
  revalidatePath(`/campaigns/${campaignId}/aventura`);
  revalidatePath(`/campaigns/${campaignId}/aventuras`);
  revalidatePath(`/campaigns/${campaignId}/aventuras/${adventureId}`);
  revalidatePath(`/campaigns/${campaignId}/aventuras/${adventureId}/juego`);
}
