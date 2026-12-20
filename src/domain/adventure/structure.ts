// Fase B, tramo B1 — estructura de una aventura: validación de bloques, avisos del
// recorrido y reglas de estado (docs/rework/fase-b-plan.md). Pura: sin Prisma, sin
// React y sin importar otros módulos del dominio (las listas de habilidades y
// características llegan como parámetro).

export type AdventureStatus = "DRAFT" | "PENDING" | "ACTIVE" | "FINISHED";
export type BlockKind = "CHECKS" | "DEDUCTION" | "COMBAT";
export type CheckKind = "SKILL" | "SAVE";
export type EnemySource = "monster" | "template";

export const MAX_TITLE = 120;
export const MAX_TEXT = 4000;
export const MAX_DC = 30;
export const MAX_QUANTITY = 20;

export const BLOCK_KIND_LABELS: Record<BlockKind, string> = {
  CHECKS: "Pruebas",
  DEDUCTION: "Deducción",
  COMBAT: "Combate",
};

export const STATUS_LABELS: Record<AdventureStatus, string> = {
  DRAFT: "Borrador",
  PENDING: "Pendiente",
  ACTIVE: "Activa",
  FINISHED: "Terminada",
};

// ─── Estado ──────────────────────────────────────────────────────────────────

/** Se edita en cualquier estado salvo terminada (§4.5: el DM improvisa en juego). */
export function canEditAdventure(status: AdventureStatus): boolean {
  return status !== "FINISHED";
}

/** Se borra en borrador o terminada; pendiente o activa, primero se termina. */
export function canDeleteAdventure(status: AdventureStatus): boolean {
  return status === "DRAFT" || status === "FINISHED";
}

// ─── Aventura ────────────────────────────────────────────────────────────────

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const opt = (v: string | null | undefined) => (v && v.trim() !== "" ? v.trim() : null);

export function validateAdventureInput(input: { title: string; summary?: string | null }): Result<{ title: string; summary: string | null }> {
  const title = (input.title ?? "").trim();
  if (!title) return { ok: false, error: "El título es obligatorio" };
  if (title.length > MAX_TITLE) return { ok: false, error: `El título no puede pasar de ${MAX_TITLE} caracteres` };
  const summary = opt(input.summary);
  if (summary && summary.length > MAX_TEXT) return { ok: false, error: `El resumen no puede pasar de ${MAX_TEXT} caracteres` };
  return { ok: true, data: { title, summary } };
}

// ─── Bloque ──────────────────────────────────────────────────────────────────

const TEXT_LABELS: Record<string, string> = {
  scene: "Escenario y sucesos", clues: "Pistas", consequences: "Consecuencias", rewards: "Recompensas", expectedAnswer: "Respuesta esperada",
};

export type BlockInput = {
  title: string;
  kind: string;
  scene: string;
  clues?: string | null;
  consequences?: string | null;
  rewards?: string | null;
  expectedAnswer?: string | null;
  checks: { kind: string; skill?: string | null; ability?: string | null; dc: number }[];
  enemies: { source: string; id: string; quantity: number; optional: boolean }[];
  nextIds: string[];
};

export type BlockData = {
  title: string;
  kind: BlockKind;
  scene: string;
  clues: string | null;
  consequences: string | null;
  rewards: string | null;
  expectedAnswer: string | null;
  checks: { kind: CheckKind; skill: string | null; ability: string | null; dc: number }[];
  enemies: { source: EnemySource; id: string; quantity: number; optional: boolean }[];
  nextIds: string[];
};

export type BlockContext = {
  /** El bloque que se guarda (para no enlazarlo consigo mismo). */
  blockId: string;
  /** Todos los bloques de la misma aventura. */
  adventureBlockIds: string[];
  skills: readonly string[];
  abilities: readonly string[];
  monsterIds: ReadonlySet<string>;
  templateIds: ReadonlySet<string>;
};

/**
 * Valida y normaliza un bloque. Lo que no corresponde al tipo se descarta (las
 * pruebas de un bloque que pasó a combate, la respuesta de uno que dejó de ser
 * deducción), así el formulario puede cambiar de tipo sin dejar restos.
 */
