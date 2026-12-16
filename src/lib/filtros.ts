// Filtros globais das páginas de análise, guardados no endereço da página.
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { z } from "zod";

export const filtrosSchema = z.object({
  comp: z.string().optional(),
  /** Meses acumulados do Painel de Custo, separados por vírgula. */
  comps: z.string().optional(),
  visao: z.string().optional(),
  col: z.string().optional(),
  tipo: z.string().optional(),
  /** Categoria do cadastro de categorias (filtro do Painel de Custo). */
  cat: z.string().optional(),
  /** Local do vínculo de máquinas por local (filtro do Painel de Custo). */
  loc: z.string().optional(),
  un: z.string().optional(),
});

export type Filtros = z.infer<typeof filtrosSchema>;

const rota = getRouteApi("/_painel");

export function useFiltros() {
  const filtros = rota.useSearch();
  // Sem "from": o "." precisa valer para a página aberta, não para o layout.
  const navigate = useNavigate();
  const alterar = (mudanca: { [K in keyof Filtros]?: string | null }) => {
    void navigate({
      to: ".",
      replace: true,
      search: ((anterior: Record<string, unknown>) => {
        const novo: Record<string, unknown> = { ...anterior };
        for (const [k, v] of Object.entries(mudanca)) {
          if (typeof v === "string" && v !== "") novo[k] = v;
          else delete novo[k];
        }
        return novo;
      }) as never,
    });
  };
  return { filtros, alterar };
}
