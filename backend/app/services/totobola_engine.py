from time import monotonic
from typing import Literal

from app.models import MatchInput, ResultProbabilities
from app.scrapers import elo_ratings, loaned_venues, team_stats, uefa_ranking
from app.scrapers.team_stats import TeamStatsUnavailable
from app.services import trained_model
from app.services.elo_formula import ELO_H2H_POINTS, ELO_HOME_ADVANTAGE, elo_1x2

Outcome = Literal["1", "X", "2"]
TOTOBOLA_DEFAULTS = {"elo": 65, "casa": 15, "ataque": 5, "defesa": 5, "h2h": 10}

# Fallback ("criterios-v0") criteria weights, used only when there's no trained model for a
# match. They form a pie (share of total influence): each is 0-1 and together sum to 1.0.
# "ultimos2" is redistributed proportionally across the others when fewer than 2 games are
# available. See docs/criterios-antigos.md for the reasoning behind these defaults.
LEGACY_WEIGHTS_DEFAULT: dict[str, float] = {
    "forma": 0.40,
    "ranking_uefa": 0.30,
    "ultimos2": 0.15,
    "confronto_direto": 0.10,
    "classificacao": 0.05,
}
# Home-side bonus, additive (not part of the pie above): skipped for clubs playing at a
# borrowed/rented venue (app/scrapers/loaned_venues.py).
HOME_ADVANTAGE_BONUS_DEFAULT = 0.10


def _form_score(results: list[Literal["W", "D", "L"]]) -> float:
    """0..1 score from a list of recent results, most recent first, recency-weighted."""
    if not results:
        return 0.5
    points = {"W": 1.0, "D": 0.5, "L": 0.0}
    weights = [1.0 / (i + 1) for i in range(len(results))]
    total_weight = sum(weights)
    return sum(points[r] * w for r, w in zip(results, weights)) / total_weight


def _standing_score(position: int | None, total_teams: int | None) -> float:
    if position is None or not total_teams or total_teams <= 1:
        return 0.5
    return 1.0 - (position - 1) / (total_teams - 1)


def _h2h_score(results_from_home_perspective: list[Outcome]) -> float:
    if not results_from_home_perspective:
        return 0.5
    points = {"1": 1.0, "X": 0.5, "2": 0.0}
    return sum(points[r] for r in results_from_home_perspective) / len(results_from_home_perspective)


def _fetch_or_manual_team_strength(match: MatchInput, is_home: bool) -> tuple[float, float, float, dict]:
    """Returns (form_score, last2_score, standing_score, breakdown) for one side of the match."""
    team_name = match.home_team if is_home else match.away_team
    manual = match.manual_home_stats if is_home else match.manual_away_stats

    recent_form: list = []
    last2: list = []
    position, total_teams = None, None

    used_manual = False
    if match.competition_code:
        try:
            team_id = team_stats.find_team_id(team_name)
            if team_id:
                recent_form = team_stats.get_recent_results(team_id, None, limit=5)
                last2 = team_stats.get_recent_results(team_id, match.competition_code, limit=2)
                position = team_stats.get_domestic_standing(team_id, match.competition_code)
        except TeamStatsUnavailable:
            used_manual = True
    else:
        used_manual = True

    if (not recent_form or position is None) and manual:
        used_manual = True
        recent_form = recent_form or manual.recent_form
        last2 = last2 or manual.last2_in_competition
        position = position if position is not None else manual.domestic_position
        total_teams = manual.domestic_total_teams

    form = _form_score(recent_form)
    last2_score = _form_score(last2) if last2 else None
    standing = _standing_score(position, total_teams)

    breakdown = {
        "recent_form": form,
        "last2_in_competition": last2_score if last2_score is not None else "ignored (<2 games)",
        "domestic_standing": standing,
        "source": "manual" if used_manual else "football-data.org",
    }
    return form, last2_score, standing, breakdown


_H2H_FROM_HOME_VIEW = {"W": "1", "D": "X", "L": "2"}


