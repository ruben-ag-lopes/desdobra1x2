import unittest
from unittest.mock import patch

from fastapi import HTTPException

from app.models import ConferirRequest, ConferirBilheteRequest, ConferirCodigoRequest, UltimoSorteio, UltimoBilhete, UltimoCodigo
from app.routers import lotteries


def concursos(model, game, **fields):
    anterior = model(game=game, concurso="001/2026", data_sorteio="2026-01-01", premios=[], **fields)
    return anterior.model_copy(update={"concurso": "002/2026", "anterior": anterior})


class ConcursoTest(unittest.TestCase):
    def test_aposta(self):
        atual = concursos(UltimoSorteio, "totoloto", chave=[1, 2, 3, 4, 5], ordem_saida=[])
        atual.chave = [6, 7, 8, 9, 10]
        req = ConferirRequest(aposta="1 2 3 4 5 + 6")
        with patch.object(lotteries.santacasa_results, "get_ultimo_sorteio", return_value=atual):
            self.assertEqual(lotteries.conferir(atual.game, req).acertos, [])
            req.concurso = "001/2026"
            self.assertEqual(lotteries.conferir(atual.game, req).acertos, [1, 2, 3, 4, 5])
            req.concurso = "099/2025"
            with self.assertRaises(HTTPException) as erro:
                lotteries.conferir(atual.game, req)
            self.assertEqual(erro.exception.status_code, 409)

    def test_bilhete(self):
        atual = concursos(UltimoBilhete, "lotaria_popular", nome_sorteio="Popular",
                          sequencias_digitos=2, sequencias=["38"])
        atual.sequencias = []
        req = ConferirBilheteRequest(bilhete="10138", concurso="001/2026")
        with patch.object(lotteries.santacasa_results, "get_ultimo_bilhete", return_value=atual):
            self.assertEqual(lotteries.conferir_bilhete(atual.game, req).sequencia, "38")

    def test_codigo(self):
        atual = concursos(UltimoCodigo, "m1lhao", codigos=["QRX13538"])
        req = ConferirCodigoRequest(codigo="QRX13538", concurso="001/2026")
        with patch.object(lotteries.santacasa_results, "get_ultimo_codigo", return_value=atual):
            self.assertEqual(lotteries.conferir_codigo(atual.game, req).concurso, req.concurso)
