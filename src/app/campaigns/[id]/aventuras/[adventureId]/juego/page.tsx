import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCampaignDm } from "@/lib/auth/guards";
import { getAdventureForPlay, getRollCandidates } from "@/lib/actions/queries/adventures";
import { BLOCK_KIND_LABELS, parseClues, STATUS_LABELS } from "@/domain/adventure/structure";
import { AutoRefresh } from "@/components/ui/AutoRefresh";
import { rollSummary } from "@/domain/adventure/rolls";
import { openCombatError } from "@/domain/adventure/flow";
import { AdvanceControls, CreateCombatButton, StatusControls } from "../../PlayControls";
import { CheckRollForm, ClueControls, DeductionForm, FatigueForm, type CheckOption } from "../../RollControls";

// Fase B, tramo B2 (H11, H12 en parte) — la aventura en juego para el DM:
// estado, presentes (se actualiza sola cada ~10 s) y el bloque actual completo.
// B3: avanzar al siguiente e historial de bloques recorridos. B4: tiradas de
// las pruebas, deducción, pistas y fatiga, con sus intentos en el historial.
// B5: el bloque de combate crea su combate (D-18); mientras siga abierto no se
// avanza ni se termina (§4.10).

const ABILITY_LABELS: Record<string, string> = {
  str: "Fuerza", dex: "Destreza", con: "Constitución", int: "Inteligencia", wis: "Sabiduría", cha: "Carisma",
};

const card = "flex flex-col gap-2 rounded-gothic-sm bg-gothic-surface-low p-4 ring-1 ring-gothic-outline-variant";
const heading = "text-xs uppercase tracking-widest text-gothic-on-surface-variant";

function checkLabel(c: { kind: string; skill: string | null; ability: string | null }): string {
  return c.kind === "SKILL" ? c.skill ?? "Prueba" : `Salvación de ${ABILITY_LABELS[c.ability ?? ""] ?? c.ability}`;
}

type AttemptRow = {
  id: string; kind: "CHECK" | "DEDUCTION" | "FATIGUE"; roll: number | null; bonus: number | null; total: number | null; dc: number | null;
  success: boolean; note: string | null; template: { name: string }; check: { kind: string; skill: string | null; ability: string | null } | null;
};

/** Una línea del historial por intento (B4). */
function attemptText(a: AttemptRow): string {
  if (a.kind === "DEDUCTION") {
    return `Deducción · ${a.template.name}: ${a.success ? "correcta" : "incorrecta"}${a.note ? ` («${a.note}»)` : ""}`;
  }
  const what = a.kind === "FATIGUE" ? "Fatiga (CON)" : a.check ? checkLabel(a.check) : "Prueba (borrada)";
  const result = a.kind === "FATIGUE" ? (a.success ? "supera" : `falla · ${a.note ?? "sube el agotamiento"}`) : a.success ? "supera" : "no supera";
  return `${what} · ${a.template.name}: ${rollSummary(a)} · ${result}`;
}

function TextBlock({ label, text }: { label: string; text: string | null }) {
  if (!text?.trim()) return null;
  return (
    <div className="flex flex-col gap-1">
      <span className={heading}>{label}</span>
      <p className="whitespace-pre-line text-sm text-gothic-on-surface">{text}</p>
    </div>
  );
}

