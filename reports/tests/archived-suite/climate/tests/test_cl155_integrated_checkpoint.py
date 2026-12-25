"""Production integration of CL146–155 with explicit synthetic inputs."""
import copy
import json
import unittest
from unittest.mock import patch

from pydantic import ValidationError
from horticalc.climate.manual_entry import ManualClimateReading, analyze_manual
from horticalc.climate.private_expert.cross_model_reasoning import BASE,DYNAMIC,get
from horticalc.climate.private_expert.joint_decision import portfolio
from horticalc.climate.private_expert.conversation_intelligence import respond
from horticalc.climate.private_expert.crop_physiology import UNITS
from horticalc.climate.private_expert.physiology_input_bridge import prepare

def fixture():
    return dict(timestamp='2026-12-26T12:00:00+03:30', zone_id='QA',
        crop='pepper', period='day', cultivar='fixture cultivar', growth_stage='fruiting',
        air_temp_c=28,rh_percent=55,leaf_temp_c=28,ppfd_umol_m2_s=800,co2_ppm=700)

def leaf():
    bank={k:dict(value_25c=v,activation_energy_j_mol=0,model='arrhenius',
        reference='synthetic calibration fixture',valid_min_c=10,valid_max_c=50)
        for k,v in dict(vcmax=80,jmax=140,kc=400,ko=280,gamma_star=42,rd=1).items()}
    return dict(photosynthetic_pathway='C3',parameter_reference='synthetic calibration fixture',
        air_pressure_kpa=100,oxygen_mmol_mol=210,effective_quantum_yield=.25,
        electron_transport_curvature=.7,medlyn_g0=.02,medlyn_g1=4,
        boundary_conductance_water_mol_m2_s=1,boundary_conductance_co2_mol_m2_s=.7,
        root_water_potential_mpa=-.2,hydraulic_conductance_mmol_m2_s_mpa=4,
        stomatal_psi50_mpa=-1.5,stomatal_psi_slope_per_mpa=3,air_density_kg_m3=1.15,
        heat_transfer_resistance_s_m=80,absorbed_shortwave_w_m2=180,
        incident_longwave_w_m2=420,leaf_emissivity=.96,energy_storage_w_m2=0,
        leaf_solver_min_c=21,leaf_solver_max_c=40,energy_area_basis='one_sided_leaf',
        temperature_parameter_bank=bank)

def dynamic():
    return dict(parameter_reference='synthetic calibration fixture',vcmax25=80,jmax25=140,
        kc25=400,ko25=280,gamma25=42,rd25=1,ha_vcmax=0,ha_jmax=0,ha_kc=0,
        ha_ko=0,ha_gamma=0,ha_rd=0,oxygen=210,alpha=.25,theta=.7,g0=.02,g1=4,
        gs_max=.8,psi50_stomata=-1.5,psi_slope=3,tau_open_s=100,tau_close_s=80,
        leaf_area_m2_plant=.8,leaf_temp_min_c=22,leaf_temp_max_c=40,psi_min=-4,
        psi_max=0,ci_upper_ppm=1200,max_step_s=20,max_interval_s=1800,initial_gs=.2,
        hydraulic_k=[8,8,8],hydraulic_c=[100,100,100],heights_m=[.1,.5,1.0],initial_psi=[-.3,-.4,-.5])

def forcing(start=0):
    return dict(forcing_reference='synthetic forcing fixture',start_time_s=start,duration_s=20,
        air_temp_c=28,rh_percent=55,co2_ppm=700,ppfd=800,pressure_kpa=100,gbw=1,
        soil_psi_mpa=-.2,emissivity=.96,heat_transfer_w_m2_k=15,
        absorbed_shortwave_w_m2=180,incident_longwave_w_m2=420)

def run(data):
    result=analyze_manual(ManualClimateReading(**data))
    json.dumps(result,allow_nan=False)
    assert result['automatic_actuator_commands']==[]
    return result['scientific_report']

