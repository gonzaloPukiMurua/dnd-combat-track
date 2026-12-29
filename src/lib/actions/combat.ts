"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { generateJoinCode } from "@/lib/utils/combat";
import {
  computeAdvanceTurn,
  computeCurrentActor,
  computeTurnOrder,
  relocateCurrentActor,
} from "@/domain/combat/rules";
import { proficiencyForLevel } from "@/domain/character/rules";
import { hitDiceLabel } from "@/domain/character/progression";
import {
  requireCampaignDmAction,
  requireCombatDm,
  UnauthorizedError,
} from "@/lib/auth/action-guards";
import { createCombatRecord } from "@/lib/actions/internal/combat-records";
import { getCombatDetail } from "@/lib/actions/queries/combat";
import { mapCombatDetail, type MappedCombat } from "@/lib/actions/mappers/combat";

// T15 — estado del combate tal como está en la base, para que la cola de cambios
// de la pantalla del DM (useCombatMutation) la iguale al vaciarse. Solo el DM:
// es el único que usa esa pantalla. Devuelve lo mismo que hidrata la página.
export async function getCombatState(
  combatId: string
): Promise<{ ok: true; combat: MappedCombat } | { ok: false; error: string }> {
  try {
    await requireCombatDm(combatId);
    const row = await getCombatDetail(combatId);
    if (!row) return { ok: false, error: "El combate ya no existe." };
    return { ok: true, combat: mapCombatDetail(row) };
  } catch (err) {
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    console.error("[getCombatState]", err);
    return { ok: false, error: "No se pudo leer el combate." };
  }
}

// T17: createCombatRecord vive en lib/actions/internal/combat-records.ts. Exportada
// desde este archivo "use server" era una Server Action sin guard (cualquiera podía
// crear un combate en cualquier campaña). Las consultas getActiveCombat,
// getCombatById y getCombatByJoinCode se borraron: no las usaba nadie.

// D-5 (T11): la competencia del participante sale del nivel, no de la columna
// de la plantilla. A-H1: los dados de golpe se muestran si la plantilla tiene clase.
function derivedParticipantStats(t: { level: number; characterClass: Parameters<typeof hitDiceLabel>[0] | null }) {
  return {
    proficiencyBonus: proficiencyForLevel(t.level),
    hitDice:          t.characterClass ? hitDiceLabel(t.characterClass, t.level) : null,
  };
}

// ─── E5 — "Start combat with this group" ─────────────────────────────────────
// Creates a Combat scoped to the group's own campaign (reusing
// createCombatRecord — same rule as D14a's createCombat, not duplicated),
// copies the group's members in as participants via addParticipantsFromGroup
// (already copies real stats, not defaults — D15), then redirects to setup.
// DM-only is enforced by the caller (src/app/groups/[id]/start-combat/route.ts),
// same pattern as D14a's route.

export async function startCombatFromGroup(groupId: string) {
  const group = await prisma.group.findUnique({ where: { id: groupId } });
  if (!group) throw new Error("Grupo no encontrado");

  await requireCampaignDmAction(group.campaignId);

  const combat = await createCombatRecord(group.campaignId);

  const formData = new FormData();
  formData.set("combatId", combat.id);
  formData.set("groupId", groupId);
  await addParticipantsFromGroup(formData);

  redirect(`/combat/${combat.id}/setup`);
}

// ─── Add participant ────────────────────────────────────────────────────────
// Used both from /setup (pre-combat — initiative 0 is fine, startCombat rolls
// it) and from AddParticipantMidCombat while ACTIVE. New rows are created at
// initiative 0 and turnOrder = end-of-list (never 0 — a turnOrder collision
// with the participant going first would corrupt the current-actor lookup
// before setParticipantInitiative even runs). On /setup that turnOrder is
// cosmetic (startCombat recomputes); mid-combat the caller follows up with
// setParticipantInitiative (S2-9) to slot the newcomer in properly. Returns
// the created participant ids for that follow-up call.

