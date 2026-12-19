"use client";

import { useState, useTransition } from "react";
import { saveCatalogItem, type CatalogKind } from "@/lib/actions/catalogContent";
import {
  ARMOR_TYPES, DAMAGE_TYPES, SAVES, SCHOOLS, WEAPON_CATEGORIES, WEAPON_TYPES, type Row,
} from "@/domain/catalog/convert";
import { CHARACTER_CLASSES, CLASS_LABELS } from "@/domain/character/progression";

// Fase C, tramo C5 — formulario del DM para crear, editar o clonar un ítem del
// catálogo de su campaña. Los campos usan los mismos nombres de columna que la
// planilla: el servidor lo valida con las mismas reglas que la carga.

type Field =
  | { key: string; label: string; type: "text"; placeholder?: string; required?: boolean; wide?: boolean }
  | { key: string; label: string; type: "textarea" }
  | { key: string; label: string; type: "select"; options: { value: string; label: string }[] }
  | { key: string; label: string; type: "yesno" }
  | { key: string; label: string; type: "classes" };

const list = (values: string[], empty?: string) => [
  ...(empty !== undefined ? [{ value: "", label: empty }] : []),
  ...values.map((v) => ({ value: v, label: v })),
];

const FIELDS: Record<CatalogKind, Field[]> = {
  spell: [
    { key: "Nombre", label: "Nombre", type: "text", required: true, wide: true },
    { key: "Nivel", label: "Nivel", type: "select", options: [0, 1, 2, 3, 4].map((l) => ({ value: String(l), label: l === 0 ? "Truco" : `Nivel ${l}` })) },
    { key: "Escuela", label: "Escuela", type: "select", options: list(SCHOOLS) },
    { key: "Tiempo de lanzamiento", label: "Tiempo de lanzamiento", type: "text", placeholder: "Acción", required: true },
    { key: "Alcance", label: "Alcance", type: "text", placeholder: "60 pies", required: true },
    { key: "Componentes", label: "Componentes", type: "text", placeholder: "V, S, M", required: true },
    { key: "Duración", label: "Duración", type: "text", placeholder: "Instantánea", required: true },
    { key: "Concentración", label: "Concentración", type: "yesno" },
    { key: "Ritual", label: "Ritual", type: "yesno" },
    { key: "Clases", label: "Clases", type: "classes" },
    { key: "Daño o curación", label: "Daño o curación", type: "text", placeholder: "2d6 (vacío si no tiene)" },
    { key: "Tipo de daño", label: "Tipo de daño", type: "select", options: list(DAMAGE_TYPES, "Ninguno (curación o sin daño)") },
    { key: "Salvación", label: "Salvación", type: "select", options: list(SAVES, "Sin salvación") },
    { key: "Mejora de cantrip a nivel 5", label: "Truco a nivel 5", type: "text", placeholder: "2d10 (solo trucos)" },
    { key: "Usando espacio de hechizo superior", label: "Espacio superior", type: "text", placeholder: "El daño aumenta 1d6 por cada nivel…", wide: true },
    { key: "Descripción breve", label: "Descripción breve", type: "textarea" },
    { key: "Fuente", label: "Fuente", type: "text", placeholder: "Casera" },
  ],
  weapon: [
    { key: "Nombre", label: "Nombre", type: "text", required: true, wide: true },
    { key: "Categoría", label: "Categoría", type: "select", options: list(WEAPON_CATEGORIES) },
    { key: "Tipo", label: "Tipo", type: "select", options: list(WEAPON_TYPES) },
    { key: "Daño", label: "Daño", type: "text", placeholder: "1d8", required: true },
    { key: "Tipo de daño", label: "Tipo de daño", type: "select", options: list(DAMAGE_TYPES) },
    { key: "Propiedades", label: "Propiedades", type: "text", placeholder: "Sutil, Ligera, Arrojadiza (20/60)", wide: true },
    { key: "Maestría", label: "Maestría", type: "text", placeholder: "Mella" },
    { key: "Alcance (pies)", label: "Alcance (pies)", type: "text", placeholder: "80/320" },
    { key: "Peso (lb)", label: "Peso (lb)", type: "text" },
    { key: "Precio (pp)", label: "Precio (pp)", type: "text" },
    { key: "Fuente", label: "Fuente", type: "text", placeholder: "Casera" },
  ],
  armor: [
    { key: "Nombre", label: "Nombre", type: "text", required: true, wide: true },
    { key: "Tipo", label: "Tipo", type: "select", options: list(ARMOR_TYPES) },
    { key: "CA base", label: "CA base (escudo: el bono)", type: "text", placeholder: "14", required: true },
    {
      key: "Tope de DES", label: "Tope de DES", type: "select",
      options: [{ value: "", label: "Sin tope (ligera)" }, ...["1", "2", "3"].map((v) => ({ value: v, label: `Máximo +${v}` })), { value: "No suma", label: "No suma" }],
    },
    { key: "FUE mínima", label: "FUE mínima", type: "text" },
    { key: "Desventaja en Sigilo", label: "Desventaja en Sigilo", type: "yesno" },
    { key: "Peso (lb)", label: "Peso (lb)", type: "text" },
    { key: "Precio (pp)", label: "Precio (pp)", type: "text" },
    { key: "Fuente", label: "Fuente", type: "text", placeholder: "Casera" },
  ],
};

