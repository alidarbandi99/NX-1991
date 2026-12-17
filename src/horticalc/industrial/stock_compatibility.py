"""Compatibility import for existing clients; scientific implementation belongs to nutrition."""

import sys as _sys

from ..nutrition import stock_compatibility as _owner

_sys.modules[__name__] = _owner
