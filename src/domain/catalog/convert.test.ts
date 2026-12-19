// Tests de conversión de la planilla de catálogos (src/domain/catalog/convert.ts).
//   node --experimental-strip-types --test src/domain/catalog/convert.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const c = require("./convert.ts") as typeof import("./convert");

const spell = {
  "Nombre": "Bola de fuego", "Nivel": "3", "Escuela": "Evocación", "Tiempo de lanzamiento": "Acción", "Alcance": "150 pies",
  "Componentes": "V, S, M", "Duración": "Instantánea", "Concentración": "No", "Ritual": "No", "Clases": "Hechicero, Mago",
  "Daño o curación": "8d6", "Tipo de daño": "Fuego", "Salvación": "Destreza", "Descripción breve": "Explota.",
  "Mejora de cantrip a nivel 5": "", "Usando espacio de hechizo superior": "+1d6", "Fuente": "PHB 2024", "Verificado": "Sí",
};

test("spellFromRow: convierte una fila completa", () => {
  const r = c.spellFromRow(spell);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.data.level, 3);
  assert.deepEqual(r.data.classes, ["SORCERER", "WIZARD"]);
  assert.equal(r.data.save, "Destreza");
  assert.equal(r.data.cantripUpgrade, null);
  assert.equal(r.data.verified, true);
});

test("spellFromRow: tolera acentos y rechaza datos inválidos", () => {
  const r = c.spellFromRow({ ...spell, "Escuela": "evocacion", "Clases": "Clerigo, Paladin, Artifice" });
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.data.classes, ["CLERIC", "PALADIN", "ARTIFICER"]);
  assert.equal(c.spellFromRow({ ...spell, "Clases": "Hehcicero" }).ok, false);
  assert.equal(c.spellFromRow({ ...spell, "Nivel": "5" }).ok, false);
  assert.equal(c.spellFromRow({ ...spell, "Escuela": "Necromancia" }).ok, false);
  assert.equal(c.spellFromRow({ ...spell, "Verificado": "quizás" }).ok, false);
  assert.equal(c.spellFromRow({ ...spell, "Duración": "" }).ok, false);
});

test("weaponFromRow: separa propiedades respetando paréntesis", () => {
  const r = c.weaponFromRow({
    "Nombre": "Lanza corta", "Categoría": "Sencilla", "Tipo": "Cuerpo a cuerpo", "Daño": "1d6", "Tipo de daño": "Perforante",
    "Propiedades": "Arrojadiza (20/60), Versatil (1d8)", "Maestría": "Drenar", "Alcance (pies)": "20/60",
    "Peso (lb)": "3", "Precio (pp)": "10", "Fuente": "", "Verificado": "Sí",
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.data.properties, ["Arrojadiza (20/60)", "Versatil (1d8)"]);
  assert.equal(r.data.weight, 3);
  assert.equal(r.data.source, null);
});

test("weaponFromRow: daño fijo (cerbatana) y peso decimal; rechaza daño inválido", () => {
  const base = { "Nombre": "Cerbatana", "Categoría": "Marcial", "Tipo": "A distancia", "Daño": "1", "Tipo de daño": "Perforante", "Peso (lb)": "0.25", "Verificado": "No" };
  const r = c.weaponFromRow(base);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.data.weight, 0.25);
  assert.equal(c.weaponFromRow({ ...base, "Daño": "uno" }).ok, false);
});

test("armorFromRow: ligera suma toda la DES, media con tope, pesada no suma", () => {
  const light = c.armorFromRow({ "Nombre": "Cuero", "Tipo": "Ligera", "CA base": "11", "Tope de DES": "", "Desventaja en Sigilo": "No", "Verificado": "Sí" });
  const medium = c.armorFromRow({ "Nombre": "Camisa de malla", "Tipo": "Media", "CA base": "13", "Tope de DES": "2", "Verificado": "Sí" });
  const heavy = c.armorFromRow({ "Nombre": "Cota de malla", "Tipo": "Pesada", "CA base": "16", "Tope de DES": "no suma", "FUE mínima": "13", "Desventaja en Sigilo": "Sí", "Verificado": "Sí" });
  assert.deepEqual(light.ok && [light.data.dexApplies, light.data.dexCap], [true, null]);
  assert.deepEqual(medium.ok && [medium.data.dexApplies, medium.data.dexCap], [true, 2]);
  assert.deepEqual(heavy.ok && [heavy.data.dexApplies, heavy.data.strengthMin, heavy.data.stealthDisadvantage], [false, 13, true]);
  assert.equal(c.armorFromRow({ "Nombre": "X", "Tipo": "Mithril", "CA base": "12" }).ok, false);
});

test("convertAll: junta errores y rechaza nombres repetidos (sin importar acentos)", () => {
  const { data, errors } = c.convertAll([spell, { ...spell, "Nombre": "BOLA DE FUEGO" }, { ...spell, "Nombre": "Otro", "Nivel": "9" }], c.spellFromRow);
  assert.equal(data.length, 1);
  assert.equal(errors.length, 2);
});

test("catalogScope: global o de esta campaña", () => {
  assert.deepEqual(c.catalogScope("abc"), { OR: [{ campaignId: null }, { campaignId: "abc" }] });
});

test("nameKey: ignora acentos, mayúsculas y espacios repetidos", () => {
  assert.equal(c.nameKey("Látigo"), c.nameKey("latigo"));
  assert.equal(c.nameKey("Bola  de Fuego"), c.nameKey("bola de fuego"));
  assert.notEqual(c.nameKey("Daga"), c.nameKey("Dardo"));
});

// ─── C5: ida y vuelta fila ↔ datos ───────────────────────────────────────────

test("spellToRow: ida y vuelta conserva los datos, con clases acentuadas", () => {
  const r = c.spellFromRow({ ...spell, "Clases": "Clérigo, Paladín, Artífice" });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const row = c.spellToRow(r.data);
  assert.equal(row["Clases"], "Clérigo, Paladín, Artífice");
  const back = c.spellFromRow(row);
  assert.deepEqual(back, r);
});

test("weaponToRow: ida y vuelta conserva propiedades con paréntesis", () => {
  const r = c.weaponFromRow({
    "Nombre": "Lanza", "Categoría": "Sencilla", "Tipo": "Cuerpo a cuerpo", "Daño": "1d6", "Tipo de daño": "Perforante",
    "Propiedades": "Arrojadiza (20/60), Versátil (1d8)", "Maestría": "Debilitar", "Alcance (pies)": "", "Peso (lb)": "3",
    "Precio (pp)": "10", "Fuente": "", "Verificado": "No",
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(c.weaponFromRow(c.weaponToRow(r.data)), r);
});

test("armorToRow: ida y vuelta para ligera, media, pesada y escudo", () => {
  const base = { "FUE mínima": "", "Desventaja en Sigilo": "No", "Peso (lb)": "", "Precio (pp)": "", "Fuente": "", "Verificado": "Sí" };
  for (const [tipo, ca, tope] of [["Ligera", "11", ""], ["Media", "14", "2"], ["Pesada", "16", "No suma"], ["Escudo", "2", ""]]) {
    const r = c.armorFromRow({ ...base, "Nombre": tipo, "Tipo": tipo, "CA base": ca, "Tope de DES": tope });
    assert.equal(r.ok, true, tipo);
    if (!r.ok) continue;
    assert.deepEqual(c.armorFromRow(c.armorToRow(r.data)), r, tipo);
  }
});

test("cloneName: marca la copia", () => {
  assert.equal(c.cloneName("Bola de fuego"), "Bola de fuego (copia)");
});
