from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, field_validator, model_validator


class PremioRaspadinha(BaseModel, extra="forbid", strict=True):
    motivo: str = Field(min_length=3, max_length=250)
    centimos: int = Field(gt=0)


class LeituraRaspadinha(BaseModel, extra="forbid", strict=True):
    completa: bool
    instrucoes_legiveis: bool
    areas_legiveis: bool
    estado: Literal["premio", "sem_premio", "inconclusivo"]
    regra: str = Field(max_length=600)
    observacao: str = Field(min_length=3, max_length=800)
    premios: list[PremioRaspadinha] = Field(max_length=100)
    total_centimos: int = Field(ge=0)


class Draw(BaseModel):
    """A single upcoming/active draw or matchday for a game."""

    game: Literal["totobola", "totobola_extra", "totoloto", "euromilhoes", "eurodreams"]
    concurso: str
    contest_id: str | None = None
    arquivado: bool = False
    fecha_apostas: datetime | None = None
    data_sorteio: date | None = None


class FixtureInfo(BaseModel):
    """A fixture listed in an official Totobola contest."""

    home_team: str
    away_team: str
    competition: str = ""


class ManualTeamStats(BaseModel):
    """Fallback stats the user fills in when the team isn't covered by the free API."""

    recent_form: list[Literal["W", "D", "L"]] = []  # last 5 games this season
    last2_in_competition: list[Literal["W", "D", "L"]] = []
    domestic_position: int | None = None
    domestic_total_teams: int | None = None


