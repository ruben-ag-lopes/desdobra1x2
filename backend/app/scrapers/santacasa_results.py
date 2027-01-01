"""Last draw (winning key + prize table) and per-number frequency, scraped from the Santa Casa
results pages (plain server-rendered HTML, no JavaScript needed — see
docs/plano-numeros-frequentes.md for the page URLs and structure this relies on).

The frequency is computed by us, over the recent draws the "Consultar Sorteios" dropdown offers
(~30, several months) — not "since the game started". We tried fetching a full year by walking
contest ids backwards, but ids are shared across all Santa Casa games and are NOT evenly spaced
per game (jumps beyond the dropdown's own range land on other games' draws or on gaps), so the
result would be silently wrong. The dropdown's own list is what the site itself vouches for.
"""

import logging
import re
from datetime import date, datetime

from bs4 import BeautifulSoup

from app.cache import TTLCache
from app.scrapers.santacasa_http import fetch_page
from app.services import draw_schedule
from app.services.lottery_generator import RULES
from app.storage import draws as archive
from app.models import (
    BilhetePremio,
    FrequenciaResponse,
    NumberFrequency,
    PrizeTier,
    TotobolaResultado,
    UltimoBilhete,
    UltimoCodigo,
    UltimoConcursoTotobola,
    UltimoSorteio,
)

_result_cache = TTLCache(ttl_seconds=300)
_special_checks = TTLCache(ttl_seconds=24 * 3600)

_RESULT_URLS = {
    "totoloto": "https://www.jogossantacasa.pt/web/SCCartazResult/totolotoNew",
    "euromilhoes": "https://www.jogossantacasa.pt/web/SCCartazResult/",
    "eurodreams": "https://www.jogossantacasa.pt/web/ResultsBoard/EuroDreams",
}
_TOTOBOLA_RESULT_URLS = {
    "totobola": "https://www.jogossantacasa.pt/web/SCCartazResult/bolaNormal",
    "totobola_extra": "https://www.jogossantacasa.pt/web/SCCartazResult/bolaExtra1",
}
_BILHETE_URLS = {
    "lotaria_classica": "https://www.jogossantacasa.pt/web/SCCartazResult/lotClass",
    "lotaria_popular": "https://www.jogossantacasa.pt/web/SCCartazResult/lotPop",
}
_CODIGO_URLS = {
    "m1lhao": "https://www.jogossantacasa.pt/web/SCCartazResult/m1lhao",
    "chuva_milionarios": "https://www.jogossantacasa.pt/web/SCCartazResult/cmil",
}
# Highest possible main number, so numbers absent from the sample still show up (0 saídas).
_MAX_NUMBER = {"totoloto": 49, "euromilhoes": 50, "eurodreams": 40}


def _soup(url: str) -> BeautifulSoup:
    resp = fetch_page(url)
    return BeautifulSoup(resp.text, "html.parser")


def _int(text: str) -> int:
    return int(text.replace(".", "").strip() or 0)


def _draw_info(soup: BeautifulSoup) -> tuple[str, date]:
    info = soup.select_one("span.dataInfo")
    if info is None:
        raise ValueError("Could not find the draw info block")
    lines = [line.strip() for line in info.get_text("\n").splitlines() if line.strip()]
    concurso = lines[0].split(":", 1)[1].strip()
    data_sorteio = datetime.strptime(lines[1].rsplit("-", 1)[1].strip(), "%d/%m/%Y").date()
    return concurso, data_sorteio


def _winning_key(soup: BeautifulSoup, game: str) -> tuple[list[int], list[int], list[int]]:
    """(chave, chave_extra, ordem_saida) — ordem_saida includes any extra numbers too."""
    key_rows = soup.select("div.betMiddle.twocol.regPad ul[class*='colum'] > li")
    if len(key_rows) < 2:
        raise ValueError("Could not find the winning key")
    main_text, _, extra_text = key_rows[0].get_text(strip=True).partition("+")
    chave = [int(n) for n in main_text.split()]
    chave_extra = [int(n) for n in extra_text.split()] if extra_text else []
    ordem_text, _, ordem_extra_text = key_rows[1].get_text(strip=True).partition("+")
    ordem = [int(n) for n in ordem_text.split()]
    ordem_extra = [int(n) for n in ordem_extra_text.split()]
    rules = RULES[game]
    for group, numbers, order in (("main", chave, ordem), ("extra", chave_extra, ordem_extra)):
        low, high = rules[f"{group}_range"]
        if (len(numbers) != rules[f"{group}_count"] or len(set(numbers)) != len(numbers)
                or any(n < low or n > high for n in numbers) or sorted(order) != sorted(numbers)):
            raise ValueError(f"Chave ou ordem de saída inválida para {game}")
    return chave, chave_extra, ordem + ordem_extra


