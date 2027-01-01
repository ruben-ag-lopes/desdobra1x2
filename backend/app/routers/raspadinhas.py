from urllib.parse import unquote

from fastapi import APIRouter, HTTPException, Request, Response

from app.models import LeituraRaspadinha
from app.rate_limit import limiter
from app.services import conferir_raspadinha as servico

router = APIRouter(tags=["raspadinhas"])
CAMINHO = "/api/raspadinhas/acesso"


@router.post(CAMINHO)
@limiter.limit("5/minute;20/hour")
def acesso(request: Request, response: Response):
    cabecalho = request.headers.get("authorization", "")
    if not cabecalho.startswith("Bearer ") or not servico.autorizado(unquote(cabecalho[7:])):
        raise HTTPException(401, "Acesso reservado. Verifica a palavra-passe ou a configuração do serviço.",
                            headers={"Cache-Control": "no-store"})
    response.headers["Cache-Control"] = "private, no-store"
    return {"instrucoes": servico.INSTRUCOES, "formato": LeituraRaspadinha.model_json_schema()}
