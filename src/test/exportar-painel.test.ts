import { describe, expect, it } from "vitest";

import { calcular, detalharVeiculos, type Movimento } from "@/lib/calc";
import { abasPainel } from "@/lib/exportar-painel";
import { periodoParaArquivo } from "@/lib/format";

const mov = (codigo: string, unidade: "HORA" | "KM", quantidade: number): Movimento => ({
  codigo,
  codigo_original: codigo.padStart(5, "0"),
  maquina: `Máquina ${codigo}`,
  tipo: "X",
  unidade,
  quantidade,
});
const custo = (codigo: string, descricao_contabil: string, valor: number, litros = 0) => ({
  codigo,
  coligada: "1",
  descricao_contabil,
  excluir_calculo: false,
  valor,
  litros,
});

describe("Excel do Painel de Custo", () => {
  const colunas = [{ nome: "Combustível", itens: ["COMBUSTIVEIS"] }];
  const r = calcular({
    agregados: [custo("1", "COMBUSTIVEIS", 100, 10), custo("1", "PECAS", 50), custo("2", "COMBUSTIVEIS", 80, 20), custo("3", "PECAS", 7)],
    movimentos: [mov("1", "KM", 100), mov("2", "HORA", 10)],
    vinculos: [],
    colunas,
    categorias: new Map([["1", "Cavalos"]]),
  });
  const veiculos = detalharVeiculos({ linhas: r.maquinas, colunas, rateio: { taxa: 0.5, cavalos: [{ codigo: "1", custo_reboque: 50 }] } });
  const abas = abasPainel(
    [
      { nome: "Consolidado", veiculos, taxaReboque: 0.5 },
      { nome: "10-2026", veiculos: veiculos.slice(0, 1), taxaReboque: 0.5 },
      { nome: "11-2026", veiculos: [], taxaReboque: 0 },
    ],
    ["Combustível"],
  );
  const [cab, ...linhas] = abas[0]!.linhas;
  const valor = (linha: number, coluna: string) => linhas[linha]![cab!.indexOf(coluna)];

  it("cria uma aba por período, só com os custos por veículo", () => {
    expect(abas.map((a) => a.nome)).toEqual(["Consolidado", "10-2026", "11-2026"]);
    expect(abas.map((a) => a.linhas.length)).toEqual([7, 3, 1]);
  });

  it("mantém cada valor sob o cabeçalho certo, como número", () => {
    for (const l of linhas) expect(l).toHaveLength(cab!.length);
    expect(valor(0, "Categoria")).toBe("Cavalos");
    expect(valor(0, "Combustível")).toBe(100);
    expect(valor(0, "Consumo médio")).toBe(10);
    expect(valor(0, "Custo total")).toBe(150);
    expect(valor(0, "Custo Reboque (R$)")).toBe(50);
    expect(valor(0, "Custo Total km + Semi Reboque")).toBe(2);
  });

  it("separa os totais de km, horas e sem movimento", () => {
    expect(linhas.slice(3).map((l) => [l[0], l[cab!.indexOf("Custo total")]])).toEqual([
      ["TOTAL — KM", 150],
      ["TOTAL — HORAS", 80],
      ["TOTAL — SEM KM/HORAS", 7],
    ]);
  });

  it("nomeia o arquivo pelo período, do mês mais antigo ao mais recente", () => {
    expect(periodoParaArquivo([{ ano: 2026, mes: 3 }])).toBe("03-2026");
    expect(periodoParaArquivo([{ ano: 2026, mes: 1 }, { ano: 2025, mes: 12 }])).toBe("12-2025_a_01-2026_2-meses");
  });
});
