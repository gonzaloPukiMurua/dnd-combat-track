import Link from "next/link";
import { requireCampaignDm } from "@/lib/auth/guards";
import { getAdventuresForCampaign } from "@/lib/actions/queries/adventures";
import { STATUS_LABELS, type AdventureStatus } from "@/domain/adventure/structure";
import { NewAdventureForm } from "./AdventureForms";

// Fase B, tramo B1 (H7) — aventuras de la campaña para el DM: activa,
// pendientes, borradores y terminadas, y el alta de una nueva.

const SECTIONS: { status: AdventureStatus; title: string; empty: string }[] = [
  { status: "ACTIVE", title: "En juego", empty: "Ninguna aventura en juego." },
  { status: "PENDING", title: "Pendientes", empty: "Ninguna esperando jugadores." },
  { status: "DRAFT", title: "Borradores", empty: "Ningún borrador." },
  { status: "FINISHED", title: "Terminadas", empty: "Todavía no terminó ninguna." },
];

export default async function AdventuresPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: campaignId } = await params;
  await requireCampaignDm(campaignId);
  const adventures = await getAdventuresForCampaign(campaignId);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link href={`/campaigns/${campaignId}`} className="text-sm text-gothic-on-surface-variant transition-colors hover:text-gothic-primary">
          ← Volver a la campaña
        </Link>
        <h1 className="font-gothic-headline text-gothic-headline-sm text-gothic-primary">Aventuras</h1>
        <p className="text-sm text-gothic-on-surface-variant">
          Cada aventura es una fila de bloques (pruebas, deducción o combate) con ramas que elegís en juego.
        </p>
      </div>

      <NewAdventureForm campaignId={campaignId} />

      {SECTIONS.map((section) => {
        const list = adventures.filter((a) => a.status === section.status);
        return (
          <section key={section.status} className="flex flex-col gap-2">
            <h2 className="text-xs uppercase tracking-widest text-gothic-on-surface-variant">{section.title}</h2>
            {list.length === 0 ? (
              <p className="text-sm text-gothic-on-surface-variant">{section.empty}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {list.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/campaigns/${campaignId}/aventuras/${a.id}${a.status === "PENDING" || a.status === "ACTIVE" ? "/juego" : ""}`}
                      className="flex items-center justify-between gap-3 rounded-gothic-sm bg-gothic-surface-low px-4 py-3 ring-1 ring-gothic-outline-variant transition-colors hover:bg-gothic-surface-high"
                    >
                      <span className="flex flex-col">
                        <span className="font-gothic-headline text-sm text-gothic-on-surface">{a.title}</span>
                        {a.summary && <span className="line-clamp-1 text-xs text-gothic-on-surface-variant">{a.summary}</span>}
                      </span>
                      <span className="shrink-0 text-[10px] uppercase tracking-widest text-gothic-on-surface-variant">
                        {a._count.blocks} {a._count.blocks === 1 ? "bloque" : "bloques"} · {STATUS_LABELS[a.status]}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
