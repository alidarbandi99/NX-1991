"""Repeat conservative static repairs on isolated copies until a fixed point."""

import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("source")
    p.add_argument("output")
    p.add_argument("--moves")
    p.add_argument("--max-passes", type=int, default=8)
    a = p.parse_args()
    source, out = Path(a.source).resolve(), Path(a.output).resolve()
    report = out.with_name(out.name + "-report.json")
    if a.max_passes < 1 or out.exists() or report.exists() or out == source or report == source:
        p.error("Use a positive pass limit and new output/report paths")
    if source.is_dir() and (out.is_relative_to(source) or source.is_relative_to(out) or report.is_relative_to(source)):
        p.error("Output and report must be outside the source tree")
    out.parent.mkdir(parents=True, exist_ok=True)
    manager = Path(__file__).with_name("manager.py")
    with tempfile.TemporaryDirectory(prefix="agrinest-auto-", dir=out.parent) as tmp:
        work = Path(tmp)
        current = source
        passes = []
        aggregate = {"moves": {}, "token_changes": [], "rejected": []}
        stop = "pass_limit"
        for number in range(1, a.max_passes + 1):
            target = work / f"pass-{number}"
            result_path = work / f"pass-{number}.json"
            cmd = [
                sys.executable,
                str(manager),
                "repair",
                str(current),
                "--output",
                str(target),
                "--report",
                str(result_path),
                "--auto-tokens",
                "--auto-moves",
            ]
            if a.moves and number == 1:
                cmd += ["--moves", a.moves]
            status = subprocess.call(cmd)
            if not result_path.exists():
                return status or 2
            result = json.loads(result_path.read_text(encoding="utf-8"))
            repair = result["repair"]
            if status or repair["status"] != "COPIED_AND_STATICALLY_CHECKED":
                result["automation"] = {"stop": "unsafe_pass_rolled_back", "passes": passes}
                report.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
                return status or 2
            changes = sum(len(row["edits"]) for row in repair["token_changes"])
            passes.append(
                {
                    "pass": number,
                    "moves": len(repair["moves"]),
                    "token_edits": changes,
                    "raw_findings": result["summary"]["issues"],
                    "review_candidates": result["summary"]["unresolved"],
                }
            )
            for key in ("token_changes", "rejected"):
                aggregate[key].extend(repair[key])
            aggregate["moves"].update(repair["moves"])
            current = target
            if not changes and not repair["moves"]:
                stop = "fixed_point_with_review" if result["summary"]["unresolved"] else "fixed_point_no_open_reviews"
                break
        result["repair"].update(aggregate)
        result["automation"] = {
            "stop": stop,
            "passes": passes,
            "acceptance": "NOT ESTABLISHED; authoritative audits and semantic review required",
        }
        shutil.copytree(current, out)
        report.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0 if stop != "pass_limit" else 3


if __name__ == "__main__":
    raise SystemExit(main())
