"use client";

import { useState, useTransition } from "react";
import {
  applySuggestedAc,
  assignWeapon,
  setArmor,
  setWeaponProficient,
  unassignWeapon,
} from "@/lib/actions/equipment";

// Fase C, tramo C3 — el DM asigna armas del catálogo (cada una genera su acción de
// ataque con el bono calculado) y elige armadura y escudo, que sugieren la CA.

type WeaponOption = { id: string; name: string; category: string; weaponType: string; damage: string; damageType: string; verified: boolean };
type ArmorOption = { id: string; name: string; armorType: string; baseAc: number; verified: boolean };
type AssignedWeapon = {
  id: string; proficient: boolean; weaponId: string; name: string; damageType: string;
  action: { name: string; attackBonus: number | null; formula: string } | null;
};

const labelClass = "text-xs font-medium uppercase tracking-widest text-gothic-on-surface-variant";
const inputClass =
  "w-full rounded-gothic-sm bg-gothic-surface-low px-3 py-2 text-sm text-gothic-on-surface ring-1 ring-gothic-outline-variant outline-none focus:ring-gothic-primary";
const smallButton =
  "h-9 shrink-0 px-3 rounded-gothic-sm ring-1 ring-gothic-outline-variant text-xs text-gothic-on-surface-variant hover:bg-gothic-surface-high disabled:opacity-40";
const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

function Message({ msg }: { msg: { ok: boolean; text: string } | null }) {
  if (!msg) return null;
  return <span className={`text-xs ${msg.ok ? "text-gothic-success-text" : "text-gothic-danger-bright"}`}>{msg.text}</span>;
}

function WeaponRow({ w }: { w: AssignedWeapon }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string; warnings?: string[] }>) => {
    setMsg(null);
    startTransition(async () => {
      const r = await fn();
      if (!r.ok) setMsg({ ok: false, text: r.error ?? "Error" });
      else if (r.warnings?.length) setMsg({ ok: false, text: r.warnings.join(" · ") });
    });
  };
  return (
    <li className="flex flex-col gap-1.5 rounded-gothic-sm bg-gothic-surface p-3 ring-1 ring-gothic-outline-variant">
      <div className="flex items-start justify-between gap-2">
        <span className="flex flex-col">
          <span className="text-sm text-gothic-on-surface">{w.name}</span>
          <span className="font-gothic-data text-xs text-gothic-on-surface-variant">
            {w.action && w.action.attackBonus !== null
              ? `${signed(w.action.attackBonus)} al ataque · ${w.action.formula} ${w.damageType}`
              : "Sin acción generada"}
          </span>
        </span>
        <button type="button" className={`${smallButton} hover:text-gothic-danger-bright`} disabled={isPending} onClick={() => run(() => unassignWeapon(w.id))}>
          Quitar
        </button>
      </div>
      <label className="flex items-center gap-2 text-xs text-gothic-on-surface-variant">
        <input type="checkbox" className="h-4 w-4 accent-gothic-primary" checked={w.proficient} disabled={isPending}
          onChange={(e) => run(() => setWeaponProficient(w.id, e.target.checked))} />
        Competente (suma el bono de competencia al ataque)
      </label>
      <Message msg={msg} />
    </li>
  );
}

