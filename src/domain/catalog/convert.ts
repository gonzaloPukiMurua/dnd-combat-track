// Fase C, tramo C1 — convierte filas de la planilla prisma/seed-data/catalogos.xlsx
// (hechizos, armas, armaduras) a datos validados para la base. Pura: sin Prisma
// ni exceljs. El script scripts/catalogs-from-xlsx.ts lee el Excel y usa esto.
// Las comparaciones ignoran acentos y mayúsculas ("Versatil" = "Versátil").

export type Row = Record<string, string>;
export type Converted<T> = { ok: true; data: T } | { ok: false; error: string };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const CLASS_BY_NAME: Record<string, string> = {
  artifice: "ARTIFICER", barbaro: "BARBARIAN", bardo: "BARD", brujo: "WARLOCK", clerigo: "CLERIC",
  druida: "DRUID", explorador: "RANGER", guerrero: "FIGHTER", hechicero: "SORCERER", mago: "WIZARD",
  monje: "MONK", paladin: "PALADIN", picaro: "ROGUE",
};

export const SCHOOLS = ["Abjuración", "Adivinación", "Conjuración", "Encantamiento", "Evocación", "Ilusión", "Nigromancia", "Transmutación"];
export const DAMAGE_TYPES = ["Ácido", "Contundente", "Cortante", "Frío", "Fuego", "Fuerza", "Necrótico", "Perforante", "Psíquico", "Radiante", "Relámpago", "Trueno", "Veneno"];
export const SAVES = ["Fuerza", "Destreza", "Constitución", "Inteligencia", "Sabiduría", "Carisma"];
export const WEAPON_CATEGORIES = ["Sencilla", "Marcial"];
export const WEAPON_TYPES = ["Cuerpo a cuerpo", "A distancia"];
export const ARMOR_TYPES = ["Ligera", "Media", "Pesada", "Escudo"];

/** Devuelve el valor canónico de una lista si coincide sin acentos, o null. */
function fromList(value: string, list: string[]): string | null {
  return list.find((v) => norm(v) === norm(value)) ?? null;
}

function yesNo(value: string, label: string): boolean | string {
  if (norm(value) === "si") return true;
  if (norm(value) === "no" || value === "") return false;
  return `${label}: "${value}" no es Sí o No`;
}

const opt = (v: string | undefined) => (v && v.trim() !== "" ? v.trim() : null);

