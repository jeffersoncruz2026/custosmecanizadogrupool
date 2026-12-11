import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import {
  GitCompareArrows,
  LayoutDashboard,
  LayoutList,
  LogOut,
  Settings,
  Tractor,
  Upload,
  Columns3,
} from "lucide-react";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { filtrosSchema } from "@/lib/filtros";

export const Route = createFileRoute("/_authenticated")({
  // A sessão fica no navegador, então a checagem de login só pode rodar nele.
  ssr: false,
  validateSearch: filtrosSchema,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { email: data.user.email ?? "" };
  },
  component: Layout,
});

const MENU = [
  { to: "/dashboard", rotulo: "Dashboard", icone: LayoutDashboard },
  { to: "/maquinas", rotulo: "Máquinas", icone: LayoutList },
  { to: "/visoes", rotulo: "Visões", icone: Columns3 },
  { to: "/conciliacao", rotulo: "Conciliação", icone: GitCompareArrows },
  { to: "/importar", rotulo: "Importar", icone: Upload },
  { to: "/configuracoes", rotulo: "Configurações", icone: Settings },
] as const;

function Layout() {
  const { email } = Route.useRouteContext();
  const filtros = Route.useSearch();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function sair() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  // Só os filtros globais acompanham a troca de página.
  const manter = {
    ...(filtros.comp ? { comp: filtros.comp } : {}),
    ...(filtros.visao ? { visao: filtros.visao } : {}),
    ...(filtros.col ? { col: filtros.col } : {}),
    ...(filtros.tipo ? { tipo: filtros.tipo } : {}),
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
        <nav aria-label="Principal" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-visible">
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
        </nav>
        <div className="hidden border-t border-sidebar-border p-3 lg:block">
          <p className="truncate px-3 text-xs text-sidebar-foreground/60" title={email}>
            {email}
          </p>
          <button
            type="button"
            onClick={() => void sair()}
            className="mt-1 flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            <LogOut className="size-4" />
            Sair
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <div className="flex justify-end border-b border-border px-4 py-2 lg:hidden">
          <button type="button" onClick={() => void sair()} className="flex items-center gap-2 text-sm text-muted-foreground">
            <LogOut className="size-4" />
            Sair
          </button>
        </div>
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
