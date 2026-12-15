import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Cabecalho, Painel } from "@/components/analise";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { protegerAdministracao } from "@/lib/administrador";
import { competenciasQ, mapaQ } from "@/lib/data";
import { MESES, fmtBRL, fmtNum } from "@/lib/format";
import { parseCustos, parseKm, type PreviaCustos, type PreviaKm } from "@/lib/parse";
import { lerPlanilha } from "@/lib/planilha";

export const Route = createFileRoute("/_painel/importar")({
  beforeLoad: protegerAdministracao,
  component: Importar,
  head: () => ({
    meta: [
      { title: "Importar — Análise de Mecanizado" },
      { name: "description", content: "Importe as planilhas de custos e de km rodado/horas do mês." },
      { property: "og:title", content: "Importar — Análise de Mecanizado" },
      { property: "og:description", content: "Importe as planilhas de custos e de km rodado/horas do mês." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

const LOTE = 500;

function Importar() {
  const queryClient = useQueryClient();
  const { data: competencias } = useSuspenseQuery(competenciasQ);
  const { data: mapa } = useSuspenseQuery(mapaQ);

  const [periodo, setPeriodo] = useState(() => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 1);
    return { ano: d.getFullYear(), mes: d.getMonth() + 1 };
  });
  const [custos, setCustos] = useState<PreviaCustos | null>(null);
  const [km, setKm] = useState<PreviaKm | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [progresso, setProgresso] = useState<number | null>(null);
  const [concluida, setConcluida] = useState<string | null>(null);

  const existente = competencias.find((c) => c.ano === periodo.ano && c.mes === periodo.mes);
  const rotulo = `${String(periodo.mes).padStart(2, "0")}/${periodo.ano}`;
  const pronto = custos != null && km != null && !custos.erro && !km.erro && custos.linhas.length > 0 && km.linhas.length > 0;

  async function ler<T>(arquivo: File | undefined, interpretar: (linhas: unknown[][]) => T, guardar: (p: T | null) => void) {
    setConcluida(null);
    if (!arquivo) {
      guardar(null);
      return;
    }
    try {
      guardar(interpretar(await lerPlanilha(arquivo)));
    } catch (erro) {
      guardar(null);
      toast.error(`Não foi possível ler ${arquivo.name}: ${erro instanceof Error ? erro.message : "arquivo inválido"}`);
    }
  }

  async function gravar() {
    if (!custos || !km) return;
    setProgresso(0);
    let novoId: string | null = null;
    try {
      if (existente) {
        const { error } = await supabase.from("competencias").delete().eq("id", existente.id);
        if (error) throw new Error(error.message);
      }
      const { data: comp, error: erroComp } = await supabase
        .from("competencias")
        .insert({ ano: periodo.ano, mes: periodo.mes })
        .select("id")
        .single();
      if (erroComp) throw new Error(erroComp.message);
      novoId = comp.id;
      const id = comp.id;

      const total = custos.linhas.length + km.linhas.length;
      let feito = 0;
      for (let i = 0; i < custos.linhas.length; i += LOTE) {
        const lote = custos.linhas.slice(i, i + LOTE).map((l) => ({ ...l, competencia_id: id }));
        const { error } = await supabase.from("custos_lancamentos").insert(lote);
        if (error) throw new Error(error.message);
        feito += lote.length;
        setProgresso(Math.round((feito / total) * 100));
      }
      for (let i = 0; i < km.linhas.length; i += LOTE) {
        const lote = km.linhas.slice(i, i + LOTE).map((l) => ({ ...l, competencia_id: id }));
        const { error } = await supabase.from("maquinas_movimento").insert(lote);
        if (error) throw new Error(error.message);
        feito += lote.length;
        setProgresso(Math.round((feito / total) * 100));
      }
      setConcluida(id);
      toast.success(`Competência ${rotulo} importada.`);
    } catch (erro) {
      // Uma importação pela metade não pode ficar gravada.
      if (novoId) await supabase.from("competencias").delete().eq("id", novoId);
      toast.error(`A importação falhou e nada foi gravado: ${erro instanceof Error ? erro.message : "erro desconhecido"}`);
    } finally {
      setProgresso(null);
      await queryClient.invalidateQueries();
    }
  }

  const anoAtual = new Date().getFullYear();
  const anos = Array.from({ length: 8 }, (_, i) => anoAtual + 1 - i);

  return (
    <>
      <Cabecalho titulo="Importar" descricao="Escolha a competência e envie as duas planilhas do mês. Nada é gravado antes de você conferir a prévia." />

      <div className="grid gap-6 xl:grid-cols-3">
        <Painel titulo="1. Competência">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Mês</Label>
              <Select value={String(periodo.mes)} onValueChange={(v) => setPeriodo((p) => ({ ...p, mes: Number(v) }))}>
                <SelectTrigger aria-label="Mês">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MESES.map((m, i) => (
                    <SelectItem key={m} value={String(i + 1)}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Ano</Label>
              <Select value={String(periodo.ano)} onValueChange={(v) => setPeriodo((p) => ({ ...p, ano: Number(v) }))}>
                <SelectTrigger aria-label="Ano">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {anos.map((ano) => (
                    <SelectItem key={ano} value={String(ano)}>
                      {ano}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {existente && (
            <p className="mt-3 flex items-start gap-2 rounded-md border border-warning bg-manutencao p-3 text-sm text-manutencao-foreground">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              A competência {rotulo} já foi importada. Ao gravar, os dados dela serão substituídos.
            </p>
          )}
        </Painel>

        <Painel titulo="2. Planilha de CUSTOS" descricao="Aba única, cabeçalho na linha 1">
          <Label htmlFor="arq-custos" className="sr-only">
            Planilha de custos
          </Label>
          <Input id="arq-custos" type="file" accept=".xlsx,.xls" onChange={(e) => void ler(e.target.files?.[0], parseCustos, setCustos)} />
          {custos?.erro && <Erro texto={custos.erro} />}
          {custos && !custos.erro && (
            <dl className="mt-4 space-y-1.5 text-sm">
              <Linha rotulo="Linhas lidas" valor={fmtNum(custos.linhas.length)} />
              <Linha rotulo="Linhas ignoradas" valor={fmtNum(custos.ignoradas)} />
              <Linha rotulo="Soma dos valores (sem as linhas ( - ))" valor={fmtBRL(custos.somaCalculo)} />
              <Linha rotulo='Linhas "( - )" fora do cálculo' valor={fmtNum(custos.excluidas)} />
              <Linha rotulo="Máquinas com código" valor={fmtNum(custos.maquinas)} />
              <Linha rotulo="Lançamentos sem código (rateio)" valor={fmtNum(custos.semCodigo)} />
            </dl>
          )}
        </Painel>

        <Painel titulo="3. Planilha de KM RODADO / HORAS" descricao="Cabeçalho na linha 4">
          <Label htmlFor="arq-km" className="sr-only">
            Planilha de km rodado e horas
          </Label>
          <Input id="arq-km" type="file" accept=".xlsx,.xls" onChange={(e) => void ler(e.target.files?.[0], (linhas) => parseKm(linhas, mapa), setKm)} />
          {km?.erro && <Erro texto={km.erro} />}
          {km && !km.erro && (
            <>
              <dl className="mt-4 space-y-1.5 text-sm">
                <Linha rotulo="Linhas lidas (máquinas)" valor={fmtNum(km.linhas.length)} />
                <Linha rotulo="Linhas ignoradas" valor={fmtNum(km.ignoradas)} />
                <Linha rotulo="Soma das horas" valor={`${fmtNum(km.somaHoras, 2)} h`} />
                <Linha rotulo="Soma dos km" valor={`${fmtNum(km.somaKm, 2)} km`} />
              </dl>
              {km.tiposSemMapa.length > 0 && (
                <p role="alert" className="mt-3 flex items-start gap-2 rounded-md border border-warning bg-manutencao p-3 text-sm text-manutencao-foreground">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>
                    Tipo sem mapeamento, tratado como KM: <strong>{km.tiposSemMapa.join(", ")}</strong>. Ajuste em Configurações se for em horas.
                  </span>
                </p>
              )}
            </>
          )}
        </Painel>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-4 rounded-lg border border-border bg-card p-4 shadow-card">
        <FileSpreadsheet className="size-6 text-muted-foreground" />
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">
          {pronto ? `Prévia conferida para ${rotulo}. Pronto para gravar.` : "Envie as duas planilhas para ver a prévia e liberar a gravação."}
        </p>
        <Button disabled={!pronto || progresso != null} onClick={() => (existente ? setConfirmar(true) : void gravar())}>
          <Upload className="size-4" />
          {progresso != null ? `Gravando ${progresso}%` : existente ? "Substituir competência" : "Gravar importação"}
        </Button>
        {progresso != null && <Progress value={progresso} className="w-full" aria-label="Progresso da importação" />}
      </div>

      {concluida && (
        <div role="status" className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-primary bg-accent p-4 text-sm">
          <CheckCircle2 className="size-5 text-success" />
          <span className="flex-1">Competência {rotulo} gravada com sucesso.</span>
          <Button asChild variant="outline" size="sm">
            <Link to="/dashboard" search={{ comp: concluida }}>
              Ver no Dashboard
            </Link>
          </Button>
        </div>
      )}

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Substituir a competência {rotulo}?</AlertDialogTitle>
            <AlertDialogDescription>
              Os custos e os km/horas já gravados para {rotulo} serão apagados e regravados com os arquivos enviados agora.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void gravar()}>Substituir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-border/60 pb-1.5 last:border-0">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="font-medium tabular-nums">{valor}</dd>
    </div>
  );
}

function Erro({ texto }: { texto: string }) {
  return (
    <p role="alert" className="mt-3 flex items-start gap-2 rounded-md border border-destructive p-3 text-sm text-destructive">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      {texto}
    </p>
  );
}