class Integrated(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report=run(dict(fixture(),leaf_coupling_inputs=leaf(),
            hydraulic_stomatal_inputs={'minimum_leaf_water_potential_mpa':-1.0},
            sensor_error_bounds={'air_temp_c':.2}))

    def test_energy(self):
        e=get(self.report,BASE+'.coupled_energy.solution')
        self.assertEqual(e['status'],'converged')
        self.assertTrue(e['numerical_validation']['valid'])
        self.assertGreater(e['physiology']['assimilation_umol_m2_s'],0)
        self.assertAlmostEqual(e['leaf_temp_c'],27.105,places=2)
    def test_pareto(self):
        r=self.report['joint_decision']['coupled_scenarios']
        self.assertEqual(r['status'],'conditional_comparison')
        self.assertTrue(r['hydraulic_limit_in_objectives'])
        self.assertGreaterEqual(len(r['options']),4)
        self.assertTrue(all(o['status']=='converged' for o in r['options']))
        x=portfolio([{'key':'worse','deviation_changes':{'loss':1}},{'key':'better','deviation_changes':{'loss':-1}}])
        self.assertEqual(x['front'],['better'])
        self.assertEqual(x['improves_without_tradeoff'],['better'])
    def test_uncertainty(self):
        s=self.report['physiology_uncertainty']['nonlinear_sensitivity']
        self.assertEqual(s['status'],'sampled_corners')
        self.assertEqual(s['successful_samples'],3)
        self.assertFalse(s['guaranteed_bounds'])
        lo,hi=s['ranges']['leaf_temp_c']
        self.assertLess(lo,hi)
    def test_leaf_holdout(self):
        e=get(self.report,BASE+'.coupled_energy.solution')
        measured={'leaf_temp_c':e['leaf_temp_c'],'assimilation_umol_m2_s':e['physiology']['assimilation_umol_m2_s']}
        samples=[dict(timestamp=f'2026-12-25T{10+i}:00:00+03:30',group=f'independent-{i}',
            air_temp_c=28,rh_percent=55,ppfd_umol_m2_s=800,co2_ppm=700,
            root_water_potential_mpa=-.2,absorbed_shortwave_w_m2=180,incident_longwave_w_m2=420,
            measured=measured.copy()) for i in range(3)]
        record=dict(reference='synthetic validation fixture',observation_origin='synthetic',crop='pepper',
            cultivar='fixture cultivar',growth_stage='fruiting',zone_id='QA',
            calibration_cutoff='2026-12-24T00:00:00+03:30',rmse_limits={k:.01 for k in measured},
            absolute_bias_limits={k:.01 for k in measured},samples=samples)
        d=dict(fixture(),leaf_coupling_inputs=leaf(),leaf_field_validation=record)
        r=run(d)
        self.assertEqual(r['leaf_field_validation']['status'],'holdout_passed')
        self.assertFalse(r['leaf_field_validation']['independent_field_certification'])
        record['samples'][0]['measured']['leaf_temp_c']+=2
        r=run(d)
        self.assertEqual(r['leaf_field_validation']['status'],'holdout_failed')
        self.assertTrue(r['scientific_trace']['joint_recommendation_blocked'])
    def test_trace_and_report(self):
        s=self.report['integrated_science_summary']
        self.assertEqual(s['model_status']['leaf_energy'],'converged')
        self.assertFalse(s['field_validated'])
        self.assertTrue(self.report['pdf_lines_fa'])
        self.assertEqual(s['automatic_actuator_commands'],[])
    def test_dynamic_projection(self):
        d=dict(fixture(),coupled_dynamic_parameters=dynamic(),coupled_dynamic_history=[forcing()],
            coupled_future_forcing=[forcing(20)])
        r=run(d)
        self.assertEqual(get(r,DYNAMIC)['status'],'converged')
        self.assertEqual(r['physiological_projection']['status'],'conditional_dynamic_projection')
        self.assertEqual(r['physiological_projection']['duration_s'],20)
        d['coupled_future_forcing']=[forcing(30)]
        self.assertEqual(run(d)['physiological_projection']['status'],'future_forcing_gap')
    def test_calibration_propagation(self):
        d=fixture(); l=leaf(); l['temperature_parameter_bank'].pop('vcmax')
        d['leaf_coupling_inputs']=l
        d['crop_calibration']=dict(crop='pepper',cultivar=d['cultivar'],growth_stage=d['growth_stage'],
            temperature_valid_min_c=10,temperature_valid_max_c=50,
            parameters={k:dict(value=v,unit=UNITS[k],reference='synthetic fixture only',origin='measured')
            for k,v in [('vcmax25',80),('ha_vcmax',0)]})
        p,a=prepare(ManualClimateReading(**d).model_dump())
        self.assertEqual(p['temperature_parameter_bank']['vcmax']['value_25c'],80)
        self.assertEqual(p['coupled_dynamic_parameters']['vcmax25'],80)
        self.assertFalse(a['conflicts'])
        d['crop_calibration']['cultivar']='other cultivar'
        p,a=prepare(ManualClimateReading(**d).model_dump())
        self.assertNotIn('vcmax',p['temperature_parameter_bank'])
        self.assertIn('crop_calibration_scope',a['conflicts'])
    def test_dialogue(self):
        r=respond('ارتباط فتوسنتز و تعرق و عدم قطعیت چیست؟',self.report)
        self.assertTrue(r['response']['answer_fa'])
        self.assertEqual(r['response']['actuator_commands'],[])
        self.assertTrue(r['response']['model_topics'])
        follow=respond('چرا؟',self.report,r['session'])
        self.assertEqual(follow['response']['actuator_commands'],[])
        self.assertTrue(follow['session']['previous_model_topics'])
    def test_advanced_contract(self):
        with self.assertRaises(ValidationError):
            ManualClimateReading(**fixture(),advanced_model_inputs={'air_temp_c':10})
        with self.assertRaises(ValidationError):
            ManualClimateReading(**fixture(),advanced_model_inputs={'unknown_parameter':2})
    def test_http_private_contract(self):
        from fastapi import FastAPI
        from fastapi.testclient import TestClient
        from api.climate.routes import router
        app=FastAPI();app.include_router(router)
        client=TestClient(app)
        with patch('api.climate.routes.load_day',return_value=[]):
            c=client.get('/climate/physiology-contract')
            self.assertEqual(c.status_code,200)
            self.assertIn('crop_calibration',c.json()['schema']['properties'])
            self.assertEqual(client.post('/climate/manual-reading',json=dict(fixture(),advanced_model_inputs={'unknown':1})).status_code,422)
            r=client.post('/climate/manual-reading',json=fixture())
            self.assertEqual(r.status_code,200)
            self.assertIn('integrated_science_summary',r.json()['scientific_report'])


def campaign(model='hydraulic_conductance', origin='synthetic', activate=False):
    from math import exp
    rows=[]
    for i in range(6):
        x=.2+.1*i
        row=dict(timestamp=f'2026-12-25T{10+i:02d}:00:00+03:30',group=f'group{i}',split='fit' if i<3 else 'holdout')
        if model=='hydraulic_conductance':
            row.update(root_water_potential_mpa=-.2,leaf_water_potential_mpa=-.2-x,transpiration_mmol_m2_s=4*x)
        else:
            row.update(lai=1+i*.2,incident_ppfd=800,transmitted_ppfd=800*exp(-.6*(1+i*.2)))
        rows.append(row)
    return dict(model=model,crop='pepper',cultivar='fixture cultivar',growth_stage='fruiting',
        zone_id='QA',measurement_reference='synthetic unit test only',observation_origin=origin,
        holdout_rmse_limit=.01,holdout_absolute_bias_limit=.01,apply_validated_parameter=activate,observations=rows)

class Calibration(unittest.TestCase):
    def test_fit_and_holdout(self):
        from horticalc.climate.private_expert.field_calibration import Campaign,calibrate
        for model,expected in [('hydraulic_conductance',4),('canopy_extinction',.6)]:
            r=calibrate(Campaign(**campaign(model)))
            self.assertAlmostEqual(r['parameter'],expected)
            self.assertTrue(r['holdout_passed'])
            self.assertFalse(r['eligible_for_explicit_application'])
            self.assertFalse(r['independent_field_certification'])
    def test_leakage_and_failure(self):
        from horticalc.climate.private_expert.field_calibration import Campaign,calibrate
        c=campaign();c['observations'][-1]['group']=c['observations'][0]['group']
        with self.assertRaises(ValidationError):Campaign(**c)
        c=campaign();c['observations'][-1]['transpiration_mmol_m2_s']=8
        self.assertFalse(calibrate(Campaign(**c))['holdout_passed'])
    def test_apply_requires_scope_and_origin(self):
        # Synthetic rows exercise the declared field input protocol, not actual field evidence.
        d=fixture();d['field_calibration_campaigns']=[campaign(activate=True)]
        p,a=prepare(ManualClimateReading(**d).model_dump())
        self.assertFalse(a['field_calibration'][0]['applied'])
        d['field_calibration_campaigns']=[campaign(origin='field',activate=True)]
        p,a=prepare(ManualClimateReading(**d).model_dump())
        self.assertTrue(a['field_calibration'][0]['applied'])
        self.assertAlmostEqual(p['hydraulic_conductance_mmol_m2_s_mpa'],4)
        d['zone_id']='wrong zone'
        p,a=prepare(ManualClimateReading(**d).model_dump())
        self.assertFalse(a['field_calibration'][0]['applied'])
    def test_report_and_dialogue(self):
        d=dict(fixture(),field_calibration_campaigns=[campaign()])
        r=run(d)
        self.assertEqual(r['field_calibration'][0]['status'],'holdout_passed')
        self.assertTrue(any('RMSE' in line for line in r['pdf_lines_fa']))
        s=respond('کالیبراسیون و اعتبارسنجی میدانی',r)['response']
        self.assertIn('RMSE',s['answer_fa'])
    def test_full_catalog(self):
        from horticalc.climate.private_expert.crop_physiology import analyze
        from horticalc.climate.reference_bank import reference_bank
        for crop in reference_bank()['crop_catalog']:
            r=analyze({'crop':crop})
            self.assertIsNotNone(r['profile'],crop)
            self.assertFalse(r['accepted'])
        self.assertIn('field_profiles',analyze({'crop':'field_springWheat'})['documented_crop_context'])
        self.assertIn('crop_consultation',analyze({'crop':'pepper'})['documented_crop_context'])

if __name__=='__main__':unittest.main(verbosity=2)
