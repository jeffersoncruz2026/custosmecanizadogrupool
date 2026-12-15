import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { protegerAdministracao } from "@/lib/administrador";
import type { Unidade } from "@/lib/calc";
import { competenciasQ, mapaQ, vinculosQ, type Competencia } from "@/lib/data";
import { fmtCompetencia } from "@/lib/format";

export const Route = createFileRoute("/_painel/configuracoes")({
  beforeLoad: protegerAdministracao,
  component: Configuracoes,
  head: () => ({
    meta: [
      { title: "Configurações — Análise de Mecanizado" },
      { name: "description", content: "Unidade de cada tipo de máquina, vínculos manuais e competências importadas." },
      { property: "og:title", content: "Configurações — Análise de Mecanizado" },
      { property: "og:description", content: "Unidade de cada tipo de máquina, vínculos manuais e competências importadas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

function Configuracoes() {
  const queryClient = useQueryClient();
  const { data: mapa } = useSuspenseQuery(mapaQ);
  const { data: vinculos } = useSuspenseQuery(vinculosQ);
  const { data: competencias } = useSuspenseQuery(competenciasQ);
  const [novoTipo, setNovoTipo] = useState("");
  const [novaUnidade, setNovaUnidade] = useState<Unidade>("KM");
  const [excluir, setExcluir] = useState<Competencia | null>(null);

  async function rodar(acao: PromiseLike<{ error: { message: string } | null }>, sucesso: string) {
    const { error } = await acao;
    if (error) {
      toast.error(`Não foi possível concluir: ${error.message}`);
      return false;
    }
    await queryClient.invalidateQueries();
    toast.success(sucesso);
    return true;
  }

  async function definirUnidade(tipo: string, unidade: Unidade) {
    const ok = await rodar(supabase.from("mapa_unidades").upsert({ tipo, unidade }), `${tipo} agora é medido em ${unidade}.`);
    // As máquinas já importadas desse Tipo passam a usar a nova unidade.
    if (ok) {
      const { error } = await supabase.from("maquinas_movimento").update({ unidade }).eq("tipo", tipo);
      if (error) toast.error(`As máquinas já importadas não foram atualizadas: ${error.message}`);
      await queryClient.invalidateQueries();
    }
  }

  return (
    <>
      <Cabecalho titulo="Configurações" />
      <div className="grid gap-6 xl:grid-cols-2">
        <Painel titulo="Unidade por Tipo" descricao="Define se cada Tipo de máquina é medido em HORA ou KM. Vale também para as máquinas já importadas.">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tipo</TableHead>
                <TableHead className="w-36">Unidade</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {mapa.map((m) => (
                <TableRow key={m.tipo}>
                  <TableCell>{m.tipo}</TableCell>
                  <TableCell>
                    <Select value={m.unidade} onValueChange={(v) => void definirUnidade(m.tipo, v === "HORA" ? "HORA" : "KM")}>
                      <SelectTrigger aria-label={`Unidade de ${m.tipo}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="HORA">HORA</SelectItem>
                        <SelectItem value="KM">KM</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Remover ${m.tipo}`}
                      onClick={() => void rodar(supabase.from("mapa_unidades").delete().eq("tipo", m.tipo), `${m.tipo} removido do mapa.`)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              <TableRow>
                <TableCell>
                  <Input aria-label="Novo tipo" placeholder="Novo tipo" value={novoTipo} onChange={(e) => setNovoTipo(e.target.value)} />
                </TableCell>
                <TableCell>
                  <Select value={novaUnidade} onValueChange={(v) => setNovaUnidade(v === "HORA" ? "HORA" : "KM")}>
                    <SelectTrigger aria-label="Unidade do novo tipo">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="HORA">HORA</SelectItem>
                      <SelectItem value="KM">KM</SelectItem>
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label="Adicionar tipo"
                    disabled={!novoTipo.trim()}
                    onClick={() => {
                      const tipo = novoTipo.trim();
                      setNovoTipo("");
                      void definirUnidade(tipo, novaUnidade);
                    }}
                  >
                    <Plus className="size-4" />
                  </Button>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </Painel>

        <div className="space-y-6">
          <Painel titulo="Vínculos manuais" descricao="Criados na Conciliação: ligam um código de custo a uma máquina com km ou horas.">
            {vinculos.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum vínculo manual.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Código de custo</TableHead>
                    <TableHead>Código de km/horas</TableHead>
                    <TableHead>Observação</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vinculos.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell className="tabular-nums">{v.codigo_custo}</TableCell>
                      <TableCell className="tabular-nums">{v.codigo_km}</TableCell>
                      <TableCell>{v.observacao ?? "—"}</TableCell>
                      <TableCell>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Excluir vínculo ${v.codigo_custo}`}
                          onClick={() => void rodar(supabase.from("vinculo_manual").delete().eq("id", v.id), "Vínculo excluído.")}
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

          <Painel titulo="Competências importadas" descricao="Excluir apaga os custos e os km/horas do mês.">
            {competencias.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma competência importada.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Competência</TableHead>
                    <TableHead>Importada em</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {competencias.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium tabular-nums">{fmtCompetencia(c)}</TableCell>
                      <TableCell>{new Date(c.importado_em).toLocaleString("pt-BR")}</TableCell>
                      <TableCell>
                        <Button size="icon" variant="ghost" aria-label={`Excluir competência ${fmtCompetencia(c)}`} onClick={() => setExcluir(c)}>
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
      </div>

      <AlertDialog open={excluir != null} onOpenChange={(aberto) => !aberto && setExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir a competência {excluir ? fmtCompetencia(excluir) : ""}?</AlertDialogTitle>
            <AlertDialogDescription>Todos os custos e km/horas desse mês serão apagados. Para recuperar, será preciso importar de novo.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (excluir) void rodar(supabase.from("competencias").delete().eq("id", excluir.id), `Competência ${fmtCompetencia(excluir)} excluída.`);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
