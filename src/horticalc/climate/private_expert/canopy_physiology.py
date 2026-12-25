"""Multilayer sunlit-shaded canopy physiology.

Private climate expert subsystem.
One-dimensional horizontally homogeneous canopy.
Explicit optical and physiological parameters.
No fabricated crop calibration.
"""

from math import exp, expm1, isfinite

MW = 0.01801528
MC = 12.011

REFERENCES = [
    "Monsi and Saeki (2005). Annals of Botany 95:549-567. DOI:10.1093/aob/mci052",
    "de Pury and Farquhar (1997). Plant Cell and Environment 20:537-557.",
    "Campbell and Norman (1998). An Introduction to Environmental Biophysics.",
    "Farquhar et al. (1980). DOI:10.1007/BF00386231",
    "Stanghellini (1987). Transpiration of greenhouse crops.",
]

def num(x):
    return (
        isinstance(x,(int,float))
        and not isinstance(x,bool)
        and isfinite(x)
    )

def mean_sunlit_fraction(k,l0,l1):
    dl = l1-l0

    if dl<=0 or k<=0:
        return None

    return (
        exp(-k*l0)
        *(-expm1(-k*dl))
        /(k*dl)
    )

def absorbed_flux(i,k,l0,l1):
    return (
        i*exp(-k*l0)
        *(-expm1(-k*(l1-l0)))
    )

def optical_layers(data):
    fields = (
        "leaf_area_index",
        "canopy_ground_area_m2",
        "direct_ppfd_horizontal",
        "diffuse_ppfd_horizontal",
        "direct_extinction_coefficient",
        "diffuse_extinction_coefficient",
        "leaf_par_absorptance",
    )

    missing = [
        k for k in fields
        if not num(data.get(k))
    ]

    if missing:
        return {
            "status":"insufficient_data",
            "missing":missing
        }

    if not data.get("canopy_optical_reference"):
        return {
            "status":"optical_provenance_required"
        }

    lai = data["leaf_area_index"]
    area = data["canopy_ground_area_m2"]
    ib = data["direct_ppfd_horizontal"]
    idf = data["diffuse_ppfd_horizontal"]
    kb = data["direct_extinction_coefficient"]
    kd = data["diffuse_extinction_coefficient"]
    absorptance = data["leaf_par_absorptance"]
    n = data.get("canopy_layer_count",6)

    if not (
        0<lai<=20 and area>0
        and ib>=0 and idf>=0
        and kb>0 and kd>0
        and 0<absorptance<=1
        and isinstance(n,int)
        and not isinstance(n,bool)
        and 1<=n<=16
    ):
        return {"status":"invalid_optical_inputs"}

    layers = []
    dl = lai/n

    for j in range(n):
        l0 = j*dl
        l1 = (j+1)*dl

        fs = mean_sunlit_fraction(
            kb,l0,l1
        )

        sun_area = area*dl*fs
        shade_area = area*dl*(1-fs)

        beam = absorbed_flux(
            ib,kb,l0,l1
        )

        diffuse = absorbed_flux(
            idf,kd,l0,l1
        )

        diffuse_leaf = diffuse/dl

        direct_sunlit = (
            beam/(dl*fs)
            if fs>0 else 0
        )

        sun_incident = (
            diffuse_leaf+direct_sunlit
        )

        shade_incident = diffuse_leaf

        layers.append({
            "layer":j+1,
            "lai_top":l0,
            "lai_bottom":l1,
            "layer_lai":dl,
            "sunlit_fraction":fs,
            "sunlit_leaf_area_m2":sun_area,
            "shaded_leaf_area_m2":shade_area,
            "sunlit_incident_ppfd":
                sun_incident,
            "shaded_incident_ppfd":
                shade_incident,
            "sunlit_absorbed_ppfd":
                sun_incident*absorptance,
            "shaded_absorbed_ppfd":
                shade_incident*absorptance,
            "intercepted_direct_ground":
                beam,
            "intercepted_diffuse_ground":
                diffuse,
        })

    transmitted = (
        ib*exp(-kb*lai)
        +idf*exp(-kd*lai)
    )

    intercepted = sum(
        x["intercepted_direct_ground"]
        +x["intercepted_diffuse_ground"]
        for x in layers
    )

    residual = (
        ib+idf-transmitted-intercepted
    )

    return {
        "status":"converged",
        "scope":"one_dimensional_canopy",
        "ground_area_m2":area,
        "total_leaf_area_m2":lai*area,
        "lai":lai,
        "layers":layers,
        "incident_ppfd_ground":ib+idf,
        "transmitted_ppfd_ground":transmitted,
        "intercepted_ppfd_ground":intercepted,
        "absorbed_ppfd_ground":
            intercepted*absorptance,
        "unresolved_scattering_ground":
            intercepted*(1-absorptance),
        "optical_residual":residual,
        "reference":
            data["canopy_optical_reference"],
    }

