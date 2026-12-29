// Fase D, tramo D1 (H14) — subir de nivel. Reglas confirmadas por Gonzalo contra el
// PHB 2024 el 2026-12-28 (fase-d-plan.md §5). Sin imports en tiempo de ejecución:
// se prueba con `npm test`. El dado de golpe y el modificador de CON los pasa quien llama.

/** D-12: tope de nivel de los personajes de jugador (mismo valor que progression.ts). */
export const LEVEL_UP_MAX = 7;
/** Tope de PG ganados en una subida: d12 + modificador +5 da 17; el margen es para reglas de mesa. */
export const MAX_HP_GAIN = 30;

/** PG por nivel con el promedio fijo del libro, según el dado de golpe. */
export const AVERAGE_HP_BY_DIE: Record<number, number> = { 6: 4, 8: 5, 10: 6, 12: 7 };

/** Promedio + modificador de CON, mínimo 1. null si no hay clase (sin dado de golpe). */
export function suggestedHpGain(hitDie: number | null, conModifier: number): number | null {
  if (hitDie === null) return null;
  const avg = AVERAGE_HP_BY_DIE[hitDie];
  if (avg === undefined) return null;
  return Math.max(1, avg + conModifier);
}

/** Niveles con mejora de característica hasta el 7: el 4 para todas, el 6 solo para el Guerrero. */
export function grantsImprovement(characterClass: string | null, level: number): boolean {
  return level === 4 || (level === 6 && characterClass === "FIGHTER");
}

/** Por qué no se puede subir de nivel; null si se puede. */
export function levelUpError(input: { type: string; level: number }): string | null {
  if (input.type !== "PLAYER") return "Solo los personajes de jugador suben de nivel con este botón";
  if (input.level >= LEVEL_UP_MAX) return `El nivel máximo de un personaje de jugador es ${LEVEL_UP_MAX}`;
  return null;
}

export function hpGainError(hpGained: number): string | null {
  if (!Number.isInteger(hpGained) || hpGained < 1 || hpGained > MAX_HP_GAIN) {
    return `Los PG ganados deben ser un entero entre 1 y ${MAX_HP_GAIN}`;
  }
  return null;
}

/**
 * PG después de subir: suben los máximos y, si el personaje no está al máximo
 * (currentHp no nulo), también los actuales. null = arranca el próximo combate con todos.
 */
export function hpAfterLevelUp(
  hp: { maxHp: number; currentHp: number | null },
  hpGained: number,
): { maxHp: number; currentHp: number | null } {
  return {
    maxHp: hp.maxHp + hpGained,
    currentHp: hp.currentHp === null ? null : hp.currentHp + hpGained,
  };
}

export type ResourceHint = { name: string; current: number; suggested: number };

/**
 * Recordatorios que no se aplican solos (fase-d-plan.md §4.5): la subclase en el
 * nivel 3 y los recursos de clase cuyo máximo sugerido por el catálogo cambia.
 */
export function levelUpReminders(input: {
  toLevel: number;
  hasSubclass: boolean;
  resourceHints: ResourceHint[];
}): string[] {
  const lines: string[] = [];
  if (input.toLevel === 3 && !input.hasSubclass) {
    lines.push("Nivel 3: el personaje elige su subclase. Se escribe en la edición del personaje.");
  }
  for (const h of input.resourceHints) {
    if (h.suggested !== h.current) {
      lines.push(`«${h.name}»: el catálogo sugiere ${h.suggested} para el nivel ${input.toLevel} (hoy tiene ${h.current}).`);
    }
  }
  return lines;
}
