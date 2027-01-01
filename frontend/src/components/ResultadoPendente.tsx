import { formatDate } from "../format";

const paginas: Record<string, string> = {
  totoloto: "SCCartazResult/totolotoNew",
  euromilhoes: "SCCartazResult/",
  eurodreams: "ResultsBoard/EuroDreams",
  totobola: "SCCartazResult/bolaNormal",
  totobola_extra: "SCCartazResult/bolaExtra1",
  lotaria_classica: "SCCartazResult/lotClass",
  lotaria_popular: "SCCartazResult/lotPop",
  m1lhao: "SCCartazResult/m1lhao",
  chuva_milionarios: "SCCartazResult/cmil",
};

export function ResultadoPendente({ game, data }: { game: string; data?: string | null }) {
  if (!data) return null;
  return (
    <p role="status" className="hint">
      A aguardar o resultado de {formatDate(data)}. A consulta é automática enquanto a página estiver visível.
      Confirma a data do concurso antes de conferires a aposta.{" "}
      <a href={`https://www.jogossantacasa.pt/web/${paginas[game]}`} target="_blank" rel="noopener noreferrer">
        Consultar na Santa Casa
      </a>
    </p>
  );
}
