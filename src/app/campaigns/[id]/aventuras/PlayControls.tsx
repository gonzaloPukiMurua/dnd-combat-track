"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { activateAdventure, advanceAdventure, finishAdventure, publishAdventure, setPresence, unpublishAdventure } from "@/lib/actions/adventurePlay";
import type { AdventureStatus } from "@/domain/adventure/structure";
import { ErrorText, primaryBtn, secondaryBtn } from "./AdventureForms";

// Fase B, tramos B2 y B3 — botones de estado y de avance (DM) y "Estoy presente" (jugador).

type Result = { ok: true } | { ok: false; error: string };

function useAction() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  function run(action: () => Promise<Result>, then?: () => void) {
    setError(null);
    startTransition(async () => {
      const r = await action();
      if (!r.ok) return setError(r.error);
      if (then) then();
      else router.refresh();
    });
  }
  return { router, error, isPending, run };
}

/** Publicar / activar / volver a borrador / terminar, según el estado. */
export function StatusControls({
  campaignId, adventureId, status, canPublish,
}: { campaignId: string; adventureId: string; status: AdventureStatus; canPublish?: boolean }) {
  const { router, error, isPending, run } = useAction();
  const [confirmingFinish, setConfirmingFinish] = useState(false);
  const playPath = `/campaigns/${campaignId}/aventuras/${adventureId}/juego`;

  if (status === "FINISHED") return null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {status === "DRAFT" && (
          <button
            type="button"
            className={primaryBtn}
            disabled={isPending || canPublish === false}
            onClick={() => run(() => publishAdventure(adventureId), () => router.push(playPath))}
          >
            {isPending ? "Publicando…" : "Publicar para jugar"}
          </button>
        )}
        {status === "PENDING" && (
          <>
            <button type="button" className={primaryBtn} disabled={isPending} onClick={() => run(() => activateAdventure(adventureId))}>
              {isPending ? "Activando…" : "Activar aventura"}
            </button>
            <button type="button" className={secondaryBtn} disabled={isPending} onClick={() => run(() => unpublishAdventure(adventureId))}>
              Volver a borrador
            </button>
          </>
        )}
        {status === "ACTIVE" && !confirmingFinish && (
          <button type="button" className={secondaryBtn} disabled={isPending} onClick={() => setConfirmingFinish(true)}>
            Terminar aventura
          </button>
        )}
        {status === "ACTIVE" && confirmingFinish && (
          <>
            <span className="self-center text-sm text-gothic-on-surface">¿Terminar la aventura? Ya no se puede editar ni retomar.</span>
            <button type="button" className={primaryBtn} disabled={isPending} onClick={() => run(() => finishAdventure(adventureId))}>
              {isPending ? "Terminando…" : "Sí, terminar"}
            </button>
            <button type="button" className={secondaryBtn} disabled={isPending} onClick={() => setConfirmingFinish(false)}>
              Cancelar
            </button>
          </>
        )}
      </div>
      {status === "DRAFT" && canPublish === false && (
        <p className="text-xs text-gothic-on-surface-variant">Para publicarla, resolvé los avisos del recorrido.</p>
      )}
      <ErrorText text={error} />
    </div>
  );
}

/** B3 (H12, D-19) — avanzar al siguiente bloque; con varios, el DM elige cuál. */
export function AdvanceControls({ adventureId, nextBlocks }: { adventureId: string; nextBlocks: { id: string; title: string }[] }) {
  const { error, isPending, run } = useAction();

  if (nextBlocks.length === 0) {
    return <p className="text-sm text-gothic-on-surface-variant">Es un final: cuando terminen, usá «Terminar aventura».</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      {nextBlocks.length > 1 && <p className="text-xs text-gothic-on-surface-variant">Elegí a qué bloque van:</p>}
      <div className="flex flex-wrap gap-2">
        {nextBlocks.map((b) => (
          <button key={b.id} type="button" className={primaryBtn} disabled={isPending} onClick={() => run(() => advanceAdventure(adventureId, b.id))}>
            {isPending ? "Avanzando…" : `Avanzar a «${b.title}»`}
          </button>
        ))}
      </div>
      <ErrorText text={error} />
    </div>
  );
}

/** "Estoy presente" para cada personaje propio del jugador. */
export function PresenceButtons({
  adventureId, characters,
}: { adventureId: string; characters: { id: string; name: string; present: boolean }[] }) {
  const { error, isPending, run } = useAction();

  return (
    <div className="flex flex-col gap-2">
      {characters.map((c) => (
        <div key={c.id} className="flex flex-wrap items-center gap-3">
          {c.present ? (
            <>
              <span className="text-sm text-gothic-on-surface">
                <span aria-hidden>✓ </span>{c.name} está presente
              </span>
              <button type="button" className={secondaryBtn} disabled={isPending} onClick={() => run(() => setPresence(adventureId, c.id, false))}>
                Deshacer
              </button>
            </>
          ) : (
            <button type="button" className={primaryBtn} disabled={isPending} onClick={() => run(() => setPresence(adventureId, c.id, true))}>
              {characters.length > 1 ? `Estoy presente con ${c.name}` : "Estoy presente"}
            </button>
          )}
        </div>
      ))}
      <ErrorText text={error} />
    </div>
  );
}
