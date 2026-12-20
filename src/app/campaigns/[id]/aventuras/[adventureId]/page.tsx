import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCampaignDm } from "@/lib/auth/guards";
import { getAdventureForDm, getEnemyOptions } from "@/lib/actions/queries/adventures";
import {
  adventureWarnings, canDeleteAdventure, canEditAdventure, STATUS_LABELS, type BlockKind,
} from "@/domain/adventure/structure";
import { AdventureHeaderForm, NewBlockForm } from "../AdventureForms";
import { BlockEditor, type EnemyOption } from "../BlockEditor";
import { StatusControls } from "../PlayControls";

// Fase B, tramo B1 (H8–H10) — editor de una aventura: título y resumen, avisos
// del recorrido, bloques con sus pruebas, enemigos y siguientes.

const TYPE_LABEL: Record<string, string> = { NPC: "PNJ", MONSTER: "Monstruo" };

export default async function AdventureEditorPage({ params }: { params: Promise<{ id: string; adventureId: string }> }) {
  const { id: campaignId, adventureId } = await params;
  await requireCampaignDm(campaignId);
  const [adventure, enemyData] = await Promise.all([getAdventureForDm(adventureId), getEnemyOptions(campaignId)]);
  // La aventura tiene que ser de esta campaña: el guard solo confirma que es DM de la campaña de la URL.
  if (!adventure || adventure.campaignId !== campaignId) notFound();

  const editable = canEditAdventure(adventure.status);
  const blocks = adventure.blocks.map((b) => ({
    id: b.id,
    title: b.title,
    kind: b.kind as BlockKind,
    scene: b.scene,
    clues: b.clues,
    consequences: b.consequences,
    rewards: b.rewards,
    expectedAnswer: b.expectedAnswer,
    checks: b.checks.map((c) => ({ kind: c.kind, skill: c.skill, ability: c.ability, dc: c.dc })),
    enemies: b.enemies.map((e) => ({
      source: (e.monsterTemplateId ? "monster" : "template") as "monster" | "template",
      id: (e.monsterTemplateId ?? e.templateId)!,
      name: e.monsterTemplate?.name ?? e.template?.name ?? "?",
      quantity: e.quantity,
      optional: e.optional,
    })),
    nextIds: b.nextLinks.map((l) => l.toId),
    visited: b._count.visits > 0,
  }));
  const warnings = adventureWarnings(
    adventure.startBlockId,
    blocks.map((b) => ({ id: b.id, title: b.title, kind: b.kind, nextIds: b.nextIds, enemyCount: b.enemies.filter((e) => !e.optional).length })),
  );
  const enemyOptions: EnemyOption[] = [
    ...enemyData.templates.map((t) => ({ source: "template" as const, id: t.id, label: `${t.name} · ${TYPE_LABEL[t.type] ?? t.type} de la campaña · PV ${t.maxHp} · CA ${t.baseAc}` })),
    ...enemyData.monsters.map((m) => ({ source: "monster" as const, id: m.id, label: `${m.name} · PV ${m.maxHp} · CA ${m.baseAc}` })),
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link href={`/campaigns/${campaignId}/aventuras`} className="text-sm text-gothic-on-surface-variant transition-colors hover:text-gothic-primary">
          ← Aventuras
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-gothic-headline text-gothic-headline-sm text-gothic-primary">{adventure.title}</h1>
          <span className="rounded-gothic-sm bg-gothic-surface-high px-2 py-0.5 text-[10px] uppercase tracking-widest text-gothic-on-surface-variant">
            {STATUS_LABELS[adventure.status]}
          </span>
        </div>
        {!editable && <p className="text-sm text-gothic-on-surface-variant">La aventura está terminada: se puede ver, no editar.</p>}
      </div>

      {/* B2 — publicar desde el borrador; pendiente o activa se maneja desde "En juego". */}
      {adventure.status === "DRAFT" && (
        <StatusControls campaignId={campaignId} adventureId={adventure.id} status="DRAFT" canPublish={warnings.length === 0} />
      )}
      {(adventure.status === "PENDING" || adventure.status === "ACTIVE") && (
        <Link
          href={`/campaigns/${campaignId}/aventuras/${adventure.id}/juego`}
          className="self-start rounded-gothic-sm bg-gothic-primary px-4 py-2 text-sm font-semibold text-gothic-on-primary transition-colors hover:bg-gothic-brass-bright"
        >
          {adventure.status === "ACTIVE" ? "Conducir la aventura →" : "Presentes y activar →"}
        </Link>
      )}

      <AdventureHeaderForm
        campaignId={campaignId}
        adventureId={adventure.id}
        title={adventure.title}
        summary={adventure.summary}
        editable={editable}
        deletable={canDeleteAdventure(adventure.status)}
      />

      {warnings.length > 0 && (
        <section aria-label="Avisos del recorrido" className="flex flex-col gap-1 rounded-gothic-sm bg-gothic-brass-bright/10 p-3 ring-1 ring-gothic-brass-bright/40">
          <span className="text-[10px] uppercase tracking-widest text-gothic-brass-bright">Para poder jugarla</span>
          {warnings.map((w) => <p key={w} className="text-sm text-gothic-on-surface">{w}</p>)}
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-xs uppercase tracking-widest text-gothic-on-surface-variant">Bloques</h2>
        {blocks.length === 0 ? (
          <p className="text-sm text-gothic-on-surface-variant">Todavía no hay bloques. El primero que agregues es el inicio.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {blocks.map((b) => (
              <BlockEditor
                key={b.id}
                adventureId={adventure.id}
                block={b}
                isStart={adventure.startBlockId === b.id}
                others={blocks.filter((o) => o.id !== b.id).map((o) => ({ id: o.id, title: o.title }))}
                enemyOptions={enemyOptions}
                editable={editable}
              />
            ))}
          </ul>
        )}
      </section>

      {editable && <NewBlockForm adventureId={adventure.id} />}
    </div>
  );
}
