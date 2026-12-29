import { prisma } from "@/lib/prisma";
import { abilityModifier, proficiencyForLevel } from "@/domain/character/rules";
import { weaponAttack } from "@/domain/catalog/equipment";

// Fase C, tramo C3 — mantiene las acciones de ataque generadas por las armas del
// catálogo al día con las características y el nivel del personaje. Sin "use
// server" (criterio de T16): no es una Server Action, solo la llaman acciones que
// ya verificaron el acceso (DM de la campaña o, en D2, el dueño del personaje).
//
// Para cada arma asignada: si ya tiene su acción, actualiza bono, fórmula y tipo
// de daño; si no, la crea. Devuelve los avisos (ej. daño fijo que no se puede tirar).
export async function syncWeaponActions(templateId: string): Promise<string[]> {
  const t = await prisma.characterTemplate.findUnique({
    where:  { id: templateId },
    select: {
      str: true, dex: true, level: true,
      weapons: { include: { weapon: true, action: { select: { id: true } } }, orderBy: { createdAt: "asc" } },
      actions: { select: { id: true, name: true } },
    },
  });
  if (!t) return [];

  const strMod = abilityModifier(t.str);
  const dexMod = abilityModifier(t.dex);
  const proficiencyBonus = proficiencyForLevel(t.level);
  const taken = new Set(t.actions.map((a) => a.name));
  let order = t.actions.length;
  const warnings: string[] = [];

  for (const cw of t.weapons) {
    const attack = weaponAttack(cw.weapon, { strMod, dexMod, proficiencyBonus, proficient: cw.proficient });
    if (!attack.ok) {
      warnings.push(`${cw.weapon.name}: ${attack.error}`);
      continue;
    }
    const data = {
      kind: "ATTACK" as const,
      attackBonus: attack.attackBonus,
      formula: attack.formula,
      damageType: cw.weapon.damageType,
      economyType: "ACTION" as const,
    };
    if (cw.action) {
      await prisma.templateAction.update({ where: { id: cw.action.id }, data });
      continue;
    }
    // Una acción por nombre y personaje: si ya hay una manual con el mismo nombre, se distingue.
    let name = cw.weapon.name;
    if (taken.has(name)) name = `${cw.weapon.name} (arma)`;
    if (taken.has(name)) {
      warnings.push(`${cw.weapon.name}: ya hay acciones con ese nombre; renombrá la manual para generar esta`);
      continue;
    }
    const action = await prisma.templateAction.create({
      data: { ...data, name, uses: 1, order: order++, characterTemplateId: templateId },
    });
    await prisma.characterWeapon.update({ where: { id: cw.id }, data: { actionId: action.id } });
    taken.add(name);
  }
  return warnings;
}
