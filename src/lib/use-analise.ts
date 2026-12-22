// Junta dados e filtros no resultado que as páginas de análise mostram.
import { useSuspenseQueries } from "@tanstack/react-query";
import { useMemo } from "react";

import { calcular, ordenarCategorias, ordenarLocais, type Unidade } from "./calc";
import { analiseMesQ, categoriasQ, competenciasQ, responsaveisQ, vinculoLocaisQ, vinculosQ, visoesQ } from "./data";
import { useFiltros } from "./filtros";
import { fmtCompetencia } from "./format";

export function useAnalise(opcoes: { acumularMeses?: boolean } = {}) {
  const { filtros } = useFiltros();
  // As leituras pequenas saem juntas, não uma depois da outra.
  const [
    { data: competencias },
    { data: visoes },
    { data: vinculos },
    { data: cadastroCategorias },
    { data: cadastroLocais },
    { data: cadastroResponsaveis },
  ] = useSuspenseQueries({
    queries: [competenciasQ, visoesQ, vinculosQ, categoriasQ, vinculoLocaisQ, responsaveisQ],
  });

  const idsAcumulados = opcoes.acumularMeses ? (filtros.comps?.split(",").filter(Boolean) ?? []) : [];
  const competenciasSelecionadas = opcoes.acumularMeses && idsAcumulados.length > 0
    ? competencias.filter((c) => idsAcumulados.includes(c.id))
    : competencias.filter((c) => c.id === (filtros.comp ?? competencias[0]?.id));
  const competencia = competenciasSelecionadas[0] ?? competencias[0] ?? null;
  const selecionadas = competenciasSelecionadas.length > 0 ? competenciasSelecionadas : competencia ? [competencia] : [];
  const visao = visoes.find((v) => v.id === filtros.visao) ?? visoes.find((v) => v.padrao) ?? visoes[0] ?? null;
  const compIds = selecionadas.map((c) => c.id);

  // Uma consulta por mês marcado, em paralelo; mês já visto não é buscado de novo.
  const meses = useSuspenseQueries({ queries: compIds.map((id) => analiseMesQ(id)) });
  const chaveMeses = compIds.join(",");
  const versaoMeses = meses.map((m) => m.dataUpdatedAt).join(",");

  const coligada = filtros.col ?? null;
  const unidade: Unidade | null = filtros.un === "HORA" || filtros.un === "KM" ? filtros.un : null;
  const tipo = filtros.tipo ?? null;
  const categoria = filtros.cat ?? null;
  const local = filtros.loc ?? null;

  return useMemo(() => {
    const colunas = visao?.colunas ?? [];
    const categorias = new Map(Object.entries(cadastroCategorias));
    const locais = new Map(Object.entries(cadastroLocais));
    const responsaveis = new Map(Object.entries(cadastroResponsaveis));

    // Mesma regra para o período todo e para cada mês isolado (exportação mês a mês).
    const calcularMeses = (dados: typeof meses) => {
      const agregadosComp = dados.flatMap((m) => m.data.agregados);
      const rateiosComp = dados.flatMap((m) => m.data.rateios);
      const custosComp = dados.flatMap((m) => m.data.custos);
      const movimentos = dados.flatMap((m) => m.data.movimentos);
      const agregados = coligada ? agregadosComp.filter((a) => a.coligada === coligada) : agregadosComp;
      const rateios = coligada ? rateiosComp.filter((r) => r.coligada === coligada) : rateiosComp;
      const nomes = new Map<string, string>();
      for (const c of custosComp) if (c.nomecusto) nomes.set(c.codigo, c.nomecusto);
      const resultado = calcular({ agregados, movimentos, vinculos, colunas, nomes, categorias, locais, responsaveis });
      // Com filtro de coligada, as máquinas sem custo nela saem da lista.
      const base = coligada ? resultado.maquinas.filter((m) => m.temCusto) : resultado.maquinas;
      const linhas = base.filter(
        (m) =>
          (!tipo || m.tipo === tipo) &&
          (!categoria || m.categoria === categoria) &&
          (!local || m.local === local) &&
          (!unidade || m.unidade === unidade),
      );
      return { agregadosComp, rateiosComp, custosComp, movimentos, agregados, rateios, resultado, base, linhas };
    };
    const { agregadosComp, custosComp, movimentos, agregados, rateios, resultado, base, linhas } = calcularMeses(meses);

    const coligadas = [...new Set(agregadosComp.map((a) => a.coligada).filter((c): c is string => !!c))].sort();
    const tipos = [...new Set(resultado.maquinas.map((m) => m.tipo))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    const listaCategorias = ordenarCategorias(resultado.maquinas.map((m) => m.categoria));
    const listaLocais = ordenarLocais(resultado.maquinas.map((m) => m.local));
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
      /** Máquinas de cada mês selecionado, calculadas sob demanda: `linhas` com todos os filtros, `todas` só com o de coligada. */
      linhasPorMes: () =>
        meses.map((m, i) => {
          const mes = calcularMeses([m]);
          return { competencia: selecionadas[i]!, linhas: mes.linhas, todas: mes.base };
        }),
      /** Máquinas só com o filtro de coligada. */
      todas: base,
      agregados,
      rateios,
      custosComp: coligada ? custosComp.filter((c) => c.coligada === coligada) : custosComp,
      movimentos,
      vinculos,
      coligadas,
      tipos,
      /** Categorias do cadastro presentes nos dados, com "Pendente classificação" por último. */
      categorias: listaCategorias,
      /** Locais vinculados presentes nos dados, com "Sem local" por último. */
      locais: listaLocais,
      /** Categoria por M (cadastro de categorias). */
      mapaCategorias: categorias,
      /** Local por M (vínculo de locais). */
      mapaLocais: locais,
      filtroColigada: coligada,
      filtroTipo: tipo,
      filtroCategoria: categoria,
      filtroLocal: local,
      filtroUnidade: unidade,
    };
    // `meses` e `selecionadas` mudam de referência a cada render; as chaves abaixo dizem quando o conteúdo mudou.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [competencias, competencia, visoes, visao, vinculos, cadastroCategorias, cadastroLocais, cadastroResponsaveis, chaveMeses, versaoMeses, coligada, tipo, categoria, local, unidade]);
}

export type Analise = ReturnType<typeof useAnalise>;
