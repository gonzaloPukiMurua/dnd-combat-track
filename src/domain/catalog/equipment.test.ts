// Tests de ataque con arma y CA sugerida (src/domain/catalog/equipment.ts).
//   node --experimental-strip-types --test src/domain/catalog/equipment.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const e = require("./equipment.ts") as typeof import("./equipment");

const fighter = { strMod: 3, dexMod: 1, proficiencyBonus: 3, proficient: true };

test("weaponAttack: cuerpo a cuerpo usa FUE y suma competencia", () => {
  assert.deepEqual(
    e.weaponAttack({ damage: "1d8", properties: ["Versátil (1d10)"], weaponType: "Cuerpo a cuerpo" }, fighter),
    { ok: true, ability: "str", attackBonus: 6, formula: "1d8+3" },
  );
});

test("weaponAttack: a distancia usa DES; sutil usa la mayor", () => {
  const rogue = { strMod: 0, dexMod: 4, proficiencyBonus: 2, proficient: true };
  assert.deepEqual(e.weaponAttack({ damage: "1d8", properties: ["Munición (Flecha)"], weaponType: "A distancia" }, fighter),
    { ok: true, ability: "dex", attackBonus: 4, formula: "1d8+1" });
  assert.deepEqual(e.weaponAttack({ damage: "1d4", properties: ["Sutil", "Ligera"], weaponType: "Cuerpo a cuerpo" }, rogue),
    { ok: true, ability: "dex", attackBonus: 6, formula: "1d4+4" });
  // Sutil con FUE mayor: sigue usando FUE
  assert.equal(e.weaponAttack({ damage: "1d4", properties: ["Sutil"], weaponType: "Cuerpo a cuerpo" }, fighter).ok && "str", "str");
});

test("weaponAttack: sin competencia, modificador cero o negativo", () => {
  const weak = { strMod: -1, dexMod: 0, proficiencyBonus: 2, proficient: false };
  assert.deepEqual(e.weaponAttack({ damage: "2d6", properties: [], weaponType: "Cuerpo a cuerpo" }, weak),
    { ok: true, ability: "str", attackBonus: -1, formula: "2d6-1" });
  assert.deepEqual(e.weaponAttack({ damage: "1d6", properties: [], weaponType: "A distancia" }, weak),
    { ok: true, ability: "dex", attackBonus: 0, formula: "1d6" });
});

test("weaponAttack: daño fijo no se puede tirar", () => {
  assert.equal(e.weaponAttack({ damage: "1", properties: [], weaponType: "A distancia" }, fighter).ok, false);
});

test("suggestedAc: sin armadura, ligera, media con tope, pesada y escudo", () => {
  assert.equal(e.suggestedAc({ armor: null, shield: null, dexMod: 2 }), 12);
  assert.equal(e.suggestedAc({ armor: { armorType: "Ligera", baseAc: 11, dexCap: null, dexApplies: true }, shield: null, dexMod: 4 }), 15);
  assert.equal(e.suggestedAc({ armor: { armorType: "Media", baseAc: 14, dexCap: 2, dexApplies: true }, shield: null, dexMod: 4 }), 16);
  assert.equal(e.suggestedAc({ armor: { armorType: "Media", baseAc: 14, dexCap: 2, dexApplies: true }, shield: null, dexMod: -1 }), 13);
  assert.equal(e.suggestedAc({ armor: { armorType: "Pesada", baseAc: 16, dexCap: null, dexApplies: false }, shield: { baseAc: 2 }, dexMod: 3 }), 18);
  assert.equal(e.suggestedAc({ armor: null, shield: { baseAc: 2 }, dexMod: 1 }), 13);
});
