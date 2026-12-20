import { prisma } from "@/lib/prisma";
import { parseClues } from "@/domain/adventure/structure";
import { playerBlockView, type PlayerBlockView } from "@/domain/adventure/flow";

// Fase B — lecturas de aventuras para el DM. Sin "use server" (criterio de T16):
// solo las importan páginas del servidor que ya verificaron que quien mira es DM
// de la campaña. La vista del jugador (getPlayerAdventure, B2) tiene su propia
// consulta, sin CD, respuestas ni pistas sin revelar (fase-b-plan.md §6).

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

// ─── B2 — aventura en juego ──────────────────────────────────────────────────

/** La aventura pendiente o activa de la campaña (§4.1: hay una como mucho). Solo datos públicos. */
export async function getAdventureInPlay(campaignId: string) {
  return prisma.adventure.findFirst({
    where:   { campaignId, status: { in: ["PENDING", "ACTIVE"] } },
    orderBy: { updatedAt: "desc" },
    select:  { id: true, title: true, status: true },
  });
}

/** Aventura en juego para el DM: presentes, PJ de la campaña, bloque actual completo e historial (B3). */
export async function getAdventureForPlay(adventureId: string) {
  const adventure = await prisma.adventure.findUnique({
    where:   { id: adventureId },
    include: {
      presences:    { orderBy: { createdAt: "asc" }, include: { template: { select: { id: true, name: true, owner: { select: { name: true } } } } } },
      currentBlock: {
        include: {
          checks:    { orderBy: { order: "asc" } },
          enemies:   { include: { monsterTemplate: { select: { name: true } }, template: { select: { name: true } } } },
          nextLinks: { select: { to: { select: { id: true, title: true } } } },
        },
      },
      visits: {
        orderBy: { order: "asc" },
        select:  { id: true, order: true, enteredAt: true, revealedClues: true, block: { select: { title: true, kind: true } } },
      },
    },
  });
  if (!adventure) return null;
  const players = await prisma.characterTemplate.findMany({
    where:   { campaignId: adventure.campaignId, type: "PLAYER", ownerId: { not: null } },
    orderBy: { name: "asc" },
    select:  { id: true, name: true, owner: { select: { name: true } } },
  });
  return { ...adventure, players };
}

export type PlayerAdventure = {
  id: string;
  title: string;
  status: "PENDING" | "ACTIVE";
  block: PlayerBlockView | null;
  characters: { id: string; name: string; level: number; maxHp: number; currentHp: number; baseAc: number; exhaustionLevel: number; present: boolean }[];
};

/**
 * La aventura del día vista por un jugador (H2, H11). Consulta propia con
 * select explícito: del bloque solo salen título, tipo, escenario y pistas, y
 * las pistas se recortan a las ya reveladas antes de salir del servidor.
 */
export async function getPlayerAdventure(campaignId: string, userId: string): Promise<PlayerAdventure | null> {
  const adventure = await prisma.adventure.findFirst({
    where:   { campaignId, status: { in: ["PENDING", "ACTIVE"] } },
    orderBy: { updatedAt: "desc" },
    select:  {
      id: true, title: true, status: true, currentBlockId: true,
      currentBlock: { select: { title: true, kind: true, scene: true, clues: true } },
    },
  });
  if (!adventure || (adventure.status !== "PENDING" && adventure.status !== "ACTIVE")) return null;

  const [visit, characters] = await Promise.all([
    adventure.currentBlockId
      ? prisma.adventureVisit.findFirst({
          where:   { adventureId: adventure.id, blockId: adventure.currentBlockId },
          orderBy: { order: "desc" },
          select:  { revealedClues: true },
        })
      : Promise.resolve(null),
    prisma.characterTemplate.findMany({
      where:   { campaignId, ownerId: userId },
      orderBy: { name: "asc" },
      select:  {
        id: true, name: true, level: true, maxHp: true, currentHp: true, baseAc: true, exhaustionLevel: true,
        presences: { where: { adventureId: adventure.id }, select: { id: true } },
      },
    }),
  ]);

  const b = adventure.status === "ACTIVE" ? adventure.currentBlock : null;
  return {
    id: adventure.id,
    title: adventure.title,
    status: adventure.status,
    block: b ? playerBlockView({ title: b.title, kind: b.kind, scene: b.scene, clues: parseClues(b.clues) }, visit?.revealedClues ?? 0) : null,
    characters: characters.map(({ presences, currentHp, ...c }) => ({ ...c, currentHp: currentHp ?? c.maxHp, present: presences.length > 0 })),
  };
}
