"""Register available HTTP entry points. Errors inside an installed owner propagate."""
from importlib import import_module
from pathlib import Path

from fastapi import APIRouter

router = APIRouter()
initializers = []
available_domains = []
session_prefixes: set[str] = set()
automation_routes: set[str] = set()
native_only_routes: set[str] = set()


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
            initializers.append(initialize)
        else:
            _register(owner.DOMAIN_NAME, getattr(owner, "DOMAIN_ROUTER", owner.router), owner.SESSION_PREFIXES)
            automation_routes.update(getattr(owner, "AUTOMATION_ROUTES", ()))
            if hasattr(owner, "INITIALIZER"):
                initializers.append(owner.INITIALIZER)
        native_only_routes.update(getattr(owner, "NATIVE_ONLY_ROUTES", ()))
