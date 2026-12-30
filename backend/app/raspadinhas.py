"""Recolha diária do catálogo oficial e pesquisa de notícias para revisão editorial."""
import json
import os
import re
import unicodedata
from datetime import datetime
from email.utils import parsedate_to_datetime
from pathlib import Path
from xml.etree import ElementTree
from zoneinfo import ZoneInfo

import httpx
from bs4 import BeautifulSoup

from app.storage.draws import connection

FONTE = "https://www.jogossantacasa.pt/web/JogarLotInst/"
LISBOA = ZoneInfo("Europe/Lisbon")


def preco_bilhete(html: bytes, numero: int) -> float | None:
    soup = BeautifulSoup(html, "html.parser")
    if not soup.title or not re.search(rf"\bJogo\s+{numero}\b", soup.title.get_text()):
        return None
    texto = soup.get_text(" ", strip=True).replace("\x80", "€")
    match = re.search(
        r"Preço\s+do\s+bilhete(?:\s+para\s+o\s+apostador)?\s*[-–:\x96]?\s*€\s*(\d+(?:[,.]\d{1,2})?)\b",
        texto, re.I,
    )
    return float(match[1].replace(",", ".")) if match else None


def parse_catalogo(html: bytes, consultar_preco=None):
    soup = BeautifulSoup(html, "html.parser")
    jogos = {}
    for row in soup.select("ul.colums li"):
        text = row.get_text(" ", strip=True)
        if not text.startswith("Jogo "):
            continue
        match = re.fullmatch(r"Jogo (\d+)\s*-\s*(.+?)\s*\(data de lançamento .+\)", text)
        if not match or int(match[1]) in jogos:
            raise ValueError("Identificador de raspadinha inválido ou repetido")
        numero = int(match[1])
        nome = match[2].replace("\x80", "€").strip()
        link = row.parent.select_one("a[href]")
        preco = consultar_preco(numero, link["href"] if link else "") if consultar_preco else None
        jogos[numero] = {"numero": numero, "nome": nome, "preco": preco}
    if not jogos:
        raise ValueError("Catálogo vazio")

    def order(item):
        return -(item["preco"] or 0), unicodedata.normalize("NFKD", item["nome"]).casefold(), item["numero"]

    return sorted(jogos.values(), key=order)


def ler_catalogo():
    with connection() as run:
        if not os.getenv("DATABASE_URL") and not run(
            "SELECT 1 FROM sqlite_master WHERE name='catalogo_raspadinhas'"
        ).fetchone():
            return None
        row = run("SELECT consulta, jogos FROM catalogo_raspadinhas WHERE id=1").fetchone()
    if row:
        return {"consulta": row[0], "jogos": json.loads(row[1]), "fonte": FONTE}
    return None


def atualizar_catalogo():
    response = httpx.get(FONTE, timeout=30, follow_redirects=True)
    response.raise_for_status()
    anterior = ler_catalogo()
    precos = {j["numero"]: j.get("preco") for j in anterior["jogos"]} if anterior else {}
    with httpx.Client(base_url=FONTE, timeout=4) as client:
        def consultar_preco(numero, caminho):
            if precos.get(numero):
                return precos[numero]
            if not re.fullmatch(r"/web/JogarLotInst/caracteristicasOutras\?contentId=\d+(?:\.\d+)?", caminho):
                return None
            try:
                ficha = client.get(caminho.rsplit("/", 1)[-1])
                ficha.raise_for_status()
            except httpx.HTTPError:
                return None
            return preco_bilhete(ficha.content, numero)

        jogos = parse_catalogo(response.content, consultar_preco)
    dia = datetime.now(LISBOA).date().isoformat()
    with connection() as run:
        if not os.getenv("DATABASE_URL"):
            run("""CREATE TABLE IF NOT EXISTS catalogo_raspadinhas (
                id INTEGER PRIMARY KEY, consulta TEXT NOT NULL, jogos TEXT NOT NULL)""")
        run("""INSERT INTO catalogo_raspadinhas (id,consulta,jogos) VALUES (1,?,?)
               ON CONFLICT (id) DO UPDATE SET consulta=excluded.consulta, jogos=excluded.jogos
               WHERE catalogo_raspadinhas.consulta <= excluded.consulta""",
            (dia, json.dumps(jogos, ensure_ascii=False)))
    return f"Catálogo oficial de {dia} com {len(jogos)} jogos."


def pesquisar_noticias():
    response = httpx.get("https://news.google.com/rss/search", params={
        "q": 'raspadinha "mil euros" when:60d', "hl": "pt-PT", "gl": "PT", "ceid": "PT:pt",
    }, timeout=30, follow_redirects=True)
    response.raise_for_status()
    channel = ElementTree.fromstring(response.content).find("channel")
    if channel is None:
        raise ValueError("Formato de notícias desconhecido")
    linhas = ["## Notícias para revisão", "", "Confirmar na fonte a data do prémio, o valor e eventuais duplicados.", ""]
    for item in channel.findall("item"):
        title = item.findtext("title", "").strip()
        link = item.findtext("link", "")
        if not link.startswith("https://news.google.com/") or not title:
            continue
        published = parsedate_to_datetime(item.findtext("pubDate")).astimezone(LISBOA).date()
        title = title.replace("[", "").replace("]", "").replace("<", "").replace(">", "")
        linhas.append(f"- {published} · [{title}]({link})")
    if len(linhas) == 4:
        linhas.append("Sem notícias encontradas.")
    return "\n".join(linhas)


def main():
    if os.getenv("GITHUB_ACTIONS") and not os.getenv("DATABASE_URL"):
        raise SystemExit("Falta DATABASE_URL")
    report = []
    failed = False
    for task in (atualizar_catalogo, pesquisar_noticias):
        try:
            report.append(task())
        except Exception as error:
            failed = True
            report.append(f"Falha em {task.__name__} ({type(error).__name__})")
    summary = "\n\n".join(report)
    if path := os.getenv("GITHUB_STEP_SUMMARY"):
        Path(path).write_text(summary, encoding="utf-8")
    else:
        print(summary)
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
