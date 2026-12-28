"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import {
  requireCampaignDmAction,
  requireTemplateOwner,
  UnauthorizedError,
} from "@/lib/auth/action-guards";
import { setUsed, MAX_RESOURCE } from "@/domain/character/resources";
import { casterOptions, planSlots, type CasterType } from "@/domain/character/spellSlots";

// P2 — recursos consumibles del personaje (tabla CharacterResource).
// Permisos: el DE USO (marcar gastados/recuperados) es del dueño del personaje;
// crear, editar el máximo y borrar son del DM de la campaña, igual que los stats.
// Contrato { ok, error }: no tira hacia el cliente.

type ResourceResult = { ok: true } | { ok: false; error: string };

async function guard<T>(check: () => Promise<T>): Promise<{ ok: true; ctx: T } | { ok: false; error: string }> {
  try {
    return { ok: true, ctx: await check() };
  } catch (err) {
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    throw err;
  }
}

async function resourceWithTemplate(resourceId: string) {
  return prisma.characterResource.findUnique({
    where:  { id: resourceId },
    select: { id: true, templateId: true, name: true, max: true, used: true, shortRestRecoveryAmount: true, fullRecoveryOnShortRest: true, template: { select: { campaignId: true } } },
  });
}

/** Gasta o recupera usos. Lo puede hacer el dueño del personaje. */
export async function setResourceUsed(resourceId: string, used: number): Promise<ResourceResult> {
  const res = await resourceWithTemplate(resourceId);
  if (!res) return { ok: false, error: "No autorizado" };

  const g = await guard(() => requireTemplateOwner(res.templateId));
  if (!g.ok) return g;

  let value: number;
  try {
    value = setUsed(res, used);
  } catch (err) {
    return { ok: false, error: err instanceof RangeError ? err.message : "Valor inválido" };
  }

  await prisma.characterResource.update({ where: { id: res.id }, data: { used: value } });
  revalidatePath(`/campaigns/${res.template.campaignId}/character`);
  return { ok: true };
}

/** Crea un recurso en la plantilla. DM de la campaña. */
export async function createResource(
  templateId: string,
  input: {
    name: string;
    max: number;
    shortRestRecoveryAmount: number;
    fullRecoveryOnShortRest: boolean;
    level?: number | null;
  }
): Promise<ResourceResult> {
  const template = await prisma.characterTemplate.findUnique({
    where:  { id: templateId },
    select: { campaignId: true },
  });
  if (!template) return { ok: false, error: "No autorizado" };

  const g = await guard(() => requireCampaignDmAction(template.campaignId));
  if (!g.ok) return g;

  const name = input.name?.trim() ?? "";
  if (name.length < 1 || name.length > 40) return { ok: false, error: "El nombre debe tener entre 1 y 40 caracteres" };
  if (!Number.isInteger(input.max) || input.max < 1 || input.max > MAX_RESOURCE) return { ok: false, error: `El máximo debe ser un entero entre 1 y ${MAX_RESOURCE}` };
  // Recarga generalizada (catalogo-recursos-clase.md §2.1). Si el corto repone todo, la cantidad no importa.
  const fullRecoveryOnShortRest = input.fullRecoveryOnShortRest === true;
  const shortRestRecoveryAmount = fullRecoveryOnShortRest ? 0 : input.shortRestRecoveryAmount;
  if (!Number.isInteger(shortRestRecoveryAmount) || shortRestRecoveryAmount < 0 || shortRestRecoveryAmount > input.max)
    return { ok: false, error: "Los usos que vuelven con descanso corto deben estar entre 0 y el máximo" };
  const level = input.level ?? null;
  if (level !== null && (!Number.isInteger(level) || level < 1 || level > 9)) return { ok: false, error: "El nivel del espacio debe estar entre 1 y 9" };

  try {
    await prisma.characterResource.create({
      data: { templateId, name, max: input.max, used: 0, shortRestRecoveryAmount, fullRecoveryOnShortRest, level },
    });
  } catch (err) {
    if (typeof err === "object" && err && "code" in err && (err as { code: string }).code === "P2002") {
      return { ok: false, error: "Ya existe un recurso con ese nombre" };
    }
    throw err;
  }
  revalidatePath(`/campaigns/${template.campaignId}/templates`);
  return { ok: true };
}

