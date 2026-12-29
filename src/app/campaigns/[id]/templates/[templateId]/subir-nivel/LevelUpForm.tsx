"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { levelUpCharacter } from "@/lib/actions/levelUp";
import { CASTER_LABELS } from "@/domain/character/spellSlots";
import { MAX_HP_GAIN } from "@/domain/character/levelUp";
import type { LevelUpPreview } from "@/lib/actions/internal/levelUp";

const sectionClass = "space-y-2 rounded-gothic-md bg-gothic-surface-low p-5 ring-1 ring-gothic-outline-variant";
const labelClass = "text-xs font-medium uppercase tracking-widest text-gothic-on-surface-variant";

export function LevelUpForm({
  templateId, editHref, preview, thirdPreview,
}: {
  templateId: string;
  editHref: string;
  preview: LevelUpPreview;
  /** Mismo resumen con espacios de tercio de lanzador (solo Guerrero y Pícaro). */
  thirdPreview: LevelUpPreview | null;
}) {
  const router = useRouter();
  const [third, setThird] = useState(false);
  const [hp, setHp] = useState(preview.suggestedHp === null ? "" : String(preview.suggestedHp));
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const p = third && thirdPreview ? thirdPreview : preview;

  function confirm() {
    setError(null);
    startTransition(async () => {
      const r = await levelUpCharacter(templateId, { hpGained: Number(hp), thirdCaster: third, fromLevel: p.fromLevel });
      if (r.ok) router.push(editHref);
      else setError(r.error);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <section className={sectionClass}>
        <p className={labelClass}>Nivel {p.fromLevel} → {p.toLevel}</p>
        <ul className="space-y-1 text-sm text-gothic-on-surface">
          <li>Competencia: +{p.proficiency.from} → +{p.proficiency.to}</li>
          {p.hitDice && <li>Dados de golpe: {p.hitDice.from} → {p.hitDice.to}</li>}
          {p.improvement && <li>Gana una mejora de característica: queda pendiente para el jugador.</li>}
        </ul>
      </section>

      <section className={sectionClass}>
        <label htmlFor="hpGained" className={labelClass}>PG ganados</label>
        <input
          id="hpGained"
          type="number"
          min={1}
          max={MAX_HP_GAIN}
          value={hp}
          onChange={(e) => setHp(e.target.value)}
          className="h-10 w-24 rounded-gothic-sm bg-gothic-surface px-3 font-mono text-sm text-gothic-on-surface ring-1 ring-gothic-outline-variant outline-none focus:ring-gothic-primary"
        />
        <p className="text-xs text-gothic-on-surface-variant">
          {preview.suggestedHp === null
            ? "El personaje no tiene clase: escribí los PG ganados."
            : `Precargado el promedio (${preview.suggestedHp}). Si en tu mesa se tira, escribí el resultado.`}
          {" "}Suben los PG máximos y, si no está al máximo, también los actuales.
        </p>
      </section>

      {(p.casterType || thirdPreview) && (
        <section className={sectionClass}>
          <p className={labelClass}>Espacios de conjuro</p>
          {thirdPreview && (
            <label className="flex items-center gap-2 text-xs text-gothic-on-surface-variant">
              <input type="checkbox" checked={third} onChange={(e) => setThird(e.target.checked)} />
              Tiene subclase lanzadora (Caballero Arcano o Embaucador Arcano)
            </label>
          )}
          {p.casterType && <p className="text-xs text-gothic-on-surface-variant">{CASTER_LABELS[p.casterType]}</p>}
          {p.slotError ? (
            <p className="text-xs text-gothic-danger-bright">{p.slotError}</p>
          ) : p.casterType && p.slotLines.length === 0 ? (
            <p className="text-sm text-gothic-on-surface">Sin cambios en los espacios.</p>
          ) : (
            <ul className="list-disc pl-5 text-sm text-gothic-on-surface">
              {p.slotLines.map((l) => <li key={l}>{l}</li>)}
            </ul>
          )}
        </section>
      )}

      {p.reminders.length > 0 && (
        <section className={sectionClass}>
          <p className={labelClass}>Para revisar a mano</p>
          <ul className="list-disc pl-5 text-sm text-gothic-on-surface">
            {p.reminders.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </section>
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={confirm}
          disabled={isPending || hp === "" || !!p.slotError}
          className="h-11 px-5 rounded-gothic-sm bg-gothic-primary font-gothic-body text-sm font-semibold text-gothic-on-primary hover:bg-gothic-brass-bright disabled:opacity-40"
        >
          {isPending ? "Subiendo…" : `Subir a nivel ${p.toLevel}`}
        </button>
        {error && <span className="text-xs text-gothic-danger-bright">{error}</span>}
      </div>
    </div>
  );
}
