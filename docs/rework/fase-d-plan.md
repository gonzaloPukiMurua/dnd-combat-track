# Fase D — Progresión: alcance y plan

> **Estado: alcance, decisiones de §4 (todas según la recomendación) y datos de §5 aprobados por Gonzalo el 2026-12-28. D1 publicado el 2026-12-28 (PR #33, migración aplicada en producción). D2 en PR.**
> Historias: H14 y H5 de [`v2-historias.md`](./v2-historias.md) (§4, fase D), decisiones D-12, D-14, D-15 y D-17, y §7.3 (dotes como texto libre: en esta fase la mejora es solo de características).
> Depende de: fase A (clase y nivel modelados) y C6 (espacios desde la tabla), las dos publicadas.
> Etiquetas: **[código]** leído en `main` @ `da5d903` · **[regla]** confirmado contra el libro · **[verificar]** falta confirmar contra el PHB 2024 · **[decidir]** decisión pendiente.

---

## 1. Punto de partida

### 1.1 Lo que ya hace la app con el nivel **[código]**

| Qué | Cómo está hoy |
|---|---|
| Cambiar el nivel | El DM lo escribe en el formulario de edición del personaje (`updateTemplate`). Tope 7 para jugadores (D-12) y excepción 7.2 para los dos PJ de nivel 8. No queda registro |
| Competencia, CD y bono de conjuro, ataques de armas y hechizos | Salen solos del nivel. Al guardar, `syncWeaponActions` y `syncSpellActions` recalculan las acciones |
| Dados de golpe | Salen solos: tantos como el nivel, del tipo de la clase |
| Espacios de conjuro | Botón «Completar espacios para nivel N» (C6). No se aplica solo al cambiar el nivel |
| PG máximos | Los escribe el DM a mano |
| Características | Las escribe el DM a mano. No existe la «mejora pendiente» |
| Recursos de clase | Máximo a mano, con sugerencia del catálogo (D-15) |

### 1.2 Lo que falta para H14 y H5

- Un camino de «subir de nivel» que haga todo junto y deje historial.
- La mejora de característica pendiente, para que el jugador la reparta desde su ficha.

---

## 2. Alcance propuesto

**Entra:**

1. **Subir de nivel (H14).** Desde la lista de personajes de la campaña, el DM toca «Subir de nivel» en un personaje de jugador. La pantalla muestra un resumen antes de confirmar:
   - Nivel N → N+1 (de a un nivel, tope 7).
   - Competencia y dados de golpe nuevos (informativo: ya salen solos).
   - **PG ganados:** un campo que el DM completa, con el promedio precargado (§4.1). Suben los PG máximos y, si el personaje no está al máximo, también los actuales en la misma cantidad.
   - **Espacios de conjuro:** el mismo plan de C6 para el nivel nuevo, que se aplica en la misma subida (§4.2).
   - **Mejora de característica:** si el nivel nuevo la da, queda pendiente para el jugador.
   - **Recordatorios** que no se aplican solos (§4.5): elegir subclase en el nivel 3, y recursos de clase cuyo máximo sugerido cambia.
   - Al confirmar, todo se guarda en una transacción y se recalculan las acciones de armas y hechizos.
2. **Mejora pendiente (H5).** El jugador ve un aviso en su ficha y elige +2 a una característica o +1 a dos, sin pasar de 20. Al confirmar se aplica; desde la pantalla del jugador no se puede deshacer.
   - Si sube la CON y cambia el modificador, los PG máximos se ajustan (§4.4).
   - El DM ve en la ficha del personaje si la mejora está pendiente o cómo se usó, y puede marcarla como **resuelta a mano** con una nota, por ejemplo si el jugador eligió una dote (§4.3).
3. **Historial de subidas** en la edición del personaje: fecha, nivel, PG ganados y la mejora.

**No entra:**

- Multiclase y niveles 8–20 para jugadores (`v2-historias.md` §2).
- Catálogo de dotes (§7.3).
- Que el jugador elija o prepare hechizos al subir (los sigue asignando el DM).
- Calcular solo el máximo de los recursos de clase (D-15): se muestra la sugerencia, no se aplica.
- Bajar de nivel o deshacer una subida desde la app (ver §4.6).
- Historial o mejoras pendientes retroactivas para los personajes que ya existen: el historial empieza con la primera subida hecha con este botón.

---

## 3. Esquema previsto (no definitivo)

Una tabla nueva, sin tocar las existentes. Migración **no destructiva**.

```prisma
model CharacterLevelUp {
  id                String   @id @default(uuid())
  templateId        String
  fromLevel         Int
  toLevel           Int
  hpGained          Int
  // Mejora de característica que dio este nivel (null = el nivel no da mejora)
  improvement       ImprovementStatus?   // PENDING · APPLIED · RESOLVED_BY_DM
  improvementChoice Json?                // ej. {"str": 2} o {"dex": 1, "con": 1}
  improvementNote   String?              // nota del DM al resolver a mano
  improvementAt     DateTime?
  createdAt         DateTime @default(now())
  template CharacterTemplate @relation(..., onDelete: Cascade)
}
```

La subida se guarda condicionada al nivel de origen (`updateMany ... where level = N`): si dos pestañas suben a la vez, la segunda falla con un aviso en vez de saltar dos niveles.

---

## 4. Decisiones que necesito antes de programar

| # | Pregunta | Opciones | Recomendación |
|---|---|---|---|
| 4.1 | PG al subir de nivel | El DM escribe los PG ganados, con el promedio precargado · la app suma el promedio sola · el jugador tira y el DM escribe | **El DM escribe los PG ganados, con el promedio precargado.** Respeta D-14 (la app no tira) y sirve tanto a mesas que usan el promedio como a las que tiran |
| 4.2 | Espacios de conjuro al subir | Aplicarlos en la misma subida · dejar el botón de C6 aparte | **En la misma subida**, con el mismo plan de C6 en el resumen. Guerrero y Pícaro: la casilla de tercio de lanzador aparece en el resumen |
| 4.3 | Mejora que el jugador no quiere usar en características (eligió una dote) | El DM la marca «resuelta a mano» con una nota · no se contempla | **«Resuelta a mano» con nota.** Respeta §7.3 (sin catálogo de dotes); el DM carga la dote como rasgo, como hoy |
| 4.4 | Si la mejora sube el modificador de CON | La app suma solos los PG máximos (nivel × diferencia) · avisa al DM | **Los suma sola** y lo anota en el historial. Es una regla fija, sin nada que elegir |
| 4.5 | Recordatorios en el resumen (subclase en nivel 3, recursos con máximo sugerido distinto) | Mostrarlos sin aplicar · no mostrarlos | **Mostrarlos sin aplicar.** El DM decide (D-15) |
| 4.6 | El campo «Nivel» del formulario de edición | Dejarlo editable para correcciones, sin historial · bloquearlo para jugadores y sumar «deshacer última subida» | **Dejarlo editable para correcciones**, con un texto que indique usar «Subir de nivel». Deshacer una subida obliga a revertir espacios, PG y mejora: es más código y más riesgo para un caso raro |

---

## 5. Datos de reglas **[regla]** (confirmados por Gonzalo contra el PHB 2024, 2026-12-28)

| Dato | PHB 2024 |
|---|---|
| Niveles con mejora de característica (dentro del tope 7) | Nivel 4 para todas las clases, incluido el Artífice; nivel 6 adicional solo para el Guerrero. Ninguna otra hasta el 7 |
| Mejora | +2 a una característica o +1 a dos, con un máximo de 20 |
| PG por nivel (promedio fijo) | d6 → 4, d8 → 5, d10 → 6, d12 → 7, más el modificador de CON; mínimo 1 por nivel |
| CON que sube | Los PG máximos suben 1 por nivel por cada punto de modificador ganado |
| Subclase | Todas las clases la eligen en el nivel 3, incluido el Artífice |

---

## 6. Tramos

| Tramo | Contenido | Historias | Tamaño |
|---|---|---|---|
| **D1. Subir de nivel** | Migración; dominio (plan de subida: competencia, dados, PG sugeridos, mejora sí/no, espacios, recordatorios) con tests; pantalla de resumen desde la lista de personajes; acción con guard de DM en una transacción; historial en la edición | H14 | M |
| **D2. Mejora del jugador** | Aviso y formulario en la ficha del jugador (guard de dueño); regla de +2/+1+1 con tope 20 y ajuste de PG por CON, con tests; estado de la mejora y «resuelta a mano» del lado del DM | H5 | S–M |

Cada tramo en su PR. La migración de D1 se aplica en desarrollo, se verifica, y en producción solo con confirmación en el momento.

---

## 7. Riesgos

- **Los dos PJ de nivel 8 en producción (7.2):** el botón no aparece por encima del tope; el formulario sigue permitiendo editarlos o bajarlos, como hoy.
- **Personajes ya subidos a mano:** quedan sin historial. Si alguno tiene una mejora de nivel 4 o 6 sin aplicar, el DM la carga a mano en las características, como hasta ahora.
- **Acciones de armas y hechizos:** dependen del nivel y las características. La subida y la mejora tienen que recalcularlas, igual que el formulario de edición.
- **Dos subidas a la vez:** cubierto con la condición sobre el nivel de origen (§3).

---

## 8. Tramo D1: lo hecho

| Parte | Qué quedó |
|---|---|
| Esquema | Enum `ImprovementStatus` y tabla `CharacterLevelUp`. Migración `20261228120000_add_character_level_ups`: solo crea el enum y la tabla |
| Dominio | `domain/character/levelUp.ts`: PG promedio, niveles con mejora, tope, validación de PG, PG después de subir y recordatorios. 6 tests |
| Resumen | `lib/actions/internal/levelUp.ts`: arma el resumen (competencia, dados, PG sugeridos, mejora, plan de espacios de C6, recordatorios con el catálogo de recursos). Lo usan la página y la acción |
| Acción | `levelUpCharacter` (guard de DM): rechaza si el nivel de la base no es el que mostraba el resumen; recalcula el resumen; guarda nivel, PG, historial y espacios en una transacción condicionada al nivel; después recalcula las acciones de armas y hechizos |
| Pantallas | Enlace «Nv. N ↑» en la tarjeta de cada jugador por debajo de 7; página `subir-nivel` con el resumen y la casilla de tercio de lanzador; en la edición, el historial «Subidas de nivel» y el texto junto al campo «Nivel» (§4.6) |
| Hallazgo en la prueba | Una pestaña con el resumen viejo subía un nivel más en vez de fallar: la acción recalculaba desde la base sin comparar. Ahora el formulario manda el nivel de origen y la acción lo compara |

---

## 9. Tramo D2: lo hecho

Sin migración: usa las columnas de mejora que ya creó D1.

| Parte | Qué quedó |
|---|---|
| Dominio | `domain/character/improvement.ts`: validación de +2 a una o +1 a dos con tope 20, aplicar la mejora, PG por CON (nivel actual × modificador ganado) y el texto del historial. 6 tests |
| Acción del jugador | `applyAbilityImprovement` (guard de dueño, `requireTemplateOwner`): el DM de la campaña no la puede usar por el jugador. Marca la mejora como aplicada solo si sigue pendiente, y cambia las características condicionado al nivel y a los valores que se validaron: si el DM las cambió en el medio, falla con un aviso. Suma los PG por CON a los máximos y, si no está al máximo, a los actuales (igual que D1). Después recalcula las acciones de armas y hechizos |
| Acción del DM | `resolveImprovementByDm` (guard de DM): marca la mejora pendiente como resuelta a mano, con una nota obligatoria de hasta 200 caracteres |
| Pantallas | En la ficha del jugador, arriba, el aviso «Mejora de característica pendiente» con el formulario, la vista previa (puntuación, modificador y PG) y un segundo paso para confirmar. Si hay dos pendientes (Guerrero), se reparten de a una, de la más vieja a la más nueva. En la edición, el historial muestra la mejora aplicada («CON +2, +7 PV máx.») o la nota del DM, y «Resolver a mano» en las pendientes |
| Formato guardado | `improvementChoice` guarda `{ "scores": { "con": 2 }, "maxHpChange": 7 }`, no solo las puntuaciones como decía el boceto de §3, para que el historial muestre los PG que sumó la CON (§4.4) |
