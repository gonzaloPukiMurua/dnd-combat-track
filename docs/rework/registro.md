# Registro de ítems

> Estado actualizado al 2026-11-22 (versión original: propuesta del 2026-09-27). Cierre de la fase A: 2026-12-02.
> Evidencia: **[código]** leído en el repo · **[DB]** solo lectura, 2026-11-22 · **[git]** commit o PR · **[docs]** sin verificar · **[supuesto]**.
> Tipos: feature · mejora · bug · deuda técnica · infraestructura · QA.

## A. Pedidos de Gonzalo

| ID | Pedido | Tipo | Fase | Estado al 2026-11-22 |
|---|---|---|---|---|
| U1 | Ficha completa del PJ: características y modificadores, competencia, habilidades y salvaciones con competencia, ataques, hechizos, armas, fatiga, notas de clase | feature | P2 (hechizos y armas en P4) | **Hecho en P2 y ampliado en la fase A** (clase, datos físicos, rasgos, dados de golpe, acciones guardadas). Hechizos y armas del catálogo: fase C |
| U2 | Subida de nivel por el DM (puntos de característica, dotes y rasgos) | feature | P5 | Sin empezar. El DM edita `level` a mano **[código]** |
| U3 | Catálogo global de hechizos | feature | P4 | Sin empezar |
| U4 | Catálogo global de monstruos accesible al DM | mejora | P4 | Sin cambios: hay selector en el setup de combate, pero no pantalla de exploración **[código]** |
| U5 | El DM crea templates de monstruo con características propias | mejora | P4 | Parcial: el DM crea personajes `MONSTER`/`NPC` en su campaña; falta clonar desde el catálogo global **[código]** |
| U6 | El DM crea hechizos y armas/ataques/acciones | feature | P4 | Acciones de ataque/curación: existen (`TemplateAction`). Hechizos y armas: no **[código]** |
| U7 | Lag al tocar acciones de combate | bug | P1 | **Mejorado en P1**: cola de mutaciones sin bloqueo y guard en una sola consulta; mediana de daño de 2357 ms a 1397 ms, medida en local **[git]**. Sigue abierto: medir desde Vercel y los renders de más (T12–T14) |
| U8 | Users borrados en la DB | infraestructura | P0 | **Cerrado.** 3 usuarios en producción **[DB]**. Causa del borrado original: desconocida |
| U9 | Slots de hechizos | feature | P2 | **Hecho en P2** como recurso genérico cargado a mano (D-9). La tabla automática de espacios está diseñada en `catalogo-recursos-clase.md`, sin construir |
| U10 | Probar usabilidad e intuitividad | QA | P1 y P2 | Sin registro escrito de los playtests 1 y 2 |
| U11 | Persistencia entre combates de condiciones, fatiga, ranuras y recursos | feature | P2 | **Hecho en P2** para HP, condiciones y agotamiento: se escriben en la plantilla en la misma transacción que `endCombat` **[código]**. Ranuras y recursos viven en la plantilla y no se tocan durante el combate |
| U12 | Cadena de desafíos/combates para planificar la aventura | feature | P3 | Sin empezar |
| U13 | Catálogo de recursos de clase y tabla de espacios de conjuro | feature | ronda actual | **Hecho en A4** (PR #15): tabla global, 16 filas verificadas por Gonzalo (2026-12-02), selector "Elegir del catálogo". La tabla automática de espacios de conjuro se construyó en C6 (`domain/character/spellSlots.ts`, botón "Completar espacios") |
| U14 | Historias de usuario de la versión 2 (ficha completa, aventuras, catálogos de hechizos y armas, progresión hasta nivel 7) | feature | fases A–D | **Escritas** en [`v2-historias.md`](./v2-historias.md) (2026-11-23). Absorbe U2, U3, U5, U6, U12 y U13. **Fase A cerrada** (2026-12-02, PR #9–#16); siguen B, C y D |

## B. Hallazgos técnicos

| ID | Hallazgo | Evidencia | Severidad | Estado al 2026-11-22 |
|---|---|---|---|---|
| T1 | Una sola base para desarrollo, e2e y verificación; sin backup | **[DB]** | Alta | **Resuelto en parte**: desarrollo (`ukkrlecodekrjedhiooz`) y producción son proyectos separados. Backup de producción **sin confirmar** |
| T2 | La tabla `_prisma_migrations` no existía | **[DB]** | Alta | **Resuelto**: las dos bases tienen las 23 migraciones del repo, ninguna fallida **[DB]** |
| T3 | `saveHpToTemplates` y `endCombat` separados: el HP se podía perder sin aviso | **[código]** | Media-alta | **Resuelto en P2**: una sola transacción en `endCombat` (`lib/actions/combat.ts`) |
| T4 | Un solo test unitario; sin tests de reglas de combate ni guards | **[código]** | Media | **Resuelto en parte**: 70 tests de dominio verdes (`npm test`). E2E: solo campañas (`edit-campaign`, `header`, `invite-code`); nada de combate ni de guards |
| T5 | Consultas en serie antes de cada acción de combate | **[código]** | Media | **Resuelto en P1**: `loadParticipantAccess` trae todo en una consulta (`action-guards.ts`) |
| T6 | Mensajes de error en inglés en las acciones (`"Amount must be at least 1"`, `"Failed to apply damage…"`) | **[código]** `lib/actions/*` | Baja | **Resuelto en E1** (2026-12-29, [`deuda-tecnica-plan.md`](./deuda-tecnica-plan.md)): 86 mensajes de `lib/actions/` en español. Quedan en inglés errores internos fuera de `lib/actions/` (email, rutas API) que no ve el usuario |
| T7 | Residuos: `joinCode` con comentario `← add this`, `cookies-next`, `HelloWorld.tsx`, archivo `prismaschema.prisma:107` | **[código]** | Baja | **Resuelto en E1** (2026-12-29): borrados `HelloWorld.tsx` y el archivo vacío, desinstalado `cookies-next`, comentario quitado (sin migración) |
| T8 | Bloqueo global de mutaciones (`isMutating`) deshabilitaba los controles | **[código]** | Media | **Resuelto en P1**: la cola ya no bloquea los controles (`useCombatMutation.ts`). Queda el costo de render de T13 |
| T9 | No había `.env.example` | **[código]** | Baja | **Resuelto en P0** |
| T10 | Documentos de estado desactualizados | **[docs]** | Baja | **Resuelto** con esta actualización. Regla nueva en el README: actualizar al cerrar cada fase o ronda |
| T11 | D-5 se aplicó a medias: la ficha del jugador calcula la competencia desde el nivel, pero el combate (`CombatantSheet`, "BC +N"), los formularios de crear y editar plantilla y el alta de personaje por invitación siguen leyendo o escribiendo la columna `proficiencyBonus` | **[código]** `CombatantSheet.tsx:50`, `templates/[templateId]/edit/page.tsx:164`, `CreateTemplateForm.tsx:106`, `api/campaigns/[id]/join/character/route.ts:122` | Media (el DM y el jugador ven valores distintos) | **Resuelto en A1** (rama `feat/fase-a-personaje`, sin fusionar): la competencia sale del nivel en todo el código (`fase-a-plan.md` §5) |
| T12 | `CombatantRow` usa `memo`, pero recibe `logs` y `allParticipants`, que cambian con cada acción: cualquier mutación vuelve a dibujar todas las filas. Además, cada ficha filtra la bitácora entera, que crece sin límite | **[código]** `CombatView.tsx`, `CombatantSheet.tsx:37` | Media (rendimiento) | **Abierto.** Medir con React DevTools antes de cambiar |
| T13 | Cada fila y el panel del turno leen `isMutating`: cada acción provoca dos renders extra de todas las filas | **[código]** `CombatRow.tsx:44`, `CurrentTurnPanel.tsx:42` | Media (rendimiento) | **Abierto** |
| T14 | `setParticipantInitiative` llama a `revalidatePath` sobre la pantalla de combate, pero el store se hidrata una sola vez por combate: el servidor vuelve a armar una página que se descarta | **[código]** `lib/actions/combat.ts` (`setParticipantInitiative`) | Baja (latencia) | **Resuelto en E1** (2026-12-29): sin `revalidatePath`; probado en vivo que el orden se ve y queda guardado |
| T15 | La cola de mutaciones nunca compara el estado de la pantalla con el del servidor tras un éxito, y mientras se revierte un fallo descarta los clics nuevos sin avisar | **[código]** `useCombatMutation.ts` | Media (la pantalla puede quedar distinta de la base) | **Resuelto en la rama `fix/t15-cola-combate`** (2026-12-27): la cola pasó a `lib/utils/mutationQueue.ts`, con 9 tests. Al vaciarse pide el estado al servidor (`getCombatState`, guard de DM) y reemplaza el de la pantalla. Los clics nuevos ya no se descartan, y el aviso de fallo dice cuántas acciones en espera se tiraron. Probado en vivo con un corte de red simulado. Efecto extra: la bitácora del DM se actualiza sin recargar |
| T16 | `getTemplatesForCampaign` y `getTemplateById` están exportadas desde un archivo `"use server"` sin guard: son Server Actions llamables por cualquiera que tenga su ID | **[código]** `lib/actions/templates.ts:84-97` | Media (lectura de plantillas de otra campaña); explotabilidad sin verificar | **Resuelto en A1** (sin fusionar): las dos consultas están en `lib/actions/queries/templates.ts`. La revisión del resto de los archivos encontró T17 |
| T17 | Más funciones exportadas desde archivos `"use server"` sin guard. **Escritura:** `createCombatRecord` (crea un combate en cualquier campaña). **Lecturas:** `getGroupsForCampaign` y `getGroupById` (grupos con plantillas completas), `getCombatById`, `getActiveCombat` y `getCombatByJoinCode` (estas tres no las importa nadie) | **[código]** `lib/actions/combat.ts:43-68` y `:585`, `lib/actions/groups.ts:30-51`. Explotabilidad sin verificar (depende de que el ID de la acción llegue al navegador) **[supuesto]** | Media-alta por la escritura | **Resuelto en A1** (sumado a pedido de Gonzalo, sin fusionar): `createCombatRecord` pasó a `lib/actions/internal/combat-records.ts`, las consultas de grupos a `lib/actions/queries/groups.ts`, y las tres sin uso se borraron. Los que llaman ya verificaban DM o membresía |
| T18 | `npm audit` (2026-12-13) marca **una vulnerabilidad crítica en `next` 16.2.4**, que es dependencia de producción, con arreglo en `next@16.5.1`. Además hay moderadas y altas en herramientas de desarrollo (eslint, babel) y en `exceljs`, que solo se usa en desarrollo para leer la planilla propia | **[código]** `npm audit` | Alta (por `next`) | **Resuelto en la rama `fix/t18-actualizar-next`** (2026-12-16): `next` y `eslint-config-next` 16.2.4 → 16.5.2. `npm audit` ya no marca `next` (tenía 37 avisos, 6 críticos, entre ellos ejecución remota de código y saltos del proxy). Producción queda con 1 alta (`source-map-js`, se usa al compilar) y 1 moderada; `npm audit fix --omit=dev` falló con un error de npm (enoent) y se deja para después. Lo de desarrollo (eslint, `exceljs`) se acepta: no llega a producción |

## C. Fuera del listado (para no perderlo)

- Sincronización en tiempo real (Sprint 5 original): sigue fuera de alcance.
- Finalizar/cerrar/borrar una campaña, nombrar combates, DM ve fichas de jugadores: pendientes declarados en los docs; sin decisión de producto.
- Gastar recursos de clase o espacios de conjuro desde una acción en combate: fuera del diseño del catálogo (§7); se decide después de construirlo.
