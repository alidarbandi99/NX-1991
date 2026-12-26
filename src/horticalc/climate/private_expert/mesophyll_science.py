
"""CL124: Mesophyll CO2 transport and
coupled biochemical photosynthesis.

Concentration: umol/mol.
Assimilation: umol CO2/m2/s.
Conductance: mol CO2/m2/s.
No invented crop-specific parameters.
"""

from math import isfinite, exp, sqrt

REFERENCES = [
    "Flexas et al. (2008). Mesophyll conductance to CO2: current knowledge and future prospects. Plant Cell Environ 31:602-621.",
    "Flexas et al. (2012). Mesophyll diffusion conductance to CO2: an unappreciated central player in photosynthesis. Plant Science 193-194:70-84.",
    "Evans et al. (2009). Resistances along the CO2 diffusion pathway inside leaves. J Exp Bot 60:2235-2248.",
    "Farquhar et al. (1980). Planta 149:78-90.",
    "Bernacchi et al. (2002). Temperature response of mesophyll conductance. Plant Physiol 130:1992-1998.",
]

RULES = [
    ("M01","هدایت مزوفیل با هدایت روزنه ای متفاوت است."),
    ("M02","CO2 بین سلولی الزاماً برابر CO2 کلروپلاست نیست."),
    ("M03","در جذب خالص مثبت، مقاومت مزوفیل موجب افت CO2 می شود."),
    ("M04","هدایت مزوفیل تابع ساختار و وضعیت فیزیولوژیک برگ است."),
    ("M05","ضخامت دیواره سلولی بر مقاومت انتشار CO2 اثر دارد."),
    ("M06","سطح کلروپلاست در معرض فضای بین سلولی اهمیت دارد."),
    ("M07","انتشار CO2 در فاز گازی و مایع متفاوت است."),
    ("M08","آکواپورین ها ممکن است در انتقال CO2 نقش داشته باشند."),
    ("M09","پاسخ هدایت مزوفیل به دما وابسته به گونه و شرایط است."),
    ("M10","اثر کم آبی بر مزوفیل مستقل از اثر روزنه ای نیست."),
    ("M11","شوری می تواند چندین محدودیت فتوسنتزی ایجاد کند."),
    ("M12","سن برگ بر ساختار و ظرفیت انتقال CO2 اثر دارد."),
    ("M13","سازگاری نوری ممکن است هدایت مزوفیل را تغییر دهد."),
    ("M14","افزایش CO2 هوا الزاماً افت داخلی را حذف نمی کند."),
    ("M15","Ci بالا به تنهایی محدودیت مزوفیل را اثبات نمی کند."),
    ("M16","Ci پایین به تنهایی محدودیت روزنه ای را اثبات نمی کند."),
    ("M17","دمای برگ برای تحلیل بیوشیمی مهم تر از دمای هوا است."),
    ("M18","تخمین Vcmax بر پایه Ci ممکن است با تخمین بر پایه Cc متفاوت باشد."),
    ("M19","پارامترهای برازش شده بر پایه Ci نباید بدون بازبرازش به مدل Cc منتقل شوند."),
    ("M20","تخمین gm از یک مشاهده منفرد معمولاً قابل شناسایی نیست."),
    ("M21","روش فلورسانس متغیر J نیازمند مفروضات و کالیبراسیون است."),
    ("M22","تبعیض ایزوتوپی کربن می تواند به تخمین gm کمک کند."),
    ("M23","توزیع ناهمگن بازشدگی روزنه بر تخمین Ci اثر می گذارد."),
    ("M24","در تنفس خالص، جهت گرادیان CO2 ممکن است معکوس شود."),
    ("M25","افت CO2 در مزوفیل معادل درصد افت فتوسنتز نیست."),
    ("M26","هدایت مزوفیل ثابت جهانی برای محصولات گلخانه ای وجود ندارد."),
    ("M27","محدودیت مزوفیل و بیوشیمی باید هم زمان بررسی شوند."),
    ("M28","CO2 بالا و نور زیاد تضمین کننده فتوسنتز بالا نیست."),
    ("M29","تنش هیدرولیکی می تواند چند مسیر انتقال کربن را محدود کند."),
    ("M30","تشخیص قطعی نیازمند داده معتبر و بررسی فرضیه های جایگزین است."),
]

def num(x):
    if isinstance(x, bool):
        return None
    if isinstance(x, (int, float)) and isfinite(x):
        return float(x)
    return None

def positive(x):
    x = num(x)
    return x if x is not None and x > 0 else None

def chloroplast_co2(ci, assimilation, gm):
    ci = positive(ci)
    gm = positive(gm)
    a = num(assimilation)

    if None in (ci, gm, a):
        return None

    cc = ci - a / gm

    if cc < 0:
        return None

    return cc

