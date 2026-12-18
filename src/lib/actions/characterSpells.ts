"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireCampaignDmAction, UnauthorizedError } from "@/lib/auth/action-guards";
import { canAssignSpell } from "@/domain/catalog/spells";
import { spellActionDraft, type SpellActionKind } from "@/domain/catalog/spellActions";
import { rollFormula } from "@/domain/dice/roll";
import { spellcastingOf } from "@/lib/actions/internal/spellActions";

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
  // C4: las acciones creadas desde ese hechizo se van con él (mismo par de IDs).
  await prisma.templateAction.deleteMany({ where: { characterTemplateId: templateId, spellId } });
  revalidate(t.campaignId, templateId);
  return { ok: true };
}

// ─── C4 (D-16): acción de combate desde un hechizo asignado ──────────────────

export type SpellActionInput = { kind: string; slotLevel: number | null; formula?: string };

/**
 * Crea la acción de combate de un hechizo que el personaje ya tiene asignado. El
 * borrador sale del catálogo (spellActionDraft); el DM puede corregir la fórmula,
 * que tiene que seguir siendo una tirada válida.
 */
export async function createSpellAction(templateId: string, spellId: string, input: SpellActionInput): Promise<SpellResult> {
  const t = await dmTemplate(templateId);
  if ("ok" in t) return t;

  if (input.kind !== "ATTACK" && input.kind !== "SAVE" && input.kind !== "HEAL") {
    return { ok: false, error: "Tipo de acción inválido" };
  }
  // Solo hechizos asignados a este personaje: eso ya garantiza que son de su campaña o globales.
  const assigned = await prisma.characterSpell.findUnique({
    where:  { templateId_spellId: { templateId, spellId } },
    select: { spell: true },
  });
  if (!assigned) return { ok: false, error: "El personaje no tiene ese hechizo" };

  const template = await prisma.characterTemplate.findUnique({
    where:  { id: templateId },
    select: { level: true, spellcastingAbility: true, str: true, dex: true, con: true, int: true, wis: true, cha: true },
  });
  if (!template) return { ok: false, error: "No autorizado" };

  const r = spellActionDraft(assigned.spell, {
    kind: input.kind as SpellActionKind,
    slotLevel: input.slotLevel,
    characterLevel: template.level,
    spellcasting: spellcastingOf(template),
  });
  if (!r.ok) return r;

  const formula = input.formula?.replace(/\s+/g, "") || r.draft.formula;
  try {
    rollFormula(formula);
  } catch {
    return { ok: false, error: 'Notación de dados inválida. Formato esperado: NdM o NdM±K (ej. "1d8", "2d6+3").' };
  }

  const count = await prisma.templateAction.count({ where: { characterTemplateId: templateId } });
  try {
    await prisma.templateAction.create({
      data: { ...r.draft, formula, order: count, characterTemplateId: templateId, spellId },
    });
  } catch (err) {
    if (typeof err === "object" && err && "code" in err && (err as { code: string }).code === "P2002") {
      return { ok: false, error: "El personaje ya tiene una acción con ese nombre" };
    }
    throw err;
  }
  revalidate(t.campaignId, templateId);
  return { ok: true };
}
