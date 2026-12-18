"""Generate lightweight startup metadata from installed owner HTML declarations."""
from __future__ import annotations

import json
from html.parser import HTMLParser
from pathlib import Path


class WorkspaceDeclarations(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.homes: list[str] = []
        self.domains: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = dict(attrs)
        if all(attributes.get(key) for key in ("data-module-name", "data-module-entry", "data-module-services", "data-module-route-entry")):
            name = attributes["data-module-name"]
            self.domains.append(name)
            if attributes.get("data-module-home") == "true":
                self.homes.append(name)


def generate(frontend: Path) -> None:
    homes = []
    domains = []
    for path in sorted((frontend / "app").glob("*/workspace.html")):
        parser = WorkspaceDeclarations()
        parser.feed(path.read_text(encoding="utf-8"))
        if parser.domains != [path.parent.name]:
            raise ValueError(f"Invalid workspace owner: {path}")
        domains.extend(parser.domains)
        for name in parser.homes:
            if name != path.parent.name:
                raise ValueError(f"Invalid home owner: {path}")
            homes.append(name)
    if len(homes) > 1:
        raise ValueError("Multiple installed home owners")
    (frontend / "workspace-startup.json").write_text(
        json.dumps({"schema": 1, "home": homes[0] if homes else None, "domains": domains}, ensure_ascii=False) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    generate(Path(__file__).resolve().parents[1] / "frontend")
