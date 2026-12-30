export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-PT");
}

// The API errors look like "400: {"detail":"..."}": show only the message.
export function mensagemErro(e: unknown): string {
  const texto = (e instanceof Error ? e.message : String(e)).replace(/^\d+: /, "");
  try {
    const detail = JSON.parse(texto).detail;
    return typeof detail === "string" ? detail : "Verifica os dados introduzidos e tenta novamente.";
  } catch {
    return e instanceof TypeError || texto.startsWith("<")
      ? "Não foi possível contactar o serviço. Verifica a ligação e tenta novamente."
      : texto;
  }
}
