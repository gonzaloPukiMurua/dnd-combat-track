// Tests de la cola de cambios del combate (src/lib/utils/mutationQueue.ts, T15).
//   node --experimental-strip-types --test src/lib/utils/mutationQueue.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const q = require("./mutationQueue.ts") as typeof import("./mutationQueue");

// Pantalla y "base" de juguete: una lista de cambios aplicados.
function setup(opts: { fetchFails?: boolean } = {}) {
  const screen = { value: [] as string[], snap: null as string[] | null };
  const server = { value: [] as string[] };
  const log = { errors: [] as string[], busy: [] as boolean[], fetches: 0 };
  let releaseFetch: (() => void) | null = null;
  let holdFetch = false;

  const queue = q.createMutationQueue<string[]>({
    snapshot: () => { screen.snap = [...screen.value]; },
    rollback: () => { if (screen.snap) screen.value = screen.snap; screen.snap = null; },
    setBusy: (b) => log.busy.push(b),
    setError: (m) => log.errors.push(m),
    fetchState: async () => {
      log.fetches += 1;
      if (holdFetch) await new Promise<void>((r) => { releaseFetch = r; });
      if (opts.fetchFails) throw new Error("sin red");
      return [...server.value];
    },
    applyState: (s) => { screen.value = s; },
  });

  // Un clic: lo optimista suma `name` a la pantalla; el servidor lo guarda salvo que falle.
  function click(name: string, outcome: "ok" | "fail" | "throw" = "ok", gate?: Promise<void>) {
    queue.mutate(
      () => { screen.value = [...screen.value, name]; },
      async () => {
        if (gate) await gate;
        if (outcome === "throw") throw new Error("caída");
        if (outcome === "fail") return { ok: false, error: `Falló ${name}.` };
        server.value = [...server.value, name];
        return { ok: true };
      },
    );
  }

  return {
    screen, server, log, queue, click,
    hold: () => { holdFetch = true; },
    release: () => { holdFetch = false; releaseFetch?.(); },
  };
}

function gate() {
  let open!: () => void;
  const p = new Promise<void>((r) => { open = r; });
  return { p, open };
}

test("éxito: aplica en el acto y al vaciarse la cola copia el estado del servidor", async () => {
  const t = setup();
  t.click("a");
  t.click("b");
  assert.deepEqual(t.screen.value, ["a", "b"]);
  await t.queue.settled();
  assert.deepEqual(t.server.value, ["a", "b"]);
  assert.deepEqual(t.screen.value, ["a", "b"]);
  assert.equal(t.log.fetches, 1); // un solo pedido por tanda
  assert.deepEqual(t.log.errors, []);
  assert.deepEqual(t.log.busy.at(-1), false);
});

test("éxito con el servidor distinto: la pantalla queda igual a la base", async () => {
  const t = setup();
  t.server.value = ["registro-del-servidor"];
  t.click("a");
  await t.queue.settled();
  assert.deepEqual(t.screen.value, ["registro-del-servidor", "a"]);
});

test("fallo después de un éxito: la acción guardada no desaparece de la pantalla", async () => {
  const t = setup();
  t.click("a");
  t.click("b", "fail");
  await t.queue.settled();
  // Antes de T15 la foto era de antes de "a": la pantalla quedaba vacía.
  assert.deepEqual(t.server.value, ["a"]);
  assert.deepEqual(t.screen.value, ["a"]);
  assert.deepEqual(t.log.errors, ["Falló b."]);
});

test("fallo: descarta lo que esperaba turno y lo dice", async () => {
  const t = setup();
  const g = gate();
  t.click("a", "fail", g.p);
  t.click("b");
  t.click("c");
  g.open();
  await t.queue.settled();
  assert.deepEqual(t.server.value, []);
  assert.deepEqual(t.screen.value, []);
  assert.equal(t.log.errors.length, 1);
  assert.match(t.log.errors[0], /^Falló a\. Se descartaron 2 acciones/);
});

test("un clic después del fallo no se descarta", async () => {
  const t = setup();
  const g = gate();
  t.click("a", "fail", g.p);
  t.click("b"); // encolado antes del fallo: se descarta
  g.open();
  await new Promise((r) => setTimeout(r, 0));
  t.click("c"); // después del fallo: se manda
  await t.queue.settled();
  assert.deepEqual(t.server.value, ["c"]);
  assert.deepEqual(t.screen.value, ["c"]);
});

test("una excepción cuenta como fallo, con el aviso de red", async () => {
  const t = setup();
  t.click("a", "throw");
  await t.queue.settled();
  assert.deepEqual(t.screen.value, []);
  assert.deepEqual(t.log.errors, [q.NETWORK_ERROR]);
});

test("un clic mientras se pide el estado descarta ese estado viejo", async () => {
  const t = setup();
  t.hold();
  t.click("a");
  await new Promise((r) => setTimeout(r, 0)); // "a" guardado, pedido en curso
  t.click("b");
  t.release();
  await t.queue.settled();
  assert.deepEqual(t.server.value, ["a", "b"]);
  assert.deepEqual(t.screen.value, ["a", "b"]);
  assert.equal(t.log.fetches, 2);
});

test("si no se puede leer el estado, avisa que hay que recargar", async () => {
  const t = setup({ fetchFails: true });
  t.click("a");
  await t.queue.settled();
  assert.deepEqual(t.screen.value, ["a"]);
  assert.deepEqual(t.log.errors, [q.RESYNC_ERROR]);
});

test("droppedNotice: singular y plural", () => {
  assert.equal(q.droppedNotice("X.", 0), "X.");
  assert.match(q.droppedNotice("X.", 1), /Se descartó 1 acción .* repetila/);
  assert.match(q.droppedNotice("X.", 3), /Se descartaron 3 acciones .* repetilas/);
});
