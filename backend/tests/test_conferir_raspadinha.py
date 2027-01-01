import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app
from app.routers.raspadinhas import CAMINHO
from app.services.conferir_raspadinha import gerar_hash


class TestConferencia(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.enterContext(patch.dict(os.environ, {"RASPADINHAS_PASSWORD_HASH": gerar_hash("teste-privado")}))

    def acesso(self, senha="teste-privado"):
        return self.client.post(CAMINHO, headers={"Authorization": "Bearer " + senha,
                                                 "X-Forwarded-For": self._testMethodName})

    def test_acesso(self):
        self.assertEqual(self.client.post(CAMINHO).status_code, 401)
        self.assertEqual(self.acesso("errada").status_code, 401)
        resposta = self.acesso()
        self.assertEqual(resposta.status_code, 200)
        self.assertIn("no-store", resposta.headers["cache-control"])
        self.assertNotIn("teste-privado", resposta.text)
        self.assertIn("total_centimos", resposta.json()["formato"]["required"])

    def test_sem_configuracao(self):
        for valor in ["", "invalido"]:
            os.environ["RASPADINHAS_PASSWORD_HASH"] = valor
            self.assertEqual(self.acesso().status_code, 401)

    def test_nao_recebe_fotos(self):
        self.assertEqual(self.client.post("/api/raspadinhas/conferir", content=b"foto").status_code, 404)
        self.assertEqual(self.client.post(CAMINHO, content=b"x" * 200001).status_code, 413)

    def test_limite(self):
        for _ in range(5):
            self.assertEqual(self.acesso("x").status_code, 401)
        self.assertEqual(self.acesso().status_code, 429)
