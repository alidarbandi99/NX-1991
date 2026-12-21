"""Verify existing soil narrative on hypothetical samples, without changing its engine."""
from horticalc.soil.soil_interpreter import diagnose_manual

CASES=[(1.2,6.8,1.7,.15,35,320,('non_saline','adequate','adequate')),(8,8.2,.3,.03,10,100,('saline','low','low')),(3,7.5,2.5,.25,90,600,('saline','high','high')),(2.99,5.8,.4,.06,25,250,('non_saline','adequate','adequate'))]

def check_soil_case(ec,ph,oc,n,p,k,expected):
    data={'EC':(ec,'dS/m','saturated_paste_extract_25c'),'pH':(ph,'pH','saturated_paste_extract'),'OC':(oc,'%','walkley_black'),'N_total':(n,'%','kjeldahl'),'P':(p,'mg/kg_dry_soil','olsen'),'K':(k,'mg/kg_dry_soil','lab_reported_flame_photometry')}
    r=diagnose_manual({'profile':'iran_lab_general','lab_reference_profile':'royan_report_examples','measurements':{key:{'value':v,'unit':u,'method':m} for key,(v,u,m) in data.items()}})
    lab=r['laboratory_report']; rows={row['key']:row for row in lab['rows']}
    assert tuple(rows[k]['status'] for k in ('EC','P','K'))==expected
    assert lab['summary_fa'] and all(rows[k]['interpretation_fa'] for k in data)
    assert r['numeric_fertilizer_recommendation'] is None
    assert not any(row['toxicity_confirmed'] for row in rows.values())

def test_soil_general_narrative():
    for case in CASES: check_soil_case(*case)
