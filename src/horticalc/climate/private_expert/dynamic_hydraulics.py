"""Dynamic soil-plant hydraulic network.

All fluxes and capacitances use a common
whole-plant basis.

Potential: MPa
Conductance: mmol/s/MPa
Capacitance: mmol/MPa
Flux: mmol/s
Storage change: mmol
"""

from math import isfinite, exp, log

REFERENCES = [
    "Tyree and Zimmermann (2002). Xylem Structure and the Ascent of Sap.",
    "Nobel (2009). Physicochemical and Environmental Plant Physiology.",
    "Sperry et al. (1998). Plant, Cell and Environment 21:347-359.",
    "Buckley (2017). Plant Physiology 174:572-582.",
    "Jones (2014). Plants and Microclimate.",
]

MW = 0.01801528
GRAVITY_MPA_PER_M = 0.00980665

def num(x):
    return (
        isinstance(x,(int,float))
        and not isinstance(x,bool)
        and isfinite(x)
    )

def positive(x):
    return num(x) and x>0

def vulnerability(psi,p50,slope):
    """Conditional logistic vulnerability.

    Slope is explicitly calibrated in MPa^-1.
    psi and p50 are pressure potentials.
    """

    if not (
        num(psi)
        and num(p50)
        and p50<0
        and positive(slope)
    ):
        return None

    z = slope*(psi-p50)

    if z>=0:
        fraction = 1/(1+exp(-z))
    else:
        ez = exp(z)
        fraction = ez/(1+ez)

    return {
        "relative_conductance":fraction,
        "potential_loss_percent":
            100*(1-fraction),
        "reversible_curve_assumption":True,
    }

def solve_linear(a,b):
    """Pivoted Gaussian elimination."""

    n = len(b)
    m = [
        list(a[i])+[b[i]]
        for i in range(n)
    ]

    for k in range(n):
        pivot = max(
            range(k,n),
            key=lambda i:abs(m[i][k])
        )

        if m[pivot][k]==0:
            raise ArithmeticError(
                "singular hydraulic matrix"
            )

        m[k],m[pivot] = m[pivot],m[k]

        scale = m[k][k]

        m[k] = [
            x/scale for x in m[k]
        ]

        for i in range(n):
            if i==k:
                continue

            factor = m[i][k]

            m[i] = [
                x-factor*y
                for x,y in zip(m[i],m[k])
            ]

    result = [
        m[i][-1] for i in range(n)
    ]

    if not all(num(x) for x in result):
        raise ArithmeticError(
            "nonfinite hydraulic solution"
        )

    return result

def step(old,soil,e,k,c,z,dt,*,root_uptake_limit=None):
    """Implicit Euler water balance.

    Potentials are local pressure potentials.
    Gravitational potential is included
    separately in axial flow.
    """

    kr,ks,kl = k
    cr,cs,cl = c
    zr,zs,zl = z

    gr = GRAVITY_MPA_PER_M*zr
    gs = GRAVITY_MPA_PER_M*(zs-zr)
    gl = GRAVITY_MPA_PER_M*(zl-zs)

    a = [
        [cr/dt+kr+ks,-ks,0],
        [-ks,cs/dt+ks+kl,-kl],
        [0,-kl,cl/dt+kl],
    ]

    b = [
        cr/dt*old[0]
        +kr*(soil-gr)+ks*gs,

        cs/dt*old[1]
        -ks*gs+kl*gl,

        cl/dt*old[2]
        -kl*gl-e,
    ]

    new = solve_linear(a,b)

    jr = kr*(soil-new[0]-gr)
    unconstrained_uptake = jr
    uptake_limited = False

    # Active-set solution: switch from prescribed soil
    # potential to prescribed root flux only when necessary.
    if root_uptake_limit is not None:
        if not num(root_uptake_limit) or root_uptake_limit < 0:
            raise ValueError("Invalid root water supply limit")

        if jr > root_uptake_limit:
            a[0][0] -= kr
            b[0] = (
                cr/dt*old[0]
                + root_uptake_limit
                + ks*gs
            )
            new = solve_linear(a,b)
            jr = root_uptake_limit
            uptake_limited = True

    js = ks*(new[0]-new[1]-gs)
    jl = kl*(new[1]-new[2]-gl)

    storage = [
        c[i]*(new[i]-old[i])
        for i in range(3)
    ]

    residuals = [
        storage[0]-(jr-js)*dt,
        storage[1]-(js-jl)*dt,
        storage[2]-(jl-e)*dt,
    ]

    return {
        "potentials":new,
        "root_uptake_mmol_s":jr,
        "unconstrained_root_uptake_mmol_s":unconstrained_uptake,
        "root_uptake_limit_mmol_s":root_uptake_limit,
        "root_water_supply_limited":uptake_limited,
        "root_boundary_condition":(
            "prescribed_flux" if uptake_limited
            else "prescribed_potential"
        ),
        "root_stem_flux_mmol_s":js,
        "stem_leaf_flux_mmol_s":jl,
        "transpiration_mmol_s":e,
        "storage_change_mmol":storage,
        "node_residuals_mmol":residuals,
        "mass_residual_mmol":
            sum(storage)-(jr-e)*dt,
    }

