import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Check, ChevronDown, Copy, FolderPlus, GripVertical, Merge, Plus, Save, Search, Split, Star, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { BarraFiltros, Cabecalho, SemDados } from "@/components/analise";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { MANUTENCAO, chaveItem, separarItem } from "@/lib/calc";
import { complementosQ, contasComplementoQ, descricoesQ, visoesQ, type Visao } from "@/lib/data";
import { useFiltros } from "@/lib/filtros";
import { fmtBRL, fmtNum } from "@/lib/format";
import { useAnalise, type Analise } from "@/lib/use-analise";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_painel/visoes")({
  component: Visoes,
  head: () => ({
    meta: [
      { title: "Configuração da visão — Análise de Mecanizado" },
      { name: "description", content: "Monte a visão arrastando as despesas que viram colunas no Painel de Custo." },
      { property: "og:title", content: "Configuração da visão — Análise de Mecanizado" },
      { property: "og:description", content: "Monte a visão arrastando as despesas que viram colunas no Painel de Custo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

type Coluna = { key: string; nome: string; itens: string[]; grupo: boolean };

type Arrastado =
  | { tipo: "disp"; desc: string }
  | { tipo: "item"; colKey: string; desc: string }
  | { tipo: "col"; key: string };

// Uma coluna sob o ponteiro tem prioridade sobre a área em volta dela.
const colisao: CollisionDetection = (args) => {
  const sob = pointerWithin(args);
  const coluna = sob.find((c) => String(c.id).startsWith("col:"));
  if (coluna) return [coluna];
  return sob.length > 0 ? sob : rectIntersection(args);
};

function Visoes() {
  const a = useAnalise();
  const { filtros, alterar } = useFiltros();
  const { data: descricoes } = useSuspenseQuery(descricoesQ);
  const { data: contasSeparadas } = useSuspenseQuery(contasComplementoQ);
  const { data: complementosTodos } = useSuspenseQuery(complementosQ);
  const [nova, setNova] = useState(false);

  useEffect(() => setNova(false), [filtros.visao]);

  const valores = useMemo(() => {
    const m = new Map<string, number>();
    for (const g of a.agregados) {
      if (g.excluir_calculo) continue;
      m.set(g.descricao_contabil, (m.get(g.descricao_contabil) ?? 0) + g.valor);
      if (g.complemento != null) {
        const chave = chaveItem(g.descricao_contabil, g.complemento);
        m.set(chave, (m.get(chave) ?? 0) + g.valor);
      }
    }
    return m;
  }, [a.agregados]);
  // Complementos de cada conta separada: os de todas as competências e os do mês aberto.
  const complementos = useMemo(() => {
    const m = new Map<string, Set<string>>(contasSeparadas.map((d) => [d, new Set<string>()]));
    for (const c of complementosTodos) m.get(c.descricao_contabil)?.add(c.complemento);
    for (const g of a.agregados) if (g.complemento != null) m.get(g.descricao_contabil)?.add(g.complemento);
    return new Map([...m].map(([d, cs]) => [d, [...cs].map((c) => chaveItem(d, c))]));
  }, [contasSeparadas, complementosTodos, a.agregados]);
  const custoTotal = useMemo(
    () => a.custosComp.reduce((s, c) => s + c.valor, 0) + a.rateios.reduce((s, r) => s + r.valor, 0),
    [a.custosComp, a.rateios],
  );

  if (!a.competencia) {
    return (
      <>
        <Cabecalho titulo="Configuração da visão" />
        <SemDados />
      </>
    );
  }

  const visao = nova ? null : a.visao;
  return (
    <>
      <Editor
        key={visao?.id ?? "nova"}
        analise={a}
        visao={visao}
        descricoes={descricoes}
        complementos={complementos}
        valores={valores}
        custoTotal={custoTotal}
        competencia={a.rotuloCompetencia}
        aoNova={() => setNova(true)}
        aoCancelarNova={() => setNova(false)}
        aoSalvar={(id) => {
          setNova(false);
          alterar({ visao: id });
        }}
      />
    </>
  );
}

function Editor({
  analise,
  visao,
  descricoes,
  complementos,
  valores,
  custoTotal,
  competencia,
  aoNova,
  aoCancelarNova,
  aoSalvar,
}: {
  analise: Analise;
  visao: Visao | null;
  descricoes: string[];
  complementos: Map<string, string[]>;
  valores: Map<string, number>;
  custoTotal: number;
  competencia: string;
  aoNova: () => void;
  aoCancelarNova: () => void;
  aoSalvar: (id: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const seq = useRef(0);
  const novaKey = () => `k${++seq.current}`;
  const [colunas, setColunas] = useState<Coluna[]>(() =>
    (visao?.colunas ?? []).map((c, i) => ({ key: `v${i}`, nome: c.nome, itens: [...c.itens], grupo: c.itens.length > 1 })),
  );
  const [busca, setBusca] = useState("");
  const [arrastando, setArrastando] = useState<Arrastado | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [dialogo, setDialogo] = useState<{ comoNova: boolean; nome: string } | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [juntando, setJuntando] = useState<string | null>(null);

  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // No celular: segurar o dedo por um instante para arrastar; deslizar direto rola a página.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const valor = (d: string) => valores.get(d) ?? 0;
  const usadas = new Set(colunas.flatMap((c) => c.itens));
  const contas = [...new Set([...descricoes, ...[...valores.keys()].filter((k) => separarItem(k).complemento == null)])];
  // Conta separada vira um item por complemento; se a conta inteira está numa coluna, os complementos vão junto.
  const todas = contas.flatMap((d) => complementos.get(d) ?? [d]);
  const livres = todas
    .filter((d) => !usadas.has(d) && !usadas.has(separarItem(d).descricao))
    .sort((x, y) => valor(y) - valor(x) || x.localeCompare(y, "pt-BR"));
  const termo = busca.trim().toLowerCase();
  const filtradas = termo ? livres.filter((d) => d.toLowerCase().includes(termo)) : livres;
  // Na lista, os complementos de uma conta ficam juntos, debaixo dela.
  const blocos: { desc: string; itens: string[]; soma: number }[] = [];
  for (const d of filtradas) {
    const conta = separarItem(d).descricao;
    const bloco = complementos.has(conta) ? blocos.find((b) => b.desc === conta) : undefined;
    if (bloco) {
      bloco.itens.push(d);
      bloco.soma += valor(d);
    } else blocos.push({ desc: complementos.has(conta) ? conta : d, itens: [d], soma: valor(d) });
  }
  blocos.sort((x, y) => y.soma - x.soma || x.desc.localeCompare(y.desc, "pt-BR"));
  const somaColuna = (c: Coluna) => c.itens.reduce((s, d) => s + valor(d), 0);
  const manutencao = livres.reduce((s, d) => s + valor(d), 0);
  const somaColunas = colunas.reduce((s, c) => s + somaColuna(c), 0);
  const total = somaColunas + manutencao;
  const confere = Math.abs(total - custoTotal) < 0.005;

  const semItem = (cols: Coluna[], colKey: string, desc: string) =>
    cols
      .map((c) => (c.key === colKey ? { ...c, itens: c.itens.filter((d) => d !== desc) } : c))
      .filter((c) => c.itens.length > 0 || c.grupo);

  async function separar(desc: string) {
    setOcupado(true);
    try {
      const { error } = await supabase.from("contas_por_complemento").insert({ descricao_contabil: desc });
      if (error) throw new Error(error.message);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: contasComplementoQ.queryKey }),
        queryClient.invalidateQueries({ queryKey: complementosQ.queryKey }),
        queryClient.invalidateQueries({ queryKey: ["analise-mes"] }),
      ]);
      const filhos = (queryClient.getQueryData(complementosQ.queryKey) ?? [])
        .filter((c) => c.descricao_contabil === desc)
        .map((c) => chaveItem(desc, c.complemento));
      // Se a conta já estava numa coluna, os complementos ficam nela até você movê-los.
      setColunas((cs) => cs.map((c) => (c.itens.includes(desc) ? { ...c, itens: [...c.itens.filter((d) => d !== desc), ...filhos], grupo: true } : c)));
      toast.success(`"${desc}" agora aparece separada por complemento.`);
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível separar a conta.");
    } finally {
      setOcupado(false);
    }
  }

  async function juntar(desc: string) {
    setOcupado(true);
    try {
      const { error } = await supabase.from("contas_por_complemento").delete().eq("descricao_contabil", desc);
      if (error) throw new Error(error.message);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: contasComplementoQ.queryKey }),
        queryClient.invalidateQueries({ queryKey: complementosQ.queryKey }),
        queryClient.invalidateQueries({ queryKey: ["analise-mes"] }),
      ]);
      // A conta inteira volta para a primeira coluna que tinha um dos complementos.
      setColunas((cs) => {
        let colocada = false;
        return cs
          .map((c) => {
            const tinha = c.itens.some((d) => separarItem(d).descricao === desc && separarItem(d).complemento != null);
            if (!tinha) return c;
            const itens = c.itens.filter((d) => separarItem(d).descricao !== desc || separarItem(d).complemento == null);
            if (!colocada && !itens.includes(desc)) {
              colocada = true;
              itens.push(desc);
            }
            return { ...c, itens };
          })
          .filter((c) => c.itens.length > 0 || c.grupo);
      });
      toast.success(`"${desc}" voltou a ser uma conta só.`);
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível juntar a conta.");
    } finally {
      setOcupado(false);
    }
  }

  const nomeNovaColuna = (item: string) => separarItem(item).complemento ?? item;

  function aoSoltar(e: DragEndEvent) {
    setArrastando(null);
    setSobre(null);
    const ativo = e.active.data.current as Arrastado | undefined;
    const alvo = e.over?.data.current as { tipo?: string; key?: string } | undefined;
    if (!ativo || !alvo) return;

    if (ativo.tipo === "disp") {
      if (alvo.tipo === "col") {
        setColunas((cs) => cs.map((c) => (c.key === alvo.key ? { ...c, itens: [...c.itens, ativo.desc], grupo: true } : c)));
      } else if (alvo.tipo === "area") {
        setColunas((cs) => [...cs, { key: novaKey(), nome: nomeNovaColuna(ativo.desc), itens: [ativo.desc], grupo: false }]);
      }
    } else if (ativo.tipo === "item") {
      if (alvo.tipo === "col" && alvo.key !== ativo.colKey) {
        setColunas((cs) =>
          semItem(cs, ativo.colKey, ativo.desc).map((c) =>
            c.key === alvo.key ? { ...c, itens: [...c.itens, ativo.desc], grupo: true } : c,
          ),
        );
      } else if (alvo.tipo === "area") {
        setColunas((cs) => [...semItem(cs, ativo.colKey, ativo.desc), { key: novaKey(), nome: nomeNovaColuna(ativo.desc), itens: [ativo.desc], grupo: false }]);
      } else if (alvo.tipo === "disponiveis") {
        setColunas((cs) => semItem(cs, ativo.colKey, ativo.desc));
      }
    } else if (ativo.tipo === "col") {
      if (alvo.tipo === "col" && alvo.key !== ativo.key) {
        setColunas((cs) => {
          const de = cs.findIndex((c) => c.key === ativo.key);
          const para = cs.findIndex((c) => c.key === alvo.key);
          return de < 0 || para < 0 ? cs : arrayMove(cs, de, para);
        });
      } else if (alvo.tipo === "disponiveis") {
        setColunas((cs) => cs.filter((c) => c.key !== ativo.key));
      }
    }
  }

  async function executar(acao: () => Promise<string | null | void>, sucesso: string) {
    setOcupado(true);
    try {
      const id = await acao();
      await queryClient.invalidateQueries({ queryKey: visoesQ.queryKey });
      toast.success(sucesso);
      if (id !== undefined) aoSalvar(id);
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível concluir.");
    } finally {
      setOcupado(false);
    }
  }

  async function gravar(id: string | null, nome: string, cols: { nome: string; itens: string[] }[]) {
    const { data, error } = await supabase.rpc("salvar_visao", {
      p_id: id as unknown as string,
      p_nome: nome,
      p_colunas: cols,
    });
    if (error) throw new Error(error.message);
    return data;
  }

  const paraSalvar = () => colunas.filter((c) => c.itens.length > 0).map((c) => ({ nome: c.nome.trim() || "Sem nome", itens: c.itens }));

  function confirmarSalvar() {
    if (!dialogo) return;
    const nome = dialogo.nome.trim();
    if (!nome) {
      toast.error("Informe um nome para a visão.");
      return;
    }
    const id = dialogo.comoNova ? null : (visao?.id ?? null);
    setDialogo(null);
    void executar(() => gravar(id, nome, paraSalvar()), `Visão "${nome}" salva.`);
  }

  return (
    <DndContext
      sensors={sensores}
      collisionDetection={colisao}
      onDragStart={(e) => setArrastando((e.active.data.current as Arrastado | undefined) ?? null)}
      onDragOver={(e) => setSobre(e.over ? String(e.over.id) : null)}
      onDragCancel={() => {
        setArrastando(null);
        setSobre(null);
      }}
      onDragEnd={aoSoltar}
    >
      <Cabecalho
        titulo="Configuração da visão"
        descricao="Arraste as despesas que quer ver como colunas. O que ficar à esquerda entra em Custo de Manutenção. Depois de salvar, o Painel de Custo passa a usar esta configuração."
      />
      <BarraFiltros analise={analise} campos={[]} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button disabled={ocupado} onClick={() => setDialogo({ comoNova: visao == null, nome: visao?.nome ?? "" })}>
          <Save className="size-4" />
          Salvar
        </Button>
        <Button variant="outline" disabled={ocupado} onClick={() => setDialogo({ comoNova: true, nome: "" })}>
          <Plus className="size-4" />
          Salvar como nova
        </Button>
        {visao ? (
          <>
            <Button
              variant="outline"
              disabled={ocupado}
              onClick={() => void executar(() => gravar(null, `${visao.nome} (cópia)`, visao.colunas), "Visão duplicada.")}
            >
              <Copy className="size-4" />
              Duplicar
            </Button>
            <Button
              variant="outline"
              disabled={ocupado || visao.padrao}
              onClick={() =>
                void executar(async () => {
                  const { error } = await supabase.rpc("definir_visao_padrao", { p_id: visao.id });
                  if (error) throw new Error(error.message);
                }, `"${visao.nome}" agora é a visão padrão.`)
              }
            >
              <Star className="size-4" />
              {visao.padrao ? "É a padrão" : "Definir como padrão"}
            </Button>
            <Button variant="outline" disabled={ocupado} onClick={() => setExcluindo(true)}>
              <Trash2 className="size-4" />
              Excluir
            </Button>
            <Button variant="ghost" onClick={aoNova}>
              Nova visão em branco
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={aoCancelarNova}>
            Cancelar nova visão
          </Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Disponiveis ativo={arrastando != null && arrastando.tipo !== "disp" && sobre === "disponiveis"}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">Despesas disponíveis</h2>
            <span className="text-xs text-muted-foreground">{fmtNum(livres.length)} despesas · maior valor primeiro</span>
          </div>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Buscar despesa" placeholder="Buscar despesa" className="pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Use <Split className="inline size-3" /> para separar uma conta pelo Complemento e mandar cada parte para uma coluna diferente.
          </p>
          <ul className="mt-3 max-h-[42rem] space-y-2 overflow-y-auto pr-1">
            {blocos.map((b) =>
              complementos.has(b.desc) ? (
                <li key={b.desc} aria-label={`${b.desc} por complemento`} className="rounded-md border border-dashed border-border bg-muted/40 p-2">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 px-1 pb-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium" title={b.desc}>{b.desc}</p>
                      <p className="text-xs text-muted-foreground">Separada por complemento</p>
                    </div>
                    <span className="text-sm font-medium tabular-nums">{fmtBRL(b.soma)}</span>
                    <Button size="sm" variant="ghost" disabled={ocupado} aria-label={`Juntar ${b.desc}`} title="Voltar a ser uma conta só" onClick={() => setJuntando(b.desc)}>
                      <Merge className="size-4" />
                    </Button>
                  </div>
                  <ul className="space-y-1">
                    {b.itens.map((d) => (
                      <li key={d}>
                        <CartaoDisponivel desc={d} valor={valor(d)} />
                      </li>
                    ))}
                  </ul>
                </li>
              ) : (
                <li key={b.desc}>
                  <CartaoDisponivel desc={b.desc} valor={valor(b.desc)} aoSeparar={ocupado ? undefined : () => void separar(b.desc)} />
                </li>
              ),
            )}
            {blocos.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">Nenhuma despesa disponível.</li>}
          </ul>
        </Disponiveis>

        <div className="space-y-4">
          <AreaVisao ativo={arrastando != null && arrastando.tipo !== "col" && sobre === "area"}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Minha Visão{visao ? ` — ${visao.nome}` : " — nova"}</h2>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setColunas((cs) => [...cs, { key: novaKey(), nome: "Novo grupo", itens: [], grupo: true }])}
              >
                <FolderPlus className="size-4" />
                Novo grupo
              </Button>
            </div>
            <SortableContext items={colunas.map((c) => `col:${c.key}`)} strategy={verticalListSortingStrategy}>
              <ol className="mt-3 space-y-2">
                {colunas.map((c, i) => (
                  <CartaoColuna
                    key={c.key}
                    coluna={c}
                    ordem={i + 1}
                    soma={somaColuna(c)}
                    valor={valor}
                    alvo={arrastando != null && arrastando.tipo !== "col" && sobre === `col:${c.key}`}
                    aoRenomear={(nome) => setColunas((cs) => cs.map((x) => (x.key === c.key ? { ...x, nome } : x)))}
                    aoRemover={() => setColunas((cs) => cs.filter((x) => x.key !== c.key))}
                    aoRemoverItem={(d) => setColunas((cs) => semItem(cs, c.key, d))}
                  />
                ))}
              </ol>
            </SortableContext>
            <p className="mt-3 rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
              Solte aqui para criar uma coluna. Solte sobre uma coluna para somar as despesas em um grupo.
            </p>
          </AreaVisao>

          <section className="rounded-lg border border-manutencao-border bg-manutencao p-4 text-manutencao-foreground" aria-label={MANUTENCAO}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
              <h2 className="text-base font-semibold">{MANUTENCAO}</h2>
              <span className="font-display text-lg font-semibold tabular-nums">{fmtBRL(manutencao)}</span>
            </div>
            <p className="mt-1 text-xs">Coluna fixa: soma de tudo o que ficou em "Despesas disponíveis".</p>
            <Collapsible>
              <CollapsibleTrigger className="mt-2 inline-flex items-center gap-1 text-xs font-medium underline-offset-4 hover:underline">
                <ChevronDown className="size-3" />
                Ver as {fmtNum(livres.length)} despesas somadas
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="mt-2 grid gap-x-4 gap-y-0.5 text-xs sm:grid-cols-2">
                  {livres.map((d) => (
                    <li key={d} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                      <span className="truncate" title={d}>{d}</span>
                      <span className="tabular-nums">{fmtBRL(valor(d))}</span>
                    </li>
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          </section>

          <footer className="rounded-lg border border-border bg-card p-4 shadow-card">
            <dl className="space-y-1 text-sm">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                <dt className="text-muted-foreground">Soma das colunas</dt>
                <dd className="tabular-nums">{fmtBRL(somaColunas)}</dd>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                <dt className="text-muted-foreground">{MANUTENCAO}</dt>
                <dd className="tabular-nums">{fmtBRL(manutencao)}</dd>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-t border-border pt-2 text-base font-semibold">
                <dt>Custo Total ({competencia})</dt>
                <dd className="tabular-nums">{fmtBRL(total)}</dd>
              </div>
            </dl>
            {confere ? (
              <p role="status" className="mt-3 flex items-center gap-2 text-sm font-medium text-success">
                <Check className="size-4" />✔ confere com o custo total
              </p>
            ) : (
              <p role="alert" className="mt-3 flex items-center gap-2 text-sm font-medium text-destructive">
                <AlertTriangle className="size-4" />
                Diferença de {fmtBRL(total - custoTotal)} em relação ao custo total ({fmtBRL(custoTotal)})
              </p>
            )}
          </footer>
        </div>
      </div>

      <DragOverlay>
        {arrastando && (
          <div className="rounded-md border border-primary bg-card px-3 py-2 text-sm font-medium shadow-lg">
            {arrastando.tipo === "col" ? (colunas.find((c) => c.key === arrastando.key)?.nome ?? "Coluna") : <RotuloItem item={arrastando.desc} />}
          </div>
        )}
      </DragOverlay>

      <Dialog open={dialogo != null} onOpenChange={(aberto) => !aberto && setDialogo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogo?.comoNova ? "Salvar como nova visão" : "Salvar visão"}</DialogTitle>
            <DialogDescription>A visão vale para qualquer competência: o vínculo é pelo nome da despesa.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="nome-visao">Nome da visão</Label>
            <Input
              id="nome-visao"
              autoFocus
              placeholder="Ex.: Operacional"
              value={dialogo?.nome ?? ""}
              onChange={(e) => setDialogo((d) => (d ? { ...d, nome: e.target.value } : d))}
              onKeyDown={(e) => e.key === "Enter" && confirmarSalvar()}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogo(null)}>
              Cancelar
            </Button>
            <Button onClick={confirmarSalvar}>Salvar visão</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={juntando != null} onOpenChange={(aberto) => !aberto && setJuntando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Juntar "{juntando}" de novo?</AlertDialogTitle>
            <AlertDialogDescription>
              A conta volta a ser um item só. Em outras visões salvas que usam os complementos dela, esses valores passam a entrar em Custo de Manutenção.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (juntando) void juntar(juntando);
                setJuntando(null);
              }}
            >
              Juntar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={excluindo} onOpenChange={setExcluindo}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir a visão "{visao?.nome}"?</AlertDialogTitle>
            <AlertDialogDescription>As colunas desta visão serão apagadas. Os dados importados não mudam.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!visao) return;
                void executar(async () => {
                  const { error } = await supabase.from("visoes").delete().eq("id", visao.id);
                  if (error) throw new Error(error.message);
                  return null;
                }, "Visão excluída.");
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DndContext>
  );
}

function Disponiveis({ ativo, children }: { ativo: boolean; children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id: "disponiveis", data: { tipo: "disponiveis" } });
  return (
    <section ref={setNodeRef} aria-label="Despesas disponíveis" className={cn("rounded-lg border border-border bg-card p-4 shadow-card transition-colors", ativo && "border-primary bg-accent")}>
      {children}
    </section>
  );
}

