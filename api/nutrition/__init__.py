"""Lightweight nutrition API registration; keep science and schema handlers private."""

DOMAIN_NAME = "nutrition"
SESSION_PREFIXES = ("/solve/budget-preview", "/solve/ph-preview", "/nutrition/preferences", "/solver-history", "/fertilizers", "/water-profiles", "/nutrient-solutions", "/molar-masses", "/recipes", "/stock-solutions/plan", "/stock-solutions/migrate-settings")
AUTOMATION_ROUTES = ("/calculate", "/solve")
# Public schema routes are not desktop-session prefixes.
PUBLIC_ROUTES = ("/schema/fertilizer-comp-keys", "/schema/solver-config", "/schema/acid-bank")
# Audited GET handlers that return constant schema definitions only; the local transport may skip its storage barrier for them.
IMMUTABLE_READS = ("/schema/fertilizer-comp-keys", "/schema/solver-config")

# The local WASM transport loads these packages only before an owned request.
# Native HTTP environments retain their normal installed Python dependencies.
# All these routes import the numerical graph lazily. Catalogues, history,
# profile editing and preparation do not need the numerical solver wheels.
LOCAL_RUNTIME_PACKAGE_ROUTES = {
    ("POST", path): ("numpy", "scipy")
    for path in ("/solve", "/solve/budget-preview", "/solve/ph-preview", "/solve/fertilizer-screen", "/solve/recommend")
}

def load_router():
    from .routes import router

    return router
