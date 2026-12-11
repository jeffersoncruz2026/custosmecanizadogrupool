import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Tractor } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  component: AuthPage,
  head: () => ({
    meta: [
      { title: "Entrar — Análise de Mecanizado" },
      { name: "description", content: "Entre com seu e-mail para acessar a Análise de Mecanizado." },
      { property: "og:title", content: "Entrar — Análise de Mecanizado" },
      { property: "og:description", content: "Entre com seu e-mail para acessar a Análise de Mecanizado." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

type Modo = "entrar" | "criar" | "esqueci";

function AuthPage() {
  const navigate = useNavigate();
  const [modo, setModo] = useState<Modo>("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setAviso(null);
    try {
      if (modo === "entrar") {
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
        if (error) {
          toast.error(
            error.message.includes("Email not confirmed")
              ? "Confirme seu e-mail pelo link que enviamos antes de entrar."
              : "E-mail ou senha incorretos.",
          );
          return;
        }
        await navigate({ to: "/dashboard", replace: true });
      } else if (modo === "criar") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password: senha,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) {
          toast.error(`Não foi possível criar a conta: ${error.message}`);
          return;
        }
        if (data.session) await navigate({ to: "/dashboard", replace: true });
        else setAviso("Conta criada. Confira seu e-mail e clique no link de confirmação para entrar.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) {
          toast.error(`Não foi possível enviar o e-mail: ${error.message}`);
          return;
        }
        setAviso("Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha.");
      }
    } finally {
      setEnviando(false);
    }
  }

  const titulo = modo === "entrar" ? "Entrar" : modo === "criar" ? "Criar conta" : "Recuperar senha";

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-sidebar p-12 text-sidebar-foreground lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
            <Tractor className="size-5" />
          </span>
          <span className="font-display text-lg font-semibold">Análise de Mecanizado</span>
        </div>
        <div>
          <p className="font-display text-4xl leading-tight font-semibold">
            Quanto custa cada quilômetro e cada hora da sua frota.
          </p>
          <p className="mt-4 max-w-md text-sidebar-foreground/70">
            Importe as planilhas de custos e de km/horas do mês e veja o custo total, o custo por unidade e o
            consumo de cada máquina.
          </p>
        </div>
        <p className="text-sm text-sidebar-foreground/50">Custos · Km rodados · Horas trabalhadas</p>
      </section>

      <section className="flex items-center justify-center p-6">
        <form onSubmit={enviar} className="w-full max-w-sm space-y-5">
          <div>
            <h1 className="text-2xl font-semibold">{titulo}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {modo === "esqueci"
                ? "Informe seu e-mail para receber o link de nova senha."
                : "Use seu e-mail e senha para acessar."}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          {modo !== "esqueci" && (
            <div className="space-y-2">
              <Label htmlFor="senha">Senha</Label>
              <Input
                id="senha"
                type="password"
                autoComplete={modo === "entrar" ? "current-password" : "new-password"}
                required
                minLength={6}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
              />
            </div>
          )}
          {aviso && (
            <p role="status" className="rounded-md border border-border bg-accent p-3 text-sm text-accent-foreground">
              {aviso}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={enviando}>
            {enviando ? "Aguarde..." : modo === "esqueci" ? "Enviar link" : titulo}
          </Button>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            {modo === "entrar" ? (
              <>
                <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => setModo("criar")}>
                  Criar uma conta
                </button>
                <button type="button" className="text-muted-foreground underline-offset-4 hover:underline" onClick={() => setModo("esqueci")}>
                  Esqueci minha senha
                </button>
              </>
            ) : (
              <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => setModo("entrar")}>
                Já tenho conta
              </button>
            )}
          </div>
        </form>
      </section>
    </main>
  );
}
