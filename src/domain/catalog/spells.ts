// Fase C, tramo C2 — hechizos del personaje. Pura: sin Prisma ni React.

/**
 * Un hechizo se puede asignar a un personaje si es global (sin campaña) o de la
 * misma campaña del personaje. Nunca de otra campaña (fase-c-plan.md §4.1).
 */
export function canAssignSpell(input: { spellCampaignId: string | null; templateCampaignId: string }): boolean {
  return input.spellCampaignId === null || input.spellCampaignId === input.templateCampaignId;
}

export function spellLevelLabel(level: number): string {
  return level === 0 ? "Trucos" : `Nivel ${level}`;
}

/** Agrupa por nivel (trucos primero) y ordena por nombre dentro de cada nivel. */
export function groupSpellsByLevel<T extends { level: number; name: string }>(spells: T[]): { level: number; label: string; spells: T[] }[] {
  const byLevel = new Map<number, T[]>();
  for (const s of spells) {
    const list = byLevel.get(s.level) ?? [];
    list.push(s);
    byLevel.set(s.level, list);
  }
  return [...byLevel.entries()]
    .sort(([a], [b]) => a - b)
    .map(([level, list]) => ({
      level,
      label: spellLevelLabel(level),
      spells: [...list].sort((x, y) => x.name.localeCompare(y.name, "es")),
    }));
}

/** La misma regla para cualquier ítem de catálogo (armas, armaduras): global o de la misma campaña. */
export const canUseCatalogItem = canAssignSpell;
