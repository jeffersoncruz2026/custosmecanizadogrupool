// O endereço distingue o Preview do Lovable do site publicado; não identifica uma pessoa.
const SUFIXOS_PREVIEW = ["lovable.app", "gpt-eng.com", "gptengineer.run"] as const;
const UUID = "[0-9a-f-]{36}";

function normalizarHost(hostname: string) {
  return hostname.trim().toLowerCase().replace(/\.$/, "");
}

function dentroDoSufixo(host: string, sufixo: string) {
  return host.endsWith(`.${sufixo}`);
}

/** Reconhece os endereços de Preview, inclusive rascunhos e commits numerados. */
export function ehPreviewLovable(hostname: string) {
  const host = normalizarHost(hostname);
  if (!host) return false;

  if (dentroDoSufixo(host, "lovableproject.com") || dentroDoSufixo(host, "lovableproject-dev.com")) {
    return true;
  }

  const sufixo = SUFIXOS_PREVIEW.find((s) => dentroDoSufixo(host, s));
  if (!sufixo) return false;

  const primeiro = host.split(".")[0] ?? "";
  if (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(primeiro)) return true;
  if (new RegExp(`^project--${UUID}-dev$`).test(primeiro)) return true;

  // O Preview ao vivo de marca tem exatamente um rótulo de workspace após o host.
  const antesDoSufixo = host.slice(0, -(sufixo.length + 1)).split(".");
  return (
    antesDoSufixo.length === 2 &&
    new RegExp(`^live--${UUID}(?:-thr[_-][a-z0-9]+)?$`).test(antesDoSufixo[0] ?? "") &&
    Boolean(antesDoSufixo[1])
  );
}

/** O servidor local também é ambiente de edição; o domínio publicado nunca é. */
export function ehAmbienteEditor(hostname: string) {
  const host = normalizarHost(hostname);
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]" || ehPreviewLovable(host);
}

export function ambienteEditorAtual() {
  return typeof window !== "undefined" && ehAmbienteEditor(window.location.hostname);
}
