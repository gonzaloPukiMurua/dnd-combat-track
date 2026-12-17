"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireCampaignDmAction, UnauthorizedError } from "@/lib/auth/action-guards";
import { canAssignSpell } from "@/domain/catalog/spells";

// Fase C, tramo C2 — el DM asigna y quita hechizos de un personaje (D-17: lo
// mecánico es del DM). El hechizo tiene que ser global o de la misma campaña
// (canAssignSpell). Contrato { ok, error }: no tira hacia el cliente.

type SpellResult = { ok: true } | { ok: false; error: string };

async function dmTemplate(templateId: string): Promise<{ campaignId: string } | SpellResult> {
  const template = await prisma.characterTemplate.findUnique({ where: { id: templateId }, select: { campaignId: true } });
  if (!template) return { ok: false, error: "No autorizado" };
  try {
    await requireCampaignDmAction(template.campaignId);
  } catch (err) {
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    throw err;
  }
  return { campaignId: template.campaignId };
}

function revalidate(campaignId: string, templateId: string) {
  revalidatePath(`/campaigns/${campaignId}/templates/${templateId}/edit`);
  revalidatePath(`/campaigns/${campaignId}/character`);
}

export async function assignSpell(templateId: string, spellId: string): Promise<SpellResult> {
  const t = await dmTemplate(templateId);
  if ("ok" in t) return t;

  const spell = await prisma.spell.findUnique({ where: { id: spellId }, select: { campaignId: true } });
  if (!spell || !canAssignSpell({ spellCampaignId: spell.campaignId, templateCampaignId: t.campaignId })) {
    return { ok: false, error: "Ese hechizo no está disponible en esta campaña" };
  }

  try {
    await prisma.characterSpell.create({ data: { templateId, spellId } });
  } catch (err) {
    if (typeof err === "object" && err && "code" in err && (err as { code: string }).code === "P2002") {
      return { ok: false, error: "El personaje ya tiene ese hechizo" };
    }
    throw err;
  }
  revalidate(t.campaignId, templateId);
  return { ok: true };
}

export async function unassignSpell(templateId: string, spellId: string): Promise<SpellResult> {
  const t = await dmTemplate(templateId);
  if ("ok" in t) return t;

  // Acotado al personaje y al hechizo: deleteMany con los dos IDs, como máximo una fila.
  await prisma.characterSpell.deleteMany({ where: { templateId, spellId } });
  revalidate(t.campaignId, templateId);
  return { ok: true };
}
