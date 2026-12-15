import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Link2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BarraFiltros, Cabecalho, Indicador, SemDados } from "@/components/analise";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { protegerAdministracao } from "@/lib/administrador";
import type { MaquinaLinha } from "@/lib/calc";
import { fmtBRL, fmtNum, fmtQtd, rotuloUnidade } from "@/lib/format";
import { useAnalise } from "@/lib/use-analise";

export const Route = createFileRoute("/_painel/conciliacao")({
  beforeLoad: protegerAdministracao,
  component: Conciliacao,
  head: () => ({
    meta: [
      { title: "Conciliação — Análise de Mecanizado" },
      { name: "description", content: "Máquinas sem custo, custos sem km ou horas e centros de rateio." },
      { property: "og:title", content: "Conciliação — Análise de Mecanizado" },
      { property: "og:description", content: "Máquinas sem custo, custos sem km ou horas e centros de rateio." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

type Vinculando = { lado: "km" | "custo"; maquina: MaquinaLinha };

function Conciliacao() {
  const a = useAnalise();
  const queryClient = useQueryClient();
  const [vinculando, setVinculando] = useState<Vinculando | null>(null);
  const [escolha, setEscolha] = useState("");
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);

  if (!a.competencia) {
    return (
      <>
        <Cabecalho titulo="Conciliação" />
        <SemDados />
      </>
    );
  }

  const porCodigo = (x: MaquinaLinha, y: MaquinaLinha) => (Number(x.codigo) || 0) - (Number(y.codigo) || 0);
  const semCusto = a.resultado.maquinas.filter((m) => m.temMovimento && !m.temCusto).sort(porCodigo);
  const semKm = a.resultado.maquinas.filter((m) => !m.temMovimento && m.temCusto).sort((x, y) => y.total - x.total);
  const comKm = a.resultado.maquinas.filter((m) => m.temMovimento).sort(porCodigo);

  const rateios = new Map<string, { valor: number; linhas: number }>();
  for (const r of a.rateios) {
    const nome = r.nomecusto ?? "(sem nome)";
    const atual = rateios.get(nome) ?? { valor: 0, linhas: 0 };
    rateios.set(nome, { valor: atual.valor + r.valor, linhas: atual.linhas + r.linhas });
  }
  const listaRateios = [...rateios.entries()].sort((x, y) => y[1].valor - x[1].valor);
  const totalRateio = a.resultado.rateio.total;
  const totalSemKm = semKm.reduce((s, m) => s + m.total, 0);
  const excluidas = a.agregados.filter((g) => g.excluir_calculo);
  const linhasExcluidas = excluidas.reduce((s, g) => s + g.linhas, 0);

  const abrir = (v: Vinculando) => {
    setVinculando(v);
    setEscolha("");
    setObservacao("");
  };

  async function vincular() {
    if (!vinculando || !escolha) return;
    setSalvando(true);
    const par =
      vinculando.lado === "km"
        ? { codigo_custo: escolha, codigo_km: vinculando.maquina.codigo }
        : { codigo_custo: vinculando.maquina.codigo, codigo_km: escolha };
    const { error } = await supabase
      .from("vinculo_manual")
      .upsert({ ...par, observacao: observacao.trim() || null }, { onConflict: "codigo_custo" });
    setSalvando(false);
    if (error) {
      toast.error(`Não foi possível vincular: ${error.message}`);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["vinculos"] });
    toast.success(`Custo ${par.codigo_custo} vinculado à máquina ${par.codigo_km}.`);
    setVinculando(null);
  }

  const opcoes = vinculando?.lado === "km" ? semKm : comKm;

  return (
    <>
      <Cabecalho titulo="Conciliação" descricao={`Competência ${a.rotuloCompetencia}: o que não casou entre as duas planilhas`} />
      <BarraFiltros analise={a} campos={["col"]} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador rotulo="Máquinas com km/horas e sem custo" valor={fmtNum(semCusto.length)} detalhe={`de ${fmtNum(comKm.length)} máquinas com movimento`} />
        <Indicador rotulo="Códigos com custo e sem km/horas" valor={fmtNum(semKm.length)} detalhe={fmtBRL(totalSemKm)} />
        <Indicador rotulo="Centros de rateio sem código" valor={fmtNum(listaRateios.length)} detalhe={fmtBRL(totalRateio)} />
        <Indicador rotulo='Linhas excluídas "( - )"' valor={fmtBRL(a.resultado.excluido)} detalhe={`${fmtNum(linhasExcluidas)} linhas fora do cálculo, guardadas para auditoria`} />
      </div>

      <Tabs defaultValue="sem-custo">
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="sem-custo">Sem custo ({fmtNum(semCusto.length)})</TabsTrigger>
          <TabsTrigger value="sem-km">
            Sem km/horas ({fmtNum(semKm.length)} · {fmtBRL(totalSemKm)})
          </TabsTrigger>
          <TabsTrigger value="rateios">
            Rateios ({fmtNum(listaRateios.length)} · {fmtBRL(totalRateio)})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="sem-custo" className="rounded-lg border border-border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Código</TableHead>
                <TableHead>Máquina</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead className="text-right">Horas/Km</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {semCusto.length === 0 && <Vazio colunas={5} texto="Todas as máquinas com km ou horas têm custo." />}
              {semCusto.map((m) => (
                <TableRow key={m.codigo}>
                  <TableCell className="font-medium tabular-nums">{m.codigoOriginal}</TableCell>
                  <TableCell>{m.maquina}</TableCell>
                  <TableCell>{m.tipo}</TableCell>
                  <TableCell className="num">
                    {fmtQtd(m.quantidade)} {rotuloUnidade(m.unidade)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" onClick={() => abrir({ lado: "km", maquina: m })}>
                      <Link2 className="size-4" />
                      Vincular manualmente
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TabsContent>

        <TabsContent value="sem-km" className="rounded-lg border border-border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Código</TableHead>
                <TableHead>Centro de custo</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {semKm.length === 0 && <Vazio colunas={4} texto="Todos os códigos com custo têm km ou horas." />}
              {semKm.map((m) => (
                <TableRow key={m.codigo}>
                  <TableCell className="font-medium tabular-nums">{m.codigo}</TableCell>
                  <TableCell>{m.maquina}</TableCell>
                  <TableCell className="num font-medium">{fmtBRL(m.total)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" onClick={() => abrir({ lado: "custo", maquina: m })}>
                      <Link2 className="size-4" />
                      Vincular manualmente
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TabsContent>

        <TabsContent value="rateios" className="rounded-lg border border-border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Centro de custo (sem código)</TableHead>
                <TableHead className="text-right">Lançamentos</TableHead>
                <TableHead className="text-right">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {listaRateios.length === 0 && <Vazio colunas={3} texto="Nenhum centro de rateio nesta competência." />}
              {listaRateios.map(([nome, r]) => (
                <TableRow key={nome}>
                  <TableCell>{nome}</TableCell>
                  <TableCell className="num">{fmtNum(r.linhas)}</TableCell>
                  <TableCell className="num font-medium">{fmtBRL(r.valor)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TabsContent>
      </Tabs>

      <Dialog open={vinculando != null} onOpenChange={(aberto) => !aberto && setVinculando(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Vincular manualmente</DialogTitle>
            <DialogDescription>
              {vinculando?.lado === "km"
                ? `Escolha o código de custo que pertence à máquina ${vinculando.maquina.codigoOriginal} · ${vinculando.maquina.maquina}.`
                : `Escolha a máquina (km/horas) que recebe o custo de ${vinculando?.maquina.maquina ?? ""}.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{vinculando?.lado === "km" ? "Código de custo" : "Máquina com km/horas"}</Label>
              <Select value={escolha} onValueChange={setEscolha}>
                <SelectTrigger aria-label={vinculando?.lado === "km" ? "Código de custo" : "Máquina com km/horas"}>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {opcoes.map((m) => (
                    <SelectItem key={m.codigo} value={m.codigo}>
                      {m.codigoOriginal} · {m.maquina}
                      {vinculando?.lado === "km" ? ` · ${fmtBRL(m.total)}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="obs">Observação (opcional)</Label>
              <Input id="obs" value={observacao} onChange={(e) => setObservacao(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVinculando(null)}>
              Cancelar
            </Button>
            <Button disabled={!escolha || salvando} onClick={() => void vincular()}>
              Vincular
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Vazio({ colunas, texto }: { colunas: number; texto: string }) {
  return (
    <TableRow>
      <TableCell colSpan={colunas} className="py-8 text-center text-muted-foreground">
        {texto}
      </TableCell>
    </TableRow>
  );
}
