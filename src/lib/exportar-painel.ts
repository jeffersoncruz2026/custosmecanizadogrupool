// Monta as abas do Excel do Painel de Custo com os valores já calculados em calc.ts; nada é recalculado aqui.
import { MANUTENCAO, totalizarVeiculos, type BenchmarkLinha, type VeiculoDetalhado } from "./calc";
import { rotuloUnidade } from "./format";

export type Linha = (string | number | null)[];

const NOME_COMBUSTIVEL = { gasolina: "gasolina", etanol: "etanol", diesel: "diesel" } as const;
const SITUACAO = {
  automatico: "Automático",
  validado: "Validado",
  sugerido: "Sugerido · validar",
  manual: "Referência manual",
} as const;

const colunasBenchmark = (b: BenchmarkLinha | null): Linha => {
  if (!b) return [null, null, null, null, null, null, null];
  const f = b.registro.fonte;
  const fonte =
    b.status === "manual"
      ? [f.nome, f.documento]
      : [`${f.nome} ${b.registro.anoTabela}`, f.documento, f.pagina != null ? `p. ${f.pagina}` : null, f.linha != null ? `linha ${f.linha}` : null];
  return [b.cidade, b.estrada, b.difCidade, b.difEstrada, NOME_COMBUSTIVEL[b.combustivel], fonte.filter(Boolean).join(" · "), SITUACAO[b.status]];
};

const unidadeConsumo = (unidade: VeiculoDetalhado["unidade"]) => (unidade === "KM" ? "km/L" : "L/h");

/** Uma aba do Excel: os custos por veículo de um período (um mês ou o acumulado). */
export type PeriodoPainel = {
  nome: string;
  veiculos: VeiculoDetalhado[];
  /** R$/km do semirreboque no período. */
  taxaReboque: number;
};

export const abasPainel = (periodos: PeriodoPainel[], nomesColunas: string[]): { nome: string; linhas: Linha[] }[] =>
  periodos.map((p) => ({ nome: p.nome, linhas: linhasVeiculos(p, nomesColunas) }));

function linhasVeiculos({ veiculos, taxaReboque }: PeriodoPainel, nomesColunas: string[]): Linha[] {
  const cabecalho: Linha = [
    "M",
    "Patrimônio",
    "Categoria",
    "Local",
    "Motorista/Responsável",
    ...nomesColunas,
    "Km rodado / hr",
    "Unid.",
    "Quantidade litros",
    "Consumo médio",
    "Unid. consumo",
    "Benchmark cidade (km/L)",
    "Benchmark estrada (km/L)",
    "Real × benchmark cidade (%)",
    "Real × benchmark estrada (%)",
    "Combustível do benchmark",
    "Fonte do benchmark",
    "Situação do benchmark",
    MANUTENCAO,
    "Custo combustível + manutenção",
    "Custo km (ou R$/h)",
    "Custo total",
    "Custo Reboque (R$)",
    "Custo Semi Reboque / km",
    "Custo Total km + Semi Reboque",
  ];

  const ordenados = [...veiculos].sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
  const linhas = ordenados.map((l): Linha => [
    l.codigoOriginal,
    l.maquina || l.codigoOriginal,
    l.categoria,
    l.local,
    l.responsavel ?? null,
    ...nomesColunas.map((_, i) => l.colunas[i] ?? 0),
    l.quantidade,
    l.unidade ? rotuloUnidade(l.unidade) : null,
    l.litros,
    l.consumo,
    l.consumo == null ? null : unidadeConsumo(l.unidade),
    ...colunasBenchmark(l.benchmark),
    l.custoManutencao,
    l.combustivelManutencao,
    l.porUnidade,
    l.total,
    l.reboque,
    l.reboquePorKm,
    l.totalComReboquePorKm,
  ]);

  // Km e horas nunca são somados juntos: um total para cada unidade, como na tela.
  const totais = (["KM", "HORA", null] as const).flatMap((unidade): Linha[] => {
    const t = totalizarVeiculos(ordenados.filter((l) => l.unidade === unidade));
    if (t.n === 0) return [];
    const comReboque = unidade === "KM";
    return [
      [
        unidade === "KM" ? "TOTAL — KM" : unidade === "HORA" ? "TOTAL — HORAS" : "TOTAL — SEM KM/HORAS",
        `${t.n} veículos`,
        null,
        null,
        null,
        ...nomesColunas.map((_, i) => t.colunas[i] ?? 0),
        unidade == null ? null : t.quantidade,
        unidade ? rotuloUnidade(unidade) : null,
        t.litros,
        t.consumo,
        t.consumo == null ? null : unidadeConsumo(unidade),
        ...colunasBenchmark(null),
        t.custoManutencao,
        t.combustivelManutencao,
        t.porUnidade,
        t.total,
        comReboque ? t.reboque : null,
        comReboque ? taxaReboque : null,
        t.totalComReboquePorKm,
      ],
    ];
  });

  return [cabecalho, ...linhas, ...totais];
}
