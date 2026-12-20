"""Generate lightweight startup metadata from installed owner HTML declarations."""
from __future__ import annotations

import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path


class WorkspaceDeclarations(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.styles: list[str] = []
        self.homes: list[str] = []
        self.domains: list[str] = []
        self.declarations: dict[str, dict] = {}

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = dict(attrs)
        if tag == "link" and attributes.get("rel") == "stylesheet" and attributes.get("href"):
            self.styles.append(attributes["href"])
        if all(attributes.get(key) for key in ("data-module-name", "data-module-entry", "data-module-services", "data-module-route-entry")):
            name = attributes["data-module-name"]
            self.domains.append(name)
            self.declarations[name] = {key: value for key, value in attributes.items() if key == "id" or key.startswith(("data-module-", "data-settings-", "data-workspace-owner"))}
            if attributes.get("data-module-home") == "true":
                self.homes.append(name)


def generate(frontend: Path) -> None:
    sys.path.insert(0, str(frontend.parent / "src"))
    from horticalc import __version__
    from horticalc.units import volume_units_schema, mass_units_schema, liquid_volume_units_schema
    homes = []
    domains = []
    owners = {}
    for path in sorted((frontend / "app").glob("*/workspace.html")):
        parser = WorkspaceDeclarations()
        source = path.read_text(encoding="utf-8")
        parser.feed(source)
        if parser.domains != [path.parent.name]:
            raise ValueError(f"Invalid workspace owner: {path}")
        domains.extend(parser.domains)
        name = path.parent.name
        # The document is trusted product source. These top-level owner
        # contributions are public navigation, not the private workspace.
        navigation = [
            match.group(0)
            for match in re.finditer(r'<template\b[^>]*(?:data-owner-target="(?:module-directory|bottom-navigation|settings-header|dashboard-[a-z-]+)"|data-owner-context-tool)[^>]*>.*?</template>', source, re.S)
        ]
        owners[name] = {"declaration": parser.declarations[name], "navigation": navigation, "styles": parser.styles}
        for name in parser.homes:
            if name != path.parent.name:
                raise ValueError(f"Invalid home owner: {path}")
            homes.append(name)
    if len(homes) > 1:
        raise ValueError("Multiple installed home owners")
    (frontend / "workspace-startup.json").write_text(
        json.dumps({"schema": 2, "owners": owners, "version": __version__, "units": {"volumeUnits": volume_units_schema(), "massUnits": mass_units_schema(), "liquidVolumeUnits": liquid_volume_units_schema()}, "home": homes[0] if homes else None, "domains": domains}, ensure_ascii=False) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    generate(Path(__file__).resolve().parents[1] / "frontend")