function AreaVisao({ ativo, children }: { ativo: boolean; children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id: "area", data: { tipo: "area" } });
  return (
    <section ref={setNodeRef} aria-label="Minha Visão" className={cn("rounded-lg border border-border bg-card p-4 shadow-card transition-colors", ativo && "border-primary bg-accent")}>
      {children}
    </section>
  );
}

/** Linha de apoio de uma coluna com um item só: a conta, e o complemento quando o nome não é ele. */
function subtitulo(nome: string, item: string) {
  const { descricao, complemento } = separarItem(item);
  if (complemento == null) return item;
  return nome === complemento ? descricao : `${descricao} · ${complemento}`;
}

/** Nome de um item da visão; o de um complemento mostra a conta embaixo, em letra menor. */
function RotuloItem({ item }: { item: string }) {
  const { descricao, complemento } = separarItem(item);
  if (complemento == null) return <span className="block truncate" title={item}>{item}</span>;
  return (
    <span className="block min-w-0" title={item}>
      <span className="block truncate">{complemento}</span>
      <span className="block truncate text-[0.7rem] text-muted-foreground">{descricao}</span>
    </span>
  );
}

function CartaoDisponivel({ desc, valor, aoSeparar }: { desc: string; valor: number; aoSeparar?: (() => void) | undefined }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `disp:${desc}`, data: { tipo: "disp", desc } });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={cn(
        "grid cursor-grab touch-manipulation select-none grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm hover:border-primary",
        isDragging && "opacity-40",
      )}
    >
      <GripVertical className="size-4 text-muted-foreground" />
      <RotuloItem item={desc} />
      <span className={cn("tabular-nums", valor === 0 ? "text-muted-foreground" : "font-medium")}>{fmtBRL(valor)}</span>
      {separarItem(desc).complemento == null ? (
        <button
          type="button"
          aria-label={`Separar ${desc} por complemento`}
          title="Separar por complemento"
          disabled={!aoSeparar}
          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={aoSeparar}
        >
          <Split className="size-4" />
        </button>
      ) : (
        <span />
      )}
    </div>
  );
}

