"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireCampaignDmAction, UnauthorizedError } from "@/lib/auth/action-guards";
import { ABILITY_KEYS, SKILLS } from "@/domain/character/rules";
import {
  canDeleteAdventure, canEditAdventure, validateAdventureInput, validateBlockInput,
  type AdventureStatus, type BlockInput,
} from "@/domain/adventure/structure";

// Fase B, tramo B1 — el DM arma aventuras con bloques (H7–H10). Todas las
// acciones resuelven la campaña desde la aventura o el bloque y pasan por
// requireCampaignDmAction. Contrato { ok, error }: no tira hacia el cliente.

type Result = { ok: true } | { ok: false; error: string };

async function guardCampaign(campaignId: string): Promise<Result | null> {
  try {
    await requireCampaignDmAction(campaignId);
    return null;
  } catch (err) {
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    throw err;
  }
}

/** Aventura editable por este DM, o el error para devolver. */
async function editableAdventure(adventureId: string): Promise<{ campaignId: string; status: AdventureStatus } | Result> {
  const adv = await prisma.adventure.findUnique({ where: { id: adventureId }, select: { campaignId: true, status: true } });
  if (!adv) return { ok: false, error: "Aventura no encontrada" };
  const denied = await guardCampaign(adv.campaignId);
  if (denied) return denied;
  if (!canEditAdventure(adv.status)) return { ok: false, error: "La aventura está terminada: ya no se edita" };
  return adv;
}

function revalidate(campaignId: string, adventureId?: string) {
  revalidatePath(`/campaigns/${campaignId}/aventuras`);
  if (adventureId) revalidatePath(`/campaigns/${campaignId}/aventuras/${adventureId}`);
}

// ─── Aventura ────────────────────────────────────────────────────────────────

export async function createAdventure(campaignId: string, title: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const denied = await guardCampaign(campaignId);
  if (denied) return denied as { ok: false; error: string };
  const v = validateAdventureInput({ title });
  if (!v.ok) return v;
  const adv = await prisma.adventure.create({ data: { campaignId, title: v.data.title } });
  revalidate(campaignId);
  return { ok: true, id: adv.id };
}

export async function updateAdventure(adventureId: string, input: { title: string; summary: string | null }): Promise<Result> {
  const adv = await editableAdventure(adventureId);
  if ("ok" in adv) return adv;
  const v = validateAdventureInput(input);
  if (!v.ok) return v;
  await prisma.adventure.update({ where: { id: adventureId }, data: v.data });
  revalidate(adv.campaignId, adventureId);
  return { ok: true };
}

export async function deleteAdventure(adventureId: string): Promise<Result> {
  const adv = await prisma.adventure.findUnique({ where: { id: adventureId }, select: { campaignId: true, status: true } });
  if (!adv) return { ok: false, error: "Aventura no encontrada" };
  const denied = await guardCampaign(adv.campaignId);
  if (denied) return denied;
  if (!canDeleteAdventure(adv.status)) return { ok: false, error: "Una aventura pendiente o activa no se borra: terminala primero" };
  // Acotado al id verificado arriba: borra la aventura y, en cascada, sus bloques e historial.
  await prisma.adventure.deleteMany({ where: { id: adventureId, campaignId: adv.campaignId } });
  revalidate(adv.campaignId);
  return { ok: true };
}

export async function setStartBlock(adventureId: string, blockId: string | null): Promise<Result> {
  const adv = await editableAdventure(adventureId);
  if ("ok" in adv) return adv;
  if (blockId) {
    const block = await prisma.adventureBlock.findUnique({ where: { id: blockId }, select: { adventureId: true } });
    if (!block || block.adventureId !== adventureId) return { ok: false, error: "Ese bloque no es de esta aventura" };
  }
  await prisma.adventure.update({ where: { id: adventureId }, data: { startBlockId: blockId } });
  revalidate(adv.campaignId, adventureId);
  return { ok: true };
}

// ─── Bloques ─────────────────────────────────────────────────────────────────

