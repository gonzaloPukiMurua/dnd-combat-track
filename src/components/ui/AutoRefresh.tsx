"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Fase B, tramo B2 (D-13) — sondeo: vuelve a pedir la página al servidor cada
// `seconds` mientras la pestaña está visible, y una vez apenas vuelve a estarlo.
// Con la pestaña oculta no consulta nada (plan gratuito de Supabase, fase-b-plan §6).
export function AutoRefresh({ seconds = 10 }: { seconds?: number }) {
  const router = useRouter();

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const id = window.setInterval(tick, seconds * 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [router, seconds]);

  return null;
}
