import json
import unittest
from unittest.mock import patch

import httpx

from app import raspadinhas


class CatalogoTest(unittest.TestCase):
    def test_preco_do_bilhete_e_numero_da_ficha(self):
        html = "<title>Jogo 677 - 100X</title>Preço do bilhete para o apostador – € 10 Prémio máximo € 1000"
        self.assertEqual(raspadinhas.preco_bilhete(html.encode("cp1252"), 677), 10)
        self.assertIsNone(raspadinhas.preco_bilhete(html.encode("cp1252"), 67))

    def test_atualizacao_preserva_precos_e_tolera_ficha_indisponivel(self):
        html = "".join(
            f'<ul class="colums"><li>Jogo {n} - Teste (data de lançamento a 1 de maio)</li>'
            f'<li><a href="/web/JogarLotInst/caracteristicasOutras?contentId={n}.0">Saiba mais</a></li></ul>'
            for n in (1, 2, 3)
        )
        request = httpx.Request("GET", raspadinhas.FONTE)
        lista = httpx.Response(200, text=html, request=request)
        ficha = httpx.Response(200, text="<title>Jogo 3</title>Preço do bilhete - € 5", request=request)
        anterior = {"jogos": [{"numero": 1, "preco": 2}]}
        with (
            patch.object(raspadinhas, "ler_catalogo", return_value=anterior),
            patch.object(raspadinhas, "connection") as db,
            patch("httpx.get", return_value=lista),
            patch("httpx.Client.get", side_effect=[httpx.ReadTimeout("timeout"), ficha]) as get,
        ):
            raspadinhas.atualizar_catalogo()
        self.assertEqual(get.call_count, 2)
        jogos = json.loads(db.return_value.__enter__.return_value.call_args.args[1][1])
        self.assertEqual([(j["numero"], j["preco"]) for j in jogos], [(3, 5), (1, 2), (2, None)])