def group_parameters(data,layer,group):
    """Apply explicit measured layer profiles."""

    profiles = data.get(
        "canopy_layer_parameters"
    )

    if not isinstance(profiles,list):
        return None

    if len(profiles)!=data.get(
        "canopy_layer_count",6
    ):
        return None

    profile = profiles[layer["layer"]-1]

    if not isinstance(profile,dict):
        return None

    common = profile.get("common",{})
    specific = profile.get(group,{})

    if not (
        isinstance(common,dict)
        and isinstance(specific,dict)
    ):
        return None

    allowed = {
        "leaf_temp_c",
        "air_temp_c",
        "rh_percent",
        "co2_ppm",
        "vcmax_at_leaf_temp_umol_m2_s",
        "jmax_at_leaf_temp_umol_m2_s",
        "kc_at_leaf_temp_umol_mol",
        "ko_at_leaf_temp_mmol_mol",
        "gamma_star_at_leaf_temp_umol_mol",
        "rd_at_leaf_temp_umol_m2_s",
        "tpu_at_leaf_temp_umol_m2_s",
        "effective_quantum_yield",
        "electron_transport_curvature",
        "medlyn_g0",
        "medlyn_g1",
        "boundary_conductance_water_mol_m2_s",
        "boundary_conductance_co2_mol_m2_s",
        "root_water_potential_mpa",
        "hydraulic_conductance_mmol_m2_s_mpa",
        "stomatal_psi50_mpa",
        "stomatal_psi_slope_per_mpa",
        "parameter_reference",
    }

    if not set(common)<=allowed:
        return None

    if not set(specific)<=allowed:
        return None

    merged = {
        **data,
        **common,
        **specific,
    }

    # The quantum yield and PPFD convention
    # must match the existing FvCB parameters.
    basis = data.get(
        "photosynthesis_ppfd_basis"
    )

    if basis=="incident":
        ppfd = layer[
            group+"_incident_ppfd"
        ]

    elif basis=="absorbed":
        ppfd = layer[
            group+"_absorbed_ppfd"
        ]

    else:
        return None

    merged["ppfd_umol_m2_s"] = ppfd

    return merged

