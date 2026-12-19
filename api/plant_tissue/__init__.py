"""Lightweight owner registration; endpoint implementation is loaded on first request."""

DOMAIN_NAME = 'tissue'
SESSION_PREFIXES = ("/plant-tissue",)

def load_router():
    from .routes import router

    return router
