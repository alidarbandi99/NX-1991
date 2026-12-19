"""Discover lightweight owner registrations, then load only the requested API."""
import json
import re
from importlib import import_module
from pkgutil import iter_modules
from urllib.parse import unquote, urlsplit

from starlette.routing import compile_path

available_domains = []
session_prefixes: set[str] = set()
automation_routes: set[str] = set()
native_only_routes: set[str] = set()
local_package_routes = []
immutable_reads: set[str] = set()
owners = []


def _under(path, prefix):
    return path == prefix or path.startswith(prefix + "/")


_IMMUTABLE_PATH = re.compile(r"/(?:[A-Za-z0-9._~-]+(?:/[A-Za-z0-9._~-]+)*)?")


def validate_immutable_reads(owner_name, declared, prefixes, existing):
    """Fail closed: a constant-read declaration must be exact, unique, owned and unshared."""
    if isinstance(declared, str) or not isinstance(declared, (tuple, list, frozenset, set)):
        raise RuntimeError(f"Invalid immutable read declaration type: {owner_name}")
    accepted = []
    for path in declared:
        if not isinstance(path, str) or not _IMMUTABLE_PATH.fullmatch(path) or any(part in {".", ".."} for part in path.split("/")):
            raise RuntimeError(f"Invalid immutable read path: {owner_name}: {path!r}")
        if path in accepted:
            raise RuntimeError(f"Duplicate immutable read path: {owner_name}: {path}")
        if path in existing:
            raise RuntimeError(f"Immutable read path declared by two owners: {path}")
        if not any(_under(path, prefix) for prefix in prefixes):
            raise RuntimeError(f"Unowned immutable read declaration: {path}")
        accepted.append(path)
    return accepted


# Discovery imports declarations only. The private routers and their scientific
# banks remain untouched until a matching HTTP request or explicit OpenAPI view.
api_namespace = import_module(__package__)
for package in sorted(iter_modules(api_namespace.__path__), key=lambda item: item.name):
    if not package.ispkg:
        continue
    owner = import_module(f"{__package__}.{package.name}")
    if not hasattr(owner, "DOMAIN_NAME"):
        continue
    if owner.DOMAIN_NAME in available_domains:
        raise RuntimeError(f"Duplicate API owner: {owner.DOMAIN_NAME}")
    protected = tuple(owner.SESSION_PREFIXES)
    automation = tuple(getattr(owner, "AUTOMATION_ROUTES", ()))
    public = tuple(getattr(owner, "PUBLIC_ROUTES", ()))
    prefixes = protected + automation + public
    for previous, previous_prefixes in owners:
        if any(_under(a, b) or _under(b, a) for a in prefixes for b in previous_prefixes):
            raise RuntimeError(f"Overlapping API owners: {previous.DOMAIN_NAME}, {owner.DOMAIN_NAME}")
    owners.append((owner, prefixes))
    available_domains.append(owner.DOMAIN_NAME)
    session_prefixes.update(protected)
    automation_routes.update(automation)
    native_only_routes.update(getattr(owner, "NATIVE_ONLY_ROUTES", ()))
    immutable_reads.update(
        validate_immutable_reads(owner.DOMAIN_NAME, getattr(owner, "IMMUTABLE_READS", ()), prefixes, immutable_reads)
    )
    for (method, path), requirements in getattr(owner, "LOCAL_RUNTIME_PACKAGE_ROUTES", {}).items():
        if not any(_under(path, prefix) for prefix in prefixes):
            raise RuntimeError(f"Unowned runtime package declaration: {path}")
        local_package_routes.append((compile_path(path)[0], method, requirements))


def local_runtime_packages_for(method: str, url: str) -> str:
    """Return optional bundled packages declared by the matching API owner."""
    parsed = urlsplit(url)
    if parsed.scheme or parsed.netloc:
        return "[]"
    path = unquote(parsed.path)
    packages = set()
    for pattern, declared_method, requirements in local_package_routes:
        if method == declared_method and pattern.fullmatch(path):
            packages.update(requirements)
    return json.dumps(sorted(packages))


def local_immutable_reads() -> str:
    """Return the exact GET paths that owners declared as constant reads."""
    return json.dumps(sorted(immutable_reads))


def _declared_router_paths(router, prefix=""):
    """Inspect both flat and nested FastAPI routers; fail closed on unknown routes."""
    for route in router.routes:
        path = getattr(route, "path", None)
        if isinstance(path, str):
            yield prefix + path
            continue
        # Newer FastAPI preserves included routers instead of flattening them.
        # Do not ignore those routes when checking security-prefix coverage.
        nested = getattr(route, "original_router", None)
        context = getattr(route, "include_context", None)
        nested_prefix = getattr(context, "prefix", None)
        if nested is None or not isinstance(nested_prefix, str):
            raise RuntimeError(f"Unsupported owner route registration: {type(route).__name__}")
        yield from _declared_router_paths(nested, prefix + nested_prefix)


def load_owner_routes(app, path=None):
    """Register a matching owner on demand; path=None explicitly loads OpenAPI."""
    with app.state.api_registration_lock:
        loaded = app.state.loaded_api_owners
        for owner, prefixes in owners:
            if owner.DOMAIN_NAME in loaded or (path is not None and not any(_under(path, prefix) for prefix in prefixes)):
                continue
            owner_router = owner.load_router()
            # All declarations must cover their actual routes, including public
            # ones. Reject an ownership error rather than silently exposing it.
            for route_path in _declared_router_paths(owner_router):
                if not any(_under(route_path, prefix) for prefix in prefixes):
                    raise RuntimeError(f"Unregistered owner route: {route_path}")
            # The static frontend is a catch-all mount and must stay last.
            routes = app.router.routes
            if not routes or getattr(routes[-1], "name", None) != "frontend":
                raise RuntimeError("Expected the static frontend mount last")
            boundary = len(routes) - 1
            app.include_router(owner_router)
            routes[boundary:] = routes[boundary + 1:] + routes[boundary:boundary + 1]
            app.openapi_schema = None
            loaded.add(owner.DOMAIN_NAME)
