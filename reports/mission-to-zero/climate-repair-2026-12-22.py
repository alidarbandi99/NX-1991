from fastapi.testclient import TestClient
from api.app import app
from horticalc.activation import configure_activation_token
from unittest.mock import patch
from tempfile import TemporaryDirectory
from pathlib import Path
from math import isclose
import json
configure_activation_token("t"*43)
with TemporaryDirectory() as td, patch("api.climate.routes.user_dir",return_value=Path(td)), TestClient(app,base_url="http://127.0.0.1") as c:
 assert c.get("/",params={"session":"t"*43},follow_redirects=False).status_code==303
 def post(endpoint,payload,status=200):
  r=c.post(endpoint,json=payload); assert r.status_code==status,(r.status_code,r.text[:1200]); return r.json()
 bank=c.get("/climate/reference-bank").json()
 assert bank["general_greenhouse_leaf_vpd"]["min"]==.5
 print("PASS documented leaf VPD reference")
 p={"zone_id":"audit","station_id":"one","timestamp":"2026-12-22T09:00:00+03:30","air_temp_c":28,"rh_percent":75,"leaf_temp_c":27,"outside_temp_c":25,"outside_rh_percent":65,"ppfd_umol_m2_s":400,"outside_illuminance_lux":54000,"outdoor_light_spectrum":"sunlight","co2_ppm":720,"outside_co2_ppm":420,"rootzone_temp_c":25,"rootzone_vwc_percent":45,"crop":"pepper","period":"day","heating_on":False,"ventilation_on":True,"leaf_vpd_target_min_kpa":.5,"leaf_vpd_target_max_kpa":1.2,"leaf_vpd_target_reference":bank["general_greenhouse_leaf_vpd"]["source"],"reference_limits":{"air_temp_c":{"min":23,"max":29,"reference":"User calibration of published range"},"rh_percent":{"min":55,"max":70,"reference":"User calibration of published range"},"dli":{"min":13,"max":19,"reference":"User-defined target for calibration"}}}
 # select exact supported spectrum, not a guessed key
 p["outdoor_light_spectrum"]=next(k for k in bank["lux_per_ppfd"] if "sun" in k.lower())
 p["outside_illuminance_lux"]=1000*bank["lux_per_ppfd"][p["outdoor_light_spectrum"]]
 r=post("/climate/manual-reading",p)
 assert r["vpd_chart"]["current"]["air_temp_c"]==28
 assert 0<r["physics"]["leaf_vpd_kpa"]<r["physics"]["air_vpd_kpa"]
 assert isclose(r["light_snapshot"]["outside"]["ppfd_umol_m2_s"],1000)
 assert next(x for x in r["expert"]["diagnoses"] if x["metric"]=="rh_percent")["min"]==55
 print("PASS live VPD marker, both VPD values, calibrated RH, spectral conversion")
 assert post("/climate/journal",p)["inserted"]
 assert not post("/climate/journal",p)["inserted"]
 post("/climate/journal",{**p,"air_temp_c":30},409)
 print("PASS durable save, duplicate idempotency, conflict protection")
 p2={**p,"timestamp":"2026-12-22T12:00:00+03:30","air_temp_c":29,"rh_percent":70,"ppfd_umol_m2_s":500,"outside_co2_ppm":430}
 assert post("/climate/journal",p2)["inserted"]
 h=c.get("/climate/journal",params={"day":"2026-12-22","zone":"audit","station":"one"}).json()
 assert len(h["entries"])==2 and all(x["reading"]["ventilation_on"] for x in h["entries"])
 for key in ["air_temp_c","outside_temp_c","rh_percent","outside_rh_percent","co2_ppm","outside_co2_ppm"]:
  assert all(isinstance(x["reading"][key],(int,float)) for x in h["entries"])
 assert all(x["light_snapshot"]["inside"]["ppfd_umol_m2_s"] and x["light_snapshot"]["outside"]["ppfd_umol_m2_s"] for x in h["entries"])
 print("PASS two real observations for eight dashboard series, equipment persistence")
 post("/climate/manual-reading",{**p,"ppfd_umol_m2_s":40000},422)
 print("PASS physically invalid PPFD rejected")
 r=post("/climate/manual-reading",{"zone_id":"audit","timestamp":p["timestamp"],"air_temp_c":28,"rh_percent":75})
 assert r["physics"]["leaf_vpd_kpa"] is None and r["physics"]["air_vpd_kpa"]>0
 print("PASS missing leaf temperature does not invent leaf VPD")
 assert c.get("/climate/light/capabilities").status_code==200
 assert c.get("/climate/capabilities").status_code==200
 print("PASS light and scientific climate capability routes")

 light=post("/climate/light",{"intervals":[{"start_minute":0,"end_minute":360,"value":0,"unit":"ppfd"},{"start_minute":360,"end_minute":1080,"value":27000,"unit":"lux","spectrum":"sunlight"},{"start_minute":1080,"end_minute":1440,"value":0,"unit":"ppfd"}],"measurement_location":"canopy","crop":"pepper","target_dli":20,"target_reference":"Grower documented target","supplemental_ppfd":200,"available_lighting_hours":8})
 assert isclose(light["dli_mol_m2_day"],21.6) and light["automatic_actuator_commands"]==[]
 print("PASS daily light/photoperiod-related DLI integration")
 solar=post("/climate/photoperiod/v1",{"days":[{"day":"2026-12-22","sunrise_min":420,"sunset_min":1020}],"zone":"audit","station":"one","crop":"pepper"})
 assert solar
 print("PASS day/night and photosynthesis tool endpoint")
