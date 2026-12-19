// Tests de acciones de hechizo (src/domain/catalog/spellActions.ts).
//   node --experimental-strip-types --test src/domain/catalog/spellActions.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const s = require("./spellActions.ts") as typeof import("./spellActions");

const sc = { mod: 3, attackBonus: 5, saveDc: 13 };
const base = { cantripUpgrade: null, higherLevels: null, save: null, damageType: null };
const fireBolt = { ...base, name: "Saeta de fuego", level: 0, castingTime: "Acción", damage: "1d10", damageType: "Fuego", cantripUpgrade: "2d10 (Fuego)" };
const fireball = {
  ...base, name: "Bola de fuego", level: 3, castingTime: "Acción", damage: "8d6", damageType: "Fuego", save: "Destreza",
  higherLevels: "El daño incrementa en 1d6 por cada espacio de hechizo usado superior a 3.",
};
const cure = { ...base, name: "Curar heridas", level: 1, castingTime: "Acción", damage: "2d8" };

function ok(r: ReturnType<typeof s.spellActionDraft>) {
  assert.equal(r.ok, true, r.ok ? "" : r.error);
  return r as Extract<typeof r, { ok: true }>;
}

test("spellEconomy: acción, bonus y reacción; lo largo no entra en combate", () => {
  assert.equal(s.spellEconomy("Acción"), "ACTION");
  assert.equal(s.spellEconomy("Acción bonus"), "BONUS_ACTION");
  assert.equal(s.spellEconomy("Reacción"), "REACTION");
  assert.equal(s.spellEconomy("1 minuto"), null);
});

test("suggestedSpellActionKind: salvación, curación o ataque", () => {
  assert.equal(s.suggestedSpellActionKind(fireball), "SAVE");
  assert.equal(s.suggestedSpellActionKind(cure), "HEAL");
  assert.equal(s.suggestedSpellActionKind(fireBolt), "ATTACK");
});

test("slotLevelOptions: nada para trucos, del nivel al 9", () => {
  assert.deepEqual(s.slotLevelOptions(0), []);
  assert.deepEqual(s.slotLevelOptions(7), [7, 8, 9]);
});

test("truco de ataque: bono de conjuro y dados según el nivel del personaje", () => {
  const r3 = ok(s.spellActionDraft(fireBolt, { kind: "ATTACK", slotLevel: null, characterLevel: 3, spellcasting: sc }));
  assert.equal(r3.draft.formula, "1d10");
  assert.equal(r3.draft.attackBonus, 5);
  assert.equal(r3.draft.slotLevel, null);
  const r5 = ok(s.spellActionDraft(fireBolt, { kind: "ATTACK", slotLevel: null, characterLevel: 5, spellcasting: sc }));
  assert.equal(r5.draft.formula, "2d10");
  const r11 = ok(s.spellActionDraft(fireBolt, { kind: "ATTACK", slotLevel: null, characterLevel: 11, spellcasting: sc }));
  assert.equal(r11.draft.formula, "3d10");
});

test("truco sin mejora cargada: no inventa dados y avisa desde nivel 5", () => {
  const spell = { ...fireBolt, cantripUpgrade: null };
  const r = ok(s.spellActionDraft(spell, { kind: "ATTACK", slotLevel: null, characterLevel: 5, spellcasting: sc }));
  assert.equal(r.draft.formula, "1d10");
  assert.equal(r.warnings.length, 1);
});

test("salvación: CD, característica y daño extra por espacio superior", () => {
  const r = ok(s.spellActionDraft(fireball, { kind: "SAVE", slotLevel: 3, characterLevel: 5, spellcasting: sc }));
  assert.equal(r.draft.saveDc, 13);
  assert.equal(r.draft.saveAbility, "Destreza");
  assert.equal(r.draft.attackBonus, null);
  assert.equal(r.draft.formula, "8d6");
  assert.equal(r.draft.name, "Bola de fuego");
  const up = ok(s.spellActionDraft(fireball, { kind: "SAVE", slotLevel: 5, characterLevel: 9, spellcasting: sc }));
  assert.equal(up.draft.formula, "10d6");
  assert.equal(up.draft.name, "Bola de fuego (nivel 5)");
  assert.equal(up.draft.slotLevel, 5);
});

test("nivel superior con otro dado o sin regla: deja la base y avisa", () => {
  const spell = { ...fireball, higherLevels: "+1 rayo por cada nivel de espacio superior a 3" };
  const r = ok(s.spellActionDraft(spell, { kind: "SAVE", slotLevel: 4, characterLevel: 7, spellcasting: sc }));
  assert.equal(r.draft.formula, "8d6");
  assert.equal(r.warnings.length, 1);
});

test("curación: suma el modificador salvo que el catálogo ya traiga un número fijo", () => {
  const r = ok(s.spellActionDraft(cure, { kind: "HEAL", slotLevel: 1, characterLevel: 3, spellcasting: sc }));
  assert.equal(r.draft.formula, "2d8+3");
  assert.equal(r.draft.damageType, null);
  const falseLife = { ...cure, name: "Falsa vida", damage: "2d4 + 4" };
  assert.equal(ok(s.spellActionDraft(falseLife, { kind: "HEAL", slotLevel: 1, characterLevel: 3, spellcasting: sc })).draft.formula, "2d4+4");
});

test("varios proyectiles: N × tirada pasa a N usos", () => {
  const missile = { ...base, name: "Proyectil mágico", level: 1, castingTime: "Acción", damage: "3 × (1d4+1)", damageType: "Fuerza" };
  const r = ok(s.spellActionDraft(missile, { kind: "ATTACK", slotLevel: 1, characterLevel: 3, spellcasting: sc }));
  assert.equal(r.draft.formula, "1d4+1");
  assert.equal(r.draft.uses, 3);
  const ray = { ...missile, name: "Rayo abrazador", level: 2, damage: "3 × 2d6" };
  const r2 = ok(s.spellActionDraft(ray, { kind: "ATTACK", slotLevel: 2, characterLevel: 3, spellcasting: sc }));
  assert.equal(r2.draft.formula, "2d6");
  assert.equal(r2.draft.uses, 3);
});

test("errores: sin lanzamiento, sin daño, daño fijo, tiempo largo, espacio inválido, SAVE sin salvación", () => {
  const draft = (spell: Parameters<typeof s.spellActionDraft>[0], kind: "ATTACK" | "SAVE" | "HEAL" = "ATTACK", slotLevel: number | null = null, spellcasting: typeof sc | null = sc) =>
    s.spellActionDraft(spell, { kind, slotLevel, characterLevel: 3, spellcasting });
  assert.equal(draft(fireBolt, "ATTACK", null, null).ok, false);
  assert.equal(draft({ ...fireBolt, damage: null }).ok, false);
  assert.equal(draft({ ...cure, damage: "1" }, "HEAL").ok, false);
  assert.equal(draft({ ...cure, castingTime: "1 minuto" }, "HEAL").ok, false);
  assert.equal(draft(fireball, "SAVE", 2).ok, false);
  assert.equal(draft(fireball, "SAVE", 10).ok, false);
  assert.equal(draft(fireBolt, "SAVE").ok, false);
});
