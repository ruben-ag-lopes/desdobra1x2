"""Arquivo de concursos oficiais. SQLite local ou PostgreSQL partilhado."""
import json
import logging
import os
import re
import sqlite3
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from app.models import Draw, FixtureInfo
from app.services import draw_schedule

log = logging.getLogger(__name__)
strict_writes = ContextVar("strict_writes", default=False)


@contextmanager
def connection():
    url = os.getenv("DATABASE_URL")
    if url:
        import psycopg

        db = psycopg.connect(url, connect_timeout=5)
    else:
        default = Path("/tmp") if os.getenv("VERCEL") else Path(__file__).resolve().parents[2] / "data"
        directory = Path(os.getenv("DATA_DIR") or default)
        directory.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(directory / "sorteios.sqlite3")
    try:
        with db:
            def execute(sql, params=()):
                return db.execute(sql.replace("?", "%s") if url else sql, params)

            # A conta da aplicação pode trabalhar sem permissão para criar tabelas.
            if not url or execute("SELECT to_regclass('public.sorteios')").fetchone()[0] is None:
                execute("""CREATE TABLE IF NOT EXISTS sorteios (
                    jogo TEXT NOT NULL, numero TEXT NOT NULL, data TEXT, fecho TEXT,
                    calendario TEXT, identificador TEXT, jogos TEXT, resultado TEXT,
                    PRIMARY KEY (jogo, numero))""")
            yield execute
    finally:
        db.close()


def number(value):
    match = re.search(r"(\d+)\s*/\s*(\d{4})", value)
    return f"{int(match[1])}/{match[2]}" if match else value.strip()


def result_date(item):
    return getattr(item, "data_concurso", None) or item.data_sorteio


def _save_result(execute, item):
    day = result_date(item)
    key = (item.game, number(item.concurso))
    payload = item.model_dump_json(exclude={"anterior", "data_prevista"})
    # O conflito bloqueia a linha até ao fim da transação, incluindo no PostgreSQL.
    written = execute("""INSERT INTO sorteios (jogo,numero,data,resultado) VALUES (?,?,?,?)
        ON CONFLICT (jogo,numero) DO UPDATE SET data=excluded.data, resultado=excluded.resultado
        WHERE sorteios.resultado IS NULL""", (*key, day.isoformat(), payload))
    if written.rowcount:
        return
    saved = execute("SELECT resultado FROM sorteios WHERE jogo=? AND numero=?", key).fetchone()[0]
    previous = json.loads(saved)
    for field in ("premios", "resultados", "codigos", "sequencias"):
        if len(previous.get(field, [])) > len(getattr(item, field, [])):
            raise ValueError(f"Atualização incompleta de {field} em {item.game} {item.concurso}")
    if saved != payload:
        execute("UPDATE sorteios SET data=?, resultado=? WHERE jogo=? AND numero=?",
                (day.isoformat(), payload, *key))


def save(*items):
    """Não bloquear a leitura da fonte quando a base está indisponível."""
    if not items:
        return
    try:
        with connection() as execute:
            for item in items:
                if isinstance(item, Draw):
                    execute("""INSERT INTO sorteios (jogo,numero,data,fecho,calendario,identificador)
                        VALUES (?,?,?,?,?,?) ON CONFLICT (jogo,numero) DO UPDATE SET
                        calendario=excluded.calendario, fecho=excluded.fecho, identificador=excluded.identificador,
                        data=CASE WHEN sorteios.resultado IS NULL THEN excluded.data ELSE sorteios.data END""",
                        (item.game, number(item.concurso), item.data_sorteio and item.data_sorteio.isoformat(),
                         item.fecha_apostas and item.fecha_apostas.isoformat(), item.model_dump_json(), item.contest_id))
                else:
                    _save_result(execute, item)
    except Exception:
        if strict_writes.get():
            raise
        log.exception("Falha ao guardar concursos")


def now():
    return datetime.now(ZoneInfo("Europe/Lisbon")).replace(tzinfo=None).isoformat()


def active(games, *, run=None):
    if run is None:
        with connection() as execute:
            return active(games, run=execute)
    rows = run("""SELECT calendario FROM sorteios WHERE resultado IS NULL AND fecho > ?
                          ORDER BY fecho""", (now(),)).fetchall()
    return [draw for row in rows if (draw := Draw.model_validate_json(row[0])).game in games]


def record_sync(success: bool):
    """Um dia com alguma recolha bem sucedida interrompe a sequência de falhas."""
    day = now()[:10]
    with connection() as run:
        run("""CREATE TABLE IF NOT EXISTS sync_sorteios (
            dia TEXT PRIMARY KEY, sucesso INTEGER NOT NULL)""")
        run("""INSERT INTO sync_sorteios (dia, sucesso) VALUES (?, ?)
               ON CONFLICT (dia) DO UPDATE SET sucesso=excluded.sucesso
               WHERE sync_sorteios.sucesso=0""", (day, int(success)))


