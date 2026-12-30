import { Info, SlidersHorizontal, X } from "lucide-react";
import { mensagemErro } from "../format";
import { useRef, useState } from "react";
import { getCriterios, postCriterios } from "../api/client";
import type { Criteria, CriterionId, MatchInput, ModelCriteria, Shares } from "../api/types";
import { customOnly, emptyCriteria, isCriteriaCustom } from "../criteriaProfile";
import {
  ALL_IDS,
  defaultShares,
  fullWeights,
  sameShares,
  setShare,
  sharesFromMultipliers,
  sharesToMultipliers,
  TOTOBOLA_DEFAULTS,
  TRAINED_IDS,
} from "../shares";

interface Props {
  matches?: MatchInput[];
  /** Model ids used in the current result, with the (1-based) numbers of the games each one predicted. */
  usage: Map<string, number[]>;
  hasDouble: boolean;
  disabled?: boolean;
  /** The user's criteria; together with onApply, shows the personalisable column. */
  criteria?: Criteria;
  /** Called with the user's criteria when they apply or reset; the caller recalculates. */
  onApply?: (criteria: Criteria) => void;
}

const LABEL: Record<CriterionId, string> = {
  elo: "Força das equipas (Elo)",
  casa: "Fator casa",
  ataque: "Ataque recente",
  defesa: "Defesa recente",
  h2h: "Confronto direto",
};

const INFO: Record<CriterionId, string> = {
  elo: "Cada equipa começa com 1500 pontos. Antes de cada jogo, calculamos D = Elo da casa − Elo do visitante + vantagem de campo. A pontuação esperada da equipa da casa é E = 1 / (1 + 10^(−D/400)). Uma vitória vale 1 ponto, um empate 0,5 e uma derrota 0.",
  casa: "Na atualização do Elo somamos 60 pontos aos clubes da casa e 100 às seleções anfitriãs. Em campo neutro somamos zero. Na previsão, o modelo estima o efeito de jogar em casa a partir dos resultados históricos da competição.",
  ataque: "Para cada equipa, dividimos os golos marcados pelo número de jogos anteriores, até oito. Por exemplo, 12 golos em oito jogos dão 1,5 por jogo. O modelo de Poisson combina esta média com a defesa adversária para estimar os golos esperados.",
  defesa: "Calculamos a média de golos sofridos nos últimos oito jogos disponíveis. Uma média menor indica uma defesa mais eficaz. Ao reduzir este peso, aproximas o valor de cada equipa da média de referência do modelo.",
  h2h: "Usamos a média da diferença de golos nos últimos cinco encontros disponíveis, sempre na perspetiva de quem joga agora em casa. Uma vitória por 2–0 e uma derrota por 0–1 dão (2 − 1) / 2 = 0,5. Sem encontros anteriores, usamos zero.",
};

/** What the dialog shows when opened: the user's saved shares, else the predefined ones. */
function initialDraft(criteria: Criteria, defaults: Shares, full: Record<CriterionId, number>): Shares {
  const saved = criteria.partilhas;
  const total = ALL_IDS.reduce((sum, i) => sum + (saved[i] ?? 0), 0);
  if (ALL_IDS.every((id) => saved[id] !== undefined) && total === 100) {
    return Object.fromEntries(ALL_IDS.map((id) => [id, saved[id]]));
  }
  if (Object.keys(customOnly(criteria.multiplicadores)).length > 0) {
    const shares = sharesFromMultipliers(criteria.multiplicadores, full);
    if (ALL_IDS.some((id) => shares[id])) return shares;
  }
  return defaults;
}