def _recent_contests(soup: BeautifulSoup) -> list[str]:
    """Contest ids the page's own "Consultar Sorteios" dropdown offers, newest first."""
    select = soup.select_one("select[name=selectContest]")
    if select is None:
        return []
    return [opt["value"] for opt in select.select("option") if opt.get("value")]


def _prize_tiers(soup: BeautifulSoup) -> list[PrizeTier]:
    premios = []
    for row in soup.select("div.stripped.betMiddle ul[class*='colum']"):
        cells = [li.get_text(strip=True) for li in row.select("li")]
        if len(cells) < 4:
            continue
        nome, acertos, *vencedores, valor = cells
        vencedores_total = _int(vencedores[-1]) if vencedores[-1].replace(".", "").isdigit() else 0
        vencedores_portugal = _int(vencedores[0]) if len(vencedores) == 2 and vencedores[0].replace(".", "").isdigit() else None
        premios.append(
            PrizeTier(
                nome=f"{nome} — {acertos}",
                vencedores_portugal=vencedores_portugal,
                vencedores_total=vencedores_total,
                valor=re.sub(r"\s+", " ", valor.replace("\xa0", " ")).strip(),
            )
        )
    return premios


def _com_anterior(url: str, parse, game: str):
    """The newest draw plus the one before it, from the site's own "Consultar" dropdown.
    If the older page fails, only the newest is shown: it must not hide the current draw."""
    soup = _soup(url)
    atual = parse(soup, game)
    ids = _recent_contests(soup)
    if len(ids) > 1:
        try:
            anterior = parse(_soup(f"{url}?selectContest={ids[1]}"), game)
            if archive.number(anterior.concurso) == archive.number(atual.concurso):
                raise ValueError("A fonte repetiu o concurso atual")
            atual.anterior = anterior
        except Exception:
            logging.warning("Concurso anterior indisponível para %s", game, exc_info=True)
    return atual


def _fetch_ultimo_sorteio(game: str) -> UltimoSorteio:
    return _com_anterior(_RESULT_URLS[game], _ultimo_sorteio, game)


def _fetch_ultimo_concurso_totobola(game: str) -> UltimoConcursoTotobola:
    return _com_anterior(_TOTOBOLA_RESULT_URLS[game], _ultimo_concurso_totobola, game)


def _fetch_ultimo_bilhete(game: str) -> UltimoBilhete:
    return _com_anterior(_BILHETE_URLS[game], _ultimo_bilhete, game)


def _fetch_ultimo_codigo(game: str) -> UltimoCodigo:
    return _com_anterior(_CODIGO_URLS[game], _ultimo_codigo, game)


def _ultimo_sorteio(soup: BeautifulSoup, game: str) -> UltimoSorteio:
    concurso, data_sorteio = _draw_info(soup)
    chave, chave_extra, ordem_saida = _winning_key(soup, game)

    return UltimoSorteio(
        game=game,
        concurso=concurso,
        data_sorteio=data_sorteio,
        chave=chave,
        chave_extra=chave_extra,
        ordem_saida=ordem_saida,
        premios=_prize_tiers(soup),
    )


def _ultimo_concurso_totobola(soup: BeautifulSoup, game: str) -> UltimoConcursoTotobola:
    concurso, data_concurso = _draw_info(soup)

    resultados = []
    for group in soup.select("div.keyMiddle.left > ul"):
        cells = [li.get_text(strip=True) for li in group.select("li")]
        if len(cells) != 2 or cells[1] not in ("1", "X", "2"):
            continue
        numero, _, jogo = cells[0].partition(".")
        resultados.append(TotobolaResultado(numero=numero.strip(), jogo=jogo.strip(), resultado=cells[1]))
    if not resultados:
        raise ValueError(f"Could not find the match results for {game}")

    return UltimoConcursoTotobola(
        game=game, concurso=concurso, data_concurso=data_concurso, resultados=resultados, premios=_prize_tiers(soup)
    )


