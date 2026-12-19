import os
from fastapi.testclient import TestClient
from api.app import app
from horticalc.activation import configure_activation_token
configure_activation_token("local-verification-only")
results=[]
def check(name, f):
 try: f(); results.append((name, True)); print("PASS",name)
 except Exception as e: results.append((name,False)); print("FAIL",name,repr(e))
path="/stock-solutions/industrial-runtime/injection-rehearsal"
acid="/stock-solutions/acid-feedback/trace"
with TestClient(app,base_url="http://localhost",raise_server_exceptions=False) as c:
 def denied():
  assert c.post(path,json={"steps":[{"setpoints":{"A":10}}]}).status_code==403
 check("Unauthenticated rehearsal rejected",denied)
 c.get("/?session=local-verification-only")
 def call(p,payload,status):
  r=c.post(p,json=payload); assert r.status_code==status,(r.status_code,r.text); return r.json()
 def execute(channels,steps):
  response=call(path,{"steps":[{"setpoints":s} for s in steps]},200)
  assert response["mode"]=="simulation" and response["physical_actuation"] is False and response["stopped"] is True
  assert response["channels"]==sorted(channels)
  assert len(response["receipts"])==len(steps)+1
  for i,(r,s) in enumerate(zip(response["receipts"],steps+[{k:0 for k in channels}]),1):
   assert r["sequence"]==i and r["acknowledged"] is True and r["setpoints"]==s
   assert r["readback_registers"]==[round(s[k]/.01) for k in sorted(channels)]
 check("Direct injection rehearsal",lambda:execute(["direct"],[{"direct":27.25}]))
 check("A/B injection rehearsal",lambda:execute(["A","B"],[{"A":10,"B":85},{"A":50,"B":0}]))
 channels=list("ABCDEFGHIJKL")
 check("12 separate tanks, all independent, three sequential steps",lambda:execute(channels,[{k:(i+1)*j for i,k in enumerate(channels)} for j in [1,2,3]]))
 for channel in channels:
  check("Single tank "+channel,lambda channel=channel:execute([channel],[{channel:51}]))
 for label, p in [("negative",{"A":-1}),("over 100",{"A":101}),("invalid channel",{"M":1}),("mixed direct/tank",{"direct":1,"A":2}),("boolean",{"A":True}),("numeric string",{"A":"25"}),("empty",{})]:
  check("Reject "+label,lambda p=p:call(path,{"steps":[{"setpoints":p}]},422))
 check("Reject channel changes across steps",lambda:call(path,{"steps":[{"setpoints":{"A":10}},{"setpoints":{"B":10}}]},422))
 check("Reject explicit hardware flag",lambda:call(path,{"steps":[{"setpoints":{"A":10}}],"hardware_command":True},422))
 def crossorigin():
  assert c.post(path,headers={"Origin":"http://example.invalid"},json={"steps":[{"setpoints":{"A":10}}]}).status_code==403
 check("Reject cross-origin rehearsal",crossorigin)
 base={"session_id":"case","target_ph":6,"max_gap_s":3,"hardware_command":False}
 def trace(steps,stopped=False,reason=None,requested=False):
  out=call(acid,{**base,"steps":[{"elapsed_s":a,"ph":b,"communication_ok":cc} for a,b,cc in steps],"stop_requested":requested},200)["session_trace"]
  assert out["hardware_command"] is False and out["execution_authorized"] is False and out["calibration_verified"] is False
  assert out["stop_latched"] is stopped and out["rows"][-1]["stop_reason"]==reason
  assert out["processed_count"]+out["unprocessed_count"]==len(steps)
  for row in out["rows"]: assert row["ph_error"]==row["ph"]-base["target_ph"]
 check("Acid valid observations",lambda:trace([(0,7,True),(2,6,True)]))
 check("Acid communication failure latches",lambda:trace([(0,7,True),(2,6,False),(3,6,True)],True,"communication_lost"))
 check("Acid stale interval latches",lambda:trace([(0,7,True),(4,6,True)],True,"invalid_sample_interval"))
 check("Acid duplicate interval latches",lambda:trace([(0,7,True),(0,6,True)],True,"invalid_sample_interval"))
 check("Acid manual stop latches",lambda:trace([(0,7,True)],True,requested=True))
 check("Acid rejects hardware command",lambda:call(acid,{**base,"hardware_command":True,"steps":[{"elapsed_s":0,"ph":7,"communication_ok":True}]},422))
 check("Acid rejects old incompatible receipt schema",lambda:call(acid,{"session_trace":{"initial":{},"steps":[]}},422))
print("RESULT",sum(v for _,v in results),"/",len(results)); assert all(v for _,v in results)
