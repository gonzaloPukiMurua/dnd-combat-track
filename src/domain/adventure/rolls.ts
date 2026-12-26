// Fase B, tramo B4 (H13, H15) — tiradas de la aventura, pistas y fatiga.
// Pura. El bono del personaje (habilidad o salvación, con la penalización por
// agotamiento) lo calcula quien llama con domain/character/rules: acá solo se
// resuelve el resultado (fase-b-plan.md §4.2).

/** Tope razonable del total que escribe el DM a mano. */
export const MAX_TOTAL = 60;
/** Nivel 6 de agotamiento = muerte (domain/character/rules exhaustionEffects). */
export const MAX_EXHAUSTION = 6;

export type RollInput = {
  /** d20 físico (D-14). */
  roll: number;
  /** Bono calculado del personaje, con la penalización por agotamiento. */
  bonus: number;
  dc: number;
  /** Total corregido por el DM (si el jugador ya sumó o hay un modificador extra). */
  total?: number | null;
};

export type RollResult = { ok: true; total: number; success: boolean } | { ok: false; error: string };

/** "d20 + bono = total vs CD" (§4.2). Supera la CD si el total la iguala o la pasa. */
export function resolveRoll(input: RollInput): RollResult {
  if (!Number.isInteger(input.roll) || input.roll < 1 || input.roll > 20) return { ok: false, error: "El d20 va de 1 a 20" };
  if (!Number.isInteger(input.bonus)) return { ok: false, error: "Bono inválido" };
  if (!Number.isInteger(input.dc) || input.dc < 1) return { ok: false, error: "CD inválida" };
  let total = input.roll + input.bonus;
  if (input.total !== undefined && input.total !== null) {
    if (!Number.isInteger(input.total) || input.total < -MAX_TOTAL || input.total > MAX_TOTAL) {
      return { ok: false, error: `El total tiene que ser un número entero entre −${MAX_TOTAL} y ${MAX_TOTAL}` };
    }
    total = input.total;
  }
  return { ok: true, total, success: total >= input.dc };
}

/** Fatiga (H15): quien falla la salvación de CON sube un nivel de agotamiento, hasta 6. */
export function exhaustionAfterFatigue(level: number, success: boolean): number {
  return success ? level : Math.min(MAX_EXHAUSTION, level + 1);
}

/** Revelar la siguiente pista u ocultar la última (§4.9): de a una, dentro de las que hay. */
export function revealError(revealed: number, clueCount: number, step: 1 | -1): string | null {
  if (step === 1 && revealed >= clueCount) return "Ya están todas las pistas reveladas";
  if (step === -1 && revealed <= 0) return "No hay pistas reveladas";
  return null;
}

/** Texto corto de una tirada para el historial: "14 + 3 = 17 vs CD 15". */
export function rollSummary(a: { roll: number | null; bonus: number | null; total: number | null; dc: number | null }): string {
  if (a.roll === null || a.total === null) return "";
  const bonus = a.bonus ?? 0;
  const sign = bonus < 0 ? "−" : "+";
  const corrected = a.total !== a.roll + bonus ? " (total corregido)" : "";
  return `${a.roll} ${sign} ${Math.abs(bonus)} = ${a.total}${corrected}${a.dc !== null ? ` vs CD ${a.dc}` : ""}`;
}
