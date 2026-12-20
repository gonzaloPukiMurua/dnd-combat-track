"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createAdventure, createBlock, deleteAdventure, updateAdventure } from "@/lib/actions/adventures";
import { BLOCK_KIND_LABELS, type BlockKind } from "@/domain/adventure/structure";

// Fase B, tramo B1 — formularios chicos de aventuras: crear, editar título y
// resumen, borrar y agregar bloques.

export const labelClass = "text-[10px] font-medium uppercase tracking-widest text-gothic-on-surface-variant";
export const inputClass =
  "w-full rounded-gothic-sm bg-gothic-surface-low px-3 py-2 text-sm text-gothic-on-surface ring-1 ring-gothic-outline-variant outline-none focus:ring-gothic-primary";
export const primaryBtn =
  "h-11 px-5 rounded-gothic-sm bg-gothic-primary text-sm font-semibold text-gothic-on-primary hover:bg-gothic-brass-bright disabled:opacity-40";
export const secondaryBtn =
  "h-11 px-4 rounded-gothic-sm ring-1 ring-gothic-outline-variant text-sm text-gothic-on-surface-variant hover:bg-gothic-surface-high disabled:opacity-40";

export function ErrorText({ text }: { text: string | null }) {
  if (!text) return null;
  return <p role="alert" className="rounded-gothic-sm bg-gothic-danger px-3 py-2 text-xs text-gothic-danger-bright">{text}</p>;
}

export function NewAdventureForm({ campaignId }: { campaignId: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const r = await createAdventure(campaignId, title);
      if (r.ok) router.push(`/campaigns/${campaignId}/aventuras/${r.id}`);
      else setError(r.error);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-gothic-sm bg-gothic-surface-low p-4 ring-1 ring-gothic-outline-variant">
      <label htmlFor="new-adventure-title" className={labelClass}>Nueva aventura</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="new-adventure-title" className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="La cripta del barón" required />
        <button type="submit" disabled={isPending || title.trim() === ""} className={`${primaryBtn} shrink-0`}>
          {isPending ? "Creando…" : "Crear aventura"}
        </button>
      </div>
      <ErrorText text={error} />
    </form>
  );
}

export function AdventureHeaderForm({
  campaignId, adventureId, title, summary, editable, deletable,
}: { campaignId: string; adventureId: string; title: string; summary: string | null; editable: boolean; deletable: boolean }) {
  const router = useRouter();
  const [form, setForm] = useState({ title, summary: summary ?? "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();

  function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    startTransition(async () => {
      const r = await updateAdventure(adventureId, { title: form.title, summary: form.summary });
      setMsg(r.ok ? { ok: true, text: "Guardado" } : { ok: false, text: r.error });
    });
  }

  function remove() {
    setMsg(null);
    startTransition(async () => {
      const r = await deleteAdventure(adventureId);
      if (r.ok) router.push(`/campaigns/${campaignId}/aventuras`);
      else { setMsg({ ok: false, text: r.error }); setConfirming(false); }
    });
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3 rounded-gothic-sm bg-gothic-surface-low p-4 ring-1 ring-gothic-outline-variant">
      <div className="flex flex-col gap-1">
        <label htmlFor="adventure-title" className={labelClass}>Título</label>
        <input id="adventure-title" className={inputClass} value={form.title} disabled={!editable} required
          onChange={(e) => setForm({ ...form, title: e.target.value })} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="adventure-summary" className={labelClass}>Resumen (solo lo ve el DM)</label>
        <textarea id="adventure-summary" rows={3} className={inputClass} value={form.summary} disabled={!editable}
          onChange={(e) => setForm({ ...form, summary: e.target.value })} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {editable && <button type="submit" disabled={isPending} className={primaryBtn}>{isPending ? "Guardando…" : "Guardar"}</button>}
        {deletable && !confirming && <button type="button" onClick={() => setConfirming(true)} className={secondaryBtn}>Borrar aventura</button>}
        {deletable && confirming && (
          <>
            <span className="text-xs text-gothic-on-surface">¿Borrar la aventura con todos sus bloques?</span>
            <button type="button" onClick={remove} disabled={isPending} className={`${secondaryBtn} text-gothic-danger-bright`}>Sí, borrar</button>
            <button type="button" onClick={() => setConfirming(false)} className={secondaryBtn}>Cancelar</button>
          </>
        )}
        {msg && <span className={`text-xs ${msg.ok ? "text-gothic-success-text" : "text-gothic-danger-bright"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}

export function NewBlockForm({ adventureId }: { adventureId: string }) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<BlockKind>("CHECKS");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const r = await createBlock(adventureId, { title, kind });
      if (r.ok) setTitle("");
      else setError(r.error);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-gothic-sm bg-gothic-surface-low p-4 ring-1 ring-gothic-outline-variant">
      <span className={labelClass}>Agregar bloque</span>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input aria-label="Título del bloque" className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="La puerta sellada" required />
        <select aria-label="Tipo de bloque" className={`${inputClass} sm:w-44`} value={kind} onChange={(e) => setKind(e.target.value as BlockKind)}>
          {(Object.keys(BLOCK_KIND_LABELS) as BlockKind[]).map((k) => <option key={k} value={k}>{BLOCK_KIND_LABELS[k]}</option>)}
        </select>
        <button type="submit" disabled={isPending || title.trim() === ""} className={`${primaryBtn} shrink-0`}>
          {isPending ? "Agregando…" : "Agregar"}
        </button>
      </div>
      <p className="text-xs text-gothic-on-surface-variant">Un bloque de pruebas sin pruebas sirve para narrar (una introducción, un epílogo).</p>
      <ErrorText text={error} />
    </form>
  );
}
