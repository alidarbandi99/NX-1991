from __future__ import annotations

import json
import os
from contextlib import asynccontextmanager
from threading import RLock

from fastapi import FastAPI, Header, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from api.response_fields import _validation_details
from api.science_modules import (
    automation_routes,
    available_domains,
    load_owner_routes,
    native_only_routes,
    session_prefixes,
)
from horticalc import __version__
from horticalc.activation import (
    ActivationUnavailable,
    InvalidActivationToken,
    activation_token_configured,
    configure_activation_token,
    request_activation,
    validate_activation_token,
)
from horticalc.paths import app_root
from horticalc.units import (
    CANONICAL_LIQUID_DOSE_UNIT,
    CANONICAL_SOLID_DOSE_UNIT,
    CANONICAL_VOLUME_UNIT,
    liquid_volume_units_schema,
    mass_units_schema,
    volume_units_schema,
)

MAX_REQUEST_BODY_BYTES = 1_048_576
SESSION_COOKIE_NAME = "horticalc_session"
SESSION_TOKEN_ENV = "HORTICALC_SESSION_TOKEN"
LOCAL_ROUTE_PREFIXES = ("/health", "/schema", *session_prefixes, *automation_routes)


def local_route_allowed(path: str) -> bool:
    return path.rstrip("/") not in native_only_routes and any(
        path == prefix or path.startswith(prefix + "/") for prefix in LOCAL_ROUTE_PREFIXES
    )


class RequestBodyLimitMiddleware:
    def __init__(self, app: ASGIApp, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        headers = dict(scope.get("headers", []))
        content_length = headers.get(b"content-length")
        if content_length is not None:
            try:
                if int(content_length) > self.max_bytes:
                    await self._reject(send)
                    return
            except ValueError:
                pass

        messages: list[Message] = []
        received = 0
        while True:
            message = await receive()
            messages.append(message)
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_bytes:
                    await self._reject(send)
                    return
                if not message.get("more_body", False):
                    break
            elif message["type"] == "http.disconnect":
                break

        message_index = 0

        async def replay_receive() -> Message:
            nonlocal message_index
            if message_index >= len(messages):
                return await receive()
            message = messages[message_index]
            message_index += 1
            return message

        await self.app(scope, replay_receive, send)

    @staticmethod
    async def _reject(send: Send) -> None:
        body = json.dumps({"detail": "Request body is too large"}).encode("utf-8")
        await send(
            {
                "type": "http.response.start",
                "status": 413,
                "headers": [
                    (b"content-type", b"application/json"),
                    (b"content-length", str(len(body)).encode("ascii")),
                ],
            }
        )
        await send({"type": "http.response.body", "body": body})


@asynccontextmanager
async def lifespan(_app: FastAPI):
    test_session_token = os.environ.get(SESSION_TOKEN_ENV)
    if test_session_token and not activation_token_configured():
        configure_activation_token(test_session_token)
    yield


app = FastAPI(title="Agrinest NutriLab API", version=__version__, lifespan=lifespan)
app.state.local_route_allowed = local_route_allowed
app.state.session_cookie_name = SESSION_COOKIE_NAME
app.state.loaded_api_owners = set()
app.state.api_registration_lock = RLock()
app.add_middleware(RequestBodyLimitMiddleware, max_bytes=MAX_REQUEST_BODY_BYTES)
app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])


def _is_desktop_route(path: str) -> bool:
    return any(path == prefix or path.startswith(f"{prefix}/") for prefix in session_prefixes)


