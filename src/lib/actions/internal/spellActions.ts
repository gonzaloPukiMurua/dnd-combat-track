import { prisma } from "@/lib/prisma";
import { abilityModifier, spellAttackBonus, spellSaveDc, type Ability } from "@/domain/character/rules";
import type { Spellcasting } from "@/domain/catalog/spellActions";

// Fase C, tramo C4 (D-16) — helpers de las acciones creadas desde hechizos. Sin
// "use server" (criterio de T16): solo las llaman acciones que ya verificaron el
// acceso (DM de la campaña o, en D2, el dueño del personaje).

type CasterStats = { level: number; spellcastingAbility: string | null } & Record<Ability, number>;

/** Modificador, ataque y CD de conjuro del personaje; null si no tiene característica de lanzamiento. */
export function spellcastingOf(t: CasterStats): Spellcasting | null {
  if (!t.spellcastingAbility) return null;
  const score = t[t.spellcastingAbility as Ability];
  if (typeof score !== "number") return null;
  return {
    mod: abilityModifier(score),
    attackBonus: spellAttackBonus({ score, level: t.level }),
    saveDc: spellSaveDc({ score, level: t.level }),
  };
}

/**
 * Mantiene el bono de ataque y la CD de las acciones de hechizo al día cuando
 * cambian las características, el nivel o la característica de lanzamiento. La
 * fórmula no se toca: puede haberla corregido el DM.
 */
export async function syncSpellActions(templateId: string): Promise<void> {
  const t = await prisma.characterTemplate.findUnique({
    where:  { id: templateId },
    select: { level: true, spellcastingAbility: true, str: true, dex: true, con: true, int: true, wis: true, cha: true },
  });
  if (!t) return;
  const sc = spellcastingOf(t);
  if (!sc) return;
  await prisma.templateAction.updateMany({
    where: { characterTemplateId: templateId, spellId: { not: null }, kind: "ATTACK" },
    data:  { attackBonus: sc.attackBonus },
  });
  await prisma.templateAction.updateMany({
    where: { characterTemplateId: templateId, spellId: { not: null }, kind: "SAVE" },
    data:  { saveDc: sc.saveDc },
  });
}
