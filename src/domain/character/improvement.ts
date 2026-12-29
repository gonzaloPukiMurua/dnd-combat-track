// Fase D, tramo D2 (H5) — mejora de característica que reparte el jugador.
// Reglas confirmadas por Gonzalo contra el PHB 2024 el 2026-12-28 (fase-d-plan.md §5):
// +2 a una característica o +1 a dos, sin pasar de 20; si sube el modificador de CON,
// los PG máximos suben 1 por nivel por cada punto de modificador ganado.
// Sin imports en tiempo de ejecución: se prueba con `npm test`.

import type { Ability } from "./rules";

export const IMPROVEMENT_ABILITIES: readonly Ability[] = ["str", "dex", "con", "int", "wis", "cha"];
/** Tope de una característica con la mejora. */
export const IMPROVEMENT_SCORE_MAX = 20;
/** Largo máximo de la nota del DM al resolver la mejora a mano. */
export const IMPROVEMENT_NOTE_MAX = 200;

export type Scores = Record<Ability, number>;
/** Lo que eligió el jugador: {"str": 2} o {"dex": 1, "con": 1}. */
export type ImprovementChoice = Partial<Record<Ability, number>>;

function modifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

/** Por qué la elección no vale; null si vale. */
export function improvementError(scores: Scores, choice: ImprovementChoice): string | null {
  const entries = Object.entries(choice) as [string, unknown][];
  if (!entries.every(([k]) => (IMPROVEMENT_ABILITIES as readonly string[]).includes(k))) {
    return "Característica inválida";
  }
  const values = entries.map(([, v]) => v);
  const shapeOk =
    (values.length === 1 && values[0] === 2) ||
    (values.length === 2 && values[0] === 1 && values[1] === 1);
  if (!shapeOk) return "Elegí +2 a una característica o +1 a dos distintas";
  for (const [k, v] of entries as [Ability, number][]) {
    if (scores[k] + v > IMPROVEMENT_SCORE_MAX) {
      return `Ninguna característica puede pasar de ${IMPROVEMENT_SCORE_MAX}`;
    }
  }
  return null;
}

/** Características después de la mejora (no valida: llamar antes a improvementError). */
export function applyImprovement(scores: Scores, choice: ImprovementChoice): Scores {
  const next = { ...scores };
  for (const [k, v] of Object.entries(choice) as [Ability, number][]) next[k] += v;
  return next;
}

/** PG máximos que suma la mejora: nivel × puntos de modificador de CON ganados. */
export function conHpChange(level: number, conBefore: number, conAfter: number): number {
  return level * (modifier(conAfter) - modifier(conBefore));
}

const SHORT: Record<Ability, string> = { str: "FUE", dex: "DES", con: "CON", int: "INT", wis: "SAB", cha: "CAR" };

/**
 * Texto del historial para una mejora aplicada, desde lo guardado en
 * improvementChoice ({ scores, maxHpChange }). null si el dato no tiene esa forma.
 */
export function improvementSummary(stored: unknown): string | null {
  if (typeof stored !== "object" || stored === null) return null;
  const { scores, maxHpChange } = stored as { scores?: unknown; maxHpChange?: unknown };
  if (typeof scores !== "object" || scores === null) return null;
  const parts = Object.entries(scores)
    .filter(([k, v]) => Object.hasOwn(SHORT, k) && typeof v === "number")
    .map(([k, v]) => `${SHORT[k as Ability]} +${v}`);
  if (parts.length === 0) return null;
  if (typeof maxHpChange === "number" && maxHpChange > 0) parts.push(`+${maxHpChange} PV máx.`);
  return parts.join(", ");
}
