"use client";

import { useState, useTransition } from "react";
import { deleteBlock, saveBlock, setStartBlock } from "@/lib/actions/adventures";
import { BLOCK_KIND_LABELS, parseClues, type BlockKind } from "@/domain/adventure/structure";
import { SKILLS } from "@/domain/character/rules";
import { ErrorText, inputClass, labelClass, primaryBtn, secondaryBtn } from "./AdventureForms";

// Fase B, tramo B1 — editor de un bloque: textos, pruebas (H9), enemigos (H10) y
// siguientes (D-19). Se guarda entero con un solo botón (saveBlock).

const ABILITY_LABELS: Record<string, string> = {
  str: "Fuerza", dex: "Destreza", con: "Constitución", int: "Inteligencia", wis: "Sabiduría", cha: "Carisma",
};

export type BlockView = {
  id: string;
  title: string;
  kind: BlockKind;
  scene: string;
  clues: string | null;
  consequences: string | null;
  rewards: string | null;
  expectedAnswer: string | null;
  checks: { kind: "SKILL" | "SAVE"; skill: string | null; ability: string | null; dc: number }[];
  enemies: { source: "monster" | "template"; id: string; name: string; quantity: number; optional: boolean }[];
  nextIds: string[];
  visited: boolean;
};

export type EnemyOption = { source: "monster" | "template"; id: string; label: string };

type CheckRow = { kind: "SKILL" | "SAVE"; value: string; dc: string };
type EnemyRow = { key: string; quantity: string; optional: boolean };

