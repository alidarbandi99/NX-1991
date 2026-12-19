import os, sys, pathlib, tempfile, shutil, subprocess, json
from concurrent.futures import ThreadPoolExecutor
root=pathlib.Path(__file__).resolve().parents[2]
names={"nutrition":("nutrition","nutrition"),"industrial":("industrial","industrial"),"climate":("climate",None),"water":("water_lab","water_lab"),"soil":("soil_lab","soil"),"tissue":("plant_tissue","tissue"),"atlas":("atlas",None),"dashboard":("dashboard",None),"settings":("settings",None)}
probe=r'''
import os, sys, json, pathlib
from fastapi.testclient import TestClient
from api.app import app
removed=sys.argv[1]
ui_only=removed.startswith("ui-only:")
with TestClient(app,base_url="http://localhost",raise_server_exceptions=False) as c:
 health=c.get("/health"); assert health.status_code==200, health.text
 domains=set(health.json()["domains"]); assert domains==set(sys.argv[2:]),domains
 assert c.get("/").status_code==200
 manifest=c.get("/workspace-startup.json"); assert manifest.status_code==200
 assert set(manifest.json()["domains"])==(domains-{removed.split(":")[1]} if ui_only else domains)
 assert c.get("/schema/units").status_code==200
 spec=c.get("/openapi.json"); assert spec.status_code==200, spec.text[:200]
 assert set(app.state.loaded_api_owners)==domains
 print(json.dumps({"removed":removed,"remaining":sorted(domains),"routes":len(spec.json()["paths"]),"health":200,"html":200,"manifest":200,"units":200,"openapi":200}))
'''
def run(case):
 name, removed, ui_only=case
 with tempfile.TemporaryDirectory(prefix="agrinest-remove-") as temp:
  d=pathlib.Path(temp)
  for part in ["api","frontend","src","data","recipes","scripts"]:
   shutil.copytree(root/part,d/part,ignore=shutil.ignore_patterns("__pycache__"))
  for part in ["pyproject.toml","README.md"]:
   shutil.copy2(root/part,d/part)
  for owner in removed:
   api,engine=names[owner]
   paths=[f"frontend/app/{owner}",f"frontend/i18n/{owner}"]
   if not ui_only:
    paths += [f"api/{api}"]+([f"src/horticalc/{engine}"] if engine else [])
    if owner=="climate": paths += ["src/horticalc/science_reference/climate_core"]
    if owner=="nutrition": paths += ["data/nutrition","data/nutrient_solutions","recipes"]
   for rel in paths: shutil.rmtree(d/rel,ignore_errors=True)
  env={**os.environ,"PYTHONPATH":"src:.","HORTICALC_SESSION_TOKEN":"local-test","PYTHONDONTWRITEBYTECODE":"1"}
  gen=subprocess.run([sys.executable,"scripts/generate_workspace_startup.py"],cwd=d,env=env,capture_output=True,text=True)
  if gen.returncode: return f"FAIL {name}: generate {gen.stderr}"
  p=subprocess.run([sys.executable,"-c",probe,name,*[k for k in names if ui_only or k not in removed]],cwd=d,env=env,capture_output=True,text=True)
  return p.stdout.strip() if p.returncode==0 else f"FAIL {name}: {p.stderr}"
with ThreadPoolExecutor(max_workers=3) as pool:
 cases=[(n,[n],False) for n in names]+[("ui-only:"+n,[n],True) for n in names]+[("only-nutrition",[n for n in names if n!="nutrition"],False),("all-removed",list(names),False)]
 results=list(pool.map(run,cases))
print("\n".join(results)); print(f"PASS {sum(not r.startswith('FAIL') for r in results)}/{len(results)}")
sys.exit(any(r.startswith("FAIL") for r in results))
