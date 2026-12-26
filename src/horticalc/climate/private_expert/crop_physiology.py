"""Crop-specific physiological knowledge
and calibration provenance."""

from copy import deepcopy
from math import isfinite

REFERENCES = [
    "Farquhar et al. (1980), Planta 149:78-90.",
    "Medlyn et al. (2011), GCB 17:2134-2144.",
    "Jones (2014), Plants and Microclimate.",
    "Taiz et al., Plant Physiology and Development.",
    "Marcelis (1996), Journal of Experimental Botany 47:1281-1291.",
]

PROFILES = {
    "pepper":{
        "name_fa":"فلفل دلمه ای",
        "species":"Capsicum annuum",
        "pathway":"C3",
        "knowledge":[
            "بار میوه بر روابط منبع و مخزن کربن اثر دارد.",
            "دمای اندام زایشی ممکن است با دمای هوا متفاوت باشد.",
            "تعرق برگ و انتقال کلسیم به میوه معادل یکدیگر نیستند.",
            "رشد میوه و برگ برای منابع کربن و آب رقابت دارند.",
            "اختلال هیدرولیکی می تواند سرمایش تبخیری را محدود کند.",
            "تشخیص ریزش گل نیازمند بررسی دما، آب، نور و بار میوه است.",
        ],
        "observations":[
            "fruit_load","flower_temperature",
            "leaf_water_potential","leaf_age",
        ],
    },
    "tomato":{
        "name_fa":"گوجه فرنگی",
        "species":"Solanum lycopersicum",
        "pathway":"C3",
        "knowledge":[
            "بار خوشه بر تقاضای مواد فتوسنتزی اثر دارد.",
            "پاسخ فتوسنتزی برگ های جوان و پیر یکسان نیست.",
            "رطوبت و دمای اندام گل بر گرده افشانی اثر دارند.",
            "پوسیدگی گلگاه صرفاً نتیجه کمبود کلسیم کل گیاه نیست.",
            "برگ زدایی ساختار نوری و تبادل انرژی تاج پوشش را تغییر می دهد.",
            "رشد رویشی و زایشی تابع موازنه منبع و مخزن است.",
        ],
        "observations":[
            "truss_load","leaf_age",
            "fruit_growth","canopy_structure",
        ],
    },
    "cucumber":{
        "name_fa":"خیار",
        "species":"Cucumis sativus",
        "pathway":"C3",
        "knowledge":[
            "سطح برگ و معماری تاج پوشش بر جذب نور اثر دارند.",
            "تغییر سریع نور می تواند عدم تعادل موقت روزنه ایجاد کند.",
            "دمای پایین ریشه ممکن است جذب آب را محدود کند.",
            "پژمردگی الزاماً به معنی خشک بودن محیط ریشه نیست.",
            "بار میوه می تواند تقاضای کربن را تغییر دهد.",
            "مقاومت لایه مرزی به ابعاد برگ و جریان هوا وابسته است.",
        ],
        "observations":[
            "leaf_width","root_temperature",
            "fruit_load","stomatal_conductance",
        ],
    },
    "eggplant":{
        "name_fa":"بادمجان",
        "species":"Solanum melongena",
        "pathway":"C3",
        "knowledge":[
            "سازگاری حرارتی به رقم و تاریخچه اقلیم وابسته است.",
            "دمای بالای برگ الزاماً به معنی دمای بالای هوا نیست.",
            "هدایت روزنه ای به تامین آب و شرایط تابشی وابسته است.",
            "سطح و زاویه برگ توزیع نور در تاج پوشش را تغییر می دهند.",
            "بار میوه در تفسیر محدودیت کربن اهمیت دارد.",
            "تحمل گرما به معنی مصونیت از تنش هیدرولیکی نیست.",
        ],
        "observations":[
            "cultivar","leaf_angle",
            "fruit_load","thermal_history",
        ],
    },
    "lettuce":{
        "name_fa":"کاهو",
        "species":"Lactuca sativa",
        "pathway":"C3",
        "knowledge":[
            "برگ های داخلی ممکن است جریان هوای کمتری دریافت کنند.",
            "تعرق کل تاج پوشش نماینده تعرق برگ جوان نیست.",
            "رشد سریع برگ می تواند تقاضای موضعی کلسیم را افزایش دهد.",
            "سوختگی نوک برگ اختلالی چندعاملی است.",
            "دمای محیط ریشه بر جذب آب و تنفس ریشه اثر دارد.",
            "فتوسنتز خالص مثبت الزاماً کیفیت تجاری مطلوب ایجاد نمی کند.",
        ],
        "observations":[
            "inner_leaf_airflow","growth_rate",
            "root_temperature","canopy_density",
        ],
    },
}

