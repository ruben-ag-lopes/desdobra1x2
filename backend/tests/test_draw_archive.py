import os
import tempfile
import unittest
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from app import sync_draws
from app.main import app
from app.models import Draw, FixtureInfo, UltimoConcursoTotobola
from app.scrapers import santacasa_calendar as calendar, santacasa_results as results
from app.storage import draws


class ArchiveTest(unittest.TestCase):
    def test_partial_update_preserves_prizes_and_accepts_correction(self):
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
