import { describe, expect, it } from "vitest";

import { ehAmbienteEditor, ehPreviewLovable } from "@/lib/ambiente";

const PROJETO = "9f956ce3-c9d6-4f27-9ecb-0133052ac749";

describe("ambiente de administração", () => {
  it.each([
    `id-preview--${PROJETO}.lovable.app`,
    `id-preview-6--${PROJETO}.lovable.app`,
    `id-preview-0123456789abcdef--${PROJETO}.lovable.app`,
    `preview--custos-mecanizado.lovable.app`,
    `preview-3--custos-mecanizado.gpt-eng.com`,
    `project--${PROJETO}-dev.lovable.app`,
    `live--${PROJETO}.equipe.lovable.app`,
    `live--${PROJETO}-thr_12.equipe.lovable.app`,
    `qualquer.lovableproject.com`,
    `qualquer.lovableproject-dev.com`,
  ])("reconhece o Preview %s", (host) => {
    expect(ehPreviewLovable(host)).toBe(true);
    expect(ehAmbienteEditor(host.toUpperCase())).toBe(true);
  });

  it.each([
    "custosmecanizadogrupool.lovable.app",
    `project--${PROJETO}.lovable.app`,
    "qualquer.lovable.app",
    `live--${PROJETO}.lovable.app`,
    `live--${PROJETO}.uma.equipe.lovable.app`,
    "id-preview--projeto.example.com",
    "localhost.lovable.app",
  ])("não libera o endereço público ou desconhecido %s", (host) => {
    expect(ehPreviewLovable(host)).toBe(false);
    expect(ehAmbienteEditor(host)).toBe(false);
  });

  it("libera o servidor local de desenvolvimento", () => {
    expect(ehAmbienteEditor("localhost")).toBe(true);
    expect(ehAmbienteEditor("127.0.0.1")).toBe(true);
    expect(ehPreviewLovable("localhost")).toBe(false);
  });
});
