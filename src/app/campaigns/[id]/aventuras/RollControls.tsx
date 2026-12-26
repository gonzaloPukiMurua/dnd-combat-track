"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { recordCheckAttempt, recordDeduction, recordFatigue, revealClue } from "@/lib/actions/adventureRolls";
import type { RollCandidate } from "@/lib/actions/queries/adventures";
import { ErrorText, inputClass, labelClass, primaryBtn, secondaryBtn } from "./AdventureForms";

// Fase B, tramo B4 (H13, H15) — controles del DM en la aventura activa:
// tiradas de las pruebas del bloque, deducción, pistas y fatiga. El bono que se
// muestra viene del servidor (getRollCandidates) y es el mismo que se guarda.

type Result = { ok: true } | { ok: false; error: string };

export type CheckOption = { id: string; label: string; dc: number; kind: "SKILL" | "SAVE"; skill: string | null; ability: string | null };

function signed(n: number) {
  return n < 0 ? `− ${Math.abs(n)}` : `+ ${n}`;
}

function parseIntOrNull(text: string): number | null {
  if (text.trim() === "") return null;
  const n = Number(text);
  return Number.isInteger(n) ? n : Number.NaN;
}

function useRun() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  function run(action: () => Promise<Result>, onOk?: () => void) {
    setError(null);
    startTransition(async () => {
      const r = await action();
      if (!r.ok) return setError(r.error);
      onOk?.();
      router.refresh();
    });
  }
  return { error, isPending, run };
}

/** Presentes por defecto; "mostrar todos" para quien llegó sin marcar (§4.3). */
function useCandidates(candidates: RollCandidate[], presentIds: string[]) {
  const [showAll, setShowAll] = useState(false);
  const noOnePresent = presentIds.length === 0;
  const list = showAll || noOnePresent ? candidates : candidates.filter((c) => presentIds.includes(c.id));
  const toggle = noOnePresent ? (
    <p className="text-xs text-gothic-on-surface-variant">Nadie marcó «Estoy presente»: se muestran todos los personajes.</p>
  ) : (
    <label className="flex items-center gap-2 text-xs text-gothic-on-surface-variant">
      <input type="checkbox" className="h-4 w-4 accent-gothic-primary" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
      Mostrar todos los personajes, no solo los presentes
    </label>
  );
  return { list, toggle };
}

// ─── Tirada de una prueba ────────────────────────────────────────────────────

export function CheckRollForm({
  adventureId, checks, candidates, presentIds,
}: { adventureId: string; checks: CheckOption[]; candidates: RollCandidate[]; presentIds: string[] }) {
  const { list, toggle } = useCandidates(candidates, presentIds);
  const [checkId, setCheckId] = useState(checks[0]?.id ?? "");
  const [templateId, setTemplateId] = useState("");
  const [roll, setRoll] = useState("");
  const [total, setTotal] = useState("");
  const { error, isPending, run } = useRun();

  const check = checks.find((c) => c.id === checkId);
  const who = list.find((c) => c.id === templateId);
  const bonus = check && who ? (check.kind === "SKILL" ? who.skills[check.skill ?? ""] : who.saves[check.ability ?? ""]) : undefined;
  const rollN = parseIntOrNull(roll);
  const totalN = parseIntOrNull(total);
  const preview = bonus !== undefined && rollN !== null && !Number.isNaN(rollN) ? (totalN ?? rollN + bonus) : null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (rollN === null || Number.isNaN(rollN)) return;
    run(
      () => recordCheckAttempt(adventureId, { checkId, templateId, roll: rollN, total: totalN }),
      () => { setRoll(""); setTotal(""); },
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <span className={labelClass}>Anotar una tirada</span>
      <div className="grid gap-2 sm:grid-cols-2">
        <select aria-label="Prueba" className={inputClass} value={checkId} onChange={(e) => setCheckId(e.target.value)}>
          {checks.map((c) => <option key={c.id} value={c.id}>{c.label} · CD {c.dc}</option>)}
        </select>
        <select aria-label="Quién tira" className={inputClass} value={templateId} onChange={(e) => setTemplateId(e.target.value)} required>
          <option value="">Quién tira…</option>
          {list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      {toggle}
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className={labelClass}>d20</span>
          <input aria-label="d20" type="number" min={1} max={20} className={`${inputClass} w-20`} value={roll} onChange={(e) => setRoll(e.target.value)} required />
        </label>
        <label className="flex flex-col gap-1">
          <span className={labelClass}>Total (opcional)</span>
          <input aria-label="Total corregido" type="number" className={`${inputClass} w-24`} value={total} onChange={(e) => setTotal(e.target.value)}
            placeholder={bonus !== undefined && rollN !== null && !Number.isNaN(rollN) ? String(rollN + bonus) : ""} />
        </label>
        <button type="submit" className={primaryBtn} disabled={isPending || !templateId || !checkId || rollN === null}>
          {isPending ? "Anotando…" : "Anotar"}
        </button>
      </div>
      {bonus !== undefined && check && (
        <p className="font-gothic-data text-sm text-gothic-on-surface" aria-live="polite">
          {rollN !== null && !Number.isNaN(rollN) ? rollN : "d20"} {signed(bonus)} = {preview ?? "?"}{totalN !== null && !Number.isNaN(totalN) ? " (total corregido)" : ""} vs CD {check.dc}
          {preview !== null && (preview >= check.dc ? " · supera" : " · no supera")}
          {who && who.exhaustionLevel > 0 && <span className="text-gothic-on-surface-variant"> (incluye −{2 * who.exhaustionLevel} por agotamiento)</span>}
        </p>
      )}
      <ErrorText text={error} />
    </form>
  );
}

// ─── Deducción ───────────────────────────────────────────────────────────────

export function DeductionForm({ adventureId, candidates, presentIds }: { adventureId: string; candidates: RollCandidate[]; presentIds: string[] }) {
  const { list, toggle } = useCandidates(candidates, presentIds);
  const [templateId, setTemplateId] = useState("");
  const [note, setNote] = useState("");
  const { error, isPending, run } = useRun();

  function mark(success: boolean) {
    run(() => recordDeduction(adventureId, { templateId, success, note }), () => setNote(""));
  }

  return (
    <div className="flex flex-col gap-2">
      <span className={labelClass}>Respuesta del grupo</span>
      <div className="grid gap-2 sm:grid-cols-2">
        <select aria-label="Quién responde" className={inputClass} value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
          <option value="">Quién responde…</option>
          {list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input aria-label="Qué respondieron" className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Qué respondieron (opcional)" maxLength={500} />
      </div>
      {toggle}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryBtn} disabled={isPending || !templateId} onClick={() => mark(true)}>Correcta</button>
        <button type="button" className={secondaryBtn} disabled={isPending || !templateId} onClick={() => mark(false)}>Incorrecta</button>
      </div>
      <ErrorText text={error} />
    </div>
  );
}

// ─── Pistas ──────────────────────────────────────────────────────────────────

export function ClueControls({ adventureId, revealed, count }: { adventureId: string; revealed: number; count: number }) {
  const { error, isPending, run } = useRun();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryBtn} disabled={isPending || revealed >= count} onClick={() => run(() => revealClue(adventureId, 1))}>
          {revealed >= count ? "Todas reveladas" : `Revelar la pista ${revealed + 1}`}
        </button>
        <button type="button" className={secondaryBtn} disabled={isPending || revealed === 0} onClick={() => run(() => revealClue(adventureId, -1))}>
          Ocultar la última
        </button>
      </div>
      <ErrorText text={error} />
    </div>
  );
}