def infer_gm(ci, cc, assimilation):
    ci = positive(ci)
    cc = positive(cc)
    a = num(assimilation)

    if None in (ci, cc, a):
        return None

    gradient = ci - cc

    if abs(gradient) < 1e-9:
        return None

    gm = a / gradient

    return gm if gm > 0 else None

def series_conductance(*values):
    gs = [positive(v) for v in values]

    if not gs or None in gs:
        return None

    return 1.0 / sum(1.0/g for g in gs)

def electron_transport(ppfd, jmax, alpha, theta):
    i = num(ppfd)
    jm = positive(jmax)
    al = positive(alpha)
    th = positive(theta)

    if None in (i, jm, al, th):
        return None

    if i < 0 or th > 1:
        return None

    x = al * i
    total = x + jm

    disc = max(0.0, total*total - 4*th*x*jm)

    return 2*x*jm / (total + sqrt(disc))

def arrhenius(p25, activation_j_mol, temp_c):
    p = positive(p25)
    ha = num(activation_j_mol)
    t = num(temp_c)

    if None in (p, ha, t) or t <= -273.15:
        return None

    tk = t + 273.15

    exponent = ha / 8.314462618 * (
        1/298.15 - 1/tk
    )

    if abs(exponent) > 100:
        return None

    return p * exp(exponent)

def fvcb_cc(cc, oxygen, vcmax, kc, ko,
            gamma, j, rd, tpu=None):

    if cc < 0:
        return None

    ac = vcmax * (cc-gamma) / (
        cc + kc*(1+oxygen/ko)
    ) - rd

    aj = j*(cc-gamma) / (
        4*cc + 8*gamma
    ) - rd

    rates = {
        "rubisco": ac,
        "electron_transport": aj,
    }

    if tpu is not None:
        rates["tpu"] = 3*tpu-rd

    limiting = min(rates, key=rates.get)

    return {
        "assimilation": rates[limiting],
        "limitation": limiting,
        "rates": rates,
    }

def solve(data):
    required = (
        "ci","gm","oxygen","vcmax","kc",
        "ko","gamma","j","rd"
    )

    v = {k:num(data.get(k)) for k in required}

    missing = [k for k,x in v.items() if x is None]

    if missing:
        return {
            "status":"missing_inputs",
            "missing":missing,
        }

    if any(v[k] <= 0 for k in (
        "ci","gm","vcmax","kc","ko","gamma"
    )):
        return {"status":"invalid_inputs"}

    if any(v[k] < 0 for k in ("oxygen","j","rd")):
        return {"status":"invalid_inputs"}

    if data.get("parameter_basis") != "Cc":
        return {
            "status":"cc_calibration_required",
        }

    tpu = data.get("tpu")

    if tpu is not None:
        tpu = positive(tpu)

        if tpu is None:
            return {"status":"invalid_tpu"}

    ci = v["ci"]
    gm = v["gm"]

    def biochemical(cc):
        return fvcb_cc(
            cc, v["oxygen"], v["vcmax"],
            v["kc"], v["ko"], v["gamma"],
            v["j"], v["rd"], tpu
        )

    def residual(cc):
        return gm*(ci-cc) - biochemical(cc)["assimilation"]

    lo = 0.0
    hi = ci + (
        v["rd"] + v["vcmax"] + v["j"] + 1
    ) / gm

    if residual(lo)*residual(hi) > 0:
        return {"status":"root_not_bracketed"}

    converged = False

    for iteration in range(120):
        mid = (lo+hi)/2
        error = residual(mid)

        if abs(error) < 1e-7:
            converged = True
            break

        if error > 0:
            lo = mid
        else:
            hi = mid

    if not converged:
        return {"status":"nonconverged"}

    cc = mid
    bio = biochemical(cc)
    reference = biochemical(ci)

    a = bio["assimilation"]
    a_ref = reference["assimilation"]

    return {
        "status":"conditional_model",
        "ci":ci,
        "cc":cc,
        "gm":gm,
        "co2_drop":ci-cc,
        "assimilation":a,
        "infinite_gm_assimilation":a_ref,
        "assimilation_difference":a_ref-a,
        "limitation":bio["limitation"],
        "biochemical_rates":bio["rates"],
        "diffusion_residual":residual(cc),
        "iterations":iteration+1,
        "parameter_reference":data.get(
            "parameter_reference"
        ),
    }

