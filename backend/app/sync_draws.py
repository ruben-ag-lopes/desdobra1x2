"""Atualiza o arquivo a partir das páginas oficiais, sem depender de visitas."""
import argparse
import logging
import os

from app.scrapers import santacasa_calendar as calendar, santacasa_results as results
from app.storage.draws import connection, strict_writes


def totobola():
    for draw in calendar.get_totobola_draws():
        if draw.arquivado:
            raise RuntimeError("Calendário indisponível")
        if draw.contest_id:
            calendar.get_contest_matches(draw.contest_id)


def jobs(results_only):
    if not results_only:
        yield "totobola", totobola, ()
        for game in results._RESULT_URLS:
            yield game, calendar.get_lottery_draw, (game,)
    for games, fetch in [
        (results._RESULT_URLS, results.get_ultimo_sorteio),
        (results._TOTOBOLA_RESULT_URLS, results.get_ultimo_concurso_totobola),
        (results._BILHETE_URLS, results.get_ultimo_bilhete),
        (results._CODIGO_URLS, results.get_ultimo_codigo),
    ]:
        for game in games:
            yield game, fetch, (game,)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--resultados", action="store_true", help="Recolher apenas resultados e prémios.")
    options = parser.parse_args()
    if os.getenv("GITHUB_ACTIONS") and not os.getenv("DATABASE_URL", "").strip():
        raise SystemExit("Falta configurar o segredo DATABASE_URL no GitHub.")
    with connection():
        pass
    failed = []
    for game, fetch, args in jobs(options.resultados):
        try:
            item = fetch(*args)
            if getattr(item, "arquivado", False):
                raise RuntimeError("Calendário indisponível")
            print(game, getattr(item, "concurso", ""), flush=True)
        except Exception:
            failed.append(game)
            logging.exception("Falha na atualização de %s", game)
    if failed:
        raise SystemExit("Falhas em " + ", ".join(failed))


if __name__ == "__main__":
    strict_writes.set(True)
    main()
