
import math

REFERENCES = [
    "Monsi and Saeki, 1953/2005. On the factor light in plant communities.",
    "Thornley, 2002. Instantaneous canopy photosynthesis: analytical expressions for sun and shade leaves.",
]

def num(x):
    if isinstance(x,bool):
        return None
    try:
        x = float(x)
        return x if math.isfinite(x) else None
    except (TypeError,ValueError,OverflowError):
        return None

def light_at_depth(ppfd,k,lai):
    return ppfd*math.exp(-k*lai)

def light_response(i,amax,alpha,theta,rd):
    x = alpha*i
    disc = max(0.0,(x+amax)**2-4*theta*x*amax)
    denominator = x+amax+math.sqrt(disc)
    gross = 2*x*amax/denominator if denominator > 0 else 0
    return gross-rd

def integrate(ppfd,lai,k,parameters=None,layers=24):
    ppfd,lai,k = map(num,(ppfd,lai,k))

    if None in (ppfd,lai,k):
        return None

    if not (0 <= ppfd <= 10000 and
            0 <= lai <= 30 and 0 < k <= 10):
        return None

    if not isinstance(layers,int) or not 1 <= layers <= 256:
        return None

    params = None

    if isinstance(parameters,dict):
        amax = num(parameters.get("amax"))
        alpha = num(parameters.get("alpha"))
        theta = num(parameters.get("theta"))
        rd = num(parameters.get("rd"))

        if None not in (amax,alpha,theta,rd):
            if (0 < amax <= 200 and
                0 < alpha <= 1 and
                0 < theta <= 1 and
                0 <= rd <= 100):
                params = (amax,alpha,theta,rd)

    dl = lai/layers
    rows = []
    total_a = 0.0

    for j in range(layers):
        top = j*dl
        bottom = (j+1)*dl
        mid = (top+bottom)/2

        incoming = light_at_depth(ppfd,k,top)
        outgoing = light_at_depth(ppfd,k,bottom)
        intercepted = incoming-outgoing

        # Mean intercepted photon flux per leaf area.
        leaf_flux = intercepted/dl if dl > 0 else 0.0

        a = None
        if params is not None:
            a = light_response(leaf_flux,*params)
            total_a += a*dl

        rows.append({
            "layer":j+1,
            "lai_top":top,
            "lai_bottom":bottom,
            "lai_mid":mid,
            "incoming_ppfd":incoming,
            "outgoing_ppfd":outgoing,
            "intercepted_ppfd_ground":intercepted,
            "mean_intercepted_ppfd_leaf":leaf_flux,
            "net_assimilation_leaf":a,
        })

    transmitted = light_at_depth(ppfd,k,lai)
    intercepted = ppfd-transmitted

    return {
        "lai":lai,
        "extinction_coefficient":k,
        "incident_ppfd":ppfd,
        "transmitted_ppfd":transmitted,
        "intercepted_ppfd":intercepted,
        "intercepted_fraction":
            intercepted/ppfd if ppfd > 0 else None,
        "photon_balance_residual":
            ppfd-transmitted-sum(
                r["intercepted_ppfd_ground"] for r in rows
            ),
        "net_canopy_co2_umol_m2_s":
            total_a if params is not None else None,
        "photosynthesis_calibrated":
            params is not None,
        "layers":rows,
        "model":"homogeneous_beer_lambert",
    }

