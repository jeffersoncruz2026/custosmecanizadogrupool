import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Settings2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Cabecalho, SemDados, corSerie } from "@/components/analise";
import { CustosVeiculos } from "@/components/custos-veiculos";
import { Button } from "@/components/ui/button";
import { FiltroCompetencias, FiltroPainel, TODOS } from "@/components/filtros-painel";
import { MANUTENCAO, detalharVeiculos, filtrarCategoriaLocal, resumoPainel, type MaquinaLinha } from "@/lib/calc";
import { rateioReboqueQ } from "@/lib/data";
import { abasPainel } from "@/lib/exportar-painel";
import { useFiltros } from "@/lib/filtros";
import { fmtBRL, fmtCompetencia, fmtNum, periodoParaArquivo } from "@/lib/format";
import { baixarExcel } from "@/lib/planilha";
import { useAnalise } from "@/lib/use-analise";
import { useBenchmark } from "@/lib/use-benchmark";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_painel/painel")({
  component: PainelCusto,
  head: () => ({
    meta: [
      { title: "Painel de Custo — Análise de Mecanizado" },
      { name: "description", content: "Custo da frota, máquinas e implementos por coluna da visão, com filtro por categoria de veículo." },
      { property: "og:title", content: "Painel de Custo — Análise de Mecanizado" },
      { property: "og:description", content: "Custo da frota, máquinas e implementos por coluna da visão, com filtro por categoria de veículo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

function PainelCusto() {
  const a = useAnalise({ acumularMeses: true });
  const { alterar } = useFiltros();
  const queryClient = useQueryClient();
  const [exportando, setExportando] = useState(false);
  // O rateio dos semirreboques vem pronto do banco e não segura a tela.
  const { data: rateioReboque } = useQuery({
    ...rateioReboqueQ(
      a.competenciasSelecionadas.map((c) => c.id),
      a.filtroColigada,
    ),
    enabled: a.competenciasSelecionadas.length > 0,
  });

  // Benchmark de consumo: lido do banco; se a base tiver mais de 30 dias, atualiza em segundo plano.
  const veiculosKm = a.todas.filter((l) => l.unidade === "KM").map((l) => ({ codigo: l.codigo, nome: l.maquina || l.codigoOriginal }));
  const benchmark = useBenchmark(veiculosKm, a.vinculos);

  if (!a.competencia) {
    return (
      <>
        <Cabecalho titulo="Painel de Custo" />
        <SemDados />
      </>
    );
  }

  const categoria = a.filtroCategoria && a.categorias.includes(a.filtroCategoria) ? a.filtroCategoria : null;
  const local = a.filtroLocal && a.locais.includes(a.filtroLocal) ? a.filtroLocal : null;
  const filtroRotulo = [categoria, local].filter(Boolean).join(" · ");
  const r = resumoPainel(a.todas, a.resultado.rateio, a.colunas.length, categoria, local);
  // A tabela segue só os filtros visíveis no painel (coligada, categoria e local).
  const veiculos = detalharVeiculos({
    linhas: filtrarCategoriaLocal(a.todas, categoria, local),
    colunas: a.colunas,
    rateio: rateioReboque,
    benchmark: benchmark.base.veiculos,
  });
  const percentual = (valor: number) => (r.total === 0 ? "—" : `${fmtNum((valor / r.total) * 100, 1)}%`);
  const manter = (anterior: Record<string, unknown>) => anterior;

  /** Só os custos por veículo: a aba consolidada e uma aba para cada mês selecionado. */
  async function exportar() {
    setExportando(true);
    try {
      // O rateio do semirreboque é calculado no banco para cada período; sem ele o arquivo sairia incompleto.
      const periodo = async (nome: string, ids: string[], todas: MaquinaLinha[]) => {
        const rateio = await queryClient.ensureQueryData(rateioReboqueQ(ids, a.filtroColigada));
        const linhas = filtrarCategoriaLocal(todas, categoria, local);
        return {
          nome,
          veiculos: detalharVeiculos({ linhas, colunas: a.colunas, rateio, benchmark: benchmark.base.veiculos }),
          taxaReboque: rateio.taxa,
        };
      };
      const meses = a.linhasPorMes().sort((x, y) => x.competencia.ano - y.competencia.ano || x.competencia.mes - y.competencia.mes);
      const periodos = await Promise.all([
        periodo("Consolidado", a.competenciasSelecionadas.map((c) => c.id), a.todas),
        ...meses.map((m) => periodo(fmtCompetencia(m.competencia).replace("/", "-"), [m.competencia.id], m.todas)),
      ]);
      baixarExcel(`painel-de-custo-${periodoParaArquivo(a.competenciasSelecionadas)}.xlsx`, abasPainel(periodos, a.nomesColunas));
    } catch (e) {
      toast.error(`Não foi possível exportar: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setExportando(false);
    }
  }

  const cartoes = [
    {
      nome: filtroRotulo ? `Custo total — ${filtroRotulo}` : "Custo total do período",
      valor: fmtBRL(r.total),
      cor: "var(--sidebar)",
      texto: "var(--sidebar)",
      textoCabecalho: "var(--sidebar-foreground)",
      detalhe: filtroRotulo
        ? `${fmtNum(r.maquinas)} máquinas no filtro`
        : `${a.competenciasSelecionadas.length > 1 ? `${a.competenciasSelecionadas.length} meses acumulados · ` : ""}Máquinas + rateio`,
    },
    ...a.colunas.map((coluna, i) => ({
      nome: coluna.nome,
      valor: fmtBRL(r.colunas[i] ?? 0),
      cor: corSerie(i),
      texto: corSerie(i),
      textoCabecalho: [1, 4, 6].includes(i % 8) ? "var(--foreground)" : "var(--primary-foreground)",
      detalhe: `${percentual(r.colunas[i] ?? 0)} do total`,
    })),
    {
      nome: MANUTENCAO,
      valor: fmtBRL(r.manutencao),
      cor: "var(--chart-manutencao)",
      texto: "var(--muted-foreground)",
      textoCabecalho: "var(--foreground)",
      detalhe: `${percentual(r.manutencao)} do total`,
    },
    {
      nome: "Litros no período",
      valor: fmtNum(r.litros),
      cor: "var(--secondary)",
      texto: "var(--foreground)",
      textoCabecalho: "var(--secondary-foreground)",
      detalhe: "Combustível abastecido",
    },
  ];

  return (
    <section aria-label="Painel de custo" className="painel-custo space-y-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">Frota, máquinas e implementos</p>
          <h1 className="mt-1 text-2xl font-semibold text-foreground sm:text-3xl">Painel de Custo</h1>
          <p className="mt-1 text-xs text-muted-foreground">Visão: {a.visao?.nome ?? "—"}</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => void exportar()} disabled={exportando || benchmark.carregando} aria-label="Exportar Excel">
            <Download className="size-4" />
            <span className="hidden sm:inline">{exportando ? "Exportando…" : "Exportar Excel"}</span>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to="/visoes" search={manter as never} aria-label="Configurar visão">
              <Settings2 className="size-4" />
              <span className="hidden sm:inline">Configurar visão</span>
            </Link>
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-3 shadow-card sm:p-4">
        <div className="painel-custo-filtros grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <FiltroCompetencias
            selecionadas={a.competenciasSelecionadas.map((c) => c.id)}
            opcoes={a.competencias.map((c) => ({ valor: c.id, rotulo: fmtCompetencia(c) }))}
            aoMudar={(ids) => alterar({ comp: ids[0] ?? null, comps: ids.length > 1 ? ids.join(",") : null })}
          />
          <FiltroPainel
            rotulo="Visão"
            valor={a.visao?.id ?? ""}
            opcoes={a.visoes.map((v) => ({ valor: v.id, rotulo: v.padrao ? `${v.nome} (padrão)` : v.nome }))}
            aoMudar={(v) => alterar({ visao: v })}
          />
          <FiltroPainel
            rotulo="Coligada"
            todos="Todas"
            valor={a.filtroColigada ?? TODOS}
            opcoes={a.coligadas.map((c) => ({ valor: c, rotulo: c }))}
            aoMudar={(v) => alterar({ col: v === TODOS ? null : v })}
          />
          <FiltroPainel
            rotulo="Categoria"
            todos="Todas"
            valor={categoria ?? TODOS}
            opcoes={a.categorias.map((c) => ({ valor: c, rotulo: c }))}
            aoMudar={(v) => alterar({ cat: v === TODOS ? null : v })}
          />
          <FiltroPainel
            rotulo="Local"
            todos="Todos"
            valor={local ?? TODOS}
            opcoes={a.locais.map((l) => ({ valor: l, rotulo: l }))}
            aoMudar={(v) => alterar({ loc: v === TODOS ? null : v })}
          />
        </div>
        <div className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-border pt-3 text-[11px]">
          <p className="font-semibold">
            Último mês na base: <span className="font-normal">{a.competencias[0] ? fmtCompetencia(a.competencias[0]) : "—"}</span>
          </p>
          <p className="text-muted-foreground">
            Em exibição: {a.rotuloCompetencia} · {a.filtroColigada ?? "Todas as coligadas"} · {categoria ?? "Todas as categorias"} · {local ?? "Todos os locais"}
          </p>
        </div>
      </div>

      <div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
          {cartoes.map((cartao, i) => (
            <article
              key={`${cartao.nome}-${i}`}
              className={cn("relative min-w-0 overflow-hidden rounded-xl border p-4 shadow-card", i === 0 ? "border-sidebar bg-sidebar text-sidebar-foreground" : "border-border bg-card text-card-foreground")}
            >
              {i > 0 && <span aria-hidden="true" className="absolute inset-y-4 left-0 w-0.5 rounded-full" style={{ backgroundColor: cartao.cor }} />}
              <h2
                className={cn("text-[11px] font-medium", i === 0 ? "text-sidebar-foreground/80" : "text-muted-foreground")}
              >
                {cartao.nome}
              </h2>
              <p className="mt-2 font-display text-2xl font-semibold tracking-tight whitespace-nowrap tabular-nums">
                {cartao.valor}
              </p>
              <p className={cn("mt-2 text-[11px]", i === 0 ? "text-sidebar-foreground/70" : "text-muted-foreground")}>{cartao.detalhe}</p>
            </article>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 2xl:grid-cols-8">
        <Secundario rotulo="Veículos – km/L" valor={fmtNum(r.km.consumo, 2)} detalhe="Consumo médio" />
        <Secundario rotulo="Veículos – R$/km" valor={fmtBRL(r.km.porUnidade)} detalhe="Custo por km rodado" />
        <Secundario rotulo="Máquinas – L/h" valor={fmtNum(r.hora.consumo, 2)} detalhe="Consumo médio" />
        <Secundario rotulo="Máquinas – R$/h" valor={fmtBRL(r.hora.porUnidade)} detalhe="Custo por hora" />
        <Secundario rotulo="Acima da média" valor={fmtNum(r.acima)} detalhe="Mais de 1,5x a média da categoria" alerta={r.acima > 0} />
        <Secundario rotulo="Sem uso c/ custo" valor={fmtNum(r.semUso)} detalhe="Com custo e sem km ou horas" alerta={r.semUso > 0} />
        <Secundario rotulo="Máquinas" valor={fmtNum(r.maquinas)} detalhe={filtroRotulo || "Todas as categorias e locais"} />
        <Secundario
          rotulo="Rateio"
          valor={fmtBRL(r.rateio)}
          detalhe={r.rateioNoTotal ? "Sem máquina; incluído no total" : "Sem máquina; fora do filtro"}
        />
      </div>

      <CustosVeiculos linhas={veiculos} colunas={a.nomesColunas} rateio={rateioReboque} benchmarkAtualizadoEm={benchmark.base.atualizadoEm} />
    </section>
  );
}

function Secundario({ rotulo, valor, detalhe, alerta = false }: { rotulo: string; valor: string; detalhe: string; alerta?: boolean }) {
  return (
    <article className={cn("min-w-0 rounded-xl border p-3", alerta ? "border-destructive/20 bg-destructive/5" : "border-border bg-card")}>
      <h2
        className={cn(
          "text-[11px] font-medium",
          alerta ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {rotulo}
      </h2>
      <p className={cn("mt-2 font-display text-xl font-semibold whitespace-nowrap tabular-nums", alerta && "text-destructive")}>{valor}</p>
      <p className="mt-1 text-[11px] text-muted-foreground">{detalhe}</p>
    </article>
  );
}