def variable_j_gm(ci, assimilation, rd, gamma, j):
    ci = positive(ci)
    a = num(assimilation)
    rd = num(rd)
    gamma = positive(gamma)
    j = positive(j)

    if None in (ci,a,rd,gamma,j):
        return None

    if rd < 0 or a <= 0:
        return None

    denominator = j - 4*(a+rd)

    if denominator <= 0:
        return None

    cc = gamma * (
        j + 8*(a+rd)
    ) / denominator

    gm = infer_gm(ci,cc,a)

    if gm is None:
        return None

    return {
        "cc":cc,
        "gm":gm,
        "method":"conditional_variable_J",
        "requires_fluorescence_calibration":True,
    }

def analyze(data):
    result = {
        "status":"knowledge_available",
        "rules":list(RULES),
        "references":list(REFERENCES),
        "automatic_control":False,
    }

    params = data.get("mesophyll_parameters")

    if not isinstance(params,dict):
        result["missing"] = [
            "mesophyll_parameters"
        ]
        return result

    reference = params.get("parameter_reference")

    if not isinstance(reference,str) or not reference.strip():
        result["status"] = "provenance_required"
        return result

    ci = num(params.get("ci"))
    gm = positive(params.get("gm"))
    a = num(params.get("measured_assimilation"))

    cc = chloroplast_co2(ci,a,gm)

    if cc is not None:
        result["observed_transport_estimate"] = {
            "ci":ci,
            "cc":cc,
            "gm":gm,
            "assimilation":a,
            "co2_drop":ci-cc,
        }

    model = solve(params)
    result["model"] = model
    result["status"] = model["status"]

    if params.get("variable_j_calibrated") is True:
        estimate = variable_j_gm(
            ci,a,
            params.get("rd"),
            params.get("gamma"),
            params.get("j"),
        )

        if estimate is not None:
            result["variable_j_estimate"] = estimate

    result["references"].append(reference)

    return result

def report_lines(result):
    lines = [
        "تحلیل انتقال CO2 در مزوفیل برگ",
        "وضعیت مدل: "+result["status"],
    ]

    model = result.get("model",{})

    if model.get("status") == "conditional_model":
        lines.extend([
            f"CO2 بین سلولی: {model['ci']:.2f} ppm",
            f"CO2 کلروپلاست: {model['cc']:.2f} ppm",
            f"افت CO2 مزوفیل: {model['co2_drop']:.2f} ppm",
            f"هدایت مزوفیل: {model['gm']:.4f} mol/m2/s",
            f"جذب خالص مدل: {model['assimilation']:.3f} umol/m2/s",
            f"اختلاف با فرض gm نامحدود: {model['assimilation_difference']:.3f} umol/m2/s",
            "محدودیت بیوشیمیایی مدل: "+model["limitation"],
            f"باقیمانده موازنه انتشار: {model['diffusion_residual']:.8f}",
            "مقایسه در Ci ثابت انجام شده است.",
        ])
    else:
        lines.append(
            "برای تشخیص عددی مزوفیل، داده و پارامتر معتبر لازم است."
        )

    observed = result.get("observed_transport_estimate")

    if observed:
        lines.append(
            f"برآورد Cc از جذب اندازه گیری شده و gm: {observed['cc']:.2f} ppm"
        )

    estimate = result.get("variable_j_estimate")

    if estimate:
        lines.append(
            f"برآورد مشروط gm با روش Variable J: {estimate['gm']:.4f}"
        )

    lines.extend([
        "باز بودن روزنه ها به معنی نبود مقاومت مزوفیل نیست.",
        "Ci بالا به تنهایی محدودیت مزوفیل را اثبات نمی کند.",
        "پارامترهای FvCB باید بر مبنای Cc کالیبره شده باشند.",
        "خروجی مدل برآورد مشروط است، نه اندازه گیری مستقیم.",
    ])

    return lines

def answer(question,result):
    q = str(question).lower().translate(
        str.maketrans("يك","یک")
    )

    terms = (
        "مزوفیل","کلروپلاست","روبیسکو",
        "انتشار کربن","انتقال کربن",
        "مقاومت داخلی","هدایت داخلی",
        "mesophyll","chloroplast",
        "variable j","gm","cc",
    )

    if not any(t in q for t in terms):
        return None

    lines = report_lines(result)

    if any(t in q for t in (
        "چرا","علت","چگونه","مکانیزم"
    )):
        lines.extend(
            text for code,text in RULES
        )

    return "\n".join(dict.fromkeys(lines))


def documented_gm(data):
    """Only apply mesophyll resistance with Cc-based biochemical calibration."""
    cfg = data.get("mesophyll_parameters") or {}
    reference = cfg.get("parameter_reference")
    if cfg.get("parameter_basis")=="Cc" and isinstance(reference,str) and reference.strip():
        return positive(cfg.get("gm"))
    return None