def analyze(data):
    base = {
        "references":REFERENCES,
        "automatic_control":False,
        "model":"three_node_RC_hydraulic_network",
    }

    h = data.get("hydraulic_time_series")

    if not isinstance(h,list) or not h:
        return {
            **base,
            "status":"insufficient_history",
        }

    fields = (
        "initial_root_psi_mpa",
        "initial_stem_psi_mpa",
        "initial_leaf_psi_mpa",
        "soil_root_k_mmol_s_mpa",
        "root_stem_k_mmol_s_mpa",
        "stem_leaf_k_mmol_s_mpa",
        "root_capacitance_mmol_mpa",
        "stem_capacitance_mmol_mpa",
        "leaf_capacitance_mmol_mpa",
        "root_height_m",
        "stem_height_m",
        "leaf_height_m",
        "hydraulic_max_step_s",
        "hydraulic_max_interval_s",
        "hydraulic_valid_psi_min_mpa",
        "hydraulic_valid_psi_max_mpa",
    )

    missing = [
        x for x in fields
        if not num(data.get(x))
    ]

    if missing:
        return {
            **base,
            "status":"missing_parameters",
            "missing":missing,
        }

    if not data.get(
        "hydraulic_parameter_reference"
    ):
        return {
            **base,
            "status":"parameter_provenance_required",
        }

    if data.get(
        "hydraulic_flux_basis"
    )!="whole_plant":
        return {
            **base,
            "status":"whole_plant_basis_required",
        }

    old = [
        data[x] for x in fields[:3]
    ]

    k = [
        data[x] for x in fields[3:6]
    ]

    c = [
        data[x] for x in fields[6:9]
    ]

    z = [
        data[x] for x in fields[9:12]
    ]

    max_step = data[
        "hydraulic_max_step_s"
    ]

    max_interval = data[
        "hydraulic_max_interval_s"
    ]

    low = data[
        "hydraulic_valid_psi_min_mpa"
    ]

    high = data[
        "hydraulic_valid_psi_max_mpa"
    ]

    if not (
        all(positive(x) for x in k+c)
        and z[0]<=z[1]<=z[2]
        and max_step>0
        and max_interval>0
        and low<high
        and all(low<=x<=high for x in old)
    ):
        return {
            **base,
            "status":"invalid_parameters",
        }

    initial = old[:]

    rows = []
    failures = []

    uptake = 0.0
    transpiration = 0.0
    storage = [0.0,0.0,0.0]
    residual = 0.0
    night_recharge = 0.0
    night_depletion = 0.0
    night_duration = 0.0

    previous_end = None
    elapsed = 0.0

    for i,r in enumerate(h):

        if not isinstance(r,dict):
            failures.append({
                "index":i,
                "reason":"invalid_record"
            })
            break

        required = (
            "start_time_s",
            "duration_s",
            "soil_psi_mpa",
            "transpiration_mmol_plant_s",
        )

        absent = [
            x for x in required
            if not num(r.get(x))
        ]

        if absent:
            failures.append({
                "index":i,
                "reason":"missing_forcing",
                "missing":absent,
            })
            break

        start = r["start_time_s"]
        duration = r["duration_s"]
        soil = r["soil_psi_mpa"]
        e = r["transpiration_mmol_plant_s"]

        if not (
            0<duration<=max_interval
            and e>=0
            and r.get("forcing_reference")
        ):
            failures.append({
                "index":i,
                "reason":"invalid_forcing"
            })
            break

        if previous_end is not None:
            if abs(start-previous_end)>1e-6:
                failures.append({
                    "index":i,
                    "reason":"time_gap_or_overlap"
                })
                break

        from math import ceil

        n = ceil(duration/max_step)

        if n>10000:
            failures.append({
                "index":i,
                "reason":"step_budget_exceeded"
            })
            break

        dt = duration/n

        state = old[:]
        u = 0.0
        t = 0.0
        ds = [0.0,0.0,0.0]
        rr = 0.0
        max_residual = 0.0
        recharge = 0.0
        depletion = 0.0

        invalid = False

        for j in range(n):

            try:
                x = step(
                    state,soil,e,k,c,z,dt
                )
            except ArithmeticError:
                invalid = True
                break

            candidate = x["potentials"]

            if not all(
                low<=v<=high
                for v in candidate
            ):
                invalid = True
                break

            state = candidate

            u += (
                x["root_uptake_mmol_s"]*dt
            )

            t += e*dt

            change = x[
                "storage_change_mmol"
            ]

            ds = [
                a+b for a,b in zip(ds,change)
            ]

            total_change = sum(change)

            recharge += max(
                0,total_change
            )

            depletion += max(
                0,-total_change
            )

            rr += x["mass_residual_mmol"]

            max_residual = max(
                max_residual,
                abs(x["mass_residual_mmol"]),
                *[
                    abs(v) for v in
                    x["node_residuals_mmol"]
                ]
            )

        if invalid:
            failures.append({
                "index":i,
                "reason":"outside_calibrated_domain_or_solver_failure"
            })
            break

        old = state

        uptake += u
        transpiration += t

        storage = [
            a+b for a,b in zip(storage,ds)
        ]

        residual += rr

        period = r.get("period")

        if period=="night":
            night_recharge += recharge
            night_depletion += depletion
            night_duration += duration

        measured = r.get(
            "measured_leaf_psi_mpa"
        )

        measurement_residual = (
            state[2]-measured
            if num(measured)
            else None
        )

        rows.append({
            "index":i,
            "start_time_s":start,
            "duration_s":duration,
            "period":period,
            "soil_psi_mpa":soil,
            "root_psi_mpa":state[0],
            "stem_psi_mpa":state[1],
            "leaf_psi_mpa":state[2],
            "root_uptake_mmol":u,
            "transpiration_mmol":t,
            "storage_change_mmol":sum(ds),
            "root_storage_change_mmol":ds[0],
            "stem_storage_change_mmol":ds[1],
            "leaf_storage_change_mmol":ds[2],
            "storage_recharge_mmol":recharge,
            "storage_depletion_mmol":depletion,
            "mass_residual_mmol":rr,
            "max_step_residual_mmol":
                max_residual,
            "measured_leaf_psi_mpa":
                measured if num(measured)
                else None,
            "leaf_psi_residual_mpa":
                measurement_residual,
        })

        previous_end = start+duration
        elapsed += duration

    status = (
        "partial_solution"
        if failures else "converged"
    )

    summary = None

    if rows:
        errors = [
            abs(x["leaf_psi_residual_mpa"])
            for x in rows
            if x["leaf_psi_residual_mpa"]
            is not None
        ]

        summary = {
            "processed_duration_s":elapsed,
            "initial_psi_mpa":initial,
            "final_psi_mpa":old,
            "root_uptake_g_plant":uptake*MW,
            "transpiration_g_plant":
                transpiration*MW,
            "storage_change_g_plant":
                sum(storage)*MW,
            "node_storage_change_g_plant":
                [x*MW for x in storage],
            "night_duration_s":night_duration,
            "night_recharge_g_plant":
                night_recharge*MW
                if night_duration else None,
            "night_depletion_g_plant":
                night_depletion*MW
                if night_duration else None,
            "mass_residual_mmol":residual,
            "leaf_psi_mae_mpa":
                sum(errors)/len(errors)
                if errors else None,
            "measurement_count":len(errors),
        }

    return {
        **base,
        "status":status,
        "rows":rows,
        "failures":failures,
        "summary":summary,
        "parameter_reference":
            data["hydraulic_parameter_reference"],
        "assumptions":[
            "linear_constant_conductances",
            "constant_tissue_capacitances",
            "externally_supplied_transpiration",
            "piecewise_constant_forcing",
            "gravity_included",
            "no_automatic_embolism_prediction",
            "no_stomatal_feedback_in_this_stage",
        ],
    }