# Stage and cultivar records are qualitative applicability metadata. They
# deliberately do not assign cultivar-specific kinetics without calibration.
PROFILES.update({
    "strawberry":{"name_fa":"توت فرنگی","species":"Fragaria × ananassa","pathway":"C3",
        "knowledge":["بار میوه و رشد طوقه بر تقاضای کربن اثر می گذارد.",
                     "دما و نور برگ با مرحله زایشی و رقم در تفسیر رشد مرتبط‌اند."],
        "observations":["fruit_count","crown_count","leaf_area","rootzone_temp_c"]},
    "blueberry":{"name_fa":"بلوبری","species":"Vaccinium spp.","pathway":"C3",
        "knowledge":["وضعیت ریشه و آب بستر بر پاسخ روزنه‌ای اثر دارد.",
                     "مرحله رشد میوه و برگ باید هنگام تفسیر موازنه کربن مشخص باشد."],
        "observations":["fruit_count","growth_stage","rootzone_vwc_percent","leaf_temp_c"]},
    "basil":{"name_fa":"ریحان","species":"Ocimum basilicum","pathway":"C3",
        "knowledge":["برداشت برگ سطح فتوسنتزی و تقاضای رشد مجدد را تغییر می دهد.",
                     "تراکم تاج، نور قابل دسترس برگ‌های پایین را تغییر می دهد."],
        "observations":["leaf_area_index","harvest_date","ppfd_umol_m2_s","leaf_temp_c"]},
    "spinach":{"name_fa":"اسفناج","species":"Spinacia oleracea","pathway":"C3",
        "knowledge":["رشد برگ و تغییر مرحله زایشی، تخصیص کربن را تغییر می دهد."],
        "observations":["growth_stage","leaf_area_index","rootzone_temp_c"]},
})
STAGE_MODELS = {
    "seedling": (("dynamic","hydraulic","energy"),("rootzone_temp_c","rootzone_vwc_percent","leaf_area_m2_plant")),
    "vegetative": (("canopy","dynamic","energy"),("leaf_area_index","ppfd_umol_m2_s","leaf_temp_c")),
    "flowering": (("energy","dynamic","hydraulic"),("leaf_temp_c","rootzone_temp_c","flower_temperature")),
    "fruiting": (("dynamic","canopy","hydraulic"),("fruit_count","leaf_area_index","co2_ppm")),
    "harvest": (("dynamic","canopy","energy"),("fruit_count","leaf_area_index","ppfd_umol_m2_s")),
}
STAGE_ALIASES = {"نشا":"seedling","جوانه":"seedling","رویشی":"vegetative",
                 "گلدهی":"flowering","گل دهی":"flowering","باردهی":"fruiting",
                 "زایشی":"fruiting","برداشت":"harvest"}

def applicability(data):
    crop = crop_id(data.get("crop"))
    stage = normalize(data.get("growth_stage"))
    stage = STAGE_ALIASES.get(stage,stage)
    preferences, measurements = STAGE_MODELS.get(stage,((),()))
    profile = PROFILES.get(crop)
    cultivar = data.get("cultivar")
    calibration = data.get("crop_calibration") or {}
    return {"crop":crop,"stage":stage or None,"cultivar":cultivar,
            "pathway":(profile or {}).get("pathway"),
            "preferred_models":list(preferences),
            "missing_measurements":[k for k in measurements if data.get(k) is None],
            "cultivar_scope":"explicit_calibration_requested" if cultivar and calibration else "unparameterized",
            "references":list(REFERENCES),
            "coefficient_transfer":False}


