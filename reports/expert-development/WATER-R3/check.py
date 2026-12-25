import json
from horticalc.water_lab import interpret_water_sample
from horticalc.water_lab.analytics import load_molar_masses
base=dict(ECw=3.5,pH=8.5,Cl=300,B=4,Na=300,Ca=40,Mg=12,HCO3=366,CO3=0)
for i,(d,expected) in enumerate([({},True),({'B':0.1},False),({'Cl':1},False)],1):
 r=interpret_water_sample(base|d,'surface',load_molar_masses());s=r['laboratory_report']['narrative_fa']['summary'];assert ('محدودیت هم‌زمان بور و کلراید' in s)==expected;print(json.dumps(r,ensure_ascii=False));print('PASS',i)
for ec,ph,ions in [(0.77,7.58,(2.4,1.5,4.3,2.4,1.3,4.4)),(1.05,7.15,(3.9,2.2,4.8,4.3,2.2,4.3)),(0.71,7.8,(2.4,1.8,3.3,.7,.4,6.4))]:
 keys=('HCO3','Cl','SO4','Ca','Mg','Na');r=interpret_water_sample(dict(ECw=ec,pH=ph,**dict(zip(keys,ions))),'surface',load_molar_masses(),dict.fromkeys(keys,'meq/L'));print('ARCHIVED ROYAN FIXTURE',json.dumps(r,ensure_ascii=False))
