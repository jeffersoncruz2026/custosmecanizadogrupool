import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Plus, Search, Trash2, Upload } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { Cabecalho, Indicador, Painel } from "@/components/analise";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { protegerAdministracao } from "@/lib/administrador";
import { SEM_LOCAL, limparNome, nomeExistente, ordenarLocais } from "@/lib/calc";
import { listaLocaisQ, patrimoniosQ, salvarListaLocais, salvarVinculoLocais, vinculoLocaisQ, type VinculoLocais } from "@/lib/data";
import { fmtNum } from "@/lib/format";
import { parseLocais, parseVinculoLocais, type PreviaVinculoLocais } from "@/lib/parse";
import { baixarExcel, lerPlanilha } from "@/lib/planilha";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_painel/locais")({
  beforeLoad: protegerAdministracao,
  component: Locais,
  head: () => ({
    meta: [
      { title: "Locais — Análise de Mecanizado" },
      { name: "description", content: "Cadastro de locais e vínculo de cada máquina ao local onde está alocada." },
      { property: "og:title", content: "Locais — Análise de Mecanizado" },
      { property: "og:description", content: "Cadastro de locais e vínculo de cada máquina ao local onde está alocada." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});

/** Valor do Select para "sem local" (o Select não aceita texto vazio). */
const NENHUM = "__sem_local__";

type Linha = { codigo: string; nome: string; local: string | null; nosDados: boolean };

function Locais() {
  const queryClient = useQueryClient();
  const { data: vinculo } = useSuspenseQuery(vinculoLocaisQ);
  const { data: listaLocais } = useSuspenseQuery(listaLocaisQ);
  const { data: patrimonios = [] } = useQuery(patrimoniosQ);
  const [busca, setBusca] = useState("");
  const [soSemLocal, setSoSemLocal] = useState(false);
  const [filtroLocal, setFiltroLocal] = useState<string>("");
  const [novoLocal, setNovoLocal] = useState("");
  const [previa, setPrevia] = useState<(PreviaVinculoLocais & { arquivo: string }) | null>(null);
  const [salvando, setSalvando] = useState(false);

  // Locais do cadastro e, por segurança, os que já estão em algum vínculo.
  const locais = useMemo(() => ordenarLocais([...listaLocais, ...Object.values(vinculo)]), [listaLocais, vinculo]);

  const linhas = useMemo<Linha[]>(() => {
    const porCodigo = new Map<string, Linha>();
    for (const p of patrimonios) {
      porCodigo.set(p.codigo, { codigo: p.codigo, nome: p.nome ?? `M${p.codigo}`, local: vinculo[p.codigo] ?? null, nosDados: true });
    }
    // M vinculado que ainda não aparece em nenhum dado importado também fica na lista.
    for (const [codigo, local] of Object.entries(vinculo)) {
      if (!porCodigo.has(codigo)) porCodigo.set(codigo, { codigo, nome: `M${codigo}`, local, nosDados: false });
    }
    return [...porCodigo.values()].sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
  }, [patrimonios, vinculo]);

  const nosDados = linhas.filter((l) => l.nosDados);
  const semLocal = nosDados.filter((l) => l.local == null).length;
  const contagem = useMemo(() => {
    const n = new Map<string, number>();
    for (const l of linhas) {
      if (!l.nosDados) continue;
      const c = l.local ?? SEM_LOCAL;
      n.set(c, (n.get(c) ?? 0) + 1);
    }
    const emUso = new Set(Object.values(vinculo));
    return ordenarLocais([...locais, ...n.keys()]).map((local) => ({
      local,
      n: n.get(local) ?? 0,
      // Só sai do cadastro o local sem nenhuma máquina vinculada.
      podeExcluir: local !== SEM_LOCAL && !emUso.has(local),
    }));
  }, [linhas, locais, vinculo]);

  const termo = busca.trim().toLowerCase();
  const visiveis = linhas.filter(
    (l) =>
      (!soSemLocal || l.local == null) &&
      (!filtroLocal || l.local === filtroLocal) &&
      (!termo || l.codigo.includes(termo.replace(/^m/, "")) || l.nome.toLowerCase().includes(termo) || (l.local ?? "").toLowerCase().includes(termo)),
  );

  async function rodar(acao: PromiseLike<{ error: { message: string } | null }>, chave: readonly unknown[], sucesso: string) {
    setSalvando(true);
    const { error } = await acao;
    setSalvando(false);
    if (error) {
      toast.error(`Não foi possível salvar: ${error.message}`);
      return false;
    }
    await queryClient.invalidateQueries({ queryKey: chave });
    if (sucesso) toast.success(sucesso);
    return true;
  }
  const gravarVinculo = (novo: VinculoLocais, sucesso: string) => rodar(salvarVinculoLocais(novo), vinculoLocaisQ.queryKey, sucesso);
  const gravarLocais = (lista: string[], sucesso: string) => rodar(salvarListaLocais(lista), listaLocaisQ.queryKey, sucesso);

  function vincular(codigo: string, local: string | null) {
    if ((vinculo[codigo] ?? null) === local) return;
    const novo = { ...vinculo };
    if (local) novo[codigo] = local;
    else delete novo[codigo];
    void gravarVinculo(novo, local ? `M${codigo} vinculado a ${local}.` : `M${codigo} ficou ${SEM_LOCAL}.`);
  }

  async function adicionarLocal() {
    const nome = limparNome(novoLocal);
    if (!nome) return;
    const existente = nomeExistente(nome, [...locais, SEM_LOCAL]);
    if (existente) {
      toast.error(`O local “${existente}” já existe.`);
      return;
    }
    if (await gravarLocais([...listaLocais, nome], `Local “${nome}” cadastrado.`)) setNovoLocal("");
  }

  function excluirLocal(nome: string) {
    void gravarLocais(
      listaLocais.filter((l) => l !== nome),
      `Local “${nome}” excluído.`,
    );
  }

  /** Junta nomes novos ao cadastro, reaproveitando a grafia de quem já existe. */
  function juntarLocais(nomes: string[]): { lista: string[]; novos: string[]; grafia: Map<string, string> } {
    const lista = [...locais];
    const novos: string[] = [];
    const grafia = new Map<string, string>();
    for (const nome of nomes) {
      const existente = nomeExistente(nome, lista);
      if (existente) grafia.set(nome, existente);
      else {
        lista.push(nome);
        novos.push(nome);
        grafia.set(nome, nome);
      }
    }
    return { lista, novos, grafia };
  }

  async function importarLocais(arquivo: File) {
    try {
      const p = parseLocais(await lerPlanilha(arquivo));
      if (p.erro) {
        toast.error(p.erro);
        return;
      }
      const { lista, novos } = juntarLocais(p.locais);
      if (novos.length === 0) {
        toast.info(`Os ${fmtNum(p.locais.length)} locais da planilha já estão cadastrados.`);
        return;
      }
      await gravarLocais(lista, `${fmtNum(novos.length)} locais cadastrados pela planilha.`);
    } catch (e) {
      toast.error(`Não foi possível ler a planilha: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async function lerVinculo(arquivo: File) {
    try {
      setPrevia({ ...parseVinculoLocais(await lerPlanilha(arquivo)), arquivo: arquivo.name });
    } catch (e) {
      toast.error(`Não foi possível ler a planilha: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const locaisNovosDaPrevia = previa ? juntarLocais([...new Set(previa.itens.map((i) => i.local))]).novos : [];
  const conhecidos = new Set(patrimonios.map((p) => p.codigo));
  const foraDosDados = previa ? previa.itens.filter((i) => !conhecidos.has(i.codigo)).length : 0;

  async function aplicarVinculo() {
    if (!previa) return;
    const { lista, novos, grafia } = juntarLocais([...new Set(previa.itens.map((i) => i.local))]);
    // Local que ainda não existe entra no cadastro antes do vínculo.
    if (novos.length > 0 && !(await gravarLocais(lista, ""))) return;
    const novo = { ...vinculo };
    for (const item of previa.itens) novo[item.codigo] = grafia.get(item.local) ?? item.local;
    const extra = novos.length > 0 ? ` e ${fmtNum(novos.length)} locais novos cadastrados` : "";
    if (await gravarVinculo(novo, `${fmtNum(previa.itens.length)} máquinas vinculadas pela planilha${extra}.`)) setPrevia(null);
  }

  function exportar() {
    const nomes = new Map(patrimonios.map((p) => [p.codigo, p.nome]));
    baixarExcel("frota_por_local.xlsx", [
      {
        nome: "Frota por local",
        linhas: [
          ["Codigo Máquina", "Descrição", "Local"],
          ...linhas.map((l) => [Number(l.codigo), nomes.get(l.codigo) ?? l.nome, l.local ?? SEM_LOCAL]),
        ],
      },
      { nome: "Locais", linhas: [["Local"], ...locais.map((l) => [l])] },
    ]);
  }

  return (
    <>
      <Cabecalho
        titulo="Locais"
        descricao="Cadastro dos locais e vínculo de cada máquina ao local onde está alocada. Quem não tem vínculo aparece como “Sem local”."
        acoes={
          <Button variant="outline" size="sm" onClick={exportar}>
            <Download className="size-4" />
            Exportar Excel
          </Button>
        }
      />

      <section aria-label="Resumo dos locais" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador rotulo="Máquinas nos dados" valor={fmtNum(nosDados.length)} detalhe="M encontrados nos custos ou no km/horas" />
        <Indicador rotulo="Com local" valor={fmtNum(nosDados.length - semLocal)} detalhe="Vinculadas a um local" destaque />
        <div className={cn("rounded-lg", semLocal > 0 && "ring-2 ring-destructive")}>
          <Indicador rotulo={SEM_LOCAL} valor={fmtNum(semLocal)} detalhe="Sem vínculo com local" />
        </div>
        <Indicador rotulo="Locais cadastrados" valor={fmtNum(locais.length)} detalhe={`${fmtNum(Object.keys(vinculo).length)} M vinculados`} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Painel titulo="Máquinas e locais" descricao="Escolha o local de cada máquina. Para um local novo, cadastre-o antes no painel Locais.">
          <div className="mb-4 flex flex-wrap items-center gap-4">
            <div className="relative min-w-56 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar M, nome ou local" className="pl-8" aria-label="Buscar" />
            </div>
            <Select value={filtroLocal || NENHUM} onValueChange={(v) => setFiltroLocal(v === NENHUM ? "" : v)}>
              <SelectTrigger className="w-52" aria-label="Filtrar por local">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NENHUM}>Todos os locais</SelectItem>
                {locais.map((l) => (
                  <SelectItem key={l} value={l}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2">
              <Switch id="so-sem-local" checked={soSemLocal} onCheckedChange={setSoSemLocal} />
              <Label htmlFor="so-sem-local">Somente sem local</Label>
            </div>
          </div>
          <div className="max-h-[40rem] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-24">M</TableHead>
                  <TableHead>Patrimônio</TableHead>
                  <TableHead className="w-64">Local</TableHead>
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
                      <Select value={l.local ?? NENHUM} disabled={salvando} onValueChange={(v) => vincular(l.codigo, v === NENHUM ? null : v)}>
                        <SelectTrigger aria-label={`Local de M${l.codigo}`} className={cn(l.local == null && "border-destructive/50 text-destructive")}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NENHUM}>{SEM_LOCAL}</SelectItem>
                          {locais.map((local) => (
                            <SelectItem key={local} value={local}>
                              {local}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                  </TableRow>
                ))}
                {visiveis.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="py-10 text-center text-muted-foreground">
                      Nenhuma máquina encontrada.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </Painel>

        <div className="space-y-6">
          <Painel titulo="Locais" descricao="Cadastre um local à mão ou importe a planilha com a coluna Local.">
            <form
              className="mb-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void adicionarLocal();
              }}
            >
              <Input value={novoLocal} onChange={(e) => setNovoLocal(e.target.value)} placeholder="Novo local" aria-label="Nome do novo local" maxLength={80} />
              <Button type="submit" size="icon" disabled={!limparNome(novoLocal) || salvando} aria-label="Adicionar local">
                <Plus className="size-4" />
              </Button>
            </form>
            <EnviarArquivo rotulo="Importar cadastro de locais (.xlsx)" disabled={salvando} aoEscolher={(f) => void importarLocais(f)} />
            {contagem.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">Nenhum local cadastrado.</p>
            ) : (
              <ul className="mt-4 divide-y divide-border text-sm">
                {contagem.map((c) => (
                  <li key={c.local} className="flex min-h-9 items-center justify-between gap-3 py-1">
                    <span className={cn(c.local === SEM_LOCAL && "font-medium text-destructive")}>{c.local}</span>
                    <span className="flex items-center gap-1">
                      <span className="tabular-nums">{fmtNum(c.n)}</span>
                      {c.podeExcluir && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          disabled={salvando}
                          aria-label={`Excluir local ${c.local}`}
                          title="Nenhuma máquina está vinculada a este local"
                          onClick={() => excluirLocal(c.local)}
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

          <Painel
            titulo="Importar vínculo de máquinas"
            descricao="Colunas Codigo Máquina, Descrição e Local. Atualiza as máquinas da planilha e mantém as demais."
          >
            <EnviarArquivo rotulo="Escolher arquivo .xlsx" disabled={salvando} aoEscolher={(f) => void lerVinculo(f)} />
            {previa && (
              <div className="mt-4 space-y-2 text-sm">
                <p className="font-medium">{previa.arquivo}</p>
                {previa.erro ? (
                  <p className="text-destructive">{previa.erro}</p>
                ) : (
                  <>
                    <p>
                      {fmtNum(previa.itens.length)} máquinas em {fmtNum(new Set(previa.itens.map((i) => i.local)).size)} locais.
                    </p>
                    {locaisNovosDaPrevia.length > 0 && (
                      <p className="text-warning-foreground">Locais novos que serão cadastrados: {locaisNovosDaPrevia.join(", ")}.</p>
                    )}
                    {foraDosDados > 0 && (
                      <p className="text-muted-foreground">{fmtNum(foraDosDados)} M ainda não aparecem nos dados importados; o vínculo fica guardado.</p>
                    )}
                    {previa.semCodigo > 0 && <p className="text-muted-foreground">{fmtNum(previa.semCodigo)} linhas sem código de máquina foram ignoradas.</p>}
                    {previa.semLocal > 0 && <p className="text-muted-foreground">{fmtNum(previa.semLocal)} linhas sem local foram ignoradas.</p>}
                    {previa.conflitos.length > 0 && (
                      <p className="text-destructive">
                        M repetidos com locais diferentes (vale a última linha): {previa.conflitos.map((c) => `M${c}`).join(", ")}
                      </p>
                    )}
                  </>
                )}
                <div className="flex gap-2 pt-2">
                  <Button size="sm" disabled={!!previa.erro || previa.itens.length === 0 || salvando} onClick={() => void aplicarVinculo()}>
                    Aplicar
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPrevia(null)}>
                    Cancelar
                  </Button>
                </div>
              </div>
            )}
          </Painel>
        </div>
      </div>
    </>
  );
}

function EnviarArquivo({ rotulo, disabled, aoEscolher }: { rotulo: string; disabled: boolean; aoEscolher: (arquivo: File) => void }) {
  const id = useId();
  return (
    <>
      <Label
        htmlFor={id}
        className={cn(
          "flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-border p-3 text-sm hover:bg-accent/40",
          disabled && "pointer-events-none opacity-50",
        )}
      >
        <Upload className="size-4" />
        {rotulo}
      </Label>
      <input
        id={id}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          e.target.value = "";
          if (arquivo) aoEscolher(arquivo);
        }}
      />
    </>
  );
}
