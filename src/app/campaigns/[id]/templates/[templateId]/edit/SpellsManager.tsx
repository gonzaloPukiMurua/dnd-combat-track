"use client";

import { useState, useTransition } from "react";
import { assignSpell, unassignSpell } from "@/lib/actions/characterSpells";
import { groupSpellsByLevel } from "@/domain/catalog/spells";
import { CLASS_LABELS, type CharacterClass } from "@/domain/character/progression";
import type { SpellForAction, Spellcasting } from "@/domain/catalog/spellActions";
import { SpellActionForm } from "./SpellActionForm";

// Fase C, tramo C2 — el DM asigna y quita hechizos del catálogo a un personaje.
// Por defecto se ofrecen los de su clase; se puede ampliar a todas las clases.

type Option = { id: string; name: string; level: number; school: string; classes: string[]; verified: boolean };
// C4: los campos de SpellForAction arman la acción de combate; actionNames son las ya creadas.
type Assigned = SpellForAction & { id: string; school: string; verified: boolean; actionNames: string[] };
type CasterInfo = { characterLevel: number; spellcasting: Spellcasting | null };

const labelClass = "text-xs font-medium uppercase tracking-widest text-gothic-on-surface-variant";
const inputClass =
  "w-full rounded-gothic-sm bg-gothic-surface-low px-3 py-2 text-sm text-gothic-on-surface ring-1 ring-gothic-outline-variant outline-none focus:ring-gothic-primary";

function AssignedRow({ templateId, spell, caster }: { templateId: string; spell: Assigned; caster: CasterInfo }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [isPending, startTransition] = useTransition();
  function remove() {
    setMsg(null);
    startTransition(async () => {
      const r = await unassignSpell(templateId, spell.id);
      if (!r.ok) setMsg(r.error);
    });
  }
  return (
    <li className="rounded-gothic-sm bg-gothic-surface px-3 py-2 ring-1 ring-gothic-outline-variant">
     <div className="flex items-center justify-between gap-2">
      <span className="flex flex-col">
        <span className="text-sm text-gothic-on-surface">
          {spell.name}
          {!spell.verified && <span className="ml-2 text-[10px] uppercase tracking-wide text-gothic-brass-bright">sin verificar</span>}
        </span>
        <span className="text-[10px] uppercase tracking-widest text-gothic-on-surface-variant">{spell.school}</span>
        {spell.actionNames.length > 0 && (
          <span className="text-xs text-gothic-success-text">En combate: {spell.actionNames.join(", ")}</span>
        )}
        {msg && <span className="text-xs text-gothic-danger-bright">{msg}</span>}
      </span>
      <span className="flex shrink-0 gap-2">
      {spell.damage && !creating && (
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="h-9 shrink-0 px-3 rounded-gothic-sm ring-1 ring-gothic-outline-variant text-xs text-gothic-on-surface-variant hover:text-gothic-primary"
        >
          Crear acción
        </button>
      )}
      <button
        type="button"
        onClick={remove}
        disabled={isPending}
        className="h-9 shrink-0 px-3 rounded-gothic-sm ring-1 ring-gothic-outline-variant text-xs text-gothic-on-surface-variant hover:text-gothic-danger-bright disabled:opacity-40"
      >
        Quitar
      </button>
      </span>
     </div>
      {creating && (
        <SpellActionForm
          templateId={templateId}
          spell={spell}
          characterLevel={caster.characterLevel}
          spellcasting={caster.spellcasting}
          onDone={() => setCreating(false)}
        />
      )}
    </li>
  );
}

export function SpellsManager({
  templateId,
  characterClass,
  assigned,
  options,
  caster,
}: {
  templateId: string;
  characterClass: CharacterClass | null;
  assigned: Assigned[];
  options: Option[];
  caster: CasterInfo;
}) {
  const [onlyClass, setOnlyClass] = useState(characterClass !== null);
  const [level, setLevel] = useState("");
  const [picked, setPicked] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const assignedIds = new Set(assigned.map((s) => s.id));
  const available = options.filter((o) =>
    !assignedIds.has(o.id) &&
    (!onlyClass || characterClass === null || o.classes.includes(characterClass)) &&
    (level === "" || o.level === Number(level)));

  function add() {
    if (!picked) return;
    setMsg(null);
    startTransition(async () => {
      const r = await assignSpell(templateId, picked);
      if (r.ok) {
        setPicked("");
        setMsg({ ok: true, text: "Hechizo agregado" });
      } else {
        setMsg({ ok: false, text: r.error });
      }
    });
  }

  return (
    <section className="rounded-gothic-md bg-gothic-surface-low ring-1 ring-gothic-outline-variant p-5 space-y-4">
      <div className="space-y-1">
        <h2 className="font-gothic-headline text-lg text-gothic-primary">Hechizos</h2>
        <p className="text-xs text-gothic-on-surface-variant">
          Del catálogo de la campaña. El jugador los ve en su ficha con su CD y bono de ataque de conjuro.
          Los que hacen daño o curan pueden tener su acción de combate («Crear acción»).
        </p>
      </div>

      {assigned.length === 0 ? (
        <p className="text-sm text-gothic-on-surface-variant">Todavía no tiene hechizos asignados.</p>
      ) : (
        <div className="space-y-3">
          {groupSpellsByLevel(assigned).map((g) => (
            <div key={g.level} className="space-y-1.5">
              <p className={labelClass}>{g.label}</p>
              <ul className="space-y-1.5">
                {g.spells.map((s) => <AssignedRow key={s.id} templateId={templateId} spell={s} caster={caster} />)}
              </ul>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3 border-t border-gothic-outline-variant pt-4">
        <p className={labelClass}>Agregar hechizo</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <select className={inputClass} aria-label="Nivel del hechizo" value={level} onChange={(e) => { setLevel(e.target.value); setPicked(""); }}>
            <option value="">Todos los niveles</option>
            {[0, 1, 2, 3, 4].map((l) => <option key={l} value={l}>{l === 0 ? "Trucos" : `Nivel ${l}`}</option>)}
          </select>
          {characterClass && (
            <label className="flex items-center gap-2 text-xs text-gothic-on-surface-variant">
              <input type="checkbox" className="h-4 w-4 accent-gothic-primary" checked={onlyClass} onChange={(e) => { setOnlyClass(e.target.checked); setPicked(""); }} />
              Solo de {CLASS_LABELS[characterClass]}
            </label>
          )}
          <select className={`${inputClass} sm:col-span-2`} aria-label="Hechizo a agregar" value={picked} onChange={(e) => setPicked(e.target.value)}>
            <option value="">{available.length === 0 ? "No hay hechizos con esos filtros" : `Elegí un hechizo (${available.length})…`}</option>
            {available.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} · {o.level === 0 ? "truco" : `nivel ${o.level}`}{o.verified ? "" : " · sin verificar"}
              </option>
            ))}
          </select>
        </div>
        {!characterClass && (
          <p className="text-xs text-gothic-on-surface-variant">El personaje no tiene clase cargada: se muestran los hechizos de todas las clases.</p>
        )}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={add}
            disabled={isPending || picked === ""}
            className="h-11 px-5 rounded-gothic-sm bg-gothic-primary font-gothic-body text-sm font-semibold text-gothic-on-primary hover:bg-gothic-brass-bright disabled:opacity-40"
          >
            {isPending ? "Agregando…" : "Agregar hechizo"}
          </button>
          {msg && <span className={`text-xs ${msg.ok ? "text-gothic-success-text" : "text-gothic-danger-bright"}`}>{msg.text}</span>}
        </div>
      </div>
    </section>
  );
}
