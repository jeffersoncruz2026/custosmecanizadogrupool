import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Search, Upload } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { Cabecalho, Indicador, Painel } from "@/components/analise";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { protegerAdministracao } from "@/lib/administrador";
import { limparNome } from "@/lib/calc";
import { patrimoniosQ, responsaveisQ, salvarResponsaveis, type CadastroResponsaveis } from "@/lib/data";
import { fmtNum } from "@/lib/format";
import { parseResponsaveis, type PreviaResponsaveis } from "@/lib/parse";
import { baixarExcel, lerPlanilha } from "@/lib/planilha";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_painel/responsaveis")({
  beforeLoad: protegerAdministracao,
  component: Responsaveis,
  head: () => ({
    meta: [
      { title: "Motoristas/Responsáveis — Análise de Mecanizado" },
      { name: "description", content: "Motorista ou responsável de cada veículo e máquina." },
      { property: "og:title", content: "Motoristas/Responsáveis — Análise de Mecanizado" },
      { property: "og:description", content: "Motorista ou responsável de cada veículo e máquina." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});

type Linha = { codigo: string; nome: string; responsavel: string | null; nosDados: boolean };

function Responsaveis() {
  const queryClient = useQueryClient();
  const { data: cadastro } = useSuspenseQuery(responsaveisQ);
  const { data: patrimonios = [] } = useQuery(patrimoniosQ);
  const [busca, setBusca] = useState("");
  const [soSem, setSoSem] = useState(false);
  const [previa, setPrevia] = useState<(PreviaResponsaveis & { arquivo: string }) | null>(null);
  const [salvando, setSalvando] = useState(false);

  const linhas = useMemo<Linha[]>(() => {
    const porCodigo = new Map<string, Linha>();
    for (const p of patrimonios) {
      porCodigo.set(p.codigo, { codigo: p.codigo, nome: p.nome ?? `M${p.codigo}`, responsavel: cadastro[p.codigo] ?? null, nosDados: true });
    }
    // M cadastrado que ainda não aparece em nenhum dado importado também fica na lista.
    for (const [codigo, responsavel] of Object.entries(cadastro)) {
      if (!porCodigo.has(codigo)) porCodigo.set(codigo, { codigo, nome: `M${codigo}`, responsavel, nosDados: false });
    }
    return [...porCodigo.values()].sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));
  }, [patrimonios, cadastro]);

  const nosDados = linhas.filter((l) => l.nosDados);
  const semResponsavel = nosDados.filter((l) => l.responsavel == null).length;
  const pessoas = new Set(Object.values(cadastro)).size;

  const termo = busca.trim().toLowerCase();
  const visiveis = linhas.filter(
    (l) =>
      (!soSem || l.responsavel == null) &&
      (!termo || l.codigo.includes(termo.replace(/^m/, "")) || l.nome.toLowerCase().includes(termo) || (l.responsavel ?? "").toLowerCase().includes(termo)),
  );

  async function gravar(novo: CadastroResponsaveis, sucesso: string) {
    setSalvando(true);
    const { error } = await salvarResponsaveis(novo);
    setSalvando(false);
    if (error) {
      toast.error(`Não foi possível salvar: ${error.message}`);
      return false;
    }
    await queryClient.invalidateQueries({ queryKey: responsaveisQ.queryKey });
    toast.success(sucesso);
    return true;
  }

  function definir(codigo: string, texto: string) {
    const nome = limparNome(texto) || null;
    if ((cadastro[codigo] ?? null) === nome) return;
    const novo = { ...cadastro };
    if (nome) novo[codigo] = nome;
    else delete novo[codigo];
    void gravar(novo, nome ? `M${codigo}: ${nome}.` : `M${codigo} ficou sem motorista/responsável.`);
  }

  async function lerArquivo(arquivo: File) {
    try {
      setPrevia({ ...parseResponsaveis(await lerPlanilha(arquivo)), arquivo: arquivo.name });
    } catch (e) {
      toast.error(`Não foi possível ler a planilha: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const conhecidos = new Set(patrimonios.map((p) => p.codigo));
  const foraDosDados = previa ? previa.itens.filter((i) => !conhecidos.has(i.codigo)).length : 0;
  const substituidos = previa ? previa.itens.filter((i) => cadastro[i.codigo] && cadastro[i.codigo] !== i.responsavel).length : 0;

  async function aplicar() {
    if (!previa) return;
    const novo = { ...cadastro };
    for (const item of previa.itens) novo[item.codigo] = item.responsavel;
    if (await gravar(novo, `${fmtNum(previa.itens.length)} motoristas/responsáveis gravados pela planilha.`)) setPrevia(null);
  }

  function exportar() {
    baixarExcel("motorista_responsavel.xlsx", [
      {
        nome: "Motorista-Responsável",
        linhas: [["Codigo Máquina", "Descrição", "Motorista/Responsável"], ...linhas.map((l) => [Number(l.codigo), l.nome, l.responsavel ?? ""])],
      },
    ]);
  }

  return (
    <>
      <Cabecalho
        titulo="Motoristas/Responsáveis"
        descricao="Motorista ou responsável de cada veículo e máquina. O nome aparece junto ao veículo no Painel de Custo e na guia Máquinas."
        acoes={
          <Button variant="outline" size="sm" onClick={exportar}>
            <Download className="size-4" />
            Exportar Excel
          </Button>
        }
      />

      <section aria-label="Resumo dos responsáveis" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador rotulo="Máquinas nos dados" valor={fmtNum(nosDados.length)} detalhe="M encontrados nos custos ou no km/horas" />
        <Indicador rotulo="Com responsável" valor={fmtNum(nosDados.length - semResponsavel)} detalhe="Com motorista/responsável cadastrado" destaque />
        <Indicador rotulo="Sem responsável" valor={fmtNum(semResponsavel)} detalhe="Sem nome cadastrado" />
        <Indicador rotulo="Pessoas" valor={fmtNum(pessoas)} detalhe={`${fmtNum(Object.keys(cadastro).length)} M cadastrados`} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Painel titulo="Máquinas e responsáveis" descricao="Digite o nome e saia do campo (ou tecle Enter) para gravar. Apague o nome para tirar o responsável.">
          <div className="mb-4 flex flex-wrap items-center gap-4">
            <div className="relative min-w-56 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar M, nome ou responsável" className="pl-8" aria-label="Buscar" />
            </div>
            <div className="flex items-center gap-2">
              <Switch id="so-sem-responsavel" checked={soSem} onCheckedChange={setSoSem} />
              <Label htmlFor="so-sem-responsavel">Somente sem responsável</Label>
            </div>
          </div>
          <div className="max-h-[40rem] overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-24">M</TableHead>
                  <TableHead>Patrimônio</TableHead>
                  <TableHead className="w-72">Motorista/Responsável</TableHead>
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
                        // Remonta quando o valor gravado muda, para o campo mostrar o que está no banco.
                        key={`${l.codigo}-${l.responsavel ?? ""}`}
                        defaultValue={l.responsavel ?? ""}
                        placeholder="—"
                        maxLength={80}
                        disabled={salvando}
                        aria-label={`Motorista/responsável de M${l.codigo}`}
                        onBlur={(e) => definir(l.codigo, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.currentTarget.blur();
                        }}
                      />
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

        <Painel
          titulo="Importar planilha"
          descricao="Colunas Codigo Máquina, Descrição e Motorista/Responsável. Atualiza as máquinas da planilha e mantém as demais."
        >
          <EnviarArquivo rotulo="Escolher arquivo .xlsx" disabled={salvando} aoEscolher={(f) => void lerArquivo(f)} />
          {previa && (
            <div className="mt-4 space-y-2 text-sm">
              <p className="font-medium">{previa.arquivo}</p>
              {previa.erro ? (
                <p className="text-destructive">{previa.erro}</p>
              ) : (
                <>
                  <p>{fmtNum(previa.itens.length)} máquinas com motorista/responsável.</p>
                  {substituidos > 0 && <p className="text-warning-foreground">{fmtNum(substituidos)} M já tinham outro nome, que será substituído.</p>}
                  {foraDosDados > 0 && (
                    <p className="text-muted-foreground">{fmtNum(foraDosDados)} M ainda não aparecem nos dados importados; o cadastro fica guardado.</p>
                  )}
                  {previa.semCodigo > 0 && <p className="text-muted-foreground">{fmtNum(previa.semCodigo)} linhas sem código de máquina foram ignoradas.</p>}
                  {previa.semResponsavel > 0 && (
                    <p className="text-muted-foreground">{fmtNum(previa.semResponsavel)} linhas sem motorista/responsável foram ignoradas.</p>
                  )}
                  {previa.conflitos.length > 0 && (
                    <p className="text-destructive">
                      M repetidos com nomes diferentes (vale a última linha): {previa.conflitos.map((c) => `M${c}`).join(", ")}
                    </p>
                  )}
                  <ul className="max-h-48 divide-y divide-border overflow-auto rounded-md border border-border text-xs">
                    {previa.itens.map((i) => (
                      <li key={i.codigo} className="flex justify-between gap-2 px-2 py-1">
                        <span>
                          M{i.codigo} {i.descricao ? `· ${i.descricao}` : ""}
                        </span>
                        <span className="font-medium">{i.responsavel}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <div className="flex gap-2 pt-2">
                <Button size="sm" disabled={!!previa.erro || previa.itens.length === 0 || salvando} onClick={() => void aplicar()}>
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
