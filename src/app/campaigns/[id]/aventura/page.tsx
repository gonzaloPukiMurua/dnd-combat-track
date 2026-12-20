import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getPlayerAdventure } from "@/lib/actions/queries/adventures";
import { BLOCK_KIND_LABELS } from "@/domain/adventure/structure";
import { AutoRefresh } from "@/components/ui/AutoRefresh";
import { PresenceButtons } from "../aventuras/PlayControls";

// Fase B, tramo B2 (H2, H11) — la aventura del día para el jugador. Usa
// getPlayerAdventure, que nunca trae CD, respuestas, consecuencias, enemigos
// ni pistas sin revelar. Se actualiza sola cada ~10 s con la pestaña visible.

const card = "flex flex-col gap-3 rounded-gothic-sm bg-gothic-surface-low p-4 ring-1 ring-gothic-outline-variant";
const heading = "text-xs uppercase tracking-widest text-gothic-on-surface-variant";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-gothic-sm bg-gothic-surface-high p-2 ring-1 ring-gothic-outline-variant">
      <span className="text-[10px] uppercase tracking-widest text-gothic-on-surface-variant">{label}</span>
      <span className="font-gothic-headline text-base text-gothic-on-surface">{value}</span>
    </div>
  );
}

export default async function PlayerAdventurePage({ params }: { params: Promise<{ id: string }> }) {
  const { id: campaignId } = await params;

  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) notFound();
  const membership = await prisma.campaignMember.findUnique({ where: { userId_campaignId: { userId, campaignId } } });
  if (!membership) notFound();

  const adventure = await getPlayerAdventure(campaignId, userId);

  return (
    <div className="flex flex-col gap-6">
      <AutoRefresh />
      <Link href={`/campaigns/${campaignId}`} className="text-sm text-gothic-on-surface-variant transition-colors hover:text-gothic-primary">
        ← Volver a la campaña
      </Link>

      {!adventure ? (
        <p className={`${card} text-sm text-gothic-on-surface-variant`}>No hay ninguna aventura en juego en esta campaña.</p>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <span className={heading}>{adventure.status === "PENDING" ? "Aventura por empezar" : "Aventura del día"}</span>
            <h1 className="font-gothic-headline text-gothic-headline-sm text-gothic-primary">{adventure.title}</h1>
          </div>

          {adventure.characters.length > 0 ? (
            <section aria-label="Presencia" className={card}>
              <PresenceButtons adventureId={adventure.id} characters={adventure.characters} />
            </section>
          ) : (
            <p className="text-sm text-gothic-on-surface-variant">No tenés personaje en esta campaña.</p>
          )}

          {adventure.status === "PENDING" && (
            <p className="text-sm text-gothic-on-surface-variant">El DM todavía no la arrancó. Esta pantalla se actualiza sola.</p>
          )}

          {adventure.block && (
            <section aria-label="Escena actual" className={card}>
              <span className={heading}>{BLOCK_KIND_LABELS[adventure.block.kind]}</span>
              <h2 className="font-gothic-headline text-lg text-gothic-primary">{adventure.block.title}</h2>
              {adventure.block.scene.trim() && (
                <p className="whitespace-pre-line text-sm text-gothic-on-surface">{adventure.block.scene}</p>
              )}
              {adventure.block.clues.length > 0 && (
                <div className="flex flex-col gap-1">
                  <span className={heading}>Pistas</span>
                  <ul className="flex list-disc flex-col gap-1 pl-5">
                    {adventure.block.clues.map((c, i) => <li key={i} className="text-sm text-gothic-on-surface">{c}</li>)}
                  </ul>
                </div>
              )}
            </section>
          )}

          {adventure.characters.map((c) => (
            <section key={c.id} aria-label={`Ficha de ${c.name}`} className={card}>
              <div className="flex items-center justify-between">
                <span className={heading}>Mi personaje</span>
                <span className="font-gothic-data text-xs text-gothic-primary">NV {c.level}</span>
              </div>
              <h2 className="font-gothic-headline text-lg text-gothic-primary">{c.name}</h2>
              <div className="grid grid-cols-3 gap-2">
                <Stat label="PV" value={`${c.currentHp}/${c.maxHp}`} />
                <Stat label="CA" value={String(c.baseAc)} />
                <Stat label="Agotamiento" value={String(c.exhaustionLevel)} />
              </div>
              <Link
                href={`/campaigns/${campaignId}/character`}
                className="text-xs uppercase tracking-widest text-gothic-on-surface-variant underline decoration-gothic-outline-variant underline-offset-4 transition-colors hover:text-gothic-primary"
              >
                Ver ficha completa →
              </Link>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