export function BlockEditor({
  adventureId, block, isStart, others, enemyOptions, editable,
}: {
  adventureId: string;
  block: BlockView;
  isStart: boolean;
  others: { id: string; title: string }[];
  enemyOptions: EnemyOption[];
  editable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(block.title);
  const [kind, setKind] = useState<BlockKind>(block.kind);
  const [texts, setTexts] = useState({
    scene: block.scene, clues: block.clues ?? "", consequences: block.consequences ?? "",
    rewards: block.rewards ?? "", expectedAnswer: block.expectedAnswer ?? "",
  });
  const [checks, setChecks] = useState<CheckRow[]>(
    block.checks.map((c) => ({ kind: c.kind, value: (c.kind === "SKILL" ? c.skill : c.ability) ?? "", dc: String(c.dc) })),
  );
  const [enemies, setEnemies] = useState<EnemyRow[]>(
    block.enemies.map((e) => ({ key: `${e.source}:${e.id}`, quantity: String(e.quantity), optional: e.optional })),
  );
  const [nextIds, setNextIds] = useState<string[]>(block.nextIds);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();

  const nextTitles = block.nextIds.map((id) => others.find((o) => o.id === id)?.title).filter(Boolean);
  const setText = (key: keyof typeof texts, value: string) => setTexts((t) => ({ ...t, [key]: value }));

  function save() {
    setMsg(null);
    startTransition(async () => {
      const r = await saveBlock(block.id, {
        title, kind, ...texts,
        checks: checks.map((c) => ({
          kind: c.kind, skill: c.kind === "SKILL" ? c.value : null, ability: c.kind === "SAVE" ? c.value : null, dc: Number(c.dc),
        })),
        enemies: enemies.map((e) => {
          const [source, id] = e.key.split(":");
          return { source, id, quantity: Number(e.quantity), optional: e.optional };
        }),
        // Si otro bloque se borró mientras este formulario estaba abierto, se descarta su enlace.
        nextIds: nextIds.filter((id) => others.some((o) => o.id === id)),
      });
      setMsg(r.ok ? { ok: true, text: "Bloque guardado" } : { ok: false, text: r.error });
    });
  }

  function makeStart() {
    setMsg(null);
    startTransition(async () => {
      const r = await setStartBlock(adventureId, block.id);
      if (!r.ok) setMsg({ ok: false, text: r.error });
    });
  }

  function remove() {
    setMsg(null);
    startTransition(async () => {
      const r = await deleteBlock(block.id);
      if (!r.ok) { setMsg({ ok: false, text: r.error }); setConfirming(false); }
    });
  }

  return (
    <li className="rounded-gothic-sm bg-gothic-surface ring-1 ring-gothic-outline-variant">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full flex-col gap-1 px-3 py-2 text-left">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-gothic-on-surface">{block.title}</span>
          <span className="rounded-gothic-sm bg-gothic-surface-high px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-gothic-on-surface-variant">
            {BLOCK_KIND_LABELS[block.kind]}
          </span>
          {isStart && <span className="rounded-gothic-sm bg-gothic-primary/20 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-gothic-primary">inicio</span>}
          {block.nextIds.length === 0 && <span className="rounded-gothic-sm bg-gothic-surface-high px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-gothic-on-surface-variant">final</span>}
        </span>
        {nextTitles.length > 0 && <span className="text-xs text-gothic-on-surface-variant">→ {nextTitles.join(" · ")}</span>}
      </button>

      {open && (
        <div className="flex flex-col gap-3 border-t border-gothic-outline-variant p-3">
          <fieldset disabled={!editable} className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_12rem]">
              <div className="flex flex-col gap-1">
                <label htmlFor={`t-${block.id}`} className={labelClass}>Título</label>
                <input id={`t-${block.id}`} className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`k-${block.id}`} className={labelClass}>Tipo</label>
                <select id={`k-${block.id}`} className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as BlockKind)}>
                  {(Object.keys(BLOCK_KIND_LABELS) as BlockKind[]).map((k) => <option key={k} value={k}>{BLOCK_KIND_LABELS[k]}</option>)}
                </select>
              </div>
            </div>

            <TextArea id={`s-${block.id}`} label="Escenario y sucesos (lo ve el jugador)" value={texts.scene} onChange={(v) => setText("scene", v)} rows={4} />
            <TextArea id={`c-${block.id}`} label={`Pistas, una por línea (${parseClues(texts.clues).length}; el jugador ve solo las reveladas)`} value={texts.clues} onChange={(v) => setText("clues", v)} />
            {kind === "DEDUCTION" && (
              <TextArea id={`a-${block.id}`} label="Respuesta esperada (solo DM)" value={texts.expectedAnswer} onChange={(v) => setText("expectedAnswer", v)} rows={2} />
            )}

            {kind === "CHECKS" && (
              <div className="flex flex-col gap-2">
                <span className={labelClass}>Pruebas</span>
                {checks.length === 0 && <p className="text-xs text-gothic-on-surface-variant">Sin pruebas: el bloque sirve para narrar.</p>}
                {checks.map((c, i) => (
                  <div key={i} className="grid grid-cols-[7rem_1fr_4.5rem_auto] items-center gap-2">
                    <select aria-label="Tipo de prueba" className={inputClass} value={c.kind}
                      onChange={(e) => setChecks(checks.map((x, j) => j === i ? { ...x, kind: e.target.value as "SKILL" | "SAVE", value: "" } : x))}>
                      <option value="SKILL">Habilidad</option>
                      <option value="SAVE">Salvación</option>
                    </select>
                    <select aria-label={c.kind === "SKILL" ? "Habilidad" : "Característica"} className={inputClass} value={c.value}
                      onChange={(e) => setChecks(checks.map((x, j) => j === i ? { ...x, value: e.target.value } : x))}>
                      <option value="">Elegí…</option>
                      {c.kind === "SKILL"
                        ? SKILLS.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)
                        : Object.entries(ABILITY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                    <input aria-label="CD" type="number" min={1} max={30} className={`${inputClass} font-mono`} value={c.dc} placeholder="CD"
                      onChange={(e) => setChecks(checks.map((x, j) => j === i ? { ...x, dc: e.target.value } : x))} />
                    <button type="button" onClick={() => setChecks(checks.filter((_, j) => j !== i))} className="h-9 px-2 text-xs text-gothic-on-surface-variant hover:text-gothic-danger-bright">Quitar</button>
                  </div>
                ))}
                <button type="button" onClick={() => setChecks([...checks, { kind: "SKILL", value: "", dc: "12" }])} className={`${secondaryBtn} self-start h-9 text-xs`}>+ Prueba</button>
              </div>
            )}

            {kind === "COMBAT" && (
              <div className="flex flex-col gap-2">
                <span className={labelClass}>Enemigos</span>
                {enemies.length === 0 && <p className="text-xs text-gothic-on-surface-variant">Todavía no hay enemigos.</p>}
                {enemies.map((e, i) => (
                  <div key={i} className="grid grid-cols-[1fr_4.5rem_auto_auto] items-center gap-2">
                    <select aria-label="Enemigo" className={inputClass} value={e.key}
                      onChange={(ev) => setEnemies(enemies.map((x, j) => j === i ? { ...x, key: ev.target.value } : x))}>
                      <option value="">Elegí…</option>
                      {enemyOptions.map((o) => <option key={`${o.source}:${o.id}`} value={`${o.source}:${o.id}`}>{o.label}</option>)}
                    </select>
                    <input aria-label="Cantidad" type="number" min={1} max={20} className={`${inputClass} font-mono`} value={e.quantity}
                      onChange={(ev) => setEnemies(enemies.map((x, j) => j === i ? { ...x, quantity: ev.target.value } : x))} />
                    <label className="flex items-center gap-1.5 text-xs text-gothic-on-surface">
                      <input type="checkbox" className="h-4 w-4 accent-gothic-primary" checked={e.optional}
                        onChange={(ev) => setEnemies(enemies.map((x, j) => j === i ? { ...x, optional: ev.target.checked } : x))} />
                      Opcional
                    </label>
                    <button type="button" onClick={() => setEnemies(enemies.filter((_, j) => j !== i))} className="h-9 px-2 text-xs text-gothic-on-surface-variant hover:text-gothic-danger-bright">Quitar</button>
                  </div>
                ))}
                <button type="button" onClick={() => setEnemies([...enemies, { key: "", quantity: "1", optional: false }])} className={`${secondaryBtn} self-start h-9 text-xs`}>+ Enemigo</button>
                <p className="text-xs text-gothic-on-surface-variant">Los opcionales no entran al combate: se sugieren para sumarlos en medio.</p>
              </div>
            )}

            <TextArea id={`q-${block.id}`} label="Consecuencias (solo DM)" value={texts.consequences} onChange={(v) => setText("consequences", v)} rows={2} />
            <TextArea id={`r-${block.id}`} label="Recompensas (solo DM)" value={texts.rewards} onChange={(v) => setText("rewards", v)} rows={2} />

            <fieldset className="flex flex-col gap-1.5">
              <legend className={labelClass}>Siguientes (el DM elige a cuál ir; sin siguientes es un final)</legend>
              {others.length === 0 && <p className="text-xs text-gothic-on-surface-variant">Agregá otro bloque para enlazarlo.</p>}
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {others.map((o) => (
                  <label key={o.id} className="flex items-center gap-2 text-sm text-gothic-on-surface">
                    <input type="checkbox" className="h-4 w-4 accent-gothic-primary" checked={nextIds.includes(o.id)}
                      onChange={(e) => setNextIds(e.target.checked ? [...nextIds, o.id] : nextIds.filter((x) => x !== o.id))} />
                    {o.title}
                  </label>
                ))}
              </div>
            </fieldset>
          </fieldset>

          <ErrorText text={msg && !msg.ok ? msg.text : null} />
          {editable && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={save} disabled={isPending} className={primaryBtn}>{isPending ? "Guardando…" : "Guardar bloque"}</button>
              {!isStart && <button type="button" onClick={makeStart} disabled={isPending} className={secondaryBtn}>Marcar como inicio</button>}
              {!block.visited && !confirming && <button type="button" onClick={() => setConfirming(true)} className={secondaryBtn}>Borrar bloque</button>}
              {confirming && (
                <>
                  <span className="text-xs text-gothic-on-surface">¿Borrar este bloque y sus enlaces?</span>
                  <button type="button" onClick={remove} disabled={isPending} className={`${secondaryBtn} text-gothic-danger-bright`}>Sí, borrar</button>
                  <button type="button" onClick={() => setConfirming(false)} className={secondaryBtn}>Cancelar</button>
                </>
              )}
              {msg?.ok && <span className="text-xs text-gothic-success-text">{msg.text}</span>}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function TextArea({ id, label, value, onChange, rows = 3 }: { id: string; label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={labelClass}>{label}</label>
      <textarea id={id} rows={rows} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