RULES = [
    ("HY01","پیوستار خاک گیاه اتمسفر",
     "انتقال آب تابع اختلاف پتانسیل کل آب و هدایت مسیر انتقال است."),

    ("HY02","جذب و تعرق",
     "جذب لحظه ای آب از ریشه الزاماً برابر تعرق لحظه ای برگ نیست."),

    ("HY03","ذخیره آب",
     "بافت های گیاه می توانند بخشی از عدم تعادل کوتاه مدت جذب و تعرق را جبران کنند."),

    ("HY04","ظرفیت هیدرولیکی",
     "ظرفیت هیدرولیکی رابطه تغییر ذخیره آب با تغییر پتانسیل آب بافت است."),

    ("HY05","تخلیه ذخایر",
     "وقتی تعرق بیشتر از جذب خالص ریشه باشد ذخیره کل آب گیاه کاهش می یابد."),

    ("HY06","بازیابی شبانه",
     "در صورت بیشتر بودن جذب از تعرق، ذخیره آب گیاه می تواند در شب بازیابی شود."),

    ("HY07","تعرق شبانه",
     "تعرق شبانه ممکن است سرعت بازیابی ذخیره آب بافت را کاهش دهد."),

    ("HY08","پتانسیل آب برگ",
     "پتانسیل آب برگ از وضعیت ریشه، مقاومت انتقال، ارتفاع و تقاضای تعرق تاثیر می پذیرد."),

    ("HY09","هدایت ریشه",
     "هدایت هیدرولیکی ریشه تابع ساختار ریشه، دما، وضعیت اکسیژن و تنظیم زیستی است."),

    ("HY10","رطوبت بستر",
     "رطوبت حجمی بستر به تنهایی معادل پتانسیل آب قابل دسترس ریشه نیست."),

    ("HY11","منحنی نگهداشت آب",
     "تبدیل رطوبت حجمی به پتانسیل ماتریک نیازمند منحنی معتبر همان بستر است."),

    ("HY12","پتانسیل اسمزی",
     "افزایش غلظت املاح می تواند پتانسیل اسمزی محیط ریشه را منفی تر کند."),

    ("HY13","شوری",
     "وجود آب کافی در بستر شور الزاماً به معنی دسترسی هیدرولیکی کافی گیاه نیست."),

    ("HY14","هیپوکسی ریشه",
     "اشباع بستر و کمبود اکسیژن ممکن است عملکرد ریشه و انتقال آب را محدود کنند."),

    ("HY15","دمای ریشه",
     "دمای ریشه بر ویسکوزیته آب، فعالیت زیستی و هدایت هیدرولیکی تاثیر دارد."),

    ("HY16","آکواپورین",
     "تنظیم آکواپورین ها می تواند نفوذپذیری غشا و هدایت آب ریشه را تغییر دهد."),

    ("HY17","مقاومت آوندی",
     "کاهش هدایت آوندی ممکن است افت پتانسیل آب در طول مسیر انتقال را افزایش دهد."),

    ("HY18","کاویتاسیون",
     "تنش کششی آوند چوبی ممکن است با تشکیل آمبولی و کاهش هدایت همراه باشد."),

    ("HY19","منحنی آسیب پذیری",
     "رابطه پتانسیل آب و افت هدایت باید با منحنی معتبر گونه و اندام بررسی شود."),

    ("HY20","P50",
     "P50 پتانسیل متناظر با افت پنجاه درصدی هدایت در منحنی تعریف شده است."),

    ("HY21","آمبولی",
     "پتانسیل آب لحظه ای به تنهایی اندازه گیری مستقیم آمبولی نیست."),

    ("HY22","بازیابی آوندی",
     "افزایش پتانسیل آب الزاماً اثبات رفع آمبولی یا بازیابی کامل هدایت نیست."),

    ("HY23","گرانش",
     "انتقال آب به ارتفاع بیشتر مستلزم غلبه بر اختلاف پتانسیل گرانشی است."),

    ("HY24","تنش تورژسانس",
     "تشخیص افت تورژسانس به منحنی فشار حجم و پارامترهای اختصاصی بافت نیاز دارد."),

    ("HY25","تنظیم اسمزی",
     "گیاه ممکن است با تغییر ترکیب مواد محلول پاسخ پتانسیل آب و تورژسانس را تعدیل کند."),

    ("HY26","بازخورد روزنه",
     "کاهش پتانسیل آب برگ ممکن است با تنظیم هدایت روزنه ای همراه شود."),

    ("HY27","دمای برگ",
     "محدودیت تامین آب ممکن است سرمایش تبخیری برگ را کاهش دهد."),

    ("HY28","VPD",
     "VPD بالا بدون اطلاع از هدایت روزنه ای و وضعیت هیدرولیکی برای تشخیص تعرق کافی نیست."),

    ("HY29","تفاوت محصولات",
     "پارامترهای هیدرولیکی میان گونه ها، ارقام، سن گیاه و اندام ها متفاوت هستند."),

    ("HY30","حافظه هیدرولیکی",
     "وضعیت فعلی آب بافت ها به تاریخچه جذب و تعرق وابسته است."),

    ("HY31","جریان معکوس",
     "اختلاف پتانسیل ممکن است جهت شار آب را معکوس کند؛ این شار نباید خودکار صفر شود."),

    ("HY32","پتانسیل پیش از طلوع",
     "پتانسیل آب برگ پیش از طلوع ممکن است با محیط ریشه نزدیک شود اما تعادل تضمین شده نیست."),

    ("HY33","تشخیص افت ظهر",
     "افت پتانسیل آب ظهر ممکن است ناشی از تقاضای تبخیری یا محدودیت انتقال آب یا هر دو باشد."),

    ("HY34","موازنه آب",
     "اختلاف تجمعی جذب ریشه و تعرق باید با تغییر ذخیره آب گیاه سازگار باشد."),

    ("HY35","حساسیت زمانی",
     "مدت و شدت تنش آبی هر دو در پاسخ فیزیولوژیکی اهمیت دارند."),

    ("HY36","ظرفیت مدل",
     "مدل خطی سه گره ای تمام ناهمگنی ریشه و شبکه آوندی گیاه را بازنمایی نمی کند."),
]

