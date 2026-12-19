"""Lightweight owner registration; endpoint implementation is loaded on first request."""

DOMAIN_NAME = "water"
SESSION_PREFIXES = ("/water-test",)

def load_router():
    from .routes import router

    return router
