import { writeFileSync } from "node:fs";
import { join } from "node:path";
import ExcelJS from "exceljs";
import {
  armorFromRow,
  convertAll,
  spellFromRow,
  weaponFromRow,
  type Row,
} from "../src/domain/catalog/convert";

// Fase C, tramo C1 — pasa la planilla prisma/seed-data/catalogos.xlsx a JSON
// (spells.json, weapons.json, armors.json en la misma carpeta). No toca la base:
// la carga la hace prisma/seed-catalogs.ts. Si una fila no es válida, lista los
// errores y no escribe nada, para que el JSON nunca quede a medias.
//
//   npm run catalogs:convert

const DIR = join(__dirname, "..", "prisma", "seed-data");

function text(value: ExcelJS.CellValue): string {
  if (value == null) return "";
  if (typeof value === "object" && "richText" in value) return value.richText.map((t) => t.text).join("").trim();
  if (typeof value === "object" && "result" in value) return String(value.result ?? "").trim();
  return String(value).trim();
}

function rowsOf(wb: ExcelJS.Workbook, sheet: string): Row[] {
  const ws = wb.getWorksheet(sheet);
  if (!ws) throw new Error(`Falta la hoja "${sheet}"`);
  const headers = (ws.getRow(1).values as ExcelJS.CellValue[]).slice(1).map(text);
  const rows: Row[] = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const r: Row = {};
    headers.forEach((h, i) => (r[h] = text(row.getCell(i + 1).value)));
    if (r["Nombre"]) rows.push(r);
  });
  return rows;
}

async function main() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(join(DIR, "catalogos.xlsx"));

  const spells = convertAll(rowsOf(wb, "Hechizos"), spellFromRow);
  const weapons = convertAll(rowsOf(wb, "Armas"), weaponFromRow);
  const armors = convertAll(rowsOf(wb, "Armaduras"), armorFromRow);
  const errors = [...spells.errors, ...weapons.errors, ...armors.errors];

  if (errors.length > 0) {
    console.error(`[catalogs:convert] ${errors.length} filas con errores; no se escribió nada:`);
    for (const e of errors) console.error("  - " + e);
    process.exit(1);
  }

  const write = (file: string, data: unknown[]) =>
    writeFileSync(join(DIR, file), JSON.stringify(data, null, 2) + "\n", "utf8");
  write("spells.json", spells.data);
  write("weapons.json", weapons.data);
  write("armors.json", armors.data);

  const verified = (xs: { verified: boolean }[]) => xs.filter((x) => x.verified).length;
  console.log(
    `[catalogs:convert] OK — hechizos ${spells.data.length} (verificados ${verified(spells.data)}), ` +
      `armas ${weapons.data.length} (${verified(weapons.data)}), armaduras ${armors.data.length} (${verified(armors.data)})`
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
