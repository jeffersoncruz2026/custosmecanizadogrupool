// Busca na API ConsumoCarros os registros oficiais PBEV/INMETRO e monta a base de benchmark.
// As decisões (qual registro, qual combustível) ficam nas funções puras de calc.ts.
import {
  VERSAO_REGRAS_BENCHMARK,
  combustivelParaComparar,
  identificarRegistro,
  type BaseBenchmark,
  type BenchmarkVeiculo,
  type Combustivel,
  type DocumentoFonte,
  type RegistroPbev,
  type ValoresConsumo,
} from "./calc";
import { descreverVeiculo } from "./parse";

export const API_BENCHMARK = "https://consumocarros.lovable.app/api/v1";
export const DOCS_API_BENCHMARK = "https://consumocarros.lovable.app/api-docs";
export const PAGINA_INMETRO =
  "https://www.gov.br/inmetro/pt-br/assuntos/regulamentacao/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem/tabelas-de-eficiencia-energetica/veiculos-automotivos-pbe-veicular";

/** Páginas de 100 registros lidas por pesquisa; modelos com muitas versões passam de 100. */
const MAX_PAGINAS = 5;

type ValorApi = { value: number | null; available?: boolean } | undefined;
type ConsumoApi = Partial<Record<"ethanol" | "gasoline" | "diesel", { city?: ValorApi; highway?: ValorApi }>>;
type RegistroApi = {
  id: string;
  vehicle_id: string;
  brand: string;
  model: string;
  version: string | null;
  engine: string | null;
  transmission: string | null;
  fuel: string | null;
  category: string | null;
  year: number;
  table_year?: number | null;
  model_year?: number | null;
  consumption?: ConsumoApi;
  source?: {
    name?: string;
    document?: string;
    document_url?: string | null;
    document_updated_at?: string | null;
    reference?: { page?: number | null; row?: number | null } | null;
    imported_at?: string | null;
  };
};

const valor = (v: ValorApi) => (v && v.available !== false && typeof v.value === "number" ? v.value : null);

function valores(c: { city?: ValorApi; highway?: ValorApi } | undefined): ValoresConsumo | undefined {
  if (!c) return undefined;
  const cidade = valor(c.city);
  const estrada = valor(c.highway);
  return cidade == null && estrada == null ? undefined : { cidade, estrada };
}

/** Registro da API como está publicado, sem completar nada que falte. */
export function registroDaApi(r: RegistroApi): RegistroPbev {
  const consumo: Partial<Record<Combustivel, ValoresConsumo>> = {};
  const gasolina = valores(r.consumption?.gasoline);
  const etanol = valores(r.consumption?.ethanol);
  const diesel = valores(r.consumption?.diesel);
  if (gasolina) consumo.gasolina = gasolina;
  if (etanol) consumo.etanol = etanol;
  if (diesel) consumo.diesel = diesel;
  return {
    id: r.id,
    vehicleId: r.vehicle_id,
    marca: r.brand,
    modelo: r.model,
    versao: r.version ?? "",
    motor: r.engine ?? "",
    transmissao: r.transmission,
    combustivel: r.fuel ?? "",
    categoria: r.category,
    anoTabela: r.table_year ?? r.year,
    anoModelo: r.model_year ?? null,
    consumo,
    fonte: {
      nome: r.source?.name ?? "PBEV/INMETRO",
      documento: r.source?.document ?? `Tabela PBEV ${r.table_year ?? r.year}`,
      url: r.source?.document_url ?? null,
      atualizadoEm: r.source?.document_updated_at ?? null,
      pagina: r.source?.reference?.page ?? null,
      linha: r.source?.reference?.row ?? null,
      importadoEm: r.source?.imported_at ?? null,
    },
  };
}

async function lerJson<T>(caminho: string): Promise<T> {
  const resposta = await fetch(`${API_BENCHMARK}${caminho}`, { headers: { Accept: "application/json" } });
  if (!resposta.ok) throw new Error(`A API de consumo respondeu ${resposta.status} em ${caminho}.`);
  return (await resposta.json()) as T;
}

