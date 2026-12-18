# Fase C — Catálogos de hechizos, armas y armaduras: alcance y plan

> **Estado: alcance, decisiones de §4 (todas según la recomendación) y tramos aprobados por Gonzalo el 2026-12-13. C1 publicado (PR #17, 2026-12-14). C2 publicado (PR #20, 2026-12-16). C3 programado y probado en local contra desarrollo (§9), sin fusionar.**
> La fase C se adelanta a la B por decisión de Gonzalo (2026-12-13, `v2-historias.md` §8): los datos de la planilla ya existen y los jugadores (nivel 6) los usan en mesa.
> Historia: H17 de [`v2-historias.md`](./v2-historias.md) (§4, fase C), decisiones D-12, D-14, D-16 y D-20, y §6–§7.5.
> Etiquetas: **[código]** leído en `main` @ `f6f4727` · **[planilla]** `prisma/seed-data/catalogos.xlsx` al 2026-12-02 · **[regla]** · **[verificar]** · **[decidir]**.

---

## 1. Punto de partida

### 1.1 Datos que ya existen **[planilla]**

| Hoja | Filas | Verificadas | Columnas |
|---|---|---|---|
| Hechizos | 72 (niveles 0–3; ninguno de nivel 4) | 53 | Nombre, nivel, escuela, tiempo, alcance, componentes, duración, concentración, ritual, clases, daño o curación, tipo de daño, salvación, descripción breve, mejora de truco a nivel 5, espacio superior, fuente, verificado |
| Armas | 38 | 38 | Nombre, categoría, tipo, daño, tipo de daño, propiedades, maestría, alcance, peso, precio (pp), fuente, verificado |
| Armaduras | 12 | 12 | Nombre, tipo, CA base, tope de DES, FUE mínima, desventaja en Sigilo, peso, precio (pp), fuente, verificado |

Las descripciones son resúmenes propios, no texto del libro. Con eso D-7 (fuente del contenido) queda resuelta como **carga manual propia**, sin depender de la licencia del SRD.

### 1.2 Código que la fase toca **[código]**

| Pieza | Hoy | Qué cambia en la fase C |
|---|---|---|
| `TemplateAction` (`kind`: `ATTACK` / `HEAL`) | Acciones manuales del DM; el combate las usa en el panel guiado (`useGuidedAction`, `GuidedActionPanel`) con bono, fórmula y economía de acción | Se suma el tipo hechizo (D-16) y la acción generada desde un arma |
| `domain/character/rules.ts` `buildSheet` | Calcula CD y bono de ataque de conjuro desde `spellcastingAbility` | Lo reusan los hechizos y las armas (bono de ataque con arma, `p2-reglas-personaje.md` §2.5) |
| `CharacterTemplate.armorName` + `baseAc` | Nombre libre y CA que escribe el DM (7.4) | La armadura se elige del catálogo; la CA sigue siendo del DM (7.4), con la del catálogo como sugerencia |
| `CharacterResource` (espacios cargados a mano, D-9) | El DM crea "Espacio de nivel N" | Botón "Completar espacios" desde la tabla (§6.1 de v2-historias), si se aprueba C6 |
| Semillas (`seed-monsters.ts`, `seed-class-resources.ts`) | JSON → base, con destino explícito en la de recursos | Mismo patrón para los tres catálogos |

### 1.3 Observaciones del inventario

| ID | Observación | Qué se hace |
|---|---|---|
| C-O1 | El panel guiado del combate **tira dados** (`rollFormula` en `useGuidedAction.ts`) para ataques y curaciones. D-14 dice que la app no tira dados, pero se escribió pensando en pruebas y salvaciones | No se cambia en la fase C. Las acciones nuevas (hechizo, arma) entran al mismo panel con el mismo comportamiento. **[decidir]** si D-14 debería alcanzar también al combate (sería otra fase) |
| C-O2 | La base de producción estaba pausada por inactividad el 2026-12-13 ("tenant/user not found"). El inventario de acciones en producción no se pudo leer | Gonzalo la restaura desde el panel de Supabase. Antes de migrar, se repite el conteo de solo lectura |
| C-O3 | Hechizos de nivel 4: ninguno en la planilla. Un lanzador completo de nivel 7 tiene un espacio de nivel 4 | Gonzalo suma algunos; no bloquea la fase |
| C-O4 | 5 hechizos no son del PHB 2024 (Strixhaven, Xanathar, Wildemount). Gonzalo decidió que quedan | Se cargan con su fuente visible |

---

## 2. Alcance propuesto

**Entra:**
1. **Catálogo global de hechizos, armas y armaduras**, de solo lectura, cargado desde la planilla. Visible para el DM en una pantalla de catálogo con filtros (clase y nivel para hechizos; categoría para armas; tipo para armaduras). Cada fila muestra si está verificada.
2. **Hechizos del personaje.** El DM asigna hechizos a un personaje; la ficha los muestra agrupados por nivel con CD y bono de ataque de conjuro. El jugador los ve, no los edita (D-17).
3. **Armas del personaje.** El DM asigna armas; cada una genera su acción de ataque con el bono calculado (mod. de FUE, o DES si es sutil o a distancia, + competencia si el DM la marca competente) y el daño del catálogo + el mismo modificador. Las acciones manuales existentes no se tocan.
4. **Armadura del personaje.** El DM elige armadura y escudo del catálogo; la ficha muestra la CA sugerida (base + DES con su tope + escudo). La CA que vale sigue siendo la que escribe el DM (7.4), con un botón "usar la sugerida".
5. **Acciones de tipo hechizo (D-16).** Desde un hechizo asignado, el DM crea la acción: ataque de conjuro (bono de ataque de conjuro + daño del hechizo), salvación (muestra la CD y el daño) o curación. Indica el nivel de espacio con que se lanza. Gastar el espacio sigue siendo manual (fuera de alcance, §2 de v2-historias).
6. **Contenido propio del DM** (H17): crear hechizos, armas y armaduras de su campaña, o clonar uno global para modificarlo.

**Queda afuera de la fase C:**
- Gastar espacios o recursos automáticamente al usar una acción.
- Hechizos de nivel 5 o más (D-12).
- Componentes materiales con costo, inventario y dinero gastado al comprar.
- Que el jugador elija o prepare sus hechizos (los asigna el DM; se puede sumar en la fase D, con la subida de nivel).
- Monstruos: siguen con sus acciones del JSON de monstruos.

**Opcional, según §4:** espacios de conjuro calculados desde la tabla (C6), que necesita los niveles 1–5 y 7 verificados.

---

## 3. Esquema previsto (no definitivo)

```prisma
model Spell {
  id            String   @id @default(uuid())
  campaignId    String?  // ver §4.1
  name          String
  level         Int      // 0–4
  school        String
  castingTime   String
  range         String
  components    String
  duration      String
  concentration Boolean
  ritual        Boolean
  classes       CharacterClass[]
  damage        String?  // notación de dados
  damageType    String?
  save          String?  // característica
  description   String
  cantripUpgrade String?
  higherLevels   String?
  source        String?
  verified      Boolean  @default(false)
}

model Weapon {  // categoría, tipo, daño, tipo de daño, propiedades[], maestría, alcance, peso, precio, fuente, verified, campaignId? }
model Armor  {  // tipo, CA base, tope DES, FUE mínima, desventaja Sigilo, peso, precio, fuente, verified, campaignId? }

model CharacterSpell  { templateId, spellId, @@unique }       // hechizos asignados
model CharacterWeapon { templateId, weaponId, proficient, actionId? }  // la acción generada
// CharacterTemplate: armorId?, shieldId? (se mantienen armorName y baseAc)
// TemplateAction: kind + SPELL y SAVE, spellId?, slotLevel?
```

Todas las columnas nuevas son opcionales o tablas nuevas: ninguna migración borra ni transforma datos existentes.

---

## 4. Decisiones que necesito antes de programar

| # | Decisión | Opciones | Recomendación |
|---|---|---|---|
| 4.1 | Dónde vive el contenido propio del DM | (a) una tabla por catálogo con `campaignId` (vacío = global), con todas las consultas en un módulo que siempre filtra "global o de esta campaña" · (b) lo que dice D-3: tablas globales + tablas de campaña aparte (6 tablas) | **(a).** D-3 eligió (b) para que ninguna consulta "olvide" filtrar; desde la fase A todas las consultas viven en `lib/actions/queries/`, y un solo módulo con tests cubre ese riesgo con la mitad de tablas. Si preferís sostener D-3, se hace (b) |
| 4.2 | Cómo pasa la planilla a la base | (a) script en el repo que lee el `.xlsx` (suma `exceljs` como dependencia de desarrollo) · (b) yo convierto a JSON fuera del repo y se commitea el JSON, como el catálogo de recursos | **(a).** Vas a seguir sumando hechizos; con (a) cualquiera regenera el JSON con un comando y el resultado se revisa en el PR |
| 4.3 | Hechizos sin verificar | Cargarlos con la marca "sin verificar" visible · cargar solo los verificados | Cargarlos con la marca, como el catálogo de recursos |
| 4.4 | Espacios de conjuro desde la tabla (C6) | En esta fase · más adelante | **Más adelante**, cuando estén verificados los niveles 1–5 y 7. Hoy se cargan a mano y funciona |
| 4.5 | Contenido propio del DM (C5) | En esta fase · más adelante | En esta fase, al final: es parte de H17, pero lo demás no depende de él |
| 4.6 | La planilla en el repo | Commitearla ahora · seguir local | Commitearla con el primer PR de la fase: el script de 4.2 la necesita en el repo |

---

## 5. Tramos

Cada tramo termina con `npm test` en verde, build sin errores, prueba en vivo contra desarrollo y un PR. Las migraciones van a producción con confirmación, antes o junto con el deploy.

| Tramo | Contenido | Tamaño |
|---|---|---|
| **C1. Catálogos globales** | Tablas `Spell`, `Weapon`, `Armor`; conversión planilla → JSON → carga (destino explícito, imprime host); pantalla de catálogo del DM con filtros y marca de verificación | M |
| **C2. Hechizos del personaje** | Asignar y quitar hechizos (DM); ficha agrupada por nivel con CD y bono de ataque | S–M |
| **C3. Armas y armadura del personaje** | Asignar armas con competencia → acción de ataque generada con bono y daño calculados (dominio con tests); elegir armadura y escudo → CA sugerida | M |
| **C4. Acciones de hechizo (D-16)** | Tipo hechizo en `TemplateAction`: ataque de conjuro, salvación o curación, con nivel de espacio; se ven y se usan en el panel guiado del combate | M |
| **C5. Contenido propio del DM** | Crear y clonar hechizos, armas y armaduras de la campaña | S–M |
| **C6. Espacios desde la tabla** (opcional, §4.4) | Botón "Completar espacios para nivel N" por tipo de lanzador, incluido el tercio de lanzador | S |

Orden: C1 → C2 → C3 → C4; C5 en cualquier momento después de C1.

---

## 6. Riesgos

- **Datos sin verificar en mesa:** mitigado con la marca visible y el filtro "solo verificados".
- **El combate es la pantalla más sensible** (T12–T15 abiertos): C4 agrega tipos de acción al panel guiado sin cambiar cómo se aplica el daño; se prueba con un combate completo en desarrollo.
- **La base de producción se pausa** si pasa días sin uso: antes de cada migración se confirma que responde.

---

## 7. Tramo C1: lo hecho

| Tema | Qué se hizo |
|---|---|
| Esquema | Tablas `Spell`, `Weapon` y `Armor` con `campaignId` opcional (§4.1). Migración `20261213120000_add_catalogs`: solo crea tablas |
| Conversión | `npm run catalogs:convert`: lee `catalogos.xlsx` y escribe `spells.json`, `weapons.json` y `armors.json`. Valida con `domain/catalog/convert.ts` (tests) e ignora acentos; si una fila es inválida no escribe nada |
| Carga | `npm run seed:catalogs -- --target=dev|prod`: destino explícito con host impreso (`prisma/seed-target.ts`, que ahora también usa la semilla de recursos de clase). Idempotente; no toca el contenido de las campañas |
| Pantalla | `/campaigns/[id]/catalogo` (solo DM), con acceso "Catálogo" desde la campaña: pestañas, búsqueda, filtros por clase, nivel, categoría y tipo, "solo verificados" y marca "sin verificar" |
| Consultas | `lib/actions/queries/catalogs.ts`, sin `"use server"`, siempre con `catalogScope` (global o de esta campaña) |
| Datos a corregir en la planilla (avisados a Gonzalo) | Porra con propiedades de daga; Espada larga "Versátil (1d8)" (es 1d10); falta el Escudo en Armaduras (se necesita en C3); acentos en "Versatil", "Municion" y "Latigo" |

## 8. Tramo C2: lo hecho

| Tema | Qué se hizo |
|---|---|
| Esquema | Tabla `CharacterSpell` (personaje + hechizo, sin repetir). Migración `20261216120000_add_character_spells`: solo crea la tabla |
| Asignar y quitar (DM) | `lib/actions/characterSpells.ts` (`assignSpell`, `unassignSpell`), guard `requireCampaignDmAction`. Solo acepta hechizos globales o de la misma campaña (`canAssignSpell`, con tests) |
| Edición del personaje | Sección "Hechizos": los asignados agrupados por nivel con "Quitar"; para agregar, filtro por nivel y "Solo de <clase>" (marcado por defecto si el personaje tiene clase); marca "sin verificar" |
| Ficha del jugador | Sección "Hechizos" con la CD y el bono de ataque de conjuro, agrupados por nivel; cada uno se expande con el detalle. Si falta la característica de lanzamiento, lo avisa. El jugador no edita (D-17) |
| Consultas | `getSpellOptions` y `getCharacterSpells` en `lib/actions/queries/catalogs.ts` |

## 9. Tramo C3: lo hecho

| Tema | Qué se hizo |
|---|---|
| Esquema | Tabla `CharacterWeapon` (personaje + arma, competencia, acción generada) y en `CharacterTemplate` `armorId` y `shieldId`. Migración `20261218120000_add_character_equipment`: una tabla y dos columnas opcionales |
| Ataque con arma | `weaponAttack` (`domain/catalog/equipment.ts`, tests): a distancia usa DES, sutil la mayor entre FUE y DES, el resto FUE; bono = modificador + competencia si es competente; daño = dados + el mismo modificador. Un arma de daño fijo (cerbatana) no genera acción y lo avisa |
| Acciones generadas | `syncWeaponActions` (`lib/actions/internal/weaponActions.ts`, sin `"use server"`) crea o actualiza la acción de cada arma. Se llama al asignar, al cambiar la competencia y desde `updateTemplate`, así un cambio de FUE, DES o nivel recalcula los ataques. Si ya hay una acción manual con el mismo nombre, la generada se llama "<arma> (arma)" |
| Acciones del DM | `lib/actions/equipment.ts`: `assignWeapon`, `setWeaponProficient`, `unassignWeapon` (borra también su acción), `setArmor`, `applySuggestedAc`. Guard de DM; solo ítems globales o de la misma campaña; el escudo va en su propio campo |
| CA sugerida | `suggestedAc`: sin armadura 10 + DES; ligera base + DES; media base + DES hasta el tope; pesada base; escudo +2 si está equipado (aprobado por Gonzalo). La CA que vale sigue siendo la del DM (7.4); "Usar la sugerida" la iguala. Avisa FUE mínima no alcanzada y desventaja en Sigilo |
| Pantallas | Edición del personaje: sección "Armas, armadura y escudo". Ficha: bajo la CA, el nombre de la armadura y el escudo; los ataques aparecen en "Armas y acciones" |
| Fuera de C3 | Daño versátil (a dos manos) como acción aparte; maestría de armas; cargar munición |
