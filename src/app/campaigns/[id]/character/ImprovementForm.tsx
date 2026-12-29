"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { applyAbilityImprovement } from "@/lib/actions/improvement";
import {
  IMPROVEMENT_ABILITIES,
  IMPROVEMENT_SCORE_MAX,
  applyImprovement,
  conHpChange,
  improvementError,
  type ImprovementChoice,
  type Scores,
} from "@/domain/character/improvement";
import type { Ability } from "@/domain/character/rules";

// Fase D, tramo D2 (H5) — el jugador reparte la mejora de característica que le
// dejó la subida de nivel. La validación final la hace la acción en el servidor.

const ABILITY_NAME: Record<Ability, string> = {
  str: "Fuerza", dex: "Destreza", con: "Constitución", int: "Inteligencia", wis: "Sabiduría", cha: "Carisma",
};

const selectClass =
  "h-11 w-full rounded-gothic-sm bg-gothic-surface-low px-3 text-sm text-gothic-on-surface outline-none ring-1 ring-gothic-outline-variant focus:ring-gothic-primary";
const labelClass = "text-[10px] uppercase tracking-widest text-gothic-on-surface-variant";

function mod(score: number): string {
  const m = Math.floor((score - 10) / 2);
  return m >= 0 ? `+${m}` : `${m}`;
}

export function ImprovementForm({
  levelUpId, toLevel, level, scores, pendingCount,
}: {
  levelUpId: string;
  /** Nivel que dio la mejora. */
  toLevel: number;
  /** Nivel actual del personaje (para los PG por CON). */
  level: number;
  scores: Scores;
  /** Cuántas mejoras pendientes hay en total (el Guerrero puede tener dos). */
  pendingCount: number;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"two" | "split">("two");
  const [first, setFirst] = useState<Ability | "">("");
  const [second, setSecond] = useState<Ability | "">("");
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const choice: ImprovementChoice =
    mode === "two"
      ? (first ? { [first]: 2 } : {})
      : (first && second && first !== second ? { [first]: 1, [second]: 1 } : {});
  const choiceError = Object.keys(choice).length === 0 ? null : improvementError(scores, choice);
  const ready = Object.keys(choice).length > 0 && choiceError === null;
  const next = ready ? applyImprovement(scores, choice) : null;
  const hpChange = next ? conHpChange(level, scores.con, next.con) : 0;

  function reset() {
    setReviewing(false);
    setError(null);
  }

  function confirm() {
    setError(null);
    startTransition(async () => {
      const r = await applyAbilityImprovement(levelUpId, choice);
      if (r.ok) {
        reset();
        setFirst("");
        setSecond("");
        router.refresh();
      } else {
        setError(r.error);
        setReviewing(false);
      }
    });
  }

  const options = (exclude: Ability | "") =>
    IMPROVEMENT_ABILITIES.filter((a) => a !== exclude).map((a) => (
      <option key={a} value={a} disabled={scores[a] >= IMPROVEMENT_SCORE_MAX}>
        {ABILITY_NAME[a]} ({scores[a]})
      </option>
    ));

  return (
    <div className="flex flex-col gap-3 rounded-gothic-sm bg-gothic-surface p-4 ring-1 ring-gothic-primary">
      <p className="text-sm text-gothic-on-surface">
        El nivel {toLevel} te dio una mejora de característica: +2 a una o +1 a dos, sin pasar de {IMPROVEMENT_SCORE_MAX}.
        {pendingCount > 1 && ` Tenés ${pendingCount} pendientes: se reparten de a una.`}
      </p>
      <p className="text-xs text-gothic-on-surface-variant">
        Si preferís una dote, avisale al DM: la marca él y la carga como rasgo.
      </p>

      <fieldset className="flex flex-wrap gap-4 text-sm text-gothic-on-surface" disabled={reviewing || isPending}>
        <legend className="sr-only">Tipo de mejora</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="mode" checked={mode === "two"} onChange={() => { setMode("two"); setSecond(""); reset(); }} />
          +2 a una
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="mode" checked={mode === "split"} onChange={() => { setMode("split"); reset(); }} />
          +1 a dos
        </label>
      </fieldset>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className={labelClass}>{mode === "two" ? "Característica (+2)" : "Primera (+1)"}</span>
          <select className={selectClass} value={first} disabled={reviewing || isPending}
            onChange={(e) => { setFirst(e.target.value as Ability | ""); reset(); }}>
            <option value="">Elegí…</option>
            {options("")}
          </select>
        </label>
        {mode === "split" && (
          <label className="flex flex-col gap-1">
            <span className={labelClass}>Segunda (+1)</span>
            <select className={selectClass} value={second} disabled={reviewing || isPending}
              onChange={(e) => { setSecond(e.target.value as Ability | ""); reset(); }}>
              <option value="">Elegí…</option>
              {options(first)}
            </select>
          </label>
        )}
      </div>

      {choiceError && <p className="text-xs text-gothic-danger-bright">{choiceError}</p>}

      {next && (
        <ul className="list-disc pl-5 text-sm text-gothic-on-surface">
          {(Object.keys(choice) as Ability[]).map((a) => (
            <li key={a}>
              {ABILITY_NAME[a]}: {scores[a]} ({mod(scores[a])}) → {next[a]} ({mod(next[a])})
            </li>
          ))}
          {hpChange > 0 && <li>Sube el modificador de CON: +{hpChange} PV máximos</li>}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {error && <span className="text-xs text-gothic-danger-bright">{error}</span>}
        {reviewing ? (
          <>
            <span className="text-xs text-gothic-on-surface-variant">Una vez aplicada no la podés cambiar desde acá.</span>
            <button type="button" onClick={reset} disabled={isPending}
              className="h-11 rounded-gothic-sm px-4 text-sm text-gothic-on-surface-variant ring-1 ring-gothic-outline-variant hover:text-gothic-on-surface disabled:opacity-50">
              Volver
            </button>
            <button type="button" onClick={confirm} disabled={isPending}
              className="h-11 rounded-gothic-sm bg-gothic-primary px-5 font-gothic-body text-sm font-semibold text-gothic-on-primary hover:bg-gothic-brass-bright disabled:opacity-50">
              {isPending ? "Aplicando…" : "Confirmar mejora"}
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setReviewing(true)} disabled={!ready}
            className="h-11 rounded-gothic-sm bg-gothic-primary px-5 font-gothic-body text-sm font-semibold text-gothic-on-primary hover:bg-gothic-brass-bright disabled:opacity-50">
            Aplicar mejora
          </button>
        )}
      </div>
    </div>
  );
}
