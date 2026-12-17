"""In-process ASGI transport for the packaged browser runtime.

This is only a transport. The original FastAPI app owns validation, data and all
scientific calculations. The runtime has no TCP listener or remote fallback.
"""

from __future__ import annotations

import asyncio
import json
import secrets
import sys
from urllib.parse import unquote, urlsplit

import anyio.to_thread

from horticalc.activation import configure_activation_token

_token = None


async def _single_worker_thread(func, *args, abandon_on_cancel=False, cancellable=None, limiter=None):
    # WASM runs in an isolated JS worker (or the explicit iOS WebView runtime).
    # Requests are serialized by its transport, so sync FastAPI handlers need
    # no unavailable OS threads. Desktop ASGI/threadpool behavior is unchanged.
    return func(*args)


def initialize():
    global _token
    if sys.platform != "emscripten":
        raise RuntimeError("Browser transport must run inside the WASM runtime")
    if _token is not None:
        return
    anyio.to_thread.run_sync = _single_worker_thread
    _token = secrets.token_urlsafe(32)
    configure_activation_token(_token)


async def dispatch(app, method: str, url: str, body: str = "") -> str:
    if _token is None:
        raise RuntimeError("Local API has not been initialized")
    parsed = urlsplit(url)
    path = unquote(parsed.path)
    if parsed.scheme or parsed.netloc or not app.state.local_route_allowed(path):
        return json.dumps({"status": 404, "body": '{"detail":"Not a local API route"}'})
    if method not in {"GET", "POST", "PUT", "DELETE"}:
        return json.dumps({"status": 405, "body": '{"detail":"Method not allowed"}'})

    payload = body.encode("utf-8")
    headers = [
        (b"host", b"localhost"),
        (b"cookie", (app.state.session_cookie_name + "=" + _token).encode("ascii")),
        (b"content-type", b"application/json"),
        (b"content-length", str(len(payload)).encode("ascii")),
    ]
    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.4"},
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": path,
        "raw_path": parsed.path.encode("utf-8"),
        "query_string": parsed.query.encode("utf-8"),
        "root_path": "",
        "headers": headers,
        "server": ("localhost", 80),
        "client": ("127.0.0.1", 0),
    }
    sent = False
    finished = asyncio.Event()
    status = 500
    chunks = []

    async def receive():
        nonlocal sent
        if not sent:
            sent = True
            return {"type": "http.request", "body": payload, "more_body": False}
        await finished.wait()
        return {"type": "http.disconnect"}

    async def send(message):
        nonlocal status
        if message["type"] == "http.response.start":
            status = message["status"]
        elif message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))
            if not message.get("more_body", False):
                finished.set()

    await app(scope, receive, send)
    if not finished.is_set():
        raise RuntimeError("Local API response incomplete")
    return json.dumps({"status": status, "body": b"".join(chunks).decode("utf-8")}, ensure_ascii=False)