ALIASES = {
    "sweet_pepper":"pepper",
    "bell_pepper":"pepper",
    "فلفل":"pepper",
    "فلفل دلمه ای":"pepper",
    "گوجه":"tomato",
    "گوجه فرنگی":"tomato",
    "خیار":"cucumber",
    "بادمجان":"eggplant",
    "کاهو":"lettuce",
}

UNITS = {
    "gm":"mol_CO2/m2/s",
    "extinction_k":"dimensionless",
    "heat_scale":"dimensionless",
    "boundary_scale":"dimensionless",
    "conductivity_scale":"dimensionless",
    "memory_tau_s":"s",
    "damage_rate_s":"1/s",
    "repair_rate_s":"1/s",
    "light_threshold":"umol_photon/m2/s",
    "root_width_c":"degC",
    "root_optimum_c":"degC",
    "vegetative_demand":"g_C/plant/day",
    "fruit_demand":"g_C/fruit/day",
    "transport_g_c_day":"g_C/plant/day",
    "storage_g_c_day":"g_C/plant/day",
    "release_g_c_day":"g_C/plant/day",
    "capacity_g_c":"g_C/plant",
    "leaf_expansion_m2_g_c":"m2/g_C",
    "vcmax25":"umol_CO2/m2/s",
    "jmax25":"umol_electron/m2/s",
    "kc25":"umol/mol",
    "ko25":"mmol/mol",
    "gamma25":"umol/mol",
    "rd25":"umol_CO2/m2/s",
    "oxygen":"mmol/mol",
    "ha_vcmax":"J/mol",
    "ha_jmax":"J/mol",
    "ha_kc":"J/mol",
    "ha_ko":"J/mol",
    "ha_gamma":"J/mol",
    "ha_rd":"J/mol",
    "g0":"mol_H2O/m2/s",
    "g1":"sqrt(kPa)",
    "gs_max":"mol_H2O/m2/s",
    "tau_open_s":"s",
    "tau_close_s":"s",
    "psi50_stomata":"MPa",
    "psi_slope":"1/MPa",
    "leaf_area_m2_plant":"m2/plant",
    "hydraulic_k":"mmol/plant/s/MPa",
    "hydraulic_c":"mmol/plant/MPa",
    "heights_m":"m",
    "initial_psi":"MPa",
    "initial_gs":"mol_H2O/m2/s",
    "alpha":"mol_electron/mol_photon",
    "theta":"dimensionless",
    "tpu":"umol/m2/s",
    "memory_recovery_tau_s":"s",
    "xylem_psi50_mpa":"MPa",
    "xylem_slope_per_mpa":"1/MPa",
    "xylem_repair_tau_s":"s",
    "vegetative_growth_psi50_mpa":"MPa",
    "vegetative_growth_psi_slope_per_mpa":"1/MPa",
    "fruit_growth_psi50_mpa":"MPa",
    "fruit_growth_psi_slope_per_mpa":"1/MPa",
    "growth_carbon_yield":"g_C/g_C",
    "rootzone_volume_l_plant":"L/plant",
    "rootzone_field_capacity_percent":"percent_vol",
}

def normalize(x):
    return str(x or "").lower().strip().translate(
        str.maketrans("يك","یک")
    ).replace("\u200c"," ")

def crop_id(x):
    key = normalize(x)
    return ALIASES.get(key,key)

def finite(x):
    return (
        isinstance(x,(int,float))
        and not isinstance(x,bool)
        and isfinite(x)
    )

def valid_value(value):
    if finite(value):
        return True

    return (
        isinstance(value,(list,tuple))
        and len(value)==3
        and all(finite(v) for v in value)
    )

