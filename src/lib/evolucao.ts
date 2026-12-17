// Evolução mensal: custo total e R$/unidade de cada competência, com horas e km separados.
import { calcular, porUnidade, type MaquinaLinha, type Vinculo } from "./calc";
import type { Competencia, CustoEvolucao, MovimentoDb } from "./data";
import { fmtCompetencia } from "./format";

export type PontoEvolucao = {
  competencia: string;
  total: number;
  porKm: number | null;
  porHora: number | null;
  quantidade: number | null;
};

export function evolucaoMensal(entrada: {
  competencias: Competencia[];
  custos: CustoEvolucao[];
  movimentos: MovimentoDb[];
  vinculos: Vinculo[];
  coligada: string | null;
  /** Categoria por M, para o filtro poder usar a classificação do cadastro. */
  categorias?: ReadonlyMap<string, string>;
  /** Local por M, para o filtro de local. */
  locais?: ReadonlyMap<string, string>;
  filtro: (m: MaquinaLinha) => boolean;
}): PontoEvolucao[] {
  const { competencias, custos, movimentos, vinculos, coligada, categorias, locais, filtro } = entrada;
  return [...competencias]
    .sort((a, b) => a.ano - b.ano || a.mes - b.mes)
    .map((c) => {
      const r = calcular({
        agregados: custos
          .filter((x) => x.competencia_id === c.id && (!coligada || x.coligada === coligada))
          .map((x) => ({
            codigo: x.codigo,
            coligada: x.coligada,
            descricao_contabil: "",
            excluir_calculo: false,
            valor: x.valor,
            litros: x.litros,
          })),
        movimentos: movimentos.filter((m) => m.competencia_id === c.id),
        vinculos,
        colunas: [],
        ...(categorias ? { categorias } : {}),
        ...(locais ? { locais } : {}),
      });
      const linhas = r.maquinas.filter(filtro);
      const u = porUnidade(linhas, 0);
      return {
        competencia: fmtCompetencia(c),
        total: linhas.reduce((s, l) => s + l.total, 0),
        porKm: u.KM.porUnidade,
        porHora: u.HORA.porUnidade,
        quantidade: linhas.length === 1 ? (linhas[0]?.quantidade ?? null) : null,
      };
    });
}
