"use client";

import { useCombatStore } from "@/stores/combatStore";
import { getCombatState } from "@/lib/actions/combat";
import { createMutationQueue, type ActionOutcome } from "@/lib/utils/mutationQueue";

/**
 * useCombatMutation
 *
 * Single hook used by every component that mutates combat state. The queue
 * rules live in lib/utils/mutationQueue.ts (T15, with tests):
 *   1. The optimistic update applies immediately (the UI never waits or blocks)
 *   2. Server calls run one at a time, in click order
 *   3. Failure → roll back, show the error (saying how many queued calls were
 *      dropped) and skip the calls queued behind it; new clicks still go through
 *   4. When the queue drains, the store is replaced with the server's state,
 *      so the screen ends up equal to the database
 *
 * The queue lives at module level on purpose: the store is a single instance
 * shared by every component, so the queue has to be too.
 */

const queue = createMutationQueue({
  snapshot: () => useCombatStore.getState().takeSnapshot(),
  rollback: () => useCombatStore.getState().rollback(),
  setBusy: (busy) => useCombatStore.getState().setMutating(busy),
  setError: (message) => useCombatStore.getState().setError(message),
  fetchState: async () => {
    const combatId = useCombatStore.getState().combatId;
    if (!combatId) return null;
    const result = await getCombatState(combatId);
    return result.ok ? result.combat : null;
  },
  applyState: (combat) => {
    // A different combat was loaded meanwhile: never overwrite it.
    if (useCombatStore.getState().combatId !== combat.id) return;
    useCombatStore.getState().hydrate(combat);
  },
});

export function useCombatMutation() {
  const storeIsMutating = useCombatStore((s) => s.isMutating);

  function mutate({
    optimistic,
    action,
  }: {
    // Runs immediately — pure store update, no async
    optimistic: () => void;
    // Async server call — must return { ok: true } or { ok: false; error: string }
    action: () => Promise<ActionOutcome>;
  }) {
    queue.mutate(optimistic, action);
  }

  return {
    mutate,
    isMutating: storeIsMutating,
  };
}