def _h2h_results(match: MatchInput) -> list[Outcome]:
    """Last meetings from the home side's view: the ones the user typed, else football-data.org's (if configured)."""
    if match.manual_h2h:
        return match.manual_h2h
    if not match.competition_code:  # same rule as the form/standings lookups: only league matches use the API's quota
        return []
    try:
        home_id = team_stats.find_team_id(match.home_team)
        away_id = team_stats.find_team_id(match.away_team)
        if home_id and away_id:
            return [_H2H_FROM_HOME_VIEW[r] for r in team_stats.get_head_to_head(home_id, away_id)]
    except Exception:  # an optional nudge must never fail a prediction, whatever football-data answers
        pass
    return []


def _elo_probabilities(match: MatchInput, ratings: dict[str, float | None] | None = None) -> ResultProbabilities | None:
    """1/X/2 probabilities from Elo ratings (nudged by the last meetings), or None when either team is unknown."""
    lookup = elo_ratings.get_elo if ratings is None else ratings.get
    home_elo = lookup(match.home_team)
    away_elo = lookup(match.away_team)
    if home_elo is None or away_elo is None:
        return None

    is_loaned = match.home_is_loaned_venue
    if is_loaned is None:
        is_loaned = loaned_venues.plays_at_loaned_venue(match.home_team)
    dr = home_elo - away_elo + (0 if is_loaned else ELO_HOME_ADVANTAGE)

    breakdown: dict[str, dict[str, float | str]] = {
        "home": {"elo": round(home_elo), "source": "elo"},
        "away": {"elo": round(away_elo), "source": "elo"},
    }
    h2h = _h2h_results(match)
    if h2h:
        ajuste = ELO_H2H_POINTS * 2 * (_h2h_score(h2h) - 0.5)
        dr += ajuste
        breakdown["h2h"] = {"jogos": len(h2h), "ajuste_elo": round(ajuste, 1)}

    prob_home, prob_draw, prob_away = elo_1x2(dr)

    return ResultProbabilities(
        match_id=match.id,
        home_team=match.home_team,
        away_team=match.away_team,
        prob_home=round(prob_home, 4),
        prob_draw=round(prob_draw, 4),
        prob_away=round(prob_away, 4),
        criteria_breakdown=breakdown,
        modelo="elo-direto-v1",
    )


def _trained_probabilities(match: MatchInput, result) -> ResultProbabilities | None:
    if result is None:
        return None
    (prob_home, prob_draw, prob_away), version = result
    return ResultProbabilities(
        match_id=match.id,
        home_team=match.home_team,
        away_team=match.away_team,
        prob_home=round(prob_home, 4),
        prob_draw=round(prob_draw, 4),
        prob_away=round(prob_away, 4),
        criteria_breakdown={},
        modelo=version,
        historico_ate=trained_model.historical_dates(version, match.home_team, match.away_team),
    )


def calcular_probabilidades_lote(
    matches: list[MatchInput],
    multipliers: dict[str, float] | None = None,
    legacy_weights: dict[str, float] | None = None,
    home_bonus: float | None = None,
) -> list[ResultProbabilities]:
    """Best available model per match: trained on history, then live Elo, then the manual criteria.

    `multipliers` only scale the trained models; `legacy_weights`/`home_bonus` only apply to the
    "criterios-v0" fallback (used for matches with no trained model and no live Elo).
    """
    start = monotonic()
    trained = trained_model.predict_many(
        [(m.home_team, m.away_team) for m in matches], multipliers, [m.competition for m in matches],
        default_shares=TOTOBOLA_DEFAULTS,
    )
    missing = [team for m, t in zip(matches, trained) if t is None for team in (m.home_team, m.away_team)]
    remaining = max(0.0, 9.0 - (monotonic() - start))
    ratings = elo_ratings.get_ratings(missing, min(4.0, remaining)) if missing else {}
    return [
        _trained_probabilities(m, t) or calcular_probabilidades(m, legacy_weights, home_bonus, ratings)
        for m, t in zip(matches, trained)
    ]


