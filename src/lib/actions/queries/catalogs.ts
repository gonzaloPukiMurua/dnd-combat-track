import { prisma } from "@/lib/prisma";
import { catalogScope } from "@/domain/catalog/convert";

// Fase C — lecturas de los catálogos de hechizos, armas y armaduras. Sin "use server"
// (criterio de T16): solo las importan páginas del servidor que ya verificaron el
// acceso. Toda lectura pasa por catalogScope: global o de esta campaña, nunca de otra
// (fase-c-plan.md §4.1).

export async function getCatalogs(campaignId: string) {
  const where = catalogScope(campaignId);
  const [spells, weapons, armors] = await Promise.all([
    prisma.spell.findMany({ where, orderBy: [{ level: "asc" }, { name: "asc" }] }),
    prisma.weapon.findMany({ where, orderBy: [{ category: "asc" }, { name: "asc" }] }),
    prisma.armor.findMany({ where, orderBy: [{ baseAc: "asc" }, { name: "asc" }] }),
  ]);
  return { spells, weapons, armors };
}

// ─── C2 — hechizos del personaje ─────────────────────────────────────────────

/** Hechizos que el DM puede asignar en esta campaña (globales y propios). */
export async function getSpellOptions(campaignId: string) {
  return prisma.spell.findMany({
    where:   catalogScope(campaignId),
    orderBy: [{ level: "asc" }, { name: "asc" }],
    select:  { id: true, name: true, level: true, school: true, classes: true, verified: true },
  });
}

/** Hechizos asignados a un personaje, con todos sus datos para la ficha. */
export async function getCharacterSpells(templateId: string) {
  const rows = await prisma.characterSpell.findMany({
    where:   { templateId },
    include: { spell: true },
  });
  return rows.map((r) => r.spell);
}
