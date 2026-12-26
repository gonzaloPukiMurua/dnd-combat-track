import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireCampaignDmAction, UnauthorizedError } from "@/lib/auth/action-guards";

// T17 — funciones de servidor que NO son Server Actions (sin "use server"):
// las comparten adventurePlay.ts (B2/B3) y adventureRolls.ts (B4). Nada de acá
// se puede llamar desde el navegador.

export type Result = { ok: true } | { ok: false; error: string };

export const STALE: Result = { ok: false, error: "La aventura cambió mientras tanto: recargá la página" };

/** Corre un guard y convierte "No autorizado" en el resultado para devolver. */
export async function unauthorizedToResult(run: () => Promise<unknown>): Promise<{ ok: false; error: string } | null> {
  try {
    await run();
    return null;
  } catch (err) {
    if (err instanceof UnauthorizedError) return { ok: false, error: err.message };
    throw err;
  }
}

/** Aventura de una campaña donde quien llama es DM, o el error para devolver. */
export async function dmAdventure(adventureId: string) {
  const adv = await prisma.adventure.findUnique({
    where:  { id: adventureId },
    select: { id: true, campaignId: true, status: true, startBlockId: true, currentBlockId: true },
  });
  if (!adv) return { ok: false, error: "Aventura no encontrada" } as const;
  const denied = await unauthorizedToResult(() => requireCampaignDmAction(adv.campaignId));
  if (denied) return denied;
  return adv;
}

/** La visita en curso: la última del historial (el bloque actual). */
export async function currentVisit(adventureId: string) {
  return prisma.adventureVisit.findFirst({
    where:   { adventureId },
    orderBy: { order: "desc" },
    select:  { id: true, blockId: true, revealedClues: true },
  });
}

export function revalidateAdventure(campaignId: string, adventureId: string) {
  revalidatePath("/campaigns");
  revalidatePath(`/campaigns/${campaignId}`);
  revalidatePath(`/campaigns/${campaignId}/aventura`);
  revalidatePath(`/campaigns/${campaignId}/aventuras`);
  revalidatePath(`/campaigns/${campaignId}/aventuras/${adventureId}`);
  revalidatePath(`/campaigns/${campaignId}/aventuras/${adventureId}/juego`);
}
