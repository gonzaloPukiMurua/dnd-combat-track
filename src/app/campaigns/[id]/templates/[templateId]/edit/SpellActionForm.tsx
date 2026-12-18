"use client";

import { useState, useTransition } from "react";
import { createSpellAction } from "@/lib/actions/characterSpells";
import {
  slotLevelOptions, spellActionDraft, suggestedSpellActionKind,
  type SpellActionKind, type SpellForAction, type Spellcasting,
} from "@/domain/catalog/spellActions";

// Fase C, tramo C4 (D-16) — el DM crea la acción de combate de un hechizo
// asignado. El borrador se calcula acá con el mismo helper puro que usa el
// servidor; el DM elige tipo y espacio y puede corregir la fórmula.

const KIND_LABELS: Record<SpellActionKind, string> = {
  ATTACK: "Ataque de conjuro",
  SAVE:   "Tirada de salvación",
  HEAL:   "Curación",
};
const ECONOMY_LABELS: Record<string, string> = { ACTION: "acción", BONUS_ACTION: "acción adicional", REACTION: "reacción" };

const labelClass = "text-[10px] font-medium uppercase tracking-widest text-gothic-on-surface-variant";
const inputClass =
  "w-full rounded-gothic-sm bg-gothic-surface-low px-3 py-2 text-sm text-gothic-on-surface ring-1 ring-gothic-outline-variant outline-none focus:ring-gothic-primary";

function signed(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

export function SpellActionForm({
  templateId,
  spell,
  characterLevel,
  spellcasting,
  onDone,
}: {
  templateId: string;
  spell: SpellForAction & { id: string };
  characterLevel: number;
  spellcasting: Spellcasting | null;
  onDone: () => void;
}) {
  const [kind, setKind] = useState<SpellActionKind>(suggestedSpellActionKind(spell));
  const slots = slotLevelOptions(spell.level);
  const [slotLevel, setSlotLevel] = useState<number | null>(slots[0] ?? null);
  const [formula, setFormula] = useState<string | null>(null); // null = la del borrador
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const r = spellActionDraft(spell, { kind, slotLevel, characterLevel, spellcasting });
  const shownFormula = formula ?? (r.ok ? r.draft.formula : "");

  function changeKind(next: SpellActionKind) {
    setKind(next);
    setFormula(null);
  }
  function changeSlot(next: number) {
    setSlotLevel(next);
    setFormula(null);
  }

  function create() {
    setError(null);
    startTransition(async () => {
      const res = await createSpellAction(templateId, spell.id, { kind, slotLevel, formula: shownFormula });
      if (res.ok) onDone();
      else setError(res.error);
    });
  }

  return (
    <div className="mt-2 space-y-2 rounded-gothic-sm bg-gothic-surface-low p-3 ring-1 ring-gothic-outline-variant">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <label className="space-y-1">
          <span className={labelClass}>Tipo</span>
          <select className={inputClass} value={kind} onChange={(e) => changeKind(e.target.value as SpellActionKind)}>
            {(Object.keys(KIND_LABELS) as SpellActionKind[]).map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
          </select>
        </label>
        {slots.length > 0 && (
          <label className="space-y-1">
            <span className={labelClass}>Espacio</span>
            <select className={inputClass} value={slotLevel ?? ""} onChange={(e) => changeSlot(Number(e.target.value))}>
              {slots.map((l) => <option key={l} value={l}>Nivel {l}</option>)}
            </select>
          </label>
        )}
        <label className="space-y-1">
          <span className={labelClass}>Fórmula</span>
          <input
            className={`${inputClass} font-mono`}
            value={shownFormula}
            onChange={(e) => setFormula(e.target.value)}
            disabled={!r.ok}
            aria-label="Fórmula de la acción"
          />
        </label>
      </div>

      {r.ok ? (
        <p className="text-xs text-gothic-on-surface-variant">
          {r.draft.name} · {ECONOMY_LABELS[r.draft.economyType]}
          {r.draft.attackBonus !== null && <> · {signed(r.draft.attackBonus)} al ataque</>}
          {r.draft.saveDc !== null && <> · CD {r.draft.saveDc} de {r.draft.saveAbility}</>}
          {r.draft.uses > 1 && <> · {r.draft.uses} tiradas</>}
          {r.draft.damageType && <> · {r.draft.damageType}</>}
        </p>
      ) : (
        <p className="text-xs text-gothic-danger-bright">{r.error}</p>
      )}
      {r.ok && r.warnings.map((w) => <p key={w} className="text-xs text-gothic-brass-bright">{w}</p>)}
      {error && <p className="text-xs text-gothic-danger-bright">{error}</p>}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={create}
          disabled={isPending || !r.ok || shownFormula.trim() === ""}
          className="h-9 px-4 rounded-gothic-sm bg-gothic-primary text-xs font-semibold text-gothic-on-primary hover:bg-gothic-brass-bright disabled:opacity-40"
        >
          {isPending ? "Creando…" : "Crear acción"}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="h-9 px-4 rounded-gothic-sm ring-1 ring-gothic-outline-variant text-xs text-gothic-on-surface-variant hover:bg-gothic-surface-high"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
