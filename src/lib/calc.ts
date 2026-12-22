// Regras de cálculo do custo por máquina. Funções puras, sem acesso a dados.

export type Unidade = "HORA" | "KM";

export const MANUTENCAO = "Custo de Manutenção";
export const SEM_MOVIMENTO = "Sem km/horas";
/** Categoria de quem não está no cadastro de categorias. */
export const PENDENTE_CLASSIFICACAO = "Pendente classificação";
/** Local de quem não está vinculado a nenhum local. */
export const SEM_LOCAL = "Sem local";

/**
 * Valor de um cadastro por M (categoria, local). O cadastro usa o M do custo; quando a máquina
 * vem de um vínculo manual, também vale o valor de qualquer código de custo ligado a ela.
 */
export function valorDoCadastro(codigo: string, cadastro: ReadonlyMap<string, string>, vinculos: Vinculo[] = []): string | null {
  const direto = cadastro.get(codigo);
  if (direto) return direto;
  for (const v of vinculos) {
    if (v.codigo_km !== codigo) continue;
    const ligado = cadastro.get(v.codigo_custo);
    if (ligado) return ligado;
  }
  return null;
}

/** Categoria cadastrada para a máquina, ou "Pendente classificação". */
export const categoriaDe = (codigo: string, categorias: ReadonlyMap<string, string>, vinculos: Vinculo[] = []) =>
  valorDoCadastro(codigo, categorias, vinculos) ?? PENDENTE_CLASSIFICACAO;

/** Local vinculado à máquina, ou "Sem local". */
export const localDe = (codigo: string, locais: ReadonlyMap<string, string>, vinculos: Vinculo[] = []) =>
  valorDoCadastro(codigo, locais, vinculos) ?? SEM_LOCAL;

/** Motorista/responsável cadastrado para o veículo, ou null. */
export const responsavelDe = (codigo: string, responsaveis: ReadonlyMap<string, string>, vinculos: Vinculo[] = []) =>
  valorDoCadastro(codigo, responsaveis, vinculos);

/** Nome digitado à mão (categoria, local), sem espaços sobrando. */
export const limparNome = (nome: string) => nome.trim().replace(/\s+/g, " ");
export const limparCategoria = limparNome;

