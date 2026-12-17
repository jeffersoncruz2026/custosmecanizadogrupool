import { Link } from "@tanstack/react-router";

import { MANUTENCAO, PENDENTE_CLASSIFICACAO, SEM_LOCAL, totalizarVeiculos, type BenchmarkLinha, type RateioReboque, type TotaisVeiculo, type VeiculoDetalhado } from "@/lib/calc";
import { fmtBRL, fmtNum, fmtQtd, rotuloUnidade } from "@/lib/format";

const dinheiro = (valor: number | null) => (valor == null || valor === 0 ? "—" : fmtBRL(valor));
const porUnidade = (valor: number | null, unidade: VeiculoDetalhado["unidade"]) =>
  valor == null ? "—" : `${fmtBRL(valor)}/${rotuloUnidade(unidade)}`;
const porKm = (valor: number | null) => (valor == null ? "—" : `${fmtBRL(valor)}/km`);

const CABECALHOS = [
  "M",
  "Patrimônio",
  "Km rodado / hr",
  "Quantidade litros",
  "Média km/L ou L/h",
  "Benchmark de Consumo cidade (km/L)",
  "Benchmark de Consumo estrada (km/L)",
  "Real × benchmark cidade",
  "Real × benchmark estrada",
  "Fonte do benchmark",
  MANUTENCAO,
  "Custo combustível + manutenção",
  "Custo km (ou R$/h)",
  "Custo total",
  "Custo Reboque (R$)",
  "Custo Semi Reboque / km",
  "Custo Total km + Semi Reboque",
  "Unid.",
];