@app.middleware("http")
async def desktop_session(request: Request, call_next):
    if request.method == "GET" and request.url.path == "/" and "session" in request.query_params:
        if not validate_activation_token(request.query_params["session"]):
            return JSONResponse(status_code=403, content={"detail": "Invalid desktop session"})
        response = RedirectResponse(url="/", status_code=303)
        response.set_cookie(
            SESSION_COOKIE_NAME,
            request.query_params["session"],
            httponly=True,
            samesite="strict",
            path="/",
        )
        return response

    internal = _is_desktop_route(request.url.path)
    automation = any(request.url.path == route or request.url.path.startswith(route + "/")
                     for route in automation_routes)
    if internal or automation:
        # Sessionless loopback automation remains available to non-browser clients.
        if internal and not validate_activation_token(request.cookies.get(SESSION_COOKIE_NAME, "")):
            return JSONResponse(status_code=403, content={"detail": "Desktop session required"})
        origins = request.headers.getlist("origin")
        expected_origin = f"{request.url.scheme}://{request.url.netloc}"
        if origins and origins != [expected_origin]:
            return JSONResponse(status_code=403, content={"detail": "Cross-origin request rejected"})
    # Authentication and origin checks precede private module imports.
    load_owner_routes(app, request.url.path)
    return await call_next(request)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    if request.method in {"GET", "HEAD"} and (
        request.url.path in {"/", "/index.html", "/request_gate.js", "/workspace-startup.json"}
        or request.url.path.startswith(("/app/", "/i18n/", "/styles/", "/runtime/"))
    ):
        response.headers["Cache-Control"] = "no-cache"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://tile.openstreetmap.org https://mapproxy.terrascope.be https://titiler.terrascope.be; "
        "connect-src 'self' https://oai.aihorde.net https://huggingface.co https://cas-bridge.xethub.hf.co https://cdn-lfs.huggingface.co https://cdn-lfs-us-1.hf.co https://cdn-lfs.hf.co https://cdn-lfs-eu-1.hf.co https://earth-search.aws.element84.com https://e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com https://planetarycomputer.microsoft.com https://sentinel2l2a01.blob.core.windows.net https://maps.isric.org https://titiler.terrascope.be https://api.explorer.eopf.copernicus.eu https://elevation-tiles-prod.s3.amazonaws.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
    )
    # Only the isolated static inference worker can create its WASM subworker.
    # Keep the application document's script policy unchanged.
    if request.url.path == "/app/climate/vendor/inference/infer.js":
        response.headers["Content-Security-Policy"] = (
            "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; "
            "worker-src 'self' blob:; connect-src 'self'"
        )
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    return response


@app.exception_handler(RequestValidationError)
async def request_validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": _validation_details(exc.errors())})


FRONTEND_DIR = app_root() / "frontend"


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "version": __version__, "domains": available_domains}


@app.post("/_launcher/activate", status_code=204, include_in_schema=False)
def activate_launcher(
    request: Request,
    activation_token: str = Header(default="", alias="X-Horticalc-Activation"),
) -> Response:
    if request.client is None or request.client.host not in {"127.0.0.1", "::1", "testclient"}:
        raise HTTPException(status_code=403, detail="Local activation only")
    try:
        request_activation(activation_token)
    except InvalidActivationToken as exc:
        raise HTTPException(status_code=403, detail="Invalid activation token") from exc
    except ActivationUnavailable as exc:
        raise HTTPException(status_code=503, detail="Desktop window is not ready") from exc
    return Response(status_code=204)


@app.get("/schema/units")
def units_schema() -> dict:
    return {
        "canonical_volume_unit": CANONICAL_VOLUME_UNIT,
        "canonical_solid_dose_unit": CANONICAL_SOLID_DOSE_UNIT,
        "canonical_liquid_dose_unit": CANONICAL_LIQUID_DOSE_UNIT,
        "volume_units": volume_units_schema(),
        "mass_units": mass_units_schema(),
        "liquid_volume_units": liquid_volume_units_schema(),
    }


app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")

# Preserve the complete API contract for an explicit OpenAPI request without
# loading all scientific owners during ordinary UI startup.
_generate_openapi = app.openapi


def owner_openapi():
    load_owner_routes(app)
    return _generate_openapi()


app.openapi = owner_openapi


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8000)
