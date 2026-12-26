// Tests de tiradas, pistas y fatiga (src/domain/adventure/rolls.ts).
//   node --experimental-strip-types --test src/domain/adventure/rolls.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const r = require("./rolls.ts") as typeof import("./rolls");

test("resolveRoll: d20 + bono contra la CD; igualar la CD es éxito", () => {
  assert.deepEqual(r.resolveRoll({ roll: 12, bonus: 3, dc: 15 }), { ok: true, total: 15, success: true });
  assert.deepEqual(r.resolveRoll({ roll: 11, bonus: 3, dc: 15 }), { ok: true, total: 14, success: false });
  // Bono negativo (agotamiento): 18 − 4 = 14.
  assert.deepEqual(r.resolveRoll({ roll: 18, bonus: -4, dc: 15 }), { ok: true, total: 14, success: false });
});

test("resolveRoll: el total corregido por el DM manda", () => {
  assert.deepEqual(r.resolveRoll({ roll: 5, bonus: 2, dc: 10, total: 12 }), { ok: true, total: 12, success: true });
  assert.deepEqual(r.resolveRoll({ roll: 5, bonus: 2, dc: 10, total: null }), { ok: true, total: 7, success: false });
});

test("resolveRoll: rechaza d20, CD o total fuera de rango", () => {
  for (const roll of [0, 21, 2.5, Number.NaN]) assert.equal(r.resolveRoll({ roll, bonus: 0, dc: 10 }).ok, false);
  assert.equal(r.resolveRoll({ roll: 10, bonus: 0, dc: 0 }).ok, false);
  assert.equal(r.resolveRoll({ roll: 10, bonus: 0, dc: 10, total: 61 }).ok, false);
  assert.equal(r.resolveRoll({ roll: 10, bonus: 0, dc: 10, total: 1.5 }).ok, false);
});

test("exhaustionAfterFatigue: sube uno si falla, con tope 6", () => {
  assert.equal(r.exhaustionAfterFatigue(0, true), 0);
  assert.equal(r.exhaustionAfterFatigue(0, false), 1);
  assert.equal(r.exhaustionAfterFatigue(5, false), 6);
  assert.equal(r.exhaustionAfterFatigue(6, false), 6);
});

test("revealError: de a una, dentro de las pistas que hay", () => {
  assert.equal(r.revealError(0, 3, 1), null);
  assert.match(r.revealError(3, 3, 1)!, /todas/);
  assert.equal(r.revealError(2, 3, -1), null);
  assert.match(r.revealError(0, 3, -1)!, /No hay/);
  assert.match(r.revealError(0, 0, 1)!, /todas/);
});

test("rollSummary: muestra la cuenta y avisa si el total se corrigió", () => {
  assert.equal(r.rollSummary({ roll: 14, bonus: 3, total: 17, dc: 15 }), "14 + 3 = 17 vs CD 15");
  assert.equal(r.rollSummary({ roll: 8, bonus: -2, total: 6, dc: 12 }), "8 − 2 = 6 vs CD 12");
  assert.equal(r.rollSummary({ roll: 8, bonus: 1, total: 12, dc: 10 }), "8 + 1 = 12 (total corregido) vs CD 10");
  assert.equal(r.rollSummary({ roll: null, bonus: null, total: null, dc: null }), "");
});
