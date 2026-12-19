"""Lightweight owner registration; endpoint implementation is loaded on first request."""

DOMAIN_NAME = 'climate'
SESSION_PREFIXES = ("/climate",)

def load_router():
    from .routes import DOMAIN_ROUTER

    return DOMAIN_ROUTER
