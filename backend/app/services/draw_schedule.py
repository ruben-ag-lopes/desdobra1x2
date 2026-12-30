"""Horários de verificação em Lisboa. A publicação dos resultados pode ser posterior."""

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

# Segunda-feira = 0. Para o Totobola, a chave depende do fim dos jogos.
CHECKS = {
    "euromilhoes": ((1, 4), time(20)),
    "totoloto": ((2, 5), time(20, 30)),
    "eurodreams": ((0, 3), time(20)),
    "m1lhao": ((4,), time(20)),
    "lotaria_classica": ((1,), time(12, 30)),
    "lotaria_popular": ((3,), time(12, 30)),
    "totobola": ((6,), time(22, 30)),
    "totobola_extra": ((1, 2, 3, 6), time(22, 30)),
    "chuva_milionarios": ((1, 4), time(20)),
}
SPECIAL = {"totobola_extra", "chuva_milionarios"}


def check_date(game: str, instant: datetime) -> date:
    """Última janela de verificação, incluindo meses com cinco sextas-feiras."""
    weekdays, hour = CHECKS[game]
    day = instant.date()
    if instant.time() < hour:
        day -= timedelta(days=1)
    while day.weekday() not in weekdays or (
        game == "m1lhao" and (day + timedelta(days=7)).month == day.month
    ):
        day -= timedelta(days=1)
    return day


def expected_date(game: str, instant: datetime, official: date | None = None) -> date | None:
    """Uma data publicada prevalece sobre a frequência habitual do jogo."""
    if official is not None and datetime.combine(official, CHECKS[game][1]) <= instant:
        return official
    return None if game in SPECIAL else check_date(game, instant)


@dataclass(frozen=True)
class ResultWindow:
    check: date
    expected: date | None
    pending: date | None = None

    def missing(self, game: str, current: date, previous: date | None) -> date | None:
        """A data em falta continua válida até chegar o resultado, mesmo noutro dia da semana."""
        if self.expected and current < self.expected:
            return self.expected
        if self.pending and self.pending not in (current, previous):
            return self.pending
        if game in SPECIAL or previous is None:
            return None
        # A fonte habitual disponibiliza o sorteio atual e o anterior.
        prior = check_date(game, datetime.combine(current, time.min))
        if previous < prior:
            return prior
        return None
