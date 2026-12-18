// Fase C, tramo C4 (D-16) — arma la acción de combate de un hechizo asignado.
// Pura: sin Prisma, sin React y sin importar otros módulos del dominio (la CD, el
// ataque y el modificador de lanzamiento llegan ya calculados).
//
// El resultado es un borrador: el DM lo ve antes de crearlo y puede corregir la
// fórmula. Lo que no se puede deducir del catálogo con seguridad (daño extra por
// nivel con otro dado, "+1 rayo por nivel") no se inventa: se avisa.

export type SpellActionKind = "ATTACK" | "SAVE" | "HEAL";
export type SpellActionEconomy = "ACTION" | "BONUS_ACTION" | "REACTION";

export type SpellForAction = {
  name: string;
  level: number;
  castingTime: string;
  damage: string | null;
  damageType: string | null;
  save: string | null;
  cantripUpgrade: string | null;
  higherLevels: string | null;
};

export type Spellcasting = { mod: number; attackBonus: number; saveDc: number };

export type SpellActionDraft = {
  name: string;
  kind: SpellActionKind;
  formula: string;
  uses: number;
  attackBonus: number | null;
  saveDc: number | null;
  saveAbility: string | null;
  damageType: string | null;
  economyType: SpellActionEconomy;
  slotLevel: number | null;
};

export type SpellActionResult =
  | { ok: true; draft: SpellActionDraft; warnings: string[] }
  | { ok: false; error: string };

// La misma gramática que domain/dice/roll.ts (NdM±K); se repite para no importar otro módulo.
const DICE = /^(\d+)d(\d+)([+-]\d+)?$/;
const MAX_SLOT = 9;

function plain(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
}

/** Tiempo de lanzamiento del catálogo → economía de acción; null si no se lanza en un turno. */
export function spellEconomy(castingTime: string): SpellActionEconomy | null {
  const t = plain(castingTime);
  if (t === "accion" || t === "1 accion") return "ACTION";
  if (t === "accion bonus" || t === "accion adicional" || t === "1 accion bonus" || t === "1 accion adicional") return "BONUS_ACTION";
  if (t === "reaccion" || t === "1 reaccion") return "REACTION";
  return null;
}

/** Tipo sugerido: con salvación → SAVE; con dados pero sin tipo de daño → curación; si no, ataque. */
export function suggestedSpellActionKind(spell: Pick<SpellForAction, "damage" | "damageType" | "save">): SpellActionKind {
  if (spell.save) return "SAVE";
  if (spell.damage && !spell.damageType) return "HEAL";
  return "ATTACK";
}

/** Niveles de espacio posibles: ninguno para trucos, del nivel del hechizo al 9 para el resto. */
export function slotLevelOptions(spellLevel: number): number[] {
  if (spellLevel <= 0) return [];
  return Array.from({ length: MAX_SLOT - spellLevel + 1 }, (_, i) => spellLevel + i);
}

/** Dados del truco según el nivel del personaje (reglas 2024: x2 en 5, x3 en 11, x4 en 17). */
function cantripTier(characterLevel: number): number {
  return 1 + (characterLevel >= 5 ? 1 : 0) + (characterLevel >= 11 ? 1 : 0) + (characterLevel >= 17 ? 1 : 0);
}

function withModifier(count: number, faces: number, modifier: number): string {
  if (modifier === 0) return `${count}d${faces}`;
  return `${count}d${faces}${modifier > 0 ? "+" : ""}${modifier}`;
}

export function spellActionDraft(
  spell: SpellForAction,
  input: { kind: SpellActionKind; slotLevel: number | null; characterLevel: number; spellcasting: Spellcasting | null },
): SpellActionResult {
  const economyType = spellEconomy(spell.castingTime);
  if (!economyType) {
    return { ok: false, error: `Se lanza en «${spell.castingTime}»: no entra en un turno de combate` };
  }
  if (!input.spellcasting) {
    return { ok: false, error: "El personaje no tiene característica de lanzamiento" };
  }
  if (!spell.damage) {
    return { ok: false, error: "El hechizo no tiene daño ni curación cargados en el catálogo" };
  }

  // "3 × (1d4+1)" o "3 × 2d6": varios proyectiles = varios usos de la misma tirada.
  let raw = spell.damage.replace(/\s+/g, "");
  let uses = 1;
  const multi = /^(\d+)[×x*]\(?(.+?)\)?$/.exec(raw);
  if (multi) {
    uses = Number(multi[1]);
    raw = multi[2];
  }
  const base = DICE.exec(raw);
  if (!base) {
    return { ok: false, error: `El daño «${spell.damage}» no es una tirada de dados (NdM o NdM±K)` };
  }
  let count = Number(base[1]);
  const faces = Number(base[2]);
  let modifier = base[3] ? Number(base[3]) : 0;
  const warnings: string[] = [];

  // Espacio: los trucos no gastan; el resto, del nivel del hechizo al 9.
  let slotLevel: number | null = null;
  if (spell.level > 0) {
    slotLevel = input.slotLevel ?? spell.level;
    if (!Number.isInteger(slotLevel) || slotLevel < spell.level || slotLevel > MAX_SLOT) {
      return { ok: false, error: `El espacio tiene que ser de nivel ${spell.level} a ${MAX_SLOT}` };
    }
  }

  if (spell.level === 0) {
    const tier = cantripTier(input.characterLevel);
    if (tier > 1) {
      if (spell.cantripUpgrade) count *= tier;
      else warnings.push("El catálogo no trae la mejora del truco: revisá los dados para este nivel");
    }
  } else if (slotLevel !== null && slotLevel > spell.level) {
    const extra = /(\d+)d(\d+)[^.]*?por cada/i.exec(spell.higherLevels ?? "");
    if (extra && Number(extra[2]) === faces) {
      count += Number(extra[1]) * (slotLevel - spell.level);
    } else {
      warnings.push("No se pudo calcular el efecto a nivel superior: revisá la fórmula");
    }
  }

  const sc = input.spellcasting;
  // Curar heridas y Palabra de sanación suman el modificador de lanzamiento; si el
  // catálogo ya trae un número fijo (Falsa vida "2d4 + 4"), se respeta ese.
  if (input.kind === "HEAL" && !base[3]) modifier = sc.mod;

  if (input.kind === "SAVE" && !spell.save) {
    return { ok: false, error: "El hechizo no tiene tirada de salvación cargada en el catálogo" };
  }

  return {
    ok: true,
    warnings,
    draft: {
      name: slotLevel !== null && slotLevel > spell.level ? `${spell.name} (nivel ${slotLevel})` : spell.name,
      kind: input.kind,
      formula: withModifier(count, faces, modifier),
      uses,
      attackBonus: input.kind === "ATTACK" ? sc.attackBonus : null,
      saveDc: input.kind === "SAVE" ? sc.saveDc : null,
      saveAbility: input.kind === "SAVE" ? spell.save : null,
      damageType: input.kind === "HEAL" ? null : spell.damageType,
      economyType,
      slotLevel,
    },
  };
}
