import { registroDaApi } from "@/lib/benchmark";
import { parseResponsaveis } from "@/lib/parse";
import { describe, expect, it } from "vitest";

import {
  PENDENTE_CLASSIFICACAO,
  VERSAO_REGRAS_BENCHMARK,
  aplicarReferenciaManual,
  ehReferenciaManual,
  validarReferenciaManual,
  benchmarkDaLinha,
  combustivelDosAbastecimentos,
  combustivelParaComparar,
  diferencaPercentual,
  identificarRegistro,
  mesclarBaseBenchmark,
  precisaAtualizarBenchmark,
  type BenchmarkVeiculo,
  type RegistroPbev,
  SEM_LOCAL,
  localDe,
  nomeExistente,
  acimaDaMedia,
  calcular,
  categoriaDe,
  categoriaExistente,
  limparCategoria,
  ordenarCategorias,
  chaveItem,
  normalizarComplemento,
  detalharVeiculos,
  mediasPorTipo,
  porTipo,
  porUnidade,
  resumoPainel,
  totalizar,
  totalizarVeiculos,
  type Agregado,
  type Movimento,
} from "@/lib/calc";
import {
  codigoDaCelula,
  dataExcel,
  descreverVeiculo,
  deveExcluir,
  extrairCodigo,
  parseCategorias,
  parseCustos,
  parseKm,
  parseLocais,
  parseVinculoLocais,
} from "@/lib/parse";

const ag = (codigo: string | null, descricao: string, valor: number, extra: Partial<Agregado> = {}): Agregado => ({
  codigo,
  coligada: "1",
  descricao_contabil: descricao,
  excluir_calculo: false,
  valor,
  litros: 0,
  ...extra,
});

const mov = (codigo: string, tipo: string, unidade: "HORA" | "KM", quantidade: number): Movimento => ({
  codigo,
  codigo_original: codigo.padStart(5, "0"),
  maquina: `Máquina ${codigo}`,
  tipo,
  unidade,
  quantidade,
});

const padrao = [
  { nome: "Combustível", itens: ["COMBUSTIVEIS E LUBRIFICANTES"] },
  { nome: "Peças e Pneus", itens: ["PECAS, ACESSORIOS E MATERIAIS", "PNEUS E CAMARAS"] },
];

describe("código da máquina", () => {
  it("extrai o código de NOMECUSTO sem zeros à esquerda", () => {
    expect(extrairCodigo("M7105 - POLO TRACK")).toBe("7105");
    expect(extrairCodigo("M6 - TRATOR MF 265")).toBe("6");
    expect(extrairCodigo("CAVALO MECÂNICO VW 25420 CONSTELLATION M6263")).toBe("6263");
    expect(extrairCodigo("M06905 - CAMINHÃO")).toBe("6905");
  });

  it("deixa centros de rateio sem código", () => {
    expect(extrairCodigo("RATEIO MAQUINAS LEVES")).toBeNull();
    expect(extrairCodigo("CUSTO PESSOAL COLHEITADEIRAS")).toBeNull();
    expect(extrairCodigo("TRATOR JOHN DEERE 5705")).toBeNull();
  });
});

describe("linhas ( - )", () => {
  it("marca para exclusão só as descrições que começam com ( - )", () => {
    expect(deveExcluir("( - ) TRANSFERENCIA DE CUSTOS")).toBe(true);
    expect(deveExcluir("( - ) OUTROS CUSTOS")).toBe(true);
    expect(deveExcluir("DEPRECIACOES")).toBe(false);
  });

  it("não entram em nenhum cálculo, mas os demais negativos entram", () => {
    const r = calcular({
      agregados: [
        ag("10", "DEPRECIACOES", 1000),
        ag("10", "DEPRECIACOES", -90),
        ag("10", "( - ) TRANSFERENCIA DE CUSTOS", -910, { excluir_calculo: true }),
      ],
      movimentos: [mov("10", "Trator", "HORA", 10)],
      vinculos: [],
      colunas: padrao,
    });
    expect(r.maquinas[0]?.total).toBe(910);
    expect(r.excluido).toBe(-910);
  });
});

