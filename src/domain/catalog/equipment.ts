// Fase C, tramo C3 — ataque con arma y CA sugerida. Pura: sin Prisma ni React.
// Reglas: p2-reglas-personaje.md §2.5 (bono de ataque con arma) y tipos de
// armadura del PHB 2024. Los modificadores y la competencia los calcula quien
// llama (domain/character/rules.ts) y los pasa ya resueltos.

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const hasProperty = (properties: string[], name: string) => properties.some((p) => norm(p).startsWith(norm(name)));

export type WeaponInput = { damage: string; properties: string[]; weaponType: string };

export type WeaponAttack =
  | { ok: true; ability: "str" | "dex"; attackBonus: number; formula: string }
  | { ok: false; error: string };

/**
 * Bono de ataque y fórmula de daño de un arma:
 * - A distancia: DES. Sutil: la mayor entre FUE y DES. El resto: FUE.
 * - Bono = modificador + competencia (si es competente).
 * - Daño = dados del arma + el mismo modificador.
 * Un arma de daño fijo (la cerbatana: "1") no se puede expresar como tirada.
 */
export function weaponAttack(
  weapon: WeaponInput,
  c: { strMod: number; dexMod: number; proficiencyBonus: number; proficient: boolean },
): WeaponAttack {
  const dice = weapon.damage.trim();
  if (!/^\d+d\d+$/.test(dice)) {
    return { ok: false, error: `El daño "${dice}" no es una tirada de dados: cargá esta acción a mano` };
  }
  let ability: "str" | "dex" = "str";
  if (norm(weapon.weaponType) === norm("A distancia")) ability = "dex";
  else if (hasProperty(weapon.properties, "Sutil")) ability = c.dexMod > c.strMod ? "dex" : "str";

  const mod = ability === "dex" ? c.dexMod : c.strMod;
  const attackBonus = mod + (c.proficient ? c.proficiencyBonus : 0);
  const formula = mod === 0 ? dice : `${dice}${mod > 0 ? "+" : ""}${mod}`;
  return { ok: true, ability, attackBonus, formula };
}

export type ArmorInput = { armorType: string; baseAc: number; dexCap: number | null; dexApplies: boolean };

/**
 * CA sugerida:
 * - Sin armadura: 10 + DES.
 * - Ligera: base + DES. Media: base + DES hasta el tope. Pesada: base.
 * - Escudo: suma su bonificador (+2) si está equipado.
 */
export function suggestedAc(input: { armor: ArmorInput | null; shield: { baseAc: number } | null; dexMod: number }): number {
  const { armor, shield, dexMod } = input;
  let ac: number;
  if (!armor) ac = 10 + dexMod;
  else if (!armor.dexApplies) ac = armor.baseAc;
  else ac = armor.baseAc + (armor.dexCap === null ? dexMod : Math.min(dexMod, armor.dexCap));
  return ac + (shield ? shield.baseAc : 0);
}
