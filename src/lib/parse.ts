// Leitura das duas planilhas mensais. Funções puras: recebem as linhas já extraídas do Excel.
import type { DescricaoVeiculo, Unidade } from "./calc";

type Celula = unknown;

const txt = (v: Celula): string | null => {
  if (v == null) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};

const num = (v: Celula): number => {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (v == null) return 0;
  const s = String(v).trim();
  if (s === "") return 0;
  // "1.234,56" -> 1234.56
  const n = Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s);
  return Number.isFinite(n) ? n : 0;
};

/** Código da máquina dentro de NOMECUSTO: "M7105 - POLO TRACK" -> "7105". */
export function extrairCodigo(nomecusto: string | null | undefined): string | null {
  const m = /\bM\s*(\d+)\b/i.exec(nomecusto ?? "");
  if (!m || m[1] == null) return null;
  return normalizarCodigo(m[1]);
}

export function normalizarCodigo(codigo: string): string {
  return codigo.trim().replace(/^0+/, "") || "0";
}

/** Linhas que zeram o centro de custo contábil: ficam gravadas, mas fora de todo cálculo. */
export function deveExcluir(descricao: string | null | undefined): boolean {
  return (descricao ?? "").trim().startsWith("( - )");
}

/** Data do Excel (número de série, Date ou texto dd/mm/aaaa) para aaaa-mm-dd. */
export function dataExcel(v: Celula): string | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") {
    const d = new Date(Math.round((v - 25569) * 86400000));
    return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
  }
  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (br) return `${br[3]}-${br[2]!.padStart(2, "0")}-${br[1]!.padStart(2, "0")}`;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : null;
}

export type CustoLinha = {
  codigo: string | null;
  nomecusto: string | null;
  coligada: string | null;
  grupo_contabil: string | null;
  conta_contabil: string | null;
  descricao_contabil: string;
  nomeproduto: string | null;
  complemento: string | null;
  codund: string | null;
  quantidade: number;
  valor_unitario: number;
  saldo: number;
  historico: string | null;
  data: string | null;
  idpartida: string | null;
  documento: string | null;
  codtmv: string | null;
  excluir_calculo: boolean;
};

export type PreviaCustos = {
  linhas: CustoLinha[];
  ignoradas: number;
  somaTotal: number;
  somaCalculo: number;
  maquinas: number;
  semCodigo: number;
  excluidas: number;
  erro: string | null;
};

const COLUNAS_CUSTO = [
  "COLIGADA",
  "NOMECUSTO",
  "GRUPOCONTABILN9",
  "CONTA_CONTABIL",
  "DESCRICAO_CONTABIL",
  "NOMEPRODUTO",
  "COMPLEMENTO",
  "CODUND",
  "QUANTIDADE",
  "SALDOUNITARIO",
  "SALDO",
  "HISTFATURAMENTO",
  "DATA",
  "IDPARTIDA",
  "CODTMV",
  "DOCUMENTO",
] as const;