export async function addParticipant(formData: FormData): Promise<string[]> {
  const combatId         = formData.get("combatId")?.toString();
  const templateId       = formData.get("templateId")?.toString() || undefined;
  const monsterTemplateId = formData.get("monsterTemplateId")?.toString() || undefined;
  const quantity         = Number(formData.get("quantity") ?? 1);

  if (!combatId) throw new Error("Falta el combate");
  // Exactly one source — a campaign CharacterTemplate or a global monster.
  if (templateId && monsterTemplateId)
    throw new Error("Elegí un personaje o un monstruo, no los dos");
  if (!templateId && !monsterTemplateId)
    throw new Error("Falta elegir un personaje o un monstruo");

  await requireCombatDm(combatId);

  const combat = await prisma.combat.findUnique({ where: { id: combatId } });
  if (!combat) throw new Error("Combate no encontrado");
  if (combat.status === "FINISHED") throw new Error("No se pueden agregar participantes a un combate terminado");

  // total count → a non-colliding turnOrder base (never 0, see the header note)
  const totalExisting = await prisma.combatParticipant.count({ where: { combatId } });

  let rows: Prisma.CombatParticipantUncheckedCreateInput[];

  if (monsterTemplateId) {
    // Global roster — no campaignId check, it has no campaign
    // (spec-tecnico-etapa-3-monstruos.md §2/§3).
    const monster = await prisma.monsterTemplate.findUnique({ where: { id: monsterTemplateId } });
    if (!monster) throw new Error("Monstruo no encontrado");

    const existing = await prisma.combatParticipant.count({ where: { combatId, monsterTemplateId } });

    rows = Array.from({ length: quantity }, (_, i) => {
      const suffix = quantity > 1 || existing > 0 ? ` #${existing + i + 1}` : "";
      return {
        combatId,
        templateId:       null,
        monsterTemplateId: monster.id,
        displayName:      `${monster.name}${suffix}`,
        maxHp:            monster.maxHp,
        currentHp:        monster.maxHp, // MonsterTemplate has no currentHp — always full
        tempHp:           0,
        baseAc:           monster.baseAc,
        speed:            monster.speed,
        // level / proficiencyBonus / str..cha deliberately omitted — MonsterTemplate
        // doesn't carry them, so they fall through to the model @default(...)
        // (etapa-3-monstruos.md §4). initiativeBonus is read live from
        // monsterTemplate by startCombat / setParticipantInitiative.
        initiative:  0,
        turnOrder:   totalExisting + i,
        acModifiers: [],
        conditions:  [],
        isConscious: true,
      };
    });
  } else {
    if (!templateId) throw new Error("Falta el personaje"); // unreachable — narrows the type
    const template = await prisma.characterTemplate.findUnique({ where: { id: templateId } });
    if (!template) throw new Error("Personaje no encontrado");
    if (template.campaignId !== combat.campaignId) throw new Error("El personaje es de otra campaña");

    const existing = await prisma.combatParticipant.count({ where: { combatId, templateId } });

    rows = Array.from({ length: quantity }, (_, i) => {
      const suffix = quantity > 1 || existing > 0 ? ` #${existing + i + 1}` : "";
      return {
        combatId,
        templateId,
        displayName:      `${template.name}${suffix}`,
        maxHp:            template.maxHp,
        currentHp:        template.currentHp ?? template.maxHp,
        tempHp:           template.tempHp, // A-H2: se arrastran entre combates
        baseAc:           template.baseAc,
        level:            template.level,
        ...derivedParticipantStats(template),
        str:              template.str,
        dex:              template.dex,
        con:              template.con,
        int:              template.int,
        wis:              template.wis,
        cha:              template.cha,
        initiative:  0,
        turnOrder:   totalExisting + i,
        acModifiers: [],
        // D-2: se arrastran las condiciones guardadas al cerrar el último combate.
        conditions:  template.conditions as Prisma.InputJsonValue,
        exhaustionLevel: template.exhaustionLevel,
        // Un personaje que cerró a 0 PV empieza caído, no consciente.
        isConscious: (template.currentHp ?? template.maxHp) > 0,
      };
    });
  }

  // create-per-row (not createMany) so we can hand the ids back to the
  // mid-combat caller — createMany doesn't return the created records.
  const created = await prisma.$transaction(
    rows.map((d) => prisma.combatParticipant.create({ data: d, select: { id: true } }))
  );

  revalidatePath(`/combat/${combatId}/setup`);
  return created.map((c) => c.id);
}

