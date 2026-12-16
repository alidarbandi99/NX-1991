"""One-command unattended static repair of an isolated copy."""
import argparse, subprocess, sys
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('source');p.add_argument('output');p.add_argument('--moves');a=p.parse_args()
out=Path(a.output).resolve();report=out.with_name(out.name+'-report.json')
cmd=[sys.executable,str(Path(__file__).with_name('manager.py')),'repair',a.source,'--output',str(out),'--report',str(report),'--auto-tokens','--auto-moves']
if a.moves:cmd+=['--moves',a.moves]
raise SystemExit(subprocess.call(cmd))