describe("custo por máquina", () => {
  const agregados = [
    ag("10", "COMBUSTIVEIS E LUBRIFICANTES", 600, { litros: 100 }),
    ag("10", "PNEUS E CAMARAS", 300),
    ag("10", "SEGUROS", 100),
    ag("20", "PECAS, ACESSORIOS E MATERIAIS", 500),
    ag("20", "COMBUSTIVEIS E LUBRIFICANTES", 400, { litros: 80 }),
    ag("30", "SEGUROS", 50),
    ag(null, "SALARIOS E ORDENADOS", 2000),
    ag("99", "IPVA", 70),
  ];
  const movimentos = [
    mov("10", "Caminhão", "KM", 1000),
    mov("20", "Trator", "HORA", 40),
    mov("30", "Automóvel", "KM", 0),
    mov("40", "Trator", "HORA", 5),
  ];
  const r = calcular({ agregados, movimentos, vinculos: [], colunas: padrao });
  const maq = (c: string) => r.maquinas.find((m) => m.codigo === c)!;

  it("divide o custo total pelos km ou horas", () => {
    expect(maq("10").total).toBe(1000);
    expect(maq("10").porUnidade).toBe(1);
    expect(maq("20").porUnidade).toBe(22.5);
  });

  it("não calcula R$/unidade sem km ou horas", () => {
    expect(maq("30").porUnidade).toBeNull();
    expect(maq("99").porUnidade).toBeNull();
    expect(maq("99").temMovimento).toBe(false);
  });

  it("soma colunas da visão + Custo de Manutenção = Custo Total em toda máquina", () => {
    for (const m of r.maquinas) {
      expect(m.colunas.reduce((s, v) => s + v, 0) + m.manutencao).toBeCloseTo(m.total, 6);
    }
    expect(maq("10").colunas).toEqual([600, 300]);
    expect(maq("10").manutencao).toBe(100);
  });

  it("mostra o consumo em km/L para veículos e L/h para máquinas", () => {
    expect(maq("10").consumo).toBe(10);
    expect(maq("20").consumo).toBe(2);
  });

  it("mantém os centros de rateio separados, sem distribuir entre as máquinas", () => {
    expect(r.rateio.total).toBe(2000);
    expect(r.maquinas.reduce((s, m) => s + m.total, 0)).toBe(2020);
  });

  it("nunca soma horas com km", () => {
    const u = porUnidade(r.maquinas, padrao.length);
    expect(u.KM.quantidade).toBe(1000);
    expect(u.HORA.quantidade).toBe(45);
    expect(u.KM.porUnidade).toBe(1.05);
    expect(u.HORA.porUnidade).toBe(20);
    expect(totalizar(r.maquinas, 2).total).toBe(2020);
  });

  it("aplica o vínculo manual entre código de custo e código de km", () => {
    const v = calcular({ agregados, movimentos, vinculos: [{ codigo_custo: "99", codigo_km: "40" }], colunas: padrao });
    const m40 = v.maquinas.find((m) => m.codigo === "40")!;
    expect(m40.total).toBe(70);
    expect(m40.porUnidade).toBe(14);
    expect(v.maquinas.some((m) => m.codigo === "99")).toBe(false);
  });

  it("destaca quem passa de 1,5x a média do mesmo Tipo", () => {
    const linhas = calcular({
      agregados: [ag("1", "SEGUROS", 100), ag("2", "SEGUROS", 100), ag("3", "SEGUROS", 700)],
      movimentos: [mov("1", "Trator", "HORA", 10), mov("2", "Trator", "HORA", 10), mov("3", "Trator", "HORA", 10)],
      vinculos: [],
      colunas: [],
    }).maquinas;
    const medias = mediasPorTipo(linhas);
    expect(linhas.filter((l) => acimaDaMedia(l, medias)).map((l) => l.codigo)).toEqual(["3"]);
  });
});

describe("planilha de km/horas", () => {
  const mapa = [
    { tipo: "Trator", unidade: "HORA" as const },
    { tipo: "Ônibus", unidade: "KM" as const },
  ];
  const rows = [
    ["Movimento das Máquinas"],
    ["Empresa | Período"],
    [],
    ["Código", "Máquina", "Tipo", "Horas / Km Rodados"],
    ["06420", "ÔNIBUS X", "Ônibus", 856],
    ["00029", "TRATOR Y", "Trator", 132],
    ["00500", "DRONE", "Drone", 12],
    ["TOTAL", null, null, 1000],
    [],
    ["Obs.: coluna Tipo classificada"],
  ];
  const p = parseKm(rows, mapa);

  it("lê o cabeçalho na linha 4 e ignora TOTAL, vazias e Obs.", () => {
    expect(p.linhas).toHaveLength(3);
    expect(p.ignoradas).toBe(2);
  });

  it("guarda o código original e o normalizado", () => {
    expect(p.linhas[0]).toMatchObject({ codigo: "6420", codigo_original: "06420", unidade: "KM" });
    expect(p.linhas[1]).toMatchObject({ codigo: "29", unidade: "HORA" });
  });

  it("usa KM e avisa quando o Tipo não tem mapeamento", () => {
    expect(p.linhas[2]?.unidade).toBe("KM");
    expect(p.tiposSemMapa).toEqual(["Drone"]);
  });
});

describe("planilha de custos", () => {
  it("converte a data do Excel e marca exclusões", () => {
    expect(dataExcel(46356)).toBe("2026-11-30");
    const cab = ["COLIGADA", "NOMECUSTO", "GRUPOCONTABILN9", "CONTA_CONTABIL", "DESCRICAO_CONTABIL", "NOMEPRODUTO", "COMPLEMENTO", "CODUND", "QUANTIDADE", "SALDOUNITARIO", "SALDO", "HISTFATURAMENTO", "DATA", "IDPARTIDA", "CODTMV", "DOCUMENTO"];
    const p = parseCustos([
      cab,
      ["1", "M7105 - POLO", "g", "c", "SEGUROS", null, null, null, 0, 0, 83.56, null, 46356, 1, null, null],
      ["1", "M7105 - POLO", "g", "c", "( - ) OUTROS CUSTOS", null, null, null, 0, 0, -83.56, null, 46356, 2, null, null],
      ["1", "RATEIO MAQUINAS LEVES", "g", "c", "SEGUROS", null, null, null, 0, 0, 10, null, 46356, 3, null, null],
    ]);
    expect(p.linhas).toHaveLength(3);
    expect(p.somaCalculo).toBeCloseTo(93.56, 6);
    expect(p.excluidas).toBe(1);
    expect(p.maquinas).toBe(1);
    expect(p.linhas[2]?.codigo).toBeNull();
  });
});

