import { destinoPatrocinio } from "./patrocinioUrl";

export function Patrocinio() {
  const nome = import.meta.env.VITE_PATROCINIO_NOME?.trim();
  const url = destinoPatrocinio(import.meta.env.VITE_PATROCINIO_URL);
  if (import.meta.env.VITE_PATROCINIO_ATIVO !== "true" || !nome || !url) return null;
  return (
    <aside className="patrocinio" aria-label="Publicidade">
      <span className="hint">Publicidade</span>
      <a href={url} rel="sponsored nofollow noopener noreferrer" target="_blank">{nome} ↗</a>
    </aside>
  );
}