def _ultimo_bilhete(soup: BeautifulSoup, game: str) -> UltimoBilhete:
    concurso, data_sorteio = _draw_info(soup)

    premios = []
    for row in soup.select("div.stripped.betMiddle ul[class*='colum']"):
        cells = [li.get_text(strip=True) for li in row.select("li")]
        if len(cells) == 4:
            premios.append(BilhetePremio(nome=cells[0], bilhete=cells[1], valores=cells[2:]))
    if not premios:
        raise ValueError(f"Could not find the ticket prizes for {game}")

    # The sequences block sits under a header like "Sequências de 4 algarismos".
    header = next((d for d in soup.select("div.betHeader") if re.search(r"de \d+ algarismos", d.get_text(" "))), None)
    if header is None:
        raise ValueError(f"Could not find the sequences for {game}")
    digitos = int(re.search(r"de (\d+)", header.get_text(" ")).group(1))
    body = header.find_next_sibling("div", class_="betMiddle")
    sequencias = re.findall(r"\d+", body.get_text(" ")) if body else []

    nome_sorteio = soup.select_one("span.totalBet strong").get_text(strip=True)
    return UltimoBilhete(
        game=game, nome_sorteio=nome_sorteio, concurso=concurso, data_sorteio=data_sorteio, premios=premios, sequencias_digitos=digitos, sequencias=sequencias
    )


def _ultimo_codigo(soup: BeautifulSoup, game: str) -> UltimoCodigo:
    concurso, data_sorteio = _draw_info(soup)

    codigos = [li.get_text(strip=True) for li in soup.select("li[id^='code_']")]
    if not codigos:
        raise ValueError(f"Could not find the winning codes for {game}")

    premios = []
    for row in soup.select("div.stripped ul[class*='colum']"):
        cells = [re.sub(r"\s+", " ", li.get_text(" ")).strip() for li in row.select("li")]
        if len(cells) not in (3, 4):
            continue
        # With 4 cells the table splits Portugal from the total: nome, PT, total, valor.
        nome, *vencedores, valor = cells
        pt, total = (_int(vencedores[0]), _int(vencedores[1])) if len(vencedores) == 2 else (None, _int(vencedores[0]))
        premios.append(PrizeTier(nome=nome, vencedores_portugal=pt, vencedores_total=total, valor=valor))

    return UltimoCodigo(game=game, concurso=concurso, data_sorteio=data_sorteio, codigos=codigos, premios=premios)


def _fetch_frequencia(game: str) -> FrequenciaResponse:
    """Number frequency over the recent draws the site's own dropdown lists (see module docstring)."""
    front_page = _soup(_RESULT_URLS[game])
    contest_ids = _recent_contests(front_page)
    if not contest_ids:
        raise ValueError(f"Could not find the list of recent draws for {game}")

    draws: list[tuple[str, date, list[int]]] = []
    for i, contest_id in enumerate(contest_ids):
        soup = front_page if i == 0 else _soup(f"{_RESULT_URLS[game]}?selectContest={contest_id}")
        concurso, data_sorteio = _draw_info(soup)
        chave, _, _ = _winning_key(soup, game)
        if any(archive.number(previous[0]) == archive.number(concurso) for previous in draws):
            raise ValueError("Concurso repetido na amostra de frequências")
        draws.append((concurso, data_sorteio, chave))

    last_seen: dict[int, tuple[str, date]] = {}
    counts: dict[int, int] = dict.fromkeys(range(1, _MAX_NUMBER[game] + 1), 0)
    for concurso, data_sorteio, chave in draws:  # newest first: the first hit per number is its latest
        for n in chave:
            counts[n] += 1
            last_seen.setdefault(n, (concurso, data_sorteio))

    total = len(draws)
    numeros = [
        NumberFrequency(
            numero=n,
            saidas=saidas,
            percentagem=round(100 * saidas / total, 2) if total else 0.0,
            ultimo_sorteio=last_seen.get(n, (None, None))[0],
            data_ultimo_sorteio=last_seen.get(n, (None, None))[1],
            ausencias=next((i for i, (_, _, chave) in enumerate(draws) if n in chave), total),
        )
        for n, saidas in counts.items()
    ]

    return FrequenciaResponse(game=game, desde=draws[-1][1], n_sorteios=total, numeros=numeros)


