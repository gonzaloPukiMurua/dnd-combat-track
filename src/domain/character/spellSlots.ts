// C6 — espacios de conjuro desde la tabla (v2-historias.md §6.1, catalogo-recursos-clase.md §5).
// Tabla confirmada por Gonzalo contra el PHB 2024 el 2026-12-27, niveles 1 a 7.
// Sin imports en tiempo de ejecución: se prueba con `npm test`.

export type CasterType = "FULL" | "HALF" | "PACT" | "THIRD";

export const MAX_TABLE_LEVEL = 7;
export const PACT_ROW_NAME = "Espacios de pacto";

export const CASTER_LABELS: Record<CasterType, string> = {
  FULL: "Lanzador completo",
  HALF: "Medio lanzador",
  PACT: "Magia de pacto",
  THIRD: "Tercio de lanzador",
};

// Cantidad de espacios por nivel de hechizo (índice 0 = nivel 1), por nivel de personaje.
const FULL: Record<number, number[]> = {
  1: [2], 2: [3], 3: [4, 2], 4: [4, 3], 5: [4, 3, 2], 6: [4, 3, 3], 7: [4, 3, 3, 1],
};
const HALF: Record<number, number[]> = {
  1: [2], 2: [2], 3: [3], 4: [3], 5: [4, 2], 6: [4, 2], 7: [4, 3],
};
const THIRD: Record<number, number[]> = {
  1: [], 2: [], 3: [2], 4: [3], 5: [3], 6: [3], 7: [4, 2],
};
// Brujo: N espacios, todos del mismo nivel; se recuperan con descanso corto.
const PACT: Record<number, { count: number; slotLevel: number }> = {
  1: { count: 1, slotLevel: 1 }, 2: { count: 2, slotLevel: 1 }, 3: { count: 2, slotLevel: 2 },
  4: { count: 2, slotLevel: 2 }, 5: { count: 2, slotLevel: 3 }, 6: { count: 2, slotLevel: 3 },
  7: { count: 2, slotLevel: 4 },
};

/** Tipo de lanzador que sale de la clase. Guerrero y Pícaro solo lo son con subclase (tercio, a mano). */
export function casterTypeForClass(characterClass: string | null): CasterType | null {
  switch (characterClass) {
    case "BARD": case "CLERIC": case "DRUID": case "SORCERER": case "WIZARD": return "FULL";
    case "PALADIN": case "RANGER": case "ARTIFICER": return "HALF";
    case "WARLOCK": return "PACT";
    default: return null;
  }
}

/** Clases que pueden ser tercio de lanzador según la subclase (Caballero Arcano, Embaucador Arcano). */
export function canBeThirdCaster(characterClass: string | null): boolean {
  return characterClass === "FIGHTER" || characterClass === "ROGUE";
}

/** Tipos que el DM puede elegir para esa clase. Vacío: la clase no tiene espacios. */
export function casterOptions(characterClass: string | null): CasterType[] {
  const own = casterTypeForClass(characterClass);
  if (own) return [own];
  return canBeThirdCaster(characterClass) ? ["THIRD"] : [];
}

export type SlotRow = {
  name: string;
  level: number;
  max: number;
  fullRecoveryOnShortRest: boolean;
};

export function slotRowName(slotLevel: number): string {
  return `Espacios de nivel ${slotLevel}`;
}

/** Filas que corresponden según la tabla. Error si el nivel está fuera de la tabla. */
export function slotsFor(type: CasterType, characterLevel: number): SlotRow[] {
  if (!Number.isInteger(characterLevel) || characterLevel < 1 || characterLevel > MAX_TABLE_LEVEL) {
    throw new RangeError(`La tabla de espacios llega hasta nivel ${MAX_TABLE_LEVEL}`);
  }
  if (type === "PACT") {
    const p = PACT[characterLevel];
    return [{ name: PACT_ROW_NAME, level: p.slotLevel, max: p.count, fullRecoveryOnShortRest: true }];
  }
  const table = type === "FULL" ? FULL : type === "HALF" ? HALF : THIRD;
  return table[characterLevel].map((count, i) => ({
    name: slotRowName(i + 1),
    level: i + 1,
    max: count,
    fullRecoveryOnShortRest: false,
  }));
}