def direct_mode(run):
    """Ativar após três dias consecutivos de falhas e manter até ao próximo sucesso."""
    exists = ("SELECT to_regclass('public.sync_sorteios')" if os.getenv("DATABASE_URL")
              else "SELECT 1 FROM sqlite_master WHERE name='sync_sorteios'")
    if not (run(exists).fetchone() or [None])[0]:
        return False
    days = run("""SELECT dia FROM sync_sorteios WHERE dia >
                  COALESCE((SELECT MAX(dia) FROM sync_sorteios WHERE sucesso=1), '')
                  ORDER BY dia""").fetchall()
    streak = 0
    previous = None
    for (day,) in days:
        current = date.fromisoformat(day)
        streak = streak + 1 if previous and current - previous == timedelta(days=1) else 1
        if streak == 3:
            return True
        previous = current
    return False


def read_available(read, *args):
    """Devolver o arquivo e indicar se a fonte deve ter prioridade."""
    if strict_writes.get():
        return None, True
    saved = None
    try:
        with connection() as run:
            saved = read(*args, run=run)
            return saved, not saved or direct_mode(run)
    except Exception:
        log.exception("Falha na leitura do arquivo de sorteios")
        return saved, True


def prefer_source(saved, direct, fetch):
    if not direct:
        return saved
    try:
        fresh = fetch()
    except Exception:
        if not saved:
            raise
        log.warning("Fonte indisponível. A usar o arquivo de sorteios.", exc_info=True)
        return saved
    return fresh if fresh or saved is None else saved


def fixtures(contest_id, items=None, *, run=None):
    if run is None:
        with connection() as execute:
            return fixtures(contest_id, items, run=execute)
    rows = run("""SELECT jogo,numero,jogos FROM sorteios
                  WHERE identificador=? AND fecho > ? AND resultado IS NULL""",
               (contest_id, now())).fetchall()
    if len(rows) != 1:
        return []
    game, key, saved = rows[0]
    if items:
        run("UPDATE sorteios SET jogos=? WHERE jogo=? AND numero=?",
            (json.dumps([m.model_dump() for m in items]), game, key))
    return [FixtureInfo.model_validate(m) for m in json.loads(saved)] if saved else []


def latest_results(game, model, *, run=None):
    if run is None:
        with connection() as execute:
            return latest_results(game, model, run=execute)
    rows = run("""SELECT resultado FROM sorteios WHERE jogo=? AND resultado IS NOT NULL
                          ORDER BY data DESC, numero DESC LIMIT 2""", (game,)).fetchall()
    if not rows:
        return None
    result = model.model_validate_json(rows[0][0])
    result.arquivado = True
    if len(rows) == 2:
        result.anterior = model.model_validate_json(rows[1][0])
        result.anterior.arquivado = True
    return result


def result_window(game, instant, *, run):
    """Usar o calendário publicado para concursos adiados ou extraordinários."""
    check = draw_schedule.check_date(game, instant)
    rows = run("""SELECT data, resultado IS NULL FROM sorteios WHERE jogo=? AND calendario IS NOT NULL
                  AND data <= ? ORDER BY data DESC LIMIT 2""", (game, instant.date().isoformat())).fetchall()
    official = date.fromisoformat(rows[0][0]) if rows else None
    if game not in draw_schedule.SPECIAL and official and official < check:
        official = None
    expected = draw_schedule.expected_date(game, instant, official)
    pending = next((date.fromisoformat(day) for day, missing in rows
                    if missing and datetime.combine(date.fromisoformat(day), draw_schedule.CHECKS[game][1]) <= instant),
                   None)
    return draw_schedule.ResultWindow(check, expected, pending)


def missing_result(window, result):
    previous = result_date(result.anterior) if result.anterior else None
    return window.missing(result.game, result_date(result), previous)


def read_result(game, model, instant):
    """Ler a previsão do calendário e o resultado no mesmo acesso à base."""
    def snapshot(*, run):
        return latest_results(game, model, run=run), result_window(game, instant, run=run)

    snapshot_data, direct = read_available(snapshot)
    if snapshot_data is None:
        window = draw_schedule.ResultWindow(draw_schedule.check_date(game, instant),
                                            draw_schedule.expected_date(game, instant))
        return None, True, window
    saved, window = snapshot_data
    return saved, direct or not saved, window


def recent_results(game, limit=50):
    with connection() as execute:
        rows = execute("""SELECT resultado FROM sorteios WHERE jogo=? AND resultado IS NOT NULL
                          ORDER BY data DESC, numero DESC LIMIT ?""", (game, limit)).fetchall()
    return [json.loads(row[0]) for row in rows]


def history(game, limit=30):
    with connection() as execute:
        rows = execute("""SELECT calendario,resultado,jogos,fecho FROM sorteios WHERE jogo=?
                          ORDER BY data DESC, numero DESC LIMIT ?""", (game, limit)).fetchall()
    return [{"estado": "concluido" if result else "em_jogo" if deadline and deadline > now() else "aguarda_resultado",
             "calendario": calendar and json.loads(calendar), "resultado": result and json.loads(result),
             "jogos": matches and json.loads(matches)}
            for calendar, result, matches, deadline in rows]