/** Cambia el máximo. Si baja por debajo de lo usado, falla (no recorta en silencio). DM. */
export async function updateResourceMax(resourceId: string, max: number): Promise<ResourceResult> {
  const res = await resourceWithTemplate(resourceId);
  if (!res) return { ok: false, error: "No autorizado" };

  const g = await guard(() => requireCampaignDmAction(res.template.campaignId));
  if (!g.ok) return g;

  if (!Number.isInteger(max) || max < 1 || max > MAX_RESOURCE) return { ok: false, error: `El máximo debe ser un entero entre 1 y ${MAX_RESOURCE}` };
  if (max < res.used) return { ok: false, error: `Hay ${res.used} usados; el máximo no puede bajar de eso` };

  await prisma.characterResource.update({ where: { id: res.id }, data: { max } });
  revalidatePath(`/campaigns/${res.template.campaignId}/templates`);
  return { ok: true };
}

/**
 * C6 — completa los espacios de conjuro desde la tabla para el nivel actual del
 * personaje. DM. El plan se recalcula acá con lo que hay en la base (no con lo
 * que vio el navegador) y se aplica todo junto. Ver domain/character/spellSlots.ts.
 */
export async function fillSpellSlots(templateId: string, casterType: CasterType): Promise<ResourceResult> {
  const template = await prisma.characterTemplate.findUnique({
    where:  { id: templateId },
    select: {
      campaignId: true, level: true, characterClass: true,
      resources: { select: { id: true, name: true, level: true, max: true, used: true, fullRecoveryOnShortRest: true } },
    },
  });
  if (!template) return { ok: false, error: "No autorizado" };

  const g = await guard(() => requireCampaignDmAction(template.campaignId));
  if (!g.ok) return g;

  if (!casterOptions(template.characterClass).includes(casterType)) {
    return { ok: false, error: "Esa clase no tiene espacios de conjuro de ese tipo" };
  }

  let plan;
  try {
    plan = planSlots(casterType, template.level, template.resources);
  } catch (err) {
    return { ok: false, error: err instanceof RangeError ? err.message : "No se pudo calcular la tabla" };
  }
  if (plan.create.length === 0 && plan.update.length === 0) {
    return { ok: false, error: "Los espacios ya están como dice la tabla" };
  }

  try {
    await prisma.$transaction([
      ...plan.create.map((r) =>
        prisma.characterResource.create({
          data: {
            templateId, name: r.name, level: r.level, max: r.max, used: 0,
            fullRecoveryOnShortRest: r.fullRecoveryOnShortRest, shortRestRecoveryAmount: 0,
          },
        })
      ),
      ...plan.update.map((u) =>
        prisma.characterResource.update({
          where: { id: u.id },
          data:  { max: u.max, level: u.level, used: u.newUsed },
        })
      ),
    ]);
  } catch (err) {
    if (typeof err === "object" && err && "code" in err && (err as { code: string }).code === "P2002") {
      return { ok: false, error: "Ya existe un recurso con el nombre de uno de los espacios: renombralo o borralo" };
    }
    throw err;
  }
  revalidatePath(`/campaigns/${template.campaignId}/templates`);
  revalidatePath(`/campaigns/${template.campaignId}/character`);
  return { ok: true };
}

/** Borra un recurso. DM. */
export async function deleteResource(resourceId: string): Promise<ResourceResult> {
  const res = await resourceWithTemplate(resourceId);
  if (!res) return { ok: false, error: "No autorizado" };

  const g = await guard(() => requireCampaignDmAction(res.template.campaignId));
  if (!g.ok) return g;

  await prisma.characterResource.delete({ where: { id: res.id } });
  revalidatePath(`/campaigns/${res.template.campaignId}/templates`);
  return { ok: true };
}
