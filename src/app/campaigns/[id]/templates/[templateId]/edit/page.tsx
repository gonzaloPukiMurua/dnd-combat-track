import { notFound } from "next/navigation";
import Link from "next/link";
import { getTemplateById } from "@/lib/actions/queries/templates";
import { proficiencyForLevel } from "@/domain/character/rules";
import { CHARACTER_CLASSES, CLASS_LABELS, MAX_LEVEL, MAX_PLAYER_LEVEL } from "@/domain/character/progression";
import { MAX_SHORT_TEXT } from "@/domain/character/details";
import { requireCampaignDm } from "@/lib/auth/guards";
import { TemplateActionsSection } from "@/components/templates/TemplateActionsSection";
import { prisma } from "@/lib/prisma";
import { SheetConfigForm } from "./SheetConfigForm";
import { ResourcesManager } from "./ResourcesManager";
import { TraitsManager } from "./TraitsManager";
import { TemplateEditForm } from "./TemplateEditForm";
import { getClassResourceCatalog } from "@/lib/actions/queries/classResources";
import { getCharacterEquipment, getCharacterSpells, getEquipmentOptions, getSpellOptions } from "@/lib/actions/queries/catalogs";
import { EquipmentManager } from "./EquipmentManager";
import { suggestedAc } from "@/domain/catalog/equipment";
import { abilityModifier } from "@/domain/character/rules";
import { SpellsManager } from "./SpellsManager";
import { spellcastingOf } from "@/lib/actions/internal/spellActions";
import { improvementSummary } from "@/domain/character/improvement";
import { ResolveImprovementForm } from "./ResolveImprovementForm";

const TYPE_LABELS: Record<string, string> = {
  PLAYER:  "Jugador",
  NPC:     "PNJ",
  MONSTER: "Monstruo",
};

const TYPE_COLORS: Record<string, string> = {
  PLAYER:  "bg-gothic-primary/20 text-gothic-primary",
  NPC:     "bg-gothic-success-bg text-gothic-success-text",
  MONSTER: "bg-gothic-danger/20 text-gothic-danger-bright",
};

