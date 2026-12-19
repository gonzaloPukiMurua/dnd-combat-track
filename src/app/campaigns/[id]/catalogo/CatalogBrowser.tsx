"use client";

import { useState, useTransition } from "react";
import { CHARACTER_CLASSES, CLASS_LABELS, type CharacterClass } from "@/domain/character/progression";
import { armorToRow, cloneName, spellToRow, weaponToRow, type Row } from "@/domain/catalog/convert";
import { deleteCatalogItem, type CatalogKind } from "@/lib/actions/catalogContent";
import { CatalogItemForm, emptyRow } from "./CatalogItemForm";

// Fase C, tramo C1 — explorador del catálogo para el DM, con filtros. Todo se
// filtra en el navegador: son pocos cientos de filas como mucho.
// C5: el DM crea ítems de su campaña, clona los globales y edita o borra los propios.

type SpellRow = {
  id: string; name: string; level: number; school: string; castingTime: string; range: string; components: string;
  duration: string; concentration: boolean; ritual: boolean; classes: string[]; damage: string | null;
  damageType: string | null; save: string | null; description: string; cantripUpgrade: string | null;
  higherLevels: string | null; source: string | null; verified: boolean; own: boolean;
};
type WeaponRow = {
  id: string; name: string; category: string; weaponType: string; damage: string; damageType: string;
  properties: string[]; mastery: string | null; range: string | null; weight: number | null; priceSilver: number | null;
  source: string | null; verified: boolean; own: boolean;
};
type ArmorRow = {
  id: string; name: string; armorType: string; baseAc: number; dexCap: number | null; dexApplies: boolean;
  strengthMin: number | null; stealthDisadvantage: boolean; weight: number | null; priceSilver: number | null;
  source: string | null; verified: boolean; own: boolean;
};

type Tab = "spells" | "weapons" | "armors";

const KIND_BY_TAB: Record<Tab, CatalogKind> = { spells: "spell", weapons: "weapon", armors: "armor" };
const NEW_LABEL: Record<CatalogKind, string> = { spell: "Nuevo hechizo", weapon: "Nueva arma", armor: "Nueva armadura" };

type Editor = { kind: CatalogKind; initial: Row; editId?: string; heading: string };

const inputClass =
  "rounded-gothic-sm bg-gothic-surface-low px-3 py-2 text-sm text-gothic-on-surface ring-1 ring-gothic-outline-variant outline-none focus:ring-gothic-primary";
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function Badges({ verified, own }: { verified: boolean; own: boolean }) {
  return (
    <>
      {!verified && (
        <span className="rounded-gothic-sm bg-gothic-brass-bright/15 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-gothic-brass-bright">
          sin verificar
        </span>
      )}
      {own && (
        <span className="rounded-gothic-sm bg-gothic-primary/20 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-gothic-primary">
          de la campaña
        </span>
      )}
    </>
  );
}

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <p className="text-xs text-gothic-on-surface-variant">
      <span className="uppercase tracking-widest">{label}:</span> <span className="text-gothic-on-surface">{value}</span>
    </p>
  );
}

const price = (pp: number | null) => (pp === null ? null : `${pp} pp`);
const weight = (lb: number | null) => (lb === null ? null : `${lb} lb`);

function armorAc(a: ArmorRow): string {
  if (a.armorType === "Escudo") return `+${a.baseAc}`;
  if (!a.dexApplies) return String(a.baseAc);
  return a.dexCap === null ? `${a.baseAc} + DES` : `${a.baseAc} + DES (máx. ${a.dexCap})`;
}

