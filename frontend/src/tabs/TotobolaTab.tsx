import { Check, PencilLine, Plus, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  getContestMatches,
  getResumoDisponivel,
  getTotobolaDraws,
  getUltimoConcursoTotobola,
  postDesdobramento,
  postResumo,
} from "../api/client";
import { CopyButton } from "../components/CopyButton";
import { CriteriaDialog } from "../components/CriteriaDialog";
import { GameHeading } from "../components/GameHeading";
import { DrawInfo } from "../components/DrawInfo";
import type {
  Criteria,
  DesdobramentoResponse,
  Draw,
  MatchInput,
  Outcome,
  ResultProbabilities,
  UltimoConcursoTotobola,
} from "../api/types";
import { isCriteriaCustom, loadCriteria, saveCriteria } from "../criteriaProfile";
import { OUTCOMES, pickLabel, togglePick } from "../picks";
import { formatDate, mensagemErro } from "../format";
import { ResultadoPendente } from "../components/ResultadoPendente";

function formatNumber(n: number): string {
  return n.toLocaleString("pt-PT");
}

function UltimoConcursoCard({ concurso, anterior = false }: { concurso: UltimoConcursoTotobola; anterior?: boolean }) {
  return (
    <div className="ultimo-sorteio">
      {!anterior && <ResultadoPendente data={concurso.data_prevista} />}
      <h3>
        {anterior ? "Concurso anterior" : "Último concurso"}: {concurso.concurso} — {formatDate(concurso.data_concurso)}
      </h3>
      <div className="table-scroll">
        <table className="fixtures-table">
          <thead>
            <tr>
              <th>Jogo</th>
              <th>Equipas</th>
              <th>Resultado</th>
            </tr>
          </thead>
          <tbody>
            {concurso.resultados.map((r) => (
              <tr key={r.numero}>
                <td>{r.numero}</td>
                <td>{r.jogo}</td>
                <td>
                  <strong>{r.resultado}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
            {!concurso.premios.length && (
              <tr>
                <td colSpan={3}>A tabela de prémios ainda não está disponível. Volta a consultar mais tarde.</td>
              </tr>
            )}
            {concurso.premios.map((p) => (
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

interface Props {
  game: "totobola" | "totobola_extra";
  title: string;
}

function newMatch(home = "", away = "", competition = ""): MatchInput {
  return {
    id: crypto.randomUUID(),
    home_team: home,
    away_team: away,
    home_country: "Portugal",
    away_country: "Portugal",
    competition_code: null,
    competition,
    home_is_loaned_venue: null,
    manual_home_stats: null,
    manual_away_stats: null,
    manual_h2h: [],
    fixed_results: [],
  };
}

const LOADING_MATCHES = "A obter jogos do concurso…";
const MAX_APOSTAS = 500; // same limit as the backend (app/models.py)
const MAX_JOGOS = 20;

function pickClass(picks: Outcome[]): string {
  return picks.length === 1 ? "fixed" : picks.length === 2 ? "double" : "";
}

function bestPick(p: ResultProbabilities): string {
  if (p.fixed_results.length) return pickLabel(p.fixed_results);
  const top = Math.max(p.prob_home, p.prob_draw, p.prob_away);
  return top === p.prob_home ? "1" : top === p.prob_away ? "2" : "X";
}

function formatProb(p: ResultProbabilities, outcome: Outcome, value: number): string {
  if (p.fixed_results.length === 2 && !p.fixed_results.includes(outcome)) return "—";
  return value.toLocaleString("pt-PT", { style: "percent", minimumFractionDigits: 1 });
}

/** Model id -> numbers (1-based) of the games it predicted; fixed games are left out. */
function modelUsage(probabilities: ResultProbabilities[]): Map<string, number[]> {
  const usage = new Map<string, number[]>();
  probabilities.forEach((p, i) => {
    if (p.fixed_results.length === 1) return;
    usage.set(p.modelo, [...(usage.get(p.modelo) ?? []), i + 1]);
  });
  return usage;
}

export function TotobolaTab({ game, title }: Props) {
  const calculationVersion = useRef(0);
  const fixturesVersion = useRef(0);
  const [draws, setDraws] = useState<Draw[] | null>(null);
  const [drawsError, setDrawsError] = useState<string | null>(null);
  const [matches, setMatches] = useState<MatchInput[]>([]);
  const [matchesStatus, setMatchesStatus] = useState<string | null>(null);
  const [nApostas, setNApostas] = useState(2);
  const [result, setResult] = useState<DesdobramentoResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [criteria, setCriteria] = useState<Criteria>(loadCriteria);
  const [resumoDisponivel, setResumoDisponivel] = useState(false);
  const [resumo, setResumo] = useState<string | null>(null);
  const [resumoLoading, setResumoLoading] = useState(false);
  const [resumoError, setResumoError] = useState<string | null>(null);
  const [ultimoConcurso, setUltimoConcurso] = useState<UltimoConcursoTotobola | null>(null);
  const [ultimoConcursoError, setUltimoConcursoError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getTotobolaDraws()
      .then((items) => {
        if (active) setDraws(items);
      })
      .catch((e) => {
        const ref = mensagemErro(e).match(/\(ref: [a-f0-9]+\)/i)?.[0] ?? "";
        if (active) setDrawsError(`Calendário indisponível. Podes adicionar jogos manualmente. ${ref}`);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    getResumoDisponivel()
      .then((r) => setResumoDisponivel(r.disponivel))
      .catch(() => setResumoDisponivel(false));
  }, []);

  useEffect(() => {
    getUltimoConcursoTotobola(game)
      .then(setUltimoConcurso)
      .catch((e) => setUltimoConcursoError(mensagemErro(e)));
  }, [game]);

  const activeDraw = draws?.find((d) => d.game === game);
  const contestId = activeDraw?.contest_id ?? null;

  function invalidateCalculation() {
    calculationVersion.current++;
    setResult(null);
    setLoading(false);
    setError(null);
    setResumo(null);
    setResumoLoading(false);
    setResumoError(null);
  }

  function loadOfficialMatches() {
    if (!contestId) return;
    const version = ++fixturesVersion.current;
    setMatchesStatus(LOADING_MATCHES);
    getContestMatches(contestId)
      .then((fixtures) => {
        if (version !== fixturesVersion.current) return;
        if (fixtures.length > MAX_JOGOS) {
          setMatchesStatus(`O concurso excede o limite de ${MAX_JOGOS} jogos. A lista foi mantida.`);
          return;
        }
        invalidateCalculation();
        setMatches(fixtures.map((f) => newMatch(f.home_team, f.away_team, f.competition)));
        setMatchesStatus(fixtures.length ? null : "O concurso ainda não tem jogos publicados.");
      })
      .catch((e) => {
        if (version !== fixturesVersion.current) return;
        setMatchesStatus(`Não foi possível obter os jogos automaticamente. ${mensagemErro(e)} Usa «Adicionar jogo».`);
      });
  }

  // Fetch the official fixtures whenever the active contest changes (i.e. on app load/refresh).
  useEffect(() => {
    if (fixturesVersion.current === 0) loadOfficialMatches();
  }, [contestId]); // eslint-disable-line react-hooks/exhaustive-deps

  function editMatches(next: MatchInput[]) {
    // Uma resposta tardia do calendário não deve substituir edições manuais.
    fixturesVersion.current++;
    setMatchesStatus(null);
    invalidateCalculation();
    setMatches(next);
  }

  function updateMatch(id: string, patch: Partial<MatchInput>) {
    editMatches(matches.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }

  function addMatch() {
    if (matches.length < MAX_JOGOS) editMatches([...matches, newMatch()]);
  }

  function applyCriteria(next: Criteria) {
    setCriteria(next);
    saveCriteria(next);
    if (matches.length) handleCalcular(next, !result?.apostas.length);
  }

  const loadingMatches = matchesStatus === LOADING_MATCHES;
  const nFixed = matches.filter((m) => m.fixed_results.length === 1).length;
  const nDouble = matches.filter((m) => m.fixed_results.length === 2).length;
  const nFree = matches.length - nFixed - nDouble;
  const usage = modelUsage(result?.probabilities ?? []);

  async function handleCalcular(criteriaOverride: Criteria = criteria, apenasProbabilidades = false) {
    invalidateCalculation();
    const version = calculationVersion.current;
    setLoading(true);
    try {
      const res = await postDesdobramento(matches, nApostas, activeDraw, criteriaOverride, apenasProbabilidades);
      if (version === calculationVersion.current) setResult(res);
    } catch (e) {
      if (version === calculationVersion.current) setError(mensagemErro(e));
    } finally {
      if (version === calculationVersion.current) setLoading(false);
    }
  }

  async function handleExplicar() {
    if (!result) return;
    const version = calculationVersion.current;
    setResumoLoading(true);
    setResumoError(null);
    try {
      const res = await postResumo(result.probabilities, nApostas);
      if (version === calculationVersion.current) setResumo(res.resumo);
    } catch (e) {
      if (version === calculationVersion.current) setResumoError(mensagemErro(e));
    } finally {
      if (version === calculationVersion.current) setResumoLoading(false);
    }
  }

  return (
    <div className="tab-content">
      <GameHeading title={title} football>
        <DrawInfo draw={draws ? (activeDraw ?? null) : undefined} error={drawsError} />
      </GameHeading>
      {drawsError && (
        <button
          onClick={() => {
            setDrawsError(null);
            setAttempt(attempt + 1);
          }}
        >
          Tentar novamente
        </button>
      )}

      <div className="fixture-heading">
        <h3>Jogos do concurso</h3>
        <button onClick={loadOfficialMatches} disabled={!contestId || loadingMatches}>
          <RefreshCw aria-hidden /> Recarregar jogos
        </button>
      </div>
      {matchesStatus && (
        <p className="hint" role="status">
          {matchesStatus}
        </p>
      )}
      {!matches.length && !drawsError && (!draws || loadingMatches) && <div className="skeleton" aria-hidden="true" />}
      {!matches.length && draws && !contestId && !matchesStatus && (
        <p className="hint">Usa «Adicionar jogo» para inserir as equipas.</p>
      )}
      {matches.length > 0 && (
        <p className="fixture-hint">
          Escolhe um resultado para o fixar em todas as apostas ou dois para uma dupla. Seleciona de novo para desfazer.
        </p>
      )}
      <div className="fixtures">
        {!!matches.length && (
          <div className="match-labels" aria-hidden="true">
            <span>Jogo</span>
            <span>
              Equipa da casa <PencilLine aria-hidden />
            </span>
            <span>
              Equipa visitante <PencilLine aria-hidden />
            </span>
            <span>Resultado</span>
          </div>
        )}
        {matches.map((m, i) => (
          <div key={m.id} className={`match-row ${pickClass(m.fixed_results)}`}>
            <span className="match-number">{m.competition === "Super 14" ? "S14" : i + 1}</span>
            <label className="team-field">
              <span aria-hidden>{m.home_team || "Equipa da casa"}</span>
              <input
                aria-label={`Jogo ${i + 1}, equipa da casa`}
                autoComplete="off"
                placeholder="Equipa da casa"
                value={m.home_team}
                onChange={(e) => updateMatch(m.id, { home_team: e.target.value })}
              />
            </label>
            <span className="versus" aria-hidden="true">
              vs
            </span>
            <label className="team-field">
              <span aria-hidden>{m.away_team || "Equipa visitante"}</span>
              <input
                aria-label={`Jogo ${i + 1}, equipa visitante`}
                autoComplete="off"
                placeholder="Equipa visitante"
                value={m.away_team}
                onChange={(e) => updateMatch(m.id, { away_team: e.target.value })}
              />
            </label>
            <div className="fix-toggle" role="group" aria-label={`Resultado do jogo ${i + 1}, fixo ou dupla`}>
              {OUTCOMES.map((o) => (
                <button
                  key={o}
                  aria-label={o === "1" ? "1, vitória da casa" : o === "X" ? "X, empate" : "2, vitória visitante"}
                  className={m.fixed_results.includes(o) ? "active" : ""}
                  aria-pressed={m.fixed_results.includes(o)}
                  onClick={() => updateMatch(m.id, { fixed_results: togglePick(m.fixed_results, o) })}
                >
                  {m.fixed_results.includes(o) && <Check aria-hidden />}
                  {o}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="selection-summary" role="status">
        {nFixed + nDouble > 0 && `Fixos: ${nFixed} · Duplas: ${nDouble} · Livres: ${nFree}`}
      </p>
      <div className="controls bet-actions">
        <button onClick={addMatch} disabled={matches.length >= MAX_JOGOS}>
          <Plus aria-hidden /> Adicionar jogo
        </button>
        {matches.length >= MAX_JOGOS && <span className="hint">Limite de {MAX_JOGOS} jogos atingido.</span>}
        <label>
          N.º de apostas
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_APOSTAS}
            value={nApostas}
            onChange={(e) => {
              const next = Math.min(MAX_APOSTAS, Math.max(1, Number(e.target.value) || 1));
              if (next !== nApostas) {
                invalidateCalculation();
                setNApostas(next);
              }
            }}
          />
        </label>
        <CriteriaDialog
          matches={matches}
          usage={usage}
          hasDouble={nDouble > 0}
          criteria={criteria}
          onApply={applyCriteria}
          disabled={loading || loadingMatches}
        />
        <button className="primary" onClick={() => handleCalcular()} disabled={loading || matches.length === 0}>
          {loading ? "A calcular…" : "Calcular apostas"}
        </button>
        <button onClick={() => handleCalcular(criteria, true)} disabled={loading || matches.length === 0}>
          Calcular probabilidades
        </button>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {loading && (
        <p className="pending" role="status">
          A calcular as probabilidades dos jogos…
        </p>
      )}
      {result && (
        <div className="result">
          <span className="sr-only" role="status">
            Cálculo concluído.
          </span>
          <div className="result-heading">
            <h3>
              Probabilidades calculadas
              {isCriteriaCustom(criteria) && <span className="custom-tag">critérios personalizados</span>}
            </h3>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Jogo</th>
                  <th>1</th>
                  <th>X</th>
                  <th>2</th>
                  <th>Palpite</th>
                </tr>
              </thead>
              <tbody>
                {result.probabilities.map((p, i) =>
                  p.fixed_results.length === 1 ? (
                    <tr key={p.match_id} className="fixed">
                      <td>
                        {i + 1}. {p.home_team} vs {p.away_team}
                      </td>
                      <td colSpan={3}>fixo pelo utilizador</td>
                      <td>
                        <strong>{bestPick(p)}</strong>
                      </td>
                    </tr>
                  ) : (
                    <tr
                      key={p.match_id}
                      className={pickClass(p.fixed_results)}
                      title={
                        p.probs_modelo
                          ? `Modelo antes da dupla: 1 ${(p.probs_modelo[0] * 100).toFixed(0)}% · X ${(p.probs_modelo[1] * 100).toFixed(0)}% · 2 ${(p.probs_modelo[2] * 100).toFixed(0)}%`
                          : undefined
                      }
                    >
                      <td>
                        {i + 1}. {p.home_team} vs {p.away_team}
                        {p.historico_ate && (
                          <div className="hint">
                            Histórico até {formatDate(p.historico_ate[0])} (casa) e {formatDate(p.historico_ate[1])} (fora)
                          </div>
                        )}
                        {p.low_confidence && (
                          <div className="hint">Estimativa de baixa confiança · Dados insuficientes sobre as equipas</div>
                        )}
                      </td>
                      <td>{formatProb(p, "1", p.prob_home)}</td>
                      <td>{formatProb(p, "X", p.prob_draw)}</td>
                      <td>{formatProb(p, "2", p.prob_away)}</td>
                      <td>
                        <strong>{bestPick(p)}</strong>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
          {resumoDisponivel && (
            <div className="resumo-ia">
              <button onClick={handleExplicar} disabled={resumoLoading}>
                {resumoLoading ? "A gerar resumo..." : "Explicar este desdobramento"}
              </button>
              {resumoError && (
                <p className="error" role="alert">
                  {resumoError}
                </p>
              )}
              {resumo && (
                <>
                  <p>{resumo}</p>
                  <p className="hint">Resumo gerado por IA, pode conter imprecisões.</p>
                </>
              )}
            </div>
          )}

          {result.apostas.length > 0 && (
            <>
              <h3>Desdobramento ({result.apostas.length} apostas)</h3>
              <div className="controls">
                <CopyButton
                  text={result.apostas.map((a) => a.join(" ")).join("\n")}
                  label="Copiar apostas (1 por linha)"
                />
                <CopyButton
                  text={result.apostas.map((a) => a.join("\t")).join("\n")}
                  label="Copiar para folha de cálculo"
                />
                <CopyButton
                  text={result.probabilities
                    .map(
                      (p, j) => `${j + 1}. ${p.home_team}-${p.away_team}: ${result.apostas.map((a) => a[j]).join(" ")}`,
                    )
                    .join("\n")}
                  label="Copiar jogo a jogo"
                />
              </div>
              <div className="table-scroll" tabIndex={0} role="region" aria-label="Apostas por jogo">
                <table className="bets-table">
                  <thead>
                    <tr>
                      <th aria-label="Aposta">#</th>
                      {result.probabilities.map((p, j) => (
                        <th
                          key={p.match_id}
                          className={pickClass(p.fixed_results)}
                          title={`${p.home_team}-${p.away_team}`}
                        >
                          {j + 1}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.apostas.map((aposta, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        {aposta.map((o, j) => (
                          <td key={j} className={pickClass(result.probabilities[j].fixed_results)}>
                            {o}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {!ultimoConcurso && !ultimoConcursoError && (
        <p className="pending" role="status">
          A carregar resultados…
        </p>
      )}
      {ultimoConcursoError && (
        <p role="alert" className="error">
          Resultados indisponíveis. {ultimoConcursoError} Volta a consultar mais tarde.
        </p>
      )}
      {ultimoConcurso && <UltimoConcursoCard concurso={ultimoConcurso} />}
      {ultimoConcurso?.anterior && <UltimoConcursoCard concurso={ultimoConcurso.anterior} anterior />}
    </div>
  );
}
