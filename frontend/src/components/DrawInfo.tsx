import { CalendarDays, Clock3 } from "lucide-react";
import type { Draw } from "../api/types";
import { formatDate } from "../format";

interface Props {
  draw: Draw | null | undefined;
  error: string | null;
}

function deadline(value: string) {
  return new Date(value).toLocaleString("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function DrawInfo({ draw, error }: Props) {
  if (error) return <p role="alert">{error}</p>;
  if (draw === undefined)
    return (
      <p className="pending" role="status">
        A carregar concurso ativo…
      </p>
    );
  if (draw === null) return <p role="status">Sem concurso ativo de momento.</p>;
  return (
    <dl className="draw-info" aria-live="polite">
      <div>
        <dt>Concurso</dt>
        <dd>{draw.concurso}</dd>
      </div>
      <div>
        <dt>
          <Clock3 aria-hidden />
          Fecho das apostas
        </dt>
        <dd>{draw.fecha_apostas ? deadline(draw.fecha_apostas) : "Por confirmar"}</dd>
      </div>
      <div>
        <dt>
          <CalendarDays aria-hidden />
          Sorteio
        </dt>
        <dd>{draw.data_sorteio ? formatDate(draw.data_sorteio) : "Por confirmar"}</dd>
      </div>
    </dl>
  );
}
