import { prisma } from "@/lib/prisma";

// Fase B — lecturas de aventuras para el DM. Sin "use server" (criterio de T16):
// solo las importan páginas del servidor que ya verificaron que quien mira es DM
// de la campaña. La vista del jugador (B2) tendrá su propia consulta, sin CD,
// respuestas ni pistas sin revelar (fase-b-plan.md §6).

/** Aventuras de la campaña, para la lista del DM. */
export async function getAdventuresForCampaign(campaignId: string) {
  return prisma.adventure.findMany({
    where:   { campaignId },
    orderBy: [{ updatedAt: "desc" }],
    select:  { id: true, title: true, summary: true, status: true, updatedAt: true, finishedAt: true, _count: { select: { blocks: true } } },
  });
}

/** Una aventura completa para el editor del DM. */
export async function getAdventureForDm(adventureId: string) {
  return prisma.adventure.findUnique({
    where:   { id: adventureId },
    include: {
      blocks: {
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        include: {
          checks:    { orderBy: { order: "asc" } },
          enemies:   { include: { monsterTemplate: { select: { name: true } }, template: { select: { name: true } } } },
          nextLinks: { select: { toId: true } },
          _count:    { select: { visits: true } },
        },
      },
    },
  });
}

/** Enemigos posibles para un bloque de combate: monstruos globales y NPC/monstruos de la campaña. */
export async function getEnemyOptions(campaignId: string) {
  const [monsters, templates] = await Promise.all([
    prisma.monsterTemplate.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, maxHp: true, baseAc: true } }),
    prisma.characterTemplate.findMany({
      where:   { campaignId, type: { in: ["NPC", "MONSTER"] } },
      orderBy: { name: "asc" },
      select:  { id: true, name: true, type: true, maxHp: true, baseAc: true },
    }),
  ]);
  return { monsters, templates };
}
