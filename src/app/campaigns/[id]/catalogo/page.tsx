import Link from "next/link";
import { requireCampaignDm } from "@/lib/auth/guards";
import { getCatalogs } from "@/lib/actions/queries/catalogs";
import { CatalogBrowser } from "./CatalogBrowser";

// Fase C, tramo C1 — catálogo de hechizos, armas y armaduras para el DM:
// los globales (cargados desde la planilla) y los propios de la campaña (C5),
// que el DM crea, clona, edita y borra desde acá.
export default async function CatalogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: campaignId } = await params;
  await requireCampaignDm(campaignId);
  const { spells, weapons, armors } = await getCatalogs(campaignId);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link href={`/campaigns/${campaignId}`} className="text-sm text-gothic-on-surface-variant transition-colors hover:text-gothic-primary">
          ← Volver a la campaña
        </Link>
        <h1 className="font-gothic-headline text-gothic-headline-sm text-gothic-primary">Catálogo</h1>
        <p className="text-sm text-gothic-on-surface-variant">
          Hechizos, armas y armaduras disponibles en la campaña. Los marcados “sin verificar” todavía no se compararon con el libro.
          Para cambiar uno global, clonalo: la copia queda en la campaña y la podés editar.
        </p>
      </div>

      <CatalogBrowser
        campaignId={campaignId}
        spells={spells.map((s) => ({
          id: s.id, name: s.name, level: s.level, school: s.school, castingTime: s.castingTime, range: s.range,
          components: s.components, duration: s.duration, concentration: s.concentration, ritual: s.ritual,
          classes: s.classes, damage: s.damage, damageType: s.damageType, save: s.save, description: s.description,
          cantripUpgrade: s.cantripUpgrade, higherLevels: s.higherLevels, source: s.source, verified: s.verified,
          own: s.campaignId !== null,
        }))}
        weapons={weapons.map((w) => ({
          id: w.id, name: w.name, category: w.category, weaponType: w.weaponType, damage: w.damage, damageType: w.damageType,
          properties: w.properties, mastery: w.mastery, range: w.range, weight: w.weight, priceSilver: w.priceSilver,
          source: w.source, verified: w.verified, own: w.campaignId !== null,
        }))}
        armors={armors.map((a) => ({
          id: a.id, name: a.name, armorType: a.armorType, baseAc: a.baseAc, dexCap: a.dexCap, dexApplies: a.dexApplies,
          strengthMin: a.strengthMin, stealthDisadvantage: a.stealthDisadvantage, weight: a.weight, priceSilver: a.priceSilver,
          source: a.source, verified: a.verified, own: a.campaignId !== null,
        }))}
      />
    </div>
  );
}
