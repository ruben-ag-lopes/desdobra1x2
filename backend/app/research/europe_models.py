"""Treino offline e validação cronológica. Publica apenas parâmetros e estado agregado."""

import argparse
import json
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

from app.research import europe_data, metrics
from app.research.features import build_rows_and_state
from app.research.importance import criteria_weights, neutral_values
from app.research.models import FrequencyModel, OrderedLogitElo, PoissonModel

FILE = Path(__file__).with_name("europe_models.json")


def fit(code, title, source, games):
    games.sort(key=lambda g: g.date)
    if not games:
        raise ValueError(f"Arquivo vazio em {code}")
    rows, state = build_rows_and_state(games)
    # O último ano de PT só contém a Liga 2. Cobrir também a última época das restantes divisões.
    cutoff = datetime(2024, 7, 1) if code == "PT" else games[-1].date - timedelta(days=365)
    dates = np.array([g.date for g in games])
    train = rows.subset((dates < cutoff) & rows.eligible)
    test = rows.subset((dates >= cutoff) & rows.eligible)
    if len(train.outcome) < 80 or len(test.outcome) < 50:
        return None
    elo = OrderedLogitElo()
    full = PoissonModel(use_h2h=True, dixon_coles=True)
    losses = {}
    for model in (FrequencyModel(), elo, full):
        model.fit(train)
        losses[model.name] = metrics.log_loss(model.predict(test), test.outcome)
    if min(losses[elo.name], losses[full.name]) >= losses["frequencias"]:
        return None
    use_elo = losses[elo.name] <= losses[full.name] + 0.002 and losses[elo.name] < losses["frequencias"]
    eligible = rows.subset(rows.eligible)
    recent = eligible.subset(slice(-1000, None))
    full.fit(eligible)
    weights = criteria_weights(full, recent)
    result = {
        "title": title, "source": source, "count": len(games),
        "start": games[0].date.date().isoformat(), "end": games[-1].date.date().isoformat(),
        "test": len(test.outcome), "losses": {key: round(value, 6) for key, value in losses.items()},
        "neutral": neutral_values(recent), "weights": weights, "full_weights": weights,
        "poisson": [full.beta_home.tolist(), full.beta_away.tolist(), full.rho],
    }
    if use_elo:
        elo.fit(eligible)
        result["elo"] = elo.params.tolist()
        result["weights"] = criteria_weights(elo, recent)
    last = {team: g.date.date().isoformat() for g in games for team in (g.home, g.away)}
    result["teams"] = {
        team: [last[team], count, round(state.elo[team], 8), list(state.history[team])]
        for team, count in state.played.items()
    }
    result["meetings"] = [[*pair, list(events)] for pair, events in state.meetings.items()]
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--download", action="store_true")
    args = parser.parse_args()
    if args.download:
        europe_data.download()
    models = {}
    for code, title, source, games in europe_data.datasets():
        result = fit(code, title, source, games)
        if result is None:
            print(code, "excluído", flush=True)
            continue
        models[code] = result
        print(code, result["count"], result["end"], result["losses"], flush=True)
    if not {"PT", "UEFA"} <= models.keys():
        raise ValueError("Validação incompleta dos modelos principais")
    tmp = FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(models, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tmp.replace(FILE)


if __name__ == "__main__":
    main()
