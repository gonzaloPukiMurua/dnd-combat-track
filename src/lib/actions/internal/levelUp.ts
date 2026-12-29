import { prisma } from "@/lib/prisma";
import { getClassResourceCatalog } from "@/lib/actions/queries/classResources";
import { abilityModifier, proficiencyForLevel } from "@/domain/character/rules";
import { HIT_DIE, hitDiceLabel, isCharacterClass } from "@/domain/character/progression";
import { suggestedMax, type CatalogEntry } from "@/domain/character/resources";
import {
  canBeThirdCaster, casterTypeForClass, planSlots, planSummary, type CasterType, type SlotPlan,
} from "@/domain/character/spellSlots";
import { grantsImprovement, levelUpError, levelUpReminders, suggestedHpGain } from "@/domain/character/levelUp";

// Fase D, tramo D1 (H14) — datos y resumen de una subida de nivel. Sin "use server"
// (criterio de T16): lo usan la página del DM y la acción levelUpCharacter, que ya
// verificaron que quien llama es DM de la campaña.

export async function loadLevelUpContext(templateId: string) {
  return prisma.characterTemplate.findUnique({
    where: { id: templateId },
    select: {
      id: true, campaignId: true, name: true, type: true, level: true, characterClass: true, subclass: true,
      maxHp: true, currentHp: true, con: true,
      resources: { select: { id: true, name: true, level: true, max: true, used: true, fullRecoveryOnShortRest: true } },
    },
  });
}

export type LevelUpContext = NonNullable<Awaited<ReturnType<typeof loadLevelUpContext>>>;

export type LevelUpPreview = {
  fromLevel: number;
  toLevel: number;
  proficiency: { from: number; to: number };
  hitDice: { from: string; to: string } | null;
  suggestedHp: number | null;
  improvement: boolean;
  /** Tipo de lanzador usado para los espacios; null si no tiene. */
  casterType: CasterType | null;
  slotPlan: SlotPlan | null;
  slotLines: string[];
  slotError: string | null;
  reminders: string[];
};

/** Error si no se puede subir; si no, el resumen. `thirdCaster` solo vale para Guerrero y Pícaro. */
export async function buildLevelUpPreview(
  t: LevelUpContext,
  thirdCaster: boolean,
): Promise<{ ok: false; error: string } | { ok: true; preview: LevelUpPreview }> {
  const blocked = levelUpError({ type: t.type, level: t.level });
  if (blocked) return { ok: false, error: blocked };

  const toLevel = t.level + 1;
  const cls = isCharacterClass(t.characterClass) ? t.characterClass : null;

  const casterType: CasterType | null =
    casterTypeForClass(cls) ?? (thirdCaster && canBeThirdCaster(cls) ? "THIRD" : null);
  let slotPlan: SlotPlan | null = null;
  let slotError: string | null = null;
  if (casterType) {
    try {
      slotPlan = planSlots(casterType, toLevel, t.resources);
    } catch (err) {
      slotError = err instanceof Error ? err.message : "No se pudo calcular la tabla de espacios";
    }
  }

  // Recursos de clase cargados con el mismo nombre que una fila del catálogo.
  const catalog = cls ? await getClassResourceCatalog(cls) : [];
  const resourceHints = catalog.flatMap((c) => {
    const own = t.resources.find((r) => r.name === c.name && r.level === null);
    const suggested = suggestedMax({ ...c, maxByLevel: (c.maxByLevel as Record<string, number> | null) ?? null } as CatalogEntry, toLevel);
    return own && suggested !== null ? [{ name: c.name, current: own.max, suggested }] : [];
  });

  return {
    ok: true,
    preview: {
      fromLevel: t.level,
      toLevel,
      proficiency: { from: proficiencyForLevel(t.level), to: proficiencyForLevel(toLevel) },
      hitDice: cls ? { from: hitDiceLabel(cls, t.level), to: hitDiceLabel(cls, toLevel) } : null,
      suggestedHp: suggestedHpGain(cls ? HIT_DIE[cls] : null, abilityModifier(t.con)),
      improvement: grantsImprovement(cls, toLevel),
      casterType,
      slotPlan,
      slotLines: slotPlan ? planSummary(slotPlan) : [],
      slotError,
      reminders: levelUpReminders({ toLevel, hasSubclass: !!t.subclass?.trim(), resourceHints }),
    },
  };
}