class MatchInput(BaseModel):
    id: str
    home_team: str = Field(max_length=60)  # also used to look up Elo ratings, so it must stay short
    away_team: str = Field(max_length=60)
    home_country: str
    away_country: str
    competition_code: str | None = None  # football-data.org code, e.g. "PPL"; None => manual only
    competition: str = ""  # name shown by Santa Casa, e.g. "Liga das Nações": picks the model to use
    home_is_loaned_venue: bool | None = None  # override auto-detection when set
    manual_home_stats: ManualTeamStats | None = None
    manual_away_stats: ManualTeamStats | None = None
    manual_h2h: list[Literal["1", "X", "2"]] = []  # last up-to-5 years, from home team's perspective
    # User's choice: 1 outcome = fixed in every bet (not predicted); 2 outcomes = "dupla", the model's
    # probabilities are renormalized over those two and the bets only use them; empty = free.
    fixed_results: list[Literal["1", "X", "2"]] = Field(default=[], max_length=2)

    @field_validator("fixed_results")
    @classmethod
    def _distinct(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("fixed_results must not repeat an outcome")
        return value


class ResultProbabilities(BaseModel):
    match_id: str
    home_team: str
    away_team: str
    prob_home: float
    prob_draw: float
    prob_away: float
    criteria_breakdown: dict[str, dict[str, float | str]]
    fixed_results: list[Literal["1", "X", "2"]] = []
    probs_modelo: list[float] | None = None  # model's 1/X/2 before applying a "dupla"
    modelo: str = ""  # which model produced the probabilities (or "fixo")
    low_confidence: bool = False  # no historical data for these teams: rough heuristic only
    historico_ate: list[date] | None = None  # casa, visitante
    # Goal markets (only if model supports them and backtest shows they beat league frequency).
    prob_over25: float | None = None  # P(3+ goals)
    prob_btts: float | None = None  # P(both teams score)
    goal_modelo: str = ""  # which model produced goal market predictions, if any


MAX_APOSTAS = 500
MAX_MATCHES = 20


# Criteria the user can scale (same ids as app.research.importance.CRITERIA).
CriterionId = Literal["elo", "casa", "ataque", "defesa", "h2h"]
# 0 = ignore the criterion, 1 = default. Capped at 1 (no amplifying beyond the default model).
Multiplier = Annotated[float, Field(ge=0, le=1)]

# Fallback ("criterios-v0") criteria: a pie of shares (same ids as
# app.services.totobola_engine.LEGACY_WEIGHTS_DEFAULT). Each is at most 100% and, unlike the
# multiplicadores above, they must not together add up to more than 100%.
LegacyCriterionId = Literal["forma", "ranking_uefa", "ultimos2", "confronto_direto", "classificacao"]
Share = Annotated[float, Field(ge=0, le=1)]


class DesdobramentoRequest(BaseModel):
    matches: list[MatchInput] = Field(max_length=MAX_MATCHES)
    n_apostas: int = Field(ge=1, le=MAX_APOSTAS)
    apenas_probabilidades: bool = False  # quick check: the probabilities only, no bets
    concurso: str | None = None  # stored with the predictions (BigQuery), optional
    data_sorteio: date | None = None
    # User-scaled criteria of the trained models: 1 = default, 0 = ignore it, 2 = double it. Empty = defaults.
    multiplicadores: dict[CriterionId, Multiplier] = {}
    # Fallback-model criteria (used only for matches with no trained model): direct shares, empty = defaults.
    pesos_antigos: dict[LegacyCriterionId, Share] = {}
    bonus_casa: Share | None = None  # home-side bonus of the fallback model; None = default (10%)

    @model_validator(mode="after")
    def _pesos_antigos_nao_ultrapassam_100(self) -> "DesdobramentoRequest":
        total = sum(self.pesos_antigos.values())
        if total > 1.0 + 1e-9:
            raise ValueError(f"pesos_antigos somam {total:.0%}, mais do que 100%")
        return self


class DesdobramentoResponse(BaseModel):
    probabilities: list[ResultProbabilities]
    apostas: list[list[Literal["1", "X", "2"]]]


class ResumoRequest(BaseModel):
    """The already-computed result of a /desdobramento call: the AI only explains these numbers."""

    probabilities: list[ResultProbabilities] = Field(max_length=MAX_MATCHES)
    n_apostas: int = Field(ge=1, le=MAX_APOSTAS)


class ResumoResponse(BaseModel):
    disponivel: bool  # False when no AI provider is configured (ANTHROPIC_API_KEY unset)
    resumo: str | None = None


class PrizeTier(BaseModel):
    nome: str
    vencedores_portugal: int | None = None  # None when the game doesn't split Portugal vs. total (e.g. Totoloto)
    vencedores_total: int
    valor: str  # free text: "€ 130.000.000,00" or "20.000/mês x 30 anos" (annuity jackpots)


class UltimoSorteio(BaseModel):
    """Winning key and prize table of a game's most recent draw (docs/plano-numeros-frequentes.md)."""

    game: str
    concurso: str
    data_sorteio: date
    chave: list[int]
    chave_extra: list[int] = []  # stars, dream number, lucky number...
    ordem_saida: list[int]
    premios: list[PrizeTier]
    arquivado: bool = False
    data_prevista: date | None = None
    anterior: "UltimoSorteio | None" = None  # the draw before this one


class TotobolaResultado(BaseModel):
    numero: str  # "1".."13" or "Super 14"
    jogo: str  # "Portugal - Noruega"
    resultado: Literal["1", "X", "2"]


class UltimoConcursoTotobola(BaseModel):
    """Results and prize table of a Totobola/Totobola Extra contest's last draw."""

    game: str
    concurso: str
    data_concurso: date
    resultados: list[TotobolaResultado]
    premios: list[PrizeTier]
    arquivado: bool = False
    data_prevista: date | None = None
    anterior: "UltimoConcursoTotobola | None" = None  # the contest before this one


class NumberFrequency(BaseModel):
    numero: int
    saidas: int
    percentagem: float
    ultimo_sorteio: str | None = None  # None if the number didn't come out in the counted window
    data_ultimo_sorteio: date | None = None
    ausencias: int  # draws since this number last came out, within the counted window


class FrequenciaResponse(BaseModel):
    game: str
    desde: date  # date of the oldest draw counted (see the scraper's docstring: a recent window, not all-time)
    n_sorteios: int  # how many draws were counted
    numeros: list[NumberFrequency]


class LotteryTicket(BaseModel):
    numbers: list[int]
    extra_numbers: list[int] = []


class LotteryGenerateRequest(BaseModel):
    count: int = 1


class LotteryGenerateResponse(BaseModel):
    tickets: list[LotteryTicket]


class ConferirRequest(BaseModel):
    concurso: str | None = Field(default=None, min_length=1, max_length=160)
    aposta: str = Field(min_length=1, max_length=100)  # "3 4 6 7 8 + 1", as the site writes a key


class ConferirResponse(BaseModel):
    concurso: str
    data_sorteio: date
    tabela_disponivel: bool  # False while the Santa Casa hasn't published the prize table yet
    numeros: list[int]
    numeros_extra: list[int]
    acertos: list[int]
    acertos_extra: list[int]
    premio: PrizeTier | None = None  # None = no prize (or the table isn't out yet, see above)


class Criterion(BaseModel):
    nome: str
    # Set when the user can scale this criterion: a `multiplicadores` id (trained models) or a
    # `pesos_antigos` id (fallback model) — see CriterionId and LegacyCriterionId above.
    id: str | None = None
    peso: float | None = None  # share of influence in [0, 1]; None when not quantifiable
    detalhe: str = ""


class ModelCriteria(BaseModel):
    """Plain-language description of a prediction model, for the criteria pop-up."""

    modelo: str
    jogos_boletim: int = 0
    titulo: str
    descricao: str
    criterios: list[Criterion]
    # Weight of every criterion in the model that uses all five (what customising works on); see
    # trained_model._full. Equals `criterios` for models that already use all of them.
    pesos_completos: dict[str, float] = {}
    dados: str = ""
    notas: list[str] = []


class GoalMarket(BaseModel):
    probabilidade: float
    fonte: Literal["modelo", "media_liga"]  # the model only where it beat the league's frequency in the backtest


class ExactScore(BaseModel):
    casa: int
    fora: int
    probabilidade: float


class FootballGame(BaseModel):
    """An upcoming game of a covered league, with our forecast and the bookmakers' reference."""

    id: str
    competicao: str  # football-data.co.uk code, e.g. "E0"
    competicao_nome: str
    data: datetime
    casa: str
    fora: str
    prob: list[float] | None = None  # 1, X, 2; None when the teams have too few games in the league
    modelo: str | None = None
    golos_esperados: list[float] | None = None  # home, away
    mais_1_5: float | None = None  # informational only, not backtested (see other_goal_lines)
    mais_2_5: GoalMarket | None = None
    mais_3_5: float | None = None  # informational only, not backtested
    ambas_marcam: GoalMarket | None = None
    resultados_provaveis: list[ExactScore] = []
    casas_de_apostas: list[float] | None = None  # 1, X, 2 implied by the average odds, margin removed
    casas_mais_2_5: float | None = None


class Competition(BaseModel):
    codigo: str
    nome: str
    jogos: int  # upcoming games listed


class SuggestionRequest(BaseModel):
    mensagem: str = Field(min_length=1, max_length=2000)
    contacto: str | None = Field(default=None, max_length=200)  # optional email, for a reply
    empresa: str | None = Field(default=None, max_length=200)  # honeypot: hidden from people, bots fill it in

    @field_validator("mensagem")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("mensagem must not be blank")
        return value.strip()


class BilhetePremio(BaseModel):
    """A ticket-number prize of Lotaria Clássica/Popular: the ticket and its values as the Santa Casa lists them."""

    nome: str  # "1.º Prémio"
    bilhete: str  # "10138"
    valores: list[str]  # Clássica: total, fração · Popular: fração sorteada, restantes frações


class UltimoBilhete(BaseModel):
    game: str
    nome_sorteio: str  # e.g. "43.ª - 170 Anos do Caminho de Ferro"
    concurso: str
    data_sorteio: date
    premios: list[BilhetePremio]
    sequencias_digitos: int  # 4 for Lotaria Clássica, 2 for Lotaria Popular
    sequencias: list[str]  # win when the ticket ends with one of them
    arquivado: bool = False
    data_prevista: date | None = None
    anterior: "UltimoBilhete | None" = None  # the draw before this one


class ConferirBilheteRequest(BaseModel):
    concurso: str | None = Field(default=None, min_length=1, max_length=160)
    bilhete: str = Field(min_length=1, max_length=20)


class ConferirBilheteResponse(BaseModel):
    concurso: str
    data_sorteio: date
    bilhete: str
    premio: BilhetePremio | None = None  # the ticket matches a prize exactly
    sequencia: str | None = None  # the ticket ends with this sequence (only if no exact prize)


class SugestaoBilheteResponse(BaseModel):
    bilhete: str


class UltimoCodigo(BaseModel):
    """Winning codes and prize table of a code game (M1lhão, Chuva de Milionários)."""

    game: str
    concurso: str
    data_sorteio: date
    codigos: list[str]  # every winning code; a ticket wins when its code is one of them
    premios: list[PrizeTier]
    arquivado: bool = False
    data_prevista: date | None = None
    anterior: "UltimoCodigo | None" = None  # the draw before this one


class ConferirCodigoRequest(BaseModel):
    concurso: str | None = Field(default=None, min_length=1, max_length=160)
    codigo: str = Field(min_length=1, max_length=20)


class ConferirCodigoResponse(BaseModel):
    concurso: str
    data_sorteio: date
    codigo: str
    premio: PrizeTier | None = None
