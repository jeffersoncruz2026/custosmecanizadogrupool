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

export const fmtData = (iso: string | null) => {
  if (!iso) return "—";
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
};

export const rotuloUnidade = (u: "HORA" | "KM" | null) => (u === "HORA" ? "h" : u === "KM" ? "km" : "—");
