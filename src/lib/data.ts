// Leitura dos dados do Lovable Cloud para as telas de análise.
import { keepPreviousData, queryOptions } from "@tanstack/react-query";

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

export type CustoEvolucao = Pick<CustoPorMaquina, "competencia_id" | "codigo" | "coligada" | "valor" | "litros">;
export type AnaliseMes = {
  agregados: AgregadoDb[];
  rateios: Rateio[];
  custos: CustoPorMaquina[];
  movimentos: MovimentoDb[];
};
export type Evolucao = { custos: CustoEvolucao[]; movimentos: MovimentoDb[] };

/** Tudo o que as telas precisam de um mês, numa única consulta (fica guardado por mês). */
export const analiseMesQ = (competenciaId: string) =>
  queryOptions({
    queryKey: ["analise-mes", competenciaId],
    queryFn: async (): Promise<AnaliseMes> => {
      const { data, error } = await supabase.rpc("ler_analise", { p_competencia: competenciaId });
      if (error) throw new Error(error.message);
      return data as unknown as AnaliseMes;
    },
  });

/** Custo por máquina e km/horas de todos os meses, só para os gráficos de evolução. */
export const evolucaoQ = queryOptions({
  queryKey: ["evolucao"],
  queryFn: async (): Promise<Evolucao> => {
    const { data, error } = await supabase.rpc("ler_evolucao");
    if (error) throw new Error(error.message);
    return data as unknown as Evolucao;
  },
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

export type SemirreboqueResumo = {
  codigo: string;
  nome: string | null;
  tipo: string | null;
  custo: number;
  tem_custo: boolean;
  /** Falso quando o M não aparece mais em nenhum dado importado. */
  cadastrado: boolean;
};
export type CavaloResumo = {
  codigo: string;
  nome: string | null;
  tipo: string | null;
  km: number;
  custo_reboque: number;
  cadastrado: boolean;
};
export type RateioReboqueDb = {
  custo_semirreboques: number;
  km_cavalos: number;
  taxa: number;
  nao_rateado: number;
  semirreboques: SemirreboqueResumo[];
  /** Cavalos mecânicos marcados à mão, com o km do período. */
  cavalos: CavaloResumo[];
};

/** Rateio dos semirreboques pelo km dos cavalos, calculado no banco para os meses e a coligada do filtro. */
export const rateioReboqueQ = (competenciaIds: string[], coligada: string | null) =>
  queryOptions({
    queryKey: ["rateio-reboque", competenciaIds, coligada],
    queryFn: async (): Promise<RateioReboqueDb> => {
      const { data, error } = await supabase.rpc("ler_rateio_reboque", {
        p_competencias: competenciaIds,
        ...(coligada ? { p_coligada: coligada } : {}),
      });
      if (error) throw new Error(error.message);
      return data as unknown as RateioReboqueDb;
    },
    placeholderData: keepPreviousData,
  });

export type Patrimonio = { codigo: string; nome: string | null; tipo: string | null };

/** Todos os M conhecidos nos dados importados. */
export const patrimoniosQ = queryOptions({
  queryKey: ["patrimonios"],
  queryFn: () =>
    buscarTudo<Patrimonio>((de, ate) =>
      supabase.from("v_patrimonios").select("codigo, nome, tipo").order("codigo").range(de, ate) as unknown as PromiseLike<Resposta<Patrimonio>>,
    ),
});

/** Chave da tabela `parametros` que guarda o cadastro de categorias (JSON { M: categoria }). */
const CHAVE_CATEGORIAS = "categorias_veiculo";

export type CadastroCategorias = Record<string, string>;

/** Cadastro de categorias por M. Quem não está nele aparece como "Pendente classificação". */
export const categoriasQ = queryOptions({
  queryKey: ["categorias-veiculo"],
  queryFn: async (): Promise<CadastroCategorias> => {
    const { data, error } = await supabase.from("parametros").select("valor").eq("chave", CHAVE_CATEGORIAS).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return {};
    try {
      const lido = JSON.parse(data.valor) as unknown;
      if (lido == null || typeof lido !== "object" || Array.isArray(lido)) return {};
      return Object.fromEntries(
        Object.entries(lido).filter((e): e is [string, string] => typeof e[1] === "string" && e[1].trim() !== ""),
      );
    } catch {
      return {};
    }
  },
});

/** Grava o cadastro inteiro de categorias. */
export async function salvarCategorias(cadastro: CadastroCategorias) {
  const ordenado = Object.fromEntries(Object.entries(cadastro).sort(([a], [b]) => a.localeCompare(b, "pt-BR", { numeric: true })));
  return supabase.from("parametros").upsert({ chave: CHAVE_CATEGORIAS, valor: JSON.stringify(ordenado) });
}

/** Chave da tabela `parametros` com as categorias criadas à mão (JSON com a lista de nomes). */
const CHAVE_LISTA_CATEGORIAS = "categorias_lista";

/** Categorias cadastradas à mão, mesmo que nenhum veículo as use ainda. */
export const listaCategoriasQ = queryOptions({
  queryKey: ["categorias-lista"],
  queryFn: async (): Promise<string[]> => {
    const { data, error } = await supabase.from("parametros").select("valor").eq("chave", CHAVE_LISTA_CATEGORIAS).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return [];
    try {
      const lido = JSON.parse(data.valor) as unknown;
      return Array.isArray(lido) ? lido.filter((c): c is string => typeof c === "string" && c.trim() !== "") : [];
    } catch {
      return [];
    }
  },
});

/** Grava a lista de categorias criadas à mão. */
export async function salvarListaCategorias(lista: string[]) {
  const ordenada = [...new Set(lista)].sort((a, b) => a.localeCompare(b, "pt-BR"));
  return supabase.from("parametros").upsert({ chave: CHAVE_LISTA_CATEGORIAS, valor: JSON.stringify(ordenada) });
}
