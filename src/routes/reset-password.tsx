import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  component: ResetPassword,
  head: () => ({
    meta: [
      { title: "Nova senha — Análise de Mecanizado" },
      { name: "description", content: "Defina uma nova senha para a sua conta." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Nova senha — Análise de Mecanizado" },
      { property: "og:description", content: "Defina uma nova senha para a sua conta." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

function ResetPassword() {
  const navigate = useNavigate();
  const [senha, setSenha] = useState("");
  const [pronto, setPronto] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    // O link do e-mail traz type=recovery; a sessão de recuperação chega logo em seguida.
    if (window.location.hash.includes("type=recovery")) setPronto(true);
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setPronto(true);
    });
    void supabase.auth.getSession().then(({ data: s }) => {
      if (s.session) setPronto(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setEnviando(false);
    if (error) {
      toast.error(`Não foi possível alterar a senha: ${error.message}`);
      return;
    }
    toast.success("Senha alterada.");
    await navigate({ to: "/dashboard", replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form onSubmit={enviar} className="w-full max-w-sm space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">Nova senha</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {pronto
              ? "Digite a nova senha da sua conta."
              : "Abra esta página pelo link enviado ao seu e-mail para definir a nova senha."}
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="senha">Nova senha</Label>
          <Input
            id="senha"
            type="password"
            autoComplete="new-password"
            required
            minLength={6}
            disabled={!pronto}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full" disabled={!pronto || enviando}>
          {enviando ? "Aguarde..." : "Salvar nova senha"}
        </Button>
      </form>
    </main>
  );
}
