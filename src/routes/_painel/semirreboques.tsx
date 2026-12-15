import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Check, ChevronsUpDown, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Cabecalho, Indicador, Painel, SemDados } from "@/components/analise";
import { FiltroCompetencias, FiltroPainel, TODOS } from "@/components/filtros-painel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { protegerAdministracao } from "@/lib/administrador";
import { patrimoniosQ, rateioReboqueQ, type Patrimonio } from "@/lib/data";
import { useFiltros } from "@/lib/filtros";
import { fmtBRL, fmtCompetencia, fmtNum } from "@/lib/format";
import { useAnalise } from "@/lib/use-analise";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_painel/semirreboques")({
  beforeLoad: protegerAdministracao,
  component: Semirreboques,
  head: () => ({
    meta: [
      { title: "Semirreboques e cavalos — Análise de Mecanizado" },
      { name: "description", content: "Cadastro dos semirreboques e dos cavalos mecânicos e rateio do seu custo pelo km rodado dos cavalos mecânicos." },
      { property: "og:title", content: "Semirreboques e cavalos — Análise de Mecanizado" },
      { property: "og:description", content: "Cadastro dos semirreboques e dos cavalos mecânicos e rateio do seu custo pelo km rodado dos cavalos mecânicos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

type Lista = "semirreboques" | "cavalos_mecanicos";

function Semirreboques() {
  const a = useAnalise({ acumularMeses: true });
  const { alterar } = useFiltros();
  const queryClient = useQueryClient();
  const { data: patrimonios = [] } = useQuery(patrimoniosQ);
  const ids = a.competenciasSelecionadas.map((c) => c.id);
  const { data: rateio } = useQuery({ ...rateioReboqueQ(ids, a.filtroColigada), enabled: ids.length > 0 });

  if (!a.competencia) {
    return (
      <>
        <Cabecalho titulo="Semirreboques e cavalos" />
        <SemDados />
      </>
    );
  }

  async function rodar(acao: PromiseLike<{ error: { message: string; code?: string } | null }>, sucesso: string) {
    const { error } = await acao;
    if (error) {
      toast.error(error.code === "23505" ? "Esse M já está na lista." : `Não foi possível concluir: ${error.message}`);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["rateio-reboque"] });
    toast.success(sucesso);
  }
  const adicionar = (lista: Lista, nome: string) => (codigo: string) =>
    void rodar(supabase.from(lista).insert({ codigo }), `M${codigo} marcado como ${nome}.`);
  const remover = (lista: Lista, nome: string) => (codigo: string) =>
    void rodar(supabase.from(lista).delete().eq("codigo", codigo), `M${codigo} removido dos ${nome}.`);

  // Um M não pode ser semirreboque e cavalo ao mesmo tempo.
  const marcados = new Set([...(rateio?.semirreboques ?? []), ...(rateio?.cavalos ?? [])].map((m) => m.codigo));
  const disponiveis = patrimonios.filter((p) => !marcados.has(p.codigo));
  const semKm = rateio != null && rateio.km_cavalos === 0;

  return (
    <>
      <Cabecalho
        titulo="Semirreboques e cavalos"
        descricao="O custo dos semirreboques é dividido entre os cavalos mecânicos na proporção do km rodado, sem ligar a carreta a um cavalo específico."
      />

      <div className="mb-6 grid grid-cols-2 gap-px border border-border bg-border md:max-w-2xl">
        <FiltroCompetencias
          selecionadas={ids}
          opcoes={a.competencias.map((c) => ({ valor: c.id, rotulo: fmtCompetencia(c) }))}
          aoMudar={(novos) => alterar({ comp: novos[0] ?? null, comps: novos.length > 1 ? novos.join(",") : null })}
        />
        <FiltroPainel
          rotulo="Coligada"
          todos="Todas"
          valor={a.filtroColigada ?? TODOS}
          opcoes={a.coligadas.map((c) => ({ valor: c, rotulo: c }))}
          aoMudar={(v) => alterar({ col: v === TODOS ? null : v })}
        />
      </div>

      <section aria-label="Resumo do rateio" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Indicador
          rotulo="Período"
          valor={a.competenciasSelecionadas.length === 1 ? a.rotuloCompetencia : `${a.competenciasSelecionadas.length} meses`}
          detalhe={`${a.rotuloCompetencia} · ${a.filtroColigada ?? "Todas as coligadas"}`}
        />
        <Indicador
          rotulo="Custo total dos semirreboques"
          valor={fmtBRL(rateio?.custo_semirreboques)}
          detalhe={`${fmtNum(rateio?.semirreboques.length ?? 0)} semirreboques na lista`}
          destaque
        />
        <Indicador rotulo="Quem recebe o rateio" valor="Cavalos mecânicos" detalhe={`${fmtNum(rateio?.cavalos.length ?? 0)} cavalos na lista`} />
        <Indicador rotulo="Km dos cavalos" valor={fmtNum(rateio?.km_cavalos)} detalhe="Soma do km rodado dos cavalos no período" />
        <Indicador rotulo="R$/km do reboque" valor={rateio ? `${fmtBRL(rateio.taxa)}/km` : "—"} detalhe="Custo dos semirreboques ÷ km dos cavalos" />
        <div className={cn("rounded-lg", rateio != null && rateio.nao_rateado > 0 && "ring-2 ring-destructive")}>
          <Indicador
            rotulo="Custo não rateado"
            valor={fmtBRL(rateio?.nao_rateado)}
            detalhe={semKm ? "Nenhum cavalo cadastrado tem km no período" : "Todo o custo foi rateado"}
          />
        </div>
      </section>

      <div className="grid gap-6 2xl:grid-cols-2">
        <Cadastro
          titulo="Semirreboques cadastrados"
          descricao="Marque os M que são semirreboques. Só entram M que já existem nos dados importados, e cada um uma única vez."
          rotuloBusca="Escolher semirreboque"
          vazio="Nenhum semirreboque cadastrado."
          carregando={!rateio}
          disponiveis={disponiveis}
          aoAdicionar={adicionar("semirreboques", "semirreboque")}
          aoRemover={remover("semirreboques", "semirreboques")}
          colunaValor="Custo no período"
          linhas={(rateio?.semirreboques ?? []).map((s) => ({
            codigo: s.codigo,
            nome: s.nome,
            tipo: s.tipo,
            valores: [fmtBRL(s.custo)],
            alerta: !s.cadastrado ? "Não cadastrado" : !s.tem_custo ? "Sem custo no período" : null,
            grave: !s.cadastrado,
          }))}
        />
        <Cadastro
          titulo="Cavalos mecânicos cadastrados"
          descricao="Marque os M que são cavalos mecânicos. Eles recebem o custo dos semirreboques na proporção do km rodado."
          rotuloBusca="Escolher cavalo mecânico"
          vazio="Nenhum cavalo mecânico cadastrado."
          carregando={!rateio}
          disponiveis={disponiveis}
          aoAdicionar={adicionar("cavalos_mecanicos", "cavalo mecânico")}
          aoRemover={remover("cavalos_mecanicos", "cavalos mecânicos")}
          colunaValor="Km no período"
          colunaValor2="Custo reboque"
          linhas={(rateio?.cavalos ?? []).map((c) => ({
            codigo: c.codigo,
            nome: c.nome,
            tipo: c.tipo,
            valores: [fmtNum(c.km), fmtBRL(c.custo_reboque)],
            alerta: !c.cadastrado ? "Não cadastrado" : c.km === 0 ? "Sem km no período" : null,
            grave: !c.cadastrado,
          }))}
        />
      </div>
    </>
  );
}

type LinhaCadastro = { codigo: string; nome: string | null; tipo: string | null; valores: string[]; alerta: string | null; grave: boolean };

function Cadastro({
  titulo,
  descricao,
  rotuloBusca,
  vazio,
  carregando,
  disponiveis,
  aoAdicionar,
  aoRemover,
  colunaValor,
  colunaValor2,
  linhas,
}: {
  titulo: string;
  descricao: string;
  rotuloBusca: string;
  vazio: string;
  carregando: boolean;
  disponiveis: Patrimonio[];
  aoAdicionar: (codigo: string) => void;
  aoRemover: (codigo: string) => void;
  colunaValor: string;
  colunaValor2?: string;
  linhas: LinhaCadastro[];
}) {
  const [escolhido, setEscolhido] = useState<Patrimonio | null>(null);
  const [aberto, setAberto] = useState(false);

  return (
    <Painel titulo={titulo} descricao={descricao}>
      <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Popover open={aberto} onOpenChange={setAberto}>
          <PopoverTrigger asChild>
            <Button variant="outline" role="combobox" aria-expanded={aberto} aria-label={rotuloBusca} className="min-w-0 justify-between font-normal">
              <span className="truncate">{escolhido ? `M${escolhido.codigo} — ${escolhido.nome ?? ""}` : "Escolher M pelo código ou nome"}</span>
              <ChevronsUpDown className="size-4 shrink-0 opacity-60" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[min(32rem,90vw)] p-0">
            <Command>
              <CommandInput placeholder="Buscar M ou nome do patrimônio" />
              <CommandList>
                <CommandEmpty>Nenhum M encontrado nos dados importados.</CommandEmpty>
                <CommandGroup>
                  {disponiveis.map((p) => (
                    <CommandItem
                      key={p.codigo}
                      value={`M${p.codigo} ${p.nome ?? ""}`}
                      onSelect={() => {
                        setEscolhido(p);
                        setAberto(false);
                      }}
                    >
                      <Check className={cn("size-4", escolhido?.codigo === p.codigo ? "opacity-100" : "opacity-0")} />
                      <span className="w-14 shrink-0 tabular-nums">M{p.codigo}</span>
                      <span className="truncate">{p.nome ?? "—"}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        <Button
          aria-label={`Adicionar: ${rotuloBusca}`}
          disabled={!escolhido}
          onClick={() => {
            if (!escolhido) return;
            setEscolhido(null);
            aoAdicionar(escolhido.codigo);
          }}
        >
          <Plus className="size-4" />
          Adicionar
        </Button>
      </div>

      {linhas.length === 0 ? (
        <p className="text-sm text-muted-foreground">{carregando ? "Carregando…" : vazio}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">M</TableHead>
              <TableHead>Patrimônio</TableHead>
              <TableHead>Subgrupo</TableHead>
              <TableHead className="text-right">{colunaValor}</TableHead>
              {colunaValor2 && <TableHead className="text-right">{colunaValor2}</TableHead>}
              <TableHead>Situação</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.map((l) => (
              <TableRow key={l.codigo} className={cn(l.grave ? "bg-destructive/10" : l.alerta && "bg-warning/15")}>
                <TableCell className="font-medium tabular-nums">{l.codigo}</TableCell>
                <TableCell>{l.nome ?? "—"}</TableCell>
                <TableCell>{l.tipo ?? "—"}</TableCell>
                {l.valores.map((v, i) => (
                  <TableCell key={i} className="text-right whitespace-nowrap tabular-nums">
                    {v}
                  </TableCell>
                ))}
                <TableCell>
                  {l.grave ? (
                    <Badge variant="destructive">{l.alerta}</Badge>
                  ) : l.alerta ? (
                    <Badge variant="outline" className="border-warning text-warning-foreground">
                      {l.alerta}
                    </Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">OK</span>
                  )}
                </TableCell>
                <TableCell>
                  <Button size="icon" variant="ghost" aria-label={`Remover ${l.codigo}`} onClick={() => aoRemover(l.codigo)}>
                    <Trash2 className="size-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Painel>
  );
}
