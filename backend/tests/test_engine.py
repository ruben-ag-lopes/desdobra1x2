"""Run with: python -m unittest tests.test_engine"""

import unittest
from unittest.mock import patch

from pydantic import ValidationError

from app.models import DesdobramentoRequest, MatchInput, ResultProbabilities
from app.scrapers import elo_ratings, team_stats
from app.services.totobola_engine import (
    _allocate_counts,
    _apply_double,
    _double_counts,
    _elo_probabilities,
    gerar_desdobramento,
)


def _probs(home: float, draw: float, away: float) -> ResultProbabilities:
    return ResultProbabilities(
        match_id="m", home_team="A", away_team="B", prob_home=home, prob_draw=draw, prob_away=away, criteria_breakdown={}
    )


class ManualTest(unittest.TestCase):
    def match(self, values, fixed=()):
        return MatchInput(id="1", home_team="A", away_team="B", home_country="", away_country="",
                          fixed_results=fixed, manual_1x2=values)

    def test_manual_bets(self):
        for values, fixed in [([600, 300, 100], []), ([0, 300, 700], ["X", "2"])]:
            match = self.match(values, fixed)
            quick, empty = gerar_desdobramento([match], 10, apenas_probabilidades=True)
            full, bets = gerar_desdobramento([match], 10)
            self.assertEqual(quick, full)
            self.assertEqual(empty, [])
            self.assertEqual(full[0].modelo, "manual")
            self.assertEqual([bets.count([o]) * 100 for o in ("1", "X", "2")], values)

    def test_invalid_manual(self):
        for values, fixed in [([900, 0, 0], []), ([1000, 0], []), ([1000, 0, 0], ["1"]),
                              ([300, 200, 500], ["1", "X"]), ([0, 1000, 0], ["1", "X"])]:
            with self.assertRaises(ValidationError):
                self.match(values, fixed)


class AllocationTest(unittest.TestCase):
    def test_a_close_draw_still_gets_bets(self):
        # Kosovo-Áustria, 2026-09-28: 1/X/2 nearly tied (35/29/36). The draw must not be
        # dropped to zero just because it's the third-ranked outcome.
        counts = _allocate_counts({"1": 0.3519, "X": 0.2905, "2": 0.3576}, 6)
        self.assertEqual(sum(counts.values()), 6)
        self.assertGreater(counts["X"], 0)
        # Roughly proportional: within 1 bet of each outcome's exact share.
        for outcome, p in (("1", 0.3519), ("X", 0.2905), ("2", 0.3576)):
            self.assertAlmostEqual(counts[outcome], p * 6, delta=1)

    def test_counts_always_sum_to_n(self):
        for n in range(1, 10):
            counts = _allocate_counts({"1": 0.34, "X": 0.33, "2": 0.33}, n)
            self.assertEqual(sum(counts.values()), n)

    def test_runner_up_gets_at_least_one_bet_when_no_outcome_reaches_50_percent(self):
        counts = _allocate_counts({"1": 0.40, "X": 0.35, "2": 0.25}, 2)
        self.assertEqual(sum(counts.values()), 2)
        self.assertGreater(counts["X"], 0)  # runner-up, must not be shut out


class EloHeadToHeadTest(unittest.TestCase):
    def _probs_with(self, manual_h2h):
        match = MatchInput(
            id="m", home_team="A", away_team="B", home_country="", away_country="", home_is_loaned_venue=False,
            manual_h2h=manual_h2h,
        )
        with patch.object(elo_ratings, "get_elo", return_value=1800.0), patch.object(
            team_stats, "find_team_id", return_value=None
        ):
            return _elo_probabilities(match)

    def test_home_wins_in_the_last_meetings_raise_the_home_probability(self):
        base, wins, losses = self._probs_with([]), self._probs_with(["1"] * 5), self._probs_with(["2"] * 5)
        self.assertGreater(wins.prob_home, base.prob_home)
        self.assertLess(losses.prob_home, base.prob_home)
        self.assertEqual(wins.criteria_breakdown["h2h"]["ajuste_elo"], 30.0)

    def test_a_football_data_error_does_not_fail_the_prediction(self):
        match = MatchInput(
            id="m", home_team="A", away_team="B", home_country="", away_country="", home_is_loaned_venue=False,
            competition_code="PPL",
        )
        with patch.object(elo_ratings, "get_elo", return_value=1800.0), patch.object(
            team_stats, "find_team_id", side_effect=RuntimeError("403 Forbidden")
        ):
            result = _elo_probabilities(match)
        self.assertIsNotNone(result)
        self.assertNotIn("h2h", result.criteria_breakdown)

    def test_no_meetings_means_no_change_and_no_h2h_entry(self):
        self.assertNotIn("h2h", self._probs_with([]).criteria_breakdown)

    def test_team_names_are_capped(self):
        with self.assertRaises(ValidationError):
            MatchInput(id="m", home_team="x" * 61, away_team="B", home_country="", away_country="")


