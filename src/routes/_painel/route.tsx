import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import {
  Gauge,
  GitCompareArrows,
  LayoutDashboard,
  LayoutList,
  LogOut,
  MapPin,
  UserRound,
  Settings,
  Tractor,
  Truck,
  Upload,
  Columns3,
  PanelsTopLeft,
  ShieldCheck,
  Tags,
} from "lucide-react";
import { Suspense, useEffect } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { situacaoDaSessao, verificarAcesso } from "@/lib/acesso";
import { ambienteEditorAtual } from "@/lib/ambiente";
import { filtrosSchema } from "@/lib/filtros";

export const Route = createFileRoute("/_painel")({
  // Gráficos, planilhas e arrastar e soltar só funcionam no navegador.
  ssr: false,
  validateSearch: filtrosSchema,
  // Relatório interno: só entra quem fez login com a conta Microsoft da empresa.
  beforeLoad: async ({ location }) => {
    if (typeof window === "undefined") return { usuario: null };
    const situacao = await verificarAcesso();
    if (situacao.tipo === "autorizado") return { usuario: situacao };
    throw redirect({
      to: "/login",
      search: {
        destino: location.href,
        ...(situacao.tipo === "negado" ? { negado: situacao.email ?? "" } : {}),
      },
    });
  },
  component: Layout,
});

const MENU = [
  { to: "/dashboard", rotulo: "Dashboard", icone: LayoutDashboard },
  { to: "/maquinas", rotulo: "Máquinas", icone: LayoutList },
  { to: "/painel", rotulo: "Painel de Custo", icone: PanelsTopLeft },
  { to: "/visoes", rotulo: "Configuração da visão", icone: Columns3 },
] as const;

const MENU_ADMINISTRADOR = [
  { to: "/categorias", rotulo: "Categorias", icone: Tags },
  { to: "/locais", rotulo: "Locais", icone: MapPin },
  { to: "/responsaveis", rotulo: "Motoristas/Responsáveis", icone: UserRound },
  { to: "/benchmark", rotulo: "Benchmark de consumo", icone: Gauge },
  { to: "/semirreboques", rotulo: "Semirreboques e cavalos", icone: Truck },
  { to: "/conciliacao", rotulo: "Conciliação", icone: GitCompareArrows },
  { to: "/importar", rotulo: "Importar", icone: Upload },
  { to: "/configuracoes", rotulo: "Configurações", icone: Settings },
] as const;

function Layout() {
  const filtros = Route.useSearch();
  const editor = ambienteEditorAtual();
  const { usuario } = Route.useRouteContext();
  const queryClient = useQueryClient();

  // Ao sair (ou se a sessão deixar de valer) os dados em cache são descartados.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_evento, sessao) => {
      if (situacaoDaSessao(sessao).tipo !== "autorizado") {
        queryClient.clear();
        window.location.replace("/login");
      }
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  // Só os filtros globais acompanham a troca de página.
  const manter = {
    ...(filtros.comp ? { comp: filtros.comp } : {}),
    ...(filtros.comps ? { comps: filtros.comps } : {}),
    ...(filtros.visao ? { visao: filtros.visao } : {}),
    ...(filtros.col ? { col: filtros.col } : {}),
    ...(filtros.tipo ? { tipo: filtros.tipo } : {}),
    ...(filtros.cat ? { cat: filtros.cat } : {}),
    ...(filtros.loc ? { loc: filtros.loc } : {}),
    ...(filtros.un ? { un: filtros.un } : {}),
  };

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="bg-sidebar text-sidebar-foreground lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="flex items-center gap-3 px-5 py-4 lg:py-6">
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
            <Tractor className="size-5" />
          </span>
          <span className="font-display leading-tight font-semibold">
            Análise de
            <br className="hidden lg:block" /> Mecanizado
          </span>
        </div>
        <nav aria-label="Principal" className="flex flex-wrap gap-1 px-3 pb-3 lg:flex-1 lg:flex-col lg:flex-nowrap">
          {MENU.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              search={manter}
              className="flex shrink-0 items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              activeProps={{
                className: "bg-sidebar-accent text-sidebar-accent-foreground font-medium border-l-2 border-sidebar-primary",
              }}
            >
              <item.icone className="size-4" />
              {item.rotulo}
            </Link>
          ))}
          {editor && (
            // No celular o menu do administrador fica numa linha própria, com rolagem lateral.
            <div className="flex w-full items-center gap-1 overflow-x-auto lg:mt-4 lg:block lg:w-auto lg:overflow-visible lg:border-t lg:border-sidebar-foreground/15 lg:pt-3">
              <Link
                to="/administrador"
                search={manter}
                className="flex shrink-0 items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                activeProps={{
                  className: "bg-sidebar-accent text-sidebar-accent-foreground border-l-2 border-sidebar-primary",
                }}
              >
                <ShieldCheck className="size-4" />
                Administrador
              </Link>
              <div className="flex gap-1 lg:mt-1 lg:flex-col">
                {MENU_ADMINISTRADOR.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    search={manter}
                    className="flex shrink-0 items-center gap-3 rounded-md px-3 py-2 text-xs text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground lg:pl-8"
                    activeProps={{
                      className: "bg-sidebar-accent text-sidebar-accent-foreground font-medium border-l-2 border-sidebar-primary",
                    }}
                  >
                    <item.icone className="size-4 lg:hidden" />
                    {item.rotulo}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </nav>
        {usuario && (
          <div className="hidden border-t border-sidebar-foreground/15 px-5 py-4 text-xs lg:block">
            <p className="truncate font-medium" title={usuario.email}>
              {usuario.nome ?? usuario.email}
            </p>
            {usuario.nome && <p className="truncate text-sidebar-foreground/70">{usuario.email}</p>}
            <button
              type="button"
              onClick={() => void supabase.auth.signOut()}
              className="mt-2 inline-flex items-center gap-2 text-sidebar-foreground/80 hover:text-sidebar-foreground"
            >
              <LogOut className="size-3.5" /> Sair
            </button>
          </div>
        )}
        {usuario && (
          <button
            type="button"
            onClick={() => void supabase.auth.signOut()}
            className="mx-3 mb-3 inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs text-sidebar-foreground/80 hover:bg-sidebar-accent lg:hidden"
          >
            <LogOut className="size-3.5" /> Sair ({usuario.email})
          </button>
        )}
      </aside>

      <div className="min-w-0">
        <main className="mx-auto max-w-[110rem] p-4 sm:p-6 lg:p-8">
          <Suspense fallback={<Carregando />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}

function Carregando() {
  return (
    <div className="space-y-4" role="status" aria-label="Carregando">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-12 w-full" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-80 w-full" />
    </div>
  );
}
