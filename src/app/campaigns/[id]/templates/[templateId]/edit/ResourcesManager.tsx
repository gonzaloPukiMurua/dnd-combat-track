"use client";

import { useState, useTransition } from "react";
import { createResource, deleteResource, fillSpellSlots, updateResourceMax } from "@/lib/actions/resources";
import { MAX_RESOURCE, rechargeLabel, rechargeMode, suggestedMax, type CatalogEntry } from "@/domain/character/resources";
import {
  CASTER_LABELS, MAX_TABLE_LEVEL, casterOptions, planSlots, planSummary, type CasterType,
} from "@/domain/character/spellSlots";

// P2 — el DM crea, ajusta el máximo y borra los recursos consumibles del personaje.
// El uso (gastar/recuperar) lo hace el dueño desde su ficha.

type Row = {
  id: string;
  name: string;
  level: number | null;
  max: number;
  used: number;
  shortRestRecoveryAmount: number;
  fullRecoveryOnShortRest: boolean;
};

// Las tres reglas de recarga que muestra el formulario (catalogo-recursos-clase.md §2.1).
type RechargeMode = "LONG" | "SHORT_FULL" | "SHORT_PARTIAL";

// A4 — una fila del catálogo global de recursos de la clase del personaje.
export type CatalogOption = CatalogEntry & { id: string; name: string; note: string | null; verified: boolean };

const labelClass = "text-xs font-medium uppercase tracking-widest text-gothic-on-surface-variant";
const inputClass =
  "w-full rounded-gothic-sm bg-gothic-surface-low px-3 py-2 text-sm text-gothic-on-surface ring-1 ring-gothic-outline-variant outline-none focus:ring-gothic-primary";