class ProbabilitiesOnlyTest(unittest.TestCase):
    def _matches(self):
        # Every game fixed by the user: no model or network needed, only the bet step is under test.
        base = dict(home_country="", away_country="")
        return [MatchInput(id=f"m{i}", home_team="A", away_team="B", fixed_results=["1"], **base) for i in range(3)]

    def test_quick_check_skips_the_bets(self):
        probs, apostas = gerar_desdobramento(self._matches(), 4, apenas_probabilidades=True)
        self.assertEqual(len(probs), 3)
        self.assertEqual(apostas, [])

    def test_full_run_still_generates_the_bets(self):
        _, apostas = gerar_desdobramento(self._matches(), 4)
        self.assertEqual(len(apostas), 4)


class DoubleTest(unittest.TestCase):
    def test_excluded_share_is_split_proportionally(self):
        p = _apply_double(_probs(0.3341, 0.2842, 0.3816), ["1", "X"])
        self.assertEqual(p.prob_away, 0.0)
        self.assertAlmostEqual(p.prob_home, 0.3341 / (0.3341 + 0.2842), places=4)
        self.assertAlmostEqual(p.prob_home + p.prob_draw, 1.0, places=3)
        self.assertEqual(p.probs_modelo, [0.3341, 0.2842, 0.3816])

    def test_both_chosen_outcomes_get_bets(self):
        counts = _double_counts({"1": 0.95, "X": 0.05, "2": 0.0}, ["1", "X"], 4)
        self.assertEqual(counts, {"1": 3, "X": 1, "2": 0})

    def test_single_bet_takes_the_likelier_outcome(self):
        counts = _double_counts({"1": 0.3, "X": 0.0, "2": 0.7}, ["1", "2"], 1)
        self.assertEqual(counts, {"1": 0, "X": 0, "2": 1})

    def test_picks_are_validated(self):
        base = dict(id="m", home_team="A", away_team="B", home_country="", away_country="")
        with self.assertRaises(ValidationError):
            MatchInput(**base, fixed_results=["1", "1"])
        with self.assertRaises(ValidationError):
            MatchInput(**base, fixed_results=["1", "X", "2"])


if __name__ == "__main__":
    unittest.main()



class LegacyWeightsRequestTest(unittest.TestCase):
    def _request(self, **pesos_antigos):
        return dict(matches=[], n_apostas=1, pesos_antigos=pesos_antigos)

    def test_sum_over_100_percent_is_rejected(self):
        with self.assertRaises(ValidationError):
            DesdobramentoRequest(**self._request(forma=0.9, ranking_uefa=0.2))

    def test_a_single_criterion_over_100_percent_is_rejected(self):
        with self.assertRaises(ValidationError):
            DesdobramentoRequest(**self._request(forma=1.5))

    def test_unknown_legacy_criterion_is_rejected(self):
        with self.assertRaises(ValidationError):
            DesdobramentoRequest(**self._request(inventado=0.1))

    def test_sum_at_exactly_100_percent_is_accepted(self):
        req = DesdobramentoRequest(**self._request(forma=0.4, ranking_uefa=0.3, ultimos2=0.15, confronto_direto=0.1, classificacao=0.05))
        self.assertAlmostEqual(sum(req.pesos_antigos.values()), 1.0)


class CompetitionRoutingTest(unittest.TestCase):
    def test_most_specific_competition_name_wins(self):
        from app.services.trained_model import NATIONS, spec_for_competition

        self.assertIs(spec_for_competition("Liga das Nações"), NATIONS)
        self.assertEqual(spec_for_competition("Liga Portugal Betclic").code, "P1")
        self.assertIsNone(spec_for_competition("Liga Portugal 2"))  # not modelled: must not fall into P1
        self.assertIsNone(spec_for_competition("Taça de Portugal"))
        self.assertIsNone(spec_for_competition(""))

    def test_a_club_is_active_only_if_it_played_there_last_season(self):
        from collections import Counter
        from datetime import datetime

        from app.services.trained_model import _TeamIndex

        index = _TeamIndex(
            {}, Counter(), {"Stayed": datetime(2026, 9, 20), "Relegated": datetime(2025, 5, 18)}, datetime(2026, 9, 21)
        )
        self.assertTrue(index.active("Stayed"))
        self.assertFalse(index.active("Relegated"))
