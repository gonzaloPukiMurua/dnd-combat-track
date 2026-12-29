# Deuda técnica: T6, T7, T12–T14 — alcance y plan

> **Estado: alcance y decisiones de §4 (todas según la recomendación) aprobados por Gonzalo el 2026-12-29. E1 en PR. El arreglo de la pantalla del jugador en combate (§6) no se aprobó: queda fuera.**
> Fuente: [`registro.md`](./registro.md) §B (T6, T7, T12, T13, T14). Las fases A a D están publicadas.
> Etiquetas: **[código]** leído en `main` @ `d131408` · **[medir]** se confirma con una medición antes de cambiar · **[decidir]** decisión pendiente.

---

## 1. Estado actual de cada ítem **[código]**

| ID | Qué dice el registro | Cómo está hoy en `main` |
|---|---|---|
| **T6** | Mensajes de error en inglés en las acciones | Siguen unos **49 mensajes que llegan a la pantalla** (`{ error: "…" }`): `participant.ts` (33), `groups.ts` (8) y `combat.ts` (8). Además, `combat.ts` tiene **21 `throw new Error("…")`** en inglés (más 10 en rutas API, email y utilidades). Ojo: en producción Next.js no muestra al usuario el texto de un error lanzado desde una Server Action, solo un error genérico |
| **T7** | Residuos de código | Los cuatro siguen: comentario `// ← add this` en `joinCode` (`schema.prisma:475`); dependencia `cookies-next` sin ningún uso en `src/`; `src/components/HelloWorld.tsx` sin ningún uso; archivo vacío `prismaschema.prisma:107` en la raíz (0 bytes, versionado en git) |
| **T12** | Las filas del combate se vuelven a dibujar todas con cada acción | Sigue. `CombatantRow` usa `memo`, pero recibe `logs` (la bitácora entera) y `allParticipants`, que cambian con cada acción. `logs` solo se usa en la ficha, que se ve únicamente con la fila abierta. Cada ficha abierta filtra la bitácora entera |
| **T13** | Las filas y el panel leen `isMutating` | Sigue. `CombatRow.tsx:44` y `CurrentTurnPanel.tsx:42` se suscriben a `isMutating` solo para mostrar «Guardando…»: cada acción hace dos dibujados extra de todas las filas (al empezar y al terminar) |
| **T14** | `setParticipantInitiative` revalida la pantalla de combate | Sigue (`combat.ts:371-372`). La pantalla del DM toma los datos del store, que se carga una vez por combate, y desde T15 se resincroniza sola con `getCombatState`. La revalidación solo suma una página armada en el servidor que se descarta |

---

## 2. Alcance propuesto

**Entra:**

1. **T7: limpieza.** Borrar `HelloWorld.tsx` y el archivo vacío `prismaschema.prisma:107`, desinstalar `cookies-next` y quitar el comentario de `joinCode`. El comentario no genera migración; se verifica con `prisma migrate diff`.
2. **T6: mensajes en español.** Traducir los mensajes que llegan a la pantalla en todos los archivos de `lib/actions/`, y los textos de los `throw` de `combat.ts` (§4.1).
3. **T14.** Sacar las dos revalidaciones de `setParticipantInitiative`. Se revisan las otras revalidaciones de `combat.ts`: las de la pantalla de preparación y las de terminar combate siguen haciendo falta.
4. **T12 y T13: rendimiento del combate**, con medición antes y después (§5):
   - La fila deja de recibir la bitácora; la ficha la toma del store solo cuando está abierta.
   - La lista de objetivos (`allParticipants`) deja de cambiar cuando solo cambian los PG o las condiciones.
   - «Guardando…» pasa a un solo indicador, fuera de las filas, para que las filas no se suscriban a `isMutating`.
   - Objetivo: con 8 participantes, una acción de daño vuelve a dibujar solo la fila afectada y el panel del turno.

**No entra:**

- Convertir los `throw` de `combat.ts` en `{ ok, error }` (§4.1).
- Limitar cuántas entradas muestra la bitácora (§4.2).
- Tests e2e de combate (T4) y la confirmación del backup de producción (T1): siguen en el registro.
- La migración que borra `CharacterTemplate.proficiencyBonus` y `CharacterResource.recharge` (§4.4).