/** Fila vacía con los valores por defecto de cada select. */
export function emptyRow(kind: CatalogKind): Row {
  const row: Row = {};
  for (const f of FIELDS[kind]) {
    row[f.key] = f.type === "select" ? f.options[0].value : f.type === "yesno" ? "No" : "";
  }
  return row;
}

const labelClass = "text-[10px] font-medium uppercase tracking-widest text-gothic-on-surface-variant";
const inputClass =
  "w-full rounded-gothic-sm bg-gothic-surface-low px-3 py-2 text-sm text-gothic-on-surface ring-1 ring-gothic-outline-variant outline-none focus:ring-gothic-primary";

const TITLES: Record<CatalogKind, string> = { spell: "hechizo", weapon: "arma", armor: "armadura" };

export function CatalogItemForm({
  campaignId,
  kind,
  initial,
  editId,
  heading,
  onDone,
}: {
  campaignId: string;
  kind: CatalogKind;
  initial: Row;
  editId?: string;
  heading: string;
  onDone: () => void;
}) {
  const [row, setRow] = useState<Row>(initial);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const set = (key: string, value: string) => setRow((r) => ({ ...r, [key]: value }));

  const classes = (row["Clases"] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  function toggleClass(label: string, on: boolean) {
    const next = on ? [...classes, label] : classes.filter((c) => c !== label);
    set("Clases", next.join(", "));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const r = await saveCatalogItem(campaignId, kind, row, editId);
      if (r.ok) onDone();
      else setError(r.error);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-gothic-md bg-gothic-surface-low p-4 ring-1 ring-gothic-primary/40">
      <h2 className="font-gothic-headline text-lg text-gothic-primary">{heading}</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {FIELDS[kind].map((f) => {
          const id = `cat-${kind}-${f.key}`.replace(/[^a-zA-Z0-9-]/g, "-");
          if (f.type === "classes") {
            return (
              <fieldset key={f.key} className="flex flex-col gap-1.5 sm:col-span-2">
                <legend className={labelClass}>{f.label}</legend>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {CHARACTER_CLASSES.map((c) => (
                    <label key={c} className="flex items-center gap-2 text-xs text-gothic-on-surface">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-gothic-primary"
                        checked={classes.includes(CLASS_LABELS[c])}
                        onChange={(e) => toggleClass(CLASS_LABELS[c], e.target.checked)}
                      />
                      {CLASS_LABELS[c]}
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          }
          if (f.type === "yesno") {
            return (
              <label key={f.key} className="flex items-center gap-2 self-end text-sm text-gothic-on-surface">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-gothic-primary"
                  checked={row[f.key] === "Sí"}
                  onChange={(e) => set(f.key, e.target.checked ? "Sí" : "No")}
                />
                {f.label}
              </label>
            );
          }
          return (
            <div key={f.key} className={`flex flex-col gap-1 ${f.type === "textarea" || (f.type === "text" && f.wide) ? "sm:col-span-2" : ""}`}>
              <label htmlFor={id} className={labelClass}>{f.label}</label>
              {f.type === "select" ? (
                <select id={id} className={inputClass} value={row[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)}>
                  {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : f.type === "textarea" ? (
                <textarea id={id} rows={3} required className={inputClass} value={row[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} />
              ) : (
                <input
                  id={id}
                  className={inputClass}
                  value={row[f.key] ?? ""}
                  placeholder={f.placeholder}
                  required={f.required}
                  onChange={(e) => set(f.key, e.target.value)}
                />
              )}
            </div>
          );
        })}
      </div>

      {error && <p role="alert" className="rounded-gothic-sm bg-gothic-danger px-3 py-2 text-xs text-gothic-danger-bright">{error}</p>}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={isPending}
          className="h-11 px-5 rounded-gothic-sm bg-gothic-primary text-sm font-semibold text-gothic-on-primary hover:bg-gothic-brass-bright disabled:opacity-40"
        >
          {isPending ? "Guardando…" : editId ? "Guardar cambios" : `Crear ${TITLES[kind]}`}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="h-11 px-5 rounded-gothic-sm ring-1 ring-gothic-outline-variant text-sm text-gothic-on-surface-variant hover:bg-gothic-surface-high"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
