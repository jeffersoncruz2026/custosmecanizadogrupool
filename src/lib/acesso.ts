import type { Session } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

/** Só contas Microsoft da empresa entram no relatório. */
export const DOMINIO_CORPORATIVO = "otaviolage.com";

/** Aceita apenas o domínio exato (nem subdomínios nem domínios parecidos). */
export function emailCorporativo(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalizado = email.trim().toLowerCase();
  const partes = normalizado.split("@");
  if (partes.length !== 2 || !partes[0]) return false;
  return partes[1] === DOMINIO_CORPORATIVO;
}

/** E-mail informado pela Microsoft: o do usuário ou, na falta, o das claims do token. */
export function emailDaSessao(sessao: Session | null | undefined): string | null {
  const usuario = sessao?.user;
  if (!usuario) return null;
  const meta = usuario.user_metadata ?? {};
  const candidato =
    usuario.email ||
    (typeof meta["email"] === "string" ? meta["email"] : "") ||
    (typeof meta["preferred_username"] === "string" ? meta["preferred_username"] : "");
  return candidato || null;
}

export type SituacaoAcesso =
  | { tipo: "anonimo" }
  | { tipo: "negado"; email: string | null }
  | { tipo: "autorizado"; email: string; nome: string | null };

export function situacaoDaSessao(sessao: Session | null | undefined): SituacaoAcesso {
  if (!sessao) return { tipo: "anonimo" };
  const email = emailDaSessao(sessao);
  if (!emailCorporativo(email)) return { tipo: "negado", email };
  const meta = sessao.user.user_metadata ?? {};
  const nome =
    (typeof meta["full_name"] === "string" && meta["full_name"]) ||
    (typeof meta["name"] === "string" && meta["name"]) ||
    null;
  return { tipo: "autorizado", email: email!, nome };
}

/** Lê a sessão atual; uma conta fora do domínio é desconectada na hora. */
export async function verificarAcesso(): Promise<SituacaoAcesso> {
  const { data } = await supabase.auth.getSession();
  const situacao = situacaoDaSessao(data.session);
  if (situacao.tipo === "negado") await supabase.auth.signOut();
  return situacao;
}

export async function entrarComMicrosoft(destino: string) {
  const retorno = new URL("/login", window.location.origin);
  if (destino && destino !== "/") retorno.searchParams.set("destino", destino);
  return supabase.auth.signInWithOAuth({
    provider: "azure",
    options: {
      scopes: "openid email profile",
      redirectTo: retorno.toString(),
      queryParams: {
        // Sugere a conta da empresa e sempre deixa escolher a conta.
        domain_hint: DOMINIO_CORPORATIVO,
        prompt: "select_account",
      },
    },
  });
}

/** Só aceita caminhos internos, para o login não virar um redirecionador aberto. */
export function destinoSeguro(destino: unknown): string {
  if (typeof destino !== "string") return "/dashboard";
  if (!destino.startsWith("/") || destino.startsWith("//") || destino.startsWith("/\\"))
    return "/dashboard";
  if (destino.startsWith("/login")) return "/dashboard";
  return destino;
}
