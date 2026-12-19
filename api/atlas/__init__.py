"""Lightweight owner registration; endpoint implementation is loaded on first request."""

DOMAIN_NAME = "atlas"
SESSION_PREFIXES = ("/atlas",)

def load_router():
    from .routes import router

    return router
