import { readFileSync } from "node:fs";
import { join } from "node:path";

// Destino explícito para las semillas que escriben en la base (regla del CLAUDE.md:
// antes de escribir, imprimir contra qué base se apunta). No usa DATABASE_URL del
// entorno a ciegas: hay que pasar --target=dev o --target=prod, y se lee el archivo
// de entorno de ese destino y se verifica el proyecto de Supabase.

export const TARGETS = {
  dev:  { file: ".env.development.local", ref: "ukkrlecodekrjedhiooz" },
  prod: { file: ".env",                   ref: "ngintmouqpbenzhxyxjx" },
} as const;

export type Target = keyof typeof TARGETS;

/** Lee --target de los argumentos; falla si falta o es otro valor. */
export function targetFromArgs(argv: string[]): Target {
  const arg = argv.find((a) => a.startsWith("--target="))?.split("=")[1];
  if (arg !== "dev" && arg !== "prod") throw new Error("Indicá el destino: --target=dev o --target=prod");
  return arg;
}

/** URL de la base del destino, después de imprimir host y proyecto y verificarlos. */
export function databaseUrlFor(target: Target, label: string): string {
  const line = readFileSync(join(__dirname, "..", TARGETS[target].file), "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith("DATABASE_URL="));
  if (!line) throw new Error(`Falta DATABASE_URL en ${TARGETS[target].file}`);
  const url = line.slice("DATABASE_URL=".length).trim().replace(/^"|"$/g, "");
  const user = url.slice(url.indexOf("//") + 2).split(":")[0];
  const ref = user.split(".")[1];
  const host = url.slice(url.lastIndexOf("@") + 1).split("?")[0];
  console.log(`[${label}] destino=${target} host=${host} proyecto=${ref}`);
  if (ref !== TARGETS[target].ref) throw new Error(`ABORTO: ${TARGETS[target].file} no apunta al proyecto esperado (${TARGETS[target].ref})`);
  return url;
}
