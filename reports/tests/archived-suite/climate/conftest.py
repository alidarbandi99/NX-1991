"""Private, isolated climate API for running the archive in place."""
import pytest


@pytest.fixture
def api_client(tmp_path, monkeypatch):
    monkeypatch.setenv("HOME", str(tmp_path))
    monkeypatch.setenv("USERPROFILE", str(tmp_path))
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from api.climate.routes import DOMAIN_ROUTER

    app = FastAPI()
    app.include_router(DOMAIN_ROUTER)
    with TestClient(app) as client:
        yield client