export function CatalogBrowser({
  campaignId, spells, weapons, armors,
}: { campaignId: string; spells: SpellRow[]; weapons: WeaponRow[]; armors: ArmorRow[] }) {
  const [tab, setTab] = useState<Tab>("spells");
  const [editor, setEditor] = useState<Editor | null>(null);

  function openEditor(kind: CatalogKind, row: Row, item: { id: string; name: string; own: boolean } | null) {
    if (!item) setEditor({ kind, initial: row, heading: NEW_LABEL[kind] });
    else if (item.own) setEditor({ kind, initial: row, editId: item.id, heading: `Editar «${item.name}»` });
    else setEditor({ kind, initial: { ...row, "Nombre": cloneName(item.name) }, heading: `Clonar «${item.name}» a la campaña` });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  const [query, setQuery] = useState("");
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [spellClass, setSpellClass] = useState<CharacterClass | "">("");
  const [spellLevel, setSpellLevel] = useState("");
  const [weaponCategory, setWeaponCategory] = useState("");
  const [armorType, setArmorType] = useState("");

  const q = norm(query.trim());
  const matches = (name: string, verified: boolean) => (!onlyVerified || verified) && (q === "" || norm(name).includes(q));

  const visibleSpells = spells.filter((s) =>
    matches(s.name, s.verified) &&
    (spellClass === "" || s.classes.includes(spellClass)) &&
    (spellLevel === "" || s.level === Number(spellLevel)));
  const visibleWeapons = weapons.filter((w) => matches(w.name, w.verified) && (weaponCategory === "" || w.category === weaponCategory));
  const visibleArmors = armors.filter((a) => matches(a.name, a.verified) && (armorType === "" || a.armorType === armorType));

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "spells", label: "Hechizos", count: spells.length },
    { key: "weapons", label: "Armas", count: weapons.length },
    { key: "armors", label: "Armaduras", count: armors.length },
  ];

  return (
    <div className="flex flex-col gap-4">
      {editor ? (
        <CatalogItemForm
          key={`${editor.kind}-${editor.editId ?? editor.heading}`}
          campaignId={campaignId}
          kind={editor.kind}
          initial={editor.initial}
          editId={editor.editId}
          heading={editor.heading}
          onDone={() => setEditor(null)}
        />
      ) : (
        <button
          type="button"
          onClick={() => openEditor(KIND_BY_TAB[tab], emptyRow(KIND_BY_TAB[tab]), null)}
          className="h-11 self-start px-4 rounded-gothic-sm bg-gothic-primary text-sm font-semibold text-gothic-on-primary hover:bg-gothic-brass-bright"
        >
          + {NEW_LABEL[KIND_BY_TAB[tab]]} de la campaña
        </button>
      )}

      <div role="tablist" className="grid grid-cols-3 gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`h-11 rounded-gothic-sm text-sm font-semibold ring-1 transition-colors ${
              tab === t.key
                ? "bg-gothic-primary text-gothic-on-primary ring-gothic-primary"
                : "bg-gothic-surface-low text-gothic-on-surface-variant ring-gothic-outline-variant hover:bg-gothic-surface-high"
            }`}
          >
            {t.label} <span className="font-gothic-data text-xs opacity-80">{t.count}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <input className={`${inputClass} sm:flex-1`} aria-label="Buscar por nombre" placeholder="Buscar por nombre…" value={query} onChange={(e) => setQuery(e.target.value)} />
        {tab === "spells" && (
          <>
            <select className={inputClass} aria-label="Filtrar por clase" value={spellClass} onChange={(e) => setSpellClass(e.target.value as CharacterClass | "")}>
              <option value="">Todas las clases</option>
              {CHARACTER_CLASSES.map((c) => <option key={c} value={c}>{CLASS_LABELS[c]}</option>)}
            </select>
            <select className={inputClass} aria-label="Filtrar por nivel" value={spellLevel} onChange={(e) => setSpellLevel(e.target.value)}>
              <option value="">Todos los niveles</option>
              {[0, 1, 2, 3, 4].map((l) => <option key={l} value={l}>{l === 0 ? "Trucos" : `Nivel ${l}`}</option>)}
            </select>
          </>
        )}
        {tab === "weapons" && (
          <select className={inputClass} aria-label="Filtrar por categoría" value={weaponCategory} onChange={(e) => setWeaponCategory(e.target.value)}>
            <option value="">Todas las categorías</option>
            <option value="Sencilla">Sencillas</option>
            <option value="Marcial">Marciales</option>
          </select>
        )}
        {tab === "armors" && (
          <select className={inputClass} aria-label="Filtrar por tipo" value={armorType} onChange={(e) => setArmorType(e.target.value)}>
            <option value="">Todos los tipos</option>
            {["Ligera", "Media", "Pesada", "Escudo"].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        )}
        <label className="flex items-center gap-2 text-xs text-gothic-on-surface-variant">
          <input type="checkbox" className="h-4 w-4 accent-gothic-primary" checked={onlyVerified} onChange={(e) => setOnlyVerified(e.target.checked)} />
          Solo verificados
        </label>
      </div>

      {tab === "spells" && (
        <List empty={visibleSpells.length === 0}>
          {visibleSpells.map((s) => (
            <Item
              key={s.id}
              title={s.name}
              meta={`${s.level === 0 ? "Truco" : `Nivel ${s.level}`} · ${s.school}${s.concentration ? " · Concentración" : ""}${s.ritual ? " · Ritual" : ""}`}
              badges={<Badges verified={s.verified} own={s.own} />}
            >
              <p className="text-sm text-gothic-on-surface">{s.description}</p>
              <Detail label="Lanzamiento" value={`${s.castingTime} · ${s.range} · ${s.components} · ${s.duration}`} />
              <Detail label="Daño o curación" value={s.damage ? `${s.damage}${s.damageType ? ` ${s.damageType}` : ""}` : null} />
              <Detail label="Salvación" value={s.save} />
              <Detail label="A nivel 5" value={s.cantripUpgrade} />
              <Detail label="Espacio superior" value={s.higherLevels} />
              <Detail label="Clases" value={s.classes.map((c) => CLASS_LABELS[c as CharacterClass] ?? c).join(", ")} />
              <Detail label="Fuente" value={s.source} />
              <ItemActions campaignId={campaignId} kind="spell" item={s} onEdit={() => openEditor("spell", spellToRow(s), s)} />
            </Item>
          ))}
        </List>
      )}

      {tab === "weapons" && (
        <List empty={visibleWeapons.length === 0}>
          {visibleWeapons.map((w) => (
            <Item
              key={w.id}
              title={w.name}
              meta={`${w.category} · ${w.weaponType} · ${w.damage} ${w.damageType}`}
              badges={<Badges verified={w.verified} own={w.own} />}
            >
              <Detail label="Propiedades" value={w.properties.join(", ") || "—"} />
              <Detail label="Maestría" value={w.mastery} />
              <Detail label="Alcance" value={w.range ? `${w.range} pies` : null} />
              <Detail label="Peso y precio" value={[weight(w.weight), price(w.priceSilver)].filter(Boolean).join(" · ")} />
              <Detail label="Fuente" value={w.source} />
              <ItemActions campaignId={campaignId} kind="weapon" item={w} onEdit={() => openEditor("weapon", weaponToRow(w), w)} />
            </Item>
          ))}
        </List>
      )}

      {tab === "armors" && (
        <List empty={visibleArmors.length === 0}>
          {visibleArmors.map((a) => (
            <Item
              key={a.id}
              title={a.name}
              meta={`${a.armorType} · CA ${armorAc(a)}`}
              badges={<Badges verified={a.verified} own={a.own} />}
            >
              <Detail label="FUE mínima" value={a.strengthMin !== null ? String(a.strengthMin) : null} />
              <Detail label="Sigilo" value={a.stealthDisadvantage ? "Desventaja" : null} />
              <Detail label="Peso y precio" value={[weight(a.weight), price(a.priceSilver)].filter(Boolean).join(" · ")} />
              <Detail label="Fuente" value={a.source} />
              <ItemActions campaignId={campaignId} kind="armor" item={a} onEdit={() => openEditor("armor", armorToRow(a), a)} />
            </Item>
          ))}
        </List>
      )}
    </div>
  );
}

/** Globales: clonar. Propios: editar o borrar, con confirmación en la misma fila. */
function ItemActions({
  campaignId, kind, item, onEdit,
}: { campaignId: string; kind: CatalogKind; item: { id: string; own: boolean }; onEdit: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const btn = "h-9 px-3 rounded-gothic-sm ring-1 ring-gothic-outline-variant text-xs text-gothic-on-surface-variant disabled:opacity-40";

  function remove() {
    setError(null);
    startTransition(async () => {
      const r = await deleteCatalogItem(campaignId, kind, item.id);
      if (!r.ok) setError(r.error);
      setConfirming(false);
    });
  }

  return (
    <div className="flex flex-col gap-1.5 pt-1">
      <div className="flex flex-wrap gap-2">
        {!item.own && <button type="button" onClick={onEdit} className={`${btn} hover:text-gothic-primary`}>Clonar a la campaña</button>}
        {item.own && !confirming && (
          <>
            <button type="button" onClick={onEdit} className={`${btn} hover:text-gothic-primary`}>Editar</button>
            <button type="button" onClick={() => setConfirming(true)} className={`${btn} hover:text-gothic-danger-bright`}>Borrar</button>
          </>
        )}
        {item.own && confirming && (
          <>
            <span className="self-center text-xs text-gothic-on-surface">¿Borrar este ítem de la campaña?</span>
            <button type="button" onClick={remove} disabled={isPending} className={`${btn} text-gothic-danger-bright`}>{isPending ? "Borrando…" : "Sí, borrar"}</button>
            <button type="button" onClick={() => setConfirming(false)} className={btn}>Cancelar</button>
          </>
        )}
      </div>
      {error && <p role="alert" className="text-xs text-gothic-danger-bright">{error}</p>}
    </div>
  );
}

function List({ empty, children }: { empty: boolean; children: React.ReactNode }) {
  if (empty) return <p className="text-sm text-gothic-on-surface-variant">No hay resultados con esos filtros.</p>;
  return <ul className="flex flex-col gap-2">{children}</ul>;
}

function Item({ title, meta, badges, children }: { title: string; meta: string; badges: React.ReactNode; children: React.ReactNode }) {
  return (
    <li>
      <details className="group rounded-gothic-sm bg-gothic-surface ring-1 ring-gothic-outline-variant">
        <summary className="flex cursor-pointer list-none flex-col gap-1 px-3 py-2">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-gothic-on-surface">{title}</span>
            {badges}
          </span>
          <span className="text-[11px] uppercase tracking-widest text-gothic-on-surface-variant">{meta}</span>
        </summary>
        <div className="flex flex-col gap-1.5 border-t border-gothic-outline-variant px-3 py-2">{children}</div>
      </details>
    </li>
  );
}
