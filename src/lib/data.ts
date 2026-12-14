// Leitura dos dados do Lovable Cloud para as telas de análise.
import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import type { Unidade } from "./calc";

const PAGINA = 1000;

type Resposta<T> = { data: T[] | null; error: { message: string } | null };

/** Busca todas as linhas de uma consulta, página a página (o limite por requisição é 1.000). */
export async function buscarTudo<T>(consulta: (de: number, ate: number) => PromiseLike<Resposta<T>>): Promise<T[]> {
  const tudo: T[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await consulta(de, de + PAGINA - 1);
    if (error) throw new Error(error.message);
    tudo.push(...(data ?? []));
    if (!data || data.length < PAGINA) return tudo;
  }
}

export type Competencia = Tables<"competencias">;
export type MovimentoDb = Omit<Tables<"maquinas_movimento">, "unidade"> & { unidade: Unidade };
export type CustoPorMaquina = {
  competencia_id: string;
  codigo: string;
  coligada: string | null;
  nomecusto: string | null;
  valor: number;
  litros: number;
  linhas: number;
};
export type AgregadoDb = {
  competencia_id: string;
  codigo: string | null;
  coligada: string | null;
  descricao_contabil: string;
  excluir_calculo: boolean;
  valor: number;
  litros: number;
  linhas: number;
  complemento: string | null;
};
export type Rateio = {
  competencia_id: string;
  nomecusto: string | null;
  coligada: string | null;
  valor: number;
  linhas: number;
};
export type VinculoDb = Tables<"vinculo_manual">;
export type MapaUnidade = { tipo: string; unidade: Unidade };
export type Visao = {
  id: string;
  nome: string;
  padrao: boolean;
  colunas: { nome: string; itens: string[] }[];
};
export type Lancamento = Tables<"custos_lancamentos">;

export const competenciasQ = queryOptions({
  queryKey: ["competencias"],
  queryFn: async (): Promise<Competencia[]> => {
    const { data, error } = await supabase
      .from("competencias")
      .select("*")
      .order("ano", { ascending: false })
      .order("mes", { ascending: false });
    if (error) throw new Error(error.message);
    return data;
  },
});

export const movimentosQ = queryOptions({
  queryKey: ["movimentos"],
  queryFn: () =>
    buscarTudo<MovimentoDb>((de, ate) =>
      supabase.from("maquinas_movimento").select("*").order("id").range(de, ate) as unknown as PromiseLike<
        Resposta<MovimentoDb>
      >,
    ),
});

export const custosPorMaquinaQ = queryOptions({
  queryKey: ["custos-por-maquina"],
  queryFn: () =>
    buscarTudo<CustoPorMaquina>((de, ate) =>
      supabase
        .from("v_custos_por_maquina")
        .select("*")
        .order("competencia_id")
        .order("codigo")
        .order("coligada")
        .range(de, ate) as unknown as PromiseLike<Resposta<CustoPorMaquina>>,
    ),
});

export const agregadosQ = (competenciaIds: string[]) =>
  queryOptions({
    queryKey: ["agregados", competenciaIds],
    queryFn: () =>
      competenciaIds.length === 0
        ? Promise.resolve<AgregadoDb[]>([])
        : buscarTudo<AgregadoDb>((de, ate) =>
            supabase
              .from("v_custos_agregados")
              .select("*")
              .in("competencia_id", competenciaIds)
              .order("competencia_id")
              .order("codigo")
              .order("descricao_contabil")
              .order("coligada")
              .order("excluir_calculo")
              .order("complemento")
              .range(de, ate) as unknown as PromiseLike<Resposta<AgregadoDb>>,
          ),
  });

export const rateiosQ = (competenciaIds: string[]) =>
  queryOptions({
    queryKey: ["rateios", competenciaIds],
    queryFn: () =>
      competenciaIds.length === 0
        ? Promise.resolve<Rateio[]>([])
        : buscarTudo<Rateio>((de, ate) =>
            supabase
              .from("v_rateios")
              .select("*")
              .in("competencia_id", competenciaIds)
              .order("competencia_id")
              .order("nomecusto")
              .order("coligada")
              .range(de, ate) as unknown as PromiseLike<Resposta<Rateio>>,
          ),
  });

export const descricoesQ = queryOptions({
  queryKey: ["descricoes"],
  queryFn: async (): Promise<string[]> => {
    const linhas = await buscarTudo<{ descricao_contabil: string | null }>((de, ate) =>
      supabase.from("v_descricoes").select("descricao_contabil").order("descricao_contabil").range(de, ate),
    );
    return linhas.map((l) => l.descricao_contabil ?? "");
  },
});

export const vinculosQ = queryOptions({
  queryKey: ["vinculos"],
  queryFn: async (): Promise<VinculoDb[]> => {
    const { data, error } = await supabase.from("vinculo_manual").select("*").order("codigo_custo");
    if (error) throw new Error(error.message);
    return data;
  },
});

export const mapaQ = queryOptions({
  queryKey: ["mapa-unidades"],
  queryFn: async (): Promise<MapaUnidade[]> => {
    const { data, error } = await supabase.from("mapa_unidades").select("*").order("tipo");
    if (error) throw new Error(error.message);
    return data.map((m) => ({ tipo: m.tipo, unidade: m.unidade === "HORA" ? "HORA" : "KM" }));
  },
});

export const visoesQ = queryOptions({
  queryKey: ["visoes"],
  queryFn: async (): Promise<Visao[]> => {
    const { data, error } = await supabase
      .from("visoes")
      .select("id, nome, padrao, criado_em, visao_colunas(id, ordem, nome_coluna, visao_coluna_itens(descricao_contabil))")
      .order("criado_em");
    if (error) throw new Error(error.message);
    return data.map((v) => ({
      id: v.id,
      nome: v.nome,
      padrao: v.padrao,
      colunas: [...v.visao_colunas]
        .sort((a, b) => a.ordem - b.ordem)
        .map((c) => ({
          nome: c.nome_coluna,
          itens: c.visao_coluna_itens.map((i) => i.descricao_contabil),
        })),
    }));
  },
});

export const lancamentosQ = (competenciaId: string | null, codigos: string[]) =>
  queryOptions({
    queryKey: ["lancamentos", competenciaId, codigos],
    queryFn: () =>
      competenciaId == null || codigos.length === 0
        ? Promise.resolve<Lancamento[]>([])
        : buscarTudo<Lancamento>((de, ate) =>
            supabase
              .from("custos_lancamentos")
              .select("*")
              .eq("competencia_id", competenciaId)
              .in("codigo", codigos)
              .eq("excluir_calculo", false)
              .order("data")
              .order("id")
              .range(de, ate),
          ),
  });

/** Contas que a visão separa pelo campo Complemento. */
export const contasComplementoQ = queryOptions({
  queryKey: ["contas-por-complemento"],
  queryFn: async (): Promise<string[]> => {
    const { data, error } = await supabase.from("contas_por_complemento").select("descricao_contabil").order("descricao_contabil");
    if (error) throw new Error(error.message);
    return data.map((c) => c.descricao_contabil);
  },
});

/** Complementos (sem a data) das contas separadas, de todas as competências. */
export const complementosQ = queryOptions({
  queryKey: ["complementos"],
  queryFn: () =>
    buscarTudo<{ descricao_contabil: string; complemento: string }>((de, ate) =>
      supabase
        .from("v_complementos")
        .select("descricao_contabil, complemento")
        .order("descricao_contabil")
        .order("complemento")
        .range(de, ate) as unknown as PromiseLike<Resposta<{ descricao_contabil: string; complemento: string }>>,
    ),
});
