import { createFileRoute } from "@tanstack/react-router";
import { Loader2, Lock, Tractor } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  DOMINIO_CORPORATIVO,
  destinoSeguro,
  entrarComMicrosoft,
  verificarAcesso,
} from "@/lib/acesso";

const buscaSchema = z.object({
  destino: z.string().optional().catch(undefined),
  negado: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/login")({
  // A sessão fica no navegador; não há o que renderizar no servidor.
  ssr: false,
  validateSearch: buscaSchema,
  head: () => ({ meta: [{ title: "Entrar · Análise de Mecanizado" }] }),
  component: Login,
});

function Login() {
  const busca = Route.useSearch();
  const [verificando, setVerificando] = useState(true);
  const [entrando, setEntrando] = useState(false);
  const [negado, setNegado] = useState<string | null>(busca.negado ?? null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;

    async function conferir() {
      // getSession espera o retorno da Microsoft (código/tokens no endereço) ser processado.
      const situacao = await verificarAcesso();
      if (!ativo) return;
      if (situacao.tipo === "autorizado") {
        window.location.replace(destinoSeguro(busca.destino));
        return;
      }
      if (situacao.tipo === "negado") setNegado(situacao.email ?? "");
      setVerificando(false);
    }

    void conferir();
    const { data } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === "SIGNED_IN") void conferir();
    });
    return () => {
      ativo = false;
      data.subscription.unsubscribe();
    };
  }, [busca.destino]);

  async function entrar() {
    setErro(null);
    setEntrando(true);
    const { error } = await entrarComMicrosoft(destinoSeguro(busca.destino));
    if (error) {
      setErro(error.message);
      setEntrando(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-lg border bg-card p-8 text-card-foreground shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-md bg-primary text-primary-foreground">
            <Tractor className="size-5" />
          </span>
          <div>
            <h1 className="font-display text-lg leading-tight font-semibold">
              Análise de Mecanizado
            </h1>
            <p className="text-xs text-muted-foreground">Relatório interno</p>
          </div>
        </div>

        {verificando ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="size-4 animate-spin" /> Verificando acesso…
          </div>
        ) : (
          <>
            <p className="mb-5 text-sm text-muted-foreground">
              Entre com a sua conta Microsoft corporativa <strong>@{DOMINIO_CORPORATIVO}</strong>.
            </p>

            {negado !== null && (
              <div
                role="alert"
                className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
              >
                <p className="flex items-center gap-2 font-medium">
                  <Lock className="size-4" /> Acesso não permitido
                </p>
                <p className="mt-1">
                  {negado ? (
                    <>
                      A conta <strong>{negado}</strong> não é da empresa.{" "}
                    </>
                  ) : null}
                  Use um e-mail @{DOMINIO_CORPORATIVO}.
                </p>
              </div>
            )}

            {erro && (
              <p role="alert" className="mb-4 text-sm text-destructive">
                Não foi possível iniciar o login: {erro}
              </p>
            )}

            <Button className="w-full" onClick={entrar} disabled={entrando}>
              {entrando ? <Loader2 className="animate-spin" /> : <LogoMicrosoft />}
              Entrar com Microsoft
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function LogoMicrosoft() {
  return (
    <svg viewBox="0 0 21 21" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}