def _archived_result(key, fetch, game, model):
    def load():
        result = fetch(game)
        archive.save(result)
        if result.anterior:
            archive.save(result.anterior)
        return result

    if archive.strict_writes.get():
        return load()

    instant = datetime.fromisoformat(archive.now())
    saved, window = archive.read_result(game, model, instant)
    if saved and not archive.missing_result(window, saved):
        check_special = game in draw_schedule.SPECIAL and archive.result_date(saved) < window.check
        missing_prizes = not saved.premios and archive.result_date(saved) >= window.check
        if not check_special and not missing_prizes:
            return saved
    else:
        check_special = False

    def current():
        # Uma janela nova deve invalidar uma resposta obtida antes do sorteio.
        cache_key = f"{key}:{game}:{window.expected or window.check}"
        # Não reutilizar uma falha ou uma resposta desatualizada na mesma janela.
        if saved and archive.missing_result(window, saved):
            result = load()
        else:
            result = _result_cache.get_or_set(cache_key, load)
            if archive.missing_result(window, result) or not result.premios:
                _result_cache.discard(cache_key)
        if not saved:
            return result
        if archive.result_date(result) < archive.result_date(saved):
            return saved
        if archive.number(result.concurso) == archive.number(saved.concurso):
            if len(result.premios) < len(saved.premios):
                return saved
            if saved.anterior and not result.anterior:
                return result.model_copy(update={"anterior": saved.anterior})
        return result

    try:
        # Sem concurso anunciado, procurar novidades uma vez por janela, sem presumir um sorteio.
        result = _special_checks.get_or_set(f"{game}:{window.check}", current) if check_special else current()
    except Exception:
        if not saved:
            raise
        logging.warning("Fonte indisponível. A usar o arquivo de %s.", game, exc_info=True)
        result = saved
    missing = archive.missing_result(window, result)
    if missing:
        return result.model_copy(update={"data_prevista": missing})
    return result


def get_ultimo_sorteio(game: str) -> UltimoSorteio:
    return _archived_result("ultimo_sorteio", _fetch_ultimo_sorteio, game, UltimoSorteio)


def get_ultimo_concurso_totobola(game: str) -> UltimoConcursoTotobola:
    return _archived_result("ultimo_concurso_totobola", _fetch_ultimo_concurso_totobola, game, UltimoConcursoTotobola)


def get_frequencia(game: str) -> FrequenciaResponse:
    def fetch():
        try:
            saved = [r for r in archive.recent_results(game, 50) if r.get("chave")]
        except Exception:
            saved = []
        if not saved:
            return _fetch_frequencia(game)
        if saved:
            numeros = []
            for number in range(1, _MAX_NUMBER[game] + 1):
                hits = [i for i, draw in enumerate(saved) if number in draw["chave"]]
                last = saved[hits[0]] if hits else None
                numeros.append(NumberFrequency(
                    numero=number, saidas=len(hits), percentagem=round(100 * len(hits) / len(saved), 2),
                    ultimo_sorteio=last["concurso"] if last else None,
                    data_ultimo_sorteio=last["data_sorteio"] if last else None,
                    ausencias=hits[0] if hits else len(saved),
                ))
            return FrequenciaResponse(game=game, desde=saved[-1]["data_sorteio"], n_sorteios=len(saved), numeros=numeros)

    return fetch()


def get_ultimo_bilhete(game: str) -> UltimoBilhete:
    return _archived_result("ultimo_bilhete", _fetch_ultimo_bilhete, game, UltimoBilhete)


def get_ultimo_codigo(game: str) -> UltimoCodigo:
    return _archived_result("ultimo_codigo", _fetch_ultimo_codigo, game, UltimoCodigo)