function ItemGrupo({ colKey, desc, valor, aoRemover }: { colKey: string; desc: string; valor: number; aoRemover: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `item:${colKey}:${desc}`, data: { tipo: "item", colKey, desc } });
  return (
    <li
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={cn("grid cursor-grab touch-manipulation select-none grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded border border-border bg-background px-2 py-1 text-xs", isDragging && "opacity-40")}
    >
      <RotuloItem item={desc} />
      <span className="tabular-nums">{fmtBRL(valor)}</span>
      <button type="button" aria-label={`Devolver ${desc}`} className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" onPointerDown={(e) => e.stopPropagation()} onClick={aoRemover}>
        <X className="size-3" />
      </button>
    </li>
  );
}

function CartaoColuna({
  coluna,
  ordem,
  soma,
  valor,
  alvo,
  aoRenomear,
  aoRemover,
  aoRemoverItem,
}: {
  coluna: Coluna;
  ordem: number;
  soma: number;
  valor: (d: string) => number;
  alvo: boolean;
  aoRenomear: (nome: string) => void;
  aoRemover: () => void;
  aoRemoverItem: (d: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `col:${coluna.key}`, data: { tipo: "col", key: coluna.key } });
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState(coluna.nome);
  const unico = coluna.itens.length === 1 && !coluna.grupo;

  const confirmar = () => {
    setEditando(false);
    if (rascunho.trim()) aoRenomear(rascunho.trim());
    else setRascunho(coluna.nome);
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("rounded-md border border-border bg-background p-3", isDragging && "opacity-40", alvo && "border-primary ring-2 ring-ring")}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2">
        <button type="button" aria-label={`Reordenar coluna ${coluna.nome}`} className="cursor-grab touch-none rounded p-1 text-muted-foreground hover:bg-muted" {...attributes} {...listeners}>
          <GripVertical className="size-4" />
        </button>
        <div className="min-w-0">
          {editando ? (
            <Input
              aria-label="Nome da coluna"
              autoFocus
              className="h-8"
              value={rascunho}
              onChange={(e) => setRascunho(e.target.value)}
              onBlur={confirmar}
              onKeyDown={(e) => {
                if (e.key === "Enter") confirmar();
                if (e.key === "Escape") {
                  setRascunho(coluna.nome);
                  setEditando(false);
                }
              }}
            />
          ) : (
            <button
              type="button"
              title="Clique para renomear"
              className="block max-w-full truncate text-left text-sm font-semibold hover:underline"
              onClick={() => {
                setRascunho(coluna.nome);
                setEditando(true);
              }}
            >
              <span className="mr-2 text-xs font-normal text-muted-foreground tabular-nums">{ordem}.</span>
              {coluna.nome}
            </button>
          )}
          {unico && coluna.nome !== coluna.itens[0] && <p className="truncate text-xs text-muted-foreground" title={coluna.itens[0]}>{subtitulo(coluna.nome, coluna.itens[0] ?? "")}</p>}
        </div>
        <span className="text-sm font-semibold tabular-nums">{fmtBRL(soma)}</span>
        <button type="button" aria-label={`Remover coluna ${coluna.nome}`} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" onClick={aoRemover}>
          <X className="size-4" />
        </button>
      </div>
      {!unico && (
        <ul className="mt-2 space-y-1 pl-8">
          {coluna.itens.map((d) => (
            <ItemGrupo key={d} colKey={coluna.key} desc={d} valor={valor(d)} aoRemover={() => aoRemoverItem(d)} />
          ))}
          {coluna.itens.length === 0 && <li className="text-xs text-muted-foreground">Grupo vazio: solte despesas aqui.</li>}
        </ul>
      )}
    </li>
  );
}
