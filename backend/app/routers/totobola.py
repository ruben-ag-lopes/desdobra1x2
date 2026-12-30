from collections import Counter

from fastapi import APIRouter, BackgroundTasks, Body, HTTPException, Query, Request, Response

from app.cache import cdn_cache
from app.models import (
    DesdobramentoRequest,
    DesdobramentoResponse,
    Draw,
    FixtureInfo,
    MAX_MATCHES,
    MatchInput,
    ModelCriteria,
    ResumoRequest,
    ResumoResponse,
    UltimoConcursoTotobola,
)
from app.rate_limit import limiter
from app.scrapers import santacasa_calendar, santacasa_results
from app.services import criteria, resumo_ia, totobola_engine, trained_model
from app.storage import bigquery

_TOTOBOLA_GAMES = {"totobola", "totobola_extra"}

router = APIRouter(prefix="/api/totobola", tags=["totobola"])


@router.get("/draws", response_model=list[Draw])
def get_draws(response: Response):
    try:
        draws = santacasa_calendar.get_totobola_draws()
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Failed to fetch Totobola calendar: {e}") from e
    if draws and not any(d.arquivado for d in draws):
        response.headers["Cache-Control"] = "public, max-age=0, s-maxage=60"
    return draws


@router.get("/draws/{contest_id}/matches", response_model=list[FixtureInfo])
def get_matches(contest_id: str, response: Response):
    try:
        fixtures = santacasa_calendar.get_contest_matches(contest_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Failed to fetch contest matches: {e}") from e
    return fixtures


@router.get("/{game}/ultimo-concurso", response_model=UltimoConcursoTotobola)
def get_ultimo_concurso(game: str, response: Response):
    if game not in _TOTOBOLA_GAMES:
        raise HTTPException(status_code=404, detail=f"Unknown game: {game}")
    try:
        result = santacasa_results.get_ultimo_concurso_totobola(game)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Failed to fetch {game}'s last results: {e}") from e
    if not result.arquivado:
        cdn_cache(response, 120)
    return result


@router.post("/desdobramento", response_model=DesdobramentoResponse)
@limiter.limit("20/minute")
def desdobramento(request: Request, req: DesdobramentoRequest, background: BackgroundTasks):
    if not req.matches:
        raise HTTPException(status_code=400, detail="No matches provided")

    probabilities, apostas = totobola_engine.gerar_desdobramento(
        req.matches, req.n_apostas, req.multiplicadores, req.pesos_antigos, req.bonus_casa, req.apenas_probabilidades
    )
    background.add_task(bigquery.log_predictions, probabilities, req.concurso, req.data_sorteio)
    return DesdobramentoResponse(probabilities=probabilities, apostas=apostas)


@router.get("/resumo-disponivel")
def resumo_disponivel() -> dict:
    return {"disponivel": resumo_ia.enabled()}


@router.post("/resumo", response_model=ResumoResponse)
@limiter.limit("5/minute")
def resumo(request: Request, req: ResumoRequest):
    """AI-written explanation of an already-computed desdobramento (docs/plano-resumo-ia.md)."""
    if not resumo_ia.enabled():
        return ResumoResponse(disponivel=False)
    try:
        texto = resumo_ia.summarize(req.probabilities, req.n_apostas)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Failed to generate summary: {e}") from e
    return ResumoResponse(disponivel=True, resumo=texto)


@router.get("/criterios", response_model=list[ModelCriteria])
def get_criterios(
    response: Response,
    modelos: str | None = Query(None, description="comma-separated model ids; default: all"),
):
    """Criteria and weights of the prediction models (for the app's pop-up)."""
    versions = [m.strip() for m in modelos.split(",") if m.strip()] if modelos else criteria.ALL_MODELS
    described = criteria.describe(versions)
    cdn_cache(response, 3600)
    return described


@router.post("/criterios")
@limiter.limit("20/minute")
def criterios_boletim(request: Request, matches: list[MatchInput] = Body(max_length=MAX_MATCHES)) -> list[ModelCriteria]:
    """Identifica os modelos antes de gerar apostas ou registar previsões."""
    free = [m for m in matches if len(m.fixed_results) != 1 and m.home_team.strip() and m.away_team.strip()]
    if not free:
        return criteria.describe([trained_model.BY_CODE["P1"].version])
    predictions = trained_model.predict_many(
        [(m.home_team, m.away_team) for m in free], competitions=[m.competition for m in free]
    )
    counts = Counter(p[1] for p in predictions if p)
    return [
        model.model_copy(update={"jogos_boletim": counts[model.modelo]})
        for model in criteria.describe(list(counts))
    ]
