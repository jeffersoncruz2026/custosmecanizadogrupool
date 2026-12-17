import { Link } from "@tanstack/react-router";
import { ChevronsUpDown, FileSpreadsheet } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ambienteEditorAtual } from "@/lib/ambiente";
import { useFiltros } from "@/lib/filtros";
import { fmtCompetencia } from "@/lib/format";
import type { Analise } from "@/lib/use-analise";
import { cn } from "@/lib/utils";

const CORES = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
  "var(--chart-8)",
];
export const corSerie = (i: number) => CORES[i % CORES.length] ?? "var(--chart-1)";
export const COR_MANUTENCAO = "var(--chart-manutencao)";

export function Cabecalho({ titulo, descricao, acoes }: { titulo: string; descricao?: string; acoes?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold sm:text-3xl">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm text-muted-foreground">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </header>
  );
}

const TODOS = "__todos__";

function Filtro({
  rotulo,
  valor,
  opcoes,
  aoMudar,
  todos,
}: {
  rotulo: string;
  valor: string | null;
  opcoes: { valor: string; rotulo: string }[];
  aoMudar: (v: string | null) => void;
  todos?: string;
}) {
  return (
    <label className="grid min-w-0 gap-1 text-xs font-medium text-muted-foreground">
      {rotulo}
      <Select value={valor ?? (todos ? TODOS : "")} onValueChange={(v) => aoMudar(v === TODOS ? null : v)}>
        <SelectTrigger aria-label={rotulo} className="bg-card text-foreground">
          <SelectValue placeholder="—" />
        </SelectTrigger>
        <SelectContent>
          {todos && <SelectItem value={TODOS}>{todos}</SelectItem>}
          {opcoes.map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.rotulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}

/** Competência com vários meses marcados; o primeiro vai em `comp` e a lista em `comps`. */
function FiltroMeses({ analise }: { analise: Analise }) {
  const { alterar } = useFiltros();
  const selecionadas = analise.competenciasSelecionadas.map((c) => c.id);
  const mudar = (ids: string[]) => {
    // Mantém a ordem da lista de competências (mais recente primeiro).
    const ordenados = analise.competencias.filter((c) => ids.includes(c.id)).map((c) => c.id);
    alterar({ comp: ordenados[0] ?? null, comps: ordenados.length > 1 ? ordenados.join(",") : null });
  };
  const alternar = (id: string) => {
    const marcado = selecionadas.includes(id);
    if (marcado && selecionadas.length === 1) return;
    mudar(marcado ? selecionadas.filter((item) => item !== id) : [...selecionadas, id]);
  };
  const rotulo =
    selecionadas.length === 1 && analise.competenciasSelecionadas[0]
      ? fmtCompetencia(analise.competenciasSelecionadas[0])
      : `${selecionadas.length} meses selecionados`;
  return (
    <div className="grid min-w-0 gap-1 text-xs font-medium text-muted-foreground">
      Competência
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Competência"
          className="flex h-9 min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-card px-3 text-left text-sm text-foreground shadow-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span className="truncate">{rotulo}</span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 w-56 overflow-y-auto">
          <DropdownMenuLabel>Marque um ou mais meses</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => mudar(analise.competencias.map((c) => c.id))}>Selecionar todos os meses</DropdownMenuItem>
          <DropdownMenuSeparator />
          {analise.competencias.map((c) => {
            const marcado = selecionadas.includes(c.id);
            return (
              <DropdownMenuCheckboxItem
                key={c.id}
                checked={marcado}
                disabled={marcado && selecionadas.length === 1}
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={() => alternar(c.id)}
              >
                {fmtCompetencia(c)}
              </DropdownMenuCheckboxItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** Filtros globais das páginas de análise. Com `variosMeses`, a competência aceita vários meses (use `useAnalise({ acumularMeses: true })`). */
export function BarraFiltros({
  analise,
  campos,
  variosMeses,
}: {
  analise: Analise;
  /** "cat" mostra o filtro de categoria do cadastro com o rótulo "Tipo". */
  campos?: ("col" | "tipo" | "cat" | "un")[];
  variosMeses?: boolean;
}) {
  const { alterar } = useFiltros();
  const mostra = campos ?? ["col", "tipo", "un"];
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 rounded-lg border border-border bg-secondary/60 p-3 md:grid-cols-3 xl:grid-cols-5">
      {variosMeses ? (
        <FiltroMeses analise={analise} />
      ) : (
        <Filtro
          rotulo="Competência"
          valor={analise.competencia?.id ?? null}
          opcoes={analise.competencias.map((c) => ({ valor: c.id, rotulo: fmtCompetencia(c) }))}
          aoMudar={(v) => alterar({ comp: v, comps: null })}
        />
      )}
      <Filtro
        rotulo="Visão"
        valor={analise.visao?.id ?? null}
        opcoes={analise.visoes.map((v) => ({ valor: v.id, rotulo: v.padrao ? `${v.nome} (padrão)` : v.nome }))}
        aoMudar={(v) => alterar({ visao: v })}
      />
      {mostra.includes("col") && (
        <Filtro
          rotulo="Coligada"
          todos="Todas"
          valor={analise.filtroColigada}
          opcoes={analise.coligadas.map((c) => ({ valor: c, rotulo: c }))}
          aoMudar={(v) => alterar({ col: v })}
        />
      )}
      {mostra.includes("tipo") && (
        <Filtro
          rotulo="Tipo"
          todos="Todos"
          valor={analise.filtroTipo}
          opcoes={analise.tipos.map((t) => ({ valor: t, rotulo: t }))}
          aoMudar={(v) => alterar({ tipo: v })}
        />
      )}
      {mostra.includes("cat") && (
        <Filtro
          rotulo="Tipo"
          todos="Todos"
          valor={analise.filtroCategoria}
          opcoes={analise.categorias.map((c) => ({ valor: c, rotulo: c }))}
          aoMudar={(v) => alterar({ cat: v, tipo: null })}
        />
      )}
      {mostra.includes("un") && (
        <Filtro
          rotulo="Unidade"
          todos="Todas"
          valor={analise.filtroUnidade}
          opcoes={[
            { valor: "HORA", rotulo: "HORA" },
            { valor: "KM", rotulo: "KM" },
          ]}
          aoMudar={(v) => alterar({ un: v })}
        />
      )}
    </div>
  );
}

export function SemDados() {
  return (
    <div className="rounded-lg border border-dashed border-border bg-card p-10 text-center">
      <FileSpreadsheet className="mx-auto size-10 text-muted-foreground" />
      <h2 className="mt-4 text-lg font-semibold">Nenhuma competência importada</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        Importe as planilhas de CUSTOS e de KM RODADO/HORAS do mês para começar a análise.
      </p>
      {ambienteEditorAtual() && (
        <Button asChild className="mt-5">
          <Link to="/importar">Importar planilhas</Link>
        </Button>
      )}
    </div>
  );
}

export function Indicador({
  rotulo,
  valor,
  detalhe,
  destaque,
}: {
  rotulo: string;
  valor: string;
  detalhe?: string | undefined;
  destaque?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-card p-4 shadow-card",
        destaque && "border-primary bg-primary text-primary-foreground",
      )}
    >
      <p className={cn("text-xs font-medium tracking-wide uppercase", destaque ? "text-primary-foreground/75" : "text-muted-foreground")}>
        {rotulo}
      </p>
      <p className="mt-2 font-display text-xl font-semibold whitespace-nowrap tabular-nums 2xl:text-2xl">{valor}</p>
      {detalhe && (
        <p className={cn("mt-1 text-xs", destaque ? "text-primary-foreground/75" : "text-muted-foreground")}>{detalhe}</p>
      )}
    </div>
  );
}

export function Painel({ titulo, descricao, children, className }: { titulo: string; descricao?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-lg border border-border bg-card p-4 shadow-card sm:p-5", className)}>
      <h2 className="text-base font-semibold">{titulo}</h2>
      {descricao && <p className="mt-0.5 text-xs text-muted-foreground">{descricao}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}