def calcular_probabilidades(
    match: MatchInput, legacy_weights: dict[str, float] | None = None, home_bonus: float | None = None,
    ratings: dict[str, float | None] | None = None,
) -> ResultProbabilities:
    """Fallback chain without the trained model (live Elo, then the manual criteria).

    `legacy_weights`/`home_bonus` only affect the manual-criteria step (see LEGACY_WEIGHTS_DEFAULT).
    """

    elo_result = _elo_probabilities(match, ratings)
    if elo_result is not None:
        return elo_result

    weights = {**LEGACY_WEIGHTS_DEFAULT, **(legacy_weights or {})}
    home_bonus = HOME_ADVANTAGE_BONUS_DEFAULT if home_bonus is None else home_bonus

    home_form, home_last2, home_standing, home_breakdown = _fetch_or_manual_team_strength(match, is_home=True)
    away_form, away_last2, away_standing, away_breakdown = _fetch_or_manual_team_strength(match, is_home=False)

    home_uefa = uefa_ranking.rank_to_score(uefa_ranking.get_rank(match.home_country))
    away_uefa = uefa_ranking.rank_to_score(uefa_ranking.get_rank(match.away_country))

    h2h_score = _h2h_score(match.manual_h2h)

    weight_last2 = weights["ultimos2"]
    other_weight_total = weights["forma"] + weights["ranking_uefa"] + weights["confronto_direto"] + weights["classificacao"]
    if home_last2 is None or away_last2 is None:
        redistribution = weight_last2 / other_weight_total if other_weight_total > 0 else 0.0
        weight_last2 = 0.0
    else:
        redistribution = 0.0

    w_form = weights["forma"] * (1 + redistribution)
    w_uefa = weights["ranking_uefa"] * (1 + redistribution)
    w_h2h = weights["confronto_direto"] * (1 + redistribution)
    w_standing = weights["classificacao"] * (1 + redistribution)

    home_last2_val = home_last2 if home_last2 is not None else 0.5
    away_last2_val = away_last2 if away_last2 is not None else 0.5

    home_strength = (
        w_form * home_form
        + w_uefa * home_uefa
        + weight_last2 * home_last2_val
        + w_h2h * h2h_score
        + w_standing * home_standing
    )
    away_strength = (
        w_form * away_form
        + w_uefa * away_uefa
        + weight_last2 * away_last2_val
        + w_h2h * (1 - h2h_score)
        + w_standing * away_standing
    )

    is_loaned = match.home_is_loaned_venue
    if is_loaned is None:
        is_loaned = loaned_venues.plays_at_loaned_venue(match.home_team)
    if not is_loaned:
        home_strength += home_bonus

    # Draw likelihood: higher when the two strengths are close.
    diff = abs(home_strength - away_strength)
    draw_strength = max(0.15, 0.5 - diff)

    total = home_strength + away_strength + draw_strength
    prob_home = home_strength / total
    prob_draw = draw_strength / total
    prob_away = away_strength / total

    return ResultProbabilities(
        match_id=match.id,
        home_team=match.home_team,
        away_team=match.away_team,
        prob_home=round(prob_home, 4),
        prob_draw=round(prob_draw, 4),
        prob_away=round(prob_away, 4),
        criteria_breakdown={"home": home_breakdown, "away": away_breakdown},
        modelo="criterios-v0",
        low_confidence=True,
    )


def _allocate_counts(probs: dict[Outcome, float], n: int) -> dict[Outcome, int]:
    """Largest-remainder allocation of n bets across 1/X/2, proportional to their probability.

    When there is no favourite above 50%, also guarantees the runner-up at least one bet, so a
    close game isn't reduced to a single result out of n_apostas just because of rounding.
    """
    outcomes = list(probs)
    raw = {o: probs[o] * n for o in outcomes}
    counts = {o: int(raw[o]) for o in outcomes}
    remainder = n - sum(counts.values())
    fractional = sorted(outcomes, key=lambda o: raw[o] - counts[o], reverse=True)
    for o in fractional[:remainder]:
        counts[o] += 1

    ordered = sorted(outcomes, key=lambda o: probs[o], reverse=True)
    runner_up = ordered[1]
    if n >= 2 and probs[ordered[0]] < 0.5 and counts[runner_up] == 0:
        donor = max(outcomes, key=lambda o: counts[o])
        counts[donor] -= 1
        counts[runner_up] += 1
    return counts