def report_lines(result):
    lines = [
        "تحلیل پویای هیدرولیک و ذخیره آب گیاه"
    ]

    lines.append(
        "وضعیت حل: "+result["status"]
    )

    if result.get("missing"):
        lines.append(
            "پارامترهای لازم: "
            +", ".join(result["missing"])
        )

    s = result.get("summary")

    if not s:
        lines.append(
            "بدون تاریخچه و پارامترهای معتبر "
            "تخمین عددی وضعیت آب گیاه مجاز نیست."
        )
        return lines

    lines.extend([
        f"مدت تحلیل: "
        f"{s['processed_duration_s']/60:.2f} دقیقه",

        f"جذب خالص ریشه: "
        f"{s['root_uptake_g_plant']:.4f} گرم در بوته",

        f"تعرق تجمعی: "
        f"{s['transpiration_g_plant']:.4f} گرم در بوته",

        f"تغییر ذخیره آب گیاه: "
        f"{s['storage_change_g_plant']:.4f} گرم در بوته",

        f"پتانسیل نهایی ریشه: "
        f"{s['final_psi_mpa'][0]:.4f} MPa",

        f"پتانسیل نهایی ساقه: "
        f"{s['final_psi_mpa'][1]:.4f} MPa",

        f"پتانسیل نهایی برگ: "
        f"{s['final_psi_mpa'][2]:.4f} MPa",

        f"باقیمانده موازنه آب: "
        f"{s['mass_residual_mmol']:.6g} mmol",
    ])

    delta = s["storage_change_g_plant"]

    if delta<0:
        lines.append(
            "در بازه پردازش شده، مدل تخلیه خالص "
            "ذخیره آب بافت را نشان می دهد."
        )
    elif delta>0:
        lines.append(
            "در بازه پردازش شده، مدل افزایش خالص "
            "ذخیره آب بافت را نشان می دهد."
        )

    if s["night_duration_s"]>0:
        lines.extend([
            f"بازیابی تجمعی ذخیره در شب: "
            f"{s['night_recharge_g_plant']:.4f} گرم",

            f"تخلیه تجمعی ذخیره در شب: "
            f"{s['night_depletion_g_plant']:.4f} گرم",
        ])

    if s["measurement_count"]:
        lines.append(
            f"میانگین قدرمطلق اختلاف پتانسیل "
            f"برگ مدل و اندازه گیری: "
            f"{s['leaf_psi_mae_mpa']:.4f} MPa"
        )

    if result["status"]!="converged":
        lines.append(
            "نتایج فقط مربوط به بخش معتبر "
            "تاریخچه هستند."
        )

    lines.extend([
        "این مدل از هدایت و ظرفیت هیدرولیکی ثابت استفاده می کند.",
        "تعرق ورودی مستقل مدل است و هنوز بازخورد پویای روزنه حل نمی شود.",
        "افت ذخیره آب به تنهایی اثبات آسیب بافتی نیست.",
        "موازنه عددی صحیح به تنهایی اعتبار زیستی مدل را اثبات نمی کند.",
    ])

    return lines

