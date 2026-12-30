import { formatDate } from "../format";

export function ResultadoPendente({ data }: { data?: string | null }) {
  if (!data) return null;
  return (
    <p role="status" className="hint">
      Falta confirmar o resultado de {formatDate(data)}. Confirma a data do concurso antes de conferires a aposta.
    </p>
  );
}
