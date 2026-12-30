import { useEffect, useState } from "react";
import { generateLotteryTickets, getFrequencia, getLotteryDraw, getUltimoSorteio } from "../api/client";
import { FrequenciaTable } from "../components/FrequenciaTable";
import type { Draw, FrequenciaResponse, LotteryTicket, UltimoSorteio } from "../api/types";
import { CopyButton } from "../components/CopyButton";
import { ConferirAposta } from "../components/ConferirAposta";
import { Caixas } from "../components/Caixas";
import { GameHeading } from "../components/GameHeading";
import { DrawInfo } from "../components/DrawInfo";
import { formatDate, mensagemErro } from "../format";
import { ResultadoPendente } from "../components/ResultadoPendente";

interface Props {
  game: "totoloto" | "euromilhoes" | "eurodreams";
  title: string;
}

function ticketText(t: LotteryTicket): string {
  return `${t.numbers.join(" ")} + ${t.extra_numbers.join(" ")}`;
}

function formatNumber(n: number): string {
  return n.toLocaleString("pt-PT");
}

function UltimoSorteioCard({ sorteio, anterior = false }: { sorteio: UltimoSorteio; anterior?: boolean }) {
  return (
    <div className="ultimo-sorteio">
      {!anterior && <ResultadoPendente data={sorteio.data_prevista} />}
      <h3>
        {anterior ? "Sorteio anterior" : "Último sorteio"}: concurso {sorteio.concurso} —{" "}
        {formatDate(sorteio.data_sorteio)}
      </h3>
      <p className="chave">
        <strong>Chave:</strong>
      </p>
      <Caixas numeros={sorteio.chave} extra={sorteio.chave_extra} />
      <div className="table-scroll">
        <table className="prize-table">
          <thead>
            <tr>
              <th>Prémio</th>
              <th>Vencedores</th>
              <th>Valor</th>
            </tr>
          </thead>
          <tbody>
            {!sorteio.premios.length && (
              <tr>
                <td colSpan={3}>A tabela de prémios ainda não está disponível. Volta a consultar mais tarde.</td>
              </tr>
            )}
            {sorteio.premios.map((p) => (
              <tr key={p.nome}>
                <td>{p.nome}</td>
                <td>
                  {p.vencedores_portugal != null
                    ? `${formatNumber(p.vencedores_portugal)} (PT) / ${formatNumber(p.vencedores_total)}`
                    : formatNumber(p.vencedores_total)}
                </td>
                <td>{p.valor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function LotteryTab({ game, title }: Props) {
  const [count, setCount] = useState(1);
  const [tickets, setTickets] = useState<LotteryTicket[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draw, setDraw] = useState<Draw | null | undefined>(undefined);
  const [drawError, setDrawError] = useState<string | null>(null);
  const [drawAttempt, setDrawAttempt] = useState(0);
  const [sorteio, setSorteio] = useState<UltimoSorteio | null>(null);
  const [sorteioError, setSorteioError] = useState<string | null>(null);
  const [frequencia, setFrequencia] = useState<FrequenciaResponse | null>(null);
  const [frequenciaError, setFrequenciaError] = useState(false);

  useEffect(() => {
    let active = true;
    getLotteryDraw(game)
      .then((result) => {
        if (active) setDraw(result);
      })
      .catch((e) => {
        const ref = mensagemErro(e).match(/\(ref: [a-f0-9]+\)/i)?.[0] ?? "";
        if (active) setDrawError(`Calendário indisponível. ${ref}`);
      });
    return () => {
      active = false;
    };
  }, [game, drawAttempt]);

  useEffect(() => {
    getUltimoSorteio(game)
      .then(setSorteio)
      .catch((e) => setSorteioError(mensagemErro(e)));
    getFrequencia(game)
      .then(setFrequencia)
      .catch(() => setFrequenciaError(true));
  }, [game]);

  async function handleGenerate() {
    setLoading(true);
    setError(null);
    try {
      const res = await generateLotteryTickets(game, count);
      setTickets(res.tickets);
    } catch (e) {
      setError(mensagemErro(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="tab-content">
      <GameHeading title={title}>
        <DrawInfo draw={draw} error={drawError} />
      </GameHeading>
      {drawError && (
        <button
          onClick={() => {
            setDrawError(null);
            setDrawAttempt((attempt) => attempt + 1);
          }}
        >
          Tentar novamente
        </button>
      )}
      <form
        className="controls generator"
        onSubmit={(event) => {
          event.preventDefault();
          handleGenerate();
        }}
      >
        <label>
          N.º de apostas (1 a 20)
          <input
            type="number"
            required
            inputMode="numeric"
            aria-describedby={error ? "form-error" : undefined}
            min={1}
            max={20}
            value={count || ""}
            onChange={(e) => setCount(Number(e.target.value))}
          />
        </label>
        <button type="submit" className="primary" disabled={loading}>
          {loading ? "A gerar..." : count === 1 ? "Gerar aposta" : "Gerar apostas"}
        </button>
      </form>
      {error && (
        <p className="error" role="alert" id="form-error">
          {error}
        </p>
      )}
      <ul className="tickets" aria-live="polite">
        {tickets.map((t, i) => (
          <li key={i}>
            <Caixas numeros={t.numbers} extra={t.extra_numbers} />
            <CopyButton text={ticketText(t)} label="Copiar" />
          </li>
        ))}
      </ul>
      {tickets.length > 0 && <CopyButton text={tickets.map(ticketText).join("\n")} label="Copiar todas" />}

      {!sorteio && !sorteioError && (
        <div role="status">
          <p className="pending">A carregar resultados…</p>
          <div className="skeleton" aria-hidden="true" />
        </div>
      )}
      {sorteioError && (
        <p role="alert" className="error">
          Resultados indisponíveis. {sorteioError} Volta a consultar mais tarde.
        </p>
      )}
      {sorteio && <UltimoSorteioCard sorteio={sorteio} />}
      {sorteio?.anterior && <UltimoSorteioCard sorteio={sorteio.anterior} anterior />}
      <ConferirAposta game={game} sorteio={sorteio} />
      {frequencia && <FrequenciaTable frequencia={frequencia} />}
      {frequenciaError && <p className="hint">Não foi possível obter as frequências dos concursos recentes.</p>}
    </div>
  );
}
