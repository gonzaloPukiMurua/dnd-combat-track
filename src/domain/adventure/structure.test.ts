// Tests de la estructura de aventuras (src/domain/adventure/structure.ts).
//   node --experimental-strip-types --test src/domain/adventure/structure.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const a = require("./structure.ts") as typeof import("./structure");

const ctx = {
  blockId: "b1",
  adventureBlockIds: ["b1", "b2", "b3"],
  skills: ["Atletismo", "Sigilo"],
  abilities: ["str", "dex", "con", "int", "wis", "cha"],
  monsterIds: new Set(["m1"]),
  templateIds: new Set(["t1"]),
};
const base = { title: "La puerta", kind: "CHECKS", scene: "Una puerta.", checks: [], enemies: [], nextIds: [] };

function ok(r: ReturnType<typeof a.validateBlockInput>) {
  assert.equal(r.ok, true, r.ok ? "" : r.error);
  return (r as Extract<typeof r, { ok: true }>).data;
}

test("estado: se edita salvo terminada; se borra en borrador o terminada", () => {
  assert.equal(a.canEditAdventure("ACTIVE"), true);
  assert.equal(a.canEditAdventure("FINISHED"), false);
  assert.equal(a.canDeleteAdventure("DRAFT"), true);
  assert.equal(a.canDeleteAdventure("FINISHED"), true);
  assert.equal(a.canDeleteAdventure("PENDING"), false);
  assert.equal(a.canDeleteAdventure("ACTIVE"), false);
});

test("validateAdventureInput: título obligatorio y con tope; resumen opcional", () => {
  assert.equal(a.validateAdventureInput({ title: "  " }).ok, false);
  assert.equal(a.validateAdventureInput({ title: "x".repeat(a.MAX_TITLE + 1) }).ok, false);
  const r = a.validateAdventureInput({ title: " La cripta ", summary: "  " });
  assert.deepEqual(r, { ok: true, data: { title: "La cripta", summary: null } });
});

test("bloque de pruebas: habilidades y salvaciones con CD", () => {
  const d = ok(a.validateBlockInput({
    ...base,
    checks: [{ kind: "SKILL", skill: "Sigilo", dc: 12 }, { kind: "SAVE", ability: "dex", dc: 14 }],
  }, ctx));
  assert.deepEqual(d.checks, [
    { kind: "SKILL", skill: "Sigilo", ability: null, dc: 12 },
    { kind: "SAVE", skill: null, ability: "dex", dc: 14 },
  ]);
  assert.equal(a.validateBlockInput({ ...base, checks: [{ kind: "SKILL", skill: "Volar", dc: 12 }] }, ctx).ok, false);
  assert.equal(a.validateBlockInput({ ...base, checks: [{ kind: "SAVE", ability: "luck", dc: 12 }] }, ctx).ok, false);
  assert.equal(a.validateBlockInput({ ...base, checks: [{ kind: "SKILL", skill: "Sigilo", dc: 31 }] }, ctx).ok, false);
});

test("lo que no corresponde al tipo se descarta", () => {
  const combat = ok(a.validateBlockInput({
    ...base, kind: "COMBAT", expectedAnswer: "el mayordomo",
    checks: [{ kind: "SKILL", skill: "Sigilo", dc: 12 }],
    enemies: [{ source: "monster", id: "m1", quantity: 3, optional: false }],
  }, ctx));
  assert.deepEqual(combat.checks, []);
  assert.equal(combat.expectedAnswer, null);
  assert.equal(combat.enemies.length, 1);
  const deduction = ok(a.validateBlockInput({ ...base, kind: "DEDUCTION", expectedAnswer: " el mayordomo ", enemies: [{ source: "monster", id: "m1", quantity: 1, optional: false }] }, ctx));
  assert.equal(deduction.expectedAnswer, "el mayordomo");
  assert.deepEqual(deduction.enemies, []);
});

test("enemigos: solo de la lista, cantidad 1–20, sin filas repetidas", () => {
  const combat = { ...base, kind: "COMBAT" };
  assert.equal(a.validateBlockInput({ ...combat, enemies: [{ source: "template", id: "t9", quantity: 1, optional: false }] }, ctx).ok, false);
  assert.equal(a.validateBlockInput({ ...combat, enemies: [{ source: "monster", id: "m1", quantity: 0, optional: false }] }, ctx).ok, false);
  assert.equal(a.validateBlockInput({ ...combat, enemies: [
    { source: "monster", id: "m1", quantity: 1, optional: false },
    { source: "monster", id: "m1", quantity: 2, optional: false },
  ] }, ctx).ok, false);
  // El mismo monstruo, una parte opcional: dos filas válidas.
  const d = ok(a.validateBlockInput({ ...combat, enemies: [
    { source: "monster", id: "m1", quantity: 2, optional: false },
    { source: "monster", id: "m1", quantity: 1, optional: true },
  ] }, ctx));
  assert.equal(d.enemies.length, 2);
});

test("siguientes: de la misma aventura, sin sí mismo, sin repetir", () => {
  assert.deepEqual(ok(a.validateBlockInput({ ...base, nextIds: ["b2", "b2", "b3"] }, ctx)).nextIds, ["b2", "b3"]);
  assert.equal(a.validateBlockInput({ ...base, nextIds: ["b1"] }, ctx).ok, false);
  assert.equal(a.validateBlockInput({ ...base, nextIds: ["otro"] }, ctx).ok, false);
});

test("parseClues: una por línea, sin vacías", () => {
  assert.deepEqual(a.parseClues("Huellas\r\n\n  Sangre seca  \n"), ["Huellas", "Sangre seca"]);
  assert.deepEqual(a.parseClues(null), []);
});

const shape = (id: string, nextIds: string[], kind: "CHECKS" | "COMBAT" = "CHECKS", enemyCount = 0) => ({ id, title: id.toUpperCase(), kind, nextIds, enemyCount });

test("reachableFrom: sigue las ramas y tolera ciclos", () => {
  const blocks = [shape("a", ["b", "c"]), shape("b", ["a"]), shape("c", []), shape("d", [])];
  assert.deepEqual([...a.reachableFrom("a", blocks)].sort(), ["a", "b", "c"]);
});

test("adventureWarnings: inicio, inalcanzables, sin final, combate vacío", () => {
  assert.deepEqual(a.adventureWarnings(null, []), ["La aventura todavía no tiene bloques"]);
  assert.deepEqual(a.adventureWarnings(null, [shape("a", [])]), ["Falta elegir el bloque inicial"]);
  assert.deepEqual(a.adventureWarnings("a", [shape("a", ["b"]), shape("b", [])]), []);
  const w = a.adventureWarnings("a", [shape("a", ["b"]), shape("b", ["a"]), shape("x", [], "COMBAT")]);
  assert.deepEqual(w, [
    "No se llega desde el inicio a: X",
    "Desde el inicio no se llega a ningún final (bloque sin siguientes)",
    "Combate sin enemigos: X",
  ]);
});