export default async function AdventurePlayPage({ params }: { params: Promise<{ id: string; adventureId: string }> }) {
  const { id: campaignId, adventureId } = await params;
  await requireCampaignDm(campaignId);
  const adventure = await getAdventureForPlay(adventureId);
  if (!adventure || adventure.campaignId !== campaignId) notFound();

  const editorPath = `/campaigns/${campaignId}/aventuras/${adventureId}`;
  const inPlay = adventure.status === "PENDING" || adventure.status === "ACTIVE";
  const presentIds = new Set(adventure.presences.map((p) => p.template.id));
  const absent = adventure.players.filter((p) => !presentIds.has(p.id));
  const block = adventure.status === "ACTIVE" ? adventure.currentBlock : null;
  const clues = block ? parseClues(block.clues) : [];
  const revealed = adventure.visits.at(-1)?.revealedClues ?? 0;
  const blockCombat = adventure.status === "ACTIVE" ? adventure.visits.at(-1)?.combat ?? null : null;
  const combatBlocked = openCombatError(blockCombat?.status);
  const presentList = [...presentIds];
  const candidates = adventure.status === "ACTIVE" ? await getRollCandidates(campaignId) : [];
  const checkOptions: CheckOption[] = (block?.checks ?? []).map((c) => ({ id: c.id, label: checkLabel(c), dc: c.dc, kind: c.kind, skill: c.skill, ability: c.ability }));
  const timeFormat = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });

  return (
    <div className="flex flex-col gap-6">
      {inPlay && <AutoRefresh />}

      <div className="flex flex-col gap-1">
        <Link href={editorPath} className="text-sm text-gothic-on-surface-variant transition-colors hover:text-gothic-primary">
          {adventure.status === "FINISHED" ? "← Ver los bloques" : "← Editar la aventura"}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-gothic-headline text-gothic-headline-sm text-gothic-primary">{adventure.title}</h1>
          <span className="rounded-gothic-sm bg-gothic-surface-high px-2 py-0.5 text-[10px] uppercase tracking-widest text-gothic-on-surface-variant">
            {STATUS_LABELS[adventure.status]}
          </span>
        </div>
        {adventure.status === "PENDING" && (
          <p className="text-sm text-gothic-on-surface-variant">
            Los jugadores ya la ven en su campaña y pueden marcar «Estoy presente». Activala cuando arranque la sesión.
          </p>
        )}
        {adventure.status === "DRAFT" && (
          <p className="text-sm text-gothic-on-surface-variant">Está en borrador: publicala desde el editor para jugarla.</p>
        )}
        {adventure.status === "FINISHED" && <p className="text-sm text-gothic-on-surface-variant">La aventura terminó.</p>}
      </div>

      {inPlay && <StatusControls campaignId={campaignId} adventureId={adventureId} status={adventure.status} />}

      {inPlay && (
        <section aria-label="Presentes" className={card}>
          <span className={heading}>Presentes ({adventure.presences.length})</span>
          {adventure.presences.length === 0 ? (
            <p className="text-sm text-gothic-on-surface-variant">Nadie marcó «Estoy presente» todavía.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {adventure.presences.map((p) => (
                <li key={p.id} className="text-sm text-gothic-on-surface">
                  {p.template.name}
                  {p.template.owner?.name && <span className="text-gothic-on-surface-variant"> · {p.template.owner.name}</span>}
                </li>
              ))}
            </ul>
          )}
          {absent.length > 0 && (
            <p className="text-xs text-gothic-on-surface-variant">Sin marcar: {absent.map((p) => p.name).join(", ")}</p>
          )}
        </section>
      )}

      {block && (
        <section aria-label="Bloque actual" className={card}>
          <div className="flex flex-wrap items-center gap-2">
            <span className={heading}>Bloque actual · {BLOCK_KIND_LABELS[block.kind]}</span>
          </div>
          <h2 className="font-gothic-headline text-lg text-gothic-primary">{block.title}</h2>
          <TextBlock label="Escenario y sucesos (lo ven los jugadores)" text={block.scene} />

          {clues.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className={heading}>Pistas ({revealed} de {clues.length} reveladas)</span>
              <ol className="flex list-decimal flex-col gap-1 pl-5">
                {clues.map((c, i) => (
                  <li key={i} className={`text-sm ${i < revealed ? "text-gothic-on-surface" : "text-gothic-on-surface-variant"}`}>
                    {c}{i < revealed ? " · revelada" : ""}
                  </li>
                ))}
              </ol>
              <ClueControls adventureId={adventure.id} revealed={revealed} count={clues.length} />
            </div>
          )}

          {block.checks.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className={heading}>Pruebas</span>
              <ul className="flex flex-col gap-1">
                {block.checks.map((c) => (
                  <li key={c.id} className="text-sm text-gothic-on-surface">
                    {checkLabel(c)} · CD {c.dc}
                  </li>
                ))}
              </ul>
              {candidates.length > 0 && (
                <CheckRollForm adventureId={adventure.id} checks={checkOptions} candidates={candidates} presentIds={presentList} />
              )}
            </div>
          )}

          {block.kind === "DEDUCTION" && <TextBlock label="Respuesta esperada" text={block.expectedAnswer} />}
          {block.kind === "DEDUCTION" && candidates.length > 0 && (
            <DeductionForm adventureId={adventure.id} candidates={candidates} presentIds={presentList} />
          )}

          {block.enemies.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className={heading}>Enemigos</span>
              <ul className="flex flex-col gap-1">
                {block.enemies.map((e) => (
                  <li key={e.id} className="text-sm text-gothic-on-surface">
                    {e.quantity} × {e.monsterTemplate?.name ?? e.template?.name ?? "—"}{e.optional ? " (opcional)" : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {block.kind === "COMBAT" && (
            <div className="flex flex-col gap-2 rounded-gothic-sm bg-gothic-surface p-3 ring-1 ring-gothic-outline-variant">
              <span className={heading}>Combate del bloque</span>
              {!blockCombat ? (
                <>
                  <p className="text-sm text-gothic-on-surface-variant">Este bloque todavía no tiene combate.</p>
                  <CreateCombatButton adventureId={adventure.id} />
                </>
              ) : blockCombat.status === "FINISHED" ? (
                <p className="text-sm text-gothic-on-surface">Combate terminado. Ya pueden seguir.</p>
              ) : (
                <>
                  <p className="text-sm text-gothic-on-surface">
                    {blockCombat.status === "SETUP"
                      ? "Combate en preparación con los enemigos no opcionales. Sumá a los personajes y las iniciativas."
                      : "Combate en curso."}
                    {" "}Los opcionales aparecen como sugerencia al agregar participantes.
                  </p>
                  <Link
                    href={blockCombat.status === "SETUP" ? `/combat/${blockCombat.id}/setup` : `/combat/${blockCombat.id}`}
                    className="self-start rounded-gothic-sm bg-gothic-primary px-4 py-2 text-sm font-semibold text-gothic-on-primary transition-colors hover:bg-gothic-brass-bright"
                  >
                    {blockCombat.status === "SETUP" ? "Preparar el combate →" : "Ir al combate →"}
                  </Link>
                </>
              )}
            </div>
          )}

          <TextBlock label="Consecuencias" text={block.consequences} />
          <TextBlock label="Recompensas" text={block.rewards} />

          <div className="flex flex-col gap-2 border-t border-gothic-outline-variant/40 pt-3">
            <span className={heading}>Siguiente</span>
            <AdvanceControls adventureId={adventure.id} nextBlocks={block.nextLinks.map((l) => l.to)} blockedReason={combatBlocked} />
          </div>
        </section>
      )}

      {adventure.status === "ACTIVE" && candidates.length > 0 && (
        <section aria-label="Fatiga" className={card}>
          <span className={heading}>Fatiga</span>
          <FatigueForm adventureId={adventure.id} candidates={candidates} presentIds={presentList} />
        </section>
      )}

      {adventure.visits.length > 0 && (
        <section aria-label="Recorrido" className={card}>
          <span className={heading}>Recorrido ({adventure.visits.length} {adventure.visits.length === 1 ? "bloque" : "bloques"})</span>
          <ol className="flex flex-col gap-1">
            {adventure.visits.map((v, i) => {
              const isCurrent = adventure.status === "ACTIVE" && i === adventure.visits.length - 1;
              return (
                <li key={v.id} className={`text-sm ${isCurrent ? "text-gothic-primary" : "text-gothic-on-surface"}`}>
                  <span className="font-gothic-data text-xs text-gothic-on-surface-variant">{v.order}. {timeFormat.format(v.enteredAt)} · </span>
                  {v.block.title}
                  <span className="text-gothic-on-surface-variant"> · {BLOCK_KIND_LABELS[v.block.kind]}{isCurrent ? " · actual" : ""}</span>
                  {v.attempts.length > 0 && (
                    <ul className="mt-1 flex flex-col gap-0.5 border-l border-gothic-outline-variant/60 pl-3">
                      {v.attempts.map((a) => (
                        <li key={a.id} className={`text-xs ${a.success ? "text-gothic-on-surface" : "text-gothic-on-surface-variant"}`}>{attemptText(a)}</li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}