export async function createBlock(adventureId: string, input: { title: string; kind: string }): Promise<Result> {
  const adv = await editableAdventure(adventureId);
  if ("ok" in adv) return adv;
  const blocks = await prisma.adventureBlock.findMany({ where: { adventureId }, select: { id: true, order: true } });
  const v = validateBlockInput(
    { title: input.title, kind: input.kind, scene: "", checks: [], enemies: [], nextIds: [] },
    { blockId: "", adventureBlockIds: [], skills: [], abilities: [], monsterIds: new Set(), templateIds: new Set() },
  );
  if (!v.ok) return v;
  const order = blocks.reduce((max, b) => Math.max(max, b.order + 1), 0);
  const block = await prisma.adventureBlock.create({ data: { adventureId, title: v.data.title, kind: v.data.kind, order } });
  // El primer bloque pasa a ser el inicial: es lo esperable y le ahorra un clic al DM.
  if (blocks.length === 0) await prisma.adventure.update({ where: { id: adventureId }, data: { startBlockId: block.id } });
  revalidate(adv.campaignId, adventureId);
  return { ok: true };
}

/**
 * Guarda un bloque entero (textos, pruebas, enemigos y siguientes) en una sola
 * transacción: lo hijo se reemplaza, acotado al id del bloque.
 */
export async function saveBlock(blockId: string, input: BlockInput): Promise<Result> {
  const block = await prisma.adventureBlock.findUnique({ where: { id: blockId }, select: { adventureId: true } });
  if (!block) return { ok: false, error: "Bloque no encontrado" };
  const adv = await editableAdventure(block.adventureId);
  if ("ok" in adv) return adv;

  const [siblings, monsters, templates] = await Promise.all([
    prisma.adventureBlock.findMany({ where: { adventureId: block.adventureId }, select: { id: true } }),
    prisma.monsterTemplate.findMany({ select: { id: true } }),
    prisma.characterTemplate.findMany({ where: { campaignId: adv.campaignId, type: { in: ["NPC", "MONSTER"] } }, select: { id: true } }),
  ]);
  const v = validateBlockInput(input, {
    blockId,
    adventureBlockIds: siblings.map((b) => b.id),
    skills: SKILLS.map((s) => s.name),
    abilities: ABILITY_KEYS,
    monsterIds: new Set(monsters.map((m) => m.id)),
    templateIds: new Set(templates.map((t) => t.id)),
  });
  if (!v.ok) return v;
  const d = v.data;

  await prisma.$transaction([
    prisma.adventureBlock.update({
      where: { id: blockId },
      data:  { title: d.title, kind: d.kind, scene: d.scene, clues: d.clues, consequences: d.consequences, rewards: d.rewards, expectedAnswer: d.expectedAnswer },
    }),
    prisma.adventureCheck.deleteMany({ where: { blockId } }),
    prisma.adventureCheck.createMany({
      data: d.checks.map((c, i) => ({ blockId, kind: c.kind, skill: c.skill, ability: c.ability, dc: c.dc, order: i })),
    }),
    prisma.adventureBlockEnemy.deleteMany({ where: { blockId } }),
    prisma.adventureBlockEnemy.createMany({
      data: d.enemies.map((e) => ({
        blockId,
        monsterTemplateId: e.source === "monster" ? e.id : null,
        templateId:        e.source === "template" ? e.id : null,
        quantity: e.quantity,
        optional: e.optional,
      })),
    }),
    prisma.adventureBlockLink.deleteMany({ where: { fromId: blockId } }),
    prisma.adventureBlockLink.createMany({ data: d.nextIds.map((toId) => ({ fromId: blockId, toId })) }),
  ]);
  revalidate(adv.campaignId, block.adventureId);
  return { ok: true };
}

export async function deleteBlock(blockId: string): Promise<Result> {
  const block = await prisma.adventureBlock.findUnique({
    where:  { id: blockId },
    select: { adventureId: true, _count: { select: { visits: true } }, currentOf: { select: { id: true } } },
  });
  if (!block) return { ok: false, error: "Bloque no encontrado" };
  const adv = await editableAdventure(block.adventureId);
  if ("ok" in adv) return adv;
  // §4.5: el historial no queda roto.
  if (block.currentOf) return { ok: false, error: "Es el bloque actual de la aventura: no se borra" };
  if (block._count.visits > 0) return { ok: false, error: "Ya se jugó en esta aventura: no se borra" };

  // Acotado al id y a su aventura; los enlaces, pruebas y enemigos se van en cascada.
  await prisma.adventureBlock.deleteMany({ where: { id: blockId, adventureId: block.adventureId } });
  revalidate(adv.campaignId, block.adventureId);
  return { ok: true };
}
