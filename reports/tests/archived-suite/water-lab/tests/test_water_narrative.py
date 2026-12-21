"""Real and deliberately synthetic irrigation samples exercise one common narrative."""
import math
from horticalc.water_lab import interpret_water_sample
from horticalc.water_lab.analytics import load_molar_masses
from horticalc.water_lab.narrative import LABELS, number

ION_KEYS = ('HCO3', 'Cl', 'SO4', 'Ca', 'Mg', 'Na')
REAL = [(0.77, 7.58, (2.4,1.5,4.3,2.4,1.3,4.4)), (1.05,7.15,(3.9,2.2,4.8,4.3,2.2,4.3)), (0.71,7.8,(2.4,1.8,3.3,0.7,0.4,6.4))]
SYNTHETIC = [(0.3,6.8,(0.8,0.7,1.1,1.4,0.9,0.3)), (3.5,8.5,(6,7,16,2,1,13)), (0.2,5.7,(0,0.2,0.4,0.5,0.4,2)), (3,7.5,(1.5,2,5,1,1,3)), (1.4,7.9,(4.5,6,15,10,5,9))]

def check_water_case(ec,ph,vals):
    ions=dict(zip(ION_KEYS,vals,strict=True)); data={'ECw':ec,'pH':ph,**ions}
    r=interpret_water_sample(data,'surface',load_molar_masses(),dict.fromkeys(ions,'meq/L'))
    lab=r['laboratory_report']; n=lab['narrative_fa']; sections={x['key']:x['text'] for x in n['sections']}
    assert len(sections)==9
    for row in lab['rows']:
        text=sections[row['key']]
        assert number(row['value']) in text and LABELS[row['status']] in text
        assert 'حدود مرجع' in text and LABELS[row['status']] in n['summary']
        for band in row['bands']:
            if band['max'] is not None: assert number(band['max']) in text
    assert math.isclose(r['analytics']['sar'],ions['Na']/math.sqrt((ions['Ca']+ions['Mg'])/2))
    assert 'یون‌های گزارش‌نشده' in sections['balance']
    assert all(word not in n['summary'] for word in ('شاید','احتمالاً','به نظر می‌رسد'))
    assert 'فائو' in sections['ECw']
    assert 'کلسیم برابر' in sections['Ca_Mg'] and 'منیزیم برابر' in sections['Ca_Mg']


def test_general_water_narrative():
    for case in REAL+SYNTHETIC: check_water_case(*case)

def test_sparse_and_hydroponic_have_no_invented_ratings():
    r=interpret_water_sample({'pH':7.9,'Na':'<0.2'},'drip',load_molar_masses())
    n=r['laboratory_report']['narrative_fa']
    assert [x['key'] for x in n['sections']]==['pH']
    assert 'سدیم' not in n['summary'] and 'SAR' not in n['summary']
    assert interpret_water_sample({'pH':5.8,'ECw':0.5},'hydroponic',load_molar_masses())['laboratory_report']['rows']==[]
