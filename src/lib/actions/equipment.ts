"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireCampaignDmAction, UnauthorizedError } from "@/lib/auth/action-guards";
import { canUseCatalogItem } from "@/domain/catalog/spells";
import { suggestedAc } from "@/domain/catalog/equipment";
import { abilityModifier } from "@/domain/character/rules";
import { syncWeaponActions } from "@/lib/actions/internal/weaponActions";

// Fase C, tramo C3 — armas, armadura y escudo del personaje. Solo el DM de la
// campaña (D-17: lo mecánico es del DM). Las armas y armaduras tienen que ser
// globales o de la misma campaña. Contrato { ok, error, warnings }.

type EquipmentResult = { ok: true; warnings?: string[] } | { ok: false; error: string };

async function dmTemplate(templateId: string): Promise<{ campaignId: string } | { ok: false; error: string }> {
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

// ─── Armas ───────────────────────────────────────────────────────────────────

export async function assignWeapon(templateId: string, weaponId: string, proficient: boolean): Promise<EquipmentResult> {
  const t = await dmTemplate(templateId);
  if ("ok" in t) return t;
  const weapon = await prisma.weapon.findUnique({ where: { id: weaponId }, select: { campaignId: true } });
  if (!weapon || !canUseCatalogItem({ spellCampaignId: weapon.campaignId, templateCampaignId: t.campaignId })) {
    return { ok: false, error: "Esa arma no está disponible en esta campaña" };
  }
  try {
    await prisma.characterWeapon.create({ data: { templateId, weaponId, proficient: proficient === true } });
  } catch (err) {
    if (typeof err === "object" && err && "code" in err && (err as { code: string }).code === "P2002") {
      return { ok: false, error: "El personaje ya tiene esa arma" };
    }
    throw err;
  }
  const warnings = await syncWeaponActions(templateId);
  revalidate(t.campaignId, templateId);
  return { ok: true, warnings };
}

/** Busca el arma asignada y verifica que quien llama sea DM de su campaña. */
async function dmWeapon(characterWeaponId: string) {
  const cw = await prisma.characterWeapon.findUnique({
    where:  { id: characterWeaponId },
    select: { id: true, templateId: true, actionId: true },
  });
  if (!cw) return { ok: false as const, error: "No autorizado" };
  const t = await dmTemplate(cw.templateId);
  if ("ok" in t) return t;
  return { cw, campaignId: t.campaignId };
}

export async function setWeaponProficient(characterWeaponId: string, proficient: boolean): Promise<EquipmentResult> {
  const r = await dmWeapon(characterWeaponId);
  if ("ok" in r) return r;
  await prisma.characterWeapon.update({ where: { id: r.cw.id }, data: { proficient: proficient === true } });
  const warnings = await syncWeaponActions(r.cw.templateId);
  revalidate(r.campaignId, r.cw.templateId);
  return { ok: true, warnings };
}

export async function unassignWeapon(characterWeaponId: string): Promise<EquipmentResult> {
  const r = await dmWeapon(characterWeaponId);
  if ("ok" in r) return r;
  // Se borra el arma asignada y la acción que generó, acotado a sus dos IDs.
  await prisma.$transaction([
    prisma.characterWeapon.delete({ where: { id: r.cw.id } }),
    ...(r.cw.actionId ? [prisma.templateAction.deleteMany({ where: { id: r.cw.actionId, characterTemplateId: r.cw.templateId } })] : []),
  ]);
  revalidate(r.campaignId, r.cw.templateId);
  return { ok: true };
}

// ─── Armadura y escudo ───────────────────────────────────────────────────────

export async function setArmor(templateId: string, armorId: string | null, shieldId: string | null): Promise<EquipmentResult> {
  const t = await dmTemplate(templateId);
  if ("ok" in t) return t;
  for (const [id, wantShield] of [[armorId, false], [shieldId, true]] as const) {
    if (!id) continue;
    const a = await prisma.armor.findUnique({ where: { id }, select: { campaignId: true, armorType: true } });
    if (!a || !canUseCatalogItem({ spellCampaignId: a.campaignId, templateCampaignId: t.campaignId })) {
      return { ok: false, error: "Esa armadura no está disponible en esta campaña" };
    }
    if ((a.armorType === "Escudo") !== wantShield) {
      return { ok: false, error: wantShield ? "Elegí un escudo" : "El escudo va en su propio campo" };
    }
  }
  await prisma.characterTemplate.update({ where: { id: templateId }, data: { armorId: armorId || null, shieldId: shieldId || null } });
  revalidate(t.campaignId, templateId);
  return { ok: true };
}

/** La CA del personaje (baseAc) pasa a ser la sugerida por su armadura, escudo y DES. */
export async function applySuggestedAc(templateId: string): Promise<EquipmentResult> {
  const t = await dmTemplate(templateId);
  if ("ok" in t) return t;
  const c = await prisma.characterTemplate.findUniqueOrThrow({
    where:  { id: templateId },
    select: { dex: true, armor: true, shield: true },
  });
  const ac = suggestedAc({ armor: c.armor, shield: c.shield, dexMod: abilityModifier(c.dex) });
  await prisma.characterTemplate.update({ where: { id: templateId }, data: { baseAc: ac } });
  revalidate(t.campaignId, templateId);
  revalidatePath(`/campaigns/${t.campaignId}/templates`);
  return { ok: true };
}
