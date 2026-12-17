import { describe, expect, it } from "vitest";

import { destinoSeguro, emailCorporativo, situacaoDaSessao } from "@/lib/acesso";

describe("acesso corporativo", () => {
  it.each(["joao@otaviolage.com", "Maria.Silva@OtavioLage.com", "  ana@otaviolage.com "])(
    "aceita %s",
    (email) => {
      expect(emailCorporativo(email)).toBe(true);
    },
  );

  it.each([
    null,
    undefined,
    "",
    "joao@gmail.com",
    "joao@outlook.com",
    "joao@otaviolage.com.br",
    "joao@sub.otaviolage.com",
    "joao@falso-otaviolage.com",
    "joao@otaviolage.com@gmail.com",
    "@otaviolage.com",
    "otaviolage.com",
  ])("recusa %s", (email) => {
    expect(emailCorporativo(email)).toBe(false);
  });

  it("classifica a sessão pelo e-mail", () => {
    const sessao = (email: string) =>
      ({ user: { email, user_metadata: { full_name: "Fulano" } } }) as never;
    expect(situacaoDaSessao(null)).toEqual({ tipo: "anonimo" });
    expect(situacaoDaSessao(sessao("x@gmail.com"))).toEqual({
      tipo: "negado",
      email: "x@gmail.com",
    });
    expect(situacaoDaSessao(sessao("x@otaviolage.com"))).toEqual({
      tipo: "autorizado",
      email: "x@otaviolage.com",
      nome: "Fulano",
    });
  });

  it.each([
    [undefined, "/dashboard"],
    ["/maquinas?comp=2026-01", "/maquinas?comp=2026-01"],
    ["https://evil.com", "/dashboard"],
    ["//evil.com", "/dashboard"],
    ["/\\evil.com", "/dashboard"],
    ["/login", "/dashboard"],
  ])("destino %s vira %s", (destino, esperado) => {
    expect(destinoSeguro(destino)).toBe(esperado);
  });
});
