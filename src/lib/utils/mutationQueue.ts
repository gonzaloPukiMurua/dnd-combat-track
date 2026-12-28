// T15 — cola de cambios del combate, sin React ni store (se prueba sola con
// `npm test`; el hook useCombatMutation la conecta al store).
//
// 1. El cambio optimista se aplica en el acto: la pantalla nunca espera.
// 2. Las llamadas al servidor van de a una, en el orden de los clics.
// 3. Si una falla: se deshace lo optimista, se avisa y se descartan las que
//    esperaban turno detrás (se armaron sobre un estado que ya no vale). El
//    aviso dice cuántas se descartaron.
// 4. Los clics nuevos nunca se descartan: entran a la cola aunque haya un fallo
//    reciente.
// 5. Cuando la cola se vacía (con éxito o con fallo) se pide el estado al
//    servidor y reemplaza al de la pantalla. Así la pantalla termina igual que
//    la base aunque la foto de reversión haya quedado vieja (una acción que
//    salió bien antes de la que falló) o una acción haya salido a medias.
//    Si llegó un clic mientras se pedía, ese estado se descarta: el próximo
//    vaciado vuelve a pedirlo.

export type ActionOutcome = { ok: boolean; error?: string };

export type QueueHooks<S> = {
  snapshot: () => void;
  rollback: () => void;
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  /** Estado del servidor; null si no se pudo leer. */
  fetchState: () => Promise<S | null>;
  applyState: (state: S) => void;
};

export const DEFAULT_ERROR = "Algo salió mal. Probá de nuevo.";
export const NETWORK_ERROR = "No se pudo hablar con el servidor. Revisá la conexión.";
export const RESYNC_ERROR =
  "No se pudo comparar la pantalla con el servidor. Recargá la página para ver lo guardado.";

export function droppedNotice(error: string, dropped: number): string {
  if (dropped === 0) return error;
  if (dropped === 1) return `${error} Se descartó 1 acción que esperaba turno: repetila si hacía falta.`;
  return `${error} Se descartaron ${dropped} acciones que esperaban turno: repetilas si hacían falta.`;
}

export function createMutationQueue<S>(hooks: QueueHooks<S>) {
  let pending = 0;
  let epoch = 0; // sube con cada fallo: lo encolado antes queda descartado
  let generation = 0; // sube con cada clic: invalida un estado pedido antes
  let hasSnapshot = false;
  let tail: Promise<void> = Promise.resolve();
  let resyncing: Promise<void> = Promise.resolve();

  function resync() {
    const asked = generation;
    resyncing = (async () => {
      let state: S | null = null;
      try {
        state = await hooks.fetchState();
      } catch {
        state = null;
      }
      if (pending !== 0 || asked !== generation) return;
      if (state === null) hooks.setError(RESYNC_ERROR);
      else hooks.applyState(state);
    })();
  }

  function mutate(optimistic: () => void, action: () => Promise<ActionOutcome>) {
    if (!hasSnapshot) {
      hooks.snapshot();
      hasSnapshot = true;
    }
    optimistic();
    pending += 1;
    generation += 1;
    hooks.setBusy(true);
    const myEpoch = epoch;

    tail = tail.then(async () => {
      try {
        if (myEpoch !== epoch) return;

        let error: string | null = null;
        try {
          const result = await action();
          if (!result.ok) error = result.error ?? DEFAULT_ERROR;
        } catch {
          // Corte de red o error del servidor: el texto crudo (en inglés, o
          // enmascarado en producción) no le sirve al DM.
          error = NETWORK_ERROR;
        }

        if (error !== null) {
          // Todo lo que sigue en la cola se encoló antes de este fallo.
          const dropped = pending - 1;
          epoch += 1;
          hasSnapshot = false;
          hooks.rollback();
          hooks.setError(droppedNotice(error, dropped));
        }
      } finally {
        pending -= 1;
        if (pending === 0) {
          hasSnapshot = false;
          hooks.setBusy(false);
          resync();
        }
      }
    });
  }

  /** Para los tests: espera a que la cola y el pedido de estado terminen. */
  async function settled() {
    for (;;) {
      const t = tail;
      const r = resyncing;
      await t;
      await r;
      if (t === tail && r === resyncing) return;
    }
  }

  return { mutate, settled };
}