export function parseCustos(rows: Celula[][]): PreviaCustos {
  const vazio: PreviaCustos = {
    linhas: [],
    ignoradas: 0,
    somaTotal: 0,
    somaCalculo: 0,
    maquinas: 0,
    semCodigo: 0,
    excluidas: 0,
    erro: null,
  };
  const cab = (rows[0] ?? []).map((c) => (txt(c) ?? "").toUpperCase());
  const idx = new Map<string, number>();
  cab.forEach((nome, i) => {
    if (!idx.has(nome)) idx.set(nome, i);
  });
  const faltando = COLUNAS_CUSTO.filter((c) => !idx.has(c));
  if (faltando.length > 0) {
    return { ...vazio, erro: `Colunas não encontradas na planilha de custos: ${faltando.join(", ")}` };
  }
  const col = (r: Celula[], nome: (typeof COLUNAS_CUSTO)[number]) => r[idx.get(nome) ?? -1];

  const linhas: CustoLinha[] = [];
  let ignoradas = 0;
  for (const r of rows.slice(1)) {
    const nomecusto = txt(col(r, "NOMECUSTO"));
    const descricao = txt(col(r, "DESCRICAO_CONTABIL"));
    if (!nomecusto && !descricao) {
      if (r.some((c) => txt(c) != null)) ignoradas++;
      continue;
    }
    linhas.push({
      codigo: extrairCodigo(nomecusto),
      nomecusto,
      coligada: txt(col(r, "COLIGADA")),
      grupo_contabil: txt(col(r, "GRUPOCONTABILN9")),
      conta_contabil: txt(col(r, "CONTA_CONTABIL")),
      descricao_contabil: descricao ?? "",
      nomeproduto: txt(col(r, "NOMEPRODUTO")),
      complemento: txt(col(r, "COMPLEMENTO")),
      codund: txt(col(r, "CODUND")),
      quantidade: num(col(r, "QUANTIDADE")),
      valor_unitario: num(col(r, "SALDOUNITARIO")),
      saldo: num(col(r, "SALDO")),
      historico: txt(col(r, "HISTFATURAMENTO")),
      data: dataExcel(col(r, "DATA")),
      idpartida: txt(col(r, "IDPARTIDA")),
      documento: txt(col(r, "DOCUMENTO")),
      codtmv: txt(col(r, "CODTMV")),
      excluir_calculo: deveExcluir(descricao),
    });
  }
  const validas = linhas.filter((l) => !l.excluir_calculo);
  return {
    linhas,
    ignoradas,
    somaTotal: linhas.reduce((s, l) => s + l.saldo, 0),
    somaCalculo: validas.reduce((s, l) => s + l.saldo, 0),
    maquinas: new Set(validas.filter((l) => l.codigo != null).map((l) => l.codigo)).size,
    semCodigo: validas.filter((l) => l.codigo == null).length,
    excluidas: linhas.length - validas.length,
    erro: null,
  };
}

export type KmLinha = {
  codigo: string;
  codigo_original: string;
  maquina: string | null;
  tipo: string | null;
  unidade: Unidade;
  quantidade: number;
};

export type PreviaKm = {
  linhas: KmLinha[];
  ignoradas: number;
  somaHoras: number;
  somaKm: number;
  tiposSemMapa: string[];
  erro: string | null;
};

const semAcento = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

export function unidadeDoTipo(
  tipo: string | null,
  mapa: { tipo: string; unidade: Unidade }[],
): Unidade | null {
  if (!tipo) return null;
  const alvo = semAcento(tipo);
  return mapa.find((m) => semAcento(m.tipo) === alvo)?.unidade ?? null;
}

export function parseKm(rows: Celula[][], mapa: { tipo: string; unidade: Unidade }[]): PreviaKm {
  // O cabeçalho real fica na linha 4; procura por "Código" para tolerar pequenas variações.
  let cabecalho = rows.slice(0, 10).findIndex((r) => semAcento(txt(r[0]) ?? "") === "codigo");
  if (cabecalho < 0) cabecalho = 3;
  if (rows.length <= cabecalho) {
    return {
      linhas: [],
      ignoradas: 0,
      somaHoras: 0,
      somaKm: 0,
      tiposSemMapa: [],
      erro: "Cabeçalho (Código | Máquina | Tipo | Horas / Km Rodados) não encontrado.",
    };
  }
  const linhas: KmLinha[] = [];
  const semMapa = new Set<string>();
  let ignoradas = 0;
  for (const r of rows.slice(cabecalho + 1)) {
    const original = txt(r[0]);
    if (!original) {
      if (r.some((c) => txt(c) != null)) ignoradas++;
      continue;
    }
    if (original.toUpperCase() === "TOTAL" || /^obs\.:/i.test(original)) {
      ignoradas++;
      continue;
    }
    const tipo = txt(r[2]);
    let unidade = unidadeDoTipo(tipo, mapa);
    if (!unidade) {
      unidade = "KM";
      semMapa.add(tipo ?? "(sem tipo)");
    }
    linhas.push({
      codigo: normalizarCodigo(original),
      codigo_original: original,
      maquina: txt(r[1]),
      tipo,
      unidade,
      quantidade: num(r[3]),
    });
  }
  return {
    linhas,
    ignoradas,
    somaHoras: linhas.filter((l) => l.unidade === "HORA").reduce((s, l) => s + l.quantidade, 0),
    somaKm: linhas.filter((l) => l.unidade === "KM").reduce((s, l) => s + l.quantidade, 0),
    tiposSemMapa: [...semMapa],
    erro: null,
  };
}