---

## 3. Tramos

| Tramo | Contenido | Tamaño | Riesgo |
|---|---|---|---|
| **E1. Limpieza y mensajes** | T7, T6 y T14 | S | Bajo. Solo cambia texto, se borran archivos sin uso y se sacan dos revalidaciones |
| **E2. Rendimiento del combate** | T12 y T13, con medición antes y después | M | Medio. Toca la pantalla de combate del DM; hay que probar un combate completo |

Cada tramo en su PR. Ninguno necesita migración.

---

## 4. Decisiones que necesito antes de programar

| # | Pregunta | Opciones | Recomendación |
|---|---|---|---|
| 4.1 | Los 21 `throw` en inglés de `combat.ts` | Traducir solo el texto · convertirlos en `{ ok, error }` para que el mensaje llegue a la pantalla | **Traducir solo el texto.** Convertirlos cambia el contrato con cada formulario que las llama (crear combate, agregar participantes, empezar); es más código para errores que hoy no pasan en el uso normal |
| 4.2 | Bitácora sin límite | Dejarla como está · mostrar las últimas N con «ver todo» | **Dejarla como está** salvo que la medición de E2 muestre que pesa. Cambiar lo que ve el DM es una decisión de producto, no de deuda |
| 4.3 | Orden | E1 primero · E2 primero | **E1 primero**: es chico y no afecta el combate. E2 después, con la medición |
| 4.4 | Migración que borra las columnas sin uso | Hacerla ahora · esperar a que esté confirmado el backup de producción | **Esperar al backup** (T1). Borra datos: en producción va solo con confirmación en el momento y con un respaldo verificado |

---

## 5. Cómo se mide E2 **[medir]**

1. En dev, un combate de prueba con 8 participantes.
2. React DevTools Profiler: grabar una acción de daño, un cambio de turno y una condición. Anotar cuántas filas se vuelven a dibujar y el tiempo de cada dibujado.
3. Repetir después del cambio y anotar las dos medidas en el registro.
4. Si la medición inicial muestra que el costo es despreciable (por ejemplo, menos de 5 ms por acción), se propone cerrar T12 y T13 sin cambiar el código, y se lo consulto antes de seguir.

---

## 6. Hallazgos fuera de esta lista (no entran sin aprobación)

- **La pantalla del jugador en combate no se actualiza sola** **[código]**: `combat/[id]/spectate` no tiene el sondeo de D-13 (`AutoRefresh`), que hoy está solo en las pantallas de aventura. El jugador ve los cambios del DM recién cuando recarga o cuando hace una acción propia. Falta confirmarlo en vivo. Si se confirma, el arreglo es chico (agregar `AutoRefresh`), pero cambia el comportamiento: es un requerimiento nuevo y va con su propia aprobación.
- **El panel fijo del turno tapa los botones de «Terminar combate»** en pantallas bajas (visto en las pruebas de la fase B).

---

## 7. Tramo E1: lo hecho

| Ítem | Qué quedó |
|---|---|
| T7 | Borrados `src/components/HelloWorld.tsx` y el archivo vacío `prismaschema.prisma:107`. Desinstalado `cookies-next`. Quitado el comentario de `joinCode`: `prisma migrate diff` da una migración vacía |
| T6 | 86 mensajes de `lib/actions/` en español: los que llegan a la pantalla en `participant.ts`, `groups.ts` y `combat.ts`, los textos de los `throw` de `combat.ts` (§4.1) y el de `internal/combat-records.ts`. Ninguna pantalla ni test comparaba esos textos. Quedan en inglés los errores de configuración y de email fuera de `lib/actions/`, que no ve el usuario |
| T14 | `setParticipantInitiative` ya no revalida. La pantalla del DM ya actualizaba el store en el momento, y agregar un participante en medio del combate recarga la página entera |

**Hallazgo nuevo (fuera de alcance):** los nombres de las condiciones están en inglés (`lib/constants/conditions.ts`: «Paralyzed», etc.). Se guardan como datos en los combates y los personajes, así que traducirlos necesita una tabla de nombres para mostrar o una migración de datos: va con su propia aprobación.
