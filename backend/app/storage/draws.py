"""Arquivo de concursos oficiais. SQLite local ou PostgreSQL partilhado."""
import json
import logging
import os
import re
import sqlite3
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from app.models import Draw, FixtureInfo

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


def _save_result(execute, item):
    day = getattr(item, "data_concurso", None) or item.data_sorteio
    key = (item.game, number(item.concurso))
    payload = item.model_dump_json(exclude={"anterior"})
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


def active(games):
    with connection() as execute:
        rows = execute("""SELECT calendario FROM sorteios WHERE resultado IS NULL AND fecho > ?
                          ORDER BY fecho""", (now(),)).fetchall()
    return [draw for row in rows if (draw := Draw.model_validate_json(row[0])).game in games]


def read_available(read, *args):
    """A sincronização consulta sempre a fonte. A interface privilegia os dados persistidos."""
    if strict_writes.get():
        return None
    try:
        return read(*args)
    except Exception:
        log.exception("Falha na leitura do arquivo de sorteios")
        return None


def fixtures(contest_id, items=None):
    with connection() as execute:
        rows = execute("""SELECT jogo,numero,jogos FROM sorteios
                          WHERE identificador=? AND fecho > ? AND resultado IS NULL""",
                       (contest_id, now())).fetchall()
        if len(rows) != 1:
            return []
        game, key, saved = rows[0]
        if items:
            execute("UPDATE sorteios SET jogos=? WHERE jogo=? AND numero=?",
                    (json.dumps([m.model_dump() for m in items]), game, key))
        return [FixtureInfo.model_validate(m) for m in json.loads(saved)] if saved else []


def latest_results(game, model):
    with connection() as execute:
        rows = execute("""SELECT resultado FROM sorteios WHERE jogo=? AND resultado IS NOT NULL
                          ORDER BY data DESC, numero DESC LIMIT 2""", (game,)).fetchall()
    if not rows:
        return None
    result = model.model_validate_json(rows[0][0])
    result.arquivado = True
    if len(rows) == 2:
        result.anterior = model.model_validate_json(rows[1][0])
        result.anterior.arquivado = True
    return result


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