export type CategoriaLinha = { codigo: string; nome: string; categoria: string };

export type PreviaCategorias = {
  itens: CategoriaLinha[];
  /** Linhas com NOMECUSTO sem "M" + número. */
  semCodigo: number;
  /** Linhas sem categoria preenchida. */
  semCategoria: number;
  /** M que aparecem mais de uma vez com categorias diferentes; vale a última. */
  conflitos: string[];
  erro: string | null;
};

/** Lê a planilha de categorias (colunas NOMECUSTO e Categoria). */
export function parseCategorias(rows: Celula[][]): PreviaCategorias {
  const cabecalho = rows.slice(0, 10).findIndex((r) => r.some((c) => semAcento(txt(c) ?? "") === "nomecusto"));
  const vazio = { itens: [], semCodigo: 0, semCategoria: 0, conflitos: [] };
  if (cabecalho < 0) return { ...vazio, erro: "Cabeçalho com as colunas NOMECUSTO e Categoria não encontrado." };
  const cab = rows[cabecalho]!.map((c) => semAcento(txt(c) ?? ""));
  const iNome = cab.indexOf("nomecusto");
  const iCategoria = cab.indexOf("categoria");
  if (iCategoria < 0) return { ...vazio, erro: "Coluna Categoria não encontrada." };

  const porCodigo = new Map<string, CategoriaLinha>();
  const conflitos = new Set<string>();
  let semCodigo = 0;
  let semCategoria = 0;
  for (const r of rows.slice(cabecalho + 1)) {
    const nome = txt(r[iNome]);
    const categoria = txt(r[iCategoria])?.replace(/\s+/g, " ");
    if (!nome && !categoria) continue;
    const codigo = extrairCodigo(nome);
    if (!codigo) {
      semCodigo++;
      continue;
    }
    if (!categoria) {
      semCategoria++;
      continue;
    }
    const anterior = porCodigo.get(codigo);
    if (anterior && anterior.categoria !== categoria) conflitos.add(codigo);
    porCodigo.set(codigo, { codigo, nome: nome!.replace(/\s+/g, " "), categoria });
  }
  return { itens: [...porCodigo.values()], semCodigo, semCategoria, conflitos: [...conflitos], erro: null };
}

const limpar = (v: Celula) => txt(v)?.replace(/\s+/g, " ") ?? null;

/** Linha do cabeçalho: a primeira, entre as 10 primeiras, que tem a coluna pedida. */
function acharCabecalho(rows: Celula[][], coluna: (nome: string) => boolean): { linha: number; colunas: string[] } | null {
  const linha = rows.slice(0, 10).findIndex((r) => r.some((c) => coluna(semAcento(txt(c) ?? ""))));
  if (linha < 0) return null;
  return { linha, colunas: rows[linha]!.map((c) => semAcento(txt(c) ?? "")) };
}

export type PreviaLocais = { locais: string[]; erro: string | null };

/** Lê a planilha de cadastro de locais (coluna Local). */
export function parseLocais(rows: Celula[][]): PreviaLocais {
  const cab = acharCabecalho(rows, (c) => c === "local");
  if (!cab) return { locais: [], erro: "Coluna Local não encontrada." };
  const i = cab.colunas.indexOf("local");
  const locais = new Set<string>();
  for (const r of rows.slice(cab.linha + 1)) {
    const local = limpar(r[i]);
    if (local) locais.add(local);
  }
  return { locais: [...locais], erro: null };
}

export type VinculoLocalLinha = { codigo: string; descricao: string | null; local: string };

export type PreviaVinculoLocais = {
  itens: VinculoLocalLinha[];
  /** Linhas sem código de máquina reconhecível. */
  semCodigo: number;
  /** Linhas sem local preenchido. */
  semLocal: number;
  /** M repetidos com locais diferentes; vale a última linha. */
  conflitos: string[];
  erro: string | null;
};