def analyze(data):
    crop = crop_id(data.get("crop"))

    profile = PROFILES.get(crop)
    # Reuse the versioned crop catalog, not fabricated biochemical defaults.
    from ..reference_bank import reference_bank
    bank=reference_bank()
    catalog={normalize(k):k for k in bank.get('crop_catalog',[])}
    canonical=catalog.get(crop)
    if profile is None and canonical:
        profile={"name_fa":canonical,"species":None,"pathway":None,
                 "knowledge":["مقادیر اختصاصی محصول فقط از مرجع مستند یا کالیبراسیون منطبق پذیرفته می‌شود."],
                 "observations":["cultivar","growth_stage","leaf_area","light","leaf_temperature"]}
    documented_ranges=bank.get('greenhouse_climate_profiles',{}).get(canonical)
    # All catalog entries reuse their already documented, independently sourced
    # climate, light, root and field guidance. A field Kc is not a biochemical Kc.
    context = {key:deepcopy(bank.get(key,{}).get(canonical)) for key in
        ('crop_dli','rootzone_temperature_profiles','crop_consultation','field_profiles')}
    context={key:value for key,value in context.items() if value is not None}
    if 'field_profiles' in context:
        context['field_crop_coefficient_reference']=deepcopy(bank.get('field_source'))
        context['field_crop_coefficient_semantics']='FAO crop evapotranspiration coefficient; not leaf biochemical Kc'
    if profile is not None and context.get('crop_consultation'):
        profile=deepcopy(profile)
        item=context['crop_consultation']
        profile['name_fa']=item.get('fa',profile['name_fa'])
        if item.get('advice_fa'):profile['knowledge'].append(item['advice_fa'])



    result = {
        "crop":crop,
        "profile":deepcopy(profile),
        "documented_climate_profile":deepcopy(documented_ranges),
        "documented_crop_context":context,
        "model_applicability":applicability(data),
        "status":"crop_unknown",
        "accepted":{},
        "rejected":[],
        "references":list(REFERENCES),
        "automatic_control":False,
    }

    if profile is None:
        return result
    if context.get("crop_consultation",{}).get("source"):
        result["references"].append(context["crop_consultation"]["source"])

    result["status"] = "knowledge_available"

    record = data.get("crop_calibration")

    if record is None:
        return result

    if not isinstance(record,dict):
        result["status"] = "invalid_calibration"
        return result

    if crop_id(record.get("crop"))!=crop:
        result["status"] = "crop_mismatch"
        return result

    # Do not silently transfer parameters
    # across cultivars or growth stages.
    for field in ("zone_id","station_id","cultivation_environment","rootzone_substrate"):
        if record.get(field) and normalize(data.get(field))!=normalize(record[field]):
            result["status"]="context_mismatch"
            result["mismatched_field"]=field
            return result
    for field in ("cultivar","growth_stage"):
        actual = normalize(data.get(field))
        calibrated = normalize(record.get(field))

        if not actual or not calibrated:
            result["status"] = "context_required"
            return result

        if actual!=calibrated:
            result["status"] = "context_mismatch"
            return result

    entries = record.get("parameters")

    if not isinstance(entries,dict):
        result["status"] = "invalid_parameters"
        return result

    from .field_calibration import PARAMETER_LIMITS
    for key,item in entries.items():
        reason = None

        if key not in UNITS:
            reason = "unknown_parameter"

        elif not isinstance(item,dict):
            reason = "invalid_record"

        elif not valid_value(item.get("value")):
            reason = "invalid_value"

        elif (key in ("hydraulic_k","hydraulic_c","heights_m","initial_psi")) != isinstance(item["value"],(list,tuple)):
            reason = "scalar_vector_mismatch"
        elif not isinstance(item["value"],(list,tuple)) and (
            key in ("vcmax25","jmax25","kc25","ko25","gamma25","oxygen","g0","gs_max","tau_open_s","tau_close_s","psi_slope","leaf_area_m2_plant") and item["value"]<=0
            or key in ("rd25","g1","tpu","ha_vcmax","ha_jmax","ha_kc","ha_ko","ha_gamma","ha_rd") and item["value"]<0
            or key in ("alpha","theta") and not 0<item["value"]<=1
            or key in ("psi50_stomata","xylem_psi50_mpa","vegetative_growth_psi50_mpa","fruit_growth_psi50_mpa") and item["value"]>=0
            or key in ("memory_recovery_tau_s","xylem_slope_per_mpa","xylem_repair_tau_s",
                       "vegetative_growth_psi_slope_per_mpa","fruit_growth_psi_slope_per_mpa",
                       "rootzone_volume_l_plant") and item["value"]<=0
            or key=="growth_carbon_yield" and not 0<item["value"]<=1
            or key=="rootzone_field_capacity_percent" and not 0<item["value"]<=100
        ):
            reason = "invalid_parameter_domain"
        elif key in PARAMETER_LIMITS and key not in (
            "vcmax25","jmax25","rd25","g0","g1","alpha","theta","ha_vcmax","ha_rd","ha_jmax",
            "tau_open_s","tau_close_s","psi50_stomata","psi_slope"
        ) and not PARAMETER_LIMITS[key][0]<=item["value"]<=PARAMETER_LIMITS[key][1]:
            reason = "outside_model_domain"
        elif item.get("unit")!=UNITS[key]:
            reason = "unit_mismatch"

        elif not str(item.get("reference") or "").strip():
            reason = "reference_required"

        elif item.get("origin") not in (
            "measured","fitted","published"
        ):
            reason = "origin_required"

        if reason:
            result["rejected"].append({
                "parameter":key,
                "reason":reason,
            })
            continue

        result["accepted"][key] = deepcopy(item)

        result["references"].append(
            item["reference"]
        )

    result["references"] = list(dict.fromkeys(
        result["references"]
    ))

    result["status"] = (
        "documented_parameters_available"
        if result["accepted"] else
        "no_accepted_parameters"
    )

    return result