describe("painel de custo", () => {
  const r = calcular({
    agregados: [
      ag("1", "COMBUSTIVEIS E LUBRIFICANTES", 300, { litros: 50 }),
      ag("1", "SEGUROS", 100),
      ag("2", "PNEUS E CAMARAS", 400),
      ag("3", "COMBUSTIVEIS E LUBRIFICANTES", 200, { litros: 40 }),
      ag(null, "SALARIOS", 1000),
    ],
    movimentos: [mov("1", "Ônibus", "KM", 500), mov("2", "Caminhão", "KM", 100), mov("3", "Trator", "HORA", 10)],
    vinculos: [],
    colunas: padrao,
    categorias: new Map([["1", "Ônibus"]]),
  });

  it("sem categoria, o total é máquinas + rateio e fecha com as colunas", () => {
    const p = resumoPainel(r.maquinas, r.rateio, padrao.length, null);
    expect(p.total).toBe(2000);
    expect(p.colunas).toEqual([500, 400]);
    expect(p.colunas.reduce((s, v) => s + v, 0) + p.manutencao).toBe(p.total);
    expect(p.rateioNoTotal).toBe(true);
  });

  it("com categoria, soma só as máquinas daquela categoria do cadastro, sem rateio", () => {
    const p = resumoPainel(r.maquinas, r.rateio, padrao.length, "Ônibus");
    expect(p.maquinas).toBe(1);
    expect(p.total).toBe(400);
    expect(p.colunas).toEqual([300, 0]);
    expect(p.manutencao).toBe(100);
    expect(p.rateioNoTotal).toBe(false);
    expect(p.km.porUnidade).toBeCloseTo(0.8);
    expect(p.km.consumo).toBeCloseTo(10);
    expect(p.hora.porUnidade).toBeNull();
  });

  it("não mistura km com horas", () => {
    const p = resumoPainel(r.maquinas, r.rateio, padrao.length, null);
    expect(p.km.porUnidade).toBeCloseTo(800 / 600);
    expect(p.hora.porUnidade).toBeCloseTo(20);
    expect(p.hora.consumo).toBeCloseTo(4);
  });

  it("acumula custos, km e litros de meses diferentes antes de calcular as médias", () => {
    const acumulado = calcular({
      agregados: [
        ag("1", "COMBUSTIVEIS E LUBRIFICANTES", 300, { litros: 50 }),
        ag("1", "COMBUSTIVEIS E LUBRIFICANTES", 500, { litros: 50 }),
        ag(null, "SALARIOS", 100),
        ag(null, "SALARIOS", 200),
      ],
      movimentos: [mov("1", "Ônibus", "KM", 500), mov("1", "Ônibus", "KM", 300)],
      vinculos: [],
      categorias: new Map([["1", "Ônibus"]]),
      colunas: padrao,
    });
    const p = resumoPainel(acumulado.maquinas, acumulado.rateio, padrao.length, "Ônibus");
    expect(p.total).toBe(800);
    expect(p.colunas[0]).toBe(800);
    expect(p.litros).toBe(100);
    expect(p.km.porUnidade).toBe(1);
    expect(p.km.consumo).toBe(8);
    expect(acumulado.rateio.total).toBe(300);
  });
});

describe("custos por veículo no painel", () => {
  const agregados = [
    ag("1", "COMBUSTIVEIS E LUBRIFICANTES", 300, { litros: 50 }),
    ag("1", "DEPRECIACOES", 100),
    ag("1", "SALARIOS E ORDENADOS", 50),
    ag("1", "SEGUROS", 100),
  ];
  const colunas = [...padrao, { nome: "Depreciação", itens: ["DEPRECIACOES"] }, { nome: "Salários", itens: ["SALARIOS E ORDENADOS"] }];
  const linhas = calcular({ agregados, movimentos: [mov("1", "Caminhão", "KM", 500)], vinculos: [], colunas }).maquinas;
  const detalhado = detalharVeiculos({ linhas, colunas })[0]!;

  it("separa combustível, manutenção, depreciação e salários sem perder o total", () => {
    expect(detalhado.combustivel).toBe(300);
    expect(detalhado.custoManutencao).toBe(100);
    expect(detalhado.depreciacao).toBe(100);
    expect(detalhado.salarios).toBe(50);
    expect(detalhado.total).toBe(550);
  });

  it("totaliza os campos da tabela na mesma unidade", () => {
    const t = totalizarVeiculos([detalhado]);
    expect(t.combustivelManutencao).toBe(400);
    expect(t.quantidade).toBe(500);
    expect(t.litros).toBe(50);
    expect(t.consumo).toBe(10);
  });
});

describe("rateio dos semirreboques", () => {
  // Semirreboques custaram 300; cavalos rodaram 1.000 km (M1 = 400, M2 = 600): taxa de R$ 0,30/km.
  const agregados = [ag("1", "SEGUROS", 800), ag("2", "SEGUROS", 600), ag("3", "SEGUROS", 500), ag("9", "SEGUROS", 300)];
  const movimentos = [mov("1", "Cavalo Mecânico", "KM", 400), mov("2", "Cavalo Mecânico", "KM", 600), mov("3", "Ônibus", "KM", 100)];
  const linhas = calcular({ agregados, movimentos, vinculos: [], colunas: [] }).maquinas;
  const rateio = {
    taxa: 0.3,
    cavalos: [
      { codigo: "1", custo_reboque: 120 },
      { codigo: "2", custo_reboque: 180 },
    ],
  };
  const veiculos = detalharVeiculos({ linhas, colunas: [], rateio });
  const de = (codigo: string) => veiculos.find((v) => v.codigo === codigo)!;

  it("dá a cada cavalo o custo de reboque proporcional ao km e soma a taxa ao R$/km", () => {
    expect(de("1").reboque).toBe(120);
    expect(de("1").reboquePorKm).toBe(0.3);
    expect(de("1").totalComReboquePorKm).toBeCloseTo(2.3);
    expect(de("2").reboque).toBe(180);
    expect(de("2").totalComReboquePorKm).toBeCloseTo(1.3);
  });

  it("deixa vazias as colunas de reboque de quem não é cavalo", () => {
    expect(de("3").reboque).toBeNull();
    expect(de("3").reboquePorKm).toBeNull();
    expect(de("3").totalComReboquePorKm).toBeNull();
    expect(de("9").reboque).toBeNull();
  });

  it("na linha de total, Custo Reboque é a soma da coluna e não muda o custo total", () => {
    const t = totalizarVeiculos(veiculos.filter((v) => v.unidade === "KM"));
    expect(t.reboque).toBe(300);
    expect(t.total).toBe(1900);
  });

  it("sem km nos cavalos, a taxa é 0 e nenhum R$/km de reboque aparece", () => {
    const semKm = calcular({ agregados, movimentos: [mov("1", "Cavalo Mecânico", "KM", 0)], vinculos: [], colunas: [] }).maquinas;
    const v = detalharVeiculos({ linhas: semKm, colunas: [], rateio: { taxa: 0, cavalos: [{ codigo: "1", custo_reboque: 0 }] } });
    const cavalo = v.find((l) => l.codigo === "1")!;
    expect(cavalo.reboque).toBe(0);
    expect(cavalo.reboquePorKm).toBeNull();
    expect(cavalo.totalComReboquePorKm).toBeNull();
  });
});

