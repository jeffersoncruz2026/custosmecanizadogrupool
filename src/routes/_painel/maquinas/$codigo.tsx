import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { BarraFiltros, COR_MANUTENCAO, Cabecalho, Indicador, Painel, corSerie } from "@/components/analise";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MANUTENCAO, colunaDoItem, mapaColunas, normalizarComplemento } from "@/lib/calc";
import { contasComplementoQ, evolucaoQ, lancamentosQ, type Lancamento } from "@/lib/data";
import { evolucaoMensal } from "@/lib/evolucao";
import { fmtBRL, fmtBRLCompacto, fmtData, fmtNum, fmtQtd, rotuloUnidade } from "@/lib/format";
import { useAnalise } from "@/lib/use-analise";

export const Route = createFileRoute("/_painel/maquinas/$codigo")({
  component: Detalhe,
  head: ({ params }) => ({
    meta: [
      { title: `Máquina ${params.codigo} — Análise de Mecanizado` },
      { name: "description", content: "Composição do custo, lançamentos e histórico mensal da máquina." },
      { property: "og:title", content: `Máquina ${params.codigo} — Análise de Mecanizado` },
      { property: "og:description", content: "Composição do custo, lançamentos e histórico mensal da máquina." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

const dica = { formatter: (v: number | string) => fmtBRL(Number(v)), contentStyle: { borderRadius: 8, fontSize: 12 } };

function Detalhe() {
  const { codigo } = Route.useParams();
  const a = useAnalise();
  const maquina = a.todas.find((m) => m.codigo === codigo);
  const codigos = [codigo, ...a.vinculos.filter((v) => v.codigo_km === codigo).map((v) => v.codigo_custo)];
  const { data: lancamentosTodos } = useSuspenseQuery(lancamentosQ(a.competencia?.id ?? null, codigos));
  const { data: contasSeparadas } = useSuspenseQuery(contasComplementoQ);
  // O histórico de todos os meses chega depois, sem segurar o resto da tela.
  const { data: serie } = useQuery(evolucaoQ);
  const lancamentos = a.filtroColigada ? lancamentosTodos.filter((l) => l.coligada === a.filtroColigada) : lancamentosTodos;

  const voltar = (
    <Link to="/maquinas" search={(s) => s} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" />
      Voltar para Máquinas
    </Link>
  );

  if (!maquina) {
    return (
      <>
        {voltar}
        <Cabecalho titulo={`Máquina ${codigo}`} />
        <BarraFiltros analise={a} campos={["col"]} />
        <p className="rounded-lg border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
          Esta máquina não tem custo nem movimento na competência {a.rotuloCompetencia || "selecionada"}.
        </p>
      </>
    );
  }

  const un = rotuloUnidade(maquina.unidade);
  const colunaDe = mapaColunas(a.colunas);
  const separadas = new Set(contasSeparadas);
  const grupos: { nome: string; cor: string; itens: Lancamento[] }[] = [
    ...a.nomesColunas.map((nome, i) => ({ nome, cor: corSerie(i), itens: [] as Lancamento[] })),
    { nome: MANUTENCAO, cor: COR_MANUTENCAO, itens: [] },
  ];
  for (const l of lancamentos) {
    const complemento = separadas.has(l.descricao_contabil) ? normalizarComplemento(l.complemento) : null;
    const i = colunaDoItem(colunaDe, l.descricao_contabil, complemento) ?? a.colunas.length;
    grupos[i]?.itens.push(l);
  }
  const pizza = [
    ...a.nomesColunas.map((nome, i) => ({ nome, valor: Math.max(0, maquina.colunas[i] ?? 0), cor: corSerie(i) })),
    { nome: MANUTENCAO, valor: Math.max(0, maquina.manutencao), cor: COR_MANUTENCAO },
  ].filter((p) => p.valor > 0);

  const historico = evolucaoMensal({
    competencias: a.competencias,
    custos: serie?.custos ?? [],
    movimentos: serie?.movimentos ?? [],
    vinculos: a.vinculos,
    coligada: a.filtroColigada,
    filtro: (m) => m.codigo === codigo,
  }).map((p) => ({ ...p, porUnidade: maquina.unidade === "KM" ? p.porKm : p.porHora }));

  return (
    <>
      {voltar}
      <Cabecalho titulo={`${maquina.codigoOriginal} · ${maquina.maquina}`} descricao={`${maquina.categoria} · competência ${a.rotuloCompetencia} · visão ${a.visao?.nome ?? "—"}`} />
      <BarraFiltros analise={a} campos={["col"]} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador rotulo={maquina.unidade === "HORA" ? "Horas trabalhadas" : maquina.unidade === "KM" ? "Km rodados" : "Km / horas"} valor={maquina.quantidade == null ? "—" : `${fmtQtd(maquina.quantidade)} ${un}`} detalhe={maquina.temMovimento ? undefined : "Sem lançamento de km ou horas"} />
        <Indicador destaque rotulo="Custo Total" valor={fmtBRL(maquina.total)} />
        <div className="relative">
          <Indicador rotulo={`R$/${maquina.unidade ? un : "unidade"}`} valor={maquina.porUnidade == null ? "—" : `${fmtBRL(maquina.porUnidade)}/${un}`} detalhe={maquina.porUnidade == null ? "Sem km ou horas para calcular" : undefined} />
          {maquina.porUnidade == null && <AlertTriangle className="absolute top-4 right-4 size-5 text-warning" aria-label="Sem km ou horas" />}
        </div>
        <Indicador rotulo="Consumo" valor={maquina.consumo == null ? "—" : `${fmtNum(maquina.consumo, 2)} ${maquina.unidade === "KM" ? "km/L" : "L/h"}`} detalhe={`${fmtNum(maquina.litros, 2)} litros de combustível`} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Painel titulo="Composição do custo" descricao={`Pela visão ${a.visao?.nome ?? "—"}`}>
          <div className="h-80">
            {pizza.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sem custo nesta competência.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pizza} dataKey="valor" nameKey="nome" innerRadius="45%" outerRadius="75%" paddingAngle={1}>
                    {pizza.map((p) => (
                      <Cell key={p.nome} fill={p.cor} />
                    ))}
                  </Pie>
                  <Tooltip {...dica} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Painel>

        <Painel titulo="Histórico mensal" descricao={`Custo Total e R$/${maquina.unidade ? un : "unidade"} por competência`}>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={historico} margin={{ left: 8, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="competencia" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="total" tickFormatter={(v: number) => fmtBRLCompacto(v)} tick={{ fontSize: 11 }} width={56} />
                <YAxis yAxisId="unidade" orientation="right" tickFormatter={(v: number) => fmtNum(v, 0)} tick={{ fontSize: 11 }} width={48} />
                <Tooltip {...dica} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar yAxisId="total" dataKey="total" name="Custo Total" fill="var(--chart-1)" maxBarSize={56} />
                <Line yAxisId="unidade" dataKey="porUnidade" name={`R$/${maquina.unidade ? un : "unidade"}`} stroke="var(--chart-2)" strokeWidth={2} connectNulls />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Painel>
      </div>

      <Painel titulo="Lançamentos" descricao={`${fmtNum(lancamentos.length)} lançamentos agrupados pelas colunas da visão`} className="mt-6">
        <Accordion type="multiple">
          {grupos.map((g, i) => {
            const soma = g.itens.reduce((s, l) => s + l.saldo, 0);
            return (
              <AccordionItem key={g.nome + i} value={`g${i}`}>
                <AccordionTrigger>
                  <span className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 pr-3 text-left">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: g.cor }} />
                      <span className="truncate">{g.nome}</span>
                      <span className="shrink-0 text-xs font-normal text-muted-foreground">{fmtNum(g.itens.length)} lanç.</span>
                    </span>
                    <span className="tabular-nums">{fmtBRL(soma)}</span>
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  {g.itens.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhum lançamento.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Data</TableHead>
                          <TableHead>Conta</TableHead>
                          <TableHead>Produto</TableHead>
                          <TableHead>Complemento</TableHead>
                          <TableHead>Histórico</TableHead>
                          <TableHead className="text-right">Qtd</TableHead>
                          <TableHead>Unid</TableHead>
                          <TableHead className="text-right">Valor</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {g.itens.map((l) => (
                          <TableRow key={l.id}>
                            <TableCell className="whitespace-nowrap">{fmtData(l.data)}</TableCell>
                            <TableCell className="whitespace-nowrap">{l.descricao_contabil}</TableCell>
                            <TableCell>{l.nomeproduto ?? "—"}</TableCell>
                            <TableCell>{l.complemento ?? "—"}</TableCell>
                            <TableCell>{l.historico ?? "—"}</TableCell>
                            <TableCell className="num">{l.quantidade ? fmtNum(l.quantidade, 2) : "—"}</TableCell>
                            <TableCell>{l.codund ?? "—"}</TableCell>
                            <TableCell className="num font-medium">{fmtBRL(l.saldo)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      </Painel>
    </>
  );
}
