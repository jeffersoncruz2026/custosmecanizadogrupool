import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Gauge, GitCompareArrows, MapPin, Settings, ShieldCheck, Tags, Truck, Upload, UserRound } from "lucide-react";

import { Cabecalho } from "@/components/analise";
import { protegerAdministracao } from "@/lib/administrador";

export const Route = createFileRoute("/_painel/administrador")({
  beforeLoad: protegerAdministracao,
  component: Administrador,
  head: () => ({
    meta: [
      { title: "Administrador — Análise de Mecanizado" },
      { name: "description", content: "Ferramentas de administração disponíveis somente no ambiente de edição." },
      { property: "og:title", content: "Administrador — Análise de Mecanizado" },
      { property: "og:description", content: "Ferramentas de administração disponíveis somente no ambiente de edição." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});

const FERRAMENTAS = [
  {
    to: "/categorias",
    titulo: "Categorias",
    descricao: "Classifique cada veículo numa categoria; quem não tiver fica como pendente de classificação.",
    icone: Tags,
  },
  {
    to: "/locais",
    titulo: "Locais",
    descricao: "Cadastre os locais e vincule cada máquina ao local onde está alocada.",
    icone: MapPin,
  },
  {
    to: "/responsaveis",
    titulo: "Motoristas/Responsáveis",
    descricao: "Cadastre o motorista ou responsável de cada veículo, à mão ou pela planilha.",
    icone: UserRound,
  },
  {
    to: "/benchmark",
    titulo: "Benchmark de consumo",
    descricao: "Consumo oficial PBEV/INMETRO por veículo: atualização, fontes e validação manual da identificação.",
    icone: Gauge,
  },
  {
    to: "/semirreboques",
    titulo: "Semirreboques e cavalos",
    descricao: "Cadastre os veículos usados no rateio do custo dos semirreboques.",
    icone: Truck,
  },
  {
    to: "/conciliacao",
    titulo: "Conciliação",
    descricao: "Revise códigos sem custo ou sem movimento e crie vínculos manuais.",
    icone: GitCompareArrows,
  },
  {
    to: "/importar",
    titulo: "Importar",
    descricao: "Envie as planilhas mensais de custos e de km rodado ou horas.",
    icone: Upload,
  },
  {
    to: "/configuracoes",
    titulo: "Configurações",
    descricao: "Gerencie unidades, vínculos manuais e competências importadas.",
    icone: Settings,
  },
] as const;

function Administrador() {
  return (
    <>
      <Cabecalho
        titulo="Administrador"
        descricao="Ferramentas de gestão exibidas somente no ambiente de edição do Lovable."
      />
      <div className="mb-6 flex items-center gap-3 rounded-lg border border-primary/25 bg-primary/5 p-4 text-sm">
        <ShieldCheck className="size-5 shrink-0 text-primary" />
        <p>Estas opções não aparecem no site publicado.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {FERRAMENTAS.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-lg border border-border bg-card p-5 shadow-card transition-colors hover:border-primary/40 hover:bg-accent/40"
          >
            <span className="grid size-11 place-items-center rounded-md bg-primary/10 text-primary">
              <item.icone className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">{item.titulo}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{item.descricao}</span>
            </span>
            <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </Link>
        ))}
      </div>
    </>
  );
}