/** Procura um nome igual na lista, ignorando maiúsculas e acentos. */
export function nomeExistente(nome: string, lista: Iterable<string>): string | null {
  const chave = (t: string) => limparNome(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const alvo = chave(nome);
  for (const c of lista) if (chave(c) === alvo) return c;
  return null;
}

/** Procura uma categoria com o mesmo nome, ignorando maiúsculas e acentos. */
export const categoriaExistente = (nome: string, categorias: Iterable<string>) =>
  nomeExistente(nome, [...categorias, PENDENTE_CLASSIFICACAO]);

/** Nomes em ordem alfabética, com `ultimo` (o valor de "sem cadastro") no fim. */
export function ordenarComUltimo(nomes: Iterable<string>, ultimo: string): string[] {
  return [...new Set(nomes)].sort((a, b) => (a === ultimo ? 1 : b === ultimo ? -1 : a.localeCompare(b, "pt-BR")));
}

/** Categorias em ordem alfabética, com a pendente por último. */
export const ordenarCategorias = (categorias: Iterable<string>) => ordenarComUltimo(categorias, PENDENTE_CLASSIFICACAO);

/** Locais em ordem alfabética, com "Sem local" por último. */
export const ordenarLocais = (locais: Iterable<string>) => ordenarComUltimo(locais, SEM_LOCAL);

/** Custos já somados por máquina, coligada e despesa. */
export type Agregado = {
  codigo: string | null;
  coligada: string | null;
  descricao_contabil: string;
  excluir_calculo: boolean;
  valor: number;
  litros: number;
  /** Só vem preenchido para contas separadas por complemento. */
  complemento?: string | null;
};

export type Movimento = {
  codigo: string;
  codigo_original: string;
  maquina: string | null;
  tipo: string | null;
  unidade: Unidade;
  quantidade: number;
};

export type Vinculo = { codigo_custo: string; codigo_km: string };

export type ColunaVisao = { nome: string; itens: string[] };

/** Separa a conta do complemento no nome de um item da visão. */
export const SEPARADOR_COMPLEMENTO = " ▸ ";
export const SEM_COMPLEMENTO = "(sem complemento)";

/** Complemento sem a data do fim (" - 30/11/2026"), igual à função normalizar_complemento do banco. */
export function normalizarComplemento(c: string | null | undefined): string {
  const limpo = (c ?? "").replace(/\s*-\s*\d{1,2}\/\d{1,2}\/\d{2,4}\s*$/, "").trim();
  return limpo || SEM_COMPLEMENTO;
}

export const chaveItem = (descricao: string, complemento: string) => `${descricao}${SEPARADOR_COMPLEMENTO}${complemento}`;

export function separarItem(item: string): { descricao: string; complemento: string | null } {
  const i = item.indexOf(SEPARADOR_COMPLEMENTO);
  return i < 0 ? { descricao: item, complemento: null } : { descricao: item.slice(0, i), complemento: item.slice(i + SEPARADOR_COMPLEMENTO.length) };
}

export function mapaColunas(colunas: ColunaVisao[]): Map<string, number> {
  const m = new Map<string, number>();
  colunas.forEach((c, i) => c.itens.forEach((d) => m.set(d, i)));
  return m;
}

/** Coluna de uma despesa: o item da conta + complemento vale antes do item da conta inteira. */
export function colunaDoItem(mapa: Map<string, number>, descricao: string, complemento: string | null | undefined): number | undefined {
  return (complemento != null ? mapa.get(chaveItem(descricao, complemento)) : undefined) ?? mapa.get(descricao);
}

export type MaquinaLinha = {
  codigo: string;
  codigoOriginal: string;
  maquina: string;
  tipo: string;
  /** Categoria do cadastro de categorias, ou PENDENTE_CLASSIFICACAO. */
  categoria: string;
  /** Local do vínculo de máquinas por local, ou SEM_LOCAL. */
  local: string;
  /** Motorista/responsável do cadastro, ou null. */
  responsavel?: string | null;
  unidade: Unidade | null;
  quantidade: number | null;
  colunas: number[];
  manutencao: number;
  total: number;
  litros: number;
  /** R$/km ou R$/h; null quando não há km ou horas. */
  porUnidade: number | null;
  /** km/L para veículos, L/h para máquinas. */
  consumo: number | null;
  temMovimento: boolean;
  temCusto: boolean;
};

export type Resultado = {
  maquinas: MaquinaLinha[];
  rateio: { colunas: number[]; manutencao: number; total: number };
  /** Soma das linhas "( - )", só para auditoria. */
  excluido: number;
};

export function calcular(entrada: {
  agregados: Agregado[];
  movimentos: Movimento[];
  vinculos: Vinculo[];
  colunas: ColunaVisao[];
  nomes?: Map<string, string>;
  /** Categoria por M (cadastro de categorias). */
  categorias?: ReadonlyMap<string, string>;
  /** Local por M (vínculo de máquinas por local). */
  locais?: ReadonlyMap<string, string>;
  /** Motorista/responsável por M. */
  responsaveis?: ReadonlyMap<string, string>;
}): Resultado {
  const {
    agregados,
    movimentos,
    vinculos,
    colunas,
    nomes,
    categorias = new Map<string, string>(),
    locais = new Map<string, string>(),
    responsaveis = new Map<string, string>(),
  } = entrada;
  const n = colunas.length;
  const colunaDe = mapaColunas(colunas);
  const vinculo = new Map(vinculos.map((v) => [v.codigo_custo, v.codigo_km]));

  const mapa = new Map<string, MaquinaLinha>();
  for (const m of movimentos) {
    const existente = mapa.get(m.codigo);
    if (existente) {
      existente.quantidade = (existente.quantidade ?? 0) + m.quantidade;
      continue;
    }
    mapa.set(m.codigo, {
      codigo: m.codigo,
      codigoOriginal: m.codigo_original,
      maquina: m.maquina ?? "",
      tipo: m.tipo ?? "(sem tipo)",
      categoria: PENDENTE_CLASSIFICACAO,
      local: SEM_LOCAL,
      unidade: m.unidade,
      quantidade: m.quantidade,
      colunas: new Array<number>(n).fill(0),
      manutencao: 0,
      total: 0,
      litros: 0,
      porUnidade: null,
      consumo: null,
      temMovimento: true,
      temCusto: false,
    });
  }

  const rateio = { colunas: new Array<number>(n).fill(0), manutencao: 0, total: 0 };
  let excluido = 0;

  for (const a of agregados) {
    if (a.excluir_calculo) {
      excluido += a.valor;
      continue;
    }
    const i = colunaDoItem(colunaDe, a.descricao_contabil, a.complemento);
    if (a.codigo == null) {
      if (i == null) rateio.manutencao += a.valor;
      else rateio.colunas[i] = (rateio.colunas[i] ?? 0) + a.valor;
      rateio.total += a.valor;
      continue;
    }
    const codigo = vinculo.get(a.codigo) ?? a.codigo;
    let linha = mapa.get(codigo);
    if (!linha) {
      linha = {
        codigo,
        codigoOriginal: codigo,
        maquina: nomes?.get(a.codigo) ?? `M${codigo}`,
        tipo: SEM_MOVIMENTO,
        categoria: PENDENTE_CLASSIFICACAO,
        local: SEM_LOCAL,
        unidade: null,
        quantidade: null,
        colunas: new Array<number>(n).fill(0),
        manutencao: 0,
        total: 0,
        litros: 0,
        porUnidade: null,
        consumo: null,
        temMovimento: false,
        temCusto: false,
      };
      mapa.set(codigo, linha);
    }
    if (i == null) linha.manutencao += a.valor;
    else linha.colunas[i] = (linha.colunas[i] ?? 0) + a.valor;
    linha.total += a.valor;
    linha.litros += a.litros;
    linha.temCusto = true;
  }

  for (const l of mapa.values()) {
    l.categoria = categoriaDe(l.codigo, categorias, vinculos);
    l.local = localDe(l.codigo, locais, vinculos);
    l.responsavel = responsavelDe(l.codigo, responsaveis, vinculos);
    const q = l.quantidade;
    if (q != null && q > 0) {
      l.porUnidade = l.total / q;
      if (l.litros > 0) l.consumo = l.unidade === "KM" ? q / l.litros : l.litros / q;
    }
  }

  return { maquinas: [...mapa.values()], rateio, excluido };
}

export type Totais = {
  n: number;
  quantidade: number;
  colunas: number[];
  manutencao: number;
  total: number;
  litros: number;
  porUnidade: number | null;
};

/** Soma um conjunto de máquinas. Só faz sentido para máquinas da mesma unidade. */
export function totalizar(linhas: MaquinaLinha[], nColunas: number): Totais {
  const t: Totais = {
    n: linhas.length,
    quantidade: 0,
    colunas: new Array<number>(nColunas).fill(0),
    manutencao: 0,
    total: 0,
    litros: 0,
    porUnidade: null,
  };
  for (const l of linhas) {
    t.quantidade += l.quantidade ?? 0;
    l.colunas.forEach((v, i) => (t.colunas[i] = (t.colunas[i] ?? 0) + v));
    t.manutencao += l.manutencao;
    t.total += l.total;
    t.litros += l.litros;
  }
  t.porUnidade = t.quantidade > 0 ? t.total / t.quantidade : null;
  return t;
}

export type GrupoTipo = Totais & { tipo: string; unidade: Unidade | null };

/** Subtotais por Tipo, cada um na sua unidade: horas e km nunca são somados juntos. */
/**
 * Agrupa por tipo e unidade; `grupo` troca o tipo da planilha de km/horas por outra classificação (ex.: categoria).
 * Com `separarUnidade` false, junta as unidades num grupo só (a unidade fica a da primeira linha com km ou horas).
 */
export function porTipo(
  linhas: MaquinaLinha[],
  nColunas: number,
  grupo: (l: MaquinaLinha) => string = (l) => l.tipo,
  separarUnidade = true,
): GrupoTipo[] {
  const grupos = new Map<string, MaquinaLinha[]>();
  for (const l of linhas) {
    const chave = separarUnidade ? `${l.unidade ?? ""}|${grupo(l)}` : grupo(l);
    const g = grupos.get(chave);
    if (g) g.push(l);
    else grupos.set(chave, [l]);
  }
  return [...grupos.values()]
    .map((g) => ({ ...totalizar(g, nColunas), tipo: grupo(g[0]!), unidade: g.find((l) => l.unidade != null)?.unidade ?? null }))
    .sort((a, b) => b.total - a.total);
}

export function porUnidade(linhas: MaquinaLinha[], nColunas: number) {
  return {
    HORA: totalizar(
      linhas.filter((l) => l.unidade === "HORA"),
      nColunas,
    ),
    KM: totalizar(
      linhas.filter((l) => l.unidade === "KM"),
      nColunas,
    ),
    semMovimento: totalizar(
      linhas.filter((l) => l.unidade == null),
      nColunas,
    ),
  };
}

export const LIMITE_DESTAQUE = 1.5;

/** Média de R$/unidade de cada Tipo (ou da classificação de `grupo`), usada para destacar máquinas muito acima dela. */
export function mediasPorTipo(linhas: MaquinaLinha[], grupo: (l: MaquinaLinha) => string = (l) => l.tipo): Map<string, number> {
  const medias = new Map<string, number>();
  for (const g of porTipo(linhas, 0, grupo)) {
    if (g.porUnidade != null) medias.set(`${g.unidade ?? ""}|${g.tipo}`, g.porUnidade);
  }
  return medias;
}

/** `grupo` precisa ser o mesmo usado em `mediasPorTipo`. */
export function acimaDaMedia(l: MaquinaLinha, medias: Map<string, number>, grupo: (l: MaquinaLinha) => string = (x) => x.tipo): boolean {
  const media = medias.get(`${l.unidade ?? ""}|${grupo(l)}`);
  return l.porUnidade != null && media != null && media > 0 && l.porUnidade > LIMITE_DESTAQUE * media;
}

export type ResumoPainel = {
  colunas: number[];
  manutencao: number;
  total: number;
  litros: number;
  maquinas: number;
  /** Custo sem código de máquina; só entra no total quando não há filtro de categoria nem de local. */
  rateio: number;
  rateioNoTotal: boolean;
  /** Veículos (km) e máquinas (horas), sempre separados. */
  km: { porUnidade: number | null; consumo: number | null };
  hora: { porUnidade: number | null; consumo: number | null };
  /** Máquinas com custo e sem km ou horas. */
  semUso: number;
  /** Máquinas acima de 1,5x a média da sua categoria. */
  acima: number;
};

/** Máquinas que passam nos filtros de categoria e local do Painel de Custo. */
export function filtrarCategoriaLocal(todas: MaquinaLinha[], categoria: string | null, local: string | null = null): MaquinaLinha[] {
  return todas.filter((l) => (!categoria || l.categoria === categoria) && (!local || l.local === local));
}

/**
 * Números do Painel de Custo. Sem filtro, o total é o custo do período (máquinas + rateio);
 * com categoria e/ou local, é só o custo das máquinas filtradas, sem o rateio.
 */
export function resumoPainel(
  todas: MaquinaLinha[],
  rateio: Resultado["rateio"],
  nColunas: number,
  categoria: string | null,
  local: string | null = null,
): ResumoPainel {
  const filtrado = !!categoria || !!local;
  const linhas = filtrarCategoriaLocal(todas, categoria, local);
  const t = totalizar(linhas, nColunas);
  const colunas = filtrado ? t.colunas : t.colunas.map((v, i) => v + (rateio.colunas[i] ?? 0));
  const categoriaDaLinha = (l: MaquinaLinha) => l.categoria;
  const medias = mediasPorTipo(todas, categoriaDaLinha);
  const lado = (unidade: Unidade) => {
    const grupo = linhas.filter((l) => l.unidade === unidade);
    const g = totalizar(grupo, 0);
    // O consumo só considera quem abasteceu e tem km ou horas no mês.
    const comLitros = grupo.filter((l) => l.litros > 0 && (l.quantidade ?? 0) > 0);
    const q = comLitros.reduce((s, l) => s + (l.quantidade ?? 0), 0);
    const litros = comLitros.reduce((s, l) => s + l.litros, 0);
    const consumo = litros > 0 && q > 0 ? (unidade === "KM" ? q / litros : litros / q) : null;
    return { porUnidade: g.porUnidade, consumo };
  };
  return {
    colunas,
    manutencao: t.manutencao + (filtrado ? 0 : rateio.manutencao),
    total: t.total + (filtrado ? 0 : rateio.total),
    litros: t.litros,
    maquinas: linhas.length,
    rateio: rateio.total,
    rateioNoTotal: !filtrado,
    km: lado("KM"),
    hora: lado("HORA"),
    semUso: linhas.filter((l) => l.temCusto && l.porUnidade == null).length,
    acima: linhas.filter((l) => acimaDaMedia(l, medias, categoriaDaLinha)).length,
  };
}

/** Rateio dos semirreboques já calculado no banco (função ler_rateio_reboque). */
export type RateioReboque = {
  /** R$ de semirreboque por km rodado dos cavalos; 0 quando os cavalos não têm km. */
  taxa: number;
  cavalos: { codigo: string; custo_reboque: number }[];
};

export type VeiculoDetalhado = MaquinaLinha & {
  combustivel: number;
  custoManutencao: number;
  combustivelManutencao: number;
  depreciacao: number;
  salarios: number;
  /** Parte do custo dos semirreboques que cabe ao cavalo; null para quem não é cavalo. */
  reboque: number | null;
  /** R$/km do semirreboque; só para cavalos com km. */
  reboquePorKm: number | null;
  /** R$/km do veículo + R$/km do semirreboque. */
  totalComReboquePorKm: number | null;
  /** Benchmark oficial de consumo (PBEV/INMETRO); null sem identificação validada ou automática. */
  benchmark: BenchmarkLinha | null;
};

const semAcento = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase();

/**
 * Abre o custo de cada veículo nos campos da tabela do Painel. O custo dos semirreboques
 * é rateado pelo km dos cavalos, sem ligar a carreta a um cavalo específico.
 */
export function detalharVeiculos(entrada: {
  linhas: MaquinaLinha[];
  colunas: ColunaVisao[];
  rateio?: RateioReboque | null | undefined;
  /** Base de benchmark por código; o consumo só é comparado para quem roda em km. */
  benchmark?: Record<string, BenchmarkVeiculo> | null | undefined;
}): VeiculoDetalhado[] {
  const { linhas, colunas, rateio, benchmark } = entrada;
  const cavalos = new Map((rateio?.cavalos ?? []).map((c) => [c.codigo, c.custo_reboque]));

  return linhas.map((linha) => {
    // Os valores já foram classificados por conta + complemento em calcular.
    // A tabela não deve reclassificar os lançamentos pela descrição original.
    const somarColunas = (trecho: string) =>
      colunas.reduce((soma, coluna, i) => soma + (semAcento(coluna.nome).includes(trecho) ? (linha.colunas[i] ?? 0) : 0), 0);
    const combustivel = somarColunas("COMBUSTIV");
    const reboque = cavalos.get(linha.codigo) ?? null;
    const comKm = reboque != null && rateio != null && linha.quantidade != null && linha.quantidade > 0;
    return {
      ...linha,
      combustivel,
      custoManutencao: linha.manutencao,
      combustivelManutencao: combustivel + linha.manutencao,
      depreciacao: somarColunas("DEPRECIAC"),
      salarios: somarColunas("SALARI"),
      reboque,
      reboquePorKm: comKm ? rateio.taxa : null,
      totalComReboquePorKm: comKm && linha.porUnidade != null ? linha.porUnidade + rateio.taxa : null,
      benchmark: linha.unidade === "KM" ? benchmarkDaLinha(linha.consumo, benchmark?.[linha.codigo]) : null,
    };
  });
}

export type TotaisVeiculo = Totais & {
  combustivel: number;
  custoManutencao: number;
  combustivelManutencao: number;
  depreciacao: number;
  salarios: number;
  /** Soma da coluna Custo Reboque. */
  reboque: number;
  /** (custo total + custo reboque) / km das linhas somadas; só quando há reboque. */
  totalComReboquePorKm: number | null;
  consumo: number | null;
};

/** Totais da tabela de veículos; cada chamada deve receber uma única unidade. */
export function totalizarVeiculos(linhas: VeiculoDetalhado[]): TotaisVeiculo {
  const base = totalizar(linhas, Math.max(0, ...linhas.map((l) => l.colunas.length)));
  const t = {
    ...base,
    combustivel: 0,
    custoManutencao: 0,
    combustivelManutencao: 0,
    depreciacao: 0,
    salarios: 0,
    reboque: 0,
    totalComReboquePorKm: null as number | null,
    consumo: null as number | null,
  };
  for (const l of linhas) {
    t.combustivel += l.combustivel;
    t.custoManutencao += l.custoManutencao;
    t.combustivelManutencao += l.combustivelManutencao;
    t.depreciacao += l.depreciacao;
    t.salarios += l.salarios;
    t.reboque += l.reboque ?? 0;
  }
  t.totalComReboquePorKm = t.reboque > 0 && t.quantidade > 0 ? (t.total + t.reboque) / t.quantidade : null;
  const unidade = linhas[0]?.unidade ?? null;
  t.consumo =
    t.litros > 0 && t.quantidade > 0 && unidade != null ? (unidade === "KM" ? t.quantidade / t.litros : t.litros / t.quantidade) : null;
  return t;
}

// ---------------------------------------------------------------------------
// Benchmark de consumo (PBEV/INMETRO). Só usa valores publicados na tabela oficial:
// nenhuma regra abaixo estima consumo; quando não há valor, o resultado é null.

export type Combustivel = "gasolina" | "etanol" | "diesel";
export type ValoresConsumo = { cidade: number | null; estrada: number | null };

/** Um registro da tabela PBEV, com a referência ao documento oficial de onde saiu. */
export type RegistroPbev = {
  id: string;
  vehicleId: string;
  marca: string;
  modelo: string;
  versao: string;
  motor: string;
  transmissao: string | null;
  /** Combustível do registro como publicado: Flex, Gasolina, Etanol, Diesel... */
  combustivel: string;
  categoria: string | null;
  anoTabela: number;
  anoModelo: number | null;
  consumo: Partial<Record<Combustivel, ValoresConsumo>>;
  fonte: {
    nome: string;
    documento: string;
    url: string | null;
    atualizadoEm: string | null;
    pagina: number | null;
    linha: number | null;
    importadoEm: string | null;
  };
};

/**
 * automatico: identificado sem ambiguidade; validado: confirmado à mão; duvida: precisa de validação;
 * nao_encontrado: a tabela PBEV não tem o modelo; sem_benchmark: excluído à mão (ex.: ônibus);
 * manual: referência informada à mão com a fonte (ex.: ficha técnica de caminhão, fora da PBEV).
 */
export type StatusBenchmark = "automatico" | "validado" | "duvida" | "nao_encontrado" | "sem_benchmark" | "manual";

/** regra = flex sempre comparado com etanol. "abastecimentos" vem de bases antigas. */
export type OrigemCombustivel = "abastecimentos" | "manual" | "registro" | "regra";

export type BenchmarkVeiculo = {
  codigo: string;
  /** Descrição do patrimônio usada na identificação. */
  descricao: string;
  status: StatusBenchmark;
  registro: RegistroPbev | null;
  /** Opções para a validação manual quando há dúvida. */
  candidatos: RegistroPbev[];
  combustivel: Combustivel | null;
  origemCombustivel: OrigemCombustivel | null;
  /** Combustível predominante nos abastecimentos (≥ 80% dos litros), só informativo. */
  combustivelAbastecido?: Combustivel | null;
  motivo: string | null;
  atualizadoEm: string;
};

export type DocumentoFonte = { ano: number; rotulo: string; url: string; atualizadoEm: string | null; sha256: string | null };

export type BaseBenchmark = {
  atualizadoEm: string | null;
  /** Versão das regras de identificação que gerou a base; mudou, atualiza de novo. */
  versaoRegras?: number;
  /** Documentos oficiais por trás da base, como informados pela API na última atualização. */
  documentos: DocumentoFonte[];
  veiculos: Record<string, BenchmarkVeiculo>;
};

export const BASE_BENCHMARK_VAZIA: BaseBenchmark = { atualizadoEm: null, documentos: [], veiculos: {} };

/** A base é atualizada sozinha uma vez por mês (30 dias). */
export const DIAS_ATUALIZACAO_BENCHMARK = 30;

/** Sobe quando as regras de identificação mudam, para a base ser refeita sem esperar 30 dias. */
export const VERSAO_REGRAS_BENCHMARK = 3;

export function precisaAtualizarBenchmark(base: BaseBenchmark, agora: Date): boolean {
  if (!base.atualizadoEm || (base.versaoRegras ?? 1) < VERSAO_REGRAS_BENCHMARK) return true;
  const ultima = new Date(base.atualizadoEm).getTime();
  return !Number.isFinite(ultima) || agora.getTime() - ultima >= DIAS_ATUALIZACAO_BENCHMARK * 86_400_000;
}

/** O que a descrição do patrimônio diz sobre o veículo. */
export type DescricaoVeiculo = {
  marca: string | null;
  /** Palavra principal do modelo, usada na pesquisa (ex.: STRADA, HILUX, L200). */
  modelo: string | null;
  /** Demais palavras (versão, carroceria...), comparadas com modelo e versão do registro. */
  termos: string[];
  /** Cilindrada, ex.: "1.3". */
  motor: string | null;
  diesel: boolean;
  flex: boolean;
  /** true = automático, false = manual, null = não informado. */
  automatico: boolean | null;
  ano: number | null;
};

const normalizarTexto = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase();

const palavras = (t: string) => normalizarTexto(t).split(/[^A-Z0-9.]+/).filter(Boolean);

/** Duas palavras combinam quando uma começa com a outra (a tabela abrevia: ENDURAN, CD13). */
function combinam(a: string, b: string): boolean {
  if (a.length < 2 || b.length < 2) return a === b;
  return a.startsWith(b) || b.startsWith(a);
}

const MARCAS_EQUIVALENTES: Record<string, string> = { VW: "VOLKSWAGEN", GM: "CHEVROLET", MB: "MERCEDES-BENZ", MERCEDES: "MERCEDES-BENZ" };
const marcaCanonica = (m: string) => {
  const n = normalizarTexto(m).trim();
  return MARCAS_EQUIVALENTES[n] ?? n;
};

/** Pontos do registro para a descrição; null quando o registro não pode ser o veículo. */
export function pontuarRegistro(d: DescricaoVeiculo, r: RegistroPbev): number | null {
  if (!d.modelo) return null;
  const doRegistro = [...palavras(r.modelo), ...palavras(r.versao)];
  // O modelo da descrição precisa estar no modelo do registro, não só na versão (ex.: "CARGO").
  if (!palavras(r.modelo).some((p) => combinam(p, d.modelo!))) return null;
  const combustivel = normalizarTexto(r.combustivel);
  if (combustivel.includes("ELETR")) return null;
  if (d.diesel && !combustivel.includes("DIESEL")) return null;
  if (d.flex && !combustivel.includes("FLEX")) return null;
  let pontos = 0;
  if (d.motor) {
    const motor = normalizarTexto(r.motor).replace(/\s+/g, "");
    if (!motor.startsWith(d.motor)) return null;
    pontos += 4;
  }
  // Marca informada na descrição precisa bater (VW = Volkswagen, GM = Chevrolet).
  if (d.marca && marcaCanonica(r.marca) !== marcaCanonica(d.marca)) return null;
  if (!d.diesel && !d.flex && combustivel.includes("DIESEL")) pontos -= 1;
  const transmissao = normalizarTexto(r.transmissao ?? "").replace(/\s+/g, "");
  if (d.automatico != null && transmissao) {
    const automatica = !transmissao.startsWith("M-") && transmissao !== "M";
    pontos += automatica === d.automatico ? 1 : -2;
  }
  for (const t of d.termos) if (doRegistro.some((p) => combinam(p, t))) pontos += 2;
  if (d.ano != null && (r.anoModelo === d.ano || r.anoTabela === d.ano)) pontos += 3;
  return pontos;
}

const configuracao = (r: RegistroPbev) =>
  [r.marca, r.modelo, r.versao, r.motor, r.transmissao ?? "", r.combustivel].map((p) => marcaCanonica(p).replace(/\s+/g, "")).join("|");

/** Registro mais recente: o do ano/modelo informado, se houver; senão a tabela mais nova. */
function maisRecente(registros: RegistroPbev[], ano: number | null): RegistroPbev {
  const doAno = ano == null ? [] : registros.filter((r) => r.anoModelo === ano || r.anoTabela === ano);
  const base = doAno.length > 0 ? doAno : registros;
  return [...base].sort((a, b) => b.anoTabela - a.anoTabela)[0]!;
}

/** Em "duvida", `registro` é a sugestão mais bem colocada entre os candidatos. */
export type Identificacao = { status: "automatico" | "duvida" | "nao_encontrado"; registro: RegistroPbev | null; candidatos: RegistroPbev[]; motivo: string | null };

const MAX_CANDIDATOS = 8;

/**
 * Escolhe o registro PBEV do veículo. Só é automático quando uma única configuração
 * (marca, modelo, versão, motor, câmbio e combustível) tem a melhor pontuação, com cilindrada
 * e ao menos uma palavra da versão batendo; nos demais casos fica em dúvida, com as opções.
 */
export function identificarRegistro(d: DescricaoVeiculo, registros: RegistroPbev[], abastecido: Combustivel | null = null): Identificacao {
  // O combustível dos abastecimentos é dado real: diesel só combina com registro diesel, e vice-versa.
  const doCombustivel = (r: RegistroPbev) => {
    if (!abastecido) return true;
    const diesel = normalizarTexto(r.combustivel).includes("DIESEL");
    return abastecido === "diesel" ? diesel : !diesel;
  };
  const pontuados = registros
    .filter(doCombustivel)
    .map((r) => ({ r, p: pontuarRegistro(d, r) }))
    .filter((x): x is { r: RegistroPbev; p: number } => x.p != null);
  if (pontuados.length === 0) {
    return { status: "nao_encontrado", registro: null, candidatos: [], motivo: "Modelo não encontrado na tabela PBEV/INMETRO." };
  }
  const porConfig = new Map<string, { p: number; registros: RegistroPbev[] }>();
  for (const { r, p } of pontuados) {
    const chave = configuracao(r);
    const g = porConfig.get(chave);
    if (g) {
      g.registros.push(r);
      g.p = Math.max(g.p, p);
    } else porConfig.set(chave, { p, registros: [r] });
  }
  // Empate na pontuação: palavras iguais, depois menos palavras a mais que a descrição, depois a tabela mais nova.
  const sobra = (r: RegistroPbev) =>
    palavras(r.versao).filter((p) => !/^\d/.test(p) && ![d.modelo!, ...d.termos].some((t) => combinam(p, t))).length;
  // Palavra igual vale mais que só o começo igual (SRV ≠ SR); "CD13" conta como "CD".
  const exatas = (r: RegistroPbev) => {
    const doRegistro = new Set([...palavras(r.modelo), ...palavras(r.versao)].flatMap((p) => [p, p.replace(/\d+$/, "")]));
    return d.termos.filter((t) => doRegistro.has(t)).length;
  };
  const grupos = [...porConfig.values()].sort(
    (a, b) =>
      b.p - a.p ||
      exatas(b.registros[0]!) - exatas(a.registros[0]!) ||
      sobra(a.registros[0]!) - sobra(b.registros[0]!) ||
      maisRecente(b.registros, d.ano).anoTabela - maisRecente(a.registros, d.ano).anoTabela,
  );
  const melhor = grupos[0]!;
  const empatados = grupos.filter((g) => g.p === melhor.p);
  const candidatos = grupos.slice(0, MAX_CANDIDATOS).map((g) => maisRecente(g.registros, d.ano));
  const versaoBate = melhor.registros.some((r) =>
    d.termos.some((t) => [...palavras(r.modelo), ...palavras(r.versao)].some((p) => combinam(p, t))),
  );
  // Na dúvida, o registro é a sugestão (melhor posição): aparece no relatório marcado "a validar".
  if (empatados.length > 1) {
    return { status: "duvida", registro: candidatos[0]!, candidatos, motivo: `${empatados.length} versões combinam igualmente com a descrição.` };
  }
  if (!d.motor || !versaoBate) {
    return {
      status: "duvida",
      registro: candidatos[0]!,
      candidatos,
      motivo: !d.motor ? "A descrição não informa a cilindrada do motor." : "A versão da descrição não aparece na tabela.",
    };
  }
  return { status: "automatico", registro: maisRecente(melhor.registros, d.ano), candidatos: [], motivo: null };
}

/** Combustível de um produto abastecido; null para o que não é combustível (ARLA, óleo...). */
export function combustivelDoProduto(produto: string | null): Combustivel | null {
  const p = normalizarTexto(produto ?? "");
  if (/ETANOL|ALCOOL/.test(p)) return "etanol";
  if (/GASOLINA/.test(p)) return "gasolina";
  if (/DIESEL|\bS-?10\b|\bS-?500\b/.test(p)) return "diesel";
  return null;
}

/** Participação mínima de um combustível nos litros abastecidos para ser o "combustível usado". */
export const PARTICIPACAO_COMBUSTIVEL = 0.8;

/** Combustível predominante nos abastecimentos; null quando não há abastecimento ou é misturado. */
export function combustivelDosAbastecimentos(linhas: { nomeproduto: string | null; quantidade: number }[]): {
  combustivel: Combustivel | null;
  participacao: number | null;
  litros: number;
} {
  const litros = new Map<Combustivel, number>();
  for (const l of linhas) {
    const c = combustivelDoProduto(l.nomeproduto);
    if (c && l.quantidade > 0) litros.set(c, (litros.get(c) ?? 0) + l.quantidade);
  }
  const total = [...litros.values()].reduce((s, v) => s + v, 0);
  if (total <= 0) return { combustivel: null, participacao: null, litros: 0 };
  const [combustivel, maior] = [...litros.entries()].sort((a, b) => b[1] - a[1])[0]!;
  const participacao = maior / total;
  return { combustivel: participacao >= PARTICIPACAO_COMBUSTIVEL ? combustivel : null, participacao, litros: total };
}

/** Combustível do registro a comparar: diesel, etanol para flex (sempre) ou o único do registro. */
export function combustivelParaComparar(registro: RegistroPbev): Combustivel | null {
  const c = normalizarTexto(registro.combustivel);
  if (c.includes("DIESEL")) return "diesel";
  // Regra do dono: veículo leve flex é sempre comparado com o valor oficial do etanol.
  if (c.includes("FLEX")) return "etanol";
  if (c.includes("ETANOL") || c.includes("ALCOOL")) return "etanol";
  if (c.includes("GASOLINA")) return "gasolina";
  return null;
}

// Referência manual: para veículos fora da PBEV (caminhões pesados). Os valores são os que a pessoa
// informou, com a fonte; nada é calculado ou estimado aqui.

export const PREFIXO_REFERENCIA_MANUAL = "manual:";
export const FONTE_REFERENCIA_MANUAL = "Referência manual";

export type ReferenciaManual = {
  cidade: number | null;
  estrada: number | null;
  combustivel: Combustivel;
  /** Documento de onde o valor saiu (ex.: ficha técnica do fabricante, teste de frota). Obrigatório. */
  fonte: string;
  url: string | null;
};

export const ehReferenciaManual = (r: Pick<RegistroPbev, "id">) => r.id.startsWith(PREFIXO_REFERENCIA_MANUAL);

/** Erro que impede gravar a referência, ou null se ela pode ser gravada. */
export function validarReferenciaManual(ref: ReferenciaManual): string | null {
  if (ref.cidade == null && ref.estrada == null) return "Informe o km/L de cidade, de estrada ou dos dois.";
  for (const v of [ref.cidade, ref.estrada]) {
    if (v != null && (!Number.isFinite(v) || v <= 0 || v > 100)) return "O km/L deve ser maior que zero e até 100.";
  }
  if (ref.fonte.trim().length < 3) return "Informe a fonte do valor (ex.: ficha técnica do fabricante).";
  if (ref.url && !/^https?:\/\/\S+$/i.test(ref.url.trim())) return "O link da fonte deve começar com http:// ou https://.";
  return null;
}

/** Registro no formato dos oficiais, para a referência manual aparecer nas mesmas colunas do relatório. */
export function registroDaReferencia(codigo: string, descricao: string, ref: ReferenciaManual, agora: string): RegistroPbev {
  const url = ref.url?.trim() || null;
  return {
    id: `${PREFIXO_REFERENCIA_MANUAL}${codigo}`,
    vehicleId: `${PREFIXO_REFERENCIA_MANUAL}${codigo}`,
    marca: "",
    modelo: descricao,
    versao: "",
    motor: "",
    transmissao: null,
    combustivel: ref.combustivel === "diesel" ? "Diesel" : ref.combustivel === "etanol" ? "Etanol" : "Gasolina",
    categoria: null,
    anoTabela: Number(agora.slice(0, 4)) || new Date().getFullYear(),
    anoModelo: null,
    consumo: { [ref.combustivel]: { cidade: ref.cidade, estrada: ref.estrada } },
    fonte: { nome: FONTE_REFERENCIA_MANUAL, documento: ref.fonte.trim(), url, atualizadoEm: agora, pagina: null, linha: null, importadoEm: agora },
  };
}

/** Grava a referência manual no veículo; a atualização automática não mexe nela. */
export function aplicarReferenciaManual(atual: BenchmarkVeiculo, ref: ReferenciaManual, agora: string): BenchmarkVeiculo {
  return {
    ...atual,
    status: "manual",
    registro: registroDaReferencia(atual.codigo, atual.descricao, ref, agora),
    candidatos: [],
    combustivel: ref.combustivel,
    origemCombustivel: "manual",
    motivo: null,
    atualizadoEm: agora,
  };
}

/** Diferença do real para o benchmark, em %: positivo = rende mais que a tabela. */
export function diferencaPercentual(real: number | null, benchmark: number | null): number | null {
  if (real == null || benchmark == null || benchmark <= 0) return null;
  return (real / benchmark - 1) * 100;
}

export type BenchmarkLinha = {
  /** sugerido = melhor candidato de uma identificação em dúvida, ainda a validar; manual = referência informada com fonte. */
  status: "automatico" | "validado" | "sugerido" | "manual";
  combustivel: Combustivel;
  cidade: number | null;
  estrada: number | null;
  difCidade: number | null;
  difEstrada: number | null;
  registro: RegistroPbev;
};

/**
 * Benchmark a mostrar no relatório: identificado (automático ou validado) ou sugerido (dúvida com
 * a melhor opção), sempre com combustível definido. Os valores são os do registro oficial.
 */
export function benchmarkDaLinha(consumoReal: number | null, b: BenchmarkVeiculo | undefined): BenchmarkLinha | null {
  if (!b || !b.registro || !b.combustivel) return null;
  if (b.status !== "automatico" && b.status !== "validado" && b.status !== "duvida" && b.status !== "manual") return null;
  const valores = b.registro.consumo[b.combustivel];
  if (!valores || (valores.cidade == null && valores.estrada == null)) return null;
  return {
    status: b.status === "duvida" ? "sugerido" : b.status,
    combustivel: b.combustivel,
    cidade: valores.cidade,
    estrada: valores.estrada,
    difCidade: diferencaPercentual(consumoReal, valores.cidade),
    difEstrada: diferencaPercentual(consumoReal, valores.estrada),
    registro: b.registro,
  };
}

/**
 * Junta o resultado de uma atualização à base gravada: o que alguém validou ou excluiu à mão
 * depois do início da atualização vale mais que o resultado automático.
 */
export function mesclarBaseBenchmark(gravada: BaseBenchmark, nova: BaseBenchmark, inicio: string): BaseBenchmark {
  const veiculos = { ...gravada.veiculos, ...nova.veiculos };
  for (const [codigo, v] of Object.entries(gravada.veiculos)) {
    if (v.atualizadoEm > inicio) veiculos[codigo] = v;
  }
  return { ...nova, veiculos };
}
