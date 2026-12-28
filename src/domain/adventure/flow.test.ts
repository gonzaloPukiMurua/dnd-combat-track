// Tests de estados en juego y vista del jugador (src/domain/adventure/flow.ts).
//   node --experimental-strip-types --test src/domain/adventure/flow.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const f = require("./flow.ts") as typeof import("./flow");

test("publishError: solo borrador, sin otra en curso y sin avisos", () => {
  assert.equal(f.publishError({ status: "DRAFT", warnings: [], otherInPlay: false }), null);
  assert.match(f.publishError({ status: "PENDING", warnings: [], otherInPlay: false })!, /borrador/);
  assert.match(f.publishError({ status: "DRAFT", warnings: [], otherInPlay: true })!, /Ya hay una aventura/);
  assert.match(f.publishError({ status: "DRAFT", warnings: ["Falta elegir el bloque inicial"], otherInPlay: false })!, /avisos/);
});

test("unpublish, activate y finish: cada uno desde su estado", () => {
  assert.equal(f.unpublishError("PENDING"), null);
  assert.notEqual(f.unpublishError("ACTIVE"), null);
  assert.equal(f.activateError({ status: "PENDING", startBlockId: "b1" }), null);
  assert.notEqual(f.activateError({ status: "PENDING", startBlockId: null }), null);
  assert.notEqual(f.activateError({ status: "DRAFT", startBlockId: "b1" }), null);
  assert.equal(f.finishError("ACTIVE"), null);
  assert.notEqual(f.finishError("PENDING"), null);
});

test("advanceError: solo en juego, hacia un siguiente del bloque actual", () => {
  const base = { status: "ACTIVE" as const, currentBlockId: "a", nextIds: ["b", "c"], toBlockId: "c" };
  assert.equal(f.advanceError(base), null);
  assert.match(f.advanceError({ ...base, status: "PENDING" })!, /en juego/);
  assert.match(f.advanceError({ ...base, currentBlockId: null })!, /bloque actual/);
  assert.match(f.advanceError({ ...base, nextIds: [] })!, /final/);
  assert.match(f.advanceError({ ...base, toBlockId: "z" })!, /no sigue/);
  assert.match(f.advanceError({ ...base, toBlockId: "a" })!, /no sigue/);
});

test("openCombatError: frena con el combate en preparación o en curso", () => {
  assert.match(f.openCombatError("SETUP")!, /combate abierto/);
  assert.match(f.openCombatError("ACTIVE")!, /combate abierto/);
  assert.equal(f.openCombatError("FINISHED"), null);
  assert.equal(f.openCombatError(null), null);
  assert.equal(f.openCombatError(undefined), null);
});

test("canMarkPresence: pendiente o en juego", () => {
  assert.equal(f.canMarkPresence("PENDING"), true);
  assert.equal(f.canMarkPresence("ACTIVE"), true);
  assert.equal(f.canMarkPresence("DRAFT"), false);
  assert.equal(f.canMarkPresence("FINISHED"), false);
});

test("playerBlockView: solo título, tipo, escenario y pistas reveladas", () => {
  const block = {
    title: "El acertijo", kind: "DEDUCTION" as const, scene: "Una inscripción.", clues: ["Huellas", "Sangre", "Una llave"],
    // Campos del DM que no tienen que pasar nunca al jugador:
    expectedAnswer: "Un agujero", consequences: "Se cierra la puerta", rewards: "50 pp",
  };
  const v = f.playerBlockView(block, 2);
  assert.deepEqual(v, { title: "El acertijo", kind: "DEDUCTION", scene: "Una inscripción.", clues: ["Huellas", "Sangre"] });
  assert.deepEqual(Object.keys(v).sort(), ["clues", "kind", "scene", "title"]);
  assert.deepEqual(f.playerBlockView(block, 0).clues, []);
  assert.deepEqual(f.playerBlockView(block, -3).clues, []);
  assert.deepEqual(f.playerBlockView({ ...block, clues: [] }, 5).clues, []);
});