def solve_canopy(data):
    from .coupled_physiology import solve

    optical = optical_layers(data)

    if optical["status"]!="converged":
        return optical

    if data.get(
        "photosynthetic_pathway"
    )!="C3":
        return {
            "status":"C3_scope_required",
            "optical":optical,
        }

    if not data.get(
        "canopy_profile_reference"
    ):
        return {
            "status":"profile_provenance_required",
            "optical":optical,
        }

    if data.get(
        "photosynthesis_ppfd_basis"
    ) not in ("incident","absorbed"):
        return {
            "status":"ppfd_basis_required",
            "optical":optical,
        }

    groups = []
    flux_layers = []
    failures = []

    carbon = 0.0
    water = 0.0
    valid_area = 0.0
    gs_integral = 0.0

    for layer in optical["layers"]:
        for group in ("sunlit","shaded"):

            area = layer[
                group+"_leaf_area_m2"
            ]

            if area<=0:
                continue

            params = group_parameters(
                data,layer,group
            )

            if params is None:
                failures.append({
                    "layer":layer["layer"],
                    "group":group,
                    "status":"profile_missing_or_invalid",
                })
                continue

            # Avoid recursive canopy analysis.
            result = solve(params)

            item = {
                "layer":layer["layer"],
                "group":group,
                "leaf_area_m2":area,
                "incident_ppfd":
                    layer[group+"_incident_ppfd"],
                "absorbed_ppfd":
                    layer[group+"_absorbed_ppfd"],
                "physiology":result,
            }

            groups.append(item)

            if result.get("status")!="converged":
                failures.append({
                    "layer":layer["layer"],
                    "group":group,
                    "status":result.get("status"),
                    "missing":result.get("missing",[]),
                })
                continue

            a = result[
                "assimilation_umol_m2_s"
            ]

            e = result[
                "transpiration_mmol_m2_s"
            ]

            gs = result[
                "gs_water_mol_m2_s"
            ]

            carbon += a*area
            water += e*area
            gs_integral += gs*area
            valid_area += area

            flux_layers.append({
                "leaf_area_m2":area,
                "net_assimilation_umol_m2_s":a,
                "transpiration_mmol_m2_s":e,
            })

    total_area = optical[
        "total_leaf_area_m2"
    ]

    coverage = valid_area/total_area

    output = {
        "status":
            "partial_solution"
            if failures else "converged",
        "optical":optical,
        "groups":groups,
        "failures":failures,
        "leaf_area_coverage":coverage,
        "valid_leaf_area_m2":valid_area,
        "automatic_control":False,
        "canopy_flux_layers":None,
        "aggregate":None,
    }

    if failures or valid_area<=0:
        return output

    ground = optical["ground_area_m2"]

    output["canopy_flux_layers"] = (
        flux_layers
    )

    output["aggregate"] = {
        "net_assimilation_umol_m2_ground_s":
            carbon/ground,
        "transpiration_mmol_m2_ground_s":
            water/ground,
        "mean_leaf_assimilation_umol_m2_s":
            carbon/valid_area,
        "mean_leaf_transpiration_mmol_m2_s":
            water/valid_area,
        "mean_leaf_gs_mol_m2_s":
            gs_integral/valid_area,
        "crop_net_co2_uptake_mol_s":
            carbon/1e6,
        "crop_transpiration_kg_h":
            water/1000*MW*3600,
        "net_carbon_g_h":
            carbon/1e6*MC*3600,
        "canopy_wue_umol_mmol":
            carbon/water if water>0 else None,
    }

    return output

def layer_summary(solution):
    groups = solution.get("groups",[])
    summary = {}

    for group in groups:
        result = group["physiology"]

        if result.get("status")!="converged":
            continue

        j = group["layer"]

        row = summary.setdefault(j,{
            "layer":j,
            "leaf_area_m2":0.0,
            "carbon_umol_s":0.0,
            "water_mmol_s":0.0,
            "absorbed_photons_umol_s":0.0,
        })

        area = group["leaf_area_m2"]

        row["leaf_area_m2"] += area

        row["carbon_umol_s"] += (
            area*result[
                "assimilation_umol_m2_s"
            ]
        )

        row["water_mmol_s"] += (
            area*result[
                "transpiration_mmol_m2_s"
            ]
        )

        row["absorbed_photons_umol_s"] += (
            area*group["absorbed_ppfd"]
        )

    return [
        summary[key]
        for key in sorted(summary)
    ]

def compare(data,baseline):
    requested = data.get(
        "canopy_scenarios"
    )

    if not isinstance(requested,list):
        return []

    if baseline.get("status")!="converged":
        return []

    allowed = {
        "direct_ppfd_horizontal",
        "diffuse_ppfd_horizontal",
        "direct_extinction_coefficient",
        "diffuse_extinction_coefficient",
    }

    output = []

    for changes in requested[:6]:

        if not isinstance(changes,dict):
            continue

        if not changes or not set(changes)<=allowed:
            continue

        if not all(num(x) for x in changes.values()):
            continue

        result = solve_canopy({
            **data,
            **changes,
        })

        item = {
            "changes":changes,
            "status":result["status"],
            "fixed_leaf_temperature":True,
            "fixed_parameter_profiles":True,
        }

        if result.get("aggregate"):
            a = result["aggregate"]
            b = baseline["aggregate"]

            item["delta"] = {
                key:a[key]-b[key]
                for key in (
                    "crop_net_co2_uptake_mol_s",
                    "crop_transpiration_kg_h",
                    "net_assimilation_umol_m2_ground_s",
                )
            }

        output.append(item)

    return output

