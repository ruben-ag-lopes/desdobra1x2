"""Consultas de leitura aos calendários e resultados da Santa Casa."""
import logging

import httpx

from app.storage.draws import strict_writes


def fetch_page(url: str, *, data: dict | None = None) -> httpx.Response:
    def request(timeout):
        if data is None:
            response = httpx.get(url, timeout=timeout, follow_redirects=True)
        else:
            response = httpx.post(url, data=data, timeout=timeout, follow_redirects=True)
        response.raise_for_status()
        return response

    timeout = 30 if strict_writes.get() else 3
    try:
        return request(timeout)
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code not in (408, 500, 502, 503, 504) or "retry-after" in exc.response.headers:
            raise
        logging.warning("A repetir consulta de %s após HTTP %s", url, exc.response.status_code)
    except (httpx.TimeoutException, httpx.NetworkError, httpx.RemoteProtocolError) as exc:
        logging.warning("A repetir consulta de %s após %s", url, type(exc).__name__)
    return request(max(timeout, 8))
