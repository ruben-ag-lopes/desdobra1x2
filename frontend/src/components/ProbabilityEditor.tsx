import { useState } from "react";
import type { MatchInput, ResultProbabilities } from "../api/types";
import { OUTCOMES } from "../picks";

interface Props {
  matches: MatchInput[];
  probabilities: ResultProbabilities[];
  onApply: (next: MatchInput[]) => void;
  onCancel: () => void;
}

function initialValues(p: ResultProbabilities) {
  const values = [p.prob_home, p.prob_draw, p.prob_away].map((v) => Math.round(v * 1000));
  const largest = values.indexOf(Math.max(...values));
  values[largest] += 1000 - values.reduce((a, b) => a + b);
  return values.map((v) => String(v / 10));
}

export function ProbabilityEditor({ matches, probabilities, onApply, onCancel }: Props) {
  const [rows, setRows] = useState(() =>
    probabilities.map((p) => ({ values: initialValues(p), manual: p.modelo === "manual" })),
  );
  const totals = rows.map(({ values }) => values.reduce((sum, v) => sum + Math.round(Number(v) * 10), 0));
  const invalid = rows.some((row, i) => row.manual && totals[i] !== 1000);

  function change(index: number, manual: boolean, values = rows[index].values) {
    setRows(rows.map((row, i) => i === index ? { manual, values } : row));
  }

  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      if (invalid) return;
      onApply(matches.map((m, i) => ({
        ...m,
        manual_1x2: rows[i].manual ? rows[i].values.map((v) => Math.round(Number(v) * 10)) : undefined,
      })));
    }}>
      <p>Indica percentagens que somem 100% por jogo. Os valores manuais substituem a previsão nas apostas.</p>
      {matches.map((m, i) => {
        const { values, manual } = rows[i];
        const fixed = m.fixed_results.length === 1;
        return (
          <fieldset className="probability-row" key={m.id}>
            <legend>{i + 1}. {m.home_team} vs {m.away_team}</legend>
            {fixed ? <span>Fixo em {m.fixed_results[0]}</span> : (
              <div className="controls">
                {OUTCOMES.map((o, j) => (
                  <label key={o}>
                    {o} (%)
                    <input type="number" required min={manual && m.fixed_results.length ? 0.1 : 0} max={100} step={0.1}
                      disabled={m.fixed_results.length === 2 && !m.fixed_results.includes(o)}
                      value={values[j]} onChange={(e) =>
                        change(i, true, values.map((v, k) => k === j ? e.target.value : v))}
                    />
                  </label>
                ))}
                <span className={manual && totals[i] !== 1000 ? "error" : "hint"} aria-live="polite">
                  {manual ? `Manual · ${(totals[i] / 10).toLocaleString("pt-PT")}%`
                    : m.manual_1x2 ? "Modelo ao recalcular" : "Modelo"}
                </span>
                {manual && (
                  <button type="button" className="link-button" onClick={() => change(i, false, initialValues(probabilities[i]))}>
                    Usar modelo ao aplicar
                  </button>
                )}
              </div>
            )}
          </fieldset>
        );
      })}
      <div className="controls">
        <button disabled={invalid}>Aplicar percentagens</button>
        <button type="button" onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  );
}
