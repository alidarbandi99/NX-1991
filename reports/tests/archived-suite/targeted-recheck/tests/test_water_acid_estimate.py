def test_water_acid_volume(api_client):
    path="/stock-solutions/plan/irrigation-estimate"
    p=dict(water={"mg_per_l":{"HCO3":150,"Ca":50}},liters=100000,measured_ph=7.5,alkalinity_mg_l_as_caco3=125,
       acid=dict(chemical="H2SO4",target_ph=5.8,concentration_wt_percent=98,density_g_ml=1.84,
       water_temperature_c=22,water_temperature_source="approximate"))
    response=api_client.post(path,json=p)
    assert response.status_code==200,response.text[:350]
    r=response.json()
    assert r['status']=='estimated',r
    assert r['estimated_product_liters']>0 and not r['hardware_command']
    small=api_client.post(path,json={**p,'liters':1000}).json()
    assert abs(r['estimated_product_liters']-small['estimated_product_liters']*100)<1e-8
    for key in ['density_g_ml','concentration_wt_percent','water_temperature_c']:
        assert api_client.post(path,json={**p,"acid":{**p["acid"],key:None}}).status_code==422
