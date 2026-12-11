// Filtros globais das páginas de análise, guardados no endereço da página.
import { getRouteApi } from "@tanstack/react-router";
import { z } from "zod";

export const filtrosSchema = z.object({
  comp: z.string().optional(),
  visao: z.string().optional(),
  col: z.string().optional(),
  tipo: z.string().optional(),
  un: z.string().optional(),
});

export type Filtros = z.infer<typeof filtrosSchema>;

const rota = getRouteApi("/_authenticated");

export function useFiltros() {
  const filtros = rota.useSearch();
  const navigate = rota.useNavigate();
  const alterar = (mudanca: { [K in keyof Filtros]?: string | null }) => {
    void navigate({
      to: ".",
      replace: true,
      search: (anterior) => {
        const novo: Record<string, string> = {};
        for (const [k, v] of Object.entries({ ...anterior, ...mudanca })) {
          if (typeof v === "string" && v !== "") novo[k] = v;
        }
        return novo;
      },
    });
  };
  return { filtros, alterar };
}
