import { concursoDisponivel } from "../components/concurso";
import { SeletorConcurso } from "../components/SeletorConcurso";
import { useRef, useState } from "react";
import { conferirAposta } from "../api/client";
import type { ConferirResponse, UltimoSorteio } from "../api/types";
import { formatDate, mensagemErro } from "../format";
import { caixaCompleta, montarAposta } from "./aposta";
import { Caixas } from "./Caixas";

interface Props {
  sorteio: UltimoSorteio | null;
  game: "totoloto" | "euromilhoes" | "eurodreams";
}

// How many numbers and extra numbers each game has, and the highest value of each (the API checks them again).
const CONTAGEM = {
  totoloto: { numeros: 5, extra: 1, max: 49, maxExtra: 13 },
  euromilhoes: { numeros: 5, extra: 2, max: 50, maxExtra: 12 },
  eurodreams: { numeros: 6, extra: 1, max: 40, maxExtra: 5 },
};

function Resultado({ r }: { r: ConferirResponse }) {
  const dataSorteio = formatDate(r.data_sorteio);
  const acertos = r.acertos.length > 0 ? r.acertos.join(" ") : "nenhum";
  const acertosExtra = r.acertos_extra.length > 0 ? ` + ${r.acertos_extra.join(" ")}` : "";

  if (!r.tabela_disponivel) {
    return (
      <p className="hint">
        A tabela de prémios do concurso {r.concurso} ({dataSorteio}) ainda não está disponível. Volta a verificar mais
        tarde.
      </p>
    );
  }

  return (
    <div className="ultimo-sorteio">
      <Caixas numeros={r.numeros} extra={r.numeros_extra} neutra />
      {r.premio ? (
        <h3>
          Tens prémio: {r.premio.nome} — {r.premio.valor}
        </h3>
      ) : (
        <h3>Sem prémio neste concurso.</h3>
      )}
      <p>
        Concurso {r.concurso} ({dataSorteio}). Acertaste nos números: {acertos}
        {acertosExtra}.
      </p>
    </div>
  );
}

export function ConferirAposta({ game, sorteio }: Props) {
  const { numeros, extra, max, maxExtra } = CONTAGEM[game];
  const caixas = useRef<(HTMLInputElement | null)[]>([]);
  // One box per number: the main numbers first, then the extra ones.
  const [valores, setValores] = useState<string[]>(Array(numeros + extra).fill(""));
  const [escolha, setEscolha] = useState("");
  const concurso = concursoDisponivel(sorteio, escolha);
  const [resultado, setResultado] = useState<ConferirResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function mudar(i: number, valor: string) {
    const limpo = valor.replace(/\D/g, "").slice(0, 2);
    setValores(valores.map((v, j) => (j === i ? limpo : v)));
    // Moves on only while typing forward: correcting or deleting a box must not jump away from it.
    if (limpo.length > valores[i].length && caixaCompleta(limpo, i >= numeros ? maxExtra : max)) {
      caixas.current[i + 1]?.focus();
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const aposta = montarAposta(valores, numeros);
    setLoading(true);
    setError(null);
    setResultado(null);
    try {
      setResultado(await conferirAposta(game, aposta, concurso));
    } catch (err) {
      setError(mensagemErro(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="conferir">
      <h3>Conferir a minha aposta</h3>
      <form
        onSubmit={handleSubmit}
        onChange={() => {
          setResultado(null);
          setError(null);
        }}
      >
        <SeletorConcurso sorteio={sorteio} valor={concurso} escolher={setEscolha} disabled={loading} />
        <p className="hint" id="key-help">
          Números de 1 a {max} · {extra > 1 ? "Estrelas" : "Extra"} de 1 a {maxExtra}
        </p>
        <div className="caixas entrada" role="group" aria-label="Números e extras">
          {valores.map((v, i) => (
            <input
              key={i}
              ref={(el) => {
                caixas.current[i] = el;
              }}
              className={i >= numeros ? "caixa extra" : "caixa"}
              disabled={loading}
              inputMode="numeric"
              autoComplete="off"
              aria-describedby={error ? "key-help key-error" : "key-help"}
              value={v}
              onChange={(e) => mudar(i, e.target.value)}
              aria-label={i >= numeros ? `Extra ${i - numeros + 1}` : `Número ${i + 1}`}
              required
            />
          ))}
        </div>
        <div className="controls">
          <button type="submit" disabled={loading || !concurso}>
            {loading ? "A verificar..." : "Verificar aposta"}
          </button>
        </div>
      </form>
      {error && (
        <p className="error" id="key-error" role="alert">
          {error}
        </p>
      )}
      <div role="status">{resultado && <Resultado r={resultado} />}</div>
    </section>
  );
}
