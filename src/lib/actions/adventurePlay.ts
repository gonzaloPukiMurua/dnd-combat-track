"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  requireCampaignDmAction, requireCampaignMembership, requireTemplateOwner, UnauthorizedError,
} from "@/lib/auth/action-guards";
import { adventureWarnings } from "@/domain/adventure/structure";
import { activateError, advanceError, canMarkPresence, finishError, publishError, unpublishError } from "@/domain/adventure/flow";

// Fase B, tramos B2 (H11, H2) y B3 (H12) — la aventura sale del borrador y se
// juega: publicar, volver a borrador, activar, avanzar, terminar y "Estoy presente".
// Contrato { ok, error }, como adventures.ts. Los cambios de estado son
// updateMany condicionados al estado de origen: si dos pestañas tocan a la vez,
// la segunda no pisa a la primera.

type Result = { ok: true } | { ok: false; error: string };

const STALE: Result = { ok: false, error: "La aventura cambió mientras tanto: recargá la página" };

async function unauthorizedToResult(run: () => Promise<unknown>): Promise<Result | null> {
  try {
    await run();
    return null;
  } catch (err) {
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    throw err;
  }
}

/** Aventura de una campaña donde quien llama es DM, o el error para devolver. */
async function dmAdventure(adventureId: string) {
  const adv = await prisma.adventure.findUnique({
    where:  { id: adventureId },
    select: { id: true, campaignId: true, status: true, startBlockId: true, currentBlockId: true },
  });
  if (!adv) return { ok: false, error: "Aventura no encontrada" } as const;
  const denied = await unauthorizedToResult(() => requireCampaignDmAction(adv.campaignId));
  if (denied) return denied;
  return adv;
}

/** Los avisos del editor (B1), calculados acá desde la base: publicar y activar los respetan. */
async function warningsFor(adventureId: string, startBlockId: string | null): Promise<string[]> {
  const blocks = await prisma.adventureBlock.findMany({
    where:  { adventureId },
    select: {
      id: true, title: true, kind: true,
      nextLinks: { select: { toId: true } },
      _count:    { select: { enemies: { where: { optional: false } } } },
    },
  });
  return adventureWarnings(
    startBlockId,
    blocks.map((b) => ({ id: b.id, title: b.title, kind: b.kind, nextIds: b.nextLinks.map((l) => l.toId), enemyCount: b._count.enemies })),
  );
}

function revalidate(campaignId: string, adventureId: string) {
  revalidatePath("/campaigns");
  revalidatePath(`/campaigns/${campaignId}`);
  revalidatePath(`/campaigns/${campaignId}/aventura`);
  revalidatePath(`/campaigns/${campaignId}/aventuras`);
  revalidatePath(`/campaigns/${campaignId}/aventuras/${adventureId}`);
  revalidatePath(`/campaigns/${campaignId}/aventuras/${adventureId}/juego`);
}

// ─── Estados (DM) ────────────────────────────────────────────────────────────

/** Borrador → pendiente (§4.1: una pendiente o activa por campaña). */
export async function publishAdventure(adventureId: string): Promise<Result> {
  const adv = await dmAdventure(adventureId);
  if ("ok" in adv) return adv;
  const [other, warnings] = await Promise.all([
    prisma.adventure.findFirst({
      where:  { campaignId: adv.campaignId, status: { in: ["PENDING", "ACTIVE"] }, id: { not: adventureId } },
      select: { id: true },
    }),
    warningsFor(adventureId, adv.startBlockId),
  ]);
  const error = publishError({ status: adv.status, warnings, otherInPlay: Boolean(other) });
  if (error) return { ok: false, error };
  const r = await prisma.adventure.updateMany({ where: { id: adventureId, status: "DRAFT" }, data: { status: "PENDING" } });
  if (r.count === 0) return STALE;
  // Presencias de una publicación anterior (publicar → borrador → publicar) no cuentan.
  await prisma.adventurePresence.deleteMany({ where: { adventureId } });
  revalidate(adv.campaignId, adventureId);
  return { ok: true };
}

/** Pendiente → borrador. */
export async function unpublishAdventure(adventureId: string): Promise<Result> {
  const adv = await dmAdventure(adventureId);
  if ("ok" in adv) return adv;
  const error = unpublishError(adv.status);
  if (error) return { ok: false, error };
  const r = await prisma.adventure.updateMany({ where: { id: adventureId, status: "PENDING" }, data: { status: "DRAFT" } });
  if (r.count === 0) return STALE;
  revalidate(adv.campaignId, adventureId);
  return { ok: true };
}