RULES = [
    (
        "CAN01","شاخص سطح برگ",
        "LAI نسبت سطح یک طرفه برگ به سطح زمین است؛ افزایش آن الزاماً افزایش متناسب جذب کربن ایجاد نمی کند."
    ),
    (
        "CAN02","خاموشی تابش",
        "ضریب خاموشی به زاویه برگ، جهت تابش، ساختار تاج و نوع تابش وابسته است."
    ),
    (
        "CAN03","پاسخ غیرخطی نور",
        "فتوسنتز حاصل از میانگین PPFD الزاماً برابر میانگین فتوسنتز برگ ها نیست."
    ),
    (
        "CAN04","نور پراکنده",
        "تابش پراکنده ممکن است توزیع نور را یکنواخت تر کند و اشباع نوری برگ های بالایی را کاهش دهد."
    ),
    (
        "CAN05","برگ آفتاب گیر",
        "برگ آفتاب گیر ممکن است همزمان جذب تابش، دمای برگ و تقاضای تبخیری بیشتری داشته باشد."
    ),
    (
        "CAN06","برگ سایه گیر",
        "برگ سایه گیر ممکن است با وجود PPFD پایین تر همچنان سهم مثبت در جذب کربن داشته باشد."
    ),
    (
        "CAN07","سازگاری نوری",
        "ظرفیت Vcmax و Jmax برگ ها ممکن است با سن، موقعیت و تاریخچه نور متفاوت باشد."
    ),
    (
        "CAN08","هرس برگ",
        "حذف برگ هم سطح فتوسنتزی و هم توزیع تابش، جریان هوا و تعرق تاج را تغییر می دهد."
    ),
    (
        "CAN09","تراکم بوته",
        "تراکم بیشتر ممکن است جذب تابش در واحد زمین را افزایش دهد ولی نور هر برگ را محدود کند."
    ),
    (
        "CAN10","تهویه تاج",
        "سرعت هوای بالای تاج الزاماً برابر سرعت هوا در لایه های داخلی نیست."
    ),
    (
        "CAN11","لایه مرزی",
        "هدایت لایه مرزی تابع اندازه برگ، شکل برگ و جریان هوا است."
    ),
    (
        "CAN12","CO2 تاج",
        "غلظت CO2 نزدیک برگ ممکن است با غلظت حسگر بالای تاج متفاوت باشد."
    ),
    (
        "CAN13","میکروکلیما",
        "رطوبت و دمای لایه های داخلی تاج ممکن است با هوای آزاد گلخانه متفاوت باشد."
    ),
    (
        "CAN14","هیدرولیک",
        "برگ های مختلف ممکن است به علت تفاوت مسیر انتقال آب، وضعیت هیدرولیکی متفاوت داشته باشند."
    ),
    (
        "CAN15","تعرق تاج",
        "تعرق کل تاج از مجموع شار تعرق برگ ها بر اساس سطح واقعی آن ها محاسبه می شود."
    ),
    (
        "CAN16","موازنه کربن",
        "جذب خالص کربن برگ ها با موازنه کربن کل گیاه یکسان نیست؛ تنفس اندام های غیر برگی نیز اهمیت دارد."
    ),
    (
        "CAN17","نور تکمیلی",
        "نور تکمیلی میان تاج با تابش ورودی از بالای تاج هندسه متفاوتی دارد."
    ),
    (
        "CAN18","میعان داخلی",
        "خطر میعان باید با دمای واقعی برگ هر لایه و فشار بخار محیط همان لایه بررسی شود."
    ),
    (
        "CAN19","تنفس شبانه",
        "مدل روزانه با جذب مثبت CO2 نباید به عنوان مدل معتبر تنفس شبانه استفاده شود."
    ),
    (
        "CAN20","تغییر LAI",
        "تغییر LAI در طول فصل نیازمند به روزرسانی سطح برگ و توزیع پارامترها است."
    ),
    (
        "CAN21","پراکندگی نور",
        "مدل ساده خاموشی تابش، بازتاب و پراکندگی چندباره فوتون ها را به طور کامل حل نمی کند."
    ),
    (
        "CAN22","اعتبار مکانی",
        "مدل یک بعدی تاج جایگزین مدل سه بعدی ردیف ها، راهروها و سایه سازه نیست."
    ),
    (
        "CAN23","پوشش داده",
        "نباید شار بخش های حل نشده تاج به عنوان صفر یا مقدار اندازه گیری شده گزارش شود."
    ),
    (
        "CAN24","کارایی مصرف آب",
        "کارایی مصرف آب تاج باید از نسبت مجموع جذب کربن به مجموع شار آب محاسبه شود."
    ),
    (
        "CAN25","محدودیت فتوسنتز",
        "شاخه محدودکننده فتوسنتز ممکن است بین برگ آفتاب گیر و سایه گیر متفاوت باشد."
    ),
    (
        "CAN26","انتقال به گلخانه",
        "شار برگ بر حسب سطح برگ باید پیش از ورود به موازنه گلخانه به شار کل تبدیل شود."
    ),
]

