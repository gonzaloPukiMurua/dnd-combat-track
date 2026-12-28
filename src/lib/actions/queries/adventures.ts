import { prisma } from "@/lib/prisma";
import { parseClues } from "@/domain/adventure/structure";
import { playerBlockView, type PlayerBlockView } from "@/domain/adventure/flow";
import { buildSheet, type Ability, type SkillName } from "@/domain/character/rules";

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
        select:  {
          id: true, order: true, enteredAt: true, revealedClues: true, block: { select: { title: true, kind: true } },
          // B5: el combate que creó el bloque de combate, si lo tiene.
          combat: { select: { id: true, status: true } },
          // B4: intentos de pruebas, deducciones y fatiga hechos en esa visita.
          attempts: {
            orderBy: { createdAt: "asc" },
            select:  {
              id: true, kind: true, roll: true, bonus: true, total: true, dc: true, success: true, note: true,
              template: { select: { name: true } },
              check:    { select: { kind: true, skill: true, ability: true } },
            },
          },
        },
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

// ─── B4 — quién puede tirar y con qué bono ──────────────────────────────────

export type RollCandidate = {
  id: string;
  name: string;
  exhaustionLevel: number;
  /** Bonos ya con la penalización por agotamiento (−2 por nivel, fase-b-plan §4.2). */
  saves: Record<string, number>;
  skills: Record<string, number>;
};

/**
 * Personajes de jugador de la campaña (con dueño) y sus bonos de salvación y
 * habilidad calculados con buildSheet. La usan la pantalla del DM y las
 * acciones de B4, para que el bono que se muestra sea el que se guarda.
 */
export async function getRollCandidates(campaignId: string, templateIds?: string[]): Promise<RollCandidate[]> {
  const templates = await prisma.characterTemplate.findMany({
    where:   { campaignId, type: "PLAYER", ownerId: { not: null }, ...(templateIds ? { id: { in: templateIds } } : {}) },
    orderBy: { name: "asc" },
    select:  {
      id: true, name: true, level: true, exhaustionLevel: true, spellcastingAbility: true,
      str: true, dex: true, con: true, int: true, wis: true, cha: true,
      saveProficiencies: true, skillProficiencies: true, skillExpertise: true,
    },
  });
  return templates.map((t) => {
    const sheet = buildSheet({
      level: t.level,
      scores: { str: t.str, dex: t.dex, con: t.con, int: t.int, wis: t.wis, cha: t.cha },
      saveProficiencies: t.saveProficiencies as Ability[],
      skillProficiencies: t.skillProficiencies as SkillName[],
      skillExpertise: t.skillExpertise as SkillName[],
      spellcastingAbility: (t.spellcastingAbility as Ability | null) ?? null,
      exhaustionLevel: t.exhaustionLevel,
    });
    const penalty = sheet.exhaustion.d20Penalty;
    return {
      id: t.id,
      name: t.name,
      exhaustionLevel: t.exhaustionLevel,
      saves: Object.fromEntries(sheet.saves.map((x) => [x.key, x.bonus - penalty])),
      skills: Object.fromEntries(sheet.skills.map((x) => [x.name, x.bonus - penalty])),
    };
  });
}

// ─── B5 — opcionales del bloque de combate ───────────────────────────────────

/** Un enemigo opcional del bloque, listo para el selector de "agregar participante" ("t:<id>" o "m:<id>"). */
export type SuggestedEnemy = { pick: string; label: string };

/**
 * Enemigos opcionales del bloque de combate que creó este combate (D-18). Vacío
 * si el combate no salió de una aventura. Solo la usan pantallas del DM del combate.
 */
export async function getAdventureSuggestions(combatId: string): Promise<SuggestedEnemy[]> {
  const visit = await prisma.adventureVisit.findFirst({
    where:  { combatId },
    select: {
      block: {
        select: {
          enemies: {
            where:  { optional: true },
            select: {
              quantity: true, monsterTemplateId: true, templateId: true,
              monsterTemplate: { select: { name: true } }, template: { select: { name: true } },
            },
          },
        },
      },
    },
  });
  return (visit?.block.enemies ?? []).flatMap((e) => {
    const name = e.monsterTemplate?.name ?? e.template?.name;
    const pick = e.monsterTemplateId ? `m:${e.monsterTemplateId}` : e.templateId ? `t:${e.templateId}` : null;
    return name && pick ? [{ pick, label: `${name} · sugerido ×${e.quantity}` }] : [];
  });
}
