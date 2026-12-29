"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { resolveImprovementByDm } from "@/lib/actions/improvement";
import { IMPROVEMENT_NOTE_MAX } from "@/domain/character/improvement";

// Fase D, tramo D2 (fase-d-plan.md §4.3) — el DM marca la mejora pendiente como
// resuelta a mano, con una nota (por ejemplo, la dote que eligió el jugador).

export function ResolveImprovementForm({ levelUpId }: { levelUpId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function save() {
    setError(null);
    startTransition(async () => {
      const r = await resolveImprovementByDm(levelUpId, note);
      if (r.ok) {
        setOpen(false);
        setNote("");
        router.refresh();
      } else {
        setError(r.error);
      }
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="ml-2 text-xs text-gothic-on-surface-variant underline underline-offset-2 hover:text-gothic-primary"
      >
        Resolver a mano
      </button>
    );
  }

  return (
    <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
      <label className="sr-only" htmlFor={`note-${levelUpId}`}>Nota</label>
      <input
        id={`note-${levelUpId}`}
        value={note}
        maxLength={IMPROVEMENT_NOTE_MAX}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Ej.: eligió la dote Alerta"
        className="h-10 flex-1 rounded-gothic-sm bg-gothic-surface px-3 text-sm text-gothic-on-surface ring-1 ring-gothic-outline-variant outline-none focus:ring-gothic-primary"
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => { setOpen(false); setError(null); }}
          disabled={isPending}
          className="h-10 rounded-gothic-sm px-3 text-xs text-gothic-on-surface-variant ring-1 ring-gothic-outline-variant hover:text-gothic-on-surface disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={save}
          disabled={isPending || note.trim() === ""}
          className="h-10 rounded-gothic-sm bg-gothic-primary px-4 text-xs font-semibold text-gothic-on-primary hover:bg-gothic-brass-bright disabled:opacity-50"
        >
          {isPending ? "Guardando…" : "Marcar resuelta"}
        </button>
      </div>
      {error && <span className="text-xs text-gothic-danger-bright">{error}</span>}
    </div>
  );
}
