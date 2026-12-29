import os
import unittest
from unittest.mock import patch

from app import sync_draws


class SyncDrawsTest(unittest.TestCase):
    @patch.object(sync_draws.calendar, "get_totobola_draws", return_value=[])
    def test_empty_calendar_is_reported(self, _):
        with self.assertRaisesRegex(RuntimeError, "Calendário"):
            sync_draws.totobola()

    def test_results_only(self):
        jobs = list(sync_draws.jobs(True))
        self.assertEqual(len(jobs), 9)
        self.assertEqual(len(set(game for game, _, _ in jobs)), 9)
        for game, fetch, args in jobs:
            self.assertEqual(args, (game,))
            self.assertEqual(fetch.__module__, sync_draws.results.__name__)
        self.assertEqual(len(list(sync_draws.jobs(False))), 13)

    @patch.dict(os.environ, GITHUB_ACTIONS="true", DATABASE_URL="")
    @patch("sys.argv", ["sync_draws", "--resultados"])
    def test_missing_secret(self):
        with self.assertRaisesRegex(SystemExit, "DATABASE_URL"):
            sync_draws.main()