// ─── Fatiga ──────────────────────────────────────────────────────────────────

export function FatigueForm({ adventureId, candidates, presentIds }: { adventureId: string; candidates: RollCandidate[]; presentIds: string[] }) {
  const { list, toggle } = useCandidates(candidates, presentIds);
  const [dc, setDc] = useState("10");
  const [rolls, setRolls] = useState<Record<string, string>>({});
  const [done, setDone] = useState<string | null>(null);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const dcN = parseIntOrNull(dc);
  const filled = list.filter((c) => (rolls[c.id] ?? "").trim() !== "");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(null);
    const payload = filled.map((c) => ({ templateId: c.id, roll: Number(rolls[c.id]) }));
    startTransition(async () => {
      const r = await recordFatigue(adventureId, { dc: dcN ?? Number.NaN, rolls: payload });
      if (!r.ok) return setError(r.error);
      setRolls({});
      setDone(r.failed && r.failed.length > 0 ? `Fallaron y suben un nivel de agotamiento: ${r.failed.join(", ")}` : "Todos superaron la salvación");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <p className="text-xs text-gothic-on-surface-variant">Salvación de Constitución: quien falla sube un nivel de agotamiento. Dejá vacío a quien no tira.</p>
      <label className="flex items-center gap-2">
        <span className={labelClass}>CD</span>
        <input aria-label="CD de la fatiga" type="number" min={1} max={30} className={`${inputClass} w-20`} value={dc} onChange={(e) => setDc(e.target.value)} required />
      </label>
      {toggle}
      <ul className="flex flex-col gap-2">
        {list.map((c) => {
          const bonus = c.saves.con;
          const rollN = parseIntOrNull(rolls[c.id] ?? "");
          const total = rollN !== null && !Number.isNaN(rollN) ? rollN + bonus : null;
          return (
            <li key={c.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-32 text-sm text-gothic-on-surface">{c.name}</span>
              <input aria-label={`d20 de ${c.name}`} type="number" min={1} max={20} className={`${inputClass} w-20`} value={rolls[c.id] ?? ""}
                onChange={(e) => setRolls({ ...rolls, [c.id]: e.target.value })} placeholder="d20" />
              <span className="font-gothic-data text-xs text-gothic-on-surface-variant">
                CON {signed(bonus)}
                {total !== null && dcN !== null && ` = ${total} · ${total >= dcN ? "supera" : "falla"}`}
                {` · agotamiento ${c.exhaustionLevel}`}
              </span>
            </li>
          );
        })}
      </ul>
      <button type="submit" className={`${primaryBtn} self-start`} disabled={isPending || filled.length === 0 || dcN === null}>
        {isPending ? "Anotando…" : `Anotar ${filled.length || ""} ${filled.length === 1 ? "salvación" : "salvaciones"}`.replace("  ", " ")}
      </button>
      {done && <p className="text-sm text-gothic-on-surface" role="status">{done}</p>}
      <ErrorText text={error} />
    </form>
  );
}