describe("conta separada por complemento", () => {
  const leves = "RATEIO CUSTO DE PESSOAL - MAQUINAS LEVES";
  const medias = "RATEIO CUSTO DE PESSOAL - MAQUINAS MEDIAS";

  it("ignora a data do fim do complemento", () => {
    expect(normalizarComplemento("RATEIO CUSTO DE PESSOAL - MAQUINAS LEVES - 30/11/2026")).toBe(leves);
    expect(normalizarComplemento(null)).toBe("(sem complemento)");
  });

  it("manda cada complemento da mesma conta para a sua coluna", () => {
    const r = calcular({
      agregados: [
        ag("1", "RATEIO RECEBIDO", 100, { complemento: leves }),
        ag("2", "RATEIO RECEBIDO", 300, { complemento: medias }),
      ],
      movimentos: [mov("1", "Trator", "HORA", 10), mov("2", "Trator", "HORA", 10)],
      vinculos: [],
      colunas: [
        { nome: "Pessoal leves", itens: [chaveItem("RATEIO RECEBIDO", leves)] },
        { nome: "Pessoal médias", itens: [chaveItem("RATEIO RECEBIDO", medias)] },
      ],
    });
    const m1 = r.maquinas.find((m) => m.codigo === "1");
    const m2 = r.maquinas.find((m) => m.codigo === "2");
    expect(m1?.colunas).toEqual([100, 0]);
    expect(m2?.colunas).toEqual([0, 300]);
  });

  it("usa a conta inteira quando a visão não escolheu o complemento", () => {
    const r = calcular({
      agregados: [ag("1", "RATEIO RECEBIDO", 100, { complemento: leves }), ag("1", "RATEIO RECEBIDO", 50, { complemento: medias })],
      movimentos: [mov("1", "Trator", "HORA", 10)],
      vinculos: [],
      colunas: [
        { nome: "Leves", itens: [chaveItem("RATEIO RECEBIDO", leves)] },
        { nome: "Rateio", itens: ["RATEIO RECEBIDO"] },
      ],
    });
    const m = r.maquinas[0];
    expect(m?.colunas).toEqual([100, 50]);
    expect(m?.manutencao).toBe(0);
  });
});


describe("tabela acompanha a visão salva", () => {
  it("reflete rateio por complemento em salários e outras colunas, sem reclassificar como manutenção", () => {
    const agregados = [
      ag("1", "RATEIO RECEBIDO", 100, { complemento: "PESSOAL" }),
      ag("1", "RATEIO RECEBIDO", 40, { complemento: "OFICINA" }),
      ag("1", "SEGUROS", 10),
    ];
    const montar = (colunas: { nome: string; itens: string[] }[]) => {
      const r = calcular({ agregados, movimentos: [mov("1", "Ônibus", "KM", 100)], vinculos: [], colunas });
      return detalharVeiculos({ linhas: r.maquinas, colunas });
    };
    const colunas = [
      { nome: "Salários", itens: [chaveItem("RATEIO RECEBIDO", "PESSOAL")] },
      { nome: "Oficina", itens: [chaveItem("RATEIO RECEBIDO", "OFICINA")] },
    ];
    const linhas = montar(colunas);
    expect(linhas[0]?.salarios).toBe(100);
    expect(linhas[0]?.colunas).toEqual([100, 40]);
    expect(linhas[0]?.custoManutencao).toBe(10);
    const total = totalizarVeiculos(linhas);
    expect(total.colunas).toEqual([100, 40]);
    expect(total.colunas.reduce((s, v) => s + v, 0) + total.custoManutencao).toBe(total.total);
    const alteradas = montar([{ nome: "Salários", itens: colunas.flatMap((c) => c.itens) }]);
    expect(alteradas[0]?.salarios).toBe(140);
    expect(alteradas[0]?.total).toBe(150);
    const removidas = montar([]);
    expect(removidas[0]?.salarios).toBe(0);
    expect(removidas[0]?.custoManutencao).toBe(150);
  });
});

describe("cadastro de categorias", () => {
  it("lê NOMECUSTO e Categoria e tira o M do nome", () => {
    const p = parseCategorias([
      ["NOMECUSTO", "Categoria"],
      ["M7105 - POLO TRACK", "Automóveis"],
      ["M6985 ONIBUS VOLKSWAGEN", " Ônibus "],
      ["SEM CODIGO", "Motos"],
      ["M0863 - PULVERIZADOR", null],
      ["M7105 - POLO TRACK", "Fiat Strada"],
    ]);
    expect(p.erro).toBeNull();
    expect(p.itens).toEqual([
      { codigo: "7105", nome: "M7105 - POLO TRACK", categoria: "Fiat Strada" },
      { codigo: "6985", nome: "M6985 ONIBUS VOLKSWAGEN", categoria: "Ônibus" },
    ]);
    expect(p.semCodigo).toBe(1);
    expect(p.semCategoria).toBe(1);
    expect(p.conflitos).toEqual(["7105"]);
  });

  it("avisa quando a planilha não tem o cabeçalho", () => {
    expect(parseCategorias([["A", "B"]]).erro).not.toBeNull();
  });

  it("quem não está no cadastro fica pendente; vínculo manual usa a categoria do código de custo", () => {
    const cadastro = new Map([["10", "Motos"]]);
    expect(categoriaDe("10", cadastro)).toBe("Motos");
    expect(categoriaDe("99", cadastro)).toBe(PENDENTE_CLASSIFICACAO);
    expect(categoriaDe("20", cadastro, [{ codigo_custo: "10", codigo_km: "20" }])).toBe("Motos");

    const r = calcular({
      agregados: [ag("1", "SEGUROS", 100), ag("2", "SEGUROS", 50)],
      movimentos: [mov("1", "Ônibus", "KM", 10)],
      vinculos: [],
      colunas: padrao,
      categorias: new Map([["1", "Ônibus"]]),
    });
    const porCodigo = new Map(r.maquinas.map((m) => [m.codigo, m.categoria]));
    expect(porCodigo.get("1")).toBe("Ônibus");
    expect(porCodigo.get("2")).toBe(PENDENTE_CLASSIFICACAO);
  });

  it("ordena as categorias com a pendente por último", () => {
    expect(ordenarCategorias(["Ônibus", PENDENTE_CLASSIFICACAO, "Automóveis", "Motos", "Ônibus"])).toEqual([
      "Automóveis",
      "Motos",
      "Ônibus",
      PENDENTE_CLASSIFICACAO,
    ]);
  });
});