def _fixed_probabilities(match: MatchInput) -> ResultProbabilities:
    """Result locked by the user: no prediction, the chosen outcome in every bet."""
    (fixed,) = match.fixed_results
    return ResultProbabilities(
        match_id=match.id,
        home_team=match.home_team,
        away_team=match.away_team,
        prob_home=1.0 if fixed == "1" else 0.0,
        prob_draw=1.0 if fixed == "X" else 0.0,
        prob_away=1.0 if fixed == "2" else 0.0,
        criteria_breakdown={},
        fixed_results=[fixed],
        modelo="fixo",
    )


def _apply_double(p: ResultProbabilities, chosen: list[Outcome]) -> ResultProbabilities:
    """Keep the model's 1/X/2, then share the excluded outcome's probability between the two
    chosen ones in proportion to their own probabilities."""
    model = {"1": p.prob_home, "X": p.prob_draw, "2": p.prob_away}
    kept = sum(model[o] for o in chosen)
    share = {o: (model[o] / kept if kept > 0 else 0.5) if o in chosen else 0.0 for o in model}
    return p.model_copy(
        update={
            "prob_home": round(share["1"], 4),
            "prob_draw": round(share["X"], 4),
            "prob_away": round(share["2"], 4),
            "fixed_results": list(chosen),
            "probs_modelo": [p.prob_home, p.prob_draw, p.prob_away],
        }
    )


def _double_counts(probs: dict[Outcome, float], chosen: list[Outcome], n: int) -> dict[Outcome, int]:
    """Split n bets between the two chosen outcomes; both appear at least once when n >= 2."""
    counts = _allocate_counts(probs, n)
    if n >= 2:
        low, high = sorted(chosen, key=lambda o: counts[o])
        if counts[low] == 0:
            counts[low], counts[high] = 1, counts[high] - 1
    return counts


def gerar_desdobramento(
    matches: list[MatchInput],
    n_apostas: int,
    multipliers: dict[str, float] | None = None,
    legacy_weights: dict[str, float] | None = None,
    home_bonus: float | None = None,
    apenas_probabilidades: bool = False,
) -> tuple[list[ResultProbabilities], list[list[Outcome]]]:
    to_predict = [m for m in matches if len(m.fixed_results) != 1]
    predicted = dict(
        zip(
            (m.id for m in to_predict),
            calcular_probabilidades_lote(to_predict, multipliers, legacy_weights, home_bonus),
        )
    )

    probabilities: list[ResultProbabilities] = []
    for m in matches:
        if len(m.fixed_results) == 1:
            probabilities.append(_fixed_probabilities(m))
        elif len(m.fixed_results) == 2:
            probabilities.append(_apply_double(predicted[m.id], m.fixed_results))
        else:
            probabilities.append(predicted[m.id])

    if apenas_probabilidades:
        return probabilities, []

    per_match_sequences: list[list[Outcome]] = []
    for idx, p in enumerate(probabilities):
        if len(p.fixed_results) == 1:
            per_match_sequences.append([p.fixed_results[0]] * n_apostas)
            continue
        probs: dict[Outcome, float] = {"1": p.prob_home, "X": p.prob_draw, "2": p.prob_away}
        if len(p.fixed_results) == 2:
            counts = _double_counts(probs, p.fixed_results, n_apostas)
        else:
            counts = _allocate_counts(probs, n_apostas)

        sequence: list[Outcome] = []
        for outcome in ("1", "X", "2"):
            sequence.extend([outcome] * counts[outcome])
        sequence = sequence[:n_apostas]
        while len(sequence) < n_apostas:
            sequence.append(sequence[-1] if sequence else "1")

        # Decorrelate each match's sequence so coupons differ across the coupon set.
        offset = (idx * 7 + 3) % max(n_apostas, 1)
        sequence = sequence[offset:] + sequence[:offset]
        per_match_sequences.append(sequence)

    apostas: list[list[Outcome]] = []
    for i in range(n_apostas):
        apostas.append([seq[i] for seq in per_match_sequences])

    return probabilities, apostas