export function validateBlockInput(input: BlockInput, ctx: BlockContext): Result<BlockData> {
  const title = (input.title ?? "").trim();
  if (!title) return { ok: false, error: "El título del bloque es obligatorio" };
  if (title.length > MAX_TITLE) return { ok: false, error: `El título no puede pasar de ${MAX_TITLE} caracteres` };
  if (input.kind !== "CHECKS" && input.kind !== "DEDUCTION" && input.kind !== "COMBAT") {
    return { ok: false, error: "Tipo de bloque inválido" };
  }
  const kind = input.kind as BlockKind;

  const texts = {
    scene: (input.scene ?? "").trim(),
    clues: opt(input.clues),
    consequences: opt(input.consequences),
    rewards: opt(input.rewards),
    expectedAnswer: kind === "DEDUCTION" ? opt(input.expectedAnswer) : null,
  };
  for (const [key, value] of Object.entries(texts)) {
    if (value && value.length > MAX_TEXT) return { ok: false, error: `«${TEXT_LABELS[key]}» no puede pasar de ${MAX_TEXT} caracteres` };
  }

  const checks: BlockData["checks"] = [];
  if (kind === "CHECKS") {
    for (const c of input.checks ?? []) {
      if (!Number.isInteger(c.dc) || c.dc < 1 || c.dc > MAX_DC) return { ok: false, error: `La CD tiene que ser un entero de 1 a ${MAX_DC}` };
      if (c.kind === "SKILL") {
        if (!c.skill || !ctx.skills.includes(c.skill)) return { ok: false, error: `Habilidad desconocida: ${c.skill ?? "(vacía)"}` };
        checks.push({ kind: "SKILL", skill: c.skill, ability: null, dc: c.dc });
      } else if (c.kind === "SAVE") {
        if (!c.ability || !ctx.abilities.includes(c.ability)) return { ok: false, error: `Característica desconocida: ${c.ability ?? "(vacía)"}` };
        checks.push({ kind: "SAVE", skill: null, ability: c.ability, dc: c.dc });
      } else {
        return { ok: false, error: "Tipo de prueba inválido" };
      }
    }
  }

  const enemies: BlockData["enemies"] = [];
  if (kind === "COMBAT") {
    const seen = new Set<string>();
    for (const e of input.enemies ?? []) {
      if (e.source !== "monster" && e.source !== "template") return { ok: false, error: "Origen de enemigo inválido" };
      const known = e.source === "monster" ? ctx.monsterIds : ctx.templateIds;
      if (!known.has(e.id)) return { ok: false, error: "Ese enemigo no está disponible en esta campaña" };
      if (!Number.isInteger(e.quantity) || e.quantity < 1 || e.quantity > MAX_QUANTITY) {
        return { ok: false, error: `La cantidad tiene que ser de 1 a ${MAX_QUANTITY}` };
      }
      const key = `${e.source}:${e.id}:${e.optional}`;
      if (seen.has(key)) return { ok: false, error: "Hay un enemigo repetido: sumá la cantidad en una sola fila" };
      seen.add(key);
      enemies.push({ source: e.source, id: e.id, quantity: e.quantity, optional: Boolean(e.optional) });
    }
  }

  const nextIds = [...new Set(input.nextIds ?? [])];
  for (const id of nextIds) {
    if (id === ctx.blockId) return { ok: false, error: "Un bloque no puede seguir a sí mismo" };
    if (!ctx.adventureBlockIds.includes(id)) return { ok: false, error: "Un bloque siguiente no es de esta aventura" };
  }

  return { ok: true, data: { title, kind, ...texts, checks, enemies, nextIds } };
}

/** Pistas: una por línea, sin líneas vacías (§4.9). */
export function parseClues(text: string | null): string[] {
  return (text ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}

// ─── Recorrido ───────────────────────────────────────────────────────────────

export type BlockShape = { id: string; title: string; kind: BlockKind; nextIds: string[]; enemyCount: number };

/** Bloques alcanzables desde el inicial siguiendo los siguientes (incluye el inicial). */
export function reachableFrom(startId: string, blocks: BlockShape[]): Set<string> {
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const seen = new Set<string>();
  const stack = byId.has(startId) ? [startId] : [];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const next of byId.get(id)?.nextIds ?? []) if (!seen.has(next)) stack.push(next);
  }
  return seen;
}

/**
 * Avisos para el DM. No bloquean guardar: una aventura a medio armar es normal
 * en borrador. B2 los usa para no dejar pasar a pendiente una que no se puede jugar.
 */
export function adventureWarnings(startBlockId: string | null, blocks: BlockShape[]): string[] {
  if (blocks.length === 0) return ["La aventura todavía no tiene bloques"];
  const warnings: string[] = [];
  if (!startBlockId || !blocks.some((b) => b.id === startBlockId)) {
    warnings.push("Falta elegir el bloque inicial");
  } else {
    const reach = reachableFrom(startBlockId, blocks);
    const lost = blocks.filter((b) => !reach.has(b.id)).map((b) => b.title);
    if (lost.length > 0) warnings.push(`No se llega desde el inicio a: ${lost.join(", ")}`);
    if (![...reach].some((id) => blocks.find((b) => b.id === id)?.nextIds.length === 0)) {
      warnings.push("Desde el inicio no se llega a ningún final (bloque sin siguientes)");
    }
  }
  const emptyCombat = blocks.filter((b) => b.kind === "COMBAT" && b.enemyCount === 0).map((b) => b.title);
  if (emptyCombat.length > 0) warnings.push(`Combate sin enemigos: ${emptyCombat.join(", ")}`);
  return warnings;
}
