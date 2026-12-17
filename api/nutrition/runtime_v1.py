"""Authoritative runtime state for nutrition catalogue and profile resources."""

from __future__ import annotations

import threading

from horticalc.nutrition.chemistry import Fertilizer
from horticalc.nutrition.paths import PortableLayout

FERTILIZERS: dict[str, Fertilizer] = {}
MOLAR_MASSES: dict[str, float] = {}
PORTABLE_LAYOUT: PortableLayout | None = None
saved_resource_lock = threading.RLock()


def initialize(*, load_fertilizers, load_molar_masses, ensure_portable_layout) -> None:
    global FERTILIZERS, MOLAR_MASSES, PORTABLE_LAYOUT
    layout = ensure_portable_layout()
    FERTILIZERS = load_fertilizers()
    MOLAR_MASSES = load_molar_masses()
    PORTABLE_LAYOUT = layout


def ensure_initialized(initialize) -> None:
    if not MOLAR_MASSES or PORTABLE_LAYOUT is None:
        initialize()


def portable_layout(ensure_initialized) -> PortableLayout:
    ensure_initialized()
    if PORTABLE_LAYOUT is None:
        raise RuntimeError("Portable layout has not been initialized")
    return PORTABLE_LAYOUT


def replace_materials(updated) -> None:
    global FERTILIZERS
    FERTILIZERS = updated
