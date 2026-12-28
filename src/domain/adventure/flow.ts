// Fase B, tramo B2 — estados de una aventura en juego y lo que ve el jugador
// (docs/rework/fase-b-plan.md §2.4–2.5, §4.1). Pura: sin Prisma ni React.

import type { AdventureStatus, BlockKind } from "./structure";

/** Borrador → pendiente: sin avisos del recorrido y sin otra aventura en curso (§4.1). */
export function publishError(input: { status: AdventureStatus; warnings: string[]; otherInPlay: boolean }): string | null {
  if (input.status !== "DRAFT") return "Solo se publica una aventura en borrador";
  if (input.otherInPlay) return "Ya hay una aventura pendiente o en juego en esta campaña: terminala primero";
  if (input.warnings.length > 0) return "Resolvé los avisos del recorrido antes de publicarla";
  return null;
}

/** Pendiente → borrador, por si el DM la publicó antes de tiempo. */
export function unpublishError(status: AdventureStatus): string | null {
  return status === "PENDING" ? null : "Solo vuelve a borrador una aventura pendiente";
}

/** Pendiente → activa: arranca en el bloque inicial. */
export function activateError(input: { status: AdventureStatus; startBlockId: string | null }): string | null {
  if (input.status !== "PENDING") return "Solo se activa una aventura pendiente";
  if (!input.startBlockId) return "Falta el bloque inicial";
  return null;
}

/** Activa → terminada. Con un combate abierto, además, openCombatError (§4.10). */
export function finishError(status: AdventureStatus): string | null {
  return status === "ACTIVE" ? null : "Solo se termina una aventura en juego";
}

/**
 * B3 (H12, D-19) — avanzar del bloque actual a uno de sus siguientes, elegido
 * por el DM. Un bloque sin siguientes es un final: desde ahí solo se termina.
 */
export function advanceError(input: {
  status: AdventureStatus;
  currentBlockId: string | null;
  nextIds: string[];
  toBlockId: string;
}): string | null {
  if (input.status !== "ACTIVE") return "Solo se avanza en una aventura en juego";
  if (!input.currentBlockId) return "La aventura no tiene bloque actual";
  if (input.nextIds.length === 0) return "Este bloque es un final: terminá la aventura";
  if (!input.nextIds.includes(input.toBlockId)) return "Ese bloque no sigue al actual";
  return null;
}

/**
 * B5 (§4.10, D-18) — mientras el combate del bloque actual siga en preparación
 * o en curso no se avanza ni se termina la aventura: al cerrarlo, sus PV y
 * condiciones quedan en las plantillas y recién ahí se sigue.
 */
export function openCombatError(combatStatus: "SETUP" | "ACTIVE" | "FINISHED" | null | undefined): string | null {
  return combatStatus === "SETUP" || combatStatus === "ACTIVE"
    ? "Hay un combate abierto en este bloque: cerralo antes de seguir"
    : null;
}

/** "Estoy presente" vale mientras la aventura espera o está en juego (también para quien llega tarde). */
export function canMarkPresence(status: AdventureStatus): boolean {
  return status === "PENDING" || status === "ACTIVE";
}

/**
 * Lo único del bloque que ve el jugador: título, tipo, escenario y las pistas ya reveladas.
 * `clues` llega ya separado con parseClues (structure.ts); acá solo se recorta.
 */
export type PlayerBlockView = { title: string; kind: BlockKind; scene: string; clues: string[] };

export function playerBlockView(
  block: { title: string; kind: BlockKind; scene: string; clues: string[] },
  revealedClues: number,
): PlayerBlockView {
  const shown = Math.max(0, Math.floor(revealedClues));
  return { title: block.title, kind: block.kind, scene: block.scene, clues: block.clues.slice(0, shown) };
}
