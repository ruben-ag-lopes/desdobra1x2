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
import { DrawInfo } from "../components/DrawInfo";
import { ProbabilityEditor } from "../components/ProbabilityEditor";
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
import { formatDate } from "../format";

function formatNumber(n: number): string {
  return n.toLocaleString("pt-PT");
}

function UltimoConcursoCard({ concurso, anterior = false }: { concurso: UltimoConcursoTotobola; anterior?: boolean }) {
  return (
    <div className="ultimo-sorteio">
      <h3>
        {anterior ? "Concurso anterior" : "Último concurso"}: {concurso.concurso} — {formatDate(concurso.data_concurso)}
      </h3>
      <div className="table-scroll">
        <table className="prize-table">
          <thead>
            <tr>
              <th>Jogo</th>
              <th></th>
              <th>Result.</th>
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
  return `${(value * 100).toFixed(1)}%`;
}

/** Model id -> numbers (1-based) of the games it predicted; fixed games are left out. */
function modelUsage(probabilities: ResultProbabilities[]): Map<string, number[]> {
  const usage = new Map<string, number[]>();
  probabilities.forEach((p, i) => {
    if (p.fixed_results.length === 1 || p.modelo === "manual") return;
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
  const [nApostas, setNApostas] = useState(4);
  const [result, setResult] = useState<DesdobramentoResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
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
      .then((items) => { if (active) setDraws(items); })
      .catch((e) => {
        const ref = String(e).match(/\(ref: [a-f0-9]+\)/i)?.[0] ?? "";
        if (active) setDrawsError(`Calendário indisponível. Podes adicionar jogos manualmente. ${ref}`);
      });
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    getResumoDisponivel()
      .then((r) => setResumoDisponivel(r.disponivel))
      .catch(() => setResumoDisponivel(false));
  }, []);

  useEffect(() => {
    setUltimoConcurso(null);
    setUltimoConcursoError(null);
    getUltimoConcursoTotobola(game)
      .then(setUltimoConcurso)
      .catch((e) => setUltimoConcursoError(String(e)));
  }, [game]);

  const activeDraw = draws?.find((d) => d.game === game);
  const contestId = activeDraw?.contest_id ?? null;

  function invalidateCalculation() {
    calculationVersion.current++;
    setEditing(false);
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
    setMatchesStatus("A obter jogos do concurso...");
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
        setMatchesStatus(`Não foi possível obter os jogos automaticamente (${e}). Adiciona-os com "+ Adicionar jogo".`);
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
    editMatches(matches.map((m) => (m.id === id ? { ...m, ...patch, manual_1x2: undefined } : m)));
  }

  function addMatch() {
    if (matches.length < MAX_JOGOS) editMatches([...matches, newMatch()]);
  }

  function applyCriteria(next: Criteria) {
    setCriteria(next);
    saveCriteria(next);
    handleCalcular(next, result?.apostas.length === 0);
  }

  const nFixed = matches.filter((m) => m.fixed_results.length === 1).length;
  const nDouble = matches.filter((m) => m.fixed_results.length === 2).length;
  const nFree = matches.length - nFixed - nDouble;
  const usage = modelUsage(result?.probabilities ?? []);

  async function handleCalcular(criteriaOverride: Criteria = criteria, apenasProbabilidades = false, inputs = matches) {
    invalidateCalculation();
    const version = calculationVersion.current;
    setLoading(true);
    try {
      const res = await postDesdobramento(inputs, nApostas, activeDraw, criteriaOverride, apenasProbabilidades);
      if (version === calculationVersion.current) setResult(res);
    } catch (e) {
      if (version === calculationVersion.current) setError(String(e));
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
      if (version === calculationVersion.current) setResumoError(String(e));
    } finally {
      if (version === calculationVersion.current) setResumoLoading(false);
    }
  }

  return (
    <div className="tab-content">
      <h2>{title}</h2>

      <DrawInfo draw={draws ? (activeDraw ?? null) : undefined} error={drawsError} />
      {drawsError && (
        <button onClick={() => { setDrawsError(null); setAttempt(attempt + 1); }}>Tentar novamente</button>
      )}

      {matchesStatus && <p className="hint">{matchesStatus}</p>}
      <div className="controls">
        <button onClick={loadOfficialMatches} disabled={!contestId}>
          Recarregar jogos do concurso
        </button>
      </div>
      {matches.length > 0 && (
        <p className="hint">
          Um resultado escolhido fica fixo em todas as apostas. Dois resultados formam uma dupla: as apostas só usam
          esses dois. Clica outra vez para desfazer.{" "}
          {nFixed + nDouble > 0 && `${nFixed} fixo(s) · ${nDouble} dupla(s) · ${nFree} livre(s).`}
        </p>
      )}

      {matches.map((m, i) => (
        <div key={m.id} className={`match-row ${pickClass(m.fixed_results)}`}>
          <span className="match-number">{m.competition === "Super 14" ? "S14" : i + 1}{m.manual_1x2 && "*"}</span>
          <input
            placeholder="Equipa da casa"
            value={m.home_team}
            onChange={(e) => updateMatch(m.id, { home_team: e.target.value })}
          />
          <span>vs</span>
          <input
            placeholder="Equipa visitante"
            value={m.away_team}
            onChange={(e) => updateMatch(m.id, { away_team: e.target.value })}
          />
          <div className="fix-toggle" role="group" aria-label="Escolher resultado (fixo ou dupla)">
            {OUTCOMES.map((o) => (
              <button
                key={o}
                className={m.fixed_results.includes(o) ? "active" : ""}
                aria-pressed={m.fixed_results.includes(o)}
                onClick={() => updateMatch(m.id, { fixed_results: togglePick(m.fixed_results, o) })}
              >
                {o}
              </button>
            ))}
          </div>
        </div>
      ))}

      {matches.some((m) => m.manual_1x2) && (
        <p className="hint">* Percentagens manuais. Alterar equipas ou sinais repõe o modelo nesse jogo.</p>
      )}
      <div className="controls">
        <button onClick={addMatch} disabled={matches.length >= MAX_JOGOS}>
          + Adicionar jogo
        </button>
        {matches.length >= MAX_JOGOS && <span className="hint">Limite de {MAX_JOGOS} jogos atingido.</span>}
        <label>
          Nº de apostas no desdobramento:
          <input
            type="number"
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
        <button onClick={() => handleCalcular()} disabled={loading || editing || matches.length === 0}>
          {loading ? "A calcular..." : "Calcular"}
        </button>
        <button onClick={() => handleCalcular(criteria, true)} disabled={loading || editing || matches.length === 0}>
          Calcular probabilidades
        </button>
      </div>

      {error && <p className="error">{error}</p>}

      {result && editing && (
        <ProbabilityEditor matches={matches} probabilities={result.probabilities}
          onCancel={() => setEditing(false)}
          onApply={(next) => {
            setMatches(next);
            handleCalcular(criteria, result.apostas.length === 0, next);
          }}
        />
      )}
      {result && !editing && (
        <div className="result">
          <div className="result-heading">
            <h3>
              Probabilidades calculadas
              {isCriteriaCustom(criteria) && <span className="custom-tag">critérios personalizados</span>}
            </h3>
            {nFixed < matches.length && <button onClick={() => setEditing(true)}>Editar probabilidades</button>}
            {usage.size > 0 && (
              <CriteriaDialog
                usage={usage}
                hasDouble={result.probabilities.some((p) => p.fixed_results.length === 2)}
                criteria={criteria}
                onApply={applyCriteria}
              />
            )}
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
                        {p.modelo === "manual" && <strong> · Manual</strong>}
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
              {resumoError && <p className="error">{resumoError}</p>}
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
              <CopyButton text={result.apostas.map((a) => a.join(" ")).join("\n")} label="Copiar apostas (1 por linha)" />
              <CopyButton
                text={result.apostas.map((a) => a.join("\t")).join("\n")}
                label="Copiar para folha de cálculo"
              />
              <CopyButton
                text={result.probabilities
                  .map((p, j) => `${j + 1}. ${p.home_team}-${p.away_team}: ${result.apostas.map((a) => a[j]).join(" ")}`)
                  .join("\n")}
                label="Copiar jogo a jogo"
              />
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    {result.probabilities.map((p, j) => (
                      <th key={p.match_id} className={pickClass(p.fixed_results)} title={`${p.home_team}-${p.away_team}`}>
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

      {ultimoConcursoError && <p className="hint">Não foi possível obter o último concurso ({ultimoConcursoError}).</p>}
      {ultimoConcurso && <UltimoConcursoCard concurso={ultimoConcurso} />}
      {ultimoConcurso?.anterior && <UltimoConcursoCard concurso={ultimoConcurso.anterior} anterior />}
    </div>
  );
}