// ─── Remove participant from SETUP combat ────────────────────────────────────

export async function removeParticipant(participantId: string, combatId: string) {
  await requireCombatDm(combatId);

  const combat = await prisma.combat.findUnique({ where: { id: combatId } });
  if (combat?.status === "FINISHED") throw new Error("No se puede modificar un combate terminado");

  // The participant id comes from the client alongside combatId — make sure
  // it actually belongs to this (already authorized) combat before deleting.
  const participant = await prisma.combatParticipant.findUnique({
    where:  { id: participantId },
    select: { combatId: true },
  });
  if (!participant || participant.combatId !== combatId) {
    throw new Error("El participante no está en este combate");
  }

  await prisma.combatParticipant.delete({ where: { id: participantId } });

  revalidatePath(`/combat/${combatId}/setup`);
}

// ─── Roll initiative and start combat ────────────────────────────────────────
//
// Accepts a map of { participantId → dieRoll } from the form.
// We add the template's initiativeBonus server-side so it can't be tampered with.
// Then we sort, assign turnOrder, and flip status to ACTIVE.

export async function startCombat(formData: FormData) {
  const combatId = formData.get("combatId")?.toString();
  if (!combatId) throw new Error("Falta el combate");

  await requireCombatDm(combatId);

  const combat = await prisma.combat.findUnique({
    where: { id: combatId },
    include: {
      participants: { include: { template: true, monsterTemplate: true } },
    },
  });

  if (!combat)                    throw new Error("Combate no encontrado");
  if (combat.status !== "SETUP")  throw new Error("El combate ya empezó");
  if (combat.participants.length === 0) throw new Error("Agregá al menos un participante antes de empezar");

  // Read each die roll from formData — field names are "roll_<participantId>".
  // The initiative bonus comes from whichever template backs the participant:
  // a campaign CharacterTemplate, or a global MonsterTemplate (etapa-3-
  // monstruos.md §5 — monsters aren't a CharacterTemplate).
  const initiativeBonusOf = (p: (typeof combat.participants)[number]) =>
    p.template?.initiativeBonus ?? p.monsterTemplate?.initiativeBonus ?? 0;

  const withInitiative = combat.participants.map((p) => ({
    id:              p.id,
    initiative:      Number(formData.get(`roll_${p.id}`) ?? 0) + initiativeBonusOf(p),
    initiativeBonus: initiativeBonusOf(p),
  }));

  // Turn order via the shared rule (initiative desc, ties by initiativeBonus) —
  // same function setParticipantInitiative uses for late edits.
  const orderById = new Map(
    computeTurnOrder(withInitiative).map((t) => [t.id, t.turnOrder])
  );

  // Persist initiative values and turn order in a transaction
  await prisma.$transaction([
    // Update each participant
    ...withInitiative.map((p) =>
      prisma.combatParticipant.update({
        where: { id: p.id },
        data:  { initiative: p.initiative, turnOrder: orderById.get(p.id)! },
      })
    ),
    // Flip combat to ACTIVE, start at round 1, first participant's turn
    prisma.combat.update({
      where: { id: combatId },
      data:  { 
        status: "ACTIVE", 
        round: 1, 
        currentTurnIndex: 0,
        joinCode:         generateJoinCode(), 
      },
    }),
  ]);

  redirect(`/combat/${combatId}`);
}

// ─── S2-9 — set / correct a participant's initiative during ACTIVE combat ────
//
// The d20-roll inputs only live on /setup, so anyone added (or mistyped) after
// combat started was stuck at initiative 0 with no way to fix it. This sets a
// raw initiative for one participant and then recomputes turnOrder for the
// WHOLE combat from scratch via computeTurnOrder (same criterion as
// startCombat) — never a local insert/shift. currentTurnIndex is relocated to
// keep pointing at whoever is actually acting, like reorderParticipants does.

