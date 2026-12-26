import re
from urllib.parse import urljoin

from fastapi.testclient import TestClient

from horticalc import __version__
from tests.frontend_assets import frontend_app_sources, frontend_module_entry, read_frontend_file

EXPECTED_CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://tile.openstreetmap.org https://mapproxy.terrascope.be https://titiler.terrascope.be; "
    "connect-src 'self' https://oai.aihorde.net https://huggingface.co https://cas-bridge.xethub.hf.co "
    "https://cdn-lfs.huggingface.co https://cdn-lfs-us-1.hf.co https://cdn-lfs.hf.co https://cdn-lfs-eu-1.hf.co "
    "https://earth-search.aws.element84.com "
    "https://e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com "
    "https://planetarycomputer.microsoft.com https://sentinel2l2a01.blob.core.windows.net https://maps.isric.org "
    "https://titiler.terrascope.be https://api.explorer.eopf.copernicus.eu https://elevation-tiles-prod.s3.amazonaws.com; "
    "object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
)


def test_frontend_root_serves_single_module_entry(api_client: TestClient) -> None:
    response = api_client.get("/")
    assert response.status_code == 200
    assert "<title>Agrinest NutriLab</title>" in response.text
    assert response.text.count('type="module"') == 1
    assert frontend_module_entry() == "app/main.js"
    entry = re.search(r'src="app/main\.js\?v=\d+"', read_frontend_file("app/shell.html"))
    assert entry and entry.group(0) in response.text
    assert "app/state.js" not in response.text
    assert "app/app.js" not in response.text


def test_frontend_serves_every_es_module(api_client: TestClient) -> None:
    sources = frontend_app_sources()
    assert "app/main.js" in sources
    assert "app/storage.js" in sources
    assert "app/nutrition/profiles.js" in sources
    for source in [*sources, "request_gate.js", "i18n/runtime.js"]:
        response = api_client.get(f"/{source}")
        assert response.status_code == 200, source
        assert response.text.strip(), source


def test_frontend_shell_and_assets_always_revalidate(api_client: TestClient) -> None:
    for path in ("/", "/styles/responsive.css", "/app/main.js", "/i18n/runtime.js", "/request_gate.js"):
        response = api_client.get(path)

        assert response.status_code == 200, path
        assert response.headers["cache-control"] == "no-cache", path
        cached_response = api_client.get(path, headers={"if-none-match": response.headers["etag"]})
        assert cached_response.status_code == 304, path
        assert cached_response.headers["cache-control"] == "no-cache", path


def test_frontend_main_busts_i18n_runtime_cache(api_client: TestClient) -> None:
    # Cache freshness is enforced by HTTP revalidation. Query aliases of an ES
    # module create independent locale state and MutationObservers in browsers.
    # Require one canonical module URL and verify its actual cache contract.
    response = api_client.get("/app/main.js?v=8")
    assert response.status_code == 200
    assert 'from "../i18n/runtime.js"' in response.text
    assert response.headers["cache-control"] == "no-cache"

    for source in frontend_app_sources():
        markup = read_frontend_file(source)
        for specifier in re.findall(r"""['"]([^'"]*i18n/runtime\.js[^'"]*)['"]""", markup):
            assert urljoin(f"/{source}", specifier) == "/i18n/runtime.js", source

    runtime = api_client.get("/i18n/runtime.js")
    assert runtime.status_code == 200
    assert runtime.headers["cache-control"] == "no-cache"
    etag = runtime.headers["etag"]
    cached = api_client.get("/i18n/runtime.js", headers={"if-none-match": etag})
    assert cached.status_code == 304
    assert cached.headers["cache-control"] == "no-cache"
    changed = api_client.get("/i18n/runtime.js", headers={"if-none-match": '"obsolete-runtime"'})
    assert changed.status_code == 200
    assert changed.content == runtime.content
    assert changed.headers["etag"] == etag


def test_health_endpoint_still_available(api_client: TestClient) -> None:
    response = api_client.get("/health")
    assert response.status_code == 200
    expected = ["atlas", "climate", "dashboard", "industrial", "nutrition", "tissue", "settings", "soil", "water"]
    assert response.json() == {"status": "ok", "version": __version__, "domains": expected}


def test_local_responses_have_desktop_security_headers(api_client: TestClient) -> None:
    response = api_client.get("/")

    assert response.headers["content-security-policy"] == EXPECTED_CSP
    assert response.headers["referrer-policy"] == "no-referrer"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"


def test_unexpected_host_header_is_rejected(api_client: TestClient) -> None:
    assert api_client.get("/health", headers={"host": "example.invalid"}).status_code == 400


def test_bundled_persian_font_and_license_are_served(api_client: TestClient) -> None:
    font = api_client.get("/fonts/Vazirmatn-wght.woff2")
    assert font.status_code == 200
    assert font.content.startswith(b"wOF2")
    assert len(font.content) > 10000
    license_response = api_client.get("/fonts/OFL.txt")
    assert license_response.status_code == 200
    assert "SIL OPEN FONT LICENSE" in license_response.text