def prepare(data,result):
    d = dict(data)

    original = data.get(
        "coupled_dynamic_parameters"
    )

    if original is not None and not isinstance(
        original,dict
    ):
        return d

    params = dict(original or {})

    if not result["accepted"]:
        return d

    sources = []
    conflicts = []

    for key,item in result["accepted"].items():
        value = item["value"]

        if params.get(key) is not None and params[key]!=value:
            conflicts.append(key)
            continue

        params[key] = deepcopy(value)
        sources.append(item["reference"])

    result["conflicts"] = conflicts

    # Existing explicit parameters take priority.
    # No undocumented overwriting.
    if sources:
        refs = [
            str(params.get("parameter_reference") or "")
        ] + sources

        params["parameter_reference"] = "; ".join(
            dict.fromkeys(r for r in refs if r)
        )

    record=data.get("crop_calibration") or {}
    lo,hi=record.get("temperature_valid_min_c"),record.get("temperature_valid_max_c")
    kinetic=set(result["accepted"]) & {"vcmax25","jmax25","kc25","ko25","gamma25","rd25","ha_vcmax","ha_jmax","ha_kc","ha_ko","ha_gamma","ha_rd"}
    if kinetic and finite(lo) and finite(hi):
        # Intersection only: never widen the domain of an explicit calibration.
        a,b=params.get("leaf_temp_min_c"),params.get("leaf_temp_max_c")
        low=max(lo,a) if finite(a) else lo
        high=min(hi,b) if finite(b) else hi
        if low>=high:
            conflicts.append("dynamic_temperature_calibration_domain")
            params["leaf_temp_min_c"],params["leaf_temp_max_c"]=hi,lo
        else:
            params["leaf_temp_min_c"],params["leaf_temp_max_c"]=low,high
    d["coupled_dynamic_parameters"] = params
    # Leaf solver uses the same documented kinetic parameters only at a declared
    # temperature scope, and only for exact matching crop/cultivar/stage.
    mapped={"oxygen_mmol_mol":"oxygen","effective_quantum_yield":"alpha",
            "electron_transport_curvature":"theta","medlyn_g0":"g0","medlyn_g1":"g1",
            "stomatal_psi50_mpa":"psi50_stomata","stomatal_psi_slope_per_mpa":"psi_slope"}
    accepted=result["accepted"]
    for target,key in mapped.items():
        if key in accepted:
            value=accepted[key]["value"]
            if d.get(target) is not None and d[target]!=value:
                conflicts.append(target)
            else:
                d[target]=deepcopy(value)
    record=data.get("crop_calibration") or {}
    lo,hi=record.get("temperature_valid_min_c"),record.get("temperature_valid_max_c")
    bank=dict(d.get("temperature_parameter_bank") or {})
    if finite(lo) and finite(hi) and -40<=lo<hi<=70:
        for name,val,energy in (("vcmax","vcmax25","ha_vcmax"),("jmax","jmax25","ha_jmax"),
             ("kc","kc25","ha_kc"),("ko","ko25","ha_ko"),("gamma_star","gamma25","ha_gamma"),("rd","rd25","ha_rd")):
            if val not in accepted or energy not in accepted:
                continue
            spec={"model":"arrhenius","value_25c":accepted[val]["value"],
                  "activation_energy_j_mol":accepted[energy]["value"],"valid_min_c":lo,"valid_max_c":hi,
                  "reference":accepted[val]["reference"]+"; "+accepted[energy]["reference"]}
            if name in bank:
                if any(bank[name].get(k)!=spec[k] for k in ("model","value_25c","activation_energy_j_mol","valid_min_c","valid_max_c")):
                    conflicts.append("temperature_parameter_bank."+name)
            else:
                bank[name]=spec
        if bank:
            d["temperature_parameter_bank"]=bank
    if profile_pathway(result)=="C3" and d.get("photosynthetic_pathway") is None:
        d["photosynthetic_pathway"]="C3"
    if d.get("parameter_reference") is None and sources:
        d["parameter_reference"]="; ".join(dict.fromkeys(sources))
    return d