export function CustosVeiculos({
  linhas,
  colunas,
  rateio,
  benchmarkAtualizadoEm,
}: {
  linhas: VeiculoDetalhado[];
  colunas: string[];
  rateio?: RateioReboque | null | undefined;
  /** Data da última atualização da base de benchmark. */
  benchmarkAtualizadoEm?: string | null | undefined;
}) {
  const cabecalhos = [...CABECALHOS.slice(0, 2), ...colunas, ...CABECALHOS.slice(2)];
  const ordenadas = [...linhas].sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
  const totais = (["KM", "HORA", null] as const)
    .map((unidade) => ({ unidade, total: totalizarVeiculos(ordenadas.filter((l) => l.unidade === unidade)) }))
    .filter((g) => g.total.n > 0);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-end justify-between gap-3 p-4 sm:p-5">
        <div>
          <h2 className="text-base font-semibold text-foreground">Custos por veículo</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Custos conforme as colunas da visão salva e os filtros selecionados no painel.</p>
        </div>
        <p className="max-w-md text-[11px] leading-relaxed text-muted-foreground">
          O custo dos semirreboques é rateado pelo km dos cavalos, sem somar ao custo total. Os totais de km e horas ficam separados.
          <span className="mt-1 block">
            Benchmark de Consumo: valores oficiais das tabelas PBEV/INMETRO (urbano e rodoviário), obtidos pela API ConsumoCarros e guardados no
            banco
            {benchmarkAtualizadoEm ? ` (atualizado em ${new Date(benchmarkAtualizadoEm).toLocaleDateString("pt-BR")})` : " (ainda não atualizado)"}.
            Veículo leve flex é sempre comparado com o valor oficial do etanol. Veículos fora da PBEV (ex.: caminhões) usam a referência
            manual cadastrada com fonte. Diferença positiva = rende mais que a referência.
          </span>
        </p>
      </div>

      <div className="max-h-[42rem] overflow-auto border-t border-border">
        <table className="w-full min-w-[140rem] border-collapse bg-card text-xs">
          <thead className="sticky top-0 z-10 bg-secondary text-secondary-foreground">
            <tr>
              {cabecalhos.map((cabecalho, i) => (
                <th
                  key={cabecalho}
                  scope="col"
                  className={`h-14 border-r border-border px-3 py-2 text-[10px] leading-tight font-semibold uppercase last:border-r-0 ${
                    i === 1 ? "min-w-44 text-left sm:min-w-64" : i >= 2 ? "min-w-28 text-right" : "text-left"
                  }`}
                >
                  {cabecalho}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {totais.map((g) => (
              <LinhaTotal key={g.unidade ?? "sem-movimento"} unidade={g.unidade} total={g.total} colunas={colunas} taxa={rateio?.taxa ?? null} />
            ))}
            {ordenadas.map((l) => (
              <tr key={l.codigo} className="border-t border-border transition-colors even:bg-muted/30 hover:bg-accent/60">
                <td className="px-2 py-1.5 font-medium whitespace-nowrap tabular-nums">
                  <Link
                    to="/maquinas/$codigo"
                    params={{ codigo: l.codigo }}
                    search={(anterior) => anterior}
                    className="font-semibold text-primary hover:underline"
                  >
                    {l.codigoOriginal}
                  </Link>
                </td>
                <td className="max-w-72 px-2 py-1.5" title={l.maquina}>
                  <span className="block truncate uppercase">{l.maquina || l.codigoOriginal}</span>
                  <span
                    className={`block truncate text-[10px] ${l.categoria === PENDENTE_CLASSIFICACAO ? "font-medium text-destructive" : "text-muted-foreground"}`}
                  >
                    {l.categoria}
                    <span className={l.local === SEM_LOCAL ? "text-muted-foreground" : "text-foreground/70"}> · {l.local}</span>
                  </span>
                  {l.responsavel && (
                    <span className="block truncate text-[10px] text-foreground/70" title="Motorista/Responsável">
                      Resp.: {l.responsavel}
                    </span>
                  )}
                </td>
                {colunas.map((nome, i) => <Numero key={`${nome}-${i}`} valor={fmtBRL(l.colunas[i] ?? 0)} />)}
                <Numero valor={fmtQtd(l.quantidade)} />
                <Numero valor={l.litros === 0 ? "—" : fmtQtd(l.litros)} />
                <Numero valor={l.consumo == null ? "—" : `${fmtNum(l.consumo, 2)} ${l.unidade === "KM" ? "km/L" : "L/h"}`} />
                <ColunasBenchmark b={l.benchmark} />
                <Numero valor={dinheiro(l.custoManutencao)} />
                <Numero valor={dinheiro(l.combustivelManutencao)} />
                <Numero valor={porUnidade(l.porUnidade, l.unidade)} />
                <Numero valor={dinheiro(l.total)} forte />
                <Numero valor={l.reboque == null ? "—" : fmtBRL(l.reboque)} />
                <Numero valor={porKm(l.reboquePorKm)} />
                <Numero valor={porKm(l.totalComReboquePorKm)} />
                <td className="px-2 py-1.5 text-center whitespace-nowrap">{rotuloUnidade(l.unidade)}</td>
              </tr>
            ))}
            {ordenadas.length === 0 && (
              <tr className="border-t border-border">
                <td colSpan={cabecalhos.length} className="px-4 py-10 text-center text-muted-foreground">
                  Nenhum veículo encontrado com esses filtros.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const NOME_COMBUSTIVEL = { gasolina: "gasolina", etanol: "etanol", diesel: "diesel" } as const;

const percentual = (v: number | null) => (v == null ? "—" : `${v > 0 ? "+" : ""}${fmtNum(v, 1)}%`);

/** Benchmark oficial (PBEV/INMETRO) e comparação com o consumo real. */
function ColunasBenchmark({ b }: { b: BenchmarkLinha | null }) {
  if (!b) {
    return (
      <>
        {Array.from({ length: 5 }, (_, i) => (
          <Numero key={i} valor="—" />
        ))}
      </>
    );
  }
  const r = b.registro;
  if (b.status === "manual") return <ColunasReferenciaManual b={b} cor={(v) => (v == null ? "" : v < 0 ? "text-destructive" : "text-primary")} />;
  const referencia = [r.fonte.pagina != null ? `p. ${r.fonte.pagina}` : null, r.fonte.linha != null ? `linha ${r.fonte.linha}` : null]
    .filter(Boolean)
    .join(", ");
  const detalhe = [
    `${r.marca} ${r.modelo} ${r.versao} ${r.motor}`.trim(),
    `${r.fonte.documento}${referencia ? ` (${referencia})` : ""}`,
    `Combustível comparado: ${NOME_COMBUSTIVEL[b.combustivel]}`,
    b.status === "validado"
      ? "Identificação validada manualmente"
      : b.status === "sugerido"
        ? "Sugestão: mais de uma versão oficial combina com a descrição; valide em Administrador > Benchmark de consumo"
        : "Identificação automática",
  ].join("\n");
  const cor = (v: number | null) => (v == null ? "" : v < 0 ? "text-destructive" : "text-primary");
  return (
    <>
      <ValorBenchmark valor={b.cidade} combustivel={b.combustivel} />
      <ValorBenchmark valor={b.estrada} combustivel={b.combustivel} />
      <td className={`px-2 py-1.5 text-right whitespace-nowrap tabular-nums ${cor(b.difCidade)}`}>{percentual(b.difCidade)}</td>
      <td className={`px-2 py-1.5 text-right whitespace-nowrap tabular-nums ${cor(b.difEstrada)}`}>{percentual(b.difEstrada)}</td>
      <td className="px-2 py-1.5 text-right whitespace-nowrap" title={detalhe}>
        {r.fonte.url ? (
          <a href={r.fonte.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
            {r.fonte.nome} {r.anoTabela}
          </a>
        ) : (
          `${r.fonte.nome} ${r.anoTabela}`
        )}
        <span className="block text-[10px] text-muted-foreground">
          {NOME_COMBUSTIVEL[b.combustivel]}
          {referencia ? ` · ${referencia}` : ""}
          {b.status === "validado" ? " · validado" : b.status === "automatico" ? " · automático" : ""}
        </span>
        {b.status === "sugerido" && <span className="block text-[10px] font-medium text-warning-foreground">sugerido · validar</span>}
      </td>
    </>
  );
}

/** Referência informada à mão (veículo fora da PBEV), com a fonte que a pessoa registrou. */
function ColunasReferenciaManual({ b, cor }: { b: BenchmarkLinha; cor: (v: number | null) => string }) {
  const r = b.registro;
  const detalhe = [`Referência manual (fora da tabela PBEV/INMETRO)`, `Fonte: ${r.fonte.documento}`, `Combustível comparado: ${NOME_COMBUSTIVEL[b.combustivel]}`].join("\n");
  return (
    <>
      <ValorBenchmark valor={b.cidade} combustivel={b.combustivel} />
      <ValorBenchmark valor={b.estrada} combustivel={b.combustivel} />
      <td className={`px-2 py-1.5 text-right whitespace-nowrap tabular-nums ${cor(b.difCidade)}`}>{percentual(b.difCidade)}</td>
      <td className={`px-2 py-1.5 text-right whitespace-nowrap tabular-nums ${cor(b.difEstrada)}`}>{percentual(b.difEstrada)}</td>
      <td className="px-2 py-1.5 text-right whitespace-nowrap" title={detalhe}>
        {r.fonte.url ? (
          <a href={r.fonte.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
            {r.fonte.nome}
          </a>
        ) : (
          r.fonte.nome
        )}
        <span className="block max-w-48 truncate text-[10px] text-muted-foreground">{r.fonte.documento}</span>
      </td>
    </>
  );
}

/** Valor oficial com o combustível ao lado: flex na gasolina e no etanol têm tabelas diferentes. */
function ValorBenchmark({ valor, combustivel }: { valor: number | null; combustivel: BenchmarkLinha["combustivel"] }) {
  return (
    <td className="px-2 py-1.5 text-right whitespace-nowrap tabular-nums" title={`Valor oficial para ${NOME_COMBUSTIVEL[combustivel]}`}>
      {valor == null ? "—" : fmtNum(valor, 1)}
      <span className="block text-[10px] text-muted-foreground">{NOME_COMBUSTIVEL[combustivel]}</span>
    </td>
  );
}

function Numero({ valor, forte = false }: { valor: string; forte?: boolean }) {
  return <td className={`px-2 py-1.5 text-right whitespace-nowrap tabular-nums ${forte ? "font-semibold" : ""}`}>{valor}</td>;
}

function LinhaTotal({
  unidade,
  total,
  colunas,
  taxa,
}: {
  unidade: VeiculoDetalhado["unidade"];
  total: TotaisVeiculo;
  colunas: string[];
  taxa: number | null;
}) {
  const rotulo = unidade === "KM" ? "TOTAL — KM" : unidade === "HORA" ? "TOTAL — HORAS" : "TOTAL — SEM KM/HORAS";
  return (
    <tr className="bg-secondary font-semibold text-secondary-foreground">
      <td className="px-2 py-1.5 whitespace-nowrap">{rotulo}</td>
      <td className="px-2 py-1.5">{fmtNum(total.n)} veículos</td>
      {colunas.map((nome, i) => <Numero key={`${nome}-${i}`} valor={fmtBRL(total.colunas[i] ?? 0)} />)}
      <Numero valor={unidade == null ? "—" : fmtQtd(total.quantidade)} />
      <Numero valor={total.litros === 0 ? "—" : fmtQtd(total.litros)} />
      <Numero valor={total.consumo == null ? "—" : `${fmtNum(total.consumo, 2)} ${unidade === "KM" ? "km/L" : "L/h"}`} />
      {Array.from({ length: 5 }, (_, i) => (
        <Numero key={`benchmark-${i}`} valor="—" />
      ))}
      <Numero valor={dinheiro(total.custoManutencao)} />
      <Numero valor={dinheiro(total.combustivelManutencao)} />
      <Numero valor={porUnidade(total.porUnidade, unidade)} />
      <Numero valor={dinheiro(total.total)} />
      <Numero valor={unidade === "KM" && taxa != null ? fmtBRL(total.reboque) : "—"} />
      <Numero valor={unidade === "KM" ? porKm(taxa) : "—"} />
      <Numero valor={porKm(total.totalComReboquePorKm)} />
      <td className="px-2 py-1.5 text-center">{rotuloUnidade(unidade)}</td>
    </tr>
  );
}
