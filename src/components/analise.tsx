import { Link } from "@tanstack/react-router";
import { FileSpreadsheet } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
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

/** Filtros globais das páginas de análise. */
export function BarraFiltros({ analise, campos }: { analise: Analise; campos?: ("col" | "tipo" | "un")[] }) {
  const { alterar } = useFiltros();
  const mostra = campos ?? ["col", "tipo", "un"];
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 rounded-lg border border-border bg-secondary/60 p-3 md:grid-cols-3 xl:grid-cols-5">
      <Filtro
        rotulo="Competência"
        valor={analise.competencia?.id ?? null}
        opcoes={analise.competencias.map((c) => ({ valor: c.id, rotulo: fmtCompetencia(c) }))}
        aoMudar={(v) => alterar({ comp: v })}
      />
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
    <section className={cn("rounded-lg border border-border bg-card p-4 shadow-card sm:p-5", className)}>
      <h2 className="text-base font-semibold">{titulo}</h2>
      {descricao && <p className="mt-0.5 text-xs text-muted-foreground">{descricao}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}