export function EquipmentManager({
  templateId,
  weapons,
  armors,
  assigned,
  armorId,
  shieldId,
  currentAc,
  suggestedAc,
  armorNotes,
}: {
  templateId: string;
  weapons: WeaponOption[];
  armors: ArmorOption[];
  assigned: AssignedWeapon[];
  armorId: string | null;
  shieldId: string | null;
  currentAc: number;
  suggestedAc: number;
  armorNotes: string[];
}) {
  const [picked, setPicked] = useState("");
  const [proficient, setProficient] = useState(true);
  const [armor, setArmorId] = useState(armorId ?? "");
  const [shield, setShieldId] = useState(shieldId ?? "");
  const [weaponMsg, setWeaponMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [armorMsg, setArmorMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const assignedIds = new Set(assigned.map((a) => a.weaponId));
  const available = weapons.filter((w) => !assignedIds.has(w.id));
  const bodyArmors = armors.filter((a) => a.armorType !== "Escudo");
  const shields = armors.filter((a) => a.armorType === "Escudo");
  const armorDirty = armor !== (armorId ?? "") || shield !== (shieldId ?? "");

  function addWeapon() {
    if (!picked) return;
    setWeaponMsg(null);
    startTransition(async () => {
      const r = await assignWeapon(templateId, picked, proficient);
      if (!r.ok) setWeaponMsg({ ok: false, text: r.error });
      else if (r.warnings?.length) setWeaponMsg({ ok: false, text: r.warnings.join(" · ") });
      else { setPicked(""); setWeaponMsg({ ok: true, text: "Arma agregada con su ataque" }); }
    });
  }

  function saveArmor() {
    setArmorMsg(null);
    startTransition(async () => {
      const r = await setArmor(templateId, armor || null, shield || null);
      setArmorMsg(r.ok ? { ok: true, text: "Armadura guardada" } : { ok: false, text: r.error });
    });
  }

  function useSuggested() {
    setArmorMsg(null);
    startTransition(async () => {
      const r = await applySuggestedAc(templateId);
      setArmorMsg(r.ok ? { ok: true, text: "CA actualizada" } : { ok: false, text: r.error });
    });
  }

  return (
    <section className="rounded-gothic-md bg-gothic-surface-low ring-1 ring-gothic-outline-variant p-5 space-y-5">
      <div className="space-y-1">
        <h2 className="font-gothic-headline text-lg text-gothic-primary">Armas, armadura y escudo</h2>
        <p className="text-xs text-gothic-on-surface-variant">
          Del catálogo de la campaña. Cada arma genera su ataque en “Acciones” y se recalcula si cambian FUE, DES o el nivel.
        </p>
      </div>

      <div className="space-y-2">
        <p className={labelClass}>Armas</p>
        {assigned.length === 0 ? (
          <p className="text-sm text-gothic-on-surface-variant">Todavía no tiene armas del catálogo.</p>
        ) : (
          <ul className="space-y-2">{assigned.map((w) => <WeaponRow key={w.id} w={w} />)}</ul>
        )}
        <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-[1fr_auto]">
          <select className={inputClass} aria-label="Arma a agregar" value={picked} onChange={(e) => setPicked(e.target.value)}>
            <option value="">Elegí un arma ({available.length})…</option>
            {available.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} · {w.category} · {w.damage} {w.damageType}{w.verified ? "" : " · sin verificar"}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs text-gothic-on-surface-variant">
            <input type="checkbox" className="h-4 w-4 accent-gothic-primary" checked={proficient} onChange={(e) => setProficient(e.target.checked)} />
            Competente
          </label>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={addWeapon} disabled={isPending || picked === ""}
            className="h-11 px-5 rounded-gothic-sm bg-gothic-primary font-gothic-body text-sm font-semibold text-gothic-on-primary hover:bg-gothic-brass-bright disabled:opacity-40">
            {isPending ? "Guardando…" : "Agregar arma"}
          </button>
          <Message msg={weaponMsg} />
        </div>
      </div>

      <div className="space-y-2 border-t border-gothic-outline-variant pt-4">
        <p className={labelClass}>Armadura y escudo</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <select className={inputClass} aria-label="Armadura" value={armor} onChange={(e) => setArmorId(e.target.value)}>
            <option value="">Sin armadura</option>
            {bodyArmors.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.armorType} · CA {a.baseAc}</option>)}
          </select>
          <select className={inputClass} aria-label="Escudo" value={shield} onChange={(e) => setShieldId(e.target.value)}>
            <option value="">Sin escudo</option>
            {shields.map((a) => <option key={a.id} value={a.id}>{a.name} · +{a.baseAc}</option>)}
          </select>
        </div>
        <p className="text-sm text-gothic-on-surface">
          CA actual <span className="font-gothic-data">{currentAc}</span> · sugerida <span className="font-gothic-data">{suggestedAc}</span>
          {armorDirty && <span className="ml-2 text-xs text-gothic-on-surface-variant">(guardá para recalcular)</span>}
        </p>
        {armorNotes.length > 0 && <p className="text-xs text-gothic-brass-bright">{armorNotes.join(" · ")}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={saveArmor} disabled={isPending || !armorDirty}
            className="h-11 px-5 rounded-gothic-sm bg-gothic-primary font-gothic-body text-sm font-semibold text-gothic-on-primary hover:bg-gothic-brass-bright disabled:opacity-40">
            Guardar armadura
          </button>
          <button type="button" onClick={useSuggested} disabled={isPending || armorDirty || currentAc === suggestedAc}
            className="h-11 px-4 rounded-gothic-sm ring-1 ring-gothic-outline-variant text-sm text-gothic-on-surface-variant hover:bg-gothic-surface-high disabled:opacity-40">
            Usar la sugerida ({suggestedAc})
          </button>
          <Message msg={armorMsg} />
        </div>
      </div>
    </section>
  );
}