function intOrNull(value: string, label: string): number | null | string {
  if (value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : `${label}: "${value}" no es un entero`;
}

function numOrNull(value: string, label: string): number | null | string {
  if (value === "") return null;
  const n = Number(value.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : `${label}: "${value}" no es un número`;
}

// ─── Hechizos ────────────────────────────────────────────────────────────────

export type SpellData = {
  name: string; level: number; school: string; castingTime: string; range: string; components: string;
  duration: string; concentration: boolean; ritual: boolean; classes: string[]; damage: string | null;
  damageType: string | null; save: string | null; description: string; cantripUpgrade: string | null;
  higherLevels: string | null; source: string | null; verified: boolean;
};

export function spellFromRow(r: Row): Converted<SpellData> {
  const name = (r["Nombre"] ?? "").trim();
  const fail = (msg: string): Converted<SpellData> => ({ ok: false, error: `Hechizo "${name}": ${msg}` });
  if (!name) return { ok: false, error: "Hechizo sin nombre" };

  const level = Number(r["Nivel"]);
  if (!Number.isInteger(level) || level < 0 || level > 4) return fail(`nivel "${r["Nivel"]}" fuera de 0–4`);
  const school = fromList(r["Escuela"] ?? "", SCHOOLS);
  if (!school) return fail(`escuela "${r["Escuela"]}" desconocida`);
  for (const col of ["Tiempo de lanzamiento", "Alcance", "Componentes", "Duración", "Descripción breve"]) {
    if (!opt(r[col])) return fail(`falta ${col}`);
  }
  const concentration = yesNo(r["Concentración"] ?? "", "Concentración");
  if (typeof concentration === "string") return fail(concentration);
  const ritual = yesNo(r["Ritual"] ?? "", "Ritual");
  if (typeof ritual === "string") return fail(ritual);
  const verified = yesNo(r["Verificado"] ?? "", "Verificado");
  if (typeof verified === "string") return fail(verified);

  const classes: string[] = [];
  for (const c of (r["Clases"] ?? "").split(",").map((s) => s.trim()).filter(Boolean)) {
    const value = CLASS_BY_NAME[norm(c)];
    if (!value) return fail(`clase "${c}" desconocida`);
    if (!classes.includes(value)) classes.push(value);
  }
  if (classes.length === 0) return fail("sin clases");

  let damageType: string | null = null;
  if (opt(r["Tipo de daño"])) {
    damageType = fromList(r["Tipo de daño"], DAMAGE_TYPES);
    if (!damageType) return fail(`tipo de daño "${r["Tipo de daño"]}" desconocido`);
  }
  let save: string | null = null;
  if (opt(r["Salvación"])) {
    save = fromList(r["Salvación"], SAVES);
    if (!save) return fail(`salvación "${r["Salvación"]}" desconocida`);
  }

  return {
    ok: true,
    data: {
      name, level, school,
      castingTime: r["Tiempo de lanzamiento"].trim(), range: r["Alcance"].trim(), components: r["Componentes"].trim(),
      duration: r["Duración"].trim(), concentration, ritual, classes,
      damage: opt(r["Daño o curación"]), damageType, save,
      description: r["Descripción breve"].trim(),
      cantripUpgrade: opt(r["Mejora de cantrip a nivel 5"]),
      higherLevels: opt(r["Usando espacio de hechizo superior"]),
      source: opt(r["Fuente"]), verified,
    },
  };
}

// ─── Armas ───────────────────────────────────────────────────────────────────

export type WeaponData = {
  name: string; category: string; weaponType: string; damage: string; damageType: string;
  properties: string[]; mastery: string | null; range: string | null; weight: number | null;
  priceSilver: number | null; source: string | null; verified: boolean;
};

export function weaponFromRow(r: Row): Converted<WeaponData> {
  const name = (r["Nombre"] ?? "").trim();
  const fail = (msg: string): Converted<WeaponData> => ({ ok: false, error: `Arma "${name}": ${msg}` });
  if (!name) return { ok: false, error: "Arma sin nombre" };
  const category = fromList(r["Categoría"] ?? "", WEAPON_CATEGORIES);
  if (!category) return fail(`categoría "${r["Categoría"]}" desconocida`);
  const weaponType = fromList(r["Tipo"] ?? "", WEAPON_TYPES);
  if (!weaponType) return fail(`tipo "${r["Tipo"]}" desconocido`);
  const damage = (r["Daño"] ?? "").trim();
  if (!/^(\d+d\d+|\d+)$/.test(damage)) return fail(`daño "${damage}" no es dados (ej. 1d8) ni un número`);
  const damageType = fromList(r["Tipo de daño"] ?? "", DAMAGE_TYPES);
  if (!damageType) return fail(`tipo de daño "${r["Tipo de daño"]}" desconocido`);
  const weight = numOrNull(r["Peso (lb)"] ?? "", "Peso");
  if (typeof weight === "string") return fail(weight);
  const priceSilver = intOrNull(r["Precio (pp)"] ?? "", "Precio");
  if (typeof priceSilver === "string") return fail(priceSilver);
  const verified = yesNo(r["Verificado"] ?? "", "Verificado");
  if (typeof verified === "string") return fail(verified);
  // Propiedades separadas por coma, respetando los paréntesis: "Arrojadiza (20/60), Versátil (1d8)".
  const properties = (r["Propiedades"] ?? "").split(/,(?![^()]*\))/).map((s) => s.trim()).filter(Boolean);
  return {
    ok: true,
    data: {
      name, category, weaponType, damage, damageType, properties,
      mastery: opt(r["Maestría"]), range: opt(r["Alcance (pies)"]), weight, priceSilver,
      source: opt(r["Fuente"]), verified,
    },
  };
}

// ─── Armaduras ───────────────────────────────────────────────────────────────

export type ArmorData = {
  name: string; armorType: string; baseAc: number;
  /** null = suma toda la DES (ligera); número = tope (media); se ignora si dexApplies es false. */
  dexCap: number | null; dexApplies: boolean;
  strengthMin: number | null; stealthDisadvantage: boolean; weight: number | null;
  priceSilver: number | null; source: string | null; verified: boolean;
};

export function armorFromRow(r: Row): Converted<ArmorData> {
  const name = (r["Nombre"] ?? "").trim();
  const fail = (msg: string): Converted<ArmorData> => ({ ok: false, error: `Armadura "${name}": ${msg}` });
  if (!name) return { ok: false, error: "Armadura sin nombre" };
  const armorType = fromList(r["Tipo"] ?? "", ARMOR_TYPES);
  if (!armorType) return fail(`tipo "${r["Tipo"]}" desconocido`);
  const baseAc = Number(r["CA base"]);
  if (!Number.isInteger(baseAc) || baseAc < 1) return fail(`CA base "${r["CA base"]}" inválida`);

  // Tope de DES: vacío o "sin tope" = suma toda la DES; "no suma" = pesada; número = tope.
  const capRaw = norm(r["Tope de DES"] ?? "");
  let dexCap: number | null = null;
  let dexApplies = true;
  if (capRaw === "no suma" || armorType === "Pesada") dexApplies = false;
  else if (capRaw !== "" && capRaw !== "sin tope") {
    const n = Number(capRaw);
    if (!Number.isInteger(n) || n < 0) return fail(`tope de DES "${r["Tope de DES"]}" inválido`);
    dexCap = n;
  }
  if (armorType === "Escudo") dexApplies = false;

  const strengthMin = intOrNull(r["FUE mínima"] ?? "", "FUE mínima");
  if (typeof strengthMin === "string") return fail(strengthMin);
  const stealth = yesNo(r["Desventaja en Sigilo"] ?? "", "Desventaja en Sigilo");
  if (typeof stealth === "string") return fail(stealth);
  const weight = numOrNull(r["Peso (lb)"] ?? "", "Peso");
  if (typeof weight === "string") return fail(weight);
  const priceSilver = intOrNull(r["Precio (pp)"] ?? "", "Precio");
  if (typeof priceSilver === "string") return fail(priceSilver);
  const verified = yesNo(r["Verificado"] ?? "", "Verificado");
  if (typeof verified === "string") return fail(verified);

  return {
    ok: true,
    data: { name, armorType, baseAc, dexCap, dexApplies, strengthMin, stealthDisadvantage: stealth, weight, priceSilver, source: opt(r["Fuente"]), verified },
  };
}

// ─── Lote ────────────────────────────────────────────────────────────────────

/** Convierte todas las filas; junta los errores y marca nombres repetidos. */
export function convertAll<T extends { name: string }>(rows: Row[], fn: (r: Row) => Converted<T>): { data: T[]; errors: string[] } {
  const data: T[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const res = fn(r);
    if (!res.ok) { errors.push(res.error); continue; }
    const key = norm(res.data.name);
    if (seen.has(key)) { errors.push(`Nombre repetido: "${res.data.name}"`); continue; }
    seen.add(key);
    data.push(res.data);
  }
  return { data, errors };
}

// ─── Alcance de las consultas (§4.1 del plan) ────────────────────────────────

/** Filtro "global o de esta campaña": la única forma permitida de leer un catálogo. */
export function catalogScope(campaignId: string) {
  return { OR: [{ campaignId: null }, { campaignId }] };
}

/** Clave de nombre sin acentos ni mayúsculas: "Látigo" y "Latigo" son el mismo ítem. */
export function nameKey(name: string): string {
  return norm(name).replace(/\s+/g, " ");
}

// ─── Fase C, tramo C5: de vuelta a fila (editar y clonar contenido del DM) ───
// El formulario del DM manda las mismas columnas que la planilla, así que lo
// valida spellFromRow/weaponFromRow/armorFromRow con las mismas reglas. Estas
// funciones hacen el camino inverso para precargar el formulario.

const CLASS_NAMES: Record<string, string> = {
  ARTIFICER: "Artífice", BARBARIAN: "Bárbaro", BARD: "Bardo", WARLOCK: "Brujo", CLERIC: "Clérigo",
  DRUID: "Druida", RANGER: "Explorador", FIGHTER: "Guerrero", SORCERER: "Hechicero", WIZARD: "Mago",
  MONK: "Monje", PALADIN: "Paladín", ROGUE: "Pícaro",
};

const yes = (b: boolean) => (b ? "Sí" : "No");
const text = (v: string | number | null) => (v === null ? "" : String(v));

export function spellToRow(s: SpellData): Row {
  return {
    "Nombre": s.name, "Nivel": String(s.level), "Escuela": s.school, "Tiempo de lanzamiento": s.castingTime,
    "Alcance": s.range, "Componentes": s.components, "Duración": s.duration,
    "Concentración": yes(s.concentration), "Ritual": yes(s.ritual),
    "Clases": s.classes.map((c) => CLASS_NAMES[c] ?? c).join(", "),
    "Daño o curación": text(s.damage), "Tipo de daño": text(s.damageType), "Salvación": text(s.save),
    "Descripción breve": s.description, "Mejora de cantrip a nivel 5": text(s.cantripUpgrade),
    "Usando espacio de hechizo superior": text(s.higherLevels), "Fuente": text(s.source), "Verificado": yes(s.verified),
  };
}

export function weaponToRow(w: WeaponData): Row {
  return {
    "Nombre": w.name, "Categoría": w.category, "Tipo": w.weaponType, "Daño": w.damage, "Tipo de daño": w.damageType,
    "Propiedades": w.properties.join(", "), "Maestría": text(w.mastery), "Alcance (pies)": text(w.range),
    "Peso (lb)": text(w.weight), "Precio (pp)": text(w.priceSilver), "Fuente": text(w.source), "Verificado": yes(w.verified),
  };
}

export function armorToRow(a: ArmorData): Row {
  let cap = "";
  if (!a.dexApplies) cap = a.armorType === "Escudo" || a.armorType === "Pesada" ? "" : "No suma";
  else if (a.dexCap !== null) cap = String(a.dexCap);
  return {
    "Nombre": a.name, "Tipo": a.armorType, "CA base": String(a.baseAc), "Tope de DES": cap,
    "FUE mínima": text(a.strengthMin), "Desventaja en Sigilo": yes(a.stealthDisadvantage),
    "Peso (lb)": text(a.weight), "Precio (pp)": text(a.priceSilver), "Fuente": text(a.source), "Verificado": yes(a.verified),
  };
}

/** Nombre para el clon de un ítem global: el DM lo renombra si quiere. */
export function cloneName(name: string): string {
  return `${name} (copia)`;
}
