"""Select an installed command without loading unrelated scientific packages."""
from __future__ import annotations

import sys
from importlib.util import find_spec

from . import __version__


def main(argv: list[str] | None = None) -> None:
    args = list(sys.argv[1:] if argv is None else argv)
    if args == ["--version"]:
        print(__version__)
        return
    if args and args[0] == "industrial":
        if find_spec("horticalc.industrial") is None:
            raise SystemExit("Industrial is not installed")
        from .industrial.industrial_runner import industrial_cli

        industrial_cli(args[1:])
        return
    if find_spec("horticalc.nutrition") is None:
        raise SystemExit("Nutrition is not installed")
    from .nutrition.cli import nutrition_cli

    nutrition_cli(args)


if __name__ == "__main__":
    main()