// D16 — was /templates/[id]/edit (flat); moved under /campaigns/[id] so
// campaignId comes from the URL. templateId is validated against that
// campaignId below so a DM of one campaign can't edit another's template
// by guessing the id (guard in ../layout.tsx only confirms DM-of-*this*-
// campaign, not ownership of the template).
export default async function EditTemplatePage({
  params,
}: {
  params: Promise<{ id: string; templateId: string }>;
}) {
  const { id: campaignId, templateId } = await params;
  // Guarded again here despite ../layout.tsx — see templates/page.tsx for
  // why the layout alone isn't enough to stop the query's data from
  // reaching the RSC payload.
  await requireCampaignDm(campaignId);
  const template = await getTemplateById(templateId);

  if (!template || template.campaignId !== campaignId) notFound();

  // P2 — recursos consumibles del personaje (tabla CharacterResource). A2 — rasgos.
  const [resources, traits, catalog, assignedSpells, spellOptions, equipment, equipmentOptions, levelUps] = await Promise.all([
    prisma.characterResource.findMany({
      where:   { templateId: template.id },
      orderBy: [{ fullRecoveryOnShortRest: "desc" }, { shortRestRecoveryAmount: "desc" }, { name: "asc" }],
    }),
    prisma.characterTrait.findMany({
      where:   { templateId: template.id },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      select:  { id: true, name: true, description: true },
    }),
    // A4: catálogo de recursos de la clase del personaje.
    template.characterClass ? getClassResourceCatalog(template.characterClass) : Promise.resolve([]),
    // C2: hechizos asignados y los que se pueden asignar (globales o de esta campaña).
    getCharacterSpells(template.id),
    getSpellOptions(campaignId),
    // C3: armas asignadas, armadura y escudo, y lo que se puede elegir.
    getCharacterEquipment(template.id),
    getEquipmentOptions(campaignId),
    // D1 (H14): historial de subidas hechas con «Subir de nivel».
    prisma.characterLevelUp.findMany({
      where:   { templateId: template.id },
      orderBy: { createdAt: "desc" },
      select:  {
        id: true, fromLevel: true, toLevel: true, hpGained: true, createdAt: true,
        improvement: true, improvementChoice: true, improvementNote: true, // D2
      },
    }),
  ]);

  // C3: CA sugerida y avisos de la armadura equipada.
  const acSuggested = suggestedAc({ armor: equipment?.armor ?? null, shield: equipment?.shield ?? null, dexMod: abilityModifier(template.dex) });
  const armorNotes: string[] = [];
  if (equipment?.armor?.strengthMin && template.str < equipment.armor.strengthMin)
    armorNotes.push(`FUE ${template.str} por debajo de ${equipment.armor.strengthMin}: −10 pies de velocidad`);
  if (equipment?.armor?.stealthDisadvantage) armorNotes.push("Desventaja en Sigilo");

  const bonus = template.initiativeBonus >= 0
    ? `+${template.initiativeBonus}`
    : `${template.initiativeBonus}`;

  const labelClass = "text-xs font-medium uppercase tracking-widest text-gothic-on-surface-variant";
  const inputClass =
    "w-full rounded-gothic-sm bg-gothic-surface-low px-3 py-2 font-gothic-body text-sm text-gothic-on-surface outline-none ring-1 ring-gothic-outline-variant shadow-[inset_0_1px_4px_rgba(0,0,0,0.5)] transition-all placeholder:text-gothic-outline focus:bg-gothic-surface focus:ring-gothic-primary";
  const numberInputClass = `${inputClass} font-mono`;

  return (
    <div className="flex flex-col gap-6">

      {/* Header */}
      <div className="flex flex-col gap-1">
        <Link
          href={`/campaigns/${campaignId}/templates`}
          className="text-sm text-gothic-on-surface-variant hover:text-gothic-primary transition-colors"
        >
          ← Volver a personajes
        </Link>
        <h1 className="font-gothic-headline text-gothic-headline-sm text-gothic-primary">
          Editar personaje
        </h1>
        <p className="text-sm text-gothic-on-surface-variant">
          Los cambios aplican a futuros combates. Los combates activos no se ven afectados.
        </p>
      </div>

      {/* Form */}
      <TemplateEditForm
        campaignId={campaignId}
        className="rounded-gothic-md bg-gothic-surface-low ring-1 ring-gothic-outline-variant p-5 space-y-4"
      >
        {/* Hidden ID */}
        <input type="hidden" name="id" value={template.id} />

        {/* Type — read only */}
        <div className="space-y-1.5">
          <p className={labelClass}>Tipo</p>
          <div className="flex items-center gap-2 h-11 px-3 rounded-gothic-sm bg-gothic-surface ring-1 ring-gothic-outline-variant">
            <span className={`text-xs font-bold uppercase tracking-wide px-2 py-0.5 rounded-gothic-sm ${TYPE_COLORS[template.type]}`}>
              {TYPE_LABELS[template.type]}
            </span>
            <span className="text-sm text-gothic-on-surface-variant">
              El tipo no se puede cambiar luego de crearlo
            </span>
          </div>
        </div>

        {/* Name */}
        <div className="space-y-1.5">
          <label htmlFor="name" className={labelClass}>Nombre</label>
          <input
            id="name"
            name="name"
            defaultValue={template.name}
            required
            className={inputClass}
          />
        </div>

        {/* Max HP + Base AC */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="maxHp" className={labelClass}>PV máx.</label>
            <input
              id="maxHp"
              name="maxHp"
              type="number"
              min={1}
              defaultValue={template.maxHp}
              required
              className={numberInputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="baseAc" className={labelClass}>Clase de armadura</label>
            <input
              id="baseAc"
              name="baseAc"
              type="number"
              min={1}
              defaultValue={template.baseAc}
              required
              className={numberInputClass}
            />
          </div>
        </div>

        {/* A2 / D-17 — clase, subclase y armadura (las edita el DM). La CA sigue
            siendo la de arriba: la armadura es solo el nombre (7.4). */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="characterClass" className={labelClass}>Clase</label>
            <select id="characterClass" name="characterClass" defaultValue={template.characterClass ?? ""} className={inputClass}>
              <option value="">Sin clase</option>
              {CHARACTER_CLASSES.map((c) => (
                <option key={c} value={c}>{CLASS_LABELS[c]}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="subclass" className={labelClass}>Subclase</label>
            <input id="subclass" name="subclass" maxLength={MAX_SHORT_TEXT} defaultValue={template.subclass ?? ""} placeholder="Ej. Campeón" className={inputClass} />
          </div>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="armorName" className={labelClass}>Armadura</label>
          <input id="armorName" name="armorName" maxLength={MAX_SHORT_TEXT} defaultValue={template.armorName ?? ""} placeholder="Ej. Cota de malla y escudo" className={inputClass} />
        </div>

        {/* Initiative bonus */}
        <div className="space-y-1.5">
          <label htmlFor="initiativeBonus" className={labelClass}>
            Bono de iniciativa
            <span className="ml-2 text-gothic-on-surface-variant/70 font-normal normal-case tracking-normal">
              (actual: {bonus})
            </span>
          </label>
          <input
            id="initiativeBonus"
            name="initiativeBonus"
            type="number"
            defaultValue={template.initiativeBonus}
            className={numberInputClass}
          />
        </div>

        {/* Nivel; la competencia sale del nivel (D-5) */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="level" className={labelClass}>Nivel</label>
            <input
              id="level"
              name="level"
              type="number"
              min={1}
              // D-12: jugadores hasta 7; un PJ ya guardado por encima conserva su nivel (7.2).
              max={template.type === "PLAYER" ? Math.max(MAX_PLAYER_LEVEL, template.level) : MAX_LEVEL}
              defaultValue={template.level}
              className={numberInputClass}
            />
            {template.type === "PLAYER" && (
              <p className="text-xs text-gothic-on-surface-variant">
                Para subir de nivel usá «Subir de nivel» en la lista de personajes: guarda el historial y la mejora. Este campo es para corregir.
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <span className={labelClass}>Bono de competencia</span>
            <p className="py-2 font-mono text-sm text-gothic-on-surface">
              +{proficiencyForLevel(template.level)}
              <span className="ml-2 font-gothic-body text-xs text-gothic-on-surface-variant">según el nivel</span>
            </p>
          </div>
        </div>

        {/* Ability scores */}
        <div className="grid grid-cols-3 gap-3">
          {([
            ["str", "FUE"],
            ["dex", "DES"],
            ["con", "CON"],
            ["int", "INT"],
            ["wis", "SAB"],
            ["cha", "CAR"],
          ] as const).map(([key, label]) => (
            <div key={key} className="space-y-1.5">
              <label htmlFor={key} className={labelClass}>{label}</label>
              <input id={key} name={key} type="number" min={1} max={30} defaultValue={template[key]} className={numberInputClass} />
            </div>
          ))}
        </div>

        {/* Exhaustion */}
        <div className="space-y-1.5">
          <label htmlFor="exhaustionLevel" className={labelClass}>Nivel de agotamiento</label>
          <input id="exhaustionLevel" name="exhaustionLevel" type="number" min={0} max={6} defaultValue={template.exhaustionLevel} className={numberInputClass} />
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-2">
          <Link
            href={`/campaigns/${campaignId}/templates`}
            className="flex-1 h-11 flex items-center justify-center rounded-gothic-sm ring-1 ring-gothic-outline-variant text-gothic-on-surface-variant text-sm font-medium hover:bg-gothic-surface-high transition-colors"
          >
            Cancelar
          </Link>
          <button
            type="submit"
            className="flex-1 h-11 rounded-gothic-sm bg-gothic-primary font-gothic-body text-sm font-semibold text-gothic-on-primary shadow-[inset_0_1px_0px_rgba(255,255,255,0.4),0_2px_4px_rgba(0,0,0,0.2)] hover:bg-gothic-brass-bright transition-all"
          >
            Guardar cambios
          </button>
        </div>
      </TemplateEditForm>

      {/* E — attacks / heals (spec-tecnico-etapa-3-acciones-tiradas.md §6).
          Its own <section> with independent forms — never nested in the
          template form above. */}
      <TemplateActionsSection
        characterTemplateId={template.id}
        actions={template.actions.map((a) => ({
          id:          a.id,
          name:        a.name,
          kind:        a.kind,
          attackBonus: a.attackBonus,
          formula:     a.formula,
          damageType:  a.damageType,
          uses:        a.uses,
          economyType: a.economyType,
          saveDc:      a.saveDc,
          saveAbility: a.saveAbility,
        }))}
      />

      {/* P2 — competencias (D-8) y recursos consumibles. Secciones independientes del form principal. */}
      <SheetConfigForm
        templateId={template.id}
        initialSaves={template.saveProficiencies}
        initialSkills={template.skillProficiencies}
        initialExpertise={template.skillExpertise}
        initialSpellcasting={template.spellcastingAbility}
      />
      <EquipmentManager
        templateId={template.id}
        weapons={equipmentOptions.weapons}
        armors={equipmentOptions.armors}
        assigned={(equipment?.weapons ?? []).map((w) => ({
          id: w.id, proficient: w.proficient, weaponId: w.weaponId, name: w.weapon.name, damageType: w.weapon.damageType,
          action: w.action ? { name: w.action.name, attackBonus: w.action.attackBonus, formula: w.action.formula } : null,
        }))}
        armorId={template.armorId}
        shieldId={template.shieldId}
        currentAc={template.baseAc}
        suggestedAc={acSuggested}
        armorNotes={armorNotes}
      />
      <SpellsManager
        templateId={template.id}
        characterClass={template.characterClass}
        assigned={assignedSpells.map((s) => ({
          id: s.id, name: s.name, level: s.level, school: s.school, verified: s.verified,
          castingTime: s.castingTime, damage: s.damage, damageType: s.damageType, save: s.save,
          cantripUpgrade: s.cantripUpgrade, higherLevels: s.higherLevels,
          actionNames: template.actions.filter((a) => a.spellId === s.id).map((a) => a.name),
        }))}
        options={spellOptions}
        caster={{ characterLevel: template.level, spellcasting: spellcastingOf(template) }}
      />
      {template.type === "PLAYER" && (
        <section className="rounded-gothic-md bg-gothic-surface-low ring-1 ring-gothic-outline-variant p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-gothic-headline text-lg text-gothic-primary">Subidas de nivel</h2>
            {template.level < MAX_PLAYER_LEVEL && (
              <Link
                href={`/campaigns/${campaignId}/templates/${template.id}/subir-nivel`}
                className="h-9 px-3 flex items-center rounded-gothic-sm ring-1 ring-gothic-outline-variant text-xs text-gothic-on-surface-variant hover:text-gothic-primary hover:bg-gothic-surface-high"
              >
                Subir a nivel {template.level + 1}
              </Link>
            )}
          </div>
          {levelUps.length === 0 ? (
            <p className="text-sm text-gothic-on-surface-variant">Todavía no hay subidas registradas. Las anteriores a la fase D no quedaron guardadas.</p>
          ) : (
            <ul className="space-y-1 text-sm text-gothic-on-surface">
              {levelUps.map((u) => (
                <li key={u.id}>
                  <span className="font-mono text-xs text-gothic-on-surface-variant">
                    {u.createdAt.toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}
                  </span>{" "}
                  Nivel {u.fromLevel} → {u.toLevel} · +{u.hpGained} PG
                  {u.improvement === "PENDING" && (
                    <>
                      {" · mejora de característica pendiente (la reparte el jugador)"}
                      <ResolveImprovementForm levelUpId={u.id} />
                    </>
                  )}
                  {u.improvement === "APPLIED" && ` · mejora aplicada: ${improvementSummary(u.improvementChoice) ?? "sin detalle"}`}
                  {u.improvement === "RESOLVED_BY_DM" && ` · mejora resuelta a mano: ${u.improvementNote ?? ""}`}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <TraitsManager templateId={template.id} traits={traits} />
      <ResourcesManager
        templateId={template.id}
        resources={resources}
        characterLevel={template.level}
        characterClass={template.characterClass}
        className={template.characterClass ? CLASS_LABELS[template.characterClass] : null}
        catalog={catalog.map((c) => ({
          id:                      c.id,
          name:                    c.name,
          fromLevel:               c.fromLevel,
          shortRestRecoveryAmount: c.shortRestRecoveryAmount,
          fullRecoveryOnShortRest: c.fullRecoveryOnShortRest,
          maxByLevel:              (c.maxByLevel as Record<string, number> | null) ?? null,
          maxPerClassLevel:        c.maxPerClassLevel,
          note:                    c.note,
          verified:                c.verified,
        }))}
      />
    </div>
  );
}
