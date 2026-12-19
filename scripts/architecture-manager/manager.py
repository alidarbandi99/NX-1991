#!/usr/bin/env python3
"""AGRINEST source architecture assistant. Never writes to input source or contacts GitHub."""

import argparse
import ast
import collections
import fnmatch
import hashlib
import json
import os
import posixpath
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from html.parser import HTMLParser
from pathlib import Path, PurePosixPath

HOME = Path(__file__).resolve().parent
# Reuse existing locked repository dependencies; NODE_PATH can supply offline parsers.
NODE_ENV = dict(os.environ)
try:
    global_modules = subprocess.check_output(["npm", "root", "-g"], text=True, timeout=10).strip()
    NODE_ENV["NODE_PATH"] = os.pathsep.join(
        filter(
            None, [NODE_ENV.get("NODE_PATH"), global_modules, str(Path(global_modules) / "ts-node" / "node_modules")]
        )
    )
except (OSError, subprocess.SubprocessError):
    pass
PROFILE = json.loads((HOME / "ownership.json").read_text())
SKIP = {".git", "node_modules", "__pycache__", ".venv", "dist", "build"}
TEXT = {
    ".py",
    ".js",
    ".mjs",
    ".cjs",
    ".css",
    ".html",
    ".svg",
    ".json",
    ".md",
    ".toml",
    ".yml",
    ".yaml",
    ".ts",
    ".tsx",
    ".jsx",
    ".sh",
}


def match(p, patterns):
    return any(fnmatch.fnmatchcase(p, x) for x in patterns)


def sha(b):
    return hashlib.sha256(b).hexdigest()


def inventory(root):
    out = {}
    for p in sorted(root.rglob("*")):
        if any(x in SKIP for x in p.relative_to(root).parts):
            continue
        if p.is_symlink():
            raise ValueError(f"Symlink not supported: {p}")
        if p.is_file():
            out[p.relative_to(root).as_posix()] = sha(p.read_bytes())
    return out


def owner(p):
    return next((d for d, patterns in PROFILE["rules"] if match(p, patterns)), "unknown")


def services(p):
    return [s for s, patterns in PROFILE["central_services"].items() if match(p, patterns)]


def protected(p):
    return match(p, PROFILE["protected"]) or p in PROFILE["shared_core"] or bool(services(p))


def open_root(source, tmp):
    if source.is_dir():
        return source.resolve()
    root = Path(tmp) / "input"
    root.mkdir()
    with zipfile.ZipFile(source) as z:
        if z.testzip():
            raise ValueError("Corrupt archive")
        if sum(i.file_size for i in z.infolist()) > 2_000_000_000:
            raise ValueError("Archive too large")
        seen = set()
        for i in z.infolist():
            n = PurePosixPath(i.filename)
            if (
                n.is_absolute()
                or ".." in n.parts
                or "\\" in i.filename
                or ":" in i.filename
                or (i.external_attr >> 16) & 0o170000 == 0o120000
            ):
                raise ValueError(f"Unsafe archive entry {i.filename}")
            if i.filename in seen:
                raise ValueError("Duplicate archive entry")
            seen.add(i.filename)
            z.extract(i, root)
            f = root / i.filename
            mode = (i.external_attr >> 16) & 0o777
            if mode and f.is_file():
                f.chmod(mode)
    dirs = list(root.iterdir())
    return dirs[0] if len(dirs) == 1 and dirs[0].is_dir() else root


