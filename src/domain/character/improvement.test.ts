// Tests de la mejora de característica (src/domain/character/improvement.ts, D2).
//   node --experimental-strip-types --test src/domain/character/improvement.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const m = require("./improvement.ts") as typeof import("./improvement");

const base = { str: 10, dex: 14, con: 13, int: 18, wis: 12, cha: 8 };

test("elecciones válidas: +2 a una o +1 a dos", () => {
  assert.equal(m.improvementError(base, { int: 2 }), null);
  assert.equal(m.improvementError(base, { dex: 1, con: 1 }), null);
});

test("elecciones inválidas", () => {
  assert.match(m.improvementError(base, {})!, /\+2 a una/);
  assert.match(m.improvementError(base, { int: 1 })!, /\+2 a una/);
  assert.match(m.improvementError(base, { int: 3 })!, /\+2 a una/);
  assert.match(m.improvementError(base, { str: 2, dex: 1 })!, /\+2 a una/);
  assert.match(m.improvementError(base, { str: 1, dex: 1, con: 1 })!, /\+2 a una/);
  assert.match(m.improvementError(base, { str: 2, dex: -2 } as never)!, /\+2 a una/);
  assert.match(m.improvementError(base, { luck: 2 } as never)!, /inválida/);
  assert.match(m.improvementError(base, { str: "2" } as never)!, /\+2 a una/);
});

test("tope 20", () => {
  assert.equal(m.improvementError({ ...base, int: 18 }, { int: 2 }), null);
  assert.match(m.improvementError({ ...base, int: 19 }, { int: 2 })!, /20/);
  assert.equal(m.improvementError({ ...base, int: 19 }, { int: 1, wis: 1 }), null);
  assert.match(m.improvementError({ ...base, int: 20 }, { int: 1, wis: 1 })!, /20/);
});

test("aplicar la mejora no toca el resto", () => {
  assert.deepEqual(m.applyImprovement(base, { dex: 1, con: 1 }), { ...base, dex: 15, con: 14 });
  assert.equal(base.dex, 14);
});

test("PG por CON: nivel × modificador ganado", () => {
  assert.equal(m.conHpChange(4, 13, 14), 4); // +1 a +2
  assert.equal(m.conHpChange(6, 14, 15), 0); // sigue en +2
  assert.equal(m.conHpChange(7, 12, 14), 7);
  assert.equal(m.conHpChange(4, 9, 10), 4); // −1 a 0
});

test("texto del historial", () => {
  assert.equal(m.improvementSummary({ scores: { int: 2 }, maxHpChange: 0 }), "INT +2");
  assert.equal(m.improvementSummary({ scores: { dex: 1, con: 1 }, maxHpChange: 4 }), "DES +1, CON +1, +4 PV máx.");
  assert.equal(m.improvementSummary(null), null);
  assert.equal(m.improvementSummary({ str: 2 }), null);
  assert.equal(m.improvementSummary({ scores: { luck: 2 } }), null);
});
