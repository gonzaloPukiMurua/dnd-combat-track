import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient, Prisma, type CharacterClass } from "@prisma/client";
import { databaseUrlFor, targetFromArgs } from "./seed-target";

// A4 — carga el catálogo global de recursos de clase desde
// prisma/seed-data/class-resources.json. Idempotente: upsert por
// (characterClass, name). No borra filas que ya no estén en el JSON.
//
// Destino explícito (--target=dev|prod) con host impreso: ver prisma/seed-target.ts.
//
//   npm run seed:class-resources -- --target=dev

const CLASSES: CharacterClass[] = [
  "ARTIFICER", "BARBARIAN", "BARD", "CLERIC", "DRUID", "FIGHTER", "MONK",
  "PALADIN", "RANGER", "ROGUE", "SORCERER", "WARLOCK", "WIZARD",
];

interface SeedResource {
  characterClass: CharacterClass;
  name: string;
  fromLevel: number;
  shortRestRecoveryAmount: number;
  fullRecoveryOnShortRest: boolean;
  maxByLevel: Record<string, number> | null;
  maxPerClassLevel: number | null;
  note: string | null;
  verified: boolean;
}

function validate(rows: SeedResource[]) {
  const seen = new Set<string>();
  for (const r of rows) {
    const key = `${r.characterClass}/${r.name}`;
    if (seen.has(key)) throw new Error(`Recurso duplicado en el JSON: ${key}`);
    seen.add(key);
    if (!CLASSES.includes(r.characterClass)) throw new Error(`${key}: clase inválida`);
    if (!Number.isInteger(r.fromLevel) || r.fromLevel < 1 || r.fromLevel > 7) throw new Error(`${key}: fromLevel fuera de 1–7`);
    if (!Number.isInteger(r.shortRestRecoveryAmount) || r.shortRestRecoveryAmount < 0) throw new Error(`${key}: shortRestRecoveryAmount inválido`);
    if (r.maxByLevel && r.maxPerClassLevel != null) throw new Error(`${key}: usar maxByLevel o maxPerClassLevel, no los dos`);
    for (const [lvl, max] of Object.entries(r.maxByLevel ?? {})) {
      if (!Number.isInteger(Number(lvl)) || !Number.isInteger(max) || max < 1) throw new Error(`${key}: maxByLevel inválido (${lvl}: ${max})`);
    }
  }
}

async function main() {
  const target = targetFromArgs(process.argv);

  const rows: SeedResource[] = JSON.parse(readFileSync(join(__dirname, "seed-data", "class-resources.json"), "utf8"));
  validate(rows);

  const prisma = new PrismaClient({ datasourceUrl: databaseUrlFor(target, "seed:class-resources") });
  try {
    for (const r of rows) {
      const data = {
        fromLevel: r.fromLevel,
        shortRestRecoveryAmount: r.shortRestRecoveryAmount,
        fullRecoveryOnShortRest: r.fullRecoveryOnShortRest,
        maxByLevel: r.maxByLevel ?? Prisma.DbNull,
        maxPerClassLevel: r.maxPerClassLevel,
        note: r.note,
        verified: r.verified,
      };
      await prisma.classResourceTemplate.upsert({
        where:  { characterClass_name: { characterClass: r.characterClass, name: r.name } },
        update: data,
        create: { characterClass: r.characterClass, name: r.name, ...data },
      });
    }
    const [total, verified] = await Promise.all([
      prisma.classResourceTemplate.count(),
      prisma.classResourceTemplate.count({ where: { verified: true } }),
    ]);
    console.log(`[seed:class-resources] upsert OK — ${rows.length} filas procesadas (en la base: ${total}, verificadas: ${verified})`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