/** Código da máquina numa célula: 509, "0509", "M509" ou "M509 - CARRETA". */
export function codigoDaCelula(v: Celula): string | null {
  const s = txt(typeof v === "number" ? Math.trunc(v) : v);
  if (!s) return null;
  if (/^\d+$/.test(s)) return normalizarCodigo(s);
  return extrairCodigo(s);
}

export type ResponsavelLinha = { codigo: string; descricao: string | null; responsavel: string };

export type PreviaResponsaveis = {
  itens: ResponsavelLinha[];
  /** Linhas sem código de máquina reconhecível. */
  semCodigo: number;
  /** Linhas sem motorista/responsável preenchido. */
  semResponsavel: number;
  /** M repetidos com responsáveis diferentes; vale a última linha. */
  conflitos: string[];
  erro: string | null;
};

/** Lê a planilha de motorista/responsável (colunas Codigo Máquina, Descrição e Motorista/Responsável). */
export function parseResponsaveis(rows: Celula[][]): PreviaResponsaveis {
  const vazio = { itens: [], semCodigo: 0, semResponsavel: 0, conflitos: [] };
  const cab = acharCabecalho(rows, (c) => c.startsWith("codigo"));
  if (!cab) return { ...vazio, erro: "Cabeçalho com as colunas Codigo Máquina, Descrição e Motorista/Responsável não encontrado." };
  const iCodigo = cab.colunas.findIndex((c) => c.startsWith("codigo"));
  const iResp = cab.colunas.findIndex((c) => c.includes("motorista") || c.includes("responsavel"));
  const iDescricao = cab.colunas.findIndex((c) => c.startsWith("descri"));
  if (iResp < 0) return { ...vazio, erro: "Coluna Motorista/Responsável não encontrada." };

  const porCodigo = new Map<string, ResponsavelLinha>();
  const conflitos = new Set<string>();
  let semCodigo = 0;
  let semResponsavel = 0;
  for (const r of rows.slice(cab.linha + 1)) {
    const responsavel = limpar(r[iResp]);
    if (txt(r[iCodigo]) == null && !responsavel) continue;
    const codigo = codigoDaCelula(r[iCodigo]);
    if (!codigo) {
      semCodigo++;
      continue;
    }
    if (!responsavel) {
      semResponsavel++;
      continue;
    }
    const anterior = porCodigo.get(codigo);
    if (anterior && anterior.responsavel !== responsavel) conflitos.add(codigo);
    porCodigo.set(codigo, { codigo, descricao: iDescricao < 0 ? null : limpar(r[iDescricao]), responsavel });
  }
  return { itens: [...porCodigo.values()], semCodigo, semResponsavel, conflitos: [...conflitos], erro: null };
}

/** Lê a planilha de máquinas por local (colunas Codigo Máquina, Descrição e Local). */
export function parseVinculoLocais(rows: Celula[][]): PreviaVinculoLocais {
  const vazio = { itens: [], semCodigo: 0, semLocal: 0, conflitos: [] };
  const cab = acharCabecalho(rows, (c) => c.startsWith("codigo"));
  if (!cab) return { ...vazio, erro: "Cabeçalho com as colunas Codigo Máquina, Descrição e Local não encontrado." };
  const iCodigo = cab.colunas.findIndex((c) => c.startsWith("codigo"));
  const iLocal = cab.colunas.indexOf("local");
  const iDescricao = cab.colunas.findIndex((c) => c.startsWith("descri"));
  if (iLocal < 0) return { ...vazio, erro: "Coluna Local não encontrada." };

  const porCodigo = new Map<string, VinculoLocalLinha>();
  const conflitos = new Set<string>();
  let semCodigo = 0;
  let semLocal = 0;
  for (const r of rows.slice(cab.linha + 1)) {
    const local = limpar(r[iLocal]);
    if (txt(r[iCodigo]) == null && !local) continue;
    const codigo = codigoDaCelula(r[iCodigo]);
    if (!codigo) {
      semCodigo++;
      continue;
    }
    if (!local) {
      semLocal++;
      continue;
    }
    const anterior = porCodigo.get(codigo);
    if (anterior && anterior.local !== local) conflitos.add(codigo);
    porCodigo.set(codigo, { codigo, descricao: iDescricao < 0 ? null : limpar(r[iDescricao]), local });
  }
  return { itens: [...porCodigo.values()], semCodigo, semLocal, conflitos: [...conflitos], erro: null };
}

