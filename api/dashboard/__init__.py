"""Lightweight owner registration; endpoint implementation is loaded on first request."""

DOMAIN_NAME = "dashboard"
SESSION_PREFIXES = ("/dashboard",)

def load_router():
    from .routes import router

    return router