class Markup(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.rows.append((self.getpos()[0], tag, a))

    handle_startendtag = handle_starttag


def review_startup_manifest(root, files, issue):
    path = "frontend/workspace-startup.json"
    if path not in files:
        return
    try:
        manifest = json.loads((root / path).read_text(encoding="utf-8"))
        if manifest.get("schema") != 2:
            issue("startup-manifest-review", path, 0, "Expected owner-declaration schema 2")
            return
        declarations = {}
        for file in sorted(p for p in files if re.fullmatch(r"frontend/app/[^/]+/workspace\.html", p)):
            source = (root / file).read_text(encoding="utf-8")
            parser = Markup()
            parser.feed(source)
            rows = [attrs for _, _, attrs in parser.rows if all(attrs.get(key) for key in
                    ("data-module-name", "data-module-entry", "data-module-services", "data-module-route-entry"))]
            if len(rows) != 1 or rows[0]["data-module-name"] != Path(file).parent.name:
                issue("startup-manifest-review", file, 0, "Invalid owner declaration")
                continue
            row = rows[0]
            name = row["data-module-name"]
            for key in ("data-module-entry", "data-module-route-entry"):
                target = (Path(file).parent / row[key]).as_posix()
                if target not in files or owner(target) != owner(file):
                    issue("startup-manifest-review", file, 0, {"entry": target})
            navigation = re.findall(
                r'<template\b[^>]*(?:data-owner-target="(?:module-directory|bottom-navigation|dashboard-[a-z-]+)"|data-owner-context-tool)[^>]*>.*?</template>',
                source, re.S)
            declarations[name] = {"declaration": {key: value for key, value in row.items()
                if key == "id" or key.startswith(("data-module-", "data-settings-", "data-workspace-owner"))},
                "navigation": navigation}
        if manifest.get("domains") != list(declarations) or manifest.get("owners") != declarations:
            issue("startup-manifest-review", path, 0, "Generated declarations/navigation differ from installed owner source")
        homes = [name for name, spec in declarations.items() if spec["declaration"].get("data-module-home") == "true"]
        if len(homes) > 1 or manifest.get("home") != (homes[0] if homes else None):
            issue("startup-manifest-review", path, 0, "Incorrect home declaration")
    except (ValueError, TypeError, KeyError) as exc:
        issue("startup-manifest-review", path, 0, str(exc))


def bundle_findings(metafile, files, root):
    """Review an existing esbuild metafile; never invoke a bundler."""
    if not metafile:
        return []
    report = json.loads(metafile.read_text(encoding="utf-8"))
    findings = []
    for output, chunk in report.get("outputs", {}).items():
        domains = collections.defaultdict(list)
        for name in chunk.get("inputs", {}):
            path = Path(name)
            if path.is_absolute():
                try:
                    name = path.relative_to(root).as_posix()
                except ValueError:
                    continue
            else:
                name = posixpath.normpath(name)
            if name in files and owner(name) in PROFILE["domain_order"]:
                domains[owner(name)].append(name)
        if len(domains) > 1:
            findings.append((output, dict(domains)))
    return findings


def service_inventory(files, owners, central, edges, issue):
    """Trace consumption through shared modules only. Missing evidence is never a pass."""
    domains = PROFILE["domain_order"]
    labels = PROFILE["service_labels"]
    anchors = PROFILE["service_anchors"]
    providers = collections.defaultdict(list)
    for service, paths in central.items():
        anchor = anchors.get(service)
        if anchor not in paths:
            issue("missing-service-provider", anchor or "scripts/architecture-manager/ownership.json", 0, service)
        for path in paths:
            if owners[path] != "shared":
                issue("provider-ownership-conflict", path, 0, service, actual_owner=owners[path])
            else:
                providers[path].append(service)
    links = collections.defaultdict(set)
    for edge in edges:
        source, target = edge["from"], edge["to"]
        if owners[target] in domains and any(
            service in ("report_export_print", "graphics", "calendar") for service in providers.get(source, ())
        ):
            issue("domain-import-in-renderer", source, edge["line"], edge, canonical_owner=owners[target])
        if edge["kind"] != "type-only" and owners[target] == "shared":
            links[edge["from"]].add(edge["to"])
    rows = {}
    for domain in domains:
        owned = sorted(path for path, current in owners.items() if current == domain)
        if not owned:
            issue("missing-domain-owner", "scripts/architecture-manager/ownership.json", 0, domain)
        routes = dict.fromkeys(labels)
        queue = collections.deque((path,) for path in owned)
        visited = set()
        while queue:
            route = queue.popleft()
            current = route[-1]
            if current in visited:
                continue
            visited.add(current)
            for service in providers.get(current, ()):
                if routes[service] is None:
                    routes[service] = list(route)
            for target in sorted(links.get(current, ())):
                if target not in visited:
                    queue.append(route + (target,))
        rows[domain] = {"owner": PROFILE["domains"][domain]["fa"], "files": len(owned), "paths": routes}
    return {
        "services": labels,
        "providers": anchors,
        "domains": rows,
        "scope": "Static paths only. Null means no explicit path. Shell, inherited CSS and runtime injection require separate evidence.",
    }


def review_contracts(issues, files):
    """Keep raw findings visible. Drift in either endpoint reopens the contract."""
    registry = PROFILE["reviewed_contracts_v1"]
    reviews = {}
    for item in issues:
        proof = registry["sites"].get(item["id"])
        if not proof or proof["sources"][0] != item["path"]:
            continue
        if not all(path in files and files[path] == registry["sha256"].get(path) for path in proof["sources"]):
            continue
        kind = item["kind"]
        if kind == "cross-domain-interface-review":
            # Old public-symbol exemptions cannot authorize owner coupling.
            continue
        elif kind not in {"generated-asset-review", "dynamic-reference-review", "token-definition-review"}:
            continue
        reviews[item["id"]] = dict(disposition="CONTRACT", **proof)
    return reviews


def scan(root, metafile=None):
    files = inventory(root)
    issues = []
    edges = []
    symbols = []
    sites = []
    raw = {}
    duplicates = collections.defaultdict(list)
    tokens = set()
    token_uses = []
    catalog_checks = []
    category = collections.Counter()
    file_owners = {p: owner(p) for p in files}
    central = {s: [p for p in files if s in services(p)] for s in PROFILE["central_services"]}

    def issue(kind, p, line, evidence, **extra):
        rec = {"kind": kind, "path": p, "line": line, "owner": owner(p), "evidence": evidence, **extra}
        rec["id"] = sha(json.dumps(rec, sort_keys=True, ensure_ascii=False).encode())[:24]
        issues.append(rec)

    review_startup_manifest(root, files, issue)
    for output, members in bundle_findings(metafile, files, root):
        issue("mixed-private-bundle", output, 0, members)

    def resolve(p, v, web=False):
        if not v or v.startswith(("#", "//", "http:", "https:", "data:", "mailto:", "blob:", "javascript:")):
            return None
        v = v.split("?")[0].split("#")[0]
        if v.startswith("/"):
            base = "frontend" + v if web or p.startswith("frontend/") else v[1:]
        elif web and p.endswith("/workspace.html") and not v.startswith("."):
            # Discovered workspace fragments are mounted into frontend/index.html.
            base = posixpath.normpath(posixpath.join("frontend", v))
        elif v.startswith(".") or web:
            base = posixpath.normpath(posixpath.join(posixpath.dirname(p), v))
        else:
            return None
        for x in (base, base + ".js", base + "/index.js"):
            if x in files:
                return x
        return ""

    def edge(p, t, line, kind, bindings=None):
        if t and t in files:
            edges.append({"from": p, "to": t, "line": line, "kind": kind, "bindings": bindings or []})

    runtime = [
        p
        for p in files
        if owner(p) != "evidence"
        and not match(p, ["frontend/vendor/**", "frontend/fonts/**", "frontend/references/**", "assets/**"])
    ]
    for p in files:
        if owner(p) == "unknown":
            issue("unknown-file-owner", p, 0, "No exact project ownership rule matches")
    for p in runtime:
        if Path(p).suffix not in TEXT:
            continue
        try:
            raw[p] = (root / p).read_text(encoding="utf-8-sig")
        except UnicodeError:
            issue("decode-error", p, 0, "Non UTF-8 source")
            continue
        s = raw[p]
        if p.endswith(".py"):
            try:
                t = ast.parse(s, filename=p)
            except SyntaxError as e:
                issue("parse-error", p, e.lineno or 0, str(e))
                continue
            # Exclude only the guarded suite, never the runtime else suite.
            guards = {
                a.asname or a.name
                for node in t.body
                if isinstance(node, ast.ImportFrom) and node.module == "typing"
                for a in node.names
                if a.name == "TYPE_CHECKING"
            }
            modules = {
                a.asname or a.name
                for node in t.body
                if isinstance(node, ast.Import)
                for a in node.names
                if a.name == "typing"
            }
            type_only = set()
            for node in ast.walk(t):
                if not isinstance(node, ast.If):
                    continue
                test = node.test
                if (isinstance(test, ast.Name) and test.id in guards) or (
                    isinstance(test, ast.Attribute)
                    and test.attr == "TYPE_CHECKING"
                    and isinstance(test.value, ast.Name)
                    and test.value.id in modules
                ):
                    type_only.update(child for stmt in node.body for child in ast.walk(stmt))
            for n in ast.walk(t):
                if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                    symbols.append(
                        {"path": p, "line": n.lineno, "name": n.name, "owner": owner(p), "kind": type(n).__name__}
                    )
                    if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and len(n.body) >= 3:
                        key = ast.dump(ast.Module(body=n.body, type_ignores=[]), include_attributes=False)
                        duplicates[sha(key.encode())].append((p, n.lineno, n.name))
                if isinstance(n, (ast.Import, ast.ImportFrom)):
                    names = [a.name for a in n.names] if isinstance(n, ast.Import) else [n.module or ""]
                    for mod in names:
                        if isinstance(n, ast.ImportFrom) and n.level:
                            prefix = Path(p).parent
                            for _ in range(n.level - 1):
                                prefix = prefix.parent
                            b = (prefix / Path(mod.replace(".", "/"))).as_posix()
                            opts = [b + ".py", b + "/__init__.py"]
                        else:
                            opts = [
                                q
                                for b in (mod.replace(".", "/"), "src/" + mod.replace(".", "/"))
                                for q in (b + ".py", b + "/__init__.py")
                            ]
                        dest = next((x for x in opts if x in files), None)
                        if dest:
                            phase = "type-only" if n in type_only else "python-import"
                            bindings = [a.name for a in n.names] if isinstance(n, ast.ImportFrom) else ["*"]
                            edge(p, dest, n.lineno, phase, bindings)
                            # A package import also loads named submodules, including relative imports.
                            if dest.endswith("/__init__.py") and isinstance(n, ast.ImportFrom):
                                parent = Path(dest).parent
                                for alias in n.names:
                                    if alias.name == "*":
                                        continue
                                    sub = (parent / alias.name).as_posix()
                                    target = next((x for x in (sub + ".py", sub + "/__init__.py") if x in files), None)
                                    if target and target != dest:
                                        edge(p, target, n.lineno, phase, ["*"])
                        elif (isinstance(n, ast.ImportFrom) and n.level and mod) or mod.startswith("horticalc."):
                            issue("unresolved-python-import", p, n.lineno, mod)
        elif p.endswith((".html", ".svg")):
            h = Markup()
            h.feed(s)
            for line, tag, a in h.rows:
                for k, v in a.items():
                    if v is None:
                        continue
                    if k in ("src", "href") and tag in ("script", "link", "img", "use"):
                        t = resolve(p, v, True)
                        if t:
                            edge(p, t, line, "markup-reference")
                        elif t == "":
                            issue("unresolved-markup-reference", p, line, v)
                    if k.startswith("data-i18n") or k in (
                        "aria-label",
                        "title",
                        "style",
                        "font-family",
                        "font-size",
                        "fill",
                        "stroke",
                    ):
                        sites.append({"path": p, "line": line, "kind": k, "value": v, "owner": owner(p)})
    js = [p for p in raw if p.endswith((".js", ".mjs", ".cjs", ".css"))]
    req = {"root": str(root), "files": js, "module_roots": []}
    cp = subprocess.run(
        ["node", str(HOME / "parse_frontend.cjs")],
        input=json.dumps(req),
        text=True,
        capture_output=True,
        timeout=240,
        env=NODE_ENV,
    )
    if cp.returncode:
        raise RuntimeError(cp.stderr[:2000])
    parsed = json.loads(cp.stdout)
    for e in parsed["errors"]:
        issue("parse-error", e["file"], 0, e["error"])
    parsed_by = {r["file"]: r for r in parsed["rows"]}
    providers = collections.defaultdict(list)
    for r in parsed["rows"]:
        for site in r["sites"]:
            if site["kind"] == "runtime-token":
                providers[site["value"]].append({"path": r["file"], "line": site["line"]})
    for r in parsed["rows"]:
        p = r["file"]
        for c in r.get("catalogs", []):
            languages = c["languages"]
            keys = set().union(*(set(x) for x in languages.values()))
            check = {
                "path": p,
                "line": c["line"],
                "locales": sorted(languages),
                "keys": len(keys),
                "partial": c["partial"],
            }
            catalog_checks.append(check)
            expected = set(PROFILE["languages"])
            check.update({k: c[k] for k in ("sources", "overrides", "composedInto") if k in c})
            if c.get("overrides"):
                issue("catalog-overwrite-review", p, c["line"], c["overrides"])
            if set(languages) != expected and not (set(languages) < expected and c.get("composedInto")):
                issue("catalog-locale-review", p, c["line"], {"missing": sorted(expected - set(languages))})
            if c["partial"]:
                issue("catalog-composition-review", p, c["line"], check)
            if not c["partial"] and set(languages) == expected:
                for key in sorted(keys):
                    missing = [locale for locale in PROFILE["languages"] if not languages[locale].get(key, "").strip()]
                    if missing:
                        issue("catalog-local-key-review", p, c["line"], {"key": key, "missing_or_empty": missing})
                    placeholders = {
                        locale: sorted(re.findall(r"\{([\w.-]+)\}", languages[locale].get(key, "")))
                        for locale in PROFILE["languages"]
                        if locale not in missing
                    }
                    if len({tuple(v) for v in placeholders.values()}) > 1:
                        issue("catalog-placeholder-review", p, c["line"], {"key": key, "placeholders": placeholders})
        for n in r["imports"]:
            dest = resolve(p, n["value"], web=n["kind"] == "css-import")
            n["target"] = dest
            if dest:
                edge(p, dest, n["line"], n["kind"], n.get("symbols"))
            elif dest == "":
                builder = root / "scripts/build_offline_web.py"
                if (
                    p == "frontend/runtime/client.js"
                    and n["value"] == "../offline-sw.js"
                    and builder.is_file()
                    and any(
                        isinstance(node, ast.Call)
                        and isinstance(node.func, ast.Attribute)
                        and node.func.attr == "write_text"
                        and ast.unparse(node.func.value) == "output / 'offline-sw.js'"
                        for node in ast.walk(ast.parse(builder.read_text(encoding="utf-8")))
                    )
                ):
                    issue(
                        "generated-asset-review",
                        p,
                        n["line"],
                        {"asset": n["value"], "producer": "scripts/build_offline_web.py"},
                    )
                else:
                    issue("unresolved-js-import", p, n["line"], n["value"])
        for n in r["dynamic"]:
            issue("dynamic-reference-review", p, n["line"], n["kind"])
        for n in r["symbols"]:
            symbols.append({"path": p, "owner": owner(p), **n})
        for n in r["sites"]:
            sites.append({"path": p, "owner": owner(p), **n})
            if n["kind"] == "nutrition-controller-call" and owner(p) == "industrial":
                issue("industrial-nutrition-controller-review", p, n["line"], n, canonical_owner="nutrition")
            if n["kind"] in ("palette", "typography"):
                expression = re.sub(r"--[\w-]+", "", n["value"])
                if re.search(r"#[0-9a-fA-F]{3,8}\b|\b(?:rgb|hsl)a?\(|\b\d+px\b", expression):
                    issue("renderer-token-review", p, n["line"], n)
        for d in r["css"]:
            prop = d["property"]
            v = d["value"]
            category["css_declarations"] += 1
            if prop.startswith("--"):
                tokens.add(prop)
            for tok in re.findall(r"var\(\s*(--[\w-]+)", v):
                token_uses.append((p, d["line"], tok))
            if prop.startswith("--") or "mask" in prop:
                if p != "frontend/styles/agrinest-palette.css" and re.search(
                    r"#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(", v, re.I
                ):
                    issue("palette-literal-review", p, d["line"], d)
                if prop.startswith("--"):
                    continue
            if "@font-face" in d.get("scope", []) and prop in ("font-family", "font-weight"):
                sites.append({"kind": "font-registration", "path": p, "owner": owner(p), **d})
                if "typography" in services(p):
                    continue
            if re.search(r"color|background|shadow|fill|stroke|border", prop) and re.search(
                r"#[0-9a-fA-F]{3,8}\b|\b(?:rgb|hsl)a?\(", v
            ):
                issue("palette-literal-review", p, d["line"], d)
            if (
                prop in ("font", "font-size", "font-weight", "font-family", "line-height", "letter-spacing")
                and "var(" not in v
                and v not in ("inherit", "initial", "unset", "normal")
            ):
                issue("typography-literal-review", p, d["line"], d)
    for k, group in duplicates.items():
        if len(group) > 1:
            issue("duplicate-python-body-review", group[0][0], group[0][1], group, body_hash=k)
    for domain, resources in PROFILE.get("domain_resources", {}).items():
        for resource in resources:
            if resource not in files or owner(resource) != domain:
                issue("domain-resource-missing-or-misplaced", resource, 0, domain, canonical_owner=domain)
            previous = str(Path(resource).parent.parent / Path(resource).name)
            if previous in files:
                issue("duplicate-domain-resource", previous, 0, resource, canonical_owner=domain)
    service_map = service_inventory(files, file_owners, central, edges, issue)
    domain_free = set(PROFILE.get("domain_free_modules", ()))
    for path in sorted(domain_free):
        if file_owners.get(path) != "shared":
            issue("missing-shared-module", path, 0, "Expected a shared infrastructure module")
    for e in edges:
        a, b = owner(e["from"]), owner(e["to"])
        if e["from"] in domain_free and b in PROFILE["domain_order"]:
            issue("domain-import-in-infrastructure", e["from"], e["line"], e, canonical_owner=b)
        if a == "shared" and b in PROFILE["domain_order"]:
            issue("static-private-registration", e["from"], e["line"], e, canonical_owner=b)
        if a != b and a in PROFILE["domain_order"] and b in PROFILE["domain_order"]:
            issue("forbidden-owner-dependency", e["from"], e["line"], e, canonical_owner=b)
            allowed = PROFILE.get("public_symbols", {}).get(e["to"])
            public = e["to"] in PROFILE["domains"][b]["public"]
            invalid = []
            if allowed is not None:
                invalid = sorted(set(e["bindings"] or ["*"]) - set(allowed))
                if invalid:
                    issue("private-symbol-import", e["from"], e["line"], invalid, destination=e["to"])
                    public = False
            if not public and not invalid:
                issue("private-path-import", e["from"], e["line"], e, canonical_owner=b)
            status = (
                "private-symbol"
                if allowed is not None and invalid
                else "declared-symbol"
                if public and allowed is not None
                else "public-path-review"
                if public
                else "private-path-review"
            )
            issue(
                "cross-domain-interface-review",
                e["from"],
                e["line"],
                e,
                canonical_owner=b,
                known_public=public,
                interface_status=status,
                phase="typing" if e["kind"] == "type-only" else "runtime",
            )
    channel_sites = collections.defaultdict(list)
    for site in sites:
        if site["kind"] in {"cross-context-channel", "storage-key", "global-write"}:
            if site["value"]:
                channel_sites[(site["kind"], site["value"])].append(site)
            if site["kind"] == "global-write" and site["owner"] in PROFILE["domain_order"]:
                issue("private-window-global", site["path"], site["line"], site)
    for (kind, key), group in channel_sites.items():
        owners = {item["owner"] for item in group if item["owner"] in PROFILE["domain_order"]}
        if len(owners) > 1:
            issue("cross-owner-state-channel", group[0]["path"], group[0]["line"], {"kind": kind, "key": key, "sites": group})
    for p, line, t in token_uses:
        if t not in tokens:
            issue("token-definition-review", p, line, t, runtime_providers=providers.get(t, []))
    graph = collections.defaultdict(set)
    for e in edges:
        if e["kind"] != "type-only":
            graph[e["from"]].add(e["to"])
    # Detect private paths through an intermediate infrastructure module or
    # another owner. File reachability avoids a misleading owner-level graph
    # in which unrelated modules are accidentally joined.
    private_domains = set(PROFILE["domain_order"])
    for origin in sorted(p for p in files if file_owners[p] in private_domains or file_owners[p] == "shared"):
        origin_owner = file_owners[origin]
        queue = collections.deque([(origin,)])
        visited = {origin}
        reported = set()
        while queue:
            path = queue.popleft()
            for target in sorted(graph[path[-1]]):
                if target in visited:
                    continue
                visited.add(target)
                chain = path + (target,)
                target_owner = file_owners[target]
                if target_owner in private_domains and target_owner != origin_owner and target_owner not in reported:
                    reported.add(target_owner)
                    if len(chain) > 2:
                        issue("transitive-owner-dependency" if origin_owner in private_domains else "reverse-private-dependency",
                              origin, 0, list(chain), canonical_owner=target_owner)
                queue.append(chain)
    # Iterative graph traversal; report SCCs by two-pass Kosaraju.
    visited = set()
    finish = []
    for p in files:
        if p in visited:
            continue
        stack = [(p, False)]
        while stack:
            n, done = stack.pop()
            if done:
                finish.append(n)
                continue
            if n in visited:
                continue
            visited.add(n)
            stack.append((n, True))
            stack.extend((x, False) for x in sorted(graph[n]) if x not in visited)
    rev = collections.defaultdict(set)
    for a, bs in graph.items():
        for b in bs:
            rev[b].add(a)
    seen = set()
    cycles = []
    for p in reversed(finish):
        if p in seen:
            continue
        q = [p]
        group = []
        seen.add(p)
        while q:
            n = q.pop()
            group.append(n)
            for x in rev[n]:
                if x not in seen:
                    seen.add(x)
                    q.append(x)
        if len(group) > 1 or p in graph[p]:
            cycles.append(sorted(group))
    for g in cycles:
        issue("dependency-cycle-review", g[0], 0, g)
    for rule in PROFILE["auto_move_rules"]:
        for p in files:
            if match(p, [rule["source"]]):
                issue(
                    "relocation-review",
                    p,
                    0,
                    rule,
                    canonical_owner=rule["owner"],
                    destination=rule["destination"] + Path(p).name,
                )
    domains = set(PROFILE["domains"]) - {"shared", "unknown", "evidence"}
    locations = {}
    layers = collections.defaultdict(list)
    for path, domain in file_owners.items():
        if domain not in domains:
            continue
        parent = str(Path(path).parent)
        roots = PROFILE["domains"][domain]["canonical"]
        locations[path] = (
            "dedicated"
            if any(
                r.endswith("/")
                and path.startswith(r)
                and r not in {"frontend/app/", "api/", "src/horticalc/", "src/horticalc/science_reference/"}
                for r in roots
            )
            else "shared-parent"
            if parent
            in {
                "frontend/app",
                "api",
                "src/horticalc",
                "frontend/i18n",
                "frontend/styles",
                "src/horticalc/science_reference",
            }
            else "other-location"
        )
        compatibility_targets = PROFILE.get("compatibility_reexports", {}).get(path)
        if compatibility_targets and path in raw:
            # Keep compatibility paths in the denominator and verify they only re-export the reviewed owners.
            try:
                body = ast.parse(raw[path]).body
            except SyntaxError:
                body = []
            if (
                body
                and isinstance(body[0], ast.Expr)
                and isinstance(body[0].value, ast.Constant)
                and isinstance(body[0].value.value, str)
            ):
                body = body[1:]
            if body and all(
                isinstance(node, ast.ImportFrom)
                and "." * node.level + (node.module or "") in compatibility_targets
                and all(alias.name == alias.asname for alias in node.names)
                for node in body
            ):
                locations[path] = "compatibility-reexport"
            else:
                issue("compatibility-reexport-review", path, 0, compatibility_targets)
        for layer, pattern in {
            "science": r"^(src/horticalc/|data/)",
            "api": r"^api/",
            "translation": r"^frontend/i18n/|/translations/",
            "css": r"\.css$",
            "ui": r"^frontend/app/",
            "controller": r"controller|routes|handlers",
            "storage": r"archive|storage|history|store|persistence",
        }.items():
            if re.search(pattern, path):
                layers[layer].append(path)
    contracts = review_contracts(issues, files)
    summary = {
        "unresolved": sum(i["id"] not in contracts for i in issues),
        "reviewed_contracts": len(contracts),
        "files": len(files),
        "owner_file_counts": dict(collections.Counter(file_owners.values())),
        "central_service_file_counts": {k: len(v) for k, v in central.items()},
        "symbols": len(symbols),
        "static_edges": len(edges),
        "sites": len(sites),
        "issues": len(issues),
        "issue_counts": dict(collections.Counter(x["kind"] for x in issues)),
        "cycles": len(cycles),
        "css_declarations": category["css_declarations"],
        "catalog_blocks": len(catalog_checks),
        "acceptance": "NOT ESTABLISHED; heuristic findings require semantic evidence",
    }
    cross = [x for x in issues if x["kind"] == "cross-domain-interface-review"]
    metrics = {
        "domain_service_map": service_map,
        "domain_boundaries": {
            domain: {
                "owned_files": sum(value == domain for value in file_owners.values()),
                "private_imports": [
                    x["id"]
                    for x in issues
                    if x["owner"] == domain and x["kind"] in ("private-symbol-import", "private-path-import")
                ],
                "public_edges": sum(x["owner"] == domain and x["known_public"] for x in cross),
                "report_sources": sorted(
                    path
                    for path, current in file_owners.items()
                    if current == domain and re.search(r"report|pdf", Path(path).stem, re.I)
                ),
            }
            for domain in PROFILE["domain_order"]
        },
        "functional_owner_inventory": summary["owner_file_counts"],
        "physical_locations": locations,
        "layer_candidates_by_path": dict(layers),
        "public_destination_candidates": sum(x["known_public"] for x in cross),
        "private_review_candidates": sum(not x["known_public"] for x in cross),
        "interface_evidence": dict(collections.Counter(x["interface_status"] for x in cross)),
        "confirmed_private_symbol_imports": sum(x["kind"] == "private-symbol-import" for x in issues),
        "confirmed_unauthorized": None,
        "authorized_shared_usage": None,
        "runtime_token_providers": dict(providers),
        "shared_edges": [e for e in edges if owner(e["from"]) in domains and owner(e["to"]) == "shared"],
        "duplicate_body_candidates": [v for v in duplicates.values() if len(v) > 1],
        "no_inbound_static_edge_candidates": sorted(set(runtime) - {e["to"] for e in edges}),
        "runtime_cycle_candidates": cycles,
        "type_only": [e for e in edges if e["kind"] == "type-only"],
        "semantic_review_coverage": None,
        "acceptance": summary["acceptance"],
    }
    return {
        "contracts": contracts,
        "metrics": metrics,
        "summary": summary,
        "files": files,
        "owners": file_owners,
        "central_services": central,
        "catalog_checks": catalog_checks,
        "symbols": symbols,
        "sites": sites,
        "edges": edges,
        "issues": issues,
        "cycles": cycles,
    }, parsed_by


def relocate(root, report, parsed, moves):
    mapping = {}
    reasons = []
    for m in moves:
        p = m["source"]
        d = m["destination"]
        if (
            p in mapping
            or p not in report["files"]
            or report["files"][p] != m["sha256"]
            or protected(p)
            or protected(d)
            or d in report["files"]
            or d in mapping.values()
            or not p.endswith(".js")
            or not d.endswith(".js")
            or Path(p).name != Path(d).name
            or not any(
                match(p, [r["source"]]) and d == r["destination"] + Path(p).name for r in PROFILE["auto_move_rules"]
            )
        ):
            reasons.append({"move": m, "reason": "Hash/path/protection/rule check failed"})
            continue
        if p not in parsed or parsed[p]["dynamic"] or any(n["kind"] == "import-meta" for n in parsed[p]["sites"]):
            reasons.append({"move": m, "reason": "Dynamic or unparsed references"})
            continue
        mapping[p] = d
    # Reject any moved file with an unhandled textual consumer. Conservative by design.
    for p in list(mapping):
        name = Path(p).name
        for q in report["files"]:
            if q == p or Path(q).suffix not in TEXT:
                continue
            try:
                data = (root / q).read_bytes()
            except OSError:
                continue
            hits = data.count(name.encode())
            known = sum(n["target"] == p and name in n["value"] for n in parsed.get(q, {}).get("imports", []))
            if hits != known or (hits and protected(q)):
                reasons.append({"source": p, "consumer": q, "reason": "Unrewritable, protected or ambiguous reference"})
                mapping.pop(p)
                break
    edits = {}
    for q, r in parsed.items():
        changes = []
        for n in r["imports"]:
            t = n["target"]
            if not t or (q not in mapping and t not in mapping):
                continue
            if not n["value"].startswith(".") or protected(q):
                raise ValueError("Non-relative or protected consumer")
            new = posixpath.relpath(mapping.get(t, t), posixpath.dirname(mapping.get(q, q)))
            new = new if new.startswith(".") else "./" + new
            changes.append((n["start"], n["end"], json.dumps(new, ensure_ascii=False).encode()))
        if changes:
            b = (root / q).read_bytes()
            for a, z, v in sorted(changes, reverse=True):
                b = b[:a] + v + b[z:]
            edits[q] = b
    for p, d in mapping.items():
        dest = root / d
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(root / p, dest)
    for p, b in edits.items():
        (root / mapping.get(p, p)).write_bytes(b)
    return mapping, reasons


def repair_tokens(root, report):
    palette = "frontend/styles/agrinest-palette.css"
    if palette not in report["files"] or "frontend/index.html" not in report["files"]:
        return []
    markup = Markup()
    markup.feed((root / "frontend/index.html").read_text())
    loaded = {
        a.get("href", "").split("?")[0] for _, tag, a in markup.rows if tag == "link" and a.get("rel") == "stylesheet"
    }
    if "styles/agrinest-palette.css" not in loaded:
        return []
    css = [
        p
        for p in report["files"]
        if p.endswith(".css")
        and p.startswith("frontend/")
        and not match(p, ["frontend/vendor/**", "frontend/references/**"])
    ]
    eligible = [
        p
        for p in css
        if p.removeprefix("frontend/") in loaded
        and not protected(p)
        and owner(p) not in ("shared", "evidence", "unknown")
    ]
    # Reject tokens named in JS/HTML sources outside the central stylesheet; a dynamic mutation can alter semantics.
    names = set(re.findall(r"(--ag-type-[\w-]+)\s*:", (root / palette).read_text()))
    dynamic = set()
    for p in report["files"]:
        if (
            p.startswith("frontend/")
            and p.endswith((".js", ".html", ".svg"))
            and not match(p, ["frontend/vendor/**", "frontend/references/**"])
        ):
            t = (root / p).read_text(errors="replace")
            # Only actual presentation-attribute var() reads are exempt.
            # Keep script text, data attributes and inline definitions blocked.
            reads = collections.Counter()
            if p.endswith((".html", ".svg")):
                markup = Markup()
                markup.feed(t)
                for _, _, attrs in markup.rows:
                    for attr, value in attrs.items():
                        if (
                            attr
                            in ("style", "font-size", "font-weight", "font-family", "line-height", "letter-spacing")
                            and value
                        ):
                            reads.update(re.findall(r"var\(\s*(--ag-type-[\w-]+)(?=\s*[,\)])", value))
            occurrences = collections.Counter(re.findall(r"(?<![\w-])--ag-type-[\w-]+", t))
            dynamic.update(k for k in names if occurrences[k] > reads[k])
    q = {"root": str(root), "files": css, "eligible": eligible, "palette": palette, "dynamicTokens": sorted(dynamic)}
    c = subprocess.run(
        ["node", str(HOME / "repair_tokens.cjs")],
        input=json.dumps(q),
        capture_output=True,
        text=True,
        timeout=120,
        env=NODE_ENV,
    )
    if c.returncode:
        raise RuntimeError(c.stderr[:2000])
    changes = json.loads(c.stdout)
    for row in changes:
        (root / row["path"]).write_text(row.pop("content"), encoding="utf-8")
    return changes


def write_json(path, obj):
    Path(path).write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("mode", choices=["audit", "repair", "verify", "guard", "removal-plan"])
    a.add_argument("source", type=Path)
    a.add_argument("--report", type=Path, required=True)
    a.add_argument("--output", type=Path)
    a.add_argument("--moves", type=Path)
    a.add_argument("--baseline", type=Path)
    a.add_argument("--bundle-metafile", type=Path, help="Existing esbuild metadata; checked without building")
    a.add_argument(
        "--auto-tokens", action="store_true", help="Use exact existing central typography tokens on the isolated copy"
    )
    a.add_argument("--auto-moves", action="store_true", help="Apply only unambiguously approved ownership rules")
    args = a.parse_args()
    src = args.source.resolve()
    out = args.output.resolve() if args.output else None
    rp = args.report.resolve()
    if src.is_dir() and (rp.is_relative_to(src) or (out and (out.is_relative_to(src) or src.is_relative_to(out)))):
        raise ValueError("Report/output must be outside input directory")
    if rp == src or out == src:
        raise ValueError("Input must be preserved")
    source_zip_hash = sha(src.read_bytes()) if src.is_file() else None
    with tempfile.TemporaryDirectory(prefix="agrinest-arch-") as tmp:
        root = open_root(src, tmp)
        if args.mode == "removal-plan":
            files = inventory(root)
            domains = PROFILE["domain_order"]
            cases = [(name, [name]) for name in domains]
            cases.extend([("nutrition-only", [name for name in domains if name != "nutrition"]), ("shell-only", domains)])
            plan = {"status": "PREPARED_NOT_EXECUTED", "source": str(src), "cases": []}
            for name, removed in cases:
                plan["cases"].append({
                    "name": name, "remove_owners": removed,
                    "delete_in_disposable_copy": sorted(path for path in files if owner(path) in removed),
                    "remaining_owners": [domain for domain in domains if domain not in removed],
                    "regenerate": ["python scripts/generate_workspace_startup.py"],
                    "packaging_followup": ["regenerate Web service worker and native/desktop asset manifests from remaining files", "verify no mixed private chunk or removed-owner metadata"],
                    "verify_later": ["startup and API catalogue", "all remaining owner routes and controllers", "persistence and reports", "back and deep links", "no deleted owner imports or network requests"],
                })
            rp.parent.mkdir(parents=True, exist_ok=True)
            write_json(rp, plan)
            return 0
        before, parsed = scan(root, args.bundle_metafile)
        result = before
        code = 0
        if args.mode == "repair":
            if not out or out.exists():
                raise ValueError("Repair requires a new --output directory")
            work = Path(tmp) / "working"
            shutil.copytree(root, work, ignore=shutil.ignore_patterns(*SKIP))
            moves = json.loads(args.moves.read_text()) if args.moves else []
            # Approved rule-based candidates are generated automatically; ambiguous candidates stay in the report.
            if args.auto_moves:
                moves.extend(
                    {"source": p, "destination": r["destination"] + Path(p).name, "sha256": before["files"][p]}
                    for r in PROFILE["auto_move_rules"]
                    if not r.get("require_explicit_review", True)
                    for p in before["files"]
                    if match(p, [r["source"]])
                )
            mapping, rejected = relocate(work, before, parsed, moves)
            token_changes = repair_tokens(work, {"files": inventory(work)}) if args.auto_tokens else []
            after, _ = scan(work)
            fail_kinds = {
                "compatibility-reexport-review",
                "private-path-import",
                "forbidden-owner-dependency",
                "reverse-private-dependency",
                "mixed-private-bundle",
                "startup-manifest-review",
                "transitive-owner-dependency",
                "static-private-registration",
                "private-window-global",
                "cross-owner-state-channel",
                "domain-import-in-infrastructure",
                "missing-shared-module",
                "domain-resource-missing-or-misplaced",
                "duplicate-domain-resource",
                "industrial-nutrition-controller-review",
                "domain-import-in-renderer",
                "missing-service-provider",
                "missing-domain-owner",
                "provider-ownership-conflict",
                "private-symbol-import",
                "catalog-overwrite-review",
                "catalog-local-key-review",
                "catalog-placeholder-review",
                "parse-error",
                "unresolved-js-import",
                "unresolved-python-import",
                "unresolved-markup-reference",
                "dependency-cycle-review",
            }

            def key(x):
                return (x["kind"], x["path"], json.dumps(x["evidence"], sort_keys=True, ensure_ascii=False))

            old = {key(x) for x in before["issues"] if x["kind"] in fail_kinds}
            new = {key(x) for x in after["issues"] if x["kind"] in fail_kinds} - old
            unchanged = all(after["files"].get(p) == h for p, h in before["files"].items() if protected(p))
            if inventory(root) != before["files"]:
                raise RuntimeError("Input changed concurrently")
            if new or not unchanged:
                result["repair"] = {
                    "status": "ROLLED_BACK",
                    "new_errors": list(new),
                    "protected_unchanged": unchanged,
                    "rejected": rejected,
                }
                code = 2
            else:
                out.parent.mkdir(parents=True, exist_ok=True)
                shutil.copytree(work, out)
                result = after
                result["repair"] = {
                    "status": "COPIED_AND_STATICALLY_CHECKED",
                    "moves": mapping,
                    "token_changes": token_changes,
                    "rejected": rejected,
                    "protected_unchanged": unchanged,
                    "remaining_review_candidates": after["summary"]["unresolved"],
                    "source_unchanged": True,
                }
        elif args.mode in ("verify", "guard"):
            if not args.baseline:
                raise ValueError("--baseline required")
            b = json.loads(args.baseline.read_text())
            prior = b["files"]
            result["comparison"] = {
                "added": sorted(set(before["files"]) - set(prior)),
                "removed": sorted(set(prior) - set(before["files"])),
                "changed": sorted(p for p in set(prior) & set(before["files"]) if prior[p] != before["files"][p]),
                "new_findings": [x for x in before["issues"] if x["id"] not in {i["id"] for i in b["issues"]}],
            }
            if args.mode == "guard" and (
                result["comparison"]["new_findings"]
                or any(item["kind"] in {"forbidden-owner-dependency", "transitive-owner-dependency", "static-private-registration", "private-window-global", "cross-owner-state-channel", "dependency-cycle-review", "reverse-private-dependency", "mixed-private-bundle", "startup-manifest-review"} for item in before["issues"])
                or any(protected(p) for k in ("added", "removed", "changed") for p in result["comparison"][k])
            ):
                code = 2
            if args.mode == "verify" and any(result["comparison"][k] for k in ("added", "removed", "changed")):
                code = 2
        if source_zip_hash and sha(src.read_bytes()) != source_zip_hash:
            raise RuntimeError("Input ZIP changed concurrently")
        rp.parent.mkdir(parents=True, exist_ok=True)
        write_json(rp, result)
        print(json.dumps(result["summary"], ensure_ascii=False))
        return code


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(2)