def answer(question,result):
    q = question.lower().translate(
        str.maketrans("يك","یک")
    )

    categories = [
        (
            ("هیدرولیک","پتانسیل","آوند","ساقه"),
            ("HY01","HY08","HY17","HY18",
             "HY19","HY20","HY21","HY22",
             "HY23","HY29","HY36")
        ),
        (
            ("ریشه","بستر","شوری","آبیاری"),
            ("HY09","HY10","HY11","HY12",
             "HY13","HY14","HY15","HY16")
        ),
        (
            ("ذخیره","شب","بازیابی","حافظه"),
            ("HY02","HY03","HY04","HY05",
             "HY06","HY07","HY30","HY31",
             "HY32","HY34")
        ),
        (
            ("تعرق","روزنه","vpd","دما","تنش"),
            ("HY02","HY05","HY24","HY25",
             "HY26","HY27","HY28","HY33",
             "HY35")
        ),
    ]

    ids = set()

    for terms,codes in categories:
        if any(term in q for term in terms):
            ids.update(codes)

    if not ids:
        return None

    lines = report_lines(result)

    for code,title,rule in RULES:
        if code in ids:
            lines.append(title+": "+rule)

    return "\n".join(
        dict.fromkeys(lines)
    )


def rootzone_potential(vwc_percent, parameters):
    """Van Genuchten inverse retention, hydraulic head in metres to MPa.

    Only a documented substrate-specific curve and explicit osmotic potential
    permit a derived total root-zone potential; never assume zero osmotic stress.
    """
    from math import isfinite
    keys = ("retention_theta_residual","retention_theta_saturated",
            "retention_alpha_per_m","retention_n","retention_osmotic_potential_mpa")
    values = [parameters.get(k) for k in keys]
    if not parameters.get("parameter_reference") or not all(
        isinstance(v,(int,float)) and not isinstance(v,bool) and isfinite(v)
        for v in [vwc_percent,*values]
    ):
        return None
    residual,saturated,alpha,n,osmotic = values
    theta = vwc_percent/100
    if not (0<=residual<theta<=saturated<=1 and alpha>0 and n>1 and osmotic<=0):
        return None
    effective=(theta-residual)/(saturated-residual)
    try:
        head=((effective**(-1/(1-1/n))-1)**(1/n))/alpha
        total=-head*0.00980665+osmotic
    except (OverflowError,ZeroDivisionError,ValueError):
        return None
    return total if isfinite(total) else None
