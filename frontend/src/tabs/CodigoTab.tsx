import { GameHeading } from "../components/GameHeading";
import { SeletorConcurso } from "../components/SeletorConcurso";
import { useEffect, useState } from "react";
import { conferirCodigo, getUltimoCodigo, type CodeGame } from "../api/client";
import type { ConferirCodigoResponse, UltimoCodigo } from "../api/types";
import { formatDate, mensagemErro } from "../format";
import { ResultadoPendente } from "../components/ResultadoPendente";

interface Props {
  game: CodeGame;
  title: string;
}

function UltimoCodigoCard({ sorteio, anterior = false }: { sorteio: UltimoCodigo; anterior?: boolean }) {
  return (
    <div className="ultimo-sorteio">
      {!anterior && <ResultadoPendente data={sorteio.data_prevista} />}
      <h3>
        {anterior ? "Sorteio anterior" : "Último sorteio"}: {sorteio.concurso} — {formatDate(sorteio.data_sorteio)}
      </h3>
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
                    ? `${p.vencedores_portugal} (PT) / ${p.vencedores_total}`
                    : p.vencedores_total}
                </td>
                <td>{p.valor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details>
        <summary>Códigos premiados ({sorteio.codigos.length})</summary>
        <p>{sorteio.codigos.join(" · ")}</p>
      </details>
    </div>
  );
}

function ResultadoCodigo({ r }: { r: ConferirCodigoResponse }) {
  return r.premio ? (
    <h3>
      Tens prémio: {r.premio.nome} — {r.premio.valor}
    </h3>
  ) : (
    <h3>Sem prémio neste sorteio.</h3>
  );
}

export function CodigoTab({ game, title }: Props) {
  const [sorteio, setSorteio] = useState<UltimoCodigo | null>(null);
  const [sorteioError, setSorteioError] = useState<string | null>(null);
  const [codigo, setCodigo] = useState("");
  const [escolha, setEscolha] = useState("");
  const concurso = escolha || sorteio?.concurso;
  const [resultado, setResultado] = useState<ConferirCodigoResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getUltimoCodigo(game)
      .then(setSorteio)
      .catch((e) => setSorteioError(mensagemErro(e)));
  }, [game]);

  async function handleConferir(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResultado(null);
    try {
      setResultado(await conferirCodigo(game, codigo, concurso));
    } catch (err) {
      setError(mensagemErro(err));
    } finally {
      setLoading(false);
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
      {sorteio && <UltimoCodigoCard sorteio={sorteio} />}
      {sorteio?.anterior && <UltimoCodigoCard sorteio={sorteio.anterior} anterior />}

      <section className="conferir">
        <h3>Conferir o meu código</h3>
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
            Código do bilhete
            <input
              disabled={loading}
              type="text"
              autoComplete="off"
              aria-invalid={!!error}
              aria-describedby={error ? "form-error" : undefined}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              placeholder="QRX13538"
              required
            />
          </label>
          <button className="primary" type="submit" disabled={loading || !concurso}>
            {loading ? "A verificar..." : "Verificar código"}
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
              Concurso {resultado.concurso} — {formatDate(resultado.data_sorteio)}
            </p>
            <ResultadoCodigo r={resultado} />
          </div>
        )}
      </section>
    </div>
  );
}
