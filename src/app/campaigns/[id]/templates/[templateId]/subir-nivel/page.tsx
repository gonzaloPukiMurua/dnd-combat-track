import { notFound } from "next/navigation";
import Link from "next/link";
import { requireCampaignDm } from "@/lib/auth/guards";
import { canBeThirdCaster } from "@/domain/character/spellSlots";
import { buildLevelUpPreview, loadLevelUpContext } from "@/lib/actions/internal/levelUp";
import { LevelUpForm } from "./LevelUpForm";

// Fase D, tramo D1 (H14) — resumen de la subida de nivel antes de confirmar.
// Mismo guard que la edición: DM de esta campaña y personaje de esta campaña.
export default async function LevelUpPage({
  params,
}: {
  params: Promise<{ id: string; templateId: string }>;
}) {
  const { id: campaignId, templateId } = await params;
  await requireCampaignDm(campaignId);
  const t = await loadLevelUpContext(templateId);
  if (!t || t.campaignId !== campaignId) notFound();

  const editHref = `/campaigns/${campaignId}/templates/${t.id}/edit`;
  const base = await buildLevelUpPreview(t, false);
  // Guerrero y Pícaro: el resumen con espacios de tercio de lanzador, si el DM marca la casilla.
  const third = base.ok && canBeThirdCaster(t.characterClass) ? await buildLevelUpPreview(t, true) : null;

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-6">
      <Link href={`/campaigns/${campaignId}/templates`} className="text-sm text-gothic-on-surface-variant hover:text-gothic-on-surface">
        ← Personajes
      </Link>
      <h1 className="font-gothic-headline text-gothic-headline-sm uppercase tracking-[0.1em] text-gothic-primary">
        Subir de nivel · {t.name}
      </h1>
      {base.ok ? (
        <LevelUpForm
          templateId={t.id}
          editHref={editHref}
          preview={base.preview}
          thirdPreview={third && third.ok ? third.preview : null}
        />
      ) : (
        <p className="rounded-gothic-md bg-gothic-surface-low p-5 text-sm text-gothic-on-surface-variant ring-1 ring-gothic-outline-variant">
          {base.error}
        </p>
      )}
    </div>
  );
}
