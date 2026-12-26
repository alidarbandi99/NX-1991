"""Session state only selects a topic. It cannot supply observations or conclusions."""
import hashlib
import json
import re
import unicodedata


def respond(question, result, session=None, previous=None, scenario=None):
    text=unicodedata.normalize("NFKC",question).translate(str.maketrans("يك‌","یک ")).strip().casefold()
    if not text:
        raise ValueError("Empty question")
    identity=hashlib.sha256(json.dumps(result,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
    session=session if isinstance(session,dict) and session.get("identity")==identity else {}
    rows=result["evidence"]
    keys=[key for key in rows if re.search(r"(?<![a-z0-9_])"+re.escape(key.casefold())+r"(?![a-z0-9_])",text)
          or any(word in text for word in ALIASES.get(key,()))]
    if not keys and any(w in text for w in ("همون","چرا","دومی","اولی","منبع","بعدش","مطمئن","دقت")):
        keys=[k for k in session.get("keys",[]) if isinstance(k,str) and k in rows] if isinstance(session.get("keys"),list) else []
        if "دومی" in text: keys=keys[1:2]
        if "اولی" in text: keys=keys[:1]
    lines=[]
    requested=[k for k,words in ALIASES.items() if k not in rows and (
        re.search(r"(?<![a-z0-9_])"+re.escape(k.casefold())+r"(?![a-z0-9_])",text)
        or any(w in text for w in words))]
    if requested:
        lines.append("برای این شاخص‌ها نتیجه قابل تفسیر در دسترس نیست — "+"، ".join(requested))
    if any(w in text for w in ("روند","قبلی","پیشین")) and previous is None:
        lines.append("برای تحلیل تغییر، یک نمونه پیشین هم‌مبنا انتخاب کنید.")
    if any(w in text for w in ("علت","چرا","تعارض","تناقض","استدلال")):
        for path in sorted(result["causal_paths"],key=lambda p:-len(p["path"]))[:2]:
            lines.append("فرضیه مشروط بر شواهد — "+" ← ".join(path["path"]))
    if any(w in text for w in ("مدل","روش","dris","cnd")):
        for name,model in result["model_selection"].items():
            if isinstance(model,dict):
                lines.append(name+" — "+("رتبه‌بندی نسبی "+"، ".join(model["ranking"]) if model["available"] else "ناموجود، "+str(model["reason"])))
            elif model is not None:
                lines.append(f"{name} — {model}")
    if not keys:
        keys=[] if requested else list(rows)[:5]
        lines.extend(result["report_fa"][:3])
    for key in keys[:10]:
        r=rows[key]
        lines.append(f"{key} — {r['value']:.6g} {r['unit']}، {r['label']}")
        if r.get("nearest_boundary") is not None:
            lines.append(f"فاصله علامت‌دار تا نزدیک‌ترین مرز {r['distance']:+.4g} {r['unit']}")
        if r.get("interval") is not None:
            lo,hi=r["interval"]
            lines.append(f"بازه با خطای اعلامی {lo:.5g} تا {hi:.5g} {r['unit']}")
        elif any(w in text for w in ("دقت","خطا","مطمئن")):
            lines.append("دامنه خطای اندازه‌گیری اعلام نشده است.")
        if r["source"] and any(w in text for w in ("منبع","مرجع","چرا","source")):
            lines.append(str(r["source"]))
    for label, other in (("روند نسبت به نمونه پیشین",previous),("تغییر فرضی نسبت به نمونه فعلی",scenario)):
        if other is None:
            continue
        if result["scope"]!=other["scope"]:
            lines.append("زمینه یا مرجع نمونه‌ها متفاوت است. مقایسه متوقف شد.")
            continue
        if other["joint_blocked"]:
            lines.append("نمونه مقایسه‌ای نیز نیازمند بازبینی است.")
        changes=[]
        for k,r in rows.items():
            b=other["evidence"].get(k)
            if not b or any(r[z]!=b[z] for z in ("unit","method","source")):
                continue
            if r["cuts"]!=b["cuts"]:
                lines.append(f"{k} — مرزهای ارزیابی تغییر کرده‌اند؛ طبقه‌ها هم‌مبنا نیستند.")
                continue
            old,new=(b,r) if label.startswith("روند") else (r,b)
            if new["value"]!=old["value"] or k in keys:
                changes.append(f"{k} {new['value']-old['value']:+.5g} {r['unit']}، {old['label']} ← {new['label']}")
        lines.append(label+"، "+("؛ ".join(changes) or "شاخص هم‌مبنا موجود نیست."))
        if other is scenario:
            lines.append("ارزیابی دوباره سناریو، "+other["report_fa"][0])
    if any(w in text for w in ("چرا","اولویت","راهکار","چه کنم","عامل","مقایسه","اگر","جایگزین")):
        for option in result["alternatives"][:4]:
            lines.extend([option["review"],option["consequence"]])
    if result["joint_blocked"]:
        lines.append("توصیه ترکیبی تا رفع ناسازگاری یا ابهام اندازه‌گیری متوقف است.")
    if result["missing"]:
        lines.append("نتیجه یا تأیید "+result["missing"][0]+" را دارید؟")
    return dict(answer_fa="\n".join(dict.fromkeys(x for x in lines if x)),
                session=dict(identity=identity,keys=keys[:10]),automatic_execution=False,actuator_commands=[])

ALIASES = {'EC': ['شوری'], 'P': ['فسفر'], 'K': ['پتاسیم'], 'OC': ['کربن آلی'], 'OM': ['ماده آلی'], 'pH': ['اسیدیته'], 'penetration_resistance': ['تراکم', 'فشردگی'], 'N_total': ['ازت', 'نیتروژن'], 'CEC': ['تبادل کاتیونی']}
