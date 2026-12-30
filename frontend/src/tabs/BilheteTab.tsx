import { GameHeading } from "../components/GameHeading";
import { SeletorConcurso } from "../components/SeletorConcurso";
import { FrequenciaTable } from "../components/FrequenciaTable";
import { useEffect, useState } from "react";
import { conferirBilhete, getFrequencia, getUltimoBilhete, sugerirBilhete, type TicketGame } from "../api/client";
import type { ConferirBilheteResponse, UltimoBilhete } from "../api/types";
import { CopyButton } from "../components/CopyButton";
import { formatDate, mensagemErro } from "../format";
import { ResultadoPendente } from "../components/ResultadoPendente";

interface Props {
  game: TicketGame;
  title: string;
}

function UltimoBilheteCard({ sorteio, anterior = false }: { sorteio: UltimoBilhete; anterior?: boolean }) {
  return (
    <div className="ultimo-sorteio">
      {!anterior && <ResultadoPendente data={sorteio.data_prevista} />}
      <h3>
        {anterior ? "Sorteio anterior" : "Último sorteio"}: {sorteio.nome_sorteio}
      </h3>
      <p className="hint">
        Extração {sorteio.concurso} — {formatDate(sorteio.data_sorteio)}
      </p>
      <div className="table-scroll">
        <table className="prize-table">
          <thead>
            <tr>
              <th>Prémio</th>
              <th>Bilhete</th>
              <th>Valores</th>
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
                  <strong>{p.bilhete}</strong>
                </td>
                <td>{p.valores.join(" · ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">
        Sequências de {sorteio.sequencias_digitos} algarismos: {sorteio.sequencias.join(" - ")}
      </p>
    </div>
  );
}

function ResultadoBilhete({ r }: { r: ConferirBilheteResponse }) {
  if (r.premio) {
    return (
      <h3>
        Tens prémio: {r.premio.nome} — {r.premio.valores.join(" · ")}
      </h3>
    );
  }
  if (r.sequencia) {
    return (
      <h3>
        Tens uma sequência de {r.sequencia.length} algarismos ({r.sequencia}). Confirma o valor no plano oficial de
        prémios.
      </h3>
    );
  }
  return <h3>Sem prémio nesta extração.</h3>;
}

export function BilheteTab({ game, title }: Props) {
  const [frequencia, setFrequencia] = useState<import("../api/types").FrequenciaResponse | null>(null);
  const [frequencyError, setFrequencyError] = useState(false);
  const [sorteio, setSorteio] = useState<UltimoBilhete | null>(null);
  const [sorteioError, setSorteioError] = useState<string | null>(null);
  const [bilhete, setBilhete] = useState("");
  const [escolha, setEscolha] = useState("");
  const concurso = escolha || sorteio?.concurso;
  const [resultado, setResultado] = useState<ConferirBilheteResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestionError, setSuggestionError] = useState<string | null>(null);
  const [sugestao, setSugestao] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getFrequencia(game)
      .then((value) => {
        if (active) setFrequencia(value);
      })
      .catch(() => {
        if (active) setFrequencyError(true);
      });
    getUltimoBilhete(game)
      .then(setSorteio)
      .catch((e) => setSorteioError(mensagemErro(e)));
    return () => {
      active = false;
    };
  }, [game]);

  async function handleConferir(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResultado(null);
    try {
      setResultado(await conferirBilhete(game, bilhete, concurso));
    } catch (err) {
      setError(mensagemErro(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleSugerir() {
    setSuggesting(true);
    setSuggestionError(null);
    try {
      setSugestao((await sugerirBilhete(game)).bilhete);
    } catch (err) {
      setSuggestionError(mensagemErro(err));
    } finally {
      setSuggesting(false);
    }
  }

  return (
    <div className="tab-content">
      <GameHeading title={title} />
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
      {sorteio && <UltimoBilheteCard sorteio={sorteio} />}
      {sorteio?.anterior && <UltimoBilheteCard sorteio={sorteio.anterior} anterior />}

      <section className="conferir">
        <h3>Conferir o meu bilhete</h3>
        <form
          className="controls"
          onSubmit={handleConferir}
          onChange={() => {
            setResultado(null);
            setError(null);
          }}
        >
          <SeletorConcurso sorteio={sorteio} valor={concurso} escolher={setEscolha} disabled={loading} />
          <label>
            Bilhete (5 algarismos)
            <input
              type="text"
              autoComplete="off"
              aria-invalid={!!error}
              aria-describedby={error ? "form-error" : undefined}
              disabled={loading}
              inputMode="numeric"
              value={bilhete}
              onChange={(e) => setBilhete(e.target.value)}
              placeholder="10138"
              required
            />
          </label>
          <button className="primary" type="submit" disabled={loading || !concurso}>
            {loading ? "A verificar..." : "Verificar bilhete"}
          </button>
        </form>
        {error && (
          <p className="error" role="alert" id="form-error">
            {error}
          </p>
        )}
        {resultado && (
          <div role="status">
            <p>
              Extração {resultado.concurso} — {formatDate(resultado.data_sorteio)}
            </p>
            <ResultadoBilhete r={resultado} />
          </div>
        )}
      </section>

      {frequencyError && <p className="hint">Não foi possível obter as frequências dos concursos recentes.</p>}
      {frequencia && <FrequenciaTable frequencia={frequencia} bilhetes />}

      <section className="conferir">
        <h3>Sugestão de bilhete</h3>
        <div className="controls">
          <button onClick={handleSugerir} disabled={suggesting}>
            {suggesting ? "A gerar…" : "Sugerir bilhete"}
          </button>
        </div>
        {suggestionError && (
          <p className="error" role="alert">
            {suggestionError}
          </p>
        )}
        {sugestao && (
          <p role="status">
            <strong>{sugestao}</strong> <CopyButton text={sugestao} label="Copiar" />
          </p>
        )}
        <p className="hint">Um número ao acaso: a probabilidade de ganhar é a mesma para qualquer bilhete.</p>
      </section>
    </div>
  );
}
