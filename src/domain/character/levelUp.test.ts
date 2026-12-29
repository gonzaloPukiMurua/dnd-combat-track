// Tests de la subida de nivel (src/domain/character/levelUp.ts, D1).
//   node --experimental-strip-types --test src/domain/character/levelUp.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const l = require("./levelUp.ts") as typeof import("./levelUp");

test("PG sugeridos: promedio fijo más CON, mínimo 1", () => {
  assert.equal(l.suggestedHpGain(6, 0), 4);
  assert.equal(l.suggestedHpGain(8, 2), 7);
  assert.equal(l.suggestedHpGain(10, 1), 7);
  assert.equal(l.suggestedHpGain(12, 3), 10);
  assert.equal(l.suggestedHpGain(6, -4), 1);
  assert.equal(l.suggestedHpGain(null, 2), null);
});

test("mejora de característica: nivel 4 para todos, 6 solo Guerrero", () => {
  for (const c of ["WIZARD", "ROGUE", "ARTIFICER", "FIGHTER", null]) assert.equal(l.grantsImprovement(c, 4), true);
  assert.equal(l.grantsImprovement("FIGHTER", 6), true);
  assert.equal(l.grantsImprovement("ROGUE", 6), false);
  for (const lvl of [2, 3, 5, 7]) assert.equal(l.grantsImprovement("FIGHTER", lvl), false);
});

test("solo jugadores, hasta el tope 7", () => {
  assert.equal(l.levelUpError({ type: "PLAYER", level: 6 }), null);
  assert.match(l.levelUpError({ type: "PLAYER", level: 7 })!, /máximo/);
  assert.match(l.levelUpError({ type: "PLAYER", level: 8 })!, /máximo/); // los dos PJ de nivel 8 (7.2)
  assert.match(l.levelUpError({ type: "NPC", level: 3 })!, /jugador/);
});

test("PG ganados válidos", () => {
  assert.equal(l.hpGainError(5), null);
  assert.ok(l.hpGainError(0));
  assert.ok(l.hpGainError(2.5));
  assert.ok(l.hpGainError(31));
});

test("PG después de subir: suben máximos y actuales; null sigue null", () => {
  assert.deepEqual(l.hpAfterLevelUp({ maxHp: 30, currentHp: null }, 7), { maxHp: 37, currentHp: null });
  assert.deepEqual(l.hpAfterLevelUp({ maxHp: 30, currentHp: 12 }, 7), { maxHp: 37, currentHp: 19 });
});

test("recordatorios: subclase en 3 si falta, y recursos con sugerencia distinta", () => {
  assert.deepEqual(l.levelUpReminders({ toLevel: 3, hasSubclass: true, resourceHints: [] }), []);
  const r = l.levelUpReminders({
    toLevel: 3,
    hasSubclass: false,
    resourceHints: [{ name: "Furia", current: 2, suggested: 3 }, { name: "Segundo Aire", current: 2, suggested: 2 }],
  });
  assert.equal(r.length, 2);
  assert.match(r[0], /subclase/);
  assert.match(r[1], /«Furia»: el catálogo sugiere 3 .*hoy tiene 2/);
});
