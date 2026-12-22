const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const fmtBRL = (n: number | null | undefined) => (n == null ? "—" : brl.format(n));

export const fmtNum = (n: number | null | undefined, casas = 0) =>
  n == null
    ? "—"
    : new Intl.NumberFormat("pt-BR", {
        minimumFractionDigits: casas,
        maximumFractionDigits: casas,
      }).format(n);

/** Quantidade de km ou horas: sem casas quando inteiro, duas quando fracionado. */
export const fmtQtd = (n: number | null | undefined) =>
  n == null ? "—" : fmtNum(n, Number.isInteger(n) ? 0 : 2);

export const fmtBRLCompacto = (n: number) =>
  new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(n);

export const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export const fmtCompetencia = (c: { ano: number; mes: number }) =>
  `${String(c.mes).padStart(2, "0")}/${c.ano}`;

/** Período para nome de arquivo: "03-2026" ou "12-2025_a_02-2026_3-meses". */
export function periodoParaArquivo(competencias: { ano: number; mes: number }[]): string {
  const cronologico = [...competencias].sort((x, y) => x.ano - y.ano || x.mes - y.mes);
  const nomeMes = (c: { ano: number; mes: number }) => fmtCompetencia(c).replace("/", "-");
  const primeiro = cronologico[0];
  const ultimo = cronologico[cronologico.length - 1];
  if (!primeiro || !ultimo) return "sem-competencia";
  return cronologico.length === 1 ? nomeMes(primeiro) : `${nomeMes(primeiro)}_a_${nomeMes(ultimo)}_${cronologico.length}-meses`;
}

export const fmtData = (iso: string | null) => {
  if (!iso) return "—";
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
};

export const rotuloUnidade = (u: "HORA" | "KM" | null) => (u === "HORA" ? "h" : u === "KM" ? "km" : "—");
