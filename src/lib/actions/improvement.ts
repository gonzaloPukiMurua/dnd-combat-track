"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  requireCampaignDmAction,
  requireTemplateOwner,
  UnauthorizedError,
} from "@/lib/auth/action-guards";
import {
  applyImprovement,
  conHpChange,
  IMPROVEMENT_NOTE_MAX,
  improvementError,
  type ImprovementChoice,
} from "@/domain/character/improvement";
import { syncWeaponActions } from "@/lib/actions/internal/weaponActions";
import { syncSpellActions } from "@/lib/actions/internal/spellActions";

// Fase D, tramo D2 (H5) — la mejora de característica que dejó pendiente una
// subida de nivel. La reparte el jugador dueño del personaje; el DM puede marcarla
// «resuelta a mano» con una nota (fase-d-plan.md §4.3). Contrato { ok, error }.

type Result = { ok: true } | { ok: false; error: string };

const USED = "Esta mejora ya se usó. Recargá la página.";
const STALE = "Las características cambiaron mientras tanto. Recargá la página y volvé a elegir.";

class Conflict extends Error {
  constructor(readonly userMessage: string) { super(userMessage); }
}

function revalidate(campaignId: string, templateId: string) {
  revalidatePath(`/campaigns/${campaignId}/character`);
  revalidatePath(`/campaigns/${campaignId}/templates/${templateId}/edit`);
  revalidatePath(`/campaigns/${campaignId}/templates`);
}

async function loadPending(levelUpId: string) {
  return prisma.characterLevelUp.findUnique({
    where:  { id: levelUpId },
    select: {
      id: true, improvement: true,
      template: {
        select: {
          id: true, campaignId: true, level: true,
          str: true, dex: true, con: true, int: true, wis: true, cha: true,
        },
      },
    },
  });
}

/** El jugador dueño reparte la mejora: +2 a una característica o +1 a dos, tope 20. */
export async function applyAbilityImprovement(levelUpId: string, choice: ImprovementChoice): Promise<Result> {
  const row = await loadPending(levelUpId);
  if (!row) return { ok: false, error: "No autorizado" };

  try {
    await requireTemplateOwner(row.template.id);
  } catch (err) {
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    throw err;
  }

  if (row.improvement !== "PENDING") return { ok: false, error: USED };

  const t = row.template;
  const scores = { str: t.str, dex: t.dex, con: t.con, int: t.int, wis: t.wis, cha: t.cha };
  // Solo las claves elegidas, para no guardar basura que mande el navegador.
  const clean: ImprovementChoice = {};
  for (const [k, v] of Object.entries(choice ?? {})) (clean as Record<string, unknown>)[k] = v;
  const error = improvementError(scores, clean);
  if (error) return { ok: false, error };

  const next = applyImprovement(scores, clean);
  const hpChange = conHpChange(t.level, t.con, next.con);
  const chosen = Object.keys(clean) as (keyof typeof scores)[];

  try {
    await prisma.$transaction(async (tx) => {
      const used = await tx.characterLevelUp.updateMany({
        where: { id: row.id, improvement: "PENDING" },
        data: {
          improvement: "APPLIED",
          improvementChoice: { scores: clean, maxHpChange: hpChange },
          improvementAt: new Date(),
        },
      });
      if (used.count !== 1) throw new Conflict(USED);

      // Condicionado a lo que se validó: si el DM cambió esas características o el
      // nivel en el medio, falla en vez de sumar sobre valores que el jugador no vio.
      const moved = await tx.characterTemplate.updateMany({
        where: {
          id: t.id,
          level: t.level,
          ...Object.fromEntries(chosen.map((k) => [k, scores[k]])),
        },
        data: {
          ...Object.fromEntries(chosen.map((k) => [k, next[k]])),
          ...(hpChange !== 0 && {
            maxHp: { increment: hpChange },
            // null = arranca con todos los PG; si no, suben igual que los máximos (como en D1).
            currentHp: { increment: hpChange },
          }),
        },
      });
      if (moved.count !== 1) throw new Conflict(STALE);
    });
  } catch (err) {
    if (err instanceof Conflict) return { ok: false, error: err.userMessage };
    console.error("[applyAbilityImprovement]", err);
    return { ok: false, error: "No se pudo aplicar la mejora. Probá de nuevo." };
  }

  // Las características cambian el ataque de las armas y de los hechizos.
  await syncWeaponActions(t.id);
  await syncSpellActions(t.id);
  revalidate(t.campaignId, t.id);
  return { ok: true };
}

/** El DM marca la mejora como resuelta a mano (por ejemplo, el jugador eligió una dote). */
export async function resolveImprovementByDm(levelUpId: string, note: string): Promise<Result> {
  const row = await loadPending(levelUpId);
  if (!row) return { ok: false, error: "No autorizado" };

  try {
    await requireCampaignDmAction(row.template.campaignId);
  } catch (err) {
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    throw err;
  }

  const text = (note ?? "").trim();
  if (text.length === 0 || text.length > IMPROVEMENT_NOTE_MAX) {
    return { ok: false, error: `Escribí una nota de 1 a ${IMPROVEMENT_NOTE_MAX} caracteres (por ejemplo, la dote elegida)` };
  }

  const done = await prisma.characterLevelUp.updateMany({
    where: { id: row.id, improvement: "PENDING" },
    data:  { improvement: "RESOLVED_BY_DM", improvementNote: text, improvementAt: new Date() },
  });
  if (done.count !== 1) return { ok: false, error: USED };

  revalidate(row.template.campaignId, row.template.id);
  return { ok: true };
}
