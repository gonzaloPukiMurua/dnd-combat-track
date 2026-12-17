// Tests de hechizos del personaje (src/domain/catalog/spells.ts).
//   node --experimental-strip-types --test src/domain/catalog/spells.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const s = require("./spells.ts") as typeof import("./spells");

test("canAssignSpell: global o de la misma campaña, nunca de otra", () => {
  assert.equal(s.canAssignSpell({ spellCampaignId: null, templateCampaignId: "c1" }), true);
  assert.equal(s.canAssignSpell({ spellCampaignId: "c1", templateCampaignId: "c1" }), true);
  assert.equal(s.canAssignSpell({ spellCampaignId: "c2", templateCampaignId: "c1" }), false);
});

test("groupSpellsByLevel: trucos primero, niveles en orden, nombres ordenados", () => {
  const groups = s.groupSpellsByLevel([
    { level: 2, name: "Silencio" },
    { level: 0, name: "Luz" },
    { level: 1, name: "Escudo" },
    { level: 1, name: "Bendecir" },
    { level: 0, name: "Guía" },
  ]);
  assert.deepEqual(groups.map((g) => g.label), ["Trucos", "Nivel 1", "Nivel 2"]);
  assert.deepEqual(groups[0].spells.map((x) => x.name), ["Guía", "Luz"]);
  assert.deepEqual(groups[1].spells.map((x) => x.name), ["Bendecir", "Escudo"]);
  assert.deepEqual(s.groupSpellsByLevel([]), []);
});
