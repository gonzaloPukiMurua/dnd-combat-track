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