/** Pesquisa textual na base PBEV (todas as palavras precisam aparecer). */
export async function pesquisarRegistros(q: string): Promise<RegistroPbev[]> {
  const registros: RegistroPbev[] = [];
  for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
    const r = await lerJson<{ data: RegistroApi[]; meta?: { total?: number } }>(
      `/search?q=${encodeURIComponent(q)}&limit=100&page=${pagina}`,
    );
    registros.push(...r.data.map(registroDaApi));
    if (r.data.length < 100 || registros.length >= (r.meta?.total ?? 0)) break;
  }
  return registros;
}

/** Todos os registros (um por tabela anual) de uma configuração de veículo. */
export async function registrosDaConfiguracao(vehicleId: string): Promise<RegistroPbev[]> {
  const r = await lerJson<{ data: { records?: RegistroApi[] } }>(`/vehicles/${encodeURIComponent(vehicleId)}`);
  return (r.data.records ?? []).map(registroDaApi);
}

/** Documentos oficiais importados pela API (tabelas PBEV por ano). */
export async function documentosOficiais(): Promise<DocumentoFonte[]> {
  const r = await lerJson<{
    data: { document: { table_year: number; label: string; url: string; updated_at?: string | null; sha256?: string | null } }[];
  }>("/sources");
  return r.data
    .map((d) => ({
      ano: d.document.table_year,
      rotulo: d.document.label,
      url: d.document.url,
      atualizadoEm: d.document.updated_at ?? null,
      sha256: d.document.sha256 ?? null,
    }))
    .sort((a, b) => b.ano - a.ano);
}

export type VeiculoParaBenchmark = { codigo: string; nome: string };

/** Identifica um veículo do zero pela descrição. */
async function identificar(v: VeiculoParaBenchmark, abastecido: Combustivel | null, cache: Map<string, Promise<RegistroPbev[]>>, agora: string) {
  const descricao = descreverVeiculo(v.nome);
  const base: Omit<BenchmarkVeiculo, "status" | "registro" | "candidatos" | "motivo"> = {
    codigo: v.codigo,
    descricao: v.nome,
    combustivel: null,
    origemCombustivel: null,
    combustivelAbastecido: abastecido,
    atualizadoEm: agora,
  };
  if (!descricao.modelo) {
    return { ...base, status: "nao_encontrado", registro: null, candidatos: [], motivo: "A descrição não informa o modelo." } satisfies BenchmarkVeiculo;
  }
  let pesquisa = cache.get(descricao.modelo);
  if (!pesquisa) {
    pesquisa = pesquisarRegistros(descricao.modelo);
    cache.set(descricao.modelo, pesquisa);
  }
  const id = identificarRegistro(descricao, await pesquisa, abastecido);
  if (!id.registro) {
    return { ...base, status: id.status, registro: null, candidatos: id.candidatos, motivo: id.motivo } satisfies BenchmarkVeiculo;
  }
  // Automático ou sugestão (dúvida): o combustível vem do registro ou dos abastecimentos.
  return comCombustivel({ ...base, status: id.status, registro: id.registro, candidatos: id.candidatos, motivo: id.motivo });
}

/** Define o combustível comparado; sem ele, o veículo fica em dúvida. */
function comCombustivel(v: BenchmarkVeiculo): BenchmarkVeiculo {
  if (!v.registro) return v;
  const flex = v.registro.combustivel.toUpperCase().includes("FLEX");
  // Flex é sempre etanol, mesmo se alguém escolheu outro combustível antes.
  if (!flex && v.origemCombustivel === "manual" && v.combustivel) return v;
  const combustivel = combustivelParaComparar(v.registro);
  if (combustivel) return { ...v, combustivel, origemCombustivel: flex ? "regra" : "registro" };
  if (v.status === "validado") return { ...v, combustivel: null, origemCombustivel: null, motivo: "Escolha o combustível usado." };
  return {
    ...v,
    status: "duvida",
    combustivel: null,
    origemCombustivel: null,
    candidatos: v.candidatos.length > 0 ? v.candidatos : [v.registro],
    motivo: [v.motivo, "O registro não informa o combustível; escolha na validação."].filter(Boolean).join(" "),
  };
}

