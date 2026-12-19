"""Register available HTTP entry points. Errors inside an installed owner propagate."""
from importlib import import_module
from pathlib import Path
from urllib.parse import unquote, urlsplit
import json

from fastapi import APIRouter

router = APIRouter()
initializers = []
available_domains = []
session_prefixes: set[str] = set()
automation_routes: set[str] = set()
native_only_routes: set[str] = set()
local_package_routes = []


def local_runtime_packages_for(method: str, url: str) -> str:
    """Return optional bundled packages declared by the matching API owner."""
    parsed = urlsplit(url)
    if parsed.scheme or parsed.netloc:
        return "[]"
    path = unquote(parsed.path)
    packages = set()
    for route, declared_method, requirements in local_package_routes:
        if method == declared_method and route.path_regex.fullmatch(path):
            packages.update(requirements)
    return json.dumps(sorted(packages))


def _register(name, owner_router, protected):
    router.include_router(owner_router)
    available_domains.append(name)
    session_prefixes.update(protected)



# Discover self-declaring HTTP owners.
for package in sorted(Path(__file__).parent.iterdir()):
    if not package.is_dir() or not (package / "__init__.py").is_file():
        continue
    owner = import_module(f"api.{package.name}")
    if hasattr(owner, "DOMAIN_NAME"):
        registration = getattr(owner, "domain_registration", None)
        if registration:
            owner_router, protected, automation, initialize = registration()
            _register(owner.DOMAIN_NAME, owner_router, protected)
            automation_routes.update(automation)
            if initialize is not None:
                initializers.append(initialize)
        else:
            _register(owner.DOMAIN_NAME, owner.DOMAIN_ROUTER if hasattr(owner, "DOMAIN_ROUTER") else owner.router, owner.SESSION_PREFIXES)
            automation_routes.update(getattr(owner, "AUTOMATION_ROUTES", ()))
            if hasattr(owner, "INITIALIZER"):
                initializers.append(owner.INITIALIZER)
        native_only_routes.update(getattr(owner, "NATIVE_ONLY_ROUTES", ()))
        requirements = getattr(owner, "LOCAL_RUNTIME_PACKAGES", ())
        route_requirements = getattr(owner, "LOCAL_RUNTIME_PACKAGE_ROUTES", {})
        if requirements or route_requirements:
            registered = owner_router if registration else (owner.DOMAIN_ROUTER if hasattr(owner, "DOMAIN_ROUTER") else owner.router)
            for route in registered.routes:
                if hasattr(route, "methods") and hasattr(route, "path_regex"):
                    # A package owner can refine its declaration by exact
                    # method and canonical path without leaking private routes.
                    for method in route.methods:
                        packages = route_requirements.get((method, route.path), requirements)
                        if packages:
                            local_package_routes.append((route, method, packages))
