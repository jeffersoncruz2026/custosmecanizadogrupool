import { createFileRoute, redirect } from "@tanstack/react-router";

// O app não tem página pública: a entrada leva ao Dashboard, que pede o login quando preciso.
export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "Análise de Mecanizado" },
      {
        name: "description",
        content: "Custo total e custo por km ou hora de cada máquina, a partir das planilhas mensais.",
      },
      { property: "og:title", content: "Análise de Mecanizado" },
      {
        property: "og:description",
        content: "Custo total e custo por km ou hora de cada máquina, a partir das planilhas mensais.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});
