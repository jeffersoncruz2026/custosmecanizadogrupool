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
}): Resultado {
  const { agregados, movimentos, vinculos, colunas, nomes, categorias = new Map<string, string>(), locais = new Map<string, string>() } =
    entrada;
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
export function porTipo(linhas: MaquinaLinha[], nColunas: number): GrupoTipo[] {
  const grupos = new Map<string, MaquinaLinha[]>();
  for (const l of linhas) {
    const chave = `${l.unidade ?? ""}|${l.tipo}`;
    const g = grupos.get(chave);
    if (g) g.push(l);
    else grupos.set(chave, [l]);
  }
  return [...grupos.values()]
    .map((g) => ({ ...totalizar(g, nColunas), tipo: g[0]!.tipo, unidade: g[0]!.unidade }))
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

/** Média de R$/unidade de cada Tipo, usada para destacar máquinas muito acima dela. */
export function mediasPorTipo(linhas: MaquinaLinha[]): Map<string, number> {
  const medias = new Map<string, number>();
  for (const g of porTipo(linhas, 0)) {
    if (g.porUnidade != null) medias.set(`${g.unidade ?? ""}|${g.tipo}`, g.porUnidade);
  }
  return medias;
}

export function acimaDaMedia(l: MaquinaLinha, medias: Map<string, number>): boolean {
  const media = medias.get(`${l.unidade ?? ""}|${l.tipo}`);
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
  /** Máquinas acima de 1,5x a média do seu Tipo. */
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
  const medias = mediasPorTipo(todas);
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
    acima: linhas.filter((l) => acimaDaMedia(l, medias)).length,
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
}): VeiculoDetalhado[] {
  const { linhas, colunas, rateio } = entrada;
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