describe("nova categoria manual", () => {
  it("limpa espaços e acha nome repetido sem olhar maiúsculas e acentos", () => {
    expect(limparCategoria("  Tratores   Esteira ")).toBe("Tratores Esteira");
    expect(categoriaExistente("onibus", ["Ônibus", "Motos"])).toBe("Ônibus");
    expect(categoriaExistente(" MOTOS ", ["Ônibus", "Motos"])).toBe("Motos");
    expect(categoriaExistente("pendente classificacao", [])).toBe(PENDENTE_CLASSIFICACAO);
    expect(categoriaExistente("Drones", ["Ônibus"])).toBeNull();
  });
});

describe("locais", () => {
  it("lê o cadastro de locais sem repetir nomes", () => {
    const p = parseLocais([["Local"], ["Band. Seringal"], ["  Faz.  Canadá "], [null], ["Band. Seringal"]]);
    expect(p.erro).toBeNull();
    expect(p.locais).toEqual(["Band. Seringal", "Faz. Canadá"]);
    expect(parseLocais([["Nome"]]).erro).not.toBeNull();
  });

  it("reconhece o código da máquina como número, texto ou M", () => {
    expect(codigoDaCelula(509)).toBe("509");
    expect(codigoDaCelula("0509")).toBe("509");
    expect(codigoDaCelula("M509 - CARRETA")).toBe("509");
    expect(codigoDaCelula("CARRETA")).toBeNull();
  });

  it("lê o vínculo de máquinas por local", () => {
    const p = parseVinculoLocais([
      ["Codigo Máquina", "Descrição", "Local"],
      [509, "Carreta De Metal Basculante", "Band. Seringal"],
      [5750, "Carreta/Metal ", "Porteira Seringal"],
      ["sem código", "x", "Band. Seringal"],
      [6236, "Carretao", null],
      [509, "Carreta De Metal Basculante", "Porteira Seringal"],
    ]);
    expect(p.erro).toBeNull();
    expect(p.itens).toEqual([
      { codigo: "509", descricao: "Carreta De Metal Basculante", local: "Porteira Seringal" },
      { codigo: "5750", descricao: "Carreta/Metal", local: "Porteira Seringal" },
    ]);
    expect(p.semCodigo).toBe(1);
    expect(p.semLocal).toBe(1);
    expect(p.conflitos).toEqual(["509"]);
  });

  it("máquina sem vínculo fica Sem local; nome repetido é achado sem acento", () => {
    const locais = new Map([["10", "Faz. Canadá"]]);
    expect(localDe("10", locais)).toBe("Faz. Canadá");
    expect(localDe("11", locais)).toBe(SEM_LOCAL);
    expect(localDe("20", locais, [{ codigo_custo: "10", codigo_km: "20" }])).toBe("Faz. Canadá");
    expect(nomeExistente("faz. canada", ["Faz. Canadá"])).toBe("Faz. Canadá");
  });

  it("o filtro de local no painel soma só as máquinas do local, sem rateio", () => {
    const r = calcular({
      agregados: [ag("1", "SEGUROS", 100), ag("2", "SEGUROS", 50), ag(null, "SALARIOS", 1000)],
      movimentos: [mov("1", "Ônibus", "KM", 10), mov("2", "Ônibus", "KM", 10)],
      vinculos: [],
      colunas: padrao,
      categorias: new Map([
        ["1", "Ônibus"],
        ["2", "Ônibus"],
      ]),
      locais: new Map([["1", "Faz. Canadá"]]),
    });
    expect(resumoPainel(r.maquinas, r.rateio, padrao.length, null, "Faz. Canadá").total).toBe(100);
    expect(resumoPainel(r.maquinas, r.rateio, padrao.length, "Ônibus", SEM_LOCAL).total).toBe(50);
    const semFiltro = resumoPainel(r.maquinas, r.rateio, padrao.length, null, null);
    expect(semFiltro.total).toBe(1150);
    expect(semFiltro.rateioNoTotal).toBe(true);
  });
});

const reg = (id: string, extra: Partial<RegistroPbev> = {}): RegistroPbev => ({
  id,
  vehicleId: `v-${id}`,
  marca: "FIAT",
  modelo: "STRADA",
  versao: "FREEDOM CD13",
  motor: "1.3-8V",
  transmissao: "M-5",
  combustivel: "Flex",
  categoria: "CARGA DERIVADO",
  anoTabela: 2025,
  anoModelo: null,
  consumo: { gasolina: { cidade: 12.8, estrada: 14.4 }, etanol: { cidade: 8.9, estrada: 10 } },
  fonte: { nome: "PBEV/INMETRO", documento: "Tabela PBEV 2025", url: "https://www.gov.br/x.pdf", atualizadoEm: null, pagina: 3, linha: 4, importadoEm: null },
  ...extra,
});