export async function setParticipantInitiative(
  participantId: string,
  initiative: number
): Promise<{ ok: boolean; error?: string }> {
  try {
    if (!Number.isInteger(initiative)) {
      return { ok: false, error: "La iniciativa tiene que ser un número entero" };
    }

    const participant = await prisma.combatParticipant.findUnique({
      where:  { id: participantId },
      select: { combatId: true },
    });
    if (!participant) return { ok: false, error: "Participante no encontrado" };

    await requireCombatDm(participant.combatId);

    const combat = await prisma.combat.findUnique({
      where:   { id: participant.combatId },
      include: {
        participants: {
          include: {
            template:        { select: { initiativeBonus: true } },
            monsterTemplate: { select: { initiativeBonus: true } },
          },
        },
      },
    });
    if (!combat) return { ok: false, error: "Combate no encontrado" };
    if (combat.status !== "ACTIVE") {
      return { ok: false, error: "La iniciativa solo se cambia con el combate en curso" };
    }

    // Who is acting right now — resolved before the reshuffle so the turn
    // index can follow them into the new order rather than a stale slot.
    const currentActorId = computeCurrentActor(
      combat.participants.map((p) => ({
        id:                p.id,
        turnOrder:         p.turnOrder,
        deathSaveFailures: p.deathSaveFailures,
      })),
      combat.currentTurnIndex
    )?.id ?? null;

    const order = computeTurnOrder(
      combat.participants.map((p) => ({
        id:              p.id,
        initiative:      p.id === participantId ? initiative : p.initiative,
        initiativeBonus: p.template?.initiativeBonus ?? p.monsterTemplate?.initiativeBonus ?? 0, // see startCombat
      }))
    );
    const orderById = new Map(order.map((t) => [t.id, t.turnOrder]));

    const currentTurnIndex = relocateCurrentActor(
      combat.participants.map((p) => ({
        id:                p.id,
        turnOrder:         orderById.get(p.id)!,
        deathSaveFailures: p.deathSaveFailures,
      })),
      currentActorId,
      combat.currentTurnIndex
    );

    await prisma.$transaction([
      ...order.map((t) =>
        prisma.combatParticipant.update({
          where: { id: t.id },
          data:
            t.id === participantId
              ? { turnOrder: t.turnOrder, initiative }
              : { turnOrder: t.turnOrder },
        })
      ),
      prisma.combat.update({
        where: { id: participant.combatId },
        data:  { currentTurnIndex },
      }),
    ]);

    // T14: sin revalidatePath. La pantalla del DM usa el store, que se resincroniza
    // con getCombatState (T15); la del jugador se arma de nuevo al recargar.
    return { ok: true };
  } catch (err) {
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    console.error("[setParticipantInitiative]", err);
    return { ok: false, error: "No se pudo cambiar la iniciativa. Probá de nuevo." };
  }
}

// ─── Advance to next turn ────────────────────────────────────────────────────

export async function advanceTurn(combatId: string) {
  try {
    await requireCombatDm(combatId);

    const combat = await prisma.combat.findUnique({
      where: { id: combatId },
      include: {
        participants: {
          // Keep unconscious participants in initiative
          where: {
            deathSaveFailures: {
              lt: 3,
            },
          },
          orderBy: {
            turnOrder: "asc",
          },
        },
      },
    });

    if (!combat) {
      return {
        ok: false,
        error: "Combate no encontrado",
      };
    }

    if (combat.status !== "ACTIVE") {
      return {
        ok: false,
        error: "El combate no está en curso",
      };
    }

    const advance = computeAdvanceTurn(combat.participants, combat.currentTurnIndex, combat.round);

    if (!advance || !advance.nextActorId) {
      return { ok: false, error: "No quedan participantes activos" };
    }

    const { nextIndex, nextRound, nextActorId } = advance;

    // Atomic transaction
    await prisma.$transaction([
      prisma.combat.update({
        where: {
          id: combatId,
        },
        data: {
          currentTurnIndex: nextIndex,
          round: nextRound,
        },
      }),

      // Reset ONLY next actor actions
      prisma.combatParticipant.update({
        where: {
          id: nextActorId,
        },
        data: {
          actionUsed: false,
          bonusUsed: false,
          reactionUsed: false,
        },
      }),
    ]);

    return {
      ok: true,
    };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return { ok: false, error: error.message };
    }

    console.error("advanceTurn failed", error);

    return {
      ok: false,
      error: "No se pudo pasar el turno. Probá de nuevo.",
    };
  }
}

// ─── End combat ──────────────────────────────────────────────────────────────

