// Tests de espacios de conjuro desde la tabla (src/domain/character/spellSlots.ts, C6).
//   node --experimental-strip-types --test src/domain/character/spellSlots.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const s = require("./spellSlots.ts") as typeof import("./spellSlots");

const counts = (type: Parameters<typeof s.slotsFor>[0], level: number) =>
  s.slotsFor(type, level).map((r) => r.max);

test("tabla confirmada: lanzador completo, niveles 1 a 7", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((l) => counts("FULL", l)), [
    [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1],
  ]);
});

test("tabla confirmada: medio lanzador", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((l) => counts("HALF", l)), [
    [2], [2], [3], [3], [4, 2], [4, 2], [4, 3],
  ]);
});

test("tabla confirmada: tercio de lanzador, desde nivel 3", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((l) => counts("THIRD", l)), [
    [], [], [2], [3], [3], [3], [4, 2],
  ]);
});

test("tabla confirmada: pacto, una fila del mismo nivel que repone con descanso corto", () => {
  const rows = [1, 2, 3, 4, 5, 6, 7].map((l) => s.slotsFor("PACT", l)[0]);
  assert.deepEqual(rows.map((r) => [r.max, r.level]), [[1, 1], [2, 1], [2, 2], [2, 2], [2, 3], [2, 3], [2, 4]]);
  assert.ok(rows.every((r) => r.name === s.PACT_ROW_NAME && r.fullRecoveryOnShortRest));
});

test("las filas comunes se llaman por nivel y reponen solo con descanso largo", () => {
  assert.deepEqual(s.slotsFor("FULL", 3), [
    { name: "Espacios de nivel 1", level: 1, max: 4, fullRecoveryOnShortRest: false },
    { name: "Espacios de nivel 2", level: 2, max: 2, fullRecoveryOnShortRest: false },
  ]);
});

test("fuera de la tabla: error", () => {
  assert.throws(() => s.slotsFor("FULL", 8), /hasta nivel 7/);
  assert.throws(() => s.slotsFor("FULL", 0), RangeError);
});

test("tipo de lanzador por clase", () => {
  assert.equal(s.casterTypeForClass("WIZARD"), "FULL");
  assert.equal(s.casterTypeForClass("ARTIFICER"), "HALF");
  assert.equal(s.casterTypeForClass("WARLOCK"), "PACT");
  assert.equal(s.casterTypeForClass("FIGHTER"), null);
  assert.deepEqual(s.casterOptions("ROGUE"), ["THIRD"]);
  assert.deepEqual(s.casterOptions("BARBARIAN"), []);
  assert.deepEqual(s.casterOptions("MONK"), []);
  assert.deepEqual(s.casterOptions(null), []);
  assert.deepEqual(s.casterOptions("CLERIC"), ["FULL"]);
});

const row = (id: string, name: string, level: number | null, max: number, used = 0, short = false) =>
  ({ id, name, level, max, used, fullRecoveryOnShortRest: short });

test("plan: sin espacios cargados, crea todas las filas", () => {
  const p = s.planSlots("FULL", 5, [row("r", "Furia", null, 3)]);
  assert.deepEqual(p.create.map((c) => [c.name, c.max]), [
    ["Espacios de nivel 1", 4], ["Espacios de nivel 2", 3], ["Espacios de nivel 3", 2],
  ]);
  assert.deepEqual(p.update, []);
  assert.deepEqual(p.untouched, []); // la Furia no es un espacio
});

test("plan: empareja por nivel aunque el nombre sea otro, y ajusta el máximo", () => {
  const p = s.planSlots("FULL", 6, [row("a", "Espacio de nivel 1", 1, 4), row("b", "Nivel 2", 2, 2, 1)]);
  assert.deepEqual(p.unchanged, [{ id: "a", name: "Espacio de nivel 1" }]);
  assert.equal(p.update.length, 1);
  assert.deepEqual(p.update[0], { id: "b", name: "Nivel 2", level: 2, fromLevel: 2, fromMax: 2, max: 3, used: 1, newUsed: 1 });
  assert.deepEqual(p.create.map((c) => c.name), ["Espacios de nivel 3"]);
});

test("plan: si el máximo baja, recorta los usados", () => {
  const p = s.planSlots("HALF", 2, [row("a", "Espacios de nivel 1", 1, 4, 3)]);
  assert.deepEqual(p.update[0].newUsed, 2);
  assert.deepEqual(s.planSummary(p), ['"Espacios de nivel 1": máximo 4 → 2, usados 3 → 2']);
});

test("plan: filas de espacios que la tabla no prevé quedan sin tocar y se avisan", () => {
  const p = s.planSlots("FULL", 1, [row("a", "Espacios de nivel 1", 1, 2), row("b", "Espacios de nivel 2", 2, 1)]);
  assert.deepEqual(p.untouched, [{ id: "b", name: "Espacios de nivel 2" }]);
  assert.match(s.planSummary(p)[0], /no está en la tabla/);
});

test("plan: dos filas para el mismo nivel es error", () => {
  assert.throws(
    () => s.planSlots("FULL", 1, [row("a", "Nivel 1", 1, 2), row("b", "Otro nivel 1", 1, 2)]),
    /dejá uno/,
  );
});

test("plan de pacto: sube el nivel del espacio y no toca filas comunes", () => {
  const p = s.planSlots("PACT", 3, [row("a", "Espacios de pacto", 1, 2, 2, true)]);
  assert.deepEqual(p.update[0], { id: "a", name: "Espacios de pacto", level: 2, fromLevel: 1, fromMax: 2, max: 2, used: 2, newUsed: 2 });
  assert.deepEqual(s.planSummary(p), ['"Espacios de pacto": nivel 1 → 2']);
});

test("plan de pacto: reconoce una fila cargada a mano que repone con descanso corto", () => {
  const p = s.planSlots("PACT", 6, [row("a", "Pacto", 3, 2, 0, true), row("b", "Espacios de nivel 1", 1, 2)]);
  assert.deepEqual(p.unchanged, [{ id: "a", name: "Pacto" }]);
  assert.deepEqual(p.untouched, [{ id: "b", name: "Espacios de nivel 1" }]);
});

test("plan: un tercio de lanzador de nivel 2 no tiene filas", () => {
  const p = s.planSlots("THIRD", 2, []);
  assert.deepEqual(p, { create: [], update: [], unchanged: [], untouched: [] });
});
