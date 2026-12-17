import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient, type CharacterClass } from "@prisma/client";
import { databaseUrlFor, targetFromArgs } from "./seed-target";
import { nameKey, type ArmorData, type SpellData, type WeaponData } from "../src/domain/catalog/convert";

// Fase C, tramo C1 — carga los catálogos globales (campaignId vacío) desde
// prisma/seed-data/{spells,weapons,armors}.json, que genera npm run catalogs:convert.
// Idempotente: actualiza por nombre (sin acentos ni mayúsculas, así corregir
// "Latigo" → "Látigo" renombra en vez de duplicar) o crea. No borra filas que ya no estén en el JSON
// ni toca el contenido propio de las campañas.
//
//   npm run seed:catalogs -- --target=dev

const read = <T>(file: string): T[] => JSON.parse(readFileSync(join(__dirname, "seed-data", file), "utf8"));

async function main() {
  const target = targetFromArgs(process.argv);
  const spells = read<SpellData>("spells.json");
  const weapons = read<WeaponData>("weapons.json");
  const armors = read<ArmorData>("armors.json");

  const prisma = new PrismaClient({ datasourceUrl: databaseUrlFor(target, "seed:catalogs") });
  try {
    // Los globales tienen campaignId vacío, que el índice único no compara: se
    // buscan todos una vez y se emparejan por nameKey.
    const index = (rows: { id: string; name: string }[]) => new Map(rows.map((r) => [nameKey(r.name), r.id]));
    const globalOnly = { where: { campaignId: null }, select: { id: true, name: true } };
    const [spellIds, weaponIds, armorIds] = await Promise.all([
      prisma.spell.findMany(globalOnly).then(index),
      prisma.weapon.findMany(globalOnly).then(index),
      prisma.armor.findMany(globalOnly).then(index),
    ]);
    for (const s of spells) {
      const data = { ...s, classes: s.classes as CharacterClass[] };
      const id = spellIds.get(nameKey(s.name));
      if (id) await prisma.spell.update({ where: { id }, data });
      else await prisma.spell.create({ data });
    }
    for (const w of weapons) {
      const id = weaponIds.get(nameKey(w.name));
      if (id) await prisma.weapon.update({ where: { id }, data: w });
      else await prisma.weapon.create({ data: w });
    }
    for (const a of armors) {
      const id = armorIds.get(nameKey(a.name));
      if (id) await prisma.armor.update({ where: { id }, data: a });
      else await prisma.armor.create({ data: a });
    }
    const [s, w, a] = await Promise.all([
      prisma.spell.count({ where: { campaignId: null } }),
      prisma.weapon.count({ where: { campaignId: null } }),
      prisma.armor.count({ where: { campaignId: null } }),
    ]);
    console.log(`[seed:catalogs] OK — JSON: ${spells.length} hechizos, ${weapons.length} armas, ${armors.length} armaduras · globales en la base: ${s}, ${w}, ${a}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
