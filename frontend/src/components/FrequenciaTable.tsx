import type { FrequenciaResponse } from "../api/types";
import { formatDate } from "../format";

export function FrequenciaTable({
  frequencia,
  bilhetes = false,
}: {
  frequencia: FrequenciaResponse;
  bilhetes?: boolean;
}) {
  const ordenados = [...frequencia.numeros].sort((a, b) => b.saidas - a.saidas || a.numero - b.numero);
  const mais = ordenados.slice(0, 6);
  const menos = [...ordenados].sort((a, b) => a.saidas - b.saidas || a.numero - b.numero).slice(0, 6);
  const numero = (n: number) => (bilhetes ? String(n).padStart(5, "0") : String(n));

  return (
    <section className="frequencia">
      <h3>{bilhetes ? "Frequência dos números do 1.º prémio" : "Números mais e menos extraídos"}</h3>
      <p className="hint">
        Últimos {frequencia.n_sorteios} sorteios disponíveis, desde {formatDate(frequencia.desde)}. Cada sorteio é
        independente e os resultados anteriores não garantem acertos futuros.
        {bilhetes && " A tabela inclui os números que saíram no período."}
      </p>
      {!mais.length ? (
        <p className="hint">Ainda não há números para mostrar neste período.</p>
      ) : (
        <div className="table-scroll">
          <table aria-label="Frequência por número, por ordem de extrações">
            <thead>
              <tr>
                <th>Mais extraídos</th>
                <th>Vezes</th>
                <th>Menos extraídos{bilhetes ? " entre os extraídos" : ""}</th>
                <th>Vezes</th>
              </tr>
            </thead>
            <tbody>
              {mais.map((item, index) => (
                <tr key={item.numero}>
                  <td>{numero(item.numero)}</td>
                  <td>{item.saidas}</td>
                  <td>{menos[index] ? numero(menos[index].numero) : "—"}</td>
                  <td>{menos[index]?.saidas ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
