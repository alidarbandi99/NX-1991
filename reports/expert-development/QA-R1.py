"""Run only in disposable checkout. Preserve historical originals."""
import json, pathlib, shutil, subprocess, sys, os
root=pathlib.Path.cwd(); archive=root/'reports/tests/archived-suite'
assert not (root/'.git').exists(), 'Disposable checkout required'
for entry in json.loads((archive/'manifest.json').read_text())['files']:
    dest=root/entry['original']; source=root/entry['archived']
    if pathlib.Path(entry['original']).parts[0]=='tests' and source.is_file():
        dest.parent.mkdir(parents=True,exist_ok=True); shutil.copy2(source,dest)
for name,owner in [('test_water_narrative.py','water-lab'),('test_water_acid_estimate.py','targeted-recheck')]:
    shutil.copy2(archive/owner/'tests'/name,root/'tests'/name)
shutil.copy2(archive/'nutrition/scripts/prepare_lab_fixture.py',root/'scripts/prepare_lab_fixture.py')
for p in (root/'tests').glob('test_climate*.py'):
    s=p.read_text(); s=s.replace('horticalc.science_reference.climate_core.','horticalc.climate.')
    if p.name=='test_climate_module_layout.py':
        s=s.replace('src/horticalc/science_reference/climate_core','src/horticalc/climate').replace('horticalc.science_reference.climate_core','horticalc.climate')
        s=s.replace('SolarRequest(**payload, curve=', 'SolarRequest(**payload, crop="pepper", curve=').replace('**options, curve=', '**options, crop="pepper", curve=').replace('"reading": {"timestamp": f"{day}T{time}', '"reading": {"crop": "pepper", "timestamp": f"{day}T{time}').replace('"timestamp": (start + timedelta(minutes=15 * i)).isoformat(),','"crop": "pepper",\n                "timestamp": (start + timedelta(minutes=15 * i)).isoformat(),')
    p.write_text(s)
names='agrinest_yara_soil climate_advisory_constraints climate_cloud climate_dynamics climate_module_layout climate_planning climate_thermal plant_tissue soil_lab_analytics soil_report_en tissue_balance tissue_diagnosis water_lab water_lab_analytics water_royan water_narrative water_acid_estimate'.split()
env=dict(os.environ,PYTHONPATH=str(root/'src')+os.pathsep+str(root))
raise SystemExit(subprocess.call([sys.executable,'-m','pytest','-q','--tb=short','--junitxml=QA-RESULTS.xml',*[f'tests/test_{n}.py' for n in names]],env=env))