CROP_CONTEXT = {
    "pepper":(
        "فلفل دلمه ای: بار میوه، معماری دو ساقه یا چند ساقه، "
        "هرس و سطح برگ اطراف میوه در توزیع نور و ریسک آفتاب سوختگی اهمیت دارند."
    ),
    "tomato":(
        "گوجه فرنگی: ارتفاع تاج، حذف برگ های پایینی، "
        "سن برگ و موقعیت خوشه ها در تحلیل توزیع نور اهمیت دارند."
    ),
    "cucumber":(
        "خیار: برگ های بزرگ و رشد سریع سطح برگ "
        "ممکن است گرادیان شدید نور در تاج ایجاد کنند."
    ),
    "eggplant":(
        "بادمجان: اندازه و زاویه برگ، معماری شاخه ها "
        "و بار میوه در توزیع تابش اهمیت دارند."
    ),
    "lettuce":(
        "کاهو: تفاوت اقلیم برگ های خارجی و داخلی "
        "و محدودیت جریان هوا در مرکز بوته بررسی شود."
    ),
}

def analyze(data):
    solution = solve_canopy(data)

    crop = str(
        data.get("crop","")
    ).lower()

    findings = []

    if crop in CROP_CONTEXT:
        findings.append(
            CROP_CONTEXT[crop]
        )

    optical = solution.get("optical")

    if optical is None and solution.get(
        "scope"
    )=="one_dimensional_canopy":
        optical = solution

    if optical:
        incoming = optical.get(
            "incident_ppfd_ground",0
        )

        if incoming>0:
            transmitted = optical[
                "transmitted_ppfd_ground"
            ]

            findings.append(
                f"سهم نور عبوری از تاج: "
                f"{100*transmitted/incoming:.2f} درصد."
            )

    if solution.get("failures"):
        findings.append(
            "بخشی از تاج حل نشده است؛ "
            "تعمیم شار ناقص به کل گلخانه مجاز نیست."
        )

    return {
        "solution":solution,
        "layer_summary":layer_summary(solution),
        "scenarios":compare(data,solution),
        "findings":findings,
        "references":REFERENCES,
        "automatic_control":False,
    }

