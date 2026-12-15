import { redirect } from "@tanstack/react-router";

import { ehAmbienteEditor } from "@/lib/ambiente";

/** Impede abrir as ferramentas administrativas pelo endereço no site publicado. */
export function protegerAdministracao() {
  // No SSR não há hostname do navegador; o layout do painel é renderizado no cliente.
  if (typeof window !== "undefined" && !ehAmbienteEditor(window.location.hostname)) {
    throw redirect({ to: "/dashboard" });
  }
}
