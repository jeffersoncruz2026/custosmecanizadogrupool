import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useIsMobile } from "@/hooks/use-mobile";
import { BarraFiltros, COR_MANUTENCAO, Cabecalho, Indicador, Painel, SemDados, corSerie } from "@/components/analise";
import { MANUTENCAO, porTipo, porUnidade, totalizar, type MaquinaLinha } from "@/lib/calc";
import { evolucaoQ } from "@/lib/data";
import { evolucaoMensal } from "@/lib/evolucao";
import { fmtBRL, fmtBRLCompacto, fmtNum, rotuloUnidade } from "@/lib/format";
import { useAnalise } from "@/lib/use-analise";

export const Route = createFileRoute("/_painel/dashboard")({
  component: Dashboard,
  head: () => ({
    meta: [
      { title: "Dashboard — Análise de Mecanizado" },
      { name: "description", content: "Resumo do custo das máquinas na competência selecionada." },
      { property: "og:title", content: "Dashboard — Análise de Mecanizado" },
      { property: "og:description", content: "Resumo do custo das máquinas na competência selecionada." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

const dica = { formatter: (v: number | string) => fmtBRL(Number(v)), contentStyle: { borderRadius: 8, fontSize: 12 } };

function Dashboard() {
  const a = useAnalise();
  // O histórico de todos os meses chega depois, sem segurar o resto da tela.
  const { data: serie } = useQuery(evolucaoQ);
  // No celular as barras ficam deitadas, com o nome do tipo legível ao lado.
  const celular = useIsMobile();
  if (!a.competencia) {
    return (
      <>
        <Cabecalho titulo="Dashboard" />
        <SemDados />
      </>
    );
  }
  const n = a.colunas.length;
  const total = totalizar(a.linhas, n);
  const unidades = porUnidade(a.linhas, n);
  // "Tipo" no Dashboard é a classificação do cadastro de categorias, não o tipo da planilha de km/horas.
  const tipos = porTipo(a.linhas, n, (l) => l.categoria, false);
  const comMovimento = a.linhas.filter((l) => l.temMovimento).length;

  const barras = tipos.map((g) => ({
    tipo: g.tipo,
    ...Object.fromEntries(a.nomesColunas.map((_, i) => [`c${i}`, g.colunas[i] ?? 0])),
    manut: g.manutencao,
  }));
  const pizza = [
    ...a.nomesColunas.map((nome, i) => ({ nome, valor: Math.max(0, total.colunas[i] ?? 0), cor: corSerie(i) })),
    { nome: MANUTENCAO, valor: Math.max(0, total.manutencao), cor: COR_MANUTENCAO },
  ].filter((p) => p.valor > 0);

  const top = (linhas: MaquinaLinha[], chave: (l: MaquinaLinha) => number | null) =>
    linhas
      .filter((l) => chave(l) != null)
      .sort((x, y) => (chave(y) ?? 0) - (chave(x) ?? 0))
      .slice(0, 10);
  const horas = a.linhas.filter((l) => l.unidade === "HORA");
  const kms = a.linhas.filter((l) => l.unidade === "KM");

  const evolucao = evolucaoMensal({
    competencias: a.competencias,
    custos: serie?.custos ?? [],
    movimentos: serie?.movimentos ?? [],
    vinculos: a.vinculos,
    coligada: a.filtroColigada,
    categorias: a.mapaCategorias,
    locais: a.mapaLocais,
    filtro: (m) =>
      (!a.filtroTipo || m.tipo === a.filtroTipo) &&
      (!a.filtroCategoria || m.categoria === a.filtroCategoria) &&
      (!a.filtroLocal || m.local === a.filtroLocal) &&
      (!a.filtroUnidade || m.unidade === a.filtroUnidade),
  });

  return (
    <>
      <Cabecalho titulo="Dashboard" descricao={`Competência ${a.rotuloCompetencia} · visão ${a.visao?.nome ?? "—"}`} />
      {/* O tipo da planilha só aparece se já veio filtrado de outra tela, para poder ser limpo. */}
      <BarraFiltros analise={a} campos={a.filtroTipo ? ["col", "tipo", "cat", "un"] : ["col", "cat", "un"]} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        <Indicador destaque rotulo="Custo total das máquinas" valor={fmtBRL(total.total)} detalhe={`${fmtNum(a.linhas.length)} máquinas com custo ou movimento`} />
        <Indicador rotulo="Custo dos centros de rateio" valor={fmtBRL(a.resultado.rateio.total)} detalhe="Sem código, não distribuído" />
        <Indicador rotulo="Máquinas com movimento" valor={fmtNum(comMovimento)} detalhe={`${fmtNum(unidades.HORA.n)} em horas · ${fmtNum(unidades.KM.n)} em km`} />
        <Indicador
          rotulo="Custo médio R$/km (veículos)"
          valor={unidades.KM.porUnidade == null ? "—" : fmtBRL(unidades.KM.porUnidade)}
          detalhe={`${fmtNum(unidades.KM.quantidade, 0)} km rodados`}
        />
        <Indicador
          rotulo="Custo médio R$/h (máquinas)"
          valor={unidades.HORA.porUnidade == null ? "—" : fmtBRL(unidades.HORA.porUnidade)}
          detalhe={`${fmtNum(unidades.HORA.quantidade, 0)} horas trabalhadas`}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Painel titulo="Custo por Tipo" descricao="Colunas da visão + Custo de Manutenção">
          <div className={celular ? undefined : "h-96"} style={celular ? { height: Math.max(320, barras.length * 30 + 140) } : undefined}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={barras}
                layout={celular ? "vertical" : "horizontal"}
                margin={celular ? { left: 0, right: 8, bottom: 8 } : { left: 8, right: 8, bottom: 40 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={celular} horizontal={!celular} />
                {/* Recharts não enxerga eixos dentro de fragmentos: cada eixo é um filho direto. */}
                {celular ? (
                  <XAxis type="number" tickFormatter={(v: number) => fmtBRLCompacto(v)} tick={{ fontSize: 10 }} />
                ) : (
                  <XAxis dataKey="tipo" tick={{ fontSize: 11 }} angle={-30} textAnchor="end" interval={0} />
                )}
                {celular ? (
                  <YAxis type="category" dataKey="tipo" tick={{ fontSize: 10 }} width={124} interval={0} />
                ) : (
                  <YAxis tickFormatter={(v: number) => fmtBRLCompacto(v)} tick={{ fontSize: 11 }} width={56} />
                )}
                <Tooltip {...dica} />
                <Legend verticalAlign="top" wrapperStyle={{ fontSize: 12 }} />
                {a.nomesColunas.map((nome, i) => (
                  <Bar key={nome + i} dataKey={`c${i}`} name={nome} stackId="s" fill={corSerie(i)} />
                ))}
                <Bar dataKey="manut" name={MANUTENCAO} stackId="s" fill={COR_MANUTENCAO} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Painel>

        <Painel titulo="Composição do custo" descricao="Participação de cada coluna da visão">
          <div className="h-96">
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
          </div>
        </Painel>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2 2xl:grid-cols-4">
        <Ranking titulo="Top 10 por Custo Total — HORA" linhas={top(horas, (l) => l.total)} valor={(l) => l.total} texto={(l) => fmtBRL(l.total)} />
        <Ranking titulo="Top 10 por Custo Total — KM" linhas={top(kms, (l) => l.total)} valor={(l) => l.total} texto={(l) => fmtBRL(l.total)} />
        <Ranking titulo="Top 10 por R$/h" linhas={top(horas, (l) => l.porUnidade)} valor={(l) => l.porUnidade ?? 0} texto={(l) => `${fmtBRL(l.porUnidade)}/h`} />
        <Ranking titulo="Top 10 por R$/km" linhas={top(kms, (l) => l.porUnidade)} valor={(l) => l.porUnidade ?? 0} texto={(l) => `${fmtBRL(l.porUnidade)}/km`} />
      </div>

      {serie && evolucao.length > 1 && (
        <Painel titulo="Evolução mensal" descricao="Custo Total e R$/unidade, com horas e km separados" className="mt-6">
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={evolucao} margin={{ left: 8, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="competencia" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="total" tickFormatter={(v: number) => fmtBRLCompacto(v)} tick={{ fontSize: 11 }} width={56} />
                <YAxis yAxisId="unidade" orientation="right" tickFormatter={(v: number) => fmtNum(v, 0)} tick={{ fontSize: 11 }} width={48} />
                <Tooltip {...dica} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line yAxisId="total" dataKey="total" name="Custo Total" stroke="var(--chart-1)" strokeWidth={2} />
                <Line yAxisId="unidade" dataKey="porHora" name="R$/h" stroke="var(--chart-2)" strokeWidth={2} connectNulls />
                <Line yAxisId="unidade" dataKey="porKm" name="R$/km" stroke="var(--chart-3)" strokeWidth={2} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Painel>
      )}
    </>
  );
}

function Ranking({
  titulo,
  linhas,
  valor,
  texto,
}: {
  titulo: string;
  linhas: MaquinaLinha[];
  valor: (l: MaquinaLinha) => number;
  texto: (l: MaquinaLinha) => string;
}) {
  const maior = Math.max(1, ...linhas.map(valor));
  return (
    <Painel titulo={titulo}>
      {linhas.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sem máquinas nesta unidade.</p>
      ) : (
        <ol className="space-y-2.5">
          {linhas.map((l, i) => (
            <li key={l.codigo}>
              <Link
                to="/maquinas/$codigo"
                params={{ codigo: l.codigo }}
                search={(anterior) => anterior}
                className="group block"
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-sm">
                  <span className="truncate group-hover:underline">
                    <span className="mr-2 text-xs text-muted-foreground tabular-nums">{i + 1}.</span>
                    {l.maquina || l.codigoOriginal}
                  </span>
                  <span className="font-medium tabular-nums">{texto(l)}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(2, (valor(l) / maior) * 100)}%` }} />
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {l.codigoOriginal} · {l.categoria} · {fmtNum(l.quantidade, 0)} {rotuloUnidade(l.unidade)}
                </p>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Painel>
  );
}
