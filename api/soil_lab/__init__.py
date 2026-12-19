"""Lightweight owner registration; endpoint implementation is loaded on first request."""

DOMAIN_NAME = 'soil'
SESSION_PREFIXES = ("/soil-test",)

def load_router():
    from .routes import router

    return router
