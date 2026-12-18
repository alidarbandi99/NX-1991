"""Discover installed owner commands without importing unrelated engines."""
from __future__ import annotations

import json
import sys
from importlib import import_module
from pathlib import Path
from . import __version__


def main(argv: list[str] | None = None) -> None:
    args = list(sys.argv[1:] if argv is None else argv)
    if args == ["--version"]:
        print(__version__)
        return
    commands = {}
    default = None
    for manifest in sorted(Path(__file__).parent.glob("*/cli_entry.json")):
        spec = json.loads(manifest.read_text(encoding="utf-8"))
        name = manifest.parent.name
        if spec["command"] in commands:
            raise RuntimeError("Duplicate CLI command")
        entry = (name, spec["module"], spec["function"])
        commands[spec["command"]] = entry
        if spec.get("default"):
            if default is not None:
                raise RuntimeError("Duplicate default CLI command")
            default = entry
    if args and args[0] in commands:
        entry = commands[args.pop(0)]
    else:
        entry = default
    if entry is None:
        if not args or args == ["--help"]:
            print("Installed commands: " + ", ".join(commands))
            return
        raise SystemExit("No matching installed command")
    owner, module, function = entry
    getattr(import_module(f".{owner}.{module}", __package__), function)(args)


if __name__ == "__main__":
    main()