/**
 * Atualiza a base: identifica de novo os veículos automáticos, em dúvida ou não encontrados,
 * e relê os valores dos validados no mesmo registro. Exclusões e referências manuais ficam como estão.
 */
export async function atualizarBaseBenchmark(
  atual: BaseBenchmark,
  veiculos: VeiculoParaBenchmark[],
  abastecidos: Map<string, Combustivel | null>,
  aoProgredir?: (feitos: number, total: number) => void,
): Promise<BaseBenchmark> {
  const agora = new Date().toISOString();
  const cache = new Map<string, Promise<RegistroPbev[]>>();
  const lista = [...new Map([...Object.values(atual.veiculos).map((v) => ({ codigo: v.codigo, nome: v.descricao })), ...veiculos].map((v) => [v.codigo, v])).values()];
  const resultado: Record<string, BenchmarkVeiculo> = {};
  let feitos = 0;

  async function processar(v: VeiculoParaBenchmark) {
    const anterior = atual.veiculos[v.codigo];
    const abastecido = abastecidos.get(v.codigo) ?? null;
    try {
      // Exclusões e referências manuais ficam como a pessoa deixou.
      if (anterior?.status === "sem_benchmark" || anterior?.status === "manual") resultado[v.codigo] = anterior;
      else if (anterior?.status === "validado" && anterior.registro) {
        const registros = await registrosDaConfiguracao(anterior.registro.vehicleId);
        const registro = registros.find((r) => r.id === anterior.registro!.id);
        resultado[v.codigo] = registro
          ? comCombustivel({ ...anterior, registro, motivo: null, combustivelAbastecido: abastecido, atualizadoEm: agora })
          : { ...anterior, motivo: "O registro validado não está mais na API; valores da última atualização." };
      } else resultado[v.codigo] = await identificar(v, abastecido, cache, agora);
    } catch (e) {
      // Falha de rede não apaga o que já havia.
      if (anterior) resultado[v.codigo] = { ...anterior, motivo: `Falha ao atualizar: ${e instanceof Error ? e.message : String(e)}` };
      else throw e;
    }
    aoProgredir?.(++feitos, lista.length);
  }

  // Poucas consultas ao mesmo tempo, para não sobrecarregar a API.
  const fila = [...lista];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let v = fila.shift(); v; v = fila.shift()) await processar(v);
    }),
  );
  const documentos = await documentosOficiais().catch(() => atual.documentos);
  return { atualizadoEm: agora, versaoRegras: VERSAO_REGRAS_BENCHMARK, documentos, veiculos: resultado };
}

/** Validação manual: grava o registro escolhido e o combustível. */
export function validarManual(atual: BenchmarkVeiculo, registro: RegistroPbev, combustivel: Combustivel): BenchmarkVeiculo {
  return {
    ...atual,
    status: "validado",
    registro,
    candidatos: [],
    combustivel,
    origemCombustivel: "manual",
    motivo: null,
    atualizadoEm: new Date().toISOString(),
  };
}

/** Confirma a identificação automática como está. */
export function confirmarAutomatico(atual: BenchmarkVeiculo): BenchmarkVeiculo {
  return { ...atual, status: "validado", candidatos: [], motivo: null, atualizadoEm: new Date().toISOString() };
}

/** Exclui o veículo do benchmark (ex.: caminhão, ônibus, máquina). */
export function marcarSemBenchmark(atual: BenchmarkVeiculo): BenchmarkVeiculo {
  return { ...atual, status: "sem_benchmark", registro: null, candidatos: [], combustivel: null, origemCombustivel: null, motivo: null, atualizadoEm: new Date().toISOString() };
}

/** Volta para a identificação automática na próxima atualização. */
export function reabrir(atual: BenchmarkVeiculo): BenchmarkVeiculo {
  return { ...atual, status: "duvida", registro: null, combustivel: null, origemCombustivel: null, motivo: "Reaberto para nova identificação.", atualizadoEm: new Date().toISOString() };
}