function ResourceRow({ row }: { row: Row }) {
  const [max, setMax] = useState(String(row.max));
  const [msg, setMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function saveMax() {
    setMsg(null);
    startTransition(async () => {
      const r = await updateResourceMax(row.id, Number(max));
      if (!r.ok) setMsg(r.error);
    });
  }

  function remove() {
    setMsg(null);
    startTransition(async () => {
      const r = await deleteResource(row.id);
      if (!r.ok) setMsg(r.error);
    });
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-gothic-sm bg-gothic-surface p-3 ring-1 ring-gothic-outline-variant">
      <div className="flex items-center justify-between gap-2 text-sm text-gothic-on-surface">
        <span>
          {row.name}
          <span className="ml-2 text-xs text-gothic-on-surface-variant">
            {row.level !== null ? `nivel ${row.level}` : "clase"} · {rechargeLabel(row)}
          </span>
        </span>
        <span className="text-xs text-gothic-on-surface-variant">usados {row.used}</span>
      </div>
      <div className="flex items-center gap-2">
        <label className="text-xs text-gothic-on-surface-variant">Máximo</label>
        <input
          type="number"
          min={1}
          max={MAX_RESOURCE}
          value={max}
          onChange={(e) => setMax(e.target.value)}
          className={`${inputClass} h-9 w-20 font-mono`}
        />
        <button type="button" onClick={saveMax} disabled={isPending} className="h-9 px-3 rounded-gothic-sm ring-1 ring-gothic-outline-variant text-xs text-gothic-on-surface-variant hover:bg-gothic-surface-high disabled:opacity-40">
          Guardar máximo
        </button>
        <button type="button" onClick={remove} disabled={isPending} className="h-9 px-3 rounded-gothic-sm ring-1 ring-gothic-outline-variant text-xs text-gothic-on-surface-variant hover:text-gothic-danger-bright disabled:opacity-40">
          Borrar
        </button>
      </div>
      {msg && <p className="text-xs text-gothic-danger-bright">{msg}</p>}
    </div>
  );
}

// C6 — completa los espacios de conjuro desde la tabla. Primero muestra qué va a
// cambiar; el servidor vuelve a calcularlo al confirmar.
function SpellSlotsFiller({
  templateId, characterClass, characterLevel, resources,
}: { templateId: string; characterClass: string | null; characterLevel: number; resources: Row[] }) {
  const options = casterOptions(characterClass);
  const [type, setType] = useState<CasterType | "">(options.length === 1 && options[0] !== "THIRD" ? options[0] : "");
  const [preview, setPreview] = useState<string[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  if (options.length === 0) return null;

  function showPreview() {
    setMsg(null);
    if (type === "") return;
    try {
      const lines = planSummary(planSlots(type, characterLevel, resources));
      if (lines.length === 0 || lines.every((l) => l.includes("no está en la tabla"))) {
        setPreview(null);
        setMsg({ ok: true, text: type === "THIRD" && characterLevel < 3 ? "El tercio de lanzador tiene espacios desde nivel 3." : "Los espacios ya están como dice la tabla." });
        return;
      }
      setPreview(lines);
    } catch (err) {
      setPreview(null);
      setMsg({ ok: false, text: err instanceof Error ? err.message : "No se pudo calcular la tabla" });
    }
  }

  function confirm() {
    if (type === "") return;
    startTransition(async () => {
      const r = await fillSpellSlots(templateId, type);
      setPreview(null);
      setMsg(r.ok ? { ok: true, text: "Espacios completados" } : { ok: false, text: r.error });
    });
  }

  return (
    <div className="space-y-2 border-t border-gothic-outline-variant pt-4">
      <p className={labelClass}>Espacios de conjuro</p>
      {characterLevel > MAX_TABLE_LEVEL ? (
        <p className="text-xs text-gothic-on-surface-variant">La tabla llega hasta nivel {MAX_TABLE_LEVEL}: cargá los espacios a mano.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {options[0] === "THIRD" ? (
              <label className="flex items-center gap-2 text-xs text-gothic-on-surface-variant">
                <input type="checkbox" checked={type === "THIRD"} onChange={(e) => { setType(e.target.checked ? "THIRD" : ""); setPreview(null); setMsg(null); }} />
                Tiene subclase lanzadora (Caballero Arcano o Embaucador Arcano)
              </label>
            ) : (
              <span className="text-xs text-gothic-on-surface-variant">{CASTER_LABELS[options[0]]}</span>
            )}
            <button type="button" onClick={showPreview} disabled={isPending || type === ""} className="h-9 px-3 rounded-gothic-sm ring-1 ring-gothic-outline-variant text-xs text-gothic-on-surface-variant hover:bg-gothic-surface-high disabled:opacity-40">
              Completar espacios para nivel {characterLevel}
            </button>
          </div>
          {preview && (
            <div className="space-y-2 rounded-gothic-sm bg-gothic-surface p-3 ring-1 ring-gothic-outline-variant">
              <ul className="list-disc pl-5 text-xs text-gothic-on-surface">
                {preview.map((l) => <li key={l}>{l}</li>)}
              </ul>
              <div className="flex gap-2">
                <button type="button" onClick={confirm} disabled={isPending} className="h-9 px-3 rounded-gothic-sm bg-gothic-primary text-xs font-semibold text-gothic-on-primary hover:bg-gothic-brass-bright disabled:opacity-40">
                  {isPending ? "Guardando…" : "Confirmar"}
                </button>
                <button type="button" onClick={() => setPreview(null)} disabled={isPending} className="h-9 px-3 rounded-gothic-sm ring-1 ring-gothic-outline-variant text-xs text-gothic-on-surface-variant disabled:opacity-40">
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {msg && <p className={`text-xs ${msg.ok ? "text-gothic-success-text" : "text-gothic-danger-bright"}`}>{msg.text}</p>}
    </div>
  );
}

export function ResourcesManager({
  templateId,
  resources,
  catalog = [],
  className = null,
  characterClass = null,
  characterLevel,
}: {
  templateId: string;
  resources: Row[];
  /** A4: recursos del catálogo para la clase del personaje (vacío si no tiene clase). */
  catalog?: CatalogOption[];
  className?: string | null;
  /** C6: clase del personaje (valor del enum), para el tipo de lanzador. */
  characterClass?: string | null;
  /** Nivel del personaje: decide qué filas del catálogo están disponibles y el máximo sugerido. */
  characterLevel: number;
}) {
  const [name, setName] = useState("");
  const [max, setMax] = useState("1");
  const [mode, setMode] = useState<RechargeMode>("LONG");
  const [shortAmount, setShortAmount] = useState("1");
  const [level, setLevel] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const [picked, setPicked] = useState<CatalogOption | null>(null);

  // A4: elegir del catálogo precarga nombre, recarga y un máximo sugerido para el
  // nivel actual. El DM revisa el número antes de agregar (D-15).
  function pick(id: string) {
    const option = catalog.find((c) => c.id === id) ?? null;
    setPicked(option);
    setMsg(null);
    if (!option) return;
    const m = rechargeMode(option);
    setName(option.name);
    setMode(m);
    setShortAmount(m === "SHORT_PARTIAL" ? String(option.shortRestRecoveryAmount) : "1");
    setLevel("");
    const suggestion = suggestedMax(option, characterLevel);
    setMax(suggestion === null ? "" : String(suggestion));
  }

  function add() {
    setMsg(null);
    startTransition(async () => {
      const r = await createResource(templateId, {
        name,
        max: Number(max),
        fullRecoveryOnShortRest: mode === "SHORT_FULL",
        shortRestRecoveryAmount: mode === "SHORT_PARTIAL" ? Number(shortAmount) : 0,
        level: level === "" ? null : Number(level),
      });
      if (r.ok) {
        setName(""); setMax("1"); setLevel(""); setMode("LONG"); setShortAmount("1"); setPicked(null);
        setMsg({ ok: true, text: "Recurso agregado" });
      } else {
        setMsg({ ok: false, text: r.error });
      }
    });
  }

  return (
    <section className="rounded-gothic-md bg-gothic-surface-low ring-1 ring-gothic-outline-variant p-5 space-y-4">
      <div className="space-y-1">
        <h2 className="font-gothic-headline text-lg text-gothic-primary">Recursos</h2>
        <p className="text-xs text-gothic-on-surface-variant">Espacios de conjuro y recursos de clase. El dueño los gasta desde su ficha.</p>
      </div>

      {resources.length === 0 ? (
        <p className="text-sm text-gothic-on-surface-variant">Todavía no hay recursos cargados.</p>
      ) : (
        <div className="space-y-2">
          {/* La clave incluye el máximo: si cambia desde afuera (C6), el campo se vuelve a armar con el valor nuevo. */}
          {resources.map((r) => <ResourceRow key={`${r.id}-${r.max}`} row={r} />)}
        </div>
      )}

      <SpellSlotsFiller templateId={templateId} characterClass={characterClass} characterLevel={characterLevel} resources={resources} />

      <div className="space-y-3 border-t border-gothic-outline-variant pt-4">
        <p className={labelClass}>Agregar recurso</p>
        {catalog.length > 0 && (
          <div className="space-y-1.5">
            <select
              className={inputClass}
              aria-label="Elegir del catálogo"
              value={picked?.id ?? ""}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">Elegir del catálogo de {className ?? "la clase"}…</option>
              {catalog.map((c) => (
                <option key={c.id} value={c.id} disabled={characterLevel < c.fromLevel}>
                  {c.name}{characterLevel < c.fromLevel ? ` (desde nivel ${c.fromLevel})` : ""}
                </option>
              ))}
            </select>
            {picked && (
              <p className="text-xs text-gothic-on-surface-variant">
                {!picked.verified && <span className="mr-1.5 text-gothic-brass-bright">Sin verificar contra el libro.</span>}
                {picked.note ?? ""}
                {max === "" && " Escribí el máximo: depende de un modificador."}
              </p>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <input className={inputClass} placeholder="Nombre (ej. Furia)" value={name} onChange={(e) => setName(e.target.value)} />
          <input className={`${inputClass} font-mono`} type="number" min={1} max={MAX_RESOURCE} placeholder="Máximo" value={max} onChange={(e) => setMax(e.target.value)} />
          <select className={inputClass} aria-label="Recarga" value={mode} onChange={(e) => setMode(e.target.value as RechargeMode)}>
            <option value="LONG">Solo con descanso largo</option>
            <option value="SHORT_FULL">Todo con descanso corto</option>
            <option value="SHORT_PARTIAL">Algunos usos con descanso corto</option>
          </select>
          <input className={`${inputClass} font-mono`} type="number" min={1} max={9} placeholder="Nivel (solo conjuros)" value={level} onChange={(e) => setLevel(e.target.value)} />
          {mode === "SHORT_PARTIAL" && (
            <label className="col-span-2 flex items-center gap-2 text-xs text-gothic-on-surface-variant">
              Usos que vuelven con descanso corto
              <input className={`${inputClass} h-9 w-20 font-mono`} type="number" min={1} max={MAX_RESOURCE} value={shortAmount} onChange={(e) => setShortAmount(e.target.value)} />
            </label>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={add} disabled={isPending || name.trim() === ""} className="h-11 px-5 rounded-gothic-sm bg-gothic-primary font-gothic-body text-sm font-semibold text-gothic-on-primary hover:bg-gothic-brass-bright disabled:opacity-40">
            {isPending ? "Agregando…" : "Agregar recurso"}
          </button>
          {msg && <span className={`text-xs ${msg.ok ? "text-gothic-success-text" : "text-gothic-danger-bright"}`}>{msg.text}</span>}
        </div>
      </div>
    </section>
  );
}