// D-2: al cerrar, el estado de cada personaje (PV y condiciones) se escribe en su
// plantilla dentro de la MISMA transacción que cierra el combate. Si algo falla,
// no queda un combate cerrado con los PV perdidos (auditoría, hallazgo T3).
// Los monstruos no tienen plantilla mutable: se omiten.
export async function endCombat(
  combatId: string,
  campaignId: string,
  options: { saveState?: boolean } = {}
) {
  const { campaignId: ownerCampaignId } = await requireCombatDm(combatId);
  if (campaignId !== ownerCampaignId) throw new UnauthorizedError();

  const ops: Prisma.PrismaPromise<unknown>[] = [
    prisma.combat.update({
      where: { id: combatId },
      data:  { status: "FINISHED" },
    }),
  ];

  if (options.saveState) {
    const participants = await prisma.combatParticipant.findMany({ where: { combatId } });
    for (const p of participants) {
      if (!p.templateId) continue;
      ops.push(
        prisma.characterTemplate.update({
          where: { id: p.templateId },
          data:  {
            currentHp:       p.currentHp,
            conditions:      p.conditions as Prisma.InputJsonValue,
            exhaustionLevel: p.exhaustionLevel,
            tempHp:          p.tempHp, // A-H2: los PG temporales duran hasta el descanso largo
          },
        })
      );
    }
  }

  await prisma.$transaction(ops);

  // Combat is scoped to its campaign (D14/D11) — the DM lands back on that
  // campaign's hub, not the old global /combat list.
  revalidatePath(`/campaigns/${campaignId}`);

  // Fase B5 (D-18): si el combate salió de un bloque de combate, el DM vuelve
  // a la pantalla de juego de esa aventura, lista para avanzar.
  const visit = await prisma.adventureVisit.findFirst({ where: { combatId }, select: { adventureId: true } });
  if (visit) {
    const playPath = `/campaigns/${campaignId}/aventuras/${visit.adventureId}/juego`;
    revalidatePath(playPath);
    redirect(playPath);
  }

  redirect(`/campaigns/${campaignId}`);
}

export async function addParticipantsFromGroup(formData: FormData) {
  const combatId = formData.get("combatId")?.toString();
  const groupId  = formData.get("groupId")?.toString();

  if (!combatId || !groupId) throw new Error("Faltan datos obligatorios");

  await requireCombatDm(combatId);

  const [combat, group] = await Promise.all([
    prisma.combat.findUnique({ where: { id: combatId } }),
    prisma.group.findUnique({
      where:   { id: groupId },
      include: { members: { include: { template: true } } },
    }),
  ]);

  if (!combat) throw new Error("Combate no encontrado");
  if (!group)  throw new Error("Grupo no encontrado");
  if (group.campaignId !== combat.campaignId) throw new Error("El grupo es de otra campaña");
  if (combat.status === "FINISHED") throw new Error("El combate ya empezó");

  // For each member, create quantity participants
  const data = group.members.flatMap((m) => {
    // Count existing to generate correct suffix numbers
    return Array.from({ length: m.quantity }, (_, i) => ({
      combatId,
      templateId:  m.templateId,
      displayName: m.quantity > 1
        ? `${m.template.name} #${i + 1}`
        : m.template.name,
      maxHp:            m.template.maxHp,
      currentHp:        m.template.currentHp ?? m.template.maxHp,
      tempHp:           m.template.tempHp, // A-H2
      baseAc:           m.template.baseAc,
      level:            m.template.level,
      ...derivedParticipantStats(m.template),
      str:              m.template.str,
      dex:              m.template.dex,
      con:              m.template.con,
      int:              m.template.int,
      wis:              m.template.wis,
      cha:              m.template.cha,
      initiative:  0,
      turnOrder:   0,
      acModifiers: [],
      // D-2: condiciones guardadas (ver addParticipant).
      conditions:  m.template.conditions as Prisma.InputJsonValue,
      exhaustionLevel: m.template.exhaustionLevel,
      isConscious: (m.template.currentHp ?? m.template.maxHp) > 0,
    }));
  });

  await prisma.combatParticipant.createMany({ data });

  revalidatePath(`/combat/${combatId}/setup`);
}