def report_lines(result):
    s = result["solution"]

    lines = [
        "تحلیل چندلایه نور و فیزیولوژی تاج گیاه"
    ]

    lines.extend(result["findings"])

    optical = s.get("optical")

    if optical:
        lines.extend([
            f"شاخص سطح برگ: {optical['lai']:.3f}",
            f"سطح کل برگ: {optical['total_leaf_area_m2']:.2f} m²",
            f"نور ورودی تاج: {optical['incident_ppfd_ground']:.2f} µmol/m²/s",
            f"نور عبوری: {optical['transmitted_ppfd_ground']:.2f} µmol/m²/s",
            f"نور جذب شده: {optical['absorbed_ppfd_ground']:.2f} µmol/m²/s",
        ])

        for layer in optical["layers"]:
            lines.append(
                f"لایه {layer['layer']}: "
                f"سهم آفتاب گیر {layer['sunlit_fraction']*100:.2f}%، "
                f"PPFD آفتاب گیر {layer['sunlit_incident_ppfd']:.2f}، "
                f"PPFD سایه گیر {layer['shaded_incident_ppfd']:.2f}"
            )

    if s.get("status")!="converged":
        lines.append(
            "حل کامل فیزیولوژی تاج در دسترس نیست: "
            +s["status"]
        )

        if s.get("missing"):
            lines.append(
                "داده های لازم: "
                +", ".join(s["missing"])
            )

        if num(s.get("leaf_area_coverage")):
            lines.append(
                f"پوشش سطح برگ حل شده: "
                f"{s['leaf_area_coverage']*100:.2f}%"
            )

        return lines

    aggregate = s["aggregate"]

    lines.extend([
        f"جذب خالص CO2 تاج: "
        f"{aggregate['crop_net_co2_uptake_mol_s']:.5f} mol/s",

        f"تعرق کل تاج: "
        f"{aggregate['crop_transpiration_kg_h']:.3f} kg/h",

        f"جذب خالص کربن برگ ها: "
        f"{aggregate['net_carbon_g_h']:.3f} g C/h",

        f"فتوسنتز بر سطح زمین: "
        f"{aggregate['net_assimilation_umol_m2_ground_s']:.3f} µmol/m²/s",
    ])

    for row in result["layer_summary"]:
        lines.append(
            f"لایه {row['layer']}: "
            f"جذب کربن {row['carbon_umol_s']:.3f} µmol/s، "
            f"تعرق {row['water_mmol_s']:.3f} mmol/s"
        )

    for scenario in result["scenarios"]:
        if scenario.get("delta"):
            delta = scenario["delta"]

            lines.append(
                f"سناریوی {scenario['changes']}: "
                f"تغییر جذب CO2 "
                f"{delta['crop_net_co2_uptake_mol_s']:.5f} mol/s، "
                f"تغییر تعرق "
                f"{delta['crop_transpiration_kg_h']:.3f} kg/h"
            )

    lines.extend([
        "مدل تاج یک بعدی است و پراکندگی چندباره تابش را حل نمی کند.",
        "دمای برگ هر گروه ورودی ثابت مدل است.",
        "شار کربن گزارش شده مربوط به برگ ها است، نه موازنه کامل زیست توده گیاه.",
        "نتایج به اعتبار پارامترهای محصول و پوشش داده وابسته هستند.",
    ])

    return lines

def answer(question,result):
    q = question.lower().translate(
        str.maketrans("يك","یک")
    )

    groups = [
        (
            ("نور","تابش","ppfd","سایه"),
            ("CAN02","CAN03","CAN04","CAN05",
             "CAN06","CAN07","CAN17","CAN21")
        ),
        (
            ("تاج","برگ","lai","هرس","تراکم"),
            ("CAN01","CAN08","CAN09","CAN20",
             "CAN22","CAN25")
        ),
        (
            ("تهویه","جریان هوا","رطوبت","میعان"),
            ("CAN10","CAN11","CAN12",
             "CAN13","CAN18")
        ),
        (
            ("تعرق","آب","هیدرولیک"),
            ("CAN14","CAN15","CAN23",
             "CAN24","CAN26")
        ),
        (
            ("فتوسنتز","کربن","co2","co₂","تنفس"),
            ("CAN03","CAN07","CAN16",
             "CAN19","CAN25","CAN26")
        ),
    ]

    ids = set()

    for terms,codes in groups:
        if any(term in q for term in terms):
            ids.update(codes)

    if not ids:
        return None

    lines = report_lines(result)

    for code,title,text in RULES:
        if code in ids:
            lines.append(title+": "+text)

    return "\n".join(
        dict.fromkeys(lines)
    )

def greenhouse_inputs(data,result):
    """Fill absent greenhouse fluxes only
    from a complete canopy solution."""

    d = dict(data)

    s = result.get("solution",{})

    if s.get("status")!="converged":
        return d

    aggregate = s.get("aggregate")

    if not aggregate:
        return d

    for key in (
        "crop_net_co2_uptake_mol_s",
        "crop_transpiration_kg_h",
    ):
        if d.get(key) is None:
            d[key] = aggregate[key]

    if d.get("canopy_flux_layers") is None:
        d["canopy_flux_layers"] = (
            s["canopy_flux_layers"]
        )

    return d
