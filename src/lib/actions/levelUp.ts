"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireCampaignDmAction, UnauthorizedError } from "@/lib/auth/action-guards";
import { hpAfterLevelUp, hpGainError } from "@/domain/character/levelUp";
import { buildLevelUpPreview, loadLevelUpContext } from "@/lib/actions/internal/levelUp";
import { syncWeaponActions } from "@/lib/actions/internal/weaponActions";
import { syncSpellActions } from "@/lib/actions/internal/spellActions";

// Fase D, tramo D1 (H14) — el DM sube un nivel a un personaje de jugador.
// Contrato { ok, error }: no tira hacia el cliente.

type LevelUpResult = { ok: true } | { ok: false; error: string };

const STALE = "El personaje cambió de nivel mientras tanto. Recargá la página y revisá el resumen.";

class StaleLevel extends Error {}

export async function levelUpCharacter(
  templateId: string,
  /** fromLevel: el nivel que mostraba el resumen. Si no coincide con la base, la página quedó vieja. */
  input: { hpGained: number; thirdCaster: boolean; fromLevel: number },
): Promise<LevelUpResult> {
  const t = await loadLevelUpContext(templateId);
  if (!t) return { ok: false, error: "No autorizado" };

  try {
    await requireCampaignDmAction(t.campaignId);
  } catch (err) {
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    throw err;
  }

  if (t.level !== input.fromLevel) return { ok: false, error: STALE };

  const hpError = hpGainError(input.hpGained);
  if (hpError) return { ok: false, error: hpError };

  // El resumen se vuelve a calcular acá con lo que hay en la base: lo que se
  // guarda es lo que corresponde ahora, no lo que vio el navegador.
  const built = await buildLevelUpPreview(t, input.thirdCaster === true);
  if (!built.ok) return built;
  const p = built.preview;
  if (p.slotError) return { ok: false, error: p.slotError };

  const hp = hpAfterLevelUp({ maxHp: t.maxHp, currentHp: t.currentHp }, input.hpGained);

  try {
    await prisma.$transaction(async (tx) => {
      // Condicionado al nivel de origen: dos subidas a la vez no saltan dos niveles.
      const moved = await tx.characterTemplate.updateMany({
        where: { id: t.id, level: p.fromLevel },
        data:  { level: p.toLevel, maxHp: hp.maxHp, currentHp: hp.currentHp },
      });
      if (moved.count !== 1) throw new StaleLevel();

      await tx.characterLevelUp.create({
        data: {
          templateId: t.id,
          fromLevel: p.fromLevel,
          toLevel: p.toLevel,
          hpGained: input.hpGained,
          improvement: p.improvement ? "PENDING" : null,
        },
      });

      for (const r of p.slotPlan?.create ?? []) {
        await tx.characterResource.create({
          data: {
            templateId: t.id, name: r.name, level: r.level, max: r.max, used: 0,
            fullRecoveryOnShortRest: r.fullRecoveryOnShortRest, shortRestRecoveryAmount: 0,
          },
        });
      }
      for (const u of p.slotPlan?.update ?? []) {
        await tx.characterResource.update({
          where: { id: u.id },
          data:  { max: u.max, level: u.level, used: u.newUsed },
        });
      }
    });
  } catch (err) {
    if (err instanceof StaleLevel) return { ok: false, error: STALE };
    if (typeof err === "object" && err && "code" in err && (err as { code: string }).code === "P2002") {
      return { ok: false, error: "Ya existe un recurso con el nombre de uno de los espacios: renombralo o borralo" };
    }
    console.error("[levelUpCharacter]", err);
    return { ok: false, error: "No se pudo subir de nivel. Probá de nuevo." };
  }

  // C3 y C4: los ataques de armas y hechizos dependen del nivel.
  await syncWeaponActions(t.id);
  await syncSpellActions(t.id);

  revalidatePath(`/campaigns/${t.campaignId}/templates`);
  revalidatePath(`/campaigns/${t.campaignId}/templates/${t.id}/edit`);
  revalidatePath(`/campaigns/${t.campaignId}/character`);
  return { ok: true };
}
