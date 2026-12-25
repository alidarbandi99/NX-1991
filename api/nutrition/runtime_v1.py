"""Private runtime state for nutrition catalogue and profile resources."""
from __future__ import annotations

import threading

from horticalc.nutrition.chemistry import Fertilizer
from horticalc.nutrition.paths import PortableLayout


class NutritionRuntime:
    def __init__(self) -> None:
        self.fertilizers: dict[str, Fertilizer] = {}
        self.molar_masses: dict[str, float] = {}
        self._layout: PortableLayout | None = None
        self.saved_resource_lock = threading.RLock()
        self._initialization_lock = threading.RLock()

    def initialize(self, *, load_fertilizers, load_molar_masses, ensure_portable_layout) -> None:
        with self._initialization_lock:
            layout = ensure_portable_layout()
            fertilizers = load_fertilizers()
            molar_masses = load_molar_masses()
            self.fertilizers = fertilizers
            self.molar_masses = molar_masses
            self._layout = layout

    def ensure_initialized(self, initialize) -> None:
        if not self.molar_masses or self._layout is None:
            with self._initialization_lock:
                if not self.molar_masses or self._layout is None:
                    initialize()

    def portable_layout(self, ensure_initialized) -> PortableLayout:
        ensure_initialized()
        if self._layout is None:
            raise RuntimeError("Portable layout has not been initialized")
        return self._layout

    def replace_materials(self, updated) -> None:
        self.fertilizers = updated