def profile_pathway(result):
    return (result.get("profile") or {}).get("pathway")


def report_lines(result):
    profile = result.get("profile")

    if not profile:
        return []

    lines = [
        "فیزیولوژی اختصاصی محصول: "+
        profile["name_fa"],
        "گونه: "+(profile["species"] or "ثبت نشده"),
        "مسیر فتوسنتزی: "+(profile["pathway"] or "نیازمند تعیین"),
    ]

    lines.extend(profile["knowledge"])

    lines.append(
        "داده های تکمیلی پیشنهادی: "+
        ", ".join(profile["observations"])
    )

    lines.append(
        "وضعیت کالیبراسیون: "+result["status"]
    )

    lines.append(
        "تعداد پارامترهای مستند پذیرفته شده: "+
        str(len(result["accepted"]))
    )

    for key,item in result["accepted"].items():
        lines.append(
            f"{key}: {item['value']} "
            f"{item['unit']} | {item['origin']}"
        )

    for item in result["rejected"]:
        lines.append(
            "پارامتر رد شده: "+
            item["parameter"]+" | "+item["reason"]
        )

    if result.get("conflicts"):
        lines.append(
            "تعارض با پارامترهای صریح موجود: "+
            ", ".join(result["conflicts"])
        )

    lines.extend([
        "پذیرش مستندات به معنی اعتبارسنجی تجربی نیست.",
        "ضرایب رقم و مرحله رشد بدون شواهد منتقل نمی شوند.",
        "هدایت روزنه ای و آسیب آوند چوبی دو پاسخ متفاوت هستند.",
    ])

    return lines

def answer(question,result):
    q = normalize(question)

    terms = (
        "محصول","رقم","گونه","کالیبراسیون",
        "فلفل","گوجه","خیار","بادمجان",
        "کاهو","روبیسکو","بار میوه",
        "منبع و مخزن","vcmax","jmax",
        "تفاوت گیاه",
    )

    if not any(t in q for t in terms):
        return None

    lines = report_lines(result)

    return "\n".join(lines) if lines else None

# Screening scenarios only. Vcmax/Jmax are apparent values at 25 C, hence
# no extra gm resistance unless the caller supplies compatible kinetics.
PROFILES["strawberry"] = dict(name_fa="توت‌فرنگی",species="Fragaria × ananassa",
    pathway="C3",knowledge=["بار میوه و رشد رانر برای کربن رقابت دارند.",
    "در تاج کوتاه دمای نزدیک گل و رطوبت درون شاخ‌وبرگ بررسی شود."],
    observations=["fruit_load","runner_count","crown_temperature"])
