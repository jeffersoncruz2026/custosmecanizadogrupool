// Filtros em faixa do Painel de Custo e da tela de Semirreboques.
import { ChevronsUpDown } from "lucide-react";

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

export const TODOS = "__todos__";

export function FiltroCompetencias({
  selecionadas,
  opcoes,
  aoMudar,
}: {
  selecionadas: string[];
  opcoes: { valor: string; rotulo: string }[];
  aoMudar: (ids: string[]) => void;
}) {
  const alternar = (id: string) => {
    const marcado = selecionadas.includes(id);
    if (marcado && selecionadas.length === 1) return;
    aoMudar(marcado ? selecionadas.filter((item) => item !== id) : [...selecionadas, id]);
  };
  const rotulo = selecionadas.length === 1
    ? (opcoes.find((o) => o.valor === selecionadas[0])?.rotulo ?? "1 mês selecionado")
    : `${selecionadas.length} meses selecionados`;

  return (
    <div className="grid min-w-0 content-start gap-1 bg-manutencao px-3 py-2 text-manutencao-foreground">
      <span className="text-[10px] font-semibold tracking-wide uppercase">Competência</span>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Competência do painel"
          className="flex h-8 min-w-0 items-center justify-between gap-2 rounded-none px-0 text-left text-sm font-semibold outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span className="truncate">{rotulo}</span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-70" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuLabel>Marque os meses para acumular</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => aoMudar(opcoes.map((o) => o.valor))}>Selecionar todos os meses</DropdownMenuItem>
          <DropdownMenuSeparator />
          {opcoes.map((opcao) => {
            const marcado = selecionadas.includes(opcao.valor);
            return (
              <DropdownMenuCheckboxItem
                key={opcao.valor}
                checked={marcado}
                disabled={marcado && selecionadas.length === 1}
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={() => alternar(opcao.valor)}
              >
                {opcao.rotulo}
              </DropdownMenuCheckboxItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function FiltroPainel({
  rotulo,
  valor,
  opcoes,
  aoMudar,
  todos,
}: {
  rotulo: string;
  valor: string;
  opcoes: { valor: string; rotulo: string }[];
  aoMudar: (valor: string) => void;
  todos?: string;
}) {
  return (
    <label className="grid min-w-0 content-start gap-1 bg-manutencao px-3 py-2 text-manutencao-foreground">
      <span className="text-[10px] font-semibold tracking-wide uppercase">{rotulo}</span>
      <Select value={valor} onValueChange={aoMudar}>
        <SelectTrigger aria-label={`${rotulo} do painel`} className="h-8 rounded-none border-0 bg-transparent px-0 text-sm font-semibold shadow-none focus:ring-0">
          <SelectValue placeholder="—" />
        </SelectTrigger>
        <SelectContent>
          {todos && <SelectItem value={TODOS}>{todos}</SelectItem>}
          {opcoes.map((opcao) => (
            <SelectItem key={opcao.valor} value={opcao.valor}>
              {opcao.rotulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}
