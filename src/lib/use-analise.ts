// Junta dados e filtros no resultado que as páginas de análise mostram.
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { calcular, type Unidade } from "./calc";
import {
  agregadosQ,
  competenciasQ,
  custosPorMaquinaQ,
  movimentosQ,
  rateiosQ,
  vinculosQ,
  visoesQ,
} from "./data";
import { useFiltros } from "./filtros";
import { fmtCompetencia } from "./format";

export function useAnalise(opcoes: { acumularMeses?: boolean } = {}) {
  const { filtros } = useFiltros();
  const { data: competencias } = useSuspenseQuery(competenciasQ);
  const { data: visoes } = useSuspenseQuery(visoesQ);
  const { data: movimentosTodos } = useSuspenseQuery(movimentosQ);
  const { data: custosTodos } = useSuspenseQuery(custosPorMaquinaQ);
  const { data: vinculos } = useSuspenseQuery(vinculosQ);

  const idsAcumulados = opcoes.acumularMeses ? (filtros.comps?.split(",").filter(Boolean) ?? []) : [];
  const competenciasSelecionadas = opcoes.acumularMeses && idsAcumulados.length > 0
    ? competencias.filter((c) => idsAcumulados.includes(c.id))
    : competencias.filter((c) => c.id === (filtros.comp ?? competencias[0]?.id));
  const competencia = competenciasSelecionadas[0] ?? competencias[0] ?? null;
  const selecionadas = competenciasSelecionadas.length > 0 ? competenciasSelecionadas : competencia ? [competencia] : [];
  const visao = visoes.find((v) => v.id === filtros.visao) ?? visoes.find((v) => v.padrao) ?? visoes[0] ?? null;
  const compIds = selecionadas.map((c) => c.id);

  const { data: agregadosComp } = useSuspenseQuery(agregadosQ(compIds));
  const { data: rateiosComp } = useSuspenseQuery(rateiosQ(compIds));

  const coligada = filtros.col ?? null;
  const unidade: Unidade | null = filtros.un === "HORA" || filtros.un === "KM" ? filtros.un : null;
  const tipo = filtros.tipo ?? null;

  return useMemo(() => {
    const colunas = visao?.colunas ?? [];
    const ids = new Set(compIds);
    const movimentos = movimentosTodos.filter((m) => ids.has(m.competencia_id));
    const custosComp = custosTodos.filter((c) => ids.has(c.competencia_id));
    const agregados = coligada ? agregadosComp.filter((a) => a.coligada === coligada) : agregadosComp;
    const rateios = coligada ? rateiosComp.filter((r) => r.coligada === coligada) : rateiosComp;
    const nomes = new Map<string, string>();
    for (const c of custosComp) if (c.nomecusto) nomes.set(c.codigo, c.nomecusto);

    const resultado = calcular({ agregados, movimentos, vinculos, colunas, nomes });
    // Com filtro de coligada, as máquinas sem custo nela saem da lista.
    const base = coligada ? resultado.maquinas.filter((m) => m.temCusto) : resultado.maquinas;
    const linhas = base.filter((m) => (!tipo || m.tipo === tipo) && (!unidade || m.unidade === unidade));

    const coligadas = [...new Set(agregadosComp.map((a) => a.coligada).filter((c): c is string => !!c))].sort();
    const tipos = [...new Set(resultado.maquinas.map((m) => m.tipo))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    const nomesColunas = colunas.map((c) => c.nome);

    return {
      competencias,
      competencia,
      competenciasSelecionadas: selecionadas,
      rotuloCompetencia: selecionadas.map(fmtCompetencia).join(", "),
      visoes,
      visao,
      colunas,
      nomesColunas,
      resultado,
      /** Máquinas depois de todos os filtros. */
      linhas,
      /** Máquinas só com o filtro de coligada. */
      todas: base,
      agregados,
      rateios,
      custosComp: coligada ? custosComp.filter((c) => c.coligada === coligada) : custosComp,
      movimentos,
      movimentosTodos,
      custosTodos,
      vinculos,
      coligadas,
      tipos,
      filtroColigada: coligada,
      filtroTipo: tipo,
      filtroUnidade: unidade,
    };
  }, [competencias, competencia, selecionadas, compIds, visoes, visao, movimentosTodos, custosTodos, vinculos, agregadosComp, rateiosComp, coligada, tipo, unidade]);
}

export type Analise = ReturnType<typeof useAnalise>;