describe("benchmark de consumo", () => {
  it("lê a descrição do patrimônio sem inventar o que falta", () => {
    expect(descreverVeiculo("M101251 - FIAT STRADA FREEDOM CD 1.3 FLEX 4P")).toEqual({
      marca: "FIAT", modelo: "STRADA", termos: ["FREEDOM", "CD"], motor: "1.3", diesel: false, flex: true, automatico: null, ano: null,
    });
    const l200 = descreverVeiculo("M12051 - CAMIONETE L 200 TRITTON GLS 2.4 D 4X4 AT");
    expect(l200).toMatchObject({ marca: null, modelo: "L200", termos: ["TRITON", "GLS"], motor: "2.4", diesel: true, automatico: true });
    expect(descreverVeiculo("M12284 - HYUNDAI HB20S 1.0M COMFORT FLEX 05P")).toMatchObject({ modelo: "HB20S", motor: "1.0", termos: ["COMFORT"] });
    expect(descreverVeiculo("M12057 - VOLKSWAGEN TAOS HIGHLINE 2024/2024")).toMatchObject({ modelo: "TAOS", motor: null, ano: 2024 });
    expect(descreverVeiculo("FIAT STRADA FREEDOM CD1.3 FLEX 8V 4P")).toMatchObject({ motor: "1.3", termos: ["FREEDOM", "CD"] });
  });

  it("usa o combustível dos abastecimentos para separar diesel de gasolina/flex", () => {
    const d = descreverVeiculo("CAMIONETE TOYOTA HILUX 4 X 4 SR AT");
    const registros = [
      reg("g", { marca: "TOYOTA", modelo: "Hilux SW4 Gasolina 4X4", versao: "SRX", motor: "4.0-24V", combustivel: "Gasolina", transmissao: "A-5" }),
      reg("d", { marca: "TOYOTA", modelo: "HILUX DIESEL 4X4", versao: "SR", motor: "2.8-16V", combustivel: "Diesel", transmissao: "A-6" }),
    ];
    expect(identificarRegistro(d, registros, "diesel").registro?.id).toBe("d");
    expect(identificarRegistro(d, registros, "gasolina").registro?.id).toBe("g");
    const srv = descreverVeiculo("TOYOTA HILUX CD DSL 4 X 4 SRV AT");
    const hilux = (id: string, versao: string) => reg(id, { marca: "TOYOTA", modelo: "HILUX DIESEL 4X4", versao, motor: "2.8-16V", combustivel: "Diesel", transmissao: "A-6" });
    expect(identificarRegistro(srv, [hilux("sr", "SR"), hilux("srv", "SRV")], "diesel").registro?.id).toBe("srv");
  });

  it("identifica automaticamente quando só uma configuração combina, na tabela mais nova", () => {
    const d = descreverVeiculo("FIAT STRADA FREEDOM CD 1.3 FLEX");
    const r = identificarRegistro(d, [
      reg("a", { anoTabela: 2024 }),
      reg("b", { anoTabela: 2025 }),
      reg("c", { versao: "VOLCANO 13AT", transmissao: "CVT-7" }),
      reg("d", { motor: "1.4-8V", versao: "FREEDOM CD" }),
    ]);
    expect(r.status).toBe("automatico");
    expect(r.registro?.id).toBe("b");
  });

  it("fica em dúvida quando duas versões empatam, sugerindo a mais próxima", () => {
    const d = descreverVeiculo("FIAT ARGO 1.0 FLEX");
    const r = identificarRegistro(d, [
      reg("a", { modelo: "ARGO", versao: "1.0", motor: "1.0-6V" }),
      reg("b", { modelo: "ARGO", versao: "DRIVE 1.0", motor: "1.0-6V" }),
    ]);
    expect(r.status).toBe("duvida");
    expect(r.registro?.id).toBe("a");
    expect(r.candidatos.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("não aceita modelo só na versão, outro motor, outro combustível ou elétrico", () => {
    const caminhao = descreverVeiculo("M4501 - CAMINHÃO FORD CARGO 1717 E");
    expect(identificarRegistro(caminhao, [reg("x", { modelo: "E-JUMPY", versao: "CARGO", combustivel: "Elétrico" })]).status).toBe("nao_encontrado");
    expect(identificarRegistro(caminhao, [reg("w", { marca: "JINBEI", modelo: "Van Cargo", versao: "L", motor: "2.0-16V" })]).status).toBe("nao_encontrado");
    expect(identificarRegistro(descreverVeiculo("VW POLO TRACK 1.0"), [reg("v", { marca: "Volkswagen", modelo: "POLO", versao: "TRACK", motor: "1.0-12V" })]).status).toBe("automatico");
    const diesel = descreverVeiculo("L200 TRITON GLS 2.4 D");
    expect(identificarRegistro(diesel, [reg("y", { modelo: "L200 Triton Sport", versao: "GLS", motor: "2.4-16V", combustivel: "Flex" })]).status).toBe("nao_encontrado");
    expect(identificarRegistro(descreverVeiculo("FIAT STRADA 1.4 FLEX"), [reg("z")]).status).toBe("nao_encontrado");
  });

  it("combustível usado vem dos abastecimentos só quando passa de 80% dos litros", () => {
    expect(combustivelDosAbastecimentos([{ nomeproduto: "GASOLINA COMUM", quantidade: 90 }, { nomeproduto: "ETANOL HIDRATADO", quantidade: 10 }]).combustivel).toBe("gasolina");
    expect(combustivelDosAbastecimentos([{ nomeproduto: "GASOLINA", quantidade: 60 }, { nomeproduto: "ALCOOL", quantidade: 40 }]).combustivel).toBeNull();
    expect(combustivelDosAbastecimentos([{ nomeproduto: "OLEO DIESEL S10", quantidade: 50 }, { nomeproduto: "ARLA 32", quantidade: 40 }]).combustivel).toBe("diesel");
    expect(combustivelDosAbastecimentos([]).combustivel).toBeNull();
  });

  it("veículo leve flex é sempre comparado com etanol; diesel e gasolina pura seguem o registro", () => {
    expect(combustivelParaComparar(reg("f"))).toBe("etanol");
    expect(combustivelParaComparar(reg("d", { combustivel: "Diesel" }))).toBe("diesel");
    expect(combustivelParaComparar(reg("g", { combustivel: "Gasolina" }))).toBe("gasolina");
  });

  it("compara o real com cidade e estrada, só para identificação automática ou validada", () => {
    expect(diferencaPercentual(10, 12.5)).toBeCloseTo(-20);
    expect(diferencaPercentual(null, 12.5)).toBeNull();
    const b: BenchmarkVeiculo = {
      codigo: "1", descricao: "STRADA", status: "validado", registro: reg("b"), candidatos: [],
      combustivel: "gasolina", origemCombustivel: "manual", motivo: null, atualizadoEm: "2026-01-01T00:00:00Z",
    };
    const linha = benchmarkDaLinha(14.4, b)!;
    expect(linha.cidade).toBe(12.8);
    expect(linha.difCidade).toBeCloseTo(12.5);
    expect(linha.difEstrada).toBeCloseTo(0);
    expect(benchmarkDaLinha(14.4, { ...b, status: "duvida" })?.status).toBe("sugerido");
    expect(benchmarkDaLinha(14.4, { ...b, status: "nao_encontrado" })).toBeNull();
    expect(benchmarkDaLinha(14.4, { ...b, status: "duvida", combustivel: null })).toBeNull();
    expect(benchmarkDaLinha(14.4, { ...b, combustivel: "diesel" })).toBeNull();
  });

  it("referência manual exige valor e fonte e aparece como manual, com os valores informados", () => {
    const ref = { cidade: null, estrada: 2.4, combustivel: "diesel" as const, fonte: "Ficha técnica Actros 2651", url: null };
    expect(validarReferenciaManual(ref)).toBeNull();
    expect(validarReferenciaManual({ ...ref, estrada: null })).not.toBeNull();
    expect(validarReferenciaManual({ ...ref, estrada: 0 })).not.toBeNull();
    expect(validarReferenciaManual({ ...ref, estrada: Number.NaN })).not.toBeNull();
    expect(validarReferenciaManual({ ...ref, fonte: " " })).not.toBeNull();
    expect(validarReferenciaManual({ ...ref, url: "site.com" })).not.toBeNull();
    expect(validarReferenciaManual({ ...ref, url: "https://site.com/ficha.pdf" })).toBeNull();

    const atual: BenchmarkVeiculo = {
      codigo: "7", descricao: "CAMINHÃO MERCEDES-BENZ ACTROS 2651", status: "nao_encontrado", registro: null, candidatos: [],
      combustivel: null, origemCombustivel: null, motivo: "Não encontrado", atualizadoEm: "2026-01-01T00:00:00Z",
    };
    const v = aplicarReferenciaManual(atual, ref, "2026-12-17T10:00:00Z");
    expect(v.status).toBe("manual");
    expect(ehReferenciaManual(v.registro!)).toBe(true);
    expect(v.registro!.fonte.documento).toBe("Ficha técnica Actros 2651");
    const linha = benchmarkDaLinha(2.64, v)!;
    expect(linha.status).toBe("manual");
    expect(linha.cidade).toBeNull();
    expect(linha.estrada).toBe(2.4);
    expect(linha.difEstrada).toBeCloseTo(10);
    expect(linha.difCidade).toBeNull();
  });

  it("anexa o benchmark só a quem roda em km", () => {
    const r = calcular({
      agregados: [ag("1", "COMBUSTIVEIS E LUBRIFICANTES", 100, { litros: 10 }), ag("2", "COMBUSTIVEIS E LUBRIFICANTES", 100, { litros: 10 })],
      movimentos: [mov("1", "Pickup", "KM", 128), mov("2", "Trator", "HORA", 5)],
      vinculos: [],
      colunas: padrao,
    });
    const b: BenchmarkVeiculo = {
      codigo: "1", descricao: "STRADA", status: "automatico", registro: reg("b"), candidatos: [],
      combustivel: "gasolina", origemCombustivel: "abastecimentos", motivo: null, atualizadoEm: "2026-01-01T00:00:00Z",
    };
    const v = detalharVeiculos({ linhas: r.maquinas, colunas: padrao, benchmark: { "1": b, "2": { ...b, codigo: "2" } } });
    expect(v.find((x) => x.codigo === "1")!.benchmark?.difCidade).toBeCloseTo(0);
    expect(v.find((x) => x.codigo === "2")!.benchmark).toBeNull();
  });

  it("atualiza a cada 30 dias e não perde validação feita durante a atualização", () => {
    expect(precisaAtualizarBenchmark({ atualizadoEm: null, documentos: [], veiculos: {} }, new Date())).toBe(true);
    expect(precisaAtualizarBenchmark({ atualizadoEm: "2026-01-01T00:00:00Z", versaoRegras: VERSAO_REGRAS_BENCHMARK, documentos: [], veiculos: {} }, new Date("2026-01-20T00:00:00Z"))).toBe(false);
    // Base gerada por regras antigas é refeita sem esperar 30 dias.
    expect(precisaAtualizarBenchmark({ atualizadoEm: "2026-01-01T00:00:00Z", documentos: [], veiculos: {} }, new Date("2026-01-02T00:00:00Z"))).toBe(true);
    expect(precisaAtualizarBenchmark({ atualizadoEm: "2026-01-01T00:00:00Z", documentos: [], veiculos: {} }, new Date("2026-02-01T00:00:00Z"))).toBe(true);
    const v = (status: BenchmarkVeiculo["status"], em: string): BenchmarkVeiculo => ({
      codigo: "1", descricao: "x", status, registro: null, candidatos: [], combustivel: null, origemCombustivel: null, motivo: null, atualizadoEm: em,
    });
    const gravada = { atualizadoEm: null, documentos: [], veiculos: { "1": v("validado", "2026-01-01T10:05:00Z") } };
    const nova = { atualizadoEm: "2026-01-01T10:10:00Z", documentos: [], veiculos: { "1": v("duvida", "2026-01-01T10:00:00Z") } };
    expect(mesclarBaseBenchmark(gravada, nova, "2026-01-01T10:00:00Z").veiculos["1"]!.status).toBe("validado");
  });

  it("guarda o registro da API como publicado, com a referência da fonte", () => {
    const r = registroDaApi({
      id: "i", vehicle_id: "v", brand: "MITSUBISHI", model: "L200 Triton Sport", version: "GLS", engine: "2.4-16V", transmission: "A-6",
      fuel: "Diesel", category: "PICAPE", year: 2020, table_year: 2020, model_year: null,
      consumption: {
        ethanol: { city: { value: null, available: false }, highway: { value: null, available: false } },
        diesel: { city: { value: 10.1, available: true }, highway: { value: 13.2, available: true } },
      },
      source: { name: "PBEV/INMETRO", document: "Tabela PBEV 2020", document_url: "https://www.gov.br/t.pdf", document_updated_at: "2020-03-11", reference: { page: 42, row: 11 } },
    });
    expect(r.consumo).toEqual({ diesel: { cidade: 10.1, estrada: 13.2 } });
    expect(r.fonte).toMatchObject({ url: "https://www.gov.br/t.pdf", pagina: 42, linha: 11 });
  });
});

describe("motorista/responsável", () => {
  it("lê a planilha Codigo Máquina, Descrição, Motorista/Responsável", () => {
    const p = parseResponsaveis([
      ["Codigo Máquina", "Descrição", "Motorista/Responsável"],
      [6733, "Fiat Strada", "Romário"],
      [7094, "Fiat Strada", " Rodrigo  Veterinário "],
      ["M12093", "Fiat Strada", null],
      [null, null, null],
      ["xx", "?", "Fulano"],
    ]);
    expect(p.erro).toBeNull();
    expect(p.itens.map((i) => [i.codigo, i.responsavel])).toEqual([
      ["6733", "Romário"],
      ["7094", "Rodrigo Veterinário"],
    ]);
    expect(p.semResponsavel).toBe(1);
    expect(p.semCodigo).toBe(1);
    expect(parseResponsaveis([["Codigo Máquina", "Descrição"]]).erro).not.toBeNull();
  });

  it("calcular preenche o responsável pelo M, também via vínculo manual", () => {
    const r = calcular({
      agregados: [ag("1", "COMBUSTIVEIS E LUBRIFICANTES", 100, { litros: 10 })],
      movimentos: [mov("1", "Pickup", "KM", 100), mov("2", "Pickup", "KM", 50)],
      vinculos: [],
      colunas: padrao,
      responsaveis: new Map([["1", "Romário"]]),
    });
    expect(r.maquinas.find((m) => m.codigo === "1")!.responsavel).toBe("Romário");
    expect(r.maquinas.find((m) => m.codigo === "2")!.responsavel).toBeNull();
  });
});

describe("porTipo com classificação do cadastro", () => {
  it("o indicador Acima da média do painel compara pela categoria", () => {
    const base = {
      agregados: [ag("1", "COMBUSTIVEIS E LUBRIFICANTES", 100), ag("2", "COMBUSTIVEIS E LUBRIFICANTES", 100), ag("3", "COMBUSTIVEIS E LUBRIFICANTES", 1000)],
      movimentos: [mov("1", "Automóvel", "KM", 100), mov("2", "Automóvel", "KM", 100), mov("3", "Automóvel", "KM", 100)],
      vinculos: [],
      colunas: padrao,
    };
    const acima = (categorias: Map<string, string>) => {
      const r = calcular({ ...base, categorias });
      return resumoPainel(r.maquinas, r.rateio, padrao.length, null).acima;
    };
    expect(acima(new Map([["1", "A"], ["2", "A"], ["3", "A"]]))).toBe(1);
    expect(acima(new Map([["1", "A"], ["2", "A"], ["3", "B"]]))).toBe(0);
  });

  it("agrupa pela categoria quando pedido, mantendo a unidade", () => {
    const r = calcular({
      agregados: [ag("1", "COMBUSTIVEIS E LUBRIFICANTES", 100), ag("2", "COMBUSTIVEIS E LUBRIFICANTES", 50), ag("3", "COMBUSTIVEIS E LUBRIFICANTES", 10)],
      movimentos: [mov("1", "Automóvel", "KM", 100), mov("2", "Automóvel", "KM", 100), mov("3", "Caminhonete", "KM", 100)],
      vinculos: [],
      colunas: padrao,
      categorias: new Map([["1", "Fiat Strada"], ["2", "Automóveis"], ["3", "Caminhonetes"]]),
    });
    expect(porTipo(r.maquinas, padrao.length).map((g) => g.tipo).sort()).toEqual(["Automóvel", "Caminhonete"]);
    const porCategoria = porTipo(r.maquinas, padrao.length, (l) => l.categoria);
    expect(porCategoria.map((g) => [g.tipo, g.total])).toEqual([["Fiat Strada", 100], ["Automóveis", 50], ["Caminhonetes", 10]]);
    // O destaque de média compara dentro da mesma classificação.
    const medias = mediasPorTipo(r.maquinas, (l) => l.categoria);
    expect(medias.get("KM|Fiat Strada")).toBe(1);
    expect(r.maquinas.some((l) => acimaDaMedia(l, medias, (x) => x.categoria))).toBe(false);
    // Sem km/horas e com km na mesma categoria: um grupo só quando a unidade não separa.
    const r2 = calcular({
      agregados: [ag("1", "COMBUSTIVEIS E LUBRIFICANTES", 100), ag("9", "COMBUSTIVEIS E LUBRIFICANTES", 5)],
      movimentos: [mov("1", "Caminhonete", "KM", 100)],
      vinculos: [],
      colunas: padrao,
      categorias: new Map([["1", "Caminhonetes"], ["9", "Caminhonetes"]]),
    });
    expect(porTipo(r2.maquinas, padrao.length, (l) => l.categoria)).toHaveLength(2);
    const junto = porTipo(r2.maquinas, padrao.length, (l) => l.categoria, false);
    expect(junto.map((g) => [g.tipo, g.unidade, g.total])).toEqual([["Caminhonetes", "KM", 105]]);
  });
});
