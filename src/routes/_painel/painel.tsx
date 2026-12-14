import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronsUpDown, Settings2 } from "lucide-react";

import { Cabecalho, SemDados, corSerie } from "@/components/analise";
import { CustosVeiculos } from "@/components/custos-veiculos";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MANUTENCAO, detalharVeiculos, resumoPainel } from "@/lib/calc";
import { useFiltros } from "@/lib/filtros";
import { fmtBRL, fmtCompetencia, fmtNum } from "@/lib/format";
import { useAnalise } from "@/lib/use-analise";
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

const TODOS = "__todos__";

function PainelCusto() {
  const a = useAnalise({ acumularMeses: true });
  const { alterar } = useFiltros();

  if (!a.competencia) {
    return (
      <>
        <Cabecalho titulo="Painel de Custo" />
        <SemDados />
      </>
    );
  }

  const categoria = a.filtroTipo && a.tipos.includes(a.filtroTipo) ? a.filtroTipo : null;
  const r = resumoPainel(a.todas, a.resultado.rateio, a.colunas.length, categoria);
  const nomesVeiculos = new Map<string, string>();
  for (const c of a.custosComp) if (c.nomecusto) nomesVeiculos.set(c.codigo, c.nomecusto);
  const veiculos = detalharVeiculos({ linhas: a.linhas, agregados: a.agregados, vinculos: a.vinculos, colunas: a.colunas, nomes: nomesVeiculos });
  const percentual = (valor: number) => (r.total === 0 ? "—" : `${fmtNum((valor / r.total) * 100, 1)}%`);
  const manter = (anterior: Record<string, unknown>) => anterior;

  const cartoes = [
    {
      nome: categoria ? `Custo total — ${categoria}` : "Custo total do período",
      valor: fmtBRL(r.total),
      cor: "var(--sidebar)",
      texto: "var(--sidebar)",
      textoCabecalho: "var(--sidebar-foreground)",
      detalhe: categoria
        ? `${fmtNum(r.maquinas)} máquinas na categoria`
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
    <section aria-label="Painel de custo" className="overflow-hidden border border-border bg-card shadow-card">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 px-3 pt-3 sm:px-4">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">Visão: {a.visao?.nome ?? "—"}</p>
          <h1 className="mt-1 text-lg font-bold text-sidebar uppercase sm:text-2xl">Painel de custo – Frota, Máquinas e Implementos</h1>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link to="/visoes" search={manter as never}>
            <Settings2 className="size-4" />
            <span className="hidden sm:inline">Configurar visão</span>
          </Link>
        </Button>
      </div>

      <div className="mt-3 grid gap-px border-y border-border bg-border xl:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="grid grid-cols-2 gap-px bg-border md:grid-cols-4">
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
            opcoes={a.tipos.map((t) => ({ valor: t, rotulo: t }))}
            aoMudar={(v) => alterar({ tipo: v === TODOS ? null : v })}
          />
        </div>
        <div className="bg-card px-3 py-2 text-xs">
          <p className="font-semibold">
            Último mês na base: <span className="font-normal">{a.competencias[0] ? fmtCompetencia(a.competencias[0]) : "—"}</span>
          </p>
          <p className="mt-1 text-muted-foreground">
            Em exibição: {a.rotuloCompetencia} · {a.filtroColigada ?? "Todas as coligadas"} · {categoria ?? "Todas as categorias"}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="grid min-w-[60rem] gap-px bg-border" style={{ gridTemplateColumns: `repeat(${cartoes.length}, minmax(0, 1fr))` }}>
          {cartoes.map((cartao, i) => (
            <article key={`${cartao.nome}-${i}`} className="min-w-0 bg-card">
              <h2
                className="flex min-h-10 items-center justify-center px-2 py-1.5 text-center text-[10px] font-bold tracking-wide uppercase"
                style={{ backgroundColor: cartao.cor, color: cartao.textoCabecalho }}
              >
                {cartao.nome}
              </h2>
              <p className="px-2 py-3 text-center font-display text-xl font-bold whitespace-nowrap tabular-nums" style={{ color: cartao.texto }}>
                {cartao.valor}
              </p>
              <p className="border-t border-border px-2 py-1.5 text-center text-[11px] text-muted-foreground">{cartao.detalhe}</p>
            </article>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-px border-t border-border bg-border md:grid-cols-4 2xl:grid-cols-8">
        <Secundario rotulo="Veículos – km/L" valor={fmtNum(r.km.consumo, 2)} detalhe="Consumo médio" />
        <Secundario rotulo="Veículos – R$/km" valor={fmtBRL(r.km.porUnidade)} detalhe="Custo por km rodado" />
        <Secundario rotulo="Máquinas – L/h" valor={fmtNum(r.hora.consumo, 2)} detalhe="Consumo médio" />
        <Secundario rotulo="Máquinas – R$/h" valor={fmtBRL(r.hora.porUnidade)} detalhe="Custo por hora" />
        <Secundario rotulo="Acima da média" valor={fmtNum(r.acima)} detalhe="Mais de 1,5x a média do tipo" alerta={r.acima > 0} />
        <Secundario rotulo="Sem uso c/ custo" valor={fmtNum(r.semUso)} detalhe="Com custo e sem km ou horas" alerta={r.semUso > 0} />
        <Secundario rotulo="Máquinas" valor={fmtNum(r.maquinas)} detalhe={categoria ?? "Todas as categorias"} />
        <Secundario
          rotulo="Rateio"
          valor={fmtBRL(r.rateio)}
          detalhe={r.rateioNoTotal ? "Sem máquina; incluído no total" : "Sem máquina; fora da categoria"}
        />
      </div>

      <CustosVeiculos linhas={veiculos} colunas={a.nomesColunas} />
    </section>
  );
}

function FiltroCompetencias({
  selecionadas,
  opcoes,
  aoMudar,
}: {
  selecionadas: string[];
  opcoes: { valor: string; rotulo: string }[];
  aoMudar: (ids: string[]) => void;
}) {
  const alternar = (id: string) => {
    const marcado = selecionadas.includes(id);
    if (marcado && selecionadas.length === 1) return;
    aoMudar(marcado ? selecionadas.filter((item) => item !== id) : [...selecionadas, id]);
  };
  const rotulo = selecionadas.length === 1
    ? (opcoes.find((o) => o.valor === selecionadas[0])?.rotulo ?? "1 mês selecionado")
    : `${selecionadas.length} meses selecionados`;

  return (
    <div className="grid min-w-0 content-start gap-1 bg-manutencao px-3 py-2 text-manutencao-foreground">
      <span className="text-[10px] font-semibold tracking-wide uppercase">Competência</span>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Competência do painel"
          className="flex h-8 min-w-0 items-center justify-between gap-2 rounded-none px-0 text-left text-sm font-semibold outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span className="truncate">{rotulo}</span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-70" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuLabel>Marque os meses para acumular</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => aoMudar(opcoes.map((o) => o.valor))}>Selecionar todos os meses</DropdownMenuItem>
          <DropdownMenuSeparator />
          {opcoes.map((opcao) => {
            const marcado = selecionadas.includes(opcao.valor);
            return (
              <DropdownMenuCheckboxItem
                key={opcao.valor}
                checked={marcado}
                disabled={marcado && selecionadas.length === 1}
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={() => alternar(opcao.valor)}
              >
                {opcao.rotulo}
              </DropdownMenuCheckboxItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function FiltroPainel({
  rotulo,
  valor,
  opcoes,
  aoMudar,
  todos,
}: {
  rotulo: string;
  valor: string;
  opcoes: { valor: string; rotulo: string }[];
  aoMudar: (valor: string) => void;
  todos?: string;
}) {
  return (
    <label className="grid min-w-0 content-start gap-1 bg-manutencao px-3 py-2 text-manutencao-foreground">
      <span className="text-[10px] font-semibold tracking-wide uppercase">{rotulo}</span>
      <Select value={valor} onValueChange={aoMudar}>
        <SelectTrigger aria-label={`${rotulo} do painel`} className="h-8 rounded-none border-0 bg-transparent px-0 text-sm font-semibold shadow-none focus:ring-0">
          <SelectValue placeholder="—" />
        </SelectTrigger>
        <SelectContent>
          {todos && <SelectItem value={TODOS}>{todos}</SelectItem>}
          {opcoes.map((opcao) => (
            <SelectItem key={opcao.valor} value={opcao.valor}>
              {opcao.rotulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}

function Secundario({ rotulo, valor, detalhe, alerta = false }: { rotulo: string; valor: string; detalhe: string; alerta?: boolean }) {
  return (
    <article className="min-w-0 bg-card">
      <h2
        className={cn(
          "px-3 py-1.5 text-center text-[10px] font-bold tracking-wide uppercase",
          alerta ? "bg-destructive text-destructive-foreground" : "bg-secondary text-secondary-foreground",
        )}
      >
        {rotulo}
      </h2>
      <p className={cn("px-3 pt-2 text-center font-display text-xl font-bold whitespace-nowrap tabular-nums", alerta && "text-destructive")}>{valor}</p>
      <p className="px-3 pt-1 pb-2 text-center text-[11px] text-muted-foreground">{detalhe}</p>
    </article>
  );
}
