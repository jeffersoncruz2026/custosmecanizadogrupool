import { createFileRoute } from "@tanstack/react-router";
import { Check, ExternalLink, PencilLine, RefreshCw, Search, Undo2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Cabecalho, Indicador, Painel } from "@/components/analise";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { protegerAdministracao } from "@/lib/administrador";
import {
  DOCS_API_BENCHMARK,
  PAGINA_INMETRO,
  confirmarAutomatico,
  marcarSemBenchmark,
  pesquisarRegistros,
  reabrir,
  registrosDaConfiguracao,
  validarManual,
} from "@/lib/benchmark";
import {
  DIAS_ATUALIZACAO_BENCHMARK,
  aplicarReferenciaManual,
  combustivelParaComparar,
  ehReferenciaManual,
  validarReferenciaManual,
  type BenchmarkVeiculo,
  type Combustivel,
  type ReferenciaManual,
  type RegistroPbev,
  type StatusBenchmark,
} from "@/lib/calc";
import { fmtNum } from "@/lib/format";
import { descreverVeiculo } from "@/lib/parse";
import { useAnalise } from "@/lib/use-analise";
import { useBenchmark } from "@/lib/use-benchmark";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_painel/benchmark")({
  beforeLoad: protegerAdministracao,
  component: Benchmark,
  head: () => ({
    meta: [
      { title: "Benchmark de consumo — Análise de Mecanizado" },
      { name: "description", content: "Consumo oficial PBEV/INMETRO de cada veículo, com validação manual da identificação." },
      { property: "og:title", content: "Benchmark de consumo — Análise de Mecanizado" },
      { property: "og:description", content: "Consumo oficial PBEV/INMETRO de cada veículo, com validação manual da identificação." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});

type StatusTela = StatusBenchmark | "pendente";

const STATUS: Record<StatusTela, { rotulo: string; classe: string }> = {
  validado: { rotulo: "Validado", classe: "border-primary text-primary" },
  manual: { rotulo: "Referência manual", classe: "border-primary text-primary" },
  automatico: { rotulo: "Automático", classe: "border-primary/50 text-primary" },
  duvida: { rotulo: "Sugerido · validar", classe: "border-destructive text-destructive" },
  nao_encontrado: { rotulo: "Não encontrado", classe: "text-muted-foreground" },
  sem_benchmark: { rotulo: "Sem benchmark", classe: "text-muted-foreground" },
  pendente: { rotulo: "Aguardando atualização", classe: "text-muted-foreground" },
};

const COMBUSTIVEIS: Combustivel[] = ["gasolina", "etanol", "diesel"];

type Linha = { codigo: string; nome: string; status: StatusTela; b: BenchmarkVeiculo | null };

/** Descrição normalizada: veículos iguais são validados juntos. */
const chaveDescricao = (nome: string) => JSON.stringify(descreverVeiculo(nome));

const dataBr = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");

function Benchmark() {
  const a = useAnalise();
  const veiculosKm = useMemo(
    () => a.resultado.maquinas.filter((m) => m.unidade === "KM").map((m) => ({ codigo: m.codigo, nome: m.maquina || m.codigoOriginal })),
    [a.resultado.maquinas],
  );
  const bm = useBenchmark(veiculosKm, a.vinculos);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<StatusTela | "todos">("todos");
  const [editando, setEditando] = useState<Linha | null>(null);
  const [referenciando, setReferenciando] = useState<Linha | null>(null);

  const linhas = useMemo<Linha[]>(() => {
    const porCodigo = new Map<string, Linha>();
    for (const v of veiculosKm) {
      const b = bm.base.veiculos[v.codigo] ?? null;
      porCodigo.set(v.codigo, { codigo: v.codigo, nome: v.nome, status: b?.status ?? "pendente", b });
    }
    for (const b of Object.values(bm.base.veiculos)) {
      if (!porCodigo.has(b.codigo)) porCodigo.set(b.codigo, { codigo: b.codigo, nome: b.descricao, status: b.status, b });
    }
    return [...porCodigo.values()].sort((x, y) => x.codigo.localeCompare(y.codigo, "pt-BR", { numeric: true }));
  }, [veiculosKm, bm.base]);

  const conta = (s: StatusTela) => linhas.filter((l) => l.status === s).length;
  const temValor = (l: Linha) => !!(l.b?.registro && l.b.combustivel && l.status !== "sem_benchmark" && l.status !== "nao_encontrado");
  const comValor = linhas.filter(temValor).length;
  const sugeridos = linhas.filter((l) => l.status === "duvida" && temValor(l)).length;
  const termo = busca.trim().toLowerCase();
  const visiveis = linhas.filter(
    (l) => (filtro === "todos" || l.status === filtro) && (!termo || l.codigo.includes(termo.replace(/^m/, "")) || l.nome.toLowerCase().includes(termo)),
  );

  async function atualizar() {
    if (await bm.atualizar()) toast.success("Base de benchmark atualizada.");
    else toast.error("Não foi possível atualizar a base de benchmark.");
  }

  async function gravar(alterados: BenchmarkVeiculo[], sucesso: string) {
    try {
      await bm.gravar(Object.fromEntries(alterados.map((v) => [v.codigo, v])));
      toast.success(sucesso);
    } catch (e) {
      toast.error(`Não foi possível salvar: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const proxima = bm.base.atualizadoEm
    ? new Date(new Date(bm.base.atualizadoEm).getTime() + DIAS_ATUALIZACAO_BENCHMARK * 86_400_000).toISOString()
    : null;

  return (
    <>
      <Cabecalho
        titulo="Benchmark de consumo"
        descricao="Consumo urbano e rodoviário oficial (PBEV/INMETRO) de cada veículo que roda em km, comparado no Painel de Custo com o km/L real."
        acoes={
          <Button size="sm" onClick={() => void atualizar()} disabled={bm.atualizando}>
            <RefreshCw className={cn("size-4", bm.atualizando && "animate-spin")} />
            {bm.atualizando ? (bm.progresso ? `Atualizando ${bm.progresso.feitos}/${bm.progresso.total}` : "Atualizando…") : "Atualizar agora"}
          </Button>
        }
      />

      {bm.erro && <p className="mb-4 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{bm.erro}</p>}

      <section aria-label="Resumo do benchmark" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Indicador rotulo="Veículos em km" valor={fmtNum(linhas.length)} detalhe={`Última atualização: ${dataBr(bm.base.atualizadoEm)}`} />
        <Indicador
          rotulo="Com benchmark no relatório"
          valor={fmtNum(comValor)}
          detalhe={`${fmtNum(conta("validado"))} validados · ${fmtNum(conta("manual"))} manuais · ${fmtNum(sugeridos)} sugeridos`}
          destaque
        />
        <div className={cn("rounded-lg", conta("duvida") > 0 && "ring-2 ring-destructive")}>
          <Indicador rotulo="Validar identificação" valor={fmtNum(conta("duvida"))} detalhe="Mais de uma versão possível; a sugestão já aparece" />
        </div>
        <Indicador
          rotulo="Fora da tabela PBEV"
          valor={fmtNum(conta("nao_encontrado") + conta("sem_benchmark"))}
          detalhe="Ex.: caminhões, ônibus. Use a referência manual com fonte"
        />
        <Indicador rotulo="Próxima atualização" valor={proxima ? dataBr(proxima) : "Ao abrir"} detalhe={`Automática a cada ${DIAS_ATUALIZACAO_BENCHMARK} dias`} />
      </section>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Painel
          titulo="Veículos"
          descricao="Confirme a identificação automática ou escolha o registro oficial quando houver dúvida. Para veículos fora da PBEV (ex.: caminhões), informe a referência manual com a fonte."
        >
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="relative min-w-56 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar M ou descrição" className="pl-8" aria-label="Buscar" />
            </div>
            <Select value={filtro} onValueChange={(v) => setFiltro(v as StatusTela | "todos")}>
              <SelectTrigger className="w-56" aria-label="Filtrar por situação">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todas as situações</SelectItem>
                {(Object.keys(STATUS) as StatusTela[]).map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS[s].rotulo} ({fmtNum(conta(s))})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="max-h-[44rem] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-20">M</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead>Registro oficial</TableHead>
                  <TableHead className="text-right">Cidade</TableHead>
                  <TableHead className="text-right">Estrada</TableHead>
                  <TableHead>Fonte</TableHead>
                  <TableHead className="w-40" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visiveis.map((l) => {
                  const r = l.b?.registro ?? null;
                  const valores = r && l.b?.combustivel ? r.consumo[l.b.combustivel] : undefined;
                  return (
                    <TableRow key={l.codigo}>
                      <TableCell className="font-medium tabular-nums">M{l.codigo}</TableCell>
                      <TableCell className="max-w-64 uppercase">{l.nome}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={STATUS[l.status].classe}>
                          {STATUS[l.status].rotulo}
                        </Badge>
                        {l.b?.motivo && <span className="mt-1 block max-w-56 text-[11px] text-muted-foreground">{l.b.motivo}</span>}
                      </TableCell>
                      <TableCell className="text-xs">
                        {r && ehReferenciaManual(r) ? (
                          <>
                            <span className="block font-medium">{r.fonte.documento}</span>
                            <span className="text-muted-foreground">
                              Informado em {dataBr(r.fonte.atualizadoEm)} · comparado: {l.b?.combustivel}
                            </span>
                          </>
                        ) : r ? (
                          <>
                            <span className="block font-medium">
                              {r.marca} {r.modelo} {r.versao}
                            </span>
                            <span className="text-muted-foreground">
                              {r.motor} · {r.transmissao ?? "—"} · {r.combustivel} · tabela {r.anoTabela}
                              {l.b?.combustivel && ` · comparado: ${l.b.combustivel}`}
                              {l.b?.origemCombustivel === "regra" && " (regra: flex = etanol)"}
                              {l.b?.origemCombustivel === "manual" && " (manual)"}
                              {!l.b?.combustivel && l.b?.combustivelAbastecido && ` · abastecido: ${l.b.combustivelAbastecido}`}
                            </span>
                          </>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{valores?.cidade != null ? fmtNum(valores.cidade, 1) : "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{valores?.estrada != null ? fmtNum(valores.estrada, 1) : "—"}</TableCell>
                      <TableCell className="text-xs">{r ? <FonteRegistro r={r} /> : "—"}</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          {(l.b?.status === "automatico" || (l.b?.status === "duvida" && l.b.registro && l.b.combustivel)) && (
                            <Button size="icon" variant="ghost" title={l.b?.status === "duvida" ? "Confirmar a sugestão" : "Confirmar identificação"} aria-label={`Confirmar M${l.codigo}`} onClick={() => void gravar([confirmarAutomatico(l.b!)], `M${l.codigo} validado.`)}>
                              <Check className="size-4" />
                            </Button>
                          )}
                          {l.b && (
                            <Button
                              size="icon"
                              variant={l.status === "nao_encontrado" || l.status === "sem_benchmark" ? "outline" : "ghost"}
                              title="Referência manual (veículo fora da PBEV, ex.: caminhão)"
                              aria-label={`Referência manual M${l.codigo}`}
                              onClick={() => setReferenciando(l)}
                            >
                              <PencilLine className="size-4" />
                            </Button>
                          )}
                          {l.status !== "pendente" && l.status !== "manual" && (
                            <Button size="sm" variant={l.status === "duvida" ? "default" : "outline"} onClick={() => setEditando(l)}>
                              {l.status === "duvida" ? "Validar" : "Alterar"}
                            </Button>
                          )}
                          {l.b && l.status !== "sem_benchmark" && (
                            <Button size="icon" variant="ghost" title="Sem benchmark (fora da tabela PBEV)" aria-label={`Sem benchmark M${l.codigo}`} onClick={() => void gravar([marcarSemBenchmark(l.b!)], `M${l.codigo} ficou sem benchmark.`)}>
                              <X className="size-4" />
                            </Button>
                          )}
                          {l.b && (l.status === "sem_benchmark" || l.status === "validado" || l.status === "manual") && (
                            <Button size="icon" variant="ghost" title="Identificar de novo na próxima atualização" aria-label={`Reabrir M${l.codigo}`} onClick={() => void gravar([reabrir(l.b!)], `M${l.codigo} reaberto.`)}>
                              <Undo2 className="size-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {visiveis.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                      {linhas.length === 0 ? "Nenhum veículo em km na competência selecionada." : "Nenhum veículo encontrado."}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </Painel>

        <Painel titulo="Fontes" descricao="Todos os valores são os publicados pelo INMETRO; nada é estimado.">
          <div className="space-y-3 text-sm">
            <p>
              <span className="font-medium">Fonte oficial:</span>{" "}
              <a href={PAGINA_INMETRO} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                Tabelas PBE Veicular — INMETRO <ExternalLink className="inline size-3" />
              </a>
            </p>
            <p>
              <span className="font-medium">Importação:</span>{" "}
              <a href={DOCS_API_BENCHMARK} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                API ConsumoCarros <ExternalLink className="inline size-3" />
              </a>
              , que lê as tabelas oficiais e informa o documento, a página e a linha de cada valor. Os registros usados ficam guardados no banco; o
              relatório não consulta a API ao abrir.
            </p>
            <p className="text-muted-foreground">
              O conjunto de dados do dados.gov.br exige chave pessoal de acesso; as tabelas do INMETRO são publicadas em PDF.
            </p>
            {bm.base.documentos.length > 0 && (
              <div>
                <p className="mb-1 font-medium">Tabelas oficiais na base</p>
                <ul className="max-h-72 divide-y divide-border overflow-auto">
                  {bm.base.documentos.map((d) => (
                    <li key={`${d.ano}-${d.url}`} className="py-1.5 text-xs">
                      <a href={d.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                        {d.rotulo}
                      </a>
                      {d.atualizadoEm && <span className="text-muted-foreground"> · publicada em {dataBr(d.atualizadoEm)}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Painel>
      </div>

      {referenciando?.b && (
        <ReferenciaManualDialogo
          linha={referenciando as Linha & { b: BenchmarkVeiculo }}
          todas={linhas}
          aoFechar={() => setReferenciando(null)}
          aoSalvar={async (alterados, msg) => {
            await gravar(alterados, msg);
            setReferenciando(null);
          }}
        />
      )}

      {editando?.b && (
        <ValidarVeiculo
          linha={editando as Linha & { b: BenchmarkVeiculo }}
          todas={linhas}
          aoFechar={() => setEditando(null)}
          aoSalvar={async (alterados, msg) => {
            await gravar(alterados, msg);
            setEditando(null);
          }}
        />
      )}
    </>
  );
}

function FonteRegistro({ r }: { r: RegistroPbev }) {
  if (ehReferenciaManual(r)) {
    return (
      <span title={r.fonte.documento}>
        {r.fonte.url ? (
          <a href={r.fonte.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
            {r.fonte.nome}
          </a>
        ) : (
          r.fonte.nome
        )}
        <span className="block max-w-48 truncate text-muted-foreground">{r.fonte.documento}</span>
      </span>
    );
  }
  const ref = [r.fonte.pagina != null ? `p. ${r.fonte.pagina}` : null, r.fonte.linha != null ? `linha ${r.fonte.linha}` : null].filter(Boolean).join(", ");
  return (
    <span title={r.fonte.documento}>
      {r.fonte.url ? (
        <a href={r.fonte.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
          {r.fonte.nome} {r.anoTabela}
        </a>
      ) : (
        `${r.fonte.nome} ${r.anoTabela}`
      )}
      {ref && <span className="block text-muted-foreground">{ref}</span>}
    </span>
  );
}

function ValidarVeiculo({
  linha,
  todas,
  aoFechar,
  aoSalvar,
}: {
  linha: Linha & { b: BenchmarkVeiculo };
  todas: Linha[];
  aoFechar: () => void;
  aoSalvar: (alterados: BenchmarkVeiculo[], mensagem: string) => Promise<void>;
}) {
  const inicial = linha.b.registro ?? linha.b.candidatos[0] ?? null;
  const [opcoes, setOpcoes] = useState<RegistroPbev[]>(() => {
    const lista = [...(linha.b.registro ? [linha.b.registro] : []), ...linha.b.candidatos];
    return [...new Map(lista.map((r) => [r.id, r])).values()];
  });
  const [escolhido, setEscolhido] = useState<RegistroPbev | null>(inicial);
  const [anos, setAnos] = useState<RegistroPbev[]>([]);
  const [q, setQ] = useState(descreverVeiculo(linha.nome).modelo ?? "");
  const [pesquisando, setPesquisando] = useState(false);
  const [combustivel, setCombustivel] = useState<Combustivel | null>(linha.b.combustivel ?? linha.b.combustivelAbastecido ?? null);
  const iguais = todas.filter((l) => l.codigo !== linha.codigo && l.b && l.status !== "sem_benchmark" && chaveDescricao(l.nome) === chaveDescricao(linha.nome));
  const [aplicarIguais, setAplicarIguais] = useState(true);
  const [salvando, setSalvando] = useState(false);

  async function escolher(r: RegistroPbev) {
    setEscolhido(r);
    setCombustivel(combustivelParaComparar(r) ?? combustivel);
    try {
      setAnos((await registrosDaConfiguracao(r.vehicleId)).sort((x, y) => y.anoTabela - x.anoTabela));
    } catch {
      setAnos([]);
    }
  }

  async function pesquisar() {
    if (q.trim().length < 2) return;
    setPesquisando(true);
    try {
      const achados = await pesquisarRegistros(q.trim());
      setOpcoes(achados.sort((x, y) => y.anoTabela - x.anoTabela).slice(0, 60));
    } catch (e) {
      toast.error(`Falha na pesquisa: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setPesquisando(false);
    }
  }

  // Flex é sempre etanol; diesel e combustível único vêm do registro. Só escolhe à mão quando o registro não diz.
  const combustivelFixo = escolhido ? combustivelParaComparar(escolhido) : null;
  const combustivelFinal = combustivelFixo ?? combustivel;
  const valores = escolhido && combustivelFinal ? escolhido.consumo[combustivelFinal] : undefined;

  async function salvar() {
    if (!escolhido || !combustivelFinal) return;
    setSalvando(true);
    const alvo = [linha, ...(aplicarIguais ? iguais : [])];
    await aoSalvar(
      alvo.map((l) => validarManual(l.b!, escolhido, combustivelFinal)),
      alvo.length > 1 ? `${alvo.length} veículos validados.` : `M${linha.codigo} validado.`,
    );
    setSalvando(false);
  }

  const descricaoRegistro = (r: RegistroPbev) => `${r.marca} ${r.modelo} ${r.versao} · ${r.motor} · ${r.transmissao ?? "—"} · ${r.combustivel}`;

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-auto">
        <DialogHeader>
          <DialogTitle>
            Validar M{linha.codigo} · <span className="uppercase">{linha.nome}</span>
          </DialogTitle>
          <DialogDescription>Escolha o registro oficial PBEV/INMETRO que corresponde ao veículo, o ano da tabela e o combustível usado.</DialogDescription>
        </DialogHeader>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void pesquisar();
          }}
        >
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pesquisar modelo (ex.: strada freedom)" aria-label="Pesquisar na tabela PBEV" />
          <Button type="submit" variant="outline" disabled={pesquisando}>
            <Search className="size-4" />
            Pesquisar
          </Button>
        </form>

        <div className="max-h-64 overflow-auto rounded-md border border-border">
          {opcoes.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">Nenhuma opção. Pesquise pelo modelo.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {opcoes.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => void escolher(r)}
                    className={cn("w-full px-3 py-2 text-left hover:bg-accent/50", escolhido?.id === r.id && "bg-primary/10")}
                  >
                    <span className="block font-medium">{descricaoRegistro(r)}</span>
                    <span className="text-xs text-muted-foreground">
                      Tabela {r.anoTabela}
                      {(["gasolina", "etanol", "diesel"] as const).map((c) =>
                        r.consumo[c] ? ` · ${c}: ${r.consumo[c]!.cidade ?? "—"} / ${r.consumo[c]!.estrada ?? "—"} km/L` : "",
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {escolhido && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Ano da tabela PBEV</Label>
              <Select
                value={escolhido.id}
                onValueChange={(id) => {
                  const r = anos.find((x) => x.id === id);
                  if (r) setEscolhido(r);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(anos.length > 0 ? anos : [escolhido]).map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      Tabela {r.anoTabela}
                      {r.anoModelo ? ` (ano/modelo ${r.anoModelo})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Combustível comparado</Label>
              <Select value={combustivelFinal ?? ""} disabled={!!combustivelFixo} onValueChange={(v) => setCombustivel(v as Combustivel)}>
                <SelectTrigger>
                  <SelectValue placeholder="Escolha" />
                </SelectTrigger>
                <SelectContent>
                  {COMBUSTIVEIS.filter((c) => escolhido.consumo[c]).map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-sm sm:col-span-2">
              Benchmark: cidade <strong>{valores?.cidade ?? "—"}</strong> km/L · estrada <strong>{valores?.estrada ?? "—"}</strong> km/L ·{" "}
              <FonteRegistro r={escolhido} />
            </p>
          </div>
        )}

        {iguais.length > 0 && (
          <div className="flex items-center gap-2">
            <Checkbox id="aplicar-iguais" checked={aplicarIguais} onCheckedChange={(v) => setAplicarIguais(v === true)} />
            <Label htmlFor="aplicar-iguais">
              Aplicar também aos {iguais.length} veículos com a mesma descrição ({iguais.map((l) => `M${l.codigo}`).join(", ")})
            </Label>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button disabled={!escolhido || !combustivelFinal || salvando} onClick={() => void salvar()}>
            Validar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const numeroDigitado = (t: string): number | null => {
  const limpo = t.trim().replace(",", ".");
  return limpo === "" ? null : Number(limpo);
};

/** Referência informada à mão, com fonte obrigatória, para veículos que a PBEV não cobre. */
function ReferenciaManualDialogo({
  linha,
  todas,
  aoFechar,
  aoSalvar,
}: {
  linha: Linha & { b: BenchmarkVeiculo };
  todas: Linha[];
  aoFechar: () => void;
  aoSalvar: (alterados: BenchmarkVeiculo[], mensagem: string) => Promise<void>;
}) {
  const atual = linha.b.status === "manual" && linha.b.registro ? linha.b.registro : null;
  const valoresAtuais = atual && linha.b.combustivel ? atual.consumo[linha.b.combustivel] : undefined;
  const sugerido: Combustivel = linha.b.combustivel ?? linha.b.combustivelAbastecido ?? "diesel";
  const [combustivel, setCombustivel] = useState<Combustivel>(sugerido);
  const [cidade, setCidade] = useState(valoresAtuais?.cidade != null ? String(valoresAtuais.cidade).replace(".", ",") : "");
  const [estrada, setEstrada] = useState(valoresAtuais?.estrada != null ? String(valoresAtuais.estrada).replace(".", ",") : "");
  const [fonte, setFonte] = useState(atual?.fonte.documento ?? "");
  const [url, setUrl] = useState(atual?.fonte.url ?? "");
  const iguais = todas.filter((l) => l.codigo !== linha.codigo && l.b && chaveDescricao(l.nome) === chaveDescricao(linha.nome));
  const [aplicarIguais, setAplicarIguais] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const ref: ReferenciaManual = { cidade: numeroDigitado(cidade), estrada: numeroDigitado(estrada), combustivel, fonte, url: url.trim() || null };
  const erro = validarReferenciaManual(ref);

  async function salvar() {
    if (erro) return;
    setSalvando(true);
    const agora = new Date().toISOString();
    const alvo = [linha, ...(aplicarIguais ? iguais : [])];
    await aoSalvar(
      alvo.map((l) => aplicarReferenciaManual(l.b!, ref, agora)),
      alvo.length > 1 ? `Referência gravada em ${alvo.length} veículos.` : `Referência de M${linha.codigo} gravada.`,
    );
    setSalvando(false);
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-auto">
        <DialogHeader>
          <DialogTitle>
            Referência manual · M{linha.codigo} · <span className="uppercase">{linha.nome}</span>
          </DialogTitle>
          <DialogDescription>
            Para veículos que a tabela PBEV/INMETRO não cobre, como caminhões pesados. Informe o km/L publicado por uma fonte que você possa
            mostrar (ficha técnica do fabricante, teste de frota) e o documento de origem. O relatório mostra o valor como &quot;referência
            manual&quot;, separado do oficial.
          </DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-4 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            void salvar();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="ref-combustivel">Combustível</Label>
            <Select value={combustivel} onValueChange={(v) => setCombustivel(v as Combustivel)}>
              <SelectTrigger id="ref-combustivel">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COMBUSTIVEIS.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ref-cidade">Cidade (km/L)</Label>
            <Input id="ref-cidade" inputMode="decimal" value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="ex.: 2,1" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ref-estrada">Estrada (km/L)</Label>
            <Input id="ref-estrada" inputMode="decimal" value={estrada} onChange={(e) => setEstrada(e.target.value)} placeholder="ex.: 2,5" />
          </div>
          <div className="space-y-1.5 sm:col-span-3">
            <Label htmlFor="ref-fonte">Fonte do valor</Label>
            <Input
              id="ref-fonte"
              value={fonte}
              onChange={(e) => setFonte(e.target.value)}
              placeholder="ex.: Ficha técnica Mercedes-Benz Actros 2651 6x4, 2024"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-3">
            <Label htmlFor="ref-url">Link da fonte (opcional)</Label>
            <Input id="ref-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
          </div>
          {iguais.length > 0 && (
            <div className="flex items-start gap-2 sm:col-span-3">
              <Checkbox id="ref-iguais" checked={aplicarIguais} onCheckedChange={(v) => setAplicarIguais(v === true)} />
              <Label htmlFor="ref-iguais" className="leading-snug">
                Aplicar também aos {iguais.length} veículos com a mesma descrição ({iguais.map((l) => `M${l.codigo}`).join(", ")})
              </Label>
            </div>
          )}
          {erro && (cidade || estrada || fonte) && <p className="text-sm text-destructive sm:col-span-3">{erro}</p>}
          <DialogFooter className="sm:col-span-3">
            <Button type="button" variant="outline" onClick={aoFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!!erro || salvando}>
              Gravar referência
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
