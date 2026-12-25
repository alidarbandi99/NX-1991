"""Focused synthetic production contract regression; not field calibration."""
import json
import math
import unittest
from copy import deepcopy
from pydantic import ValidationError
from horticalc.climate.manual_entry import ManualClimateReading, analyze_manual
from horticalc.climate.private_expert.evidence_network import analyze, W, C, P, LAI
from horticalc.climate.private_expert.cross_model_reasoning import analyze as cross

def fixture():
    return dict(timestamp='2026-12-26T12:00:00+03:30', zone_id='QA',
        air_temp_c=28,rh_percent=50,leaf_temp_c=28,ppfd_umol_m2_s=800,
        plant_morphology=dict(plants_per_m2=3,measured_leaf_area_m2_per_plant=.8,fruits_per_plant=8),
        hydraulic_stomatal_inputs=dict(atmospheric_pressure_kpa=100,
            stomatal_water_conductance_mol_m2_s=.3,boundary_water_conductance_mol_m2_s=1,
            hydraulic_conductance_mmol_m2_s_mpa=2,root_water_potential_mpa=-.2,
            leaf_water_potential_mpa=-.7,net_assimilation_umol_m2_s=15),
        canopy_light_inputs=dict(extinction_coefficient=.6,extinction_reference='synthetic fixture only',
            photosynthesis_reference='synthetic fixture only',photosynthesis_parameters=dict(amax=20,alpha=.05,theta=.7,rd=1)),
        canopy_carbon_inputs=dict(history_scope='complete_local_day',history_local_date='2026-12-25',
            history_reference='synthetic fixture only',day_length_seconds=86400,maximum_gap_seconds=3600,
            daily_light_history=[dict(elapsed_seconds=i*3600,ppfd_umol_m2_s=800 if 6<=i<=18 else 0) for i in range(25)],
            demand_reference='synthetic fixture only',additional_cost_excludes_leaf_respiration=True,
            fruit_dry_growth_g_per_fruit_day=2,fruit_carbon_fraction=.45,
            vegetative_dry_growth_g_per_plant_day=2,vegetative_carbon_fraction=.45,additional_carbon_cost_g_m2_day=1))
def run(data):
    r=analyze_manual(ManualClimateReading(**data))
    json.dumps(r,allow_nan=False)
    assert r['automatic_actuator_commands']==[]
    return r['scientific_report']
def seed(v,u): return dict(value=v,unit=u)

class Integration(unittest.TestCase):
    def test_complete_real_production_path(self):
        r=run(fixture()); x=r['cross_model_reasoning']
        self.assertTrue(x['joint_evidence_consistent'])
        self.assertTrue(all(x['readiness'].values()))
        e=x['network']['evidence']
        self.assertAlmostEqual(e['morphology_lai']['value'],2.4)
        self.assertAlmostEqual(e['canopy_lai']['value'],2.4)
        self.assertAlmostEqual(e['capacity_lai']['value'],2.4)
        self.assertAlmostEqual(e['light_residual']['value'],0)
        self.assertAlmostEqual(e['fruit_load_per_leaf_area']['value'],10)
        self.assertAlmostEqual(e['derived_water_deficit']['value'],3.361458112302225)
        self.assertAlmostEqual(e['carbon_demand']['value'],25.3)
        self.assertAlmostEqual(e['reconstructed_carbon_balance']['value'],
                               e['carbon_supply']['value']-25.3)
        self.assertEqual(e['carbon_balance']['history_local_date'],'2026-12-25')
        self.assertEqual(e['transpiration']['time_basis'],'instantaneous_snapshot')
        self.assertFalse(r['joint_decision']['blocked'])
        self.assertTrue(any('تاریخ بودجه کربن' in line for line in r['pdf_lines_fa']))
    def test_measured_leaf_wins(self):
        d=fixture(); d['plant_morphology'].update(leaves_per_plant=9,mean_leaf_area_cm2=100)
        e=run(d)['cross_model_reasoning']['network']['evidence']
        self.assertAlmostEqual(e['canopy_lai']['value'],2.4)
        self.assertAlmostEqual(e['capacity_lai']['value'],2.4)
    def test_no_carbon_history(self):
        d=fixture(); d.pop('canopy_carbon_inputs')
        x=run(d)['cross_model_reasoning']
        self.assertFalse(x['readiness']['carbon'])
        self.assertNotIn('carbon_shortfall',x['network']['evidence'])
    def test_no_light_calibration(self):
        d=fixture(); d['canopy_light_inputs'].pop('photosynthesis_parameters')
        x=run(d)['cross_model_reasoning']
        self.assertFalse(x['readiness']['carbon'])
        self.assertTrue(x['readiness']['light'])
        self.assertNotIn('canopy_assimilation',x['network']['evidence'])
    def test_current_day_rejected(self):
        d=fixture(); d['canopy_carbon_inputs']['history_local_date']='2026-12-26'
        with self.assertRaises(ValidationError): ManualClimateReading(**d)
    def test_missing_provenance(self):
        d=fixture(); d['canopy_light_inputs'].pop('extinction_reference')
        with self.assertRaises(ValidationError): ManualClimateReading(**d)
    def test_missing_history_endpoint(self):
        d=fixture(); d['canopy_carbon_inputs']['daily_light_history'].pop()
        with self.assertRaises(ValidationError): ManualClimateReading(**d)
    def test_gap(self):
        d=fixture(); d['canopy_carbon_inputs']['daily_light_history'].pop(8)
        with self.assertRaises(ValidationError): ManualClimateReading(**d)
    def test_invalid_coefficient(self):
        d=fixture(); d['canopy_light_inputs']['extinction_coefficient']=True
        with self.assertRaises(ValidationError): ManualClimateReading(**d)
    def test_zero_light(self):
        d=fixture(); d['ppfd_umol_m2_s']=0
        e=run(d)['cross_model_reasoning']['network']['evidence']
        self.assertEqual(e['light_residual']['value'],0)
        self.assertNotIn('light_intercepted_fraction',e)
    def test_conflicting_carbon_light_and_lai(self):
        r=analyze(dict(carbon_supply=seed(2,C),carbon_demand=seed(3,C),carbon_balance=seed(0,C),
            incident_light=seed(10,P),transmitted_light=seed(4,P),intercepted_light=seed(5,P),
            morphology_lai=seed(2,LAI),canopy_lai=seed(3,LAI)))
        self.assertEqual(len(r['conflicts_fa']),3)
    def test_invalid_seed_and_units(self):
        x=analyze(dict(supply=seed(float('nan'),W),transpiration=seed(3,W),carbon_supply=seed(1,W),carbon_demand=seed(2,C)))
        self.assertIn('supply',x['rejected_seeds'])
        self.assertNotIn('water_residual',x['evidence'])
        self.assertNotIn('reconstructed_carbon_balance',x['evidence'])
    def test_no_double_count_leaf_respiration(self):
        d=fixture(); d['canopy_carbon_inputs']['additional_cost_excludes_leaf_respiration']=False
        x=run(d)['cross_model_reasoning']
        self.assertFalse(x['readiness']['carbon'])
    def test_missing_optional_data(self):
        r=run(dict(timestamp='2026-12-26T12:00:00+03:30',zone_id='QA',air_temp_c=25,rh_percent=100))
        self.assertFalse(r['cross_model_reasoning']['joint_evidence_consistent'])
        self.assertTrue(r['joint_decision']['blocked'])

if __name__=='__main__': unittest.main(verbosity=2)