// ---------------------------------------------------------------------------
// Descrição do patrimônio -> o que se sabe do veículo, para achar o registro PBEV/INMETRO.

const MARCAS = [
  "FIAT", "VOLKSWAGEN", "VW", "RENAULT", "HYUNDAI", "TOYOTA", "MITSUBISHI", "CHEVROLET", "GM", "FORD", "HONDA",
  "NISSAN", "JEEP", "PEUGEOT", "CITROEN", "KIA", "MERCEDES-BENZ", "MERCEDES", "MB", "IVECO", "SCANIA", "VOLVO", "YAMAHA",
];

/** Palavras da descrição que não ajudam a achar o modelo. */
const IGNORADAS = new Set([
  "CAMINHONETE", "CAMIONETE", "CAMINHAO", "MOTOCICLETA", "MOTO", "ONIBUS", "CAVALO", "MECANICO", "AUTOMOVEL", "CARRO",
  "PORTAS", "PORTA", "P", "FLEX", "MT", "AT", "MA", "D", "DSL", "DIESEL", "4X4", "4X2", "MPI", "8V", "12V", "16V", "E", "DE", "CS",
]);

/** Erros de digitação comuns nas descrições do patrimônio. */
const CORRECOES: Record<string, string> = { TRITTON: "TRITON", ENDURACE: "ENDURANCE", OUTDOR: "OUTDOOR" };

/**
 * Lê a descrição do patrimônio, ex.: "M6736 FIAT STRADA FREEDOM CD 1.4 FLEX 4 PORTAS".
 * Não inventa nada: o que a descrição não diz fica null.
 */
export function descreverVeiculo(nome: string): DescricaoVeiculo {
  let t = semAcento(nome).toUpperCase();
  t = t.replace(/^\s*M\s*\d+\s*-?\s*/, " ").replace(/([A-Z])(\d[.,]\d)(?!\d)/g, "$1 $2");
  const ano = /\b(?:19|20)\d{2}\s*\/\s*((?:19|20)\d{2})\b/.exec(t)?.[1] ?? /\b(20[0-4]\d)\b/.exec(t)?.[1] ?? null;
  t = t.replace(/\b(?:19|20)\d{2}\s*\/\s*(?:19|20)\d{2}\b/g, " ");
  const motor = /\b(\d)[.,](\d)(?!\d)/.exec(t);
  const diesel = /\b(D|DSL|DIESEL)\b/.test(t) || /\b\d[.,]\d\s*D\b/.test(t);
  const flex = /\bFLEX\b/.test(t);
  const automatico = /\b(AT|AUT|AUTOMATICO|CVT)\b/.test(t) ? true : /\b(MT|MANUAL)\b/.test(t) ? false : null;
  t = t
    .replace(/\b\d[.,]\d(?!\d)[A-Z]?\b/g, " ")
    .replace(/\b\d\s*X\s*\d\b/g, " 4X4 ")
    .replace(/\bCABINE\s+DUPLA\b/g, " CD ")
    .replace(/\bL\s*200\b/g, " L200 ")
    .replace(/\b0?\d\s*P\b/g, " ")
    .replace(/\b\d\s+PORTAS?\b/g, " ")
    .replace(/\b8\s*V\b/g, " ");
  const tokens = t
    .split(/[^A-Z0-9-]+/)
    .map((p) => CORRECOES[p] ?? p)
    .filter((p) => p && p !== "-" && !IGNORADAS.has(p) && !/^\d+$/.test(p));
  const iMarca = tokens.findIndex((p) => MARCAS.includes(p));
  const marca = iMarca >= 0 ? tokens[iMarca]! : null;
  const resto = tokens.filter((_, i) => i !== iMarca);
  return {
    marca,
    modelo: resto[0] ?? null,
    termos: resto.slice(1),
    motor: motor ? `${motor[1]}.${motor[2]}` : null,
    diesel,
    flex,
    automatico,
    ano: ano ? Number(ano) : null,
  };
}