/** Pendiente → activa: el bloque actual pasa a ser el inicial y queda la primera visita del historial. */
export async function activateAdventure(adventureId: string): Promise<Result> {
  const adv = await dmAdventure(adventureId);
  if ("ok" in adv) return adv;
  const error = activateError({ status: adv.status, startBlockId: adv.startBlockId });
  if (error) return { ok: false, error };
  // El DM puede editar una aventura pendiente (§4.5): se revisa el recorrido de nuevo.
  const warnings = await warningsFor(adventureId, adv.startBlockId);
  if (warnings.length > 0) return { ok: false, error: "Resolvé los avisos del recorrido antes de activarla" };
  const startBlockId = adv.startBlockId!;

  const activated = await prisma.$transaction(async (tx) => {
    const r = await tx.adventure.updateMany({
      where: { id: adventureId, status: "PENDING", startBlockId },
      data:  { status: "ACTIVE", currentBlockId: startBlockId, activatedAt: new Date() },
    });
    if (r.count === 0) return false;
    await tx.adventureVisit.create({ data: { adventureId, blockId: startBlockId, order: 1 } });
    return true;
  });
  if (!activated) return STALE;
  revalidate(adv.campaignId, adventureId);
  return { ok: true };
}

/**
 * B3 (H12) — pasa del bloque actual a uno de sus siguientes, elegido por el DM,
 * y suma la visita al historial. Volver a un bloque ya recorrido es una visita
 * nueva: sus pistas reveladas empiezan de cero.
 */
export async function advanceAdventure(adventureId: string, toBlockId: string): Promise<Result> {
  const adv = await dmAdventure(adventureId);
  if ("ok" in adv) return adv;
  const fromBlockId = adv.currentBlockId;
  const links = fromBlockId
    ? await prisma.adventureBlockLink.findMany({ where: { fromId: fromBlockId }, select: { toId: true } })
    : [];
  const error = advanceError({ status: adv.status, currentBlockId: fromBlockId, nextIds: links.map((l) => l.toId), toBlockId });
  if (error) return { ok: false, error };

  const advanced = await prisma.$transaction(async (tx) => {
    const r = await tx.adventure.updateMany({
      where: { id: adventureId, status: "ACTIVE", currentBlockId: fromBlockId },
      data:  { currentBlockId: toBlockId },
    });
    if (r.count === 0) return false;
    const last = await tx.adventureVisit.findFirst({ where: { adventureId }, orderBy: { order: "desc" }, select: { order: true } });
    await tx.adventureVisit.create({ data: { adventureId, blockId: toBlockId, order: (last?.order ?? 0) + 1 } });
    return true;
  });
  if (!advanced) return STALE;
  revalidate(adv.campaignId, adventureId);
  return { ok: true };
}

/**
 * Activa → terminada (B2). El historial queda para verlo en la pantalla de juego.
 */
export async function finishAdventure(adventureId: string): Promise<Result> {
  const adv = await dmAdventure(adventureId);
  if ("ok" in adv) return adv;
  const error = finishError(adv.status);
  if (error) return { ok: false, error };
  const r = await prisma.adventure.updateMany({
    where: { id: adventureId, status: "ACTIVE" },
    data:  { status: "FINISHED", finishedAt: new Date() },
  });
  if (r.count === 0) return STALE;
  revalidate(adv.campaignId, adventureId);
  return { ok: true };
}

// ─── Presentes (jugador) ─────────────────────────────────────────────────────

/**
 * "Estoy presente" (o deshacerlo) con un personaje propio. Solo el dueño del
 * personaje: ser DM de la campaña no alcanza, como con las notas (S2-6).
 */
export async function setPresence(adventureId: string, templateId: string, present: boolean): Promise<Result> {
  const adv = await prisma.adventure.findUnique({ where: { id: adventureId }, select: { campaignId: true, status: true } });
  if (!adv) return { ok: false, error: "Aventura no encontrada" };
  let templateCampaignId = "";
  const denied = await unauthorizedToResult(async () => {
    await requireCampaignMembership(adv.campaignId);
    templateCampaignId = (await requireTemplateOwner(templateId)).campaignId;
  });
  if (denied) return denied;
  if (templateCampaignId !== adv.campaignId) return { ok: false, error: "No autorizado" };
  if (!canMarkPresence(adv.status)) return { ok: false, error: "La aventura no está pendiente ni en juego" };

  if (present) {
    await prisma.adventurePresence.upsert({
      where:  { adventureId_templateId: { adventureId, templateId } },
      create: { adventureId, templateId },
      update: {},
    });
  } else {
    await prisma.adventurePresence.deleteMany({ where: { adventureId, templateId } });
  }
  revalidate(adv.campaignId, adventureId);
  return { ok: true };
}
