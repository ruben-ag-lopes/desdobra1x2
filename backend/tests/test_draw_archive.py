import os
import tempfile
import unittest
from datetime import date, datetime, timedelta
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from app import sync_draws
from app.main import app
from app.models import Draw, FixtureInfo, UltimoConcursoTotobola
from app.scrapers import santacasa_calendar as calendar, santacasa_results as results
from app.services import draw_schedule
from app.storage import draws


class ScheduleTest(unittest.TestCase):
    def test_missing_draws_remain_pending_on_later_days(self):
        thursday = datetime(2026, 12, 31, 14)
        for game, last, expected in [
            ("euromilhoes", "2026-12-25", "2026-12-29"),
            ("totoloto", "2026-12-26", "2026-12-30"),
            ("eurodreams", "2026-12-24", "2026-12-28"),
            ("m1lhao", "2026-11-27", "2026-12-25"),
            ("lotaria_classica", "2026-12-22", "2026-12-29"),
            ("lotaria_popular", "2026-12-24", "2026-12-31"),
            ("totobola", "2026-12-20", "2026-12-27"),
        ]:
            with self.subTest(game=game):
                window = draw_schedule.ResultWindow(draw_schedule.check_date(game, thursday),
                                                    draw_schedule.expected_date(game, thursday))
                self.assertEqual(window.missing(game, date.fromisoformat(last), None), date.fromisoformat(expected))
                self.assertIsNone(window.missing(game, date.fromisoformat(expected), date.fromisoformat(last)))

    def test_weekly_windows(self):
        for game, day, hour in [
            ("euromilhoes", "2026-12-29", "20:00"), ("euromilhoes", "2027-01-01", "20:00"),
            ("totoloto", "2026-12-30", "20:30"), ("totoloto", "2027-01-02", "20:30"),
            ("eurodreams", "2026-12-28", "20:00"), ("eurodreams", "2026-12-31", "20:00"),
            ("lotaria_classica", "2026-12-29", "12:30"), ("lotaria_popular", "2026-12-31", "12:30"),
            ("totobola", "2027-01-03", "22:30"),
        ]:
            with self.subTest(game=game, day=day):
                instant = datetime.fromisoformat(f"{day}T{hour}")
                self.assertEqual(draw_schedule.expected_date(game, instant), instant.date())
                self.assertLess(draw_schedule.expected_date(game, instant - timedelta(seconds=1)), instant.date())

    def test_last_friday_and_special_draws(self):
        for day, expected in [("2027-01-01", "2026-12-25"), ("2027-01-22", "2026-12-25"),
                              ("2027-01-29", "2027-01-29"), ("2027-02-26", "2027-02-26")]:
            instant = datetime.fromisoformat(f"{day}T20:00")
            self.assertEqual(draw_schedule.expected_date("m1lhao", instant), date.fromisoformat(expected))
        for game in ("chuva_milionarios", "totobola_extra"):
            self.assertIsNone(draw_schedule.expected_date(game, instant))
        self.assertEqual(draw_schedule.expected_date("totobola_extra", instant, date(2027, 2, 24)), date(2027, 2, 24))


