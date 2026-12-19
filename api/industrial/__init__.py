"""Lightweight owner registration; endpoint implementation is loaded on first request."""

DOMAIN_NAME = "industrial"
SESSION_PREFIXES = (
    "/stock-solutions/equipment-profile",
    "/stock-solutions/modbus",
    "/stock-solutions/gateway",
    "/stock-solutions/flowmeter",
    "/stock-solutions/acid-feedback",
    "/stock-solutions/industrial-runtime",
)
NATIVE_ONLY_ROUTES = frozenset({
    "/stock-solutions/modbus/connection-probe",
    "/stock-solutions/modbus/monitor",
    "/stock-solutions/gateway/windows-receipt-probe",
})

def load_router():
    from .routes import router

    return router
