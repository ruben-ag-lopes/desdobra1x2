export function destinoPatrocinio(valor?: string) {
  if (!valor) return null;
  try {
    const url = new URL(valor);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