ALIASES.update({"توت فرنگی":"strawberry","توت‌فرنگی":"strawberry"})
# Vc25, J25, g1, extinction, root optimum, fruit demand, light scale,
# potential vegetative carbon demand. Except where noted these are
# engineering priors, never accepted cultivar calibration.
PRIORS = {
    "tomato": (87.51,115,4,.65,23,.32,1100,2.1),
    "pepper": (75,132,4,.62,24,.25,1000,1.6),
    "eggplant": (82,145,4.2,.7,25,.45,1100,2.2),
    "cucumber": (95,165,4.5,.72,24,.65,1050,2.6),
    "strawberry": (58,105,3.8,.78,19,.07,800,.45),
    "lettuce": (60,108,4.3,.8,19,0,750,.7),
}
GENERIC = (70,125,4,.65,22,.15,950,1.)

def screening(data):
    crop = crop_id(data.get("crop"))
    stage = normalize(data.get("growth_stage"))
    age = data.get("plant_age_days")
    juvenile = stage in ("seedling","نشا","جوانه") or (not stage and age is not None and age<21)
    fruiting = stage in ("fruiting","باردهی","زایشی","harvest") or bool(data.get("fruit_count"))
    species = crop.removeprefix("field_")
    vc,jm,g1,k,root,fruit,threshold,veg = PRIORS.get(species,GENERIC)
    scale = .8 if juvenile else 1.
    params = dict(vcmax25=vc*scale,jmax25=jm*scale,rd25=1.2,kc25=404.9,ko25=278.4,
        gamma25=42.75,ha_vcmax=65330,ha_jmax=43540,ha_kc=79430,ha_ko=36380,
        ha_gamma=37830,ha_rd=46390,oxygen=210,alpha=.24,theta=.7,g0=.02,g1=g1,
        gs_max=.8,psi50_stomata=-1.5,psi_slope=3,tau_open_s=180,tau_close_s=120,
        leaf_area_m2_plant=data.get("leaf_area_m2_plant") or (.12 if juvenile else .8),
        leaf_temp_min_c=5,leaf_temp_max_c=45,psi_min=-6,psi_max=0,ci_upper_ppm=12000,
        max_step_s=60,max_interval_s=1800,initial_gs=.18,hydraulic_k=[8.]*3,
        hydraulic_c=[100.]*3,heights_m=[.05,.25,.5],initial_psi=[-.25,-.35,-.45],
        memory_tau_s=3600,damage_rate_s=.0001,repair_rate_s=.0002,light_threshold=threshold,
        extinction_k=k,root_width_c=16,root_optimum_c=root,vegetative_demand=veg*scale,
        fruit_demand=fruit if fruiting else 0,storage_g_c_day=1,release_g_c_day=.8,
        capacity_g_c=4,leaf_expansion_m2_g_c=.015 if fruiting else .035,
        parameter_reference="conditional C3 simulation priors")
    sources = {key:"estimated_crop" if species in PRIORS and key in
        ("vcmax25","jmax25","g1","extinction_k","root_optimum_c","fruit_demand",
         "vegetative_demand","light_threshold") else "generic_scenario" for key in params}
    if crop=="tomato" and not juvenile:
        sources["vcmax25"]=sources["jmax25"]="https://www.ksbec.org/articles/xml/x4ky/ Table 3"
    for key,value in (data.get("coupled_dynamic_parameters") or {}).items():
        if value is not None:
            params[key]=value
            sources[key]="supplied_or_matched_calibration"
    c3 = species in PRIORS or species in {
        "springwheat","winterwheat","frozenwheat","sugarbeet","beet","pumpkin","watermelon","melon",
        "cantaloupe","zucchini","broccoli","brussels","cabbage","carrot","cauliflower","celery","garlic",
        "onion","scallion","spinach","radish","potato","sweetpotato","turnip","parsnip","greenbean","bean",
        "chickpea","faba","peanut","lentil","peas","soy","mint","artichoke","flax","sesame","castor",
        "barley","oats","rice","basil","rose","arugula","beans","kale","parsley","arabidopsis","banana",
        "raspberry","blueberry","blackberry","coriander","okra","cannabis"}
    return dict(crop=crop,c3_eligible=c3,stage=stage,cultivar=data.get("cultivar"),age_days=age,
                params=params,sources=sources,estimated=True,field_validated=False)

