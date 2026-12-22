import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, ArrowDown, ArrowUp, Download, Search } from "lucide-react";
import { z } from "zod";

import { BarraFiltros, Cabecalho, Painel, SemDados } from "@/components/analise";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { MANUTENCAO, PENDENTE_CLASSIFICACAO, acimaDaMedia, mediasPorTipo, porTipo, totalizar, type MaquinaLinha, type Totais } from "@/lib/calc";
import { fmtBRL, fmtCompetencia, fmtNum, fmtQtd, rotuloUnidade } from "@/lib/format";
import { baixarExcel } from "@/lib/planilha";
import { useAnalise } from "@/lib/use-analise";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_painel/maquinas/")({
  validateSearch: z.object({
    q: z.string().optional(),
    ord: z.string().optional(),
    dir: z.string().optional(),
    pag: z.number().optional(),
  }),
  component: Maquinas,
  head: () => ({
    meta: [
      { title: "Máquinas — Análise de Mecanizado" },
      { name: "description", content: "Custo total, custo por km ou hora e consumo de cada máquina." },
      { property: "og:title", content: "Máquinas — Análise de Mecanizado" },
      { property: "og:description", content: "Custo total, custo por km ou hora e consumo de cada máquina." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

const POR_PAGINA = 25;

/** "Tipo" aqui é a categoria do cadastro, igual ao Painel de Custo, não o tipo da planilha de km/horas. */
const tipoDe = (l: MaquinaLinha) => l.categoria;

const fmtConsumo = (l: Pick<MaquinaLinha, "consumo" | "unidade">) =>
  l.consumo == null ? "—" : `${fmtNum(l.consumo, 2)} ${l.unidade === "KM" ? "km/L" : "L/h"}`;

function valorOrdem(l: MaquinaLinha, chave: string): string | number | null {
  if (chave.startsWith("c")) {
    const i = Number(chave.slice(1));
    if (Number.isInteger(i)) return l.colunas[i] ?? 0;
  }
  switch (chave) {
    case "codigo":
      return Number(l.codigo) || 0;
    case "maquina":
      return l.maquina;
    case "tipo":
      return tipoDe(l);
    case "unidade":
      return l.unidade ?? "";
    case "quantidade":
      return l.quantidade;
    case "manutencao":
      return l.manutencao;
    case "porUnidade":
      return l.porUnidade;
    case "consumo":
      return l.consumo;
    default:
      return l.total;
  }
}

function Maquinas() {
  const a = useAnalise({ acumularMeses: true });
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();

  if (!a.competencia) {
    return (
      <>
        <Cabecalho titulo="Máquinas" />
        <SemDados />
      </>
    );
  }

  const n = a.colunas.length;
  const ordem = busca.ord ?? "total";
  const desc = (busca.dir ?? "desc") === "desc";
  const termo = (busca.q ?? "").trim().toLowerCase();
  const medias = mediasPorTipo(a.linhas, tipoDe);

  const buscar = (l: MaquinaLinha) =>
    !termo || l.maquina.toLowerCase().includes(termo) || l.codigo.includes(termo) || l.codigoOriginal.toLowerCase().includes(termo) ||
    (l.responsavel ?? "").toLowerCase().includes(termo);
  const filtradas = a.linhas.filter(buscar);
  const comparar = (x: MaquinaLinha, y: MaquinaLinha) => {
    const vx = valorOrdem(x, ordem);
    const vy = valorOrdem(y, ordem);
    if (vx == null && vy == null) return 0;
    if (vx == null) return 1;
    if (vy == null) return -1;
    const c = typeof vx === "string" || typeof vy === "string" ? String(vx).localeCompare(String(vy), "pt-BR") : vx - vy;
    return desc ? -c : c;
  };
  const ordenadas = [...filtradas].sort(comparar);
  const variosMeses = a.competenciasSelecionadas.length > 1;
  const nMeses = a.competenciasSelecionadas.length;
  const maisAntiga = a.competenciasSelecionadas[nMeses - 1];
  const maisRecente = a.competenciasSelecionadas[0];
  const rotuloPeriodo =
    nMeses > 3 && maisAntiga && maisRecente
      ? `${nMeses} meses acumulados (${fmtCompetencia(maisAntiga)} a ${fmtCompetencia(maisRecente)})`
      : `Competência ${a.rotuloCompetencia}`;
  const paginas = Math.max(1, Math.ceil(ordenadas.length / POR_PAGINA));
  const pagina = Math.min(Math.max(1, busca.pag ?? 1), paginas);
  const visiveis = ordenadas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  const ordenarPor = (chave: string) =>
    void navigate({
      search: (s) => ({ ...s, ord: chave, dir: ordem === chave && desc ? "asc" : "desc", pag: 1 }),
      replace: true,
    });

  const grupos = porTipo(filtradas, n, tipoDe);
  const blocos = (["HORA", "KM", null] as const)
    .map((u) => ({
      unidade: u,
      tipos: grupos.filter((g) => g.unidade === u),
      total: totalizar(
        filtradas.filter((l) => l.unidade === u),
        n,
      ),
    }))
    .filter((b) => b.tipos.length > 0);
  const geral = totalizar(filtradas, n);

  function exportar() {
    const cab = ["Código", "Máquina", "Tipo", "Unidade", "Horas/Km", ...a.nomesColunas, MANUTENCAO, "Custo Total", "R$/unidade", "Consumo", "Unid. consumo", "Motorista/Responsável"];
    const linha = (l: MaquinaLinha) => [
      l.codigoOriginal,
      l.maquina,
      tipoDe(l),
      l.unidade ?? "",
      l.quantidade,
      ...l.colunas,
      l.manutencao,
      l.total,
      l.porUnidade,
      l.consumo,
      l.consumo == null ? "" : l.unidade === "KM" ? "km/L" : "L/h",
      l.responsavel ?? "",
    ];
    const sub = (rotulo: string, unidade: string, t: Totais, comQtd: boolean) => [
      rotulo,
      unidade,
      t.n,
      comQtd ? t.quantidade : null,
      ...t.colunas,
      t.manutencao,
      t.total,
      comQtd ? t.porUnidade : null,
    ];
    // Competências em ordem cronológica, para o nome do arquivo e a aba mês a mês.
    const cronologico = [...a.competenciasSelecionadas].sort((x, y) => x.ano - y.ano || x.mes - y.mes);
    const nomeMes = (c: { ano: number; mes: number }) => fmtCompetencia(c).replace("/", "-");
    const primeiro = cronologico[0];
    const ultimo = cronologico[cronologico.length - 1];
    const periodo = !primeiro || !ultimo
      ? "sem-competencia"
      : cronologico.length === 1
        ? nomeMes(primeiro)
        : `${nomeMes(primeiro)}_a_${nomeMes(ultimo)}_${cronologico.length}-meses`;
    const ordemMes = new Map(cronologico.map((c, i) => [c.id, i]));
    const porMes = variosMeses
      ? a
          .linhasPorMes()
          .sort((x, y) => (ordemMes.get(x.competencia.id) ?? 0) - (ordemMes.get(y.competencia.id) ?? 0))
          .flatMap((m) => m.linhas.filter(buscar).sort(comparar).map((l) => [fmtCompetencia(m.competencia), ...linha(l)]))
      : [];
    baixarExcel(`maquinas-${periodo}.xlsx`, [
      {
        nome: variosMeses ? "Máquinas (acumulado)" : "Máquinas",
        linhas: [...(variosMeses ? [[`Competências: ${cronologico.map(fmtCompetencia).join(", ")}`], []] : []), cab, ...ordenadas.map(linha)],
      },
      ...(variosMeses ? [{ nome: "Máquinas por mês", linhas: [["Competência", ...cab], ...porMes] }] : []),
      {
        nome: "Subtotais",
        linhas: [
          ["Tipo", "Unidade", "Máquinas", "Horas/Km", ...a.nomesColunas, MANUTENCAO, "Custo Total", "R$/unidade"],
          ...blocos.flatMap((b) => [
            ...b.tipos.map((g) => sub(g.tipo, b.unidade ?? "", g, b.unidade != null)),
            sub(`Total ${b.unidade ?? "sem km/horas"}`, b.unidade ?? "", b.total, b.unidade != null),
          ]),
          sub("Total geral (somente R$)", "", geral, false),
        ],
      },
    ]);
  }

  const Th = ({ chave, children, numero }: { chave: string; children: string; numero?: boolean }) => (
    <TableHead className={cn("whitespace-nowrap", numero && "text-right")} aria-sort={ordem === chave ? (desc ? "descending" : "ascending") : "none"}>
      <button type="button" onClick={() => ordenarPor(chave)} className={cn("inline-flex items-center gap-1 hover:text-foreground", ordem === chave && "text-foreground")}>
        {children}
        {ordem === chave && (desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
      </button>
    </TableHead>
  );

  return (
    <>
      <Cabecalho
        titulo="Máquinas"
        descricao={`${rotuloPeriodo} · visão ${a.visao?.nome ?? "—"} · ${fmtNum(filtradas.length)} máquinas`}
        acoes={
          <Button variant="outline" onClick={exportar}>
            <Download className="size-4" />
            Exportar Excel
          </Button>
        }
      />
      {/* O tipo da planilha só aparece se já veio filtrado num link antigo, para poder ser limpo. */}
      <BarraFiltros analise={a} variosMeses campos={a.filtroTipo ? ["col", "tipo", "cat", "un"] : ["col", "cat", "un"]} />

      <div className="relative mb-3 max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="Buscar por código, nome ou responsável"
          placeholder="Buscar por código, nome ou responsável"
          className="bg-card pl-9"
          value={busca.q ?? ""}
          onChange={(e) => {
            const q = e.target.value;
            void navigate({ search: (s) => ({ ...s, q: q === "" ? undefined : q, pag: 1 }), replace: true });
          }}
        />
      </div>

      <div className="rounded-lg border border-border bg-card shadow-card">
        <Table>
          <TableHeader>
            <TableRow>
              <Th chave="codigo">Código</Th>
              <Th chave="maquina">Máquina</Th>
              <Th chave="tipo">Tipo</Th>
              <Th chave="unidade">Unidade</Th>
              <Th chave="quantidade" numero>Horas/Km</Th>
              {a.nomesColunas.map((nome, i) => (
                <Th key={nome + i} chave={`c${i}`} numero>
                  {nome}
                </Th>
              ))}
              <Th chave="manutencao" numero>{MANUTENCAO}</Th>
              <Th chave="total" numero>Custo Total</Th>
              <Th chave="porUnidade" numero>R$/unidade</Th>
              <Th chave="consumo" numero>Consumo</Th>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visiveis.length === 0 && (
              <TableRow>
                <TableCell colSpan={9 + n} className="py-10 text-center text-muted-foreground">
                  Nenhuma máquina encontrada com esses filtros.
                </TableCell>
              </TableRow>
            )}
            {visiveis.map((l) => {
              const alto = acimaDaMedia(l, medias, tipoDe);
              return (
                <TableRow
                  key={l.codigo}
                  className="cursor-pointer"
                  onClick={() => void navigate({ to: "/maquinas/$codigo", params: { codigo: l.codigo }, search: (s) => s })}
                >
                  <TableCell className="font-medium tabular-nums">{l.codigoOriginal}</TableCell>
                  <TableCell className="max-w-48" title={l.maquina}>
                    <span className="block truncate">{l.maquina}</span>
                    {l.responsavel && <span className="block truncate text-[11px] text-muted-foreground">Resp.: {l.responsavel}</span>}
                  </TableCell>
                  <TableCell className={cn("whitespace-nowrap", tipoDe(l) === PENDENTE_CLASSIFICACAO && "font-medium text-destructive")}>{tipoDe(l)}</TableCell>
                  <TableCell>{l.unidade ?? "—"}</TableCell>
                  <TableCell className="num">{fmtQtd(l.quantidade)}</TableCell>
                  {l.colunas.map((v, i) => (
                    <TableCell key={i} className="num">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span>{fmtBRL(v)}</span>
                        </TooltipTrigger>
                        <TooltipContent>
                          {a.nomesColunas[i]}:{" "}
                          {l.quantidade != null && l.quantidade > 0
                            ? `${fmtBRL(v / l.quantidade)}/${rotuloUnidade(l.unidade)}`
                            : "sem km ou horas"}
                        </TooltipContent>
                      </Tooltip>
                    </TableCell>
                  ))}
                  <TableCell className="num">{fmtBRL(l.manutencao)}</TableCell>
                  <TableCell className="num font-semibold">{fmtBRL(l.total)}</TableCell>
                  <TableCell className={cn("num", alto && "font-semibold text-destructive")} title={alto ? "Acima de 1,5x a média do Tipo" : undefined}>
                    {l.porUnidade == null ? (
                      <span className="inline-flex items-center gap-1 text-warning-foreground" title="Sem km ou horas para calcular">
                        <AlertTriangle className="size-3.5 text-warning" aria-label="Sem km ou horas" />—
                      </span>
                    ) : (
                      `${fmtBRL(l.porUnidade)}/${rotuloUnidade(l.unidade)}`
                    )}
                  </TableCell>
                  <TableCell className="num">{fmtConsumo(l)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-sm text-muted-foreground">
          <span>
            Página {pagina} de {paginas} · {fmtNum(ordenadas.length)} máquinas
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={pagina <= 1} onClick={() => void navigate({ search: (s) => ({ ...s, pag: pagina - 1 }), replace: true })}>
              Anterior
            </Button>
            <Button variant="outline" size="sm" disabled={pagina >= paginas} onClick={() => void navigate({ search: (s) => ({ ...s, pag: pagina + 1 }), replace: true })}>
              Próxima
            </Button>
          </div>
        </div>
      </div>

      <Painel titulo="Subtotais por Tipo" descricao="Horas e km nunca são somados juntos: cada unidade tem o seu total" className="mt-6">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tipo</TableHead>
              <TableHead>Unidade</TableHead>
              <TableHead className="text-right">Máquinas</TableHead>
              <TableHead className="text-right">Horas/Km</TableHead>
              {a.nomesColunas.map((nome, i) => (
                <TableHead key={nome + i} className="text-right whitespace-nowrap">
                  {nome}
                </TableHead>
              ))}
              <TableHead className="text-right whitespace-nowrap">{MANUTENCAO}</TableHead>
              <TableHead className="text-right">Custo Total</TableHead>
              <TableHead className="text-right">R$/unidade</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {blocos.flatMap((b) => [
              ...b.tipos.map((g) => <LinhaTotal key={`${b.unidade}-${g.tipo}`} rotulo={g.tipo} unidade={b.unidade} t={g} />),
              <LinhaTotal key={`total-${b.unidade}`} rotulo={b.unidade ? `Total ${b.unidade}` : "Total sem km/horas"} unidade={b.unidade} t={b.total} forte />,
            ])}
            <LinhaTotal rotulo="Total geral (somente R$)" unidade={null} t={geral} forte semQtd />
          </TableBody>
        </Table>
      </Painel>
    </>
  );
}

function LinhaTotal({
  rotulo,
  unidade,
  t,
  forte,
  semQtd,
}: {
  rotulo: string;
  unidade: "HORA" | "KM" | null;
  t: Totais;
  forte?: boolean;
  semQtd?: boolean;
}) {
  const comQtd = unidade != null && !semQtd;
  return (
    <TableRow className={cn(forte && "bg-secondary/70 font-semibold")}>
      <TableCell className="whitespace-nowrap">{rotulo}</TableCell>
      <TableCell>{semQtd ? "—" : (unidade ?? "—")}</TableCell>
      <TableCell className="num">{fmtNum(t.n)}</TableCell>
      <TableCell className="num">{comQtd ? fmtQtd(t.quantidade) : "—"}</TableCell>
      {t.colunas.map((v, i) => (
        <TableCell key={i} className="num">
          {fmtBRL(v)}
        </TableCell>
      ))}
      <TableCell className="num">{fmtBRL(t.manutencao)}</TableCell>
      <TableCell className="num">{fmtBRL(t.total)}</TableCell>
      <TableCell className="num">{comQtd && t.porUnidade != null ? `${fmtBRL(t.porUnidade)}/${rotuloUnidade(unidade)}` : "—"}</TableCell>
    </TableRow>
  );
}
