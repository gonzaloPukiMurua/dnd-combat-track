"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireCampaignDmAction, UnauthorizedError } from "@/lib/auth/action-guards";
import {
  armorFromRow, nameKey, spellFromRow, weaponFromRow,
  type ArmorData, type Converted, type Row, type SpellData, type WeaponData,
} from "@/domain/catalog/convert";
import { syncWeaponActions } from "@/lib/actions/internal/weaponActions";

// Fase C, tramo C5 (H17) — el DM crea, edita y borra hechizos, armas y armaduras
// de SU campaña. Los globales no se tocan nunca: para cambiar uno, se clona
// (el formulario llega precargado y se guarda como ítem nuevo de la campaña).
//
// El formulario manda las mismas columnas que la planilla, así que valida
// spellFromRow/weaponFromRow/armorFromRow con las mismas reglas que la carga.
// El contenido propio se guarda como verificado: lo decide el DM, no el libro.
// Contrato { ok, error }: no tira hacia el cliente.

export type CatalogKind = "spell" | "weapon" | "armor";
type Result = { ok: true } | { ok: false; error: string };

const WITH_ARTICLE: Record<CatalogKind, string> = { spell: "un hechizo", weapon: "un arma", armor: "una armadura" };

async function guard(campaignId: string): Promise<Result | null> {
  try {
    await requireCampaignDmAction(campaignId);
    return null;
  } catch (err) {
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    throw err;
  }
}

/** Nombres de la campaña para este catálogo, para frenar "Látigo" vs "Latigo". */
async function ownNames(kind: CatalogKind, campaignId: string): Promise<{ id: string; name: string }[]> {
  const args = { where: { campaignId }, select: { id: true, name: true } };
  if (kind === "spell") return prisma.spell.findMany(args);
  if (kind === "weapon") return prisma.weapon.findMany(args);
  return prisma.armor.findMany(args);
}

async function findOwn(kind: CatalogKind, id: string) {
  const args = { where: { id }, select: { campaignId: true } };
  if (kind === "spell") return prisma.spell.findUnique(args);
  if (kind === "weapon") return prisma.weapon.findUnique(args);
  return prisma.armor.findUnique(args);
}

function revalidate(campaignId: string) {
  revalidatePath(`/campaigns/${campaignId}/catalogo`);
}

/**
 * Crea (sin id) o edita (con id) un ítem propio de la campaña. Editar solo vale
 * para ítems de esta campaña; un global devuelve error.
 */
export async function saveCatalogItem(campaignId: string, kind: CatalogKind, row: Row, id?: string): Promise<Result> {
  const denied = await guard(campaignId);
  if (denied) return denied;
  if (kind !== "spell" && kind !== "weapon" && kind !== "armor") return { ok: false, error: "Catálogo inválido" };

  if (id) {
    const existing = await findOwn(kind, id);
    if (!existing || existing.campaignId !== campaignId) {
      return { ok: false, error: `Solo se pueden editar los ítems de la campaña; para cambiar ${WITH_ARTICLE[kind]} global, clonalo` };
    }
  }

  const input: Row = { ...row, "Verificado": "Sí" };
  const converted: Converted<SpellData | WeaponData | ArmorData> =
    kind === "spell" ? spellFromRow(input) : kind === "weapon" ? weaponFromRow(input) : armorFromRow(input);
  if (!converted.ok) return { ok: false, error: converted.error };

  const key = nameKey(converted.data.name);
  const clash = (await ownNames(kind, campaignId)).find((n) => n.id !== id && nameKey(n.name) === key);
  if (clash) return { ok: false, error: `La campaña ya tiene un ítem llamado "${clash.name}"` };

  try {
    if (kind === "spell") {
      const data = converted.data as SpellData;
      const payload = { ...data, classes: data.classes as Prisma.SpellCreateInput["classes"] };
      if (id) await prisma.spell.update({ where: { id }, data: payload });
      else await prisma.spell.create({ data: { ...payload, campaignId } });
    } else if (kind === "weapon") {
      const data = converted.data as WeaponData;
      if (id) {
        await prisma.weapon.update({ where: { id }, data });
        // Los ataques generados por esta arma dependen de su daño y propiedades.
        const users = await prisma.characterWeapon.findMany({ where: { weaponId: id }, select: { templateId: true } });
        for (const u of users) await syncWeaponActions(u.templateId);
      } else {
        await prisma.weapon.create({ data: { ...data, campaignId } });
      }
    } else {
      const data = converted.data as ArmorData;
      if (id) await prisma.armor.update({ where: { id }, data });
      else await prisma.armor.create({ data: { ...data, campaignId } });
    }
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { ok: false, error: "La campaña ya tiene un ítem con ese nombre" };
    }
    throw err;
  }

  revalidate(campaignId);
  return { ok: true };
}

/**
 * Borra un ítem propio de la campaña. Si algún personaje lo tiene asignado, no
 * se borra: el DM lo quita primero (así nunca desaparecen acciones o CA de un
 * personaje sin que lo vea).
 */
export async function deleteCatalogItem(campaignId: string, kind: CatalogKind, id: string): Promise<Result> {
  const denied = await guard(campaignId);
  if (denied) return denied;

  const existing = await findOwn(kind, id);
  if (!existing || existing.campaignId !== campaignId) {
    return { ok: false, error: "Solo se pueden borrar los ítems de la campaña" };
  }

  let inUse = 0;
  if (kind === "spell") inUse = await prisma.characterSpell.count({ where: { spellId: id } });
  else if (kind === "weapon") inUse = await prisma.characterWeapon.count({ where: { weaponId: id } });
  else inUse = await prisma.characterTemplate.count({ where: { OR: [{ armorId: id }, { shieldId: id }] } });
  if (inUse > 0) {
    return { ok: false, error: `Lo usa${inUse > 1 ? "n" : ""} ${inUse} personaje${inUse > 1 ? "s" : ""}: quitalo de su ficha antes de borrarlo` };
  }

  // Acotado al id verificado arriba como propio de esta campaña: como máximo una fila.
  if (kind === "spell") await prisma.spell.deleteMany({ where: { id, campaignId } });
  else if (kind === "weapon") await prisma.weapon.deleteMany({ where: { id, campaignId } });
  else await prisma.armor.deleteMany({ where: { id, campaignId } });

  revalidate(campaignId);
  return { ok: true };
}
