import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { mapaQ, patrimoniosQ, rateioReboqueQ, type Patrimonio } from "@/lib/data";
import { useFiltros } from "@/lib/filtros";
import { fmtBRL, fmtCompetencia, fmtNum } from "@/lib/format";
import { useAnalise } from "@/lib/use-analise";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_painel/semirreboques")({
  component: Semirreboques,
  head: () => ({
    meta: [
      { title: "Semirreboques — Análise de Mecanizado" },
      { name: "description", content: "Cadastro dos semirreboques e rateio do seu custo pelo km rodado dos cavalos mecânicos." },
      { property: "og:title", content: "Semirreboques — Análise de Mecanizado" },
      { property: "og:description", content: "Cadastro dos semirreboques e rateio do seu custo pelo km rodado dos cavalos mecânicos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

const PADRAO = "CAVALO MECÂNICO";

function Semirreboques() {
  const a = useAnalise({ acumularMeses: true });
  const { alterar } = useFiltros();
  const queryClient = useQueryClient();
  const { data: mapa } = useSuspenseQuery(mapaQ);
  const { data: patrimonios = [] } = useQuery(patrimoniosQ);
  const ids = a.competenciasSelecionadas.map((c) => c.id);
  const { data: rateio } = useQuery({ ...rateioReboqueQ(ids, a.filtroColigada), enabled: ids.length > 0 });
  const [escolhido, setEscolhido] = useState<Patrimonio | null>(null);
  const [aberto, setAberto] = useState(false);

  if (!a.competencia) {
    return (
      <>
        <Cabecalho titulo="Semirreboques" />
        <SemDados />
      </>
    );
  }

  async function rodar(acao: PromiseLike<{ error: { message: string; code?: string } | null }>, sucesso: string) {
    const { error } = await acao;
    if (error) {
      toast.error(error.code === "23505" ? "Esse M já está na lista de semirreboques." : `Não foi possível concluir: ${error.message}`);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["rateio-reboque"] });
    toast.success(sucesso);
  }

  const marcados = new Set(rateio?.semirreboques.map((s) => s.codigo) ?? []);
  const disponiveis = patrimonios.filter((p) => !marcados.has(p.codigo));
  const subgrupo = rateio?.subgrupo ?? PADRAO;
  const opcoesSubgrupo = [...new Set([PADRAO, subgrupo, ...mapa.map((m) => m.tipo)])];
  const semKm = rateio != null && rateio.km_cavalos === 0;

  return (
    <>
      <Cabecalho
        titulo="Semirreboques"
        descricao="O custo dos semirreboques é dividido entre os cavalos na proporção do km rodado, sem ligar a carreta a um cavalo específico."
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
        <Indicador rotulo="Período" valor={a.competenciasSelecionadas.length === 1 ? a.rotuloCompetencia : `${a.competenciasSelecionadas.length} meses`} detalhe={`${a.rotuloCompetencia} · ${a.filtroColigada ?? "Todas as coligadas"}`} />
        <Indicador rotulo="Custo total dos semirreboques" valor={fmtBRL(rateio?.custo_semirreboques)} detalhe={`${fmtNum(rateio?.semirreboques.length ?? 0)} semirreboques na lista`} destaque />
        <Indicador rotulo="Subgrupo que recebe" valor={subgrupo} detalhe={`${fmtNum(rateio?.cavalos.length ?? 0)} veículos com km no período`} />
        <Indicador rotulo="Km dos cavalos" valor={fmtNum(rateio?.km_cavalos)} detalhe="Soma do km rodado do subgrupo" />
        <Indicador rotulo="R$/km do reboque" valor={rateio ? `${fmtBRL(rateio.taxa)}/km` : "—"} detalhe="Custo dos semirreboques ÷ km dos cavalos" />
        <div className={cn("rounded-lg", rateio != null && rateio.nao_rateado > 0 && "ring-2 ring-destructive")}>
          <Indicador
            rotulo="Custo não rateado"
            valor={fmtBRL(rateio?.nao_rateado)}
            detalhe={semKm ? "Nenhum veículo do subgrupo tem km no período" : "Todo o custo foi rateado"}
          />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[20rem_minmax(0,1fr)]">
        <Painel titulo="Subgrupo que recebe o rateio" descricao="Tipo de veículo, como vem na planilha de km, que recebe o custo dos semirreboques.">
          <Select
            value={subgrupo}
            onValueChange={(valor) =>
              void rodar(supabase.from("parametros").upsert({ chave: "subgrupo_rateio_reboque", valor }), `O rateio agora vai para ${valor}.`)
            }
          >
            <SelectTrigger aria-label="Subgrupo que recebe o rateio">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {opcoesSubgrupo.map((tipo) => (
                <SelectItem key={tipo} value={tipo}>
                  {tipo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Painel>

        <Painel titulo="Semirreboques cadastrados" descricao="Marque os M que são semirreboques. Só entram M que já existem nos dados importados, e cada um uma única vez.">
          <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:max-w-xl">
            <Popover open={aberto} onOpenChange={setAberto}>
              <PopoverTrigger asChild>
                <Button variant="outline" role="combobox" aria-expanded={aberto} aria-label="Escolher M" className="min-w-0 justify-between font-normal">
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
              disabled={!escolhido}
              onClick={() => {
                if (!escolhido) return;
                const codigo = escolhido.codigo;
                setEscolhido(null);
                void rodar(supabase.from("semirreboques").insert({ codigo }), `M${codigo} marcado como semirreboque.`);
              }}
            >
              <Plus className="size-4" />
              Adicionar
            </Button>
          </div>

          {!rateio || rateio.semirreboques.length === 0 ? (
            <p className="text-sm text-muted-foreground">{rateio ? "Nenhum semirreboque cadastrado." : "Carregando…"}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-20">M</TableHead>
                  <TableHead>Patrimônio</TableHead>
                  <TableHead>Subgrupo</TableHead>
                  <TableHead className="text-right">Custo no período</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rateio.semirreboques.map((s) => (
                  <TableRow key={s.codigo} className={cn(!s.cadastrado ? "bg-destructive/10" : !s.tem_custo && "bg-warning/15")}>
                    <TableCell className="font-medium tabular-nums">{s.codigo}</TableCell>
                    <TableCell>{s.nome ?? "—"}</TableCell>
                    <TableCell>{s.tipo ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtBRL(s.custo)}</TableCell>
                    <TableCell>
                      {!s.cadastrado ? (
                        <Badge variant="destructive">Não cadastrado</Badge>
                      ) : !s.tem_custo ? (
                        <Badge variant="outline" className="border-warning text-warning-foreground">
                          Sem custo no período
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">OK</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Remover semirreboque ${s.codigo}`}
                        onClick={() => void rodar(supabase.from("semirreboques").delete().eq("codigo", s.codigo), `M${s.codigo} removido dos semirreboques.`)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Painel>
      </div>
    </>
  );
}
