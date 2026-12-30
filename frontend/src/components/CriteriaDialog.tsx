import { Info, SlidersHorizontal, X } from "lucide-react";
import { mensagemErro } from "../format";
import { useRef, useState } from "react";
import { getCriterios } from "../api/client";
import type { Criteria, CriterionId, ModelCriteria, Shares } from "../api/types";
import { customOnly, emptyCriteria, isCriteriaCustom } from "../criteriaProfile";
import {
  ALL_IDS,
  defaultShares,
  fullWeights,
  sameShares,
  setShare,
  sharesFromMultipliers,
  sharesToMultipliers,
  TRAINED_IDS,
} from "../shares";

interface Props {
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
  elo: "Pontuação que mede a força de cada equipa e se atualiza depois de cada jogo (ganhar a um adversário forte vale mais). A diferença entre as duas equipas é, em regra, o fator mais importante da previsão.",
  casa: "A vantagem de jogar em casa: as equipas costumam marcar mais e perder menos no seu estádio.",
  ataque: "Golos marcados por cada equipa nos últimos 8 jogos.",
  defesa: "Golos sofridos por cada equipa nos últimos 8 jogos. Quantos menos, mais forte a defesa.",
  h2h: "Resultados dos últimos 5 jogos entre as duas equipas.",
};

const WEIGHT_NOTE =
  "O peso de cada critério é a parte da variação das probabilidades que se deve a ele, medida nos jogos mais recentes.";

/** What the dialog shows when opened: the user's saved shares, else the predefined ones. */
function initialDraft(criteria: Criteria, defaults: Shares, full: Record<CriterionId, number>): Shares {
  const saved = criteria.partilhas;
  const total = ALL_IDS.reduce((sum, i) => sum + (saved[i] ?? 0), 0);
  if (Object.keys(saved).length === ALL_IDS.length && total === 100) return saved;
  if (Object.keys(customOnly(criteria.multiplicadores)).length > 0) {
    return sharesFromMultipliers(criteria.multiplicadores, full);
  }
  return defaults;
}

export function CriteriaDialog({ usage, hasDouble, criteria, onApply, disabled }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [models, setModels] = useState<ModelCriteria[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Shares>({});
  const [showInfo, setShowInfo] = useState(false);

  const current = criteria ?? emptyCriteria();
  const trained = (models ?? []).filter((m) => m.criterios.some((c) => c.id && TRAINED_IDS.has(c.id)));
  const independent = trained.length === 0;
  const editable = !independent || usage.size === 0;
  const defaults = independent ? Object.fromEntries(ALL_IDS.map((id) => [id, 100])) : defaultShares(trained, usage);
  const full = fullWeights(trained, usage);
  const rows = ALL_IDS;
  const applied = independent
    ? Object.fromEntries(ALL_IDS.map((id) => [id, Math.round((current.multiplicadores[id] ?? 1) * 100)]))
    : initialDraft(current, defaults, full);
  const changed = !sameShares(draft, applied);
  const canReset = isCriteriaCustom(current) || !sameShares(draft, defaults);

  function open() {
    dialogRef.current?.showModal();
    setModels(null);
    setError(null);
    setShowInfo(false);
    if (!usage.size) {
      setModels([]);
      setDraft(applied);
      return;
    }
    getCriterios([...usage.keys()])
      .then((list) => {
        const used = list.filter((m) => m.criterios.some((c) => c.id && TRAINED_IDS.has(c.id)));
        setDraft(used.length ? initialDraft(current, defaultShares(used, usage), fullWeights(used, usage)) : applied);
        setModels(list);
      })
      .catch((e) => setError(mensagemErro(e)));
  }

  function apply(next: Shares | null) {
    // Choosing the predefined shares again is the same as resetting: back to the validated models.
    const reset = next === null || sameShares(next, defaults);
    const multiplicadores = reset
      ? {}
      : independent
        ? customOnly(Object.fromEntries(ALL_IDS.map((id) => [id, (next[id] ?? 100) / 100])))
        : sharesToMultipliers(next, full);
    onApply?.({
      multiplicadores,
      pesosAntigos: reset ? {} : current.pesosAntigos,
      partilhas: independent || reset || Object.keys(multiplicadores).length === 0 ? {} : next,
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
        {models && !editable && <p className="hint">Estes jogos usam Elo direto ou estimativas sem histórico.</p>}
        {models && independent && editable && (
          <p className="hint">
            Ajusta a influência de cada critério nos modelos treinados. 100% mantém a influência original e 0% anula-a.
          </p>
        )}

        {models && editable && (
          <>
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
                        onChange={(e) =>
                          setDraft(
                            independent
                              ? { ...draft, [id]: Number(e.target.value) }
                              : setShare(draft, id, Number(e.target.value)),
                          )
                        }
                      />
                      <output htmlFor={`share-${id}`}>{draft[id] ?? 0}%</output>
                    </div>
                  )}
                </div>
              ))}
              {!independent && (
                <div className="criteria-grid-row total">
                  <span>Total</span>
                  <span>100%</span>
                  <span>{onApply ? "100%" : ""}</span>
                </div>
              )}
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
                    Um critério a 0% nas previsões predefinidas (por exemplo, o ataque nas ligas de clubes) só passa a
                    contar quando lhe dás peso. O efeito de cada alteração é medido num modelo que usa os cinco
                    critérios e somado à previsão predefinida.
                  </dd>
                </div>
              </dl>
            )}

            <footer className="criteria-footer">
              {sources.map((dados) => (
                <p key={dados}>Dados: {dados}</p>
              ))}
              {!independent && <p>{WEIGHT_NOTE}</p>}
            </footer>
          </>
        )}
      </dialog>
    </>
  );
}
