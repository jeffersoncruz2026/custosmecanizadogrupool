// Atualização da base de benchmark: botão manual e atualização automática mensal.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { atualizarBaseBenchmark, type VeiculoParaBenchmark } from "./benchmark";
import {
  BASE_BENCHMARK_VAZIA,
  combustivelDosAbastecimentos,
  mesclarBaseBenchmark,
  precisaAtualizarBenchmark,
  type BaseBenchmark,
  type BenchmarkVeiculo,
  type Vinculo,
} from "./calc";
import { benchmarkQ, lerAbastecimentos, salvarBenchmark } from "./data";

/** Uma atualização automática por aba do navegador, mesmo que a tela seja aberta de novo. */
let automaticaFeita = false;

export function useBenchmark(veiculos: VeiculoParaBenchmark[], vinculos: Vinculo[], opcoes: { automatica?: boolean } = {}) {
  const queryClient = useQueryClient();
  const { data: base = BASE_BENCHMARK_VAZIA, isSuccess, isPending } = useQuery(benchmarkQ);
  const [atualizando, setAtualizando] = useState(false);
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const emAndamento = useRef(false);

  async function atualizar(): Promise<boolean> {
    if (emAndamento.current) return false;
    emAndamento.current = true;
    setAtualizando(true);
    setErro(null);
    try {
      const inicio = new Date().toISOString();
      const atual = await queryClient.fetchQuery({ ...benchmarkQ, staleTime: 0 });
      const codigos = [...new Set([...veiculos.map((v) => v.codigo), ...Object.keys(atual.veiculos)])];
      const abastecimentos = await lerAbastecimentos(codigos, vinculos);
      const abastecidos = new Map(codigos.map((c) => [c, combustivelDosAbastecimentos(abastecimentos.get(c) ?? []).combustivel]));
      const nova = await atualizarBaseBenchmark(atual, veiculos, abastecidos, (feitos, total) => setProgresso({ feitos, total }));
      // Relê antes de gravar: uma validação feita durante a atualização não se perde.
      const gravada = await queryClient.fetchQuery({ ...benchmarkQ, staleTime: 0 });
      const final = mesclarBaseBenchmark(gravada, nova, inicio);
      const { error } = await salvarBenchmark(final);
      if (error) throw new Error(error.message);
      queryClient.setQueryData(benchmarkQ.queryKey, final);
      return true;
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      emAndamento.current = false;
      setAtualizando(false);
      setProgresso(null);
    }
  }

  /** Grava só os veículos alterados à mão, sobre a base mais recente do banco. */
  async function gravar(alterados: Record<string, BenchmarkVeiculo>) {
    const gravada = await queryClient.fetchQuery({ ...benchmarkQ, staleTime: 0 });
    const final: BaseBenchmark = { ...gravada, veiculos: { ...gravada.veiculos, ...alterados } };
    const { error } = await salvarBenchmark(final);
    if (error) throw new Error(error.message);
    queryClient.setQueryData(benchmarkQ.queryKey, final);
  }

  const podeAutomatica = opcoes.automatica !== false && isSuccess && veiculos.length > 0 && precisaAtualizarBenchmark(base, new Date());
  useEffect(() => {
    if (!podeAutomatica || automaticaFeita) return;
    automaticaFeita = true;
    void atualizar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [podeAutomatica]);

  return { base, carregando: isPending, atualizar, gravar, atualizando, progresso, erro };
}
