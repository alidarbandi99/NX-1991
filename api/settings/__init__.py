"""Lightweight owner registration; endpoint implementation is loaded on first request."""

DOMAIN_NAME = 'settings'
SESSION_PREFIXES = ("/preferences", "/schema/preferences")
# Audited GET handler that returns the constant option schema only.
IMMUTABLE_READS = ("/schema/preferences",)

def load_router():
    from .routes import router

    return router
