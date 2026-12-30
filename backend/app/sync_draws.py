"""Atualiza o arquivo a partir das páginas oficiais, sem depender de visitas."""
import argparse
import logging
import os
import time
from datetime import datetime

from app.scrapers import santacasa_calendar as calendar, santacasa_results as results
from app.storage.draws import connection, latest_results, missing_result, now, number, result_window, save, strict_writes


def totobola():
    draws = calendar.get_totobola_draws()
    if not draws:
        raise RuntimeError("Calendário do Totobola indisponível")
    failures = []
    for draw in draws:
        try:
            if draw.arquivado or not draw.contest_id or not calendar.get_contest_matches(draw.contest_id):
                raise RuntimeError("Jogos indisponíveis")
        except Exception:
            logging.exception("Falha nos jogos de %s %s", draw.game, draw.concurso)
            failures.append(draw.concurso)
    if failures:
        raise RuntimeError("Jogos em falta nos concursos " + ", ".join(failures))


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


def recover_history():
    """Consulta só os identificadores publicados no seletor oficial de cada jogo."""
    failures = []
    for urls, parse in (
        (results._RESULT_URLS, results._ultimo_sorteio),
        (results._TOTOBOLA_RESULT_URLS, results._ultimo_concurso_totobola),
        (results._BILHETE_URLS, results._ultimo_bilhete),
        (results._CODIGO_URLS, results._ultimo_codigo),
    ):
        for game, url in urls.items():
            try:
                page = results._soup(url)
                ids = results._recent_contests(page)
                current = parse(page, game)
                save(current)
            except Exception:
                logging.exception("Falha na página de %s", game)
                failures.append(game)
                continue
            seen = {current.concurso}
            for contest_id in ids[1:]:
                time.sleep(0.25)
                try:
                    item = parse(results._soup(f"{url}?selectContest={contest_id}"), game)
                    if item.concurso in seen:
                        raise ValueError("Concurso repetido na fonte")
                    save(item)
                    seen.add(item.concurso)
                except Exception:
                    logging.exception("Falha em %s, identificador %s", game, contest_id)
                    failures.append(game)
            print(game, len(seen), flush=True)
    if failures:
        raise SystemExit("Falhas em " + ", ".join(sorted(set(failures))))


def verify_result(item):
    """Confirmar a leitura pelo mesmo caminho usado pela API após a gravação."""
    with connection() as run:
        saved = latest_results(item.game, type(item), run=run)
        window = result_window(item.game, datetime.fromisoformat(now()), run=run)
    missing = missing_result(window, saved or item)
    if missing:
        raise RuntimeError(f"Resultado de {item.game} por confirmar para {missing:%d/%m/%Y}")
    for expected in (item, item.anterior):
        if expected is None:
            break
        if not expected.premios:
            raise RuntimeError(f"Prémios indisponíveis em {expected.concurso}")
        if not saved or number(saved.concurso) != number(expected.concurso):
            raise RuntimeError(f"O arquivo diverge da fonte em {expected.concurso}")
        fields = {"anterior", "arquivado"}
        if saved.model_dump(exclude=fields) != expected.model_dump(exclude=fields):
            raise RuntimeError(f"Dados inconsistentes após gravar {expected.concurso}")
        saved = saved.anterior


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--resultados", action="store_true", help="Recolher apenas resultados e prémios.")
    modes.add_argument("--historico", action="store_true", help="Recuperar os concursos listados pela fonte.")
    options = parser.parse_args()
    if os.getenv("GITHUB_ACTIONS") and not os.getenv("DATABASE_URL", "").strip():
        raise SystemExit("Falta configurar o segredo DATABASE_URL no GitHub.")
    with connection():
        pass
    if options.historico:
        return recover_history()
    failed = []
    # Priorizar resultados se a fonte demorar a responder ao calendário.
    for game, fetch, args in sorted(jobs(options.resultados), key=lambda job: job[1].__module__ != results.__name__):
        try:
            item = fetch(*args)
            if (fetch is calendar.get_lottery_draw and item is None) or getattr(item, "arquivado", False):
                raise RuntimeError("Calendário indisponível")
            if hasattr(item, "premios"):
                verify_result(item)
            print(game, getattr(item, "concurso", ""), flush=True)
        except Exception:
            failed.append(game)
            logging.exception("Falha na atualização de %s", game)
    if failed:
        raise SystemExit("Falhas em " + ", ".join(failed))


if __name__ == "__main__":
    strict_writes.set(True)
    main()
