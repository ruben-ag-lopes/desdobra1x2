"""Fontes para treino offline. A aplicação serve apenas os modelos ajustados."""

import csv
import json
import os
import time
from collections import defaultdict
from datetime import datetime

import httpx

from app.research.data import CACHE_DIR, Match

ROOT = CACHE_DIR / "extra"
PUBLIC = "https://raw.githubusercontent.com/ddevetak/football-results-dataset/main/football_results.csv"
ARCHIVE = "D. Devetak, football-results-dataset (CC BY 4.0)"
PORTUGAL = (95, 865, 457, 458, 459, 460, 991)
EUROPE = (2, 3, 848, 531)
SEASONS = (2022, 2023, 2024)
NEW = {
    "AUT": "Bundesliga austríaca", "FIN": "Veikkausliiga", "IRL": "Liga irlandesa",
    "NOR": "Eliteserien", "POL": "Ekstraklasa", "ROU": "Liga romena",
    "RUS": "Liga russa", "SWE": "Allsvenskan", "SWZ": "Liga suíça",
}
EXTRA = {
    "austria2": "Segunda Liga austríaca", "azer": "Liga do Azerbaijão",
    "bulgaria1": "Liga búlgara", "czech1": "Liga checa", "czech2": "Segunda Liga checa",
    "czech3a": "ČFL A", "czech3b": "ČFL B", "denmark1": "Superliga dinamarquesa",
    "denmark2": "Segunda Liga dinamarquesa", "estonia": "Meistriliiga", "finland2": "Ykkönen",
    "france3": "National francês", "germany3": "3. Liga alemã", "germany-north": "Regionalliga Nord",
    "greece2": "Segunda Liga grega", "holland2": "Eerste Divisie", "holland3": "Tweede Divisie",
    "hungary1": "Liga húngara", "hungary2": "Segunda Liga húngara", "ireland2": "Segunda Liga irlandesa",
    "italy3a": "Serie C grupo A", "italy3b": "Serie C grupo B", "italy19": "Primavera 1",
    "latvia": "Virslīga", "lithuania": "A Lyga", "north": "National League North",
    "south": "National League South", "poland2": "Segunda Liga polaca",
    "primera1": "Primera RFEF grupo 1", "primera2": "Primera RFEF grupo 2",
    **{f"segunda{i}": f"Segunda RFEF grupo {i}" for i in range(1, 6)},
    "serbia1": "Liga sérvia", "slovenia1": "Liga eslovena", "sweden2": "Superettan",
    "swiss2": "Challenge League suíça", "turkey2": "Segunda Liga turca",
    "wbelgium1": "Liga belga feminina", "wfrance1": "Liga francesa feminina",
    "wgermany1": "Frauen-Bundesliga", "wsweden": "Damallsvenskan",
}
PT_NAMES = {
    "Os Belenenses": "CF Os Belenenses", "Leiria": "União de Leiria", "Felgueiras": "Felgueiras 1932",
    "Lusitania FC": "Lusitânia Lourosa", "Belenenses": "CF Os Belenenses", "SC Farense": "Farense",
    "AFS": "AVS",
}
UEFA_NAMES = {"Bayern München": "Bayern Munich", "Paris Saint-Germain": "Paris Saint Germain"}


def fixtures(payload):
    if payload.get("errors"):
        raise ValueError(f"API-Football: {payload['errors']}")
    rows = []
    for game in payload["response"]:
        fixture = game["fixture"]
        if fixture["status"]["short"] not in {"FT", "AET", "PEN"}:
            continue
        goals = game["score"]["fulltime"]
        if goals["home"] is not None and goals["away"] is not None:
            rows.append([fixture["date"][:10], game["teams"]["home"]["name"], game["teams"]["away"]["name"],
                         goals["home"], goals["away"]])
    return sorted(rows)


def download():
    ROOT.mkdir(exist_ok=True, parents=True)
    with httpx.Client(timeout=30, follow_redirects=True) as client:
        for code in [*NEW, "football_results"]:
            url = PUBLIC if code == "football_results" else f"https://www.football-data.co.uk/new/{code}.csv"
            response = client.get(url)
            response.raise_for_status()
            if b"Home,Away" not in response.content[:200] and b"home_team,away_team" not in response.content[:200]:
                raise ValueError(f"Formato inesperado em {code}")
            (ROOT / f"{code}.csv").write_bytes(response.content)
    for league in (*PORTUGAL, *EUROPE, 96, 97, 525, 14):
        for season in SEASONS:
            path = ROOT / f"{league}_{season}.json"
            if path.exists():
                continue
            response = httpx.get("https://v3.football.api-sports.io/fixtures", timeout=30,
                                 headers={"x-apisports-key": os.environ["API_FOOTBALL_KEY"]},
                                 params={"league": league, "season": season})
            response.raise_for_status()
            rows = fixtures(response.json())
            if not rows:
                raise ValueError(f"Sem jogos em {league}/{season}")
            path.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
            time.sleep(6.2)


def api_games(ids, names=None):
    names = names or {}
    for league in ids:
        for season in SEASONS:
            path = ROOT / f"{league}_{season}.json"
            for day, home, away, hg, ag in json.loads(path.read_text(encoding="utf-8")):
                yield Match(datetime.fromisoformat(day), names.get(home, home), names.get(away, away), hg, ag)


def datasets():
    archive = defaultdict(list)
    with (ROOT / "football_results.csv").open(encoding="utf-8-sig") as file:
        for row in csv.DictReader(file):
            code = row["league"]
            if code not in EXTRA and code != "portugal2":
                continue
            home, away = row["home_team"], row["away_team"]
            if code == "portugal2":
                if int(row["season"][:4]) <= max(SEASONS):
                    continue
                home, away = PT_NAMES.get(home, home), PT_NAMES.get(away, away)
            archive[code].append(Match(datetime.fromisoformat(row["match_date"]), home, away,
                                       int(row["home_goals"]), int(row["away_goals"])))
    for code, title in NEW.items():
        games = []
        with (ROOT / f"{code}.csv").open(encoding="utf-8-sig") as file:
            for row in csv.DictReader(file):
                if row["HG"] and row["AG"]:
                    games.append(Match(datetime.strptime(row["Date"], "%d/%m/%Y"), row["Home"], row["Away"],
                                       int(row["HG"]), int(row["AG"])))
        yield code, title, "football-data.co.uk", games
    for code, title in EXTRA.items():
        yield code, title, ARCHIVE, archive[code]
    yield "PT", "Liga 2, Liga 3 e Campeonato de Portugal", f"API-Football e {ARCHIVE}", [
        *api_games(PORTUGAL, PT_NAMES), *archive["portugal2"]
    ]
    yield "UEFA", "Competições europeias de clubes", "API-Football", list(api_games(EUROPE, UEFA_NAMES))
    yield "CUPS", "Taças portuguesas", "API-Football", list(api_games([96, 97], PT_NAMES))
    yield "UWCL", "Liga dos Campeões feminina", "API-Football", list(api_games([525]))
    yield "UYL", "UEFA Youth League", "API-Football", list(api_games([14]))