export function CriteriaDialog({ matches, usage, hasDouble, criteria, onApply, disabled }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const requestId = useRef(0);
  const [models, setModels] = useState<ModelCriteria[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Shares>({});
  const [emptyField, setEmptyField] = useState<CriterionId | null>(null);
  const beforeTyping = useRef<Shares>({});
  const [showInfo, setShowInfo] = useState(false);

  const current = criteria ?? emptyCriteria();
  const trained = (models ?? []).filter((m) => m.criterios.some((c) => c.id && TRAINED_IDS.has(c.id)));
  const defaults = matches ? TOTOBOLA_DEFAULTS : defaultShares(trained, usage);
  const editable = trained.length > 0 && ALL_IDS.some((id) => defaults[id]);
  const full = fullWeights(trained, usage);
  const rows = ALL_IDS;
  const applied = initialDraft(current, defaults, full);
  const changed = !sameShares(draft, applied);
  const canReset = isCriteriaCustom(current) || !sameShares(draft, defaults);

  function open() {
    dialogRef.current?.showModal();
    setModels(null);
    setError(null);
    setShowInfo(false);
    setEmptyField(null);
    const id = ++requestId.current;
    const request = usage.size ? getCriterios([...usage.keys()]) : postCriterios(matches ?? []);
    request
      .then((list) => {
        if (id !== requestId.current) return;
        const used = list.filter((m) => m.criterios.some((c) => c.id && TRAINED_IDS.has(c.id)));
        const preset = matches ? TOTOBOLA_DEFAULTS : defaultShares(used, usage);
        setDraft(initialDraft(current, preset, fullWeights(used, usage)));
        setModels(list);
      })
      .catch((e) => {
        if (id === requestId.current) setError(mensagemErro(e));
      });
  }

  function apply(next: Shares | null) {
    const reset = next === null || sameShares(next, defaults);
    const multiplicadores = reset ? {} : sharesToMultipliers(next, full);
    onApply?.({
      multiplicadores,
      pesosAntigos: reset ? {} : current.pesosAntigos,
      partilhas: reset ? {} : next,
    });
    dialogRef.current?.close();
  }

  // One line per distinct data source (the text already names the league).
  const sources = [...new Set(trained.map((m) => m.dados).filter(Boolean))];

  return (
    <>
      <button onClick={open} disabled={disabled}>
        <SlidersHorizontal aria-hidden /> Editar critérios{isCriteriaCustom(current) && " (personalizados)"}
      </button>
      <dialog
        ref={dialogRef}
        className="criteria-dialog"
        aria-label="Critérios das previsões"
        onClick={(e) => e.target === dialogRef.current && dialogRef.current?.close()}
      >
        <header>
          <h3>Critérios das previsões</h3>
          <button aria-label="Fechar" onClick={() => dialogRef.current?.close()}>
            <X aria-hidden />
          </button>
        </header>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {!models && !error && <p className="hint">A carregar...</p>}
        {models && !editable && <p className="hint">Sem pesos disponíveis para estes jogos.</p>}

        {models && editable && (
          <>
            <p className="hint">
              Ao ajustar um peso, os restantes repartem a diferença para manter o total em 100%.
            </p>
            <div className="criteria-grid">
              <div className="criteria-grid-row head">
                <span>Critério</span>
                <span>Predefinido</span>
                <span>{onApply ? "Personalizado" : ""}</span>
              </div>
              {rows.map((id) => (
                <div className="criteria-grid-row" key={id}>
                  <label htmlFor={`share-${id}`}>{LABEL[id]}</label>
                  <span className="default-share">{defaults[id]}%</span>
                  {onApply && (
                    <div className="custom-share">
                      <input
                        id={`share-${id}`}
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={draft[id] ?? 0}
                        onChange={(e) => setDraft(setShare(draft, id, Number(e.target.value)))}
                      />
                      <div className="share-value">
                        <input
                          type="number"
                          inputMode="numeric"
                          aria-label={`Peso de ${LABEL[id]} em percentagem`}
                          min={0}
                          max={100}
                          step={1}
                          value={emptyField === id ? "" : draft[id] ?? 0}
                          onFocus={(e) => {
                            beforeTyping.current = draft;
                            e.currentTarget.select();
                          }}
                          onChange={(e) => {
                            const value = e.currentTarget.valueAsNumber;
                            if (!Number.isFinite(value)) {
                              setEmptyField(id);
                              return;
                            }
                            setEmptyField(null);
                            // Redistribuir a partir dos pesos iniciais evita arredondamentos a cada algarismo.
                            setDraft(setShare(beforeTyping.current, id, value));
                          }}
                          onBlur={() => setEmptyField(null)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                          }}
                        />
                        <span aria-hidden>%</span>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              <div className="criteria-grid-row total">
                <span>Total</span>
                <span>100%</span>
                <span>{onApply && `${ALL_IDS.reduce((sum, id) => sum + (draft[id] ?? 0), 0)}%`}</span>
              </div>
            </div>

            {onApply && (
              <div className="controls">
                <button className="primary" onClick={() => apply(draft)} disabled={!changed}>
                  {usage.size ? "Aplicar e recalcular" : "Aplicar critérios"}
                </button>
                <button onClick={() => apply(null)} disabled={!canReset}>
                  Repor predefinidos
                </button>
                <button className="link-button" aria-expanded={showInfo} onClick={() => setShowInfo((v) => !v)}>
                  <Info aria-hidden /> Mais informações
                </button>
              </div>
            )}

            {showInfo && (
              <dl className="criteria-info">
                {rows.map((id) => (
                  <div key={id}>
                    <dt>{LABEL[id]}</dt>
                    <dd>{INFO[id]}</dd>
                    {id === "elo" && (
                      <>
                        <dd>
                          A variação é Δ = K × M × (resultado − E). A equipa da casa ganha Δ e a visitante perde Δ.
                          K vale 25 nos clubes e 40 nas seleções. Para uma diferença de g golos, M vale 1 até um golo,
                          1,5 para dois e (11 + g) / 8 a partir de três.
                        </dd>
                        <dd>
                          Por exemplo, com dois clubes de 1500 pontos em campo neutro, E = 0,5. Uma vitória por 2–0
                          transfere 25 × 1,5 × (1 − 0,5) = 18,75 pontos. No início de cada época, os clubes percorrem
                          25% da distância até aos 1500 pontos.
                        </dd>
                        <dd>
                          Para obter 1X2, o modelo Elo calibrado calcula z = β × (Elo da casa − Elo do visitante) / 400
                          + efeito de campo. Com σ(x) = 1 / (1 + e^(-x)), temos P(1) = σ(z − θ), P(2) = σ(−z − θ)
                          e P(X) = 1 − P(1) − P(2). O modelo ajusta β, o efeito de campo e o limiar θ aos jogos da liga.
                        </dd>
                      </>
                    )}
                  </div>
                ))}
                {hasDouble && (
                  <div>
                    <dt>Duplas</dt>
                    <dd>
                      Nos jogos com dois resultados escolhidos, a probabilidade do resultado excluído é repartida pelos
                      dois escolhidos, na proporção de cada um.
                    </dd>
                  </div>
                )}
                <div>
                  <dt>Personalizar</dt>
                  <dd>
                    Os pesos definem a influência pretendida de cada critério. Para os aplicar, medimos quanto variam
                    as probabilidades de 1, X e 2 ao neutralizar cada critério em até 1000 jogos anteriores.
                    Ponderamos cada modelo pelo número de jogos que prevê no boletim. Os jogos com Elo direto ou
                    estimativa de recurso ficam fora deste ajuste.
                  </dd>
                </div>
              </dl>
            )}

            <footer className="criteria-footer">
              {sources.map((dados) => (
                <p key={dados}>Dados: {dados}</p>
              ))}
            </footer>
          </>
        )}
      </dialog>
    </>
  );
}
