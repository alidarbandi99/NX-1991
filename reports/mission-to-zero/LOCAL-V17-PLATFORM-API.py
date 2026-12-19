from fastapi.testclient import TestClient
from api.app import app
from horticalc.activation import configure_activation_token
configure_activation_token("local-verification")
passed=0
def check(name,condition):
 global passed
 assert condition,name
 passed+=1;print("PASS",name)
with TestClient(app,base_url="http://localhost",raise_server_exceptions=False) as c:
 c.get("/?session=local-verification")
 def get(path):
  r=c.get(path);assert r.status_code==200,(path,r.status_code,r.text);return r.json()
 def post(path,data,expected=200):
  r=c.post(path,json=data);assert r.status_code==expected,(path,r.status_code,r.text);return r.json()
 check("all 9 API owners",len(get("/health")["domains"])==9)
 check("water schema",get("/water-test/schema")["measurements"]["Ca"]=="mg/L")
 water=post("/water-test/diagnose",{"measurements":{"ECw":0.7,"pH":7.2,"Ca":80,"Mg":11,"Na":26,"NO3":30,"B":"<0.1","Fe":0,"Ni":"Trace"},"use":"surface"})
 measured={row["key"]:row for row in water["measurements"]}
 check("water trace and zero retained",measured["Ni"]["status"]=="trace" and measured["Fe"]["status"]=="explicit_zero" and measured["B"]["value"]=="<0.1")
 check("water SAR regression",abs(water["metrics"]["SAR_calculated"]-.723)<.001)
 for value in [{},{"pH":20},{"Mg":-1},{"Zn":True},{"made_up":0}]:
  post("/water-test/diagnose",{"measurements":value,"use":"drip"},422);check("invalid water sample "+str(value),True)
 check("climate capability",bool(get("/climate/capabilities")["physics"]))
 check("climate light capability",bool(get("/climate/light/capabilities")))
 reading={"timestamp":"2026-01-01T10:00:00+00:00","zone_id":"test","air_temp_c":25,"rh_percent":70,"leaf_temp_c":24}
 climate=post("/climate/manual-reading",reading)
 check("climate manual reading structure",bool(climate))
 post("/climate/manual-reading",{**reading,"rh_percent":101},422);check("climate invalid humidity rejected",True)
 check("dashboard field",post("/dashboard/v1/fields",{"name":" Test "})["name"]=="Test")
 check("dashboard irrigation",post("/dashboard/v1/irrigation",{"timestamp":"2026-01-01T10:00:00+00:00","volume_m3":50})["volume_m3"]==50)
 post("/dashboard/v1/irrigation",{"timestamp":"2026-01-01T10:00:00+00:00","volume_m3":0},422);check("dashboard invalid irrigation rejected",True)
 check("dashboard planting",post("/dashboard/v1/planting",{"planting":"2026-01-01","local_day":"2026-01-02"})["planting"]=="2026-01-01")
 post("/dashboard/v1/planting",{"planting":"2026-01-03","local_day":"2026-01-02"},422);check("dashboard future planting rejected",True)
 check("complete lazy OpenAPI",len(get("/openapi.json")["paths"])>60)
 for path in ["/","/workspace-startup.json","/runtime/json.js","/styles/agrinest-palette.css"]:
  r=c.get(path);check("no-cache and CSP "+path,r.status_code==200 and r.headers.get("cache-control")=="no-cache" and "default-src 'self'" in r.headers.get("content-security-policy",""))
print("RESULT",passed)