export type ExistingResource = {
  id: string;
  name: string;
  level: number | null;
  max: number;
  used: number;
  fullRecoveryOnShortRest: boolean;
};

export type SlotPlan = {
  create: SlotRow[];
  update: { id: string; name: string; level: number; fromLevel: number; fromMax: number; max: number; used: number; newUsed: number }[];
  unchanged: { id: string; name: string }[];
  /** Filas de espacios que la tabla no prevé: no se tocan, se avisan. */
  untouched: { id: string; name: string }[];
};

/**
 * Qué hay que crear y ajustar para dejar los espacios como dice la tabla.
 * Una fila existente cuenta como espacio si tiene nivel. Se empareja:
 * - Pacto: por nombre "Espacios de pacto" o, si no está, la única fila con nivel
 *   que se recupera con descanso corto.
 * - Resto: por nivel del espacio, entre las filas que no son de pacto.
 * Dos filas candidatas para el mismo lugar → error: el DM tiene que dejar una.
 * Si el máximo baja por debajo de lo usado, los usados se recortan.
 */
export function planSlots(type: CasterType, characterLevel: number, existing: ExistingResource[]): SlotPlan {
  const target = slotsFor(type, characterLevel);
  const slotRows = existing.filter((r) => r.level !== null);
  const plan: SlotPlan = { create: [], update: [], unchanged: [], untouched: [] };
  const used = new Set<string>();

  for (const row of target) {
    let candidates: ExistingResource[];
    if (type === "PACT") {
      const byName = slotRows.filter((r) => r.name === PACT_ROW_NAME);
      candidates = byName.length > 0 ? byName : slotRows.filter((r) => r.fullRecoveryOnShortRest);
    } else {
      candidates = slotRows.filter((r) => r.level === row.level && !r.fullRecoveryOnShortRest);
    }
    if (candidates.length > 1) {
      throw new RangeError(
        `Hay ${candidates.length} recursos que podrían ser "${row.name}" (${candidates.map((c) => c.name).join(", ")}): dejá uno y volvé a probar`,
      );
    }
    const match = candidates[0];
    if (!match) {
      plan.create.push(row);
      continue;
    }
    used.add(match.id);
    if (match.max === row.max && match.level === row.level) {
      plan.unchanged.push({ id: match.id, name: match.name });
    } else {
      plan.update.push({
        id: match.id, name: match.name, level: row.level, fromLevel: match.level ?? row.level,
        fromMax: match.max, max: row.max, used: match.used, newUsed: Math.min(match.used, row.max),
      });
    }
  }

  for (const r of slotRows) if (!used.has(r.id)) plan.untouched.push({ id: r.id, name: r.name });
  return plan;
}

/** Texto corto del plan para mostrarle al DM antes de confirmar. */
export function planSummary(plan: SlotPlan): string[] {
  const lines: string[] = [];
  for (const c of plan.create) lines.push(`Crear "${c.name}" con ${c.max}`);
  for (const u of plan.update) {
    const parts = [];
    if (u.fromMax !== u.max) parts.push(`máximo ${u.fromMax} → ${u.max}`);
    if (u.fromLevel !== u.level) parts.push(`nivel ${u.fromLevel} → ${u.level}`);
    if (u.newUsed !== u.used) parts.push(`usados ${u.used} → ${u.newUsed}`);
    lines.push(`"${u.name}": ${parts.join(", ")}`);
  }
  for (const t of plan.untouched) lines.push(`"${t.name}" no está en la tabla: queda como está`);
  return lines;
}