class ArchiveTest(unittest.TestCase):
    def test_thursday_missing_tuesday_and_recovery_after_friday(self):
        from app.models import UltimoSorteio

        friday = UltimoSorteio(game="euromilhoes", concurso="103/2026", data_sorteio="2026-12-25",
                               chave=[1, 2, 3, 4, 5], ordem_saida=[], premios=[])
        tuesday = friday.model_copy(update={"concurso": "104/2026", "data_sorteio": date(2026, 12, 29)})
        next_friday = friday.model_copy(update={"concurso": "001/2027", "data_sorteio": date(2027, 1, 1)})
        draws.save(friday)
        with patch.object(draws, "now", return_value="2026-12-31T14:00:00") as now, \
                patch.object(results._result_cache, "_store", {}), \
                patch.object(results, "_fetch_ultimo_sorteio", side_effect=[friday, next_friday, next_friday]) as fetch:
            draws.record_sync(True)
            client = TestClient(app)
            url = "/api/lotteries/euromilhoes/ultimo-sorteio"
            self.assertEqual(client.get(url).json()["data_prevista"], "2026-12-29")
            now.return_value = "2027-01-02T10:00:00"
            draws.save(next_friday)
            self.assertEqual(client.get(url).json()["data_prevista"], "2026-12-29")
            next_friday.anterior = tuesday
            results._result_cache._store.clear()
            refreshed = client.get(url).json()
            self.assertIsNone(refreshed["data_prevista"])
            self.assertEqual(refreshed["anterior"]["concurso"], "104/2026")
            self.assertEqual(fetch.call_count, 3)

    def test_extra_pending_on_thursday_without_assuming_weekly_draws(self):
        draws.save(self.draw.model_copy(update={"data_sorteio": date(2026, 12, 29)}))
        with draws.connection() as run:
            for game in ("totobola_extra", "chuva_milionarios"):
                window = draws.result_window(game, datetime(2026, 12, 31, 14), run=run)
                expected = date(2026, 12, 29) if game == "totobola_extra" else None
                self.assertEqual(window.missing(game, date(2026, 12, 23), None), expected)

    def test_published_extra_and_shifted_dates(self):
        draws.save(self.draw.model_copy(update={"data_sorteio": date(2027, 1, 2)}),
                   Draw(game="euromilhoes", concurso="001/2027", data_sorteio="2027-01-02"))
        with draws.connection() as run:
            for game, hour in [("totobola_extra", "22:30"), ("euromilhoes", "20:00")]:
                instant = datetime.fromisoformat(f"2027-01-02T{hour}")
                window = draws.result_window(game, instant, run=run)
                self.assertEqual(window.expected, date(2027, 1, 2))
                previous = draws.result_window(game, instant - timedelta(seconds=1), run=run)
                self.assertNotEqual(previous.expected, window.expected)

    def test_stale_result_retries_even_after_success_and_marks_unconfirmed(self):
        from app.models import UltimoSorteio

        old = UltimoSorteio(game="euromilhoes", concurso="104/2026", data_sorteio="2026-12-29",
                            chave=[1, 2, 3, 4, 5], ordem_saida=[], premios=[])
        fresh = old.model_copy(update={"concurso": "001/2027", "data_sorteio": date(2027, 1, 1)})
        draws.save(old)
        with patch.object(draws, "now", return_value="2027-01-01T20:00:00") as now, \
                patch.object(results._result_cache, "_store", {}), \
                patch.object(results, "_fetch_ultimo_sorteio", side_effect=[old, fresh]) as source:
            draws.record_sync(True)
            pending = results.get_ultimo_sorteio(old.game)
            self.assertEqual(pending.data_prevista, date(2027, 1, 1))
            self.assertIsNone(draws.latest_results(old.game, UltimoSorteio).data_prevista)
            with self.assertRaisesRegex(RuntimeError, "por confirmar"), patch.object(sync_draws, "now", now):
                sync_draws.verify_result(old)
            results._result_cache._store.clear()
            self.assertIsNone(results.get_ultimo_sorteio(old.game).data_prevista)
            self.assertEqual(source.call_count, 2)

    def test_three_failed_days_then_recovery(self):
        from app.models import UltimoSorteio

        old = UltimoSorteio(game="totoloto", concurso="104/2026", data_sorteio="2026-12-30",
                            chave=[1, 2, 3, 4, 5], ordem_saida=[],
                            premios=[dict(nome="1.º", vencedores_total=1, valor="100 €")])
        fresh = old.model_copy(update={"concurso": "01/2027", "data_sorteio": date(2027, 1, 2)})
        draws.save(old)
        with patch.object(draws, "now") as now, patch.object(results._result_cache, "_store", {}), \
                patch.object(results, "_fetch_ultimo_sorteio", side_effect=[httpx.ReadTimeout("timeout"), fresh]) as source:
            for day in ("2026-12-31", "2027-01-01"):
                now.return_value = day
                draws.record_sync(False)
                draws.record_sync(False)
                self.assertTrue(results.get_ultimo_sorteio(old.game).arquivado)
            source.assert_not_called()
            now.return_value = "2027-01-02"
            draws.record_sync(False)
            self.assertEqual(results.get_ultimo_sorteio(old.game).concurso, old.concurso)
            self.assertEqual(source.call_count, 1)
            results._result_cache._store.clear()
            self.assertEqual(results.get_ultimo_sorteio(old.game), fresh)
            cached = results.get_ultimo_sorteio(old.game)
            self.assertFalse(cached.arquivado)
            self.assertEqual(cached.concurso, fresh.concurso)
            self.assertEqual(cached.anterior.concurso, old.concurso)
            self.assertEqual(source.call_count, 2)
            draws.record_sync(True)
            draws.record_sync(False)
            self.assertTrue(results.get_ultimo_sorteio(old.game).arquivado)
            self.assertEqual(source.call_count, 2)

    def test_interrupted_streak_and_calendar_fallback(self):
        draws.save(self.draw)
        items = [FixtureInfo(home_team="A", away_team="B")]
        with patch.object(draws, "now") as now, patch.object(calendar, "_fetch_totobola_draws", return_value=[]), \
                patch.object(calendar, "_fetch_contest_matches", return_value=[]) as matches:
            for day in ("2026-12-26", "2026-12-28", "2026-12-29"):
                now.return_value = day
                draws.record_sync(False)
            draws.fixtures("123", items)
            self.assertEqual(calendar.get_contest_matches("123"), items)
            matches.assert_not_called()
            now.return_value = "2026-12-30"
            draws.record_sync(False)
            self.assertEqual(calendar.get_contest_matches("123"), items)
            matches.assert_called_once()
            self.assertTrue(calendar.get_totobola_draws()[0].arquivado)
            draws.record_sync(True)
            self.assertEqual(calendar.get_contest_matches("123"), items)
            matches.assert_called_once()

    @patch.object(sync_draws, "now", return_value="2027-01-01T20:00:00")
    def test_partial_update_preserves_prizes_and_accepts_correction(self, _):
        from app.models import UltimoSorteio

        result = UltimoSorteio(game="euromilhoes", concurso="001/2027", data_sorteio="2027-01-01",
                               chave=[1, 2, 3, 4, 5], chave_extra=[6, 7], ordem_saida=list(range(1, 8)),
                               premios=[dict(nome="1.º", vencedores_total=1, valor="100 €")])
        draws.save(result)
        sync_draws.verify_result(result)
        token = draws.strict_writes.set(True)
        self.addCleanup(draws.strict_writes.reset, token)
        with self.assertRaisesRegex(ValueError, "premios"):
            draws.save(result.model_copy(update={"premios": []}))
        self.assertEqual(draws.latest_results(result.game, UltimoSorteio).premios, result.premios)
        result.premios[0].valor = "200 €"
        with self.assertRaisesRegex(RuntimeError, "inconsistentes"):
            sync_draws.verify_result(result)
        draws.save(result)
        sync_draws.verify_result(result)
        self.assertEqual(draws.latest_results(result.game, UltimoSorteio).premios, result.premios)

    def test_refreshes_expired_cached_draw_immediately(self):
        old = Draw(game="euromilhoes", concurso="104/2026", fecha_apostas="2026-12-29T19:00:00")
        new = Draw(game="euromilhoes", concurso="001/2027", fecha_apostas="2027-01-01T19:00:00")
        with patch.object(calendar, "_fetch_lottery_draw", side_effect=[old, new]) as fetch, \
                patch.object(draws, "now", return_value="2026-12-29T18:59:00") as now:
            self.assertEqual(calendar.get_lottery_draw(old.game), old)
            now.return_value = "2026-12-29T19:00:00"
            self.assertEqual(calendar.get_lottery_draw(old.game), new)
            self.assertEqual(fetch.call_count, 2)

    def test_frequency_uses_up_to_50_completed_draws(self):
        from app.models import UltimoSorteio
        from app.scrapers import santacasa_results
        for i in range(55):
            draws.save(UltimoSorteio(game="totoloto", concurso=f"{i + 1}/2026",
                       data_sorteio=f"2026-{1 + i // 28:02d}-{1 + i % 28:02d}",
                       chave=[1] if i >= 5 else [2], ordem_saida=[], premios=[]))
        frequency = santacasa_results.get_frequencia("totoloto")
        self.assertEqual(frequency.n_sorteios, 50)
        self.assertEqual(frequency.numeros[0].saidas, 50)
        self.assertEqual(frequency.numeros[1].saidas, 0)

    def test_retry_on_cold_start(self):
        token = draws.strict_writes.set(True)
        self.addCleanup(draws.strict_writes.reset, token)
        response = httpx.Response(200, request=httpx.Request("GET", "https://example.org"))
        with patch("httpx.get", side_effect=[httpx.ReadTimeout("timeout"), response]), \
                patch.object(calendar, "_draws_from_list", return_value=[self.draw]), \
                patch.object(draws, "now", return_value="2027-01-01T10:00:00"):
            self.assertEqual(calendar.get_totobola_draws(), [self.draw])
            self.assertEqual(draws.active({self.draw.game}), [self.draw])

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        env = patch.dict(os.environ, DATA_DIR=folder.name, DATABASE_URL="")
        env.start()
        self.addCleanup(env.stop)
        calendar._cache._store.clear()
        self.addCleanup(calendar._cache._store.clear)
        self.draw = Draw(game="totobola_extra", concurso="01/2027", contest_id="123",
                         fecha_apostas="2027-01-02T14:00:00", data_sorteio="2027-01-03")

    @patch.object(draws, "now", return_value="2027-01-01T10:00:00")
    def test_upsert_and_prizes(self, _):
        draws.save(self.draw, self.draw)
        self.assertEqual(draws.active({self.draw.game}), [self.draw])
        result = UltimoConcursoTotobola(game=self.draw.game, concurso="001/2027 - domingo",
            data_concurso="2027-01-03", resultados=[dict(numero="1", jogo="A-B", resultado="X")],
            premios=[dict(nome="1.º", vencedores_total=2, valor="100 €")])
        result.anterior = result.model_copy(update={"concurso": "52/2026", "data_concurso": self.draw.data_sorteio.replace(year=2026)})
        with patch.object(results, "_fetch_ultimo_concurso_totobola", return_value=result), \
                patch.object(results._result_cache, "_store", {}):
            results.get_ultimo_concurso_totobola(self.draw.game)
        draws.save(self.draw)
        self.assertEqual(draws.active({self.draw.game}), [])
        rows = TestClient(app).get("/api/sorteios/totobola_extra").json()
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[1]["resultado"]["concurso"], "52/2026")
        self.assertEqual(rows[0]["resultado"]["premios"][0]["valor"], "100 €")
        self.assertEqual(rows[0]["calendario"]["contest_id"], "123")
        self.assertEqual(rows[0]["estado"], "concluido")
        with patch("httpx.get") as source:
            response = TestClient(app).get("/api/totobola/totobola_extra/ultimo-concurso")
            source.assert_not_called()
            self.assertEqual(response.status_code, 200)
            self.assertTrue(response.json()["arquivado"])
            self.assertEqual(response.json()["anterior"]["concurso"], "52/2026")
            self.assertEqual(response.json()["premios"][0]["valor"], "100 €")

    @patch("httpx.get", side_effect=httpx.ReadTimeout("timeout"))
    @patch("httpx.post", side_effect=httpx.ReadTimeout("timeout"))
    def test_timeout_and_expiry(self, post, get):
        draws.save(self.draw)
        items = [FixtureInfo(home_team="A", away_team="B")]
        with patch.object(draws, "now", return_value="2027-01-01T10:00:00"):
            draws.fixtures("123", items)
            response = TestClient(app).get("/api/totobola/draws")
            self.assertTrue(response.json()[0]["arquivado"])
            self.assertEqual(calendar.get_contest_matches("123"), items)
            get.assert_not_called()
            post.assert_not_called()
        with patch.object(draws, "now", return_value="2027-01-02T14:00:00"):
            self.assertEqual(draws.history(self.draw.game)[0]["estado"], "aguarda_resultado")
            with self.assertRaises(httpx.ReadTimeout):
                calendar.get_totobola_draws()
            with self.assertRaises(httpx.ReadTimeout):
                calendar.get_contest_matches("123")

    @patch.object(draws, "now", return_value="2027-01-01T10:00:00")
    def test_lottery_reads_updated_calendar_without_requesting_source(self, _):
        draw = self.draw.model_copy(update={"game": "totoloto", "contest_id": None})
        draws.save(draw)
        with patch("httpx.get") as source:
            self.assertEqual(calendar.get_lottery_draw("totoloto").concurso, draw.concurso)
            draws.save(draw.model_copy(update={"concurso": "02/2027", "fecha_apostas": draw.fecha_apostas.replace(day=1)}))
            self.assertEqual(calendar.get_lottery_draw("totoloto").concurso, "02/2027")
            source.assert_not_called()
