import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Plus, Search, Trash2, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Cabecalho, Indicador, Painel } from "@/components/analise";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { protegerAdministracao } from "@/lib/administrador";
import { PENDENTE_CLASSIFICACAO, categoriaExistente, limparCategoria, ordenarCategorias } from "@/lib/calc";
import {
  categoriasQ,
  listaCategoriasQ,
  patrimoniosQ,
  salvarCategorias,
  salvarListaCategorias,
  type CadastroCategorias,
} from "@/lib/data";
import { fmtNum } from "@/lib/format";
import { parseCategorias, type PreviaCategorias } from "@/lib/parse";
import { baixarExcel, lerPlanilha } from "@/lib/planilha";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_painel/categorias")({
  beforeLoad: protegerAdministracao,
  component: Categorias,
  head: () => ({
    meta: [
      { title: "Categorias — Análise de Mecanizado" },
      { name: "description", content: "Cadastro da categoria de cada veículo e máquina; quem não tem categoria fica como pendente de classificação." },
      { property: "og:title", content: "Categorias — Análise de Mecanizado" },
      { property: "og:description", content: "Cadastro da categoria de cada veículo e máquina; quem não tem categoria fica como pendente de classificação." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});

type Linha = { codigo: string; nome: string; categoria: string | null; nosDados: boolean };

function Categorias() {
  const queryClient = useQueryClient();
  const { data: cadastro } = useSuspenseQuery(categoriasQ);
  const { data: listaManual } = useSuspenseQuery(listaCategoriasQ);
  const [novaCategoria, setNovaCategoria] = useState("");
  const { data: patrimonios = [] } = useQuery(patrimoniosQ);
  const [previa, setPrevia] = useState<(PreviaCategorias & { arquivo: string }) | null>(null);
  const [busca, setBusca] = useState("");
  const [soPendentes, setSoPendentes] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const linhas = useMemo<Linha[]>(() => {
    const porCodigo = new Map<string, Linha>();
    for (const p of patrimonios) {
      porCodigo.set(p.codigo, { codigo: p.codigo, nome: p.nome ?? `M${p.codigo}`, categoria: cadastro[p.codigo] ?? null, nosDados: true });
    }
    // M da planilha que ainda não aparece em nenhum dado importado também fica cadastrado.
    for (const [codigo, categoria] of Object.entries(cadastro)) {
      if (!porCodigo.has(codigo)) porCodigo.set(codigo, { codigo, nome: `M${codigo}`, categoria, nosDados: false });
    }
    return [...porCodigo.values()].sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
  }, [patrimonios, cadastro]);

  const categorias = useMemo(() => ordenarCategorias([...Object.values(cadastro), ...listaManual]), [cadastro, listaManual]);
  const contagem = useMemo(() => {
    const nosDados = new Map<string, number>();
    for (const l of linhas.filter((x) => x.nosDados)) {
      const c = l.categoria ?? PENDENTE_CLASSIFICACAO;
      nosDados.set(c, (nosDados.get(c) ?? 0) + 1);
    }
    const emUso = new Set(Object.values(cadastro));
    return ordenarCategorias([...categorias, ...nosDados.keys()]).map((c) => ({
      categoria: c,
      n: nosDados.get(c) ?? 0,
      // Só dá para excluir a categoria criada à mão que nenhum M usa.
      podeExcluir: c !== PENDENTE_CLASSIFICACAO && !emUso.has(c),
    }));
  }, [linhas, categorias, cadastro]);

  const nosDados = linhas.filter((l) => l.nosDados);
  const pendentes = nosDados.filter((l) => l.categoria == null).length;
  const termo = busca.trim().toLowerCase();
  const visiveis = linhas.filter(
    (l) =>
      (!soPendentes || l.categoria == null) &&
      (!termo || l.codigo.includes(termo.replace(/^m/, "")) || l.nome.toLowerCase().includes(termo) || (l.categoria ?? "").toLowerCase().includes(termo)),
  );

  async function gravar(novo: CadastroCategorias, sucesso: string) {
    setSalvando(true);
    const { error } = await salvarCategorias(novo);
    setSalvando(false);
    if (error) {
      toast.error(`Não foi possível salvar: ${error.message}`);
      return false;
    }
    await queryClient.invalidateQueries({ queryKey: categoriasQ.queryKey });
    toast.success(sucesso);
    return true;
  }

  async function gravarLista(lista: string[], sucesso: string) {
    setSalvando(true);
    const { error } = await salvarListaCategorias(lista);
    setSalvando(false);
    if (error) {
      toast.error(`Não foi possível salvar: ${error.message}`);
      return false;
    }
    await queryClient.invalidateQueries({ queryKey: listaCategoriasQ.queryKey });
    toast.success(sucesso);
    return true;
  }

  async function adicionarCategoria() {
    const nome = limparCategoria(novaCategoria);
    if (!nome) return;
    const existente = categoriaExistente(nome, categorias);
    if (existente) {
      toast.error(`A categoria “${existente}” já existe.`);
      return;
    }
    if (await gravarLista([...listaManual, nome], `Categoria “${nome}” criada.`)) setNovaCategoria("");
  }

  function excluirCategoria(nome: string) {
    void gravarLista(
      listaManual.filter((c) => c !== nome),
      `Categoria “${nome}” excluída.`,
    );
  }

  function definir(codigo: string, valor: string) {
    const digitada = limparCategoria(valor);
    // Reaproveita o nome já cadastrado quando só muda maiúscula ou acento.
    const categoria = digitada ? (categoriaExistente(digitada, categorias) ?? digitada) : "";
    if (categoria === PENDENTE_CLASSIFICACAO) return definir(codigo, "");
    if ((cadastro[codigo] ?? "") === categoria) return;
    const novo = { ...cadastro };
    if (categoria) novo[codigo] = categoria;
    else delete novo[codigo];
    void gravar(novo, categoria ? `M${codigo} classificado como ${categoria}.` : `M${codigo} voltou para ${PENDENTE_CLASSIFICACAO}.`);
  }

  async function lerArquivo(arquivo: File) {
    try {
      const rows = await lerPlanilha(arquivo);
      setPrevia({ ...parseCategorias(rows), arquivo: arquivo.name });
    } catch (e) {
      toast.error(`Não foi possível ler a planilha: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async function aplicarPlanilha() {
    if (!previa) return;
    const novo = { ...cadastro };
    for (const item of previa.itens) novo[item.codigo] = item.categoria;
    if (await gravar(novo, `${fmtNum(previa.itens.length)} veículos classificados pela planilha.`)) setPrevia(null);
  }

  function exportar() {
    baixarExcel("categorias.xlsx", [
      {
        nome: "Categorias",
        linhas: [["NOMECUSTO", "Categoria"], ...linhas.map((l) => [l.nome, l.categoria ?? PENDENTE_CLASSIFICACAO])],
      },
    ]);
  }

  return (
    <>
      <Cabecalho
        titulo="Categorias"
        descricao="Categoria de cada veículo e máquina, usada no filtro do Painel de Custo. Quem não tem categoria aparece como “Pendente classificação”."
        acoes={
          <Button variant="outline" size="sm" onClick={exportar}>
            <Download className="size-4" />
            Exportar Excel
          </Button>
        }
      />

      <section aria-label="Resumo das categorias" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador rotulo="Veículos nos dados" valor={fmtNum(nosDados.length)} detalhe="M encontrados nos custos ou no km/horas" />
        <Indicador rotulo="Classificados" valor={fmtNum(nosDados.length - pendentes)} detalhe="Com categoria cadastrada" destaque />
        <div className={cn("rounded-lg", pendentes > 0 && "ring-2 ring-destructive")}>
          <Indicador rotulo={PENDENTE_CLASSIFICACAO} valor={fmtNum(pendentes)} detalhe="Sem categoria no cadastro" />
        </div>
        <Indicador rotulo="Categorias" valor={fmtNum(categorias.length)} detalhe={`${fmtNum(Object.keys(cadastro).length)} M no cadastro`} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Painel titulo="Veículos e categorias" descricao="Digite ou escolha a categoria; apague o texto para voltar a pendente.">
          <div className="mb-4 flex flex-wrap items-center gap-4">
            <div className="relative min-w-56 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar M, nome ou categoria" className="pl-8" aria-label="Buscar" />
            </div>
            <div className="flex items-center gap-2">
              <Switch id="so-pendentes" checked={soPendentes} onCheckedChange={setSoPendentes} />
              <Label htmlFor="so-pendentes">Somente pendentes</Label>
            </div>
          </div>
          <datalist id="lista-categorias">
            {categorias.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <div className="max-h-[40rem] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-24">M</TableHead>
                  <TableHead>Patrimônio</TableHead>
                  <TableHead className="w-72">Categoria</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visiveis.map((l) => (
                  <TableRow key={l.codigo}>
                    <TableCell className="font-medium tabular-nums">M{l.codigo}</TableCell>
                    <TableCell>
                      <span className="uppercase">{l.nome}</span>
                      {!l.nosDados && (
                        <Badge variant="outline" className="ml-2">
                          sem dados importados
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Input
                        key={`${l.codigo}-${l.categoria ?? ""}`}
                        defaultValue={l.categoria ?? ""}
                        placeholder={PENDENTE_CLASSIFICACAO}
                        list="lista-categorias"
                        disabled={salvando}
                        aria-label={`Categoria de M${l.codigo}`}
                        className={cn(l.categoria == null && "border-destructive/50 placeholder:text-destructive")}
                        onBlur={(e) => definir(l.codigo, e.currentTarget.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.currentTarget.blur();
                          if (e.key === "Escape") {
                            e.currentTarget.value = l.categoria ?? "";
                            e.currentTarget.blur();
                          }
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      {l.categoria != null && (
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={salvando}
                          aria-label={`Remover categoria de M${l.codigo}`}
                          onClick={() => definir(l.codigo, "")}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {visiveis.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                      Nenhum veículo encontrado.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </Painel>

        <div className="space-y-6">
          <Painel titulo="Importar planilha" descricao="Colunas NOMECUSTO (ex.: “M7105 - POLO TRACK”) e Categoria. Atualiza os M da planilha e mantém os demais.">
            <Label
              htmlFor="arquivo-categorias"
              className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-border p-4 text-sm hover:bg-accent/40"
            >
              <Upload className="size-4" />
              Escolher arquivo .xlsx
            </Label>
            <input
              id="arquivo-categorias"
              type="file"
              accept=".xlsx,.xls,.csv"
              className="sr-only"
              onChange={(e) => {
                const arquivo = e.target.files?.[0];
                e.target.value = "";
                if (arquivo) void lerArquivo(arquivo);
              }}
            />
            {previa && (
              <div className="mt-4 space-y-2 text-sm">
                <p className="font-medium">{previa.arquivo}</p>
                {previa.erro ? (
                  <p className="text-destructive">{previa.erro}</p>
                ) : (
                  <>
                    <p>
                      {fmtNum(previa.itens.length)} veículos em {fmtNum(new Set(previa.itens.map((i) => i.categoria)).size)} categorias.
                    </p>
                    {previa.semCodigo > 0 && <p className="text-muted-foreground">{fmtNum(previa.semCodigo)} linhas sem M no NOMECUSTO foram ignoradas.</p>}
                    {previa.semCategoria > 0 && <p className="text-muted-foreground">{fmtNum(previa.semCategoria)} linhas sem categoria foram ignoradas.</p>}
                    {previa.conflitos.length > 0 && (
                      <p className="text-destructive">
                        M repetidos com categorias diferentes (vale a última linha): {previa.conflitos.map((c) => `M${c}`).join(", ")}
                      </p>
                    )}
                  </>
                )}
                <div className="flex gap-2 pt-2">
                  <Button size="sm" disabled={!!previa.erro || previa.itens.length === 0 || salvando} onClick={() => void aplicarPlanilha()}>
                    Aplicar
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPrevia(null)}>
                    Cancelar
                  </Button>
                </div>
              </div>
            )}
          </Painel>

          <Painel titulo="Categorias" descricao="Crie uma categoria nova para usá-la nos veículos. A contagem considera só os M dos dados importados.">
            <form
              className="mb-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void adicionarCategoria();
              }}
            >
              <Input
                value={novaCategoria}
                onChange={(e) => setNovaCategoria(e.target.value)}
                placeholder="Nova categoria"
                aria-label="Nome da nova categoria"
                maxLength={80}
              />
              <Button type="submit" size="icon" disabled={!limparCategoria(novaCategoria) || salvando} aria-label="Adicionar categoria">
                <Plus className="size-4" />
              </Button>
            </form>
            {contagem.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma categoria cadastrada.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {contagem.map((c) => (
                  <li key={c.categoria} className="flex min-h-9 items-center justify-between gap-3 py-1">
                    <span className={cn(c.categoria === PENDENTE_CLASSIFICACAO && "font-medium text-destructive")}>{c.categoria}</span>
                    <span className="flex items-center gap-1">
                      <span className="tabular-nums">{fmtNum(c.n)}</span>
                      {c.podeExcluir && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          disabled={salvando}
                          aria-label={`Excluir categoria ${c.categoria}`}
                          title="Nenhum veículo usa esta categoria"
                          onClick={() => excluirCategoria(c.categoria)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Painel>
        </div>
      </div>
    </>
  );
}