def analyze(data):
    data = data if isinstance(data,dict) else {}
    m = data.get("plant_morphology") or {}
    c = data.get("canopy_light_inputs") or {}

    if not isinstance(m,dict):
        m = {}

    if not isinstance(c,dict):
        c = {}

    result = {
        "status":"insufficient_evidence",
        "model_result":None,
        "scenarios":[],
        "findings_fa":[],
        "references":REFERENCES,
        "automatic_control":False,
    }

    lines = result["findings_fa"]

    # Reuse the canonical measured-first morphology calculation.
    from .plant_morphology import analyze as morphology
    area = morphology(m)
    lai = area["lai"]
    result["leaf_area_method"] = area["leaf_area_method"]

    ppfd = c.get("incident_ppfd")
    if ppfd is None:
        ppfd = data.get("ppfd_umol_m2_s")
    result["incident_ppfd_source"] = (
        "explicit_canopy_input" if c.get("incident_ppfd") is not None
        else "snapshot_ppfd"
    )

    k = c.get("extinction_coefficient")
    provenance = c.get("extinction_reference")

    if lai is None:
        lines.append(
            "برای تحلیل توزیع نور، شاخص سطح برگ لازم است."
        )
        return result

    if not isinstance(provenance,str) or not provenance.strip():
        lines.append(
            "ضریب خاموشی نور باید دارای مرجع یا کالیبراسیون باشد."
        )
        return result

    parameters = None

    ref = c.get("photosynthesis_reference")

    if isinstance(ref,str) and ref.strip():
        parameters = c.get("photosynthesis_parameters")

    row = integrate(ppfd,lai,k,parameters)

    if row is None:
        lines.append(
            "ورودی معتبر برای مدل توزیع نور کافی نیست."
        )
        return result

    result["model_result"] = row
    result["status"] = "conditional_model"
    result["extinction_reference"] = provenance
    result["photosynthesis_reference"] = ref if row["photosynthesis_calibrated"] else None

    lines.append(f"شاخص سطح برگ: {lai:.3f}")

    lines.append(
        f"نور عبوری از تاج پوشش: "
        f"{row['transmitted_ppfd']:.2f} میکرومول بر متر مربع بر ثانیه."
    )

    ratio = row["intercepted_fraction"]

    if ratio is not None:
        lines.append(
            f"سهم نور حذف‌شده از مسیر عبور در مدل: {100*ratio:.2f} درصد."
        )

    a = row["net_canopy_co2_umol_m2_s"]

    if a is not None:
        lines.append(
            f"فتوسنتز خالص مدل‌شده تاج پوشش: {a:.3f} "
            "میکرومول CO2 بر متر مربع زمین بر ثانیه."
        )
    else:
        lines.append(
            "بدون پارامترهای کالیبره پاسخ فتوسنتز به نور، "
            "نرخ جذب کربن محاسبه نمی‌شود."
        )

    # Conditional alternatives, not pruning prescriptions.
    for factor in (0.8,1.0,1.2):
        alternative = integrate(
            ppfd,lai*factor,k,parameters
        )

        if alternative is None:
            continue

        result["scenarios"].append({
            "lai_factor":factor,
            "lai":alternative["lai"],
            "transmitted_ppfd":
                alternative["transmitted_ppfd"],
            "intercepted_fraction":
                alternative["intercepted_fraction"],
            "net_canopy_co2_umol_m2_s":
                alternative["net_canopy_co2_umol_m2_s"],
        })

    lines.append(
        "سه سناریوی فرضی سطح برگ با شرایط ثابت نور "
        "برای مقایسه ظرفیت تاج پوشش محاسبه شدند."
    )

    lines.append(
        "مدل همگن است؛ پراکندگی نور، زاویه برگ، "
        "سایه ردیف‌ها و تغییرات مکانی CO2 "
        "به‌طور مستقل حل نشده‌اند."
    )

    return result

def report_lines(result):
    lines = list(result.get("findings_fa",[]))

    for row in result.get("scenarios",[]):
        a = row["net_canopy_co2_umol_m2_s"]

        text = (
            f"سناریوی LAI={row['lai']:.2f}: "
            f"نور عبوری={row['transmitted_ppfd']:.2f}"
        )

        if a is not None:
            text += f"؛ جذب خالص مدل‌شده CO2={a:.3f}"

        lines.append(text)

    return lines

def answer(question,result):
    q = str(question).lower()

    terms = (
        "نور","سایه","برگ","تاج پوشش",
        "فتوسنتز","هرس","lai","canopy",
        "light","photosynthesis"
    )

    if not any(term in q for term in terms):
        return None

    return chr(10).join(report_lines(result)) or None
