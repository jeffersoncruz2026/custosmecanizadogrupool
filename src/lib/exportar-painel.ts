// Monta as abas do Excel do Painel de Custo com os valores já calculados em calc.ts; nada é recalculado aqui.
import { MANUTENCAO, totalizarVeiculos, type BenchmarkLinha, type ResumoPainel, type VeiculoDetalhado } from "./calc";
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

export function abasPainel(entrada: {
  /** Filtros em exibição, na ordem do painel. */
  filtros: [string, string][];
  resumo: ResumoPainel;
  nomesColunas: string[];
  veiculos: VeiculoDetalhado[];
  /** R$/km do semirreboque; null quando o rateio não pôde ser lido. */
  taxaReboque: number | null;
}): { nome: string; linhas: Linha[] }[] {
  const { filtros, resumo: r, nomesColunas, veiculos, taxaReboque } = entrada;
  const parte = (v: number) => (r.total === 0 ? null : (v / r.total) * 100);

  const resumo: Linha[] = [
    ["Painel de Custo"],
    ...filtros,
    [],
    ["Custo", "Valor (R$)", "% do total"],
    ["Custo total", r.total, parte(r.total)],
    ...nomesColunas.map((nome, i): Linha => [nome, r.colunas[i] ?? 0, parte(r.colunas[i] ?? 0)]),
    [MANUTENCAO, r.manutencao, parte(r.manutencao)],
    [],
    ["Indicador", "Valor", "Observação"],
    ["Litros no período", r.litros, "Combustível abastecido"],
    ["Veículos – km/L", r.km.consumo, "Consumo médio"],
    ["Veículos – R$/km", r.km.porUnidade, "Custo por km rodado"],
    ["Máquinas – L/h", r.hora.consumo, "Consumo médio"],
    ["Máquinas – R$/h", r.hora.porUnidade, "Custo por hora"],
    ["Acima da média", r.acima, "Mais de 1,5x a média da categoria"],
    ["Sem uso c/ custo", r.semUso, "Com custo e sem km ou horas"],
    ["Máquinas", r.maquinas, null],
    ["Rateio (R$)", r.rateio, r.rateioNoTotal ? "Sem máquina; incluído no total" : "Sem máquina; fora do filtro"],
    ["Semirreboque (R$/km)", taxaReboque, taxaReboque == null ? "Não foi possível ler o rateio dos semirreboques" : "Rateado pelo km dos cavalos; não soma ao custo total"],
  ];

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
    const comReboque = unidade === "KM" && taxaReboque != null;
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

  return [
    { nome: "Resumo", linhas: resumo },
    { nome: "Custos por veículo", linhas: [cabecalho, ...linhas, ...totais] },
  ];
}
