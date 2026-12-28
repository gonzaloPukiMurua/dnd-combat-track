# Fase B — Aventuras: alcance y plan

> **Estado: alcance, decisiones de §4 (todas según la recomendación) y tramos aprobados por Gonzalo el 2026-12-19. B1 publicado (PR #26, 2026-12-19), B2 (PR #27, 2026-12-20), B3 (PR #28, 2026-12-20), B4 (PR #29, 2026-12-25), B5 (PR #30, 2026-12-27). Fase completa.**
> Historias: H2 (parte B), H7–H13 y H15 de [`v2-historias.md`](./v2-historias.md) §4, con las decisiones D-13, D-14, D-18 y D-19 (§1) y el esquema previsto de §5.
> Etiquetas: **[código]** leído en `main` @ `3dd6741` · **[regla]** · **[supuesto]** · **[decidir]**.

---

## 1. Punto de partida

### 1.1 Lo que ya existe **[código]**

| Pieza | Hoy | Qué hace con ella la fase B |
|---|---|---|
| Combate (`Combat`, `CombatParticipant`) | Uno en preparación o activo por campaña (`createCombatRecord`); se crea vacío o desde un grupo; `endCombat` vuelve a la campaña | El bloque de combate crea un combate normal con sus enemigos (D-18) y, al cerrarlo, vuelve a la aventura |
| Enemigos | Dos fuentes: `MonsterTemplate` (global, del JSON de monstruos) y `CharacterTemplate` de tipo NPC o MONSTER de la campaña. `addParticipant` acepta las dos | El bloque de combate guarda enemigos de cualquiera de las dos, con cantidad y la marca "opcional" |
| Agregar participante a mitad del combate | `AddParticipantMidCombat` | Los opcionales del bloque aparecen ahí como sugerencia (D-18) |
| Ficha del personaje | Bonos de habilidad y salvación, agotamiento y su penalización a las pruebas de d20 (`domain/character/rules.ts`) | Las pruebas de H13 muestran el bono del personaje elegido; la fatiga (H15) sube el agotamiento |
| Página de la campaña | Combate activo, combates anteriores y accesos del DM | Suma las aventuras (H7) y, para el jugador, el link a la aventura del día (H2) |
| Panel "Dirijo" (H6) | Cantidad de jugadores por campaña | Suma la aventura activa, como dice H6 |
| Actualización automática | **No existe.** Ninguna pantalla consulta el servidor sola; la vista del jugador en combate se actualiza solo con sus propias acciones | El sondeo cada ~10 s (D-13) es nuevo |

### 1.2 Observaciones

- **Lo que el jugador no debe ver** (CD, respuesta esperada, pistas sin revelar, consecuencias) tiene que quedar fuera de la consulta del jugador, no solo oculto en la pantalla.
- **El combate es la pantalla más sensible** (T12–T15 abiertos en `registro.md`). La fase B solo crea el combate y agrega la vuelta a la aventura; no cambia cómo se juega.
- **La fase es la más grande de la versión 2 (L).** Por eso se propone en cinco tramos que se pueden usar por separado.

---

## 2. Alcance propuesto

**Entra:**
1. **Aventuras de la campaña (H7).** Estados: borrador → pendiente → activa → terminada. La página de la campaña muestra la activa, las pendientes y las terminadas, y un botón "Nueva aventura". Los PJ y los NPC/monstruos ya se ven desde "Personajes" y "Grupos".
2. **Bloques con ramas (H8).** Cada bloque tiene título, tipo y lista de siguientes (D-19). Un bloque sin siguientes es un final. La aventura marca su bloque inicial.
3. **Tipos de bloque (H9, H10).** Campos comunes: escenario y sucesos, pistas, consecuencias, recompensas (texto).
   - **Pruebas:** lista de pruebas, cada una con habilidad o característica de salvación y CD.
   - **Deducción:** respuesta esperada (solo la ve el DM).
   - **Combate:** enemigos de la lista de monstruos y de los NPC/monstruos de la campaña, con cantidad; algunos opcionales.
4. **Aventura pendiente y presentes (H11).** El jugador toca "Estoy presente" desde su campaña; el DM ve la lista con hasta ~10 s de demora (D-13) y activa la aventura cuando quiere.
5. **Aventura del día para el jugador (H2).** Título y escenario del bloque actual, pistas reveladas y su ficha. Sin CD, respuesta, pistas sin revelar ni consecuencias. Se actualiza cada ~10 s.
6. **Conducir (H12).** Avanzar al siguiente; si hay más de uno, el DM elige. Historial de bloques recorridos. Terminar la aventura.
7. **Elegir quién tira (H13).** El DM elige personaje y prueba y escribe el resultado del dado físico (D-14); la app suma el bono del personaje, compara con la CD y guarda el intento. En deducción, el DM marca si la respuesta fue correcta y revela pistas.
8. **Bloque de combate (D-18).** Al entrar al bloque, se crea un combate normal con los enemigos no opcionales; los opcionales se sugieren en "agregar participante". Al cerrar el combate se vuelve a la aventura, lista para avanzar.
9. **Fatiga (H15).** En la aventura activa, el DM pide una salvación de CON a los personajes que elija con una CD; escribe cada resultado; quien falla sube un nivel de agotamiento. Queda en el historial.

**Queda afuera de la fase B:**
- Ramas automáticas según el resultado (§2 de `v2-historias.md`).
- Que la app tire dados (D-14).
- Sincronización en tiempo real (D-13: sondeo).
- Recompensas automáticas (dinero, experiencia, objetos): son texto.
- Duplicar aventuras, plantillas de aventura o compartirlas entre campañas.
- Editor gráfico de ramas: las ramas se eligen de una lista (§4.4).
- Actualización automática de la vista del jugador **dentro del combate**: sigue como hoy (§4.7).

---

## 3. Esquema previsto (no definitivo)

```prisma
enum AdventureStatus { DRAFT PENDING ACTIVE FINISHED }
enum BlockKind       { CHECKS DEDUCTION COMBAT }
enum CheckKind       { SKILL SAVE }

model Adventure {
  id             String @id
  campaignId     String          // cascade con la campaña
  title          String
  summary        String?
  status         AdventureStatus @default(DRAFT)
  startBlockId   String?         // bloque inicial
  currentBlockId String?         // bloque actual mientras está activa
  activatedAt    DateTime?
  finishedAt     DateTime?
}

model AdventureBlock {
  id, adventureId, title, kind BlockKind, order
  scene          String          // escenario y sucesos
  clues          String?         // pistas (el DM las revela de a una: §4.9)
  consequences   String?
  rewards        String?
  expectedAnswer String?         // solo deducción, solo DM
}
model AdventureBlockLink  { fromId, toId, @@unique }            // siguientes (D-19)
model AdventureCheck      { blockId, kind CheckKind, skill?, ability?, dc }
model AdventureBlockEnemy { blockId, monsterTemplateId? | templateId?, quantity, optional }

model AdventurePresence   { adventureId, templateId, createdAt, @@unique }   // "Estoy presente"
model AdventureVisit      { adventureId, blockId, order, combatId?, enteredAt } // historial (H12) y enlace al combate (D-18)
model AdventureAttempt    {                                                    // intentos (H13) y fatiga (H15)
  adventureId, visitId?, checkId?, templateId,
  kind (CHECK | DEDUCTION | FATIGUE), roll?, bonus?, total?, dc?, success, note?, createdAt
}
```

Todas son tablas nuevas: ninguna migración borra ni transforma datos existentes. `Combat` no cambia; el enlace vive en `AdventureVisit.combatId`.

---

## 4. Decisiones que necesito antes de programar

| # | Decisión | Opciones | Recomendación |
|---|---|---|---|
| 4.1 | Cuántas aventuras en curso por campaña | Una pendiente o activa a la vez · varias | **Una a la vez**, como los combates: la vista del jugador y los presentes no tienen que preguntar "¿cuál?". Borradores y terminadas, sin límite |
| 4.2 | Qué escribe el DM en una prueba (H13, D-14) | (a) el d20 físico y la app suma el bono · (b) el total que dice el jugador | **(a), con el total editable.** La app muestra "d20 + bono = total vs CD"; si el jugador ya sumó, el DM corrige el total. El bono incluye la penalización por agotamiento (−2 por nivel en 2024) **[regla]** |
| 4.3 | Quién puede tirar | Solo los presentes · cualquier PJ de la campaña | **Los presentes**, con opción "mostrar todos" para quien llega tarde sin tocar "Estoy presente" |
| 4.4 | Cómo se editan las ramas | Lista de siguientes con un selector por bloque · editor gráfico | **Lista.** El gráfico es mucho trabajo para el mismo resultado; la pantalla muestra cada bloque con flechas a sus siguientes en texto |
| 4.5 | Editar una aventura activa | Bloquearla · editar todo · editar todo menos borrar bloques recorridos o el actual | **Editar todo menos borrar bloques recorridos o el actual**, así el historial no queda roto y el DM improvisa sin trabas |
| 4.6 | Bloques sin tipo de prueba (intro, narración) | Tipo nuevo "Narración" · un bloque de pruebas sin pruebas sirve | **Bloque de pruebas sin pruebas.** No suma un tipo que no está en las historias; si en mesa hace falta, se agrega |
| 4.7 | Sondeo de la vista del jugador **en combate** | Sumarlo en esta fase · dejarlo como está | **Dejarlo.** D-13 habla de la aventura; tocar el combate suma riesgo (T12–T15). Se anota como pendiente |
| 4.8 | Enemigos del bloque de combate | Monstruos globales y NPC/monstruos de la campaña · también grupos | **Monstruos y NPC/monstruos, con cantidad.** Un grupo se puede usar igual desde el combate, como hoy |
| 4.9 | Pistas | Un solo texto que se revela entero · una pista por línea, reveladas de a una | **Una por línea, de a una.** Es lo que pide H13 ("puede revelar pistas") y el jugador ve solo las reveladas |
| 4.10 | Terminar con un combate abierto | Bloquear "terminar aventura" · cerrarlo solo | **Bloquear** con el aviso "cerrá el combate primero": cerrar un combate decide si se guardan los PG (D-2) y eso lo elige el DM |

---

## 5. Tramos

Cada tramo termina con `npm test` en verde, build sin errores, prueba en vivo contra desarrollo y un PR. Las migraciones van a producción con confirmación, antes o junto con el deploy.

| Tramo | Contenido | Historias | Tamaño |
|---|---|---|---|
| **B1. Aventuras y bloques** | Esquema completo (§3). Crear, editar y borrar aventuras en borrador; bloques de los tres tipos con sus campos, pruebas, enemigos y siguientes; bloque inicial. Validaciones del recorrido en el dominio, con tests (bloque inicial existe, siguientes de la misma aventura, bloques inalcanzables avisados). Sección de aventuras en la página de la campaña | H7, H8, H9, H10 (edición) | M–L |
| **B2. Presentes y aventura del día** | Pendiente → activa. "Estoy presente" del jugador; lista de presentes para el DM; vista del jugador con el bloque actual y su ficha, con consulta propia sin datos del DM; sondeo cada ~10 s solo mientras la pestaña está visible. Aventura activa en el panel "Dirijo" | H11, H2, H6 | M |
| **B3. Conducir** | Avanzar al siguiente (eligiendo si hay varios), historial de bloques recorridos, terminar la aventura | H12 | S |
| **B4. Tiradas, deducción y fatiga** | Intentos de pruebas con bono calculado y resultado; deducción correcta o no y pistas reveladas; salvación de CON por fatiga que sube el agotamiento; todo en el historial | H13, H15 | M |
| **B5. Bloque de combate** | Al entrar al bloque se crea el combate con los enemigos no opcionales; los opcionales como sugerencia en "agregar participante"; al cerrar el combate se vuelve a la aventura | H10 (juego), D-18 | M |

Orden: B1 → B2 → B3; B4 y B5 en cualquier orden después de B3. Con B1–B3 ya se puede dirigir una aventura sin tiradas ni combate.

---

## 6. Riesgos

- **Fuga de información al jugador:** la vista del jugador usa su propia consulta y su propio tipo de datos, con tests de que no trae CD, respuesta ni pistas sin revelar.
- **Combate:** B5 crea el combate con las funciones que ya existen (`createCombatRecord`, `addParticipant`) y solo cambia a dónde vuelve `endCombat`; se prueba con un combate completo en desarrollo.
- **Sondeo en el plan gratuito de Supabase:** una consulta liviana cada 10 s por jugador conectado; se pausa con la pestaña oculta. Si la base se pausa por inactividad, la pantalla muestra el error en vez de quedar en blanco.
- **Tamaño:** cinco tramos con PR propio; si en mesa B1–B3 alcanza por un tiempo, B4 y B5 pueden esperar.
- **La base de producción se pausa** si pasa días sin uso: antes de cada migración se confirma que responde.
