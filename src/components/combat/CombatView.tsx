"use client";

import { useMemo } from "react";
import { useCombatStore } from "@/stores/combatStore";
import { useCombatMutation } from "@/hooks/useCombatMutation";
import { computeCurrentActor } from "@/domain/combat/rules";
import { CombatantRow } from "@/components/combat/CombatRow";
import { CurrentTurnPanel } from "@/components/combat/CurrentTurnPanel";
import { CombatLog } from "@/components/combat/CombatLog";
import { AddParticipantMidCombat } from "./AddParticipantMidCombat";
import { reorderParticipants } from "@/lib/actions/participant";
import { makeFormData } from "@/lib/utils/formData";
import { TemplateSummary, MonsterSummary } from "@/domain/templates/types";
import type { SuggestedEnemy } from "@/lib/actions/queries/adventures";
type Props = {
  combatId:   string;
  isFinished: boolean;
  templates: TemplateSummary[];
  monsters:  MonsterSummary[];
  /** Fase B5: opcionales del bloque de combate de una aventura. */
  suggested?: SuggestedEnemy[];
};

export function CombatView({ combatId, isFinished, templates, monsters, suggested = [] }: Props) {
  const participants     = useCombatStore((s) => s.participants);
  const logs             = useCombatStore((s) => s.logs);
  const round            = useCombatStore((s) => s.round);
  const combatName       = useCombatStore((s) => s.combatName);
  const currentTurnIndex = useCombatStore((s) => s.currentTurnIndex);
  const status           = useCombatStore((s) => s.status);
  const { mutate } = useCombatMutation();

  const actor = useMemo(
    () => computeCurrentActor(participants, currentTurnIndex),
    [participants, currentTurnIndex]
  );

  // Slim summaries for target selectors
  const participantSummaries = useMemo(
    () =>
      participants.map((p) => ({
        id:          p.id,
        displayName: p.displayName,
        isConscious: p.isConscious,
        currentHp:   p.currentHp,
        maxHp:       p.maxHp,
        tempHp:      p.tempHp,
        baseAc:      p.baseAc,
        acModifiers: p.acModifiers,
      })),
    [participants]
  );

  const consciousCount = participants.filter((p) => p.isConscious).length;

  function handleDropParticipant(draggedId: string, targetId: string) {
    if (draggedId === targetId) return;

    const currentIds = participants.map((p) => p.id);
    const fromIndex = currentIds.indexOf(draggedId);
    const toIndex   = currentIds.indexOf(targetId);
    if (fromIndex === -1 || toIndex === -1) return;

    const orderedIds = [...currentIds];
    orderedIds.splice(fromIndex, 1);
    orderedIds.splice(toIndex, 0, draggedId);

    const currentActorId = actor?.id ?? null;

    mutate({
      optimistic: () => useCombatStore.getState().reorderParticipantsOptimistic(orderedIds),
      action: () =>
        reorderParticipants(
          makeFormData({
            combatId,
            orderedIds: JSON.stringify(orderedIds),
            currentActorId: currentActorId ?? "",
          })
        ),
    });
  }

  return (

    <div className="space-y-4 pb-48 sm:pb-36">
      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="pt-2 flex items-start justify-between gap-3">
        <div>
          <h1 className="font-gothic-headline text-gothic-headline-sm text-gothic-primary uppercase tracking-wide">{combatName}</h1>
          <p className="text-sm text-gothic-on-surface-variant mt-0.5">
            {isFinished
              ? "Combate finalizado"
              : `Ronda ${round} · ${consciousCount} en pie`}
          </p>
        </div>
      </div>

      {/* ── Initiative list ─────────────────────────────────────── */}
      <section className="space-y-2">
        <h2 className="text-xs font-medium text-gothic-on-surface-variant uppercase tracking-widest">
          Orden de iniciativa
        </h2>

        {participants.map((p) => {
          const isCurrentTurn = !isFinished && actor?.id === p.id;
          return (
            <CombatantRow
              key={p.id}
              participant={p}
              combatId={combatId}
              isCurrentTurn={isCurrentTurn}
              isFinished={isFinished}
              round={round}
              allParticipants={participantSummaries}
              canDrag={status === "ACTIVE"}
              isActive={status === "ACTIVE"}
              onDropParticipant={handleDropParticipant}
              logs={logs}
            />
          );
        })}

        {participants.length === 0 && (
          <p className="text-center text-gothic-on-surface-variant text-sm py-8">
            Todavía no hay participantes en este combate.
          </p>
        )}
      </section>
      {!isFinished && (
        <AddParticipantMidCombat
          combatId={combatId}
          templates={templates}
          monsters={monsters}
          suggested={suggested}
          isActive={status === "ACTIVE"}
        />
      )}
      {/* ── Combat log ──────────────────────────────────────────── */}
      {logs.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-medium text-gothic-on-surface-variant uppercase tracking-widest">
            Bitácora
          </h2>
          <CombatLog logs={logs} />
        </section>
      )}

      {/* ── Sticky command panel ─────────────────────────────────── */}
      {!isFinished && actor && (
        <CurrentTurnPanel
          actor={actor}
          combatId={combatId}
          round={round}
          allParticipants={participantSummaries}
        />
      )}
    </div>
  );
}
