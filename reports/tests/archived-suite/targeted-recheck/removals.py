from pathlib import Path
import tempfile,shutil,subprocess,sys,json,os
root=Path('Ali-main')
owners=json.load(open(root/'frontend/workspace-startup.json'))['domains']
for owner in owners:
 with tempfile.TemporaryDirectory(dir='.') as tmp:
  dest=Path(tmp)
  for tree in ['src','frontend','api','scripts','data','recipes']:
   shutil.copytree(root/tree,dest/tree)
  for tree,name in [('frontend/app',owner),('frontend/i18n',owner),('api',dict(tissue='plant_tissue',water='water_lab',soil='soil_lab').get(owner,owner)),('src/horticalc',dict(water='water_lab').get(owner,owner)),('data',owner)]:
   p=dest/tree/name
   if p.exists():shutil.rmtree(p)
  if owner=='nutrition':
   for path in [dest/'data/nutrient_solutions',dest/'recipes']:
    if path.exists():shutil.rmtree(path)
  env=dict(os.environ,PYTHONPATH="src:.",OPENBLAS_NUM_THREADS="1",HORTICALC_SESSION_TOKEN="t"*43)
  cmd="""import json
from scripts.generate_workspace_startup import generate,Path
generate(Path('frontend').resolve())
from api.app import app,available_domains
from fastapi.testclient import TestClient
from api.science_modules import owners
assert set(available_domains)==set(json.load(open('frontend/workspace-startup.json'))['domains'])==set(%r)
with TestClient(app,base_url="http://127.0.0.1") as c:
 c.get("/?session="+"t"*43)
 assert c.get('/health').status_code==200
 assert c.get('/workspace-startup.json').status_code==200
"""%[o for o in owners if o!=owner]
  r=subprocess.run([sys.executable,'-c',cmd],cwd=dest,env=env,capture_output=True,text=True)
  print(owner, r.returncode,r.stderr[-420:],flush=True)
