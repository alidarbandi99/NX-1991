"""Compose independent climate reasoning into a downloadable report."""
from .report_conflicts import build_management_report
from .report_organization import deduplicate


def production_report(result):
    report = build_management_report(result)
    reading = result.get('reading') or {}
    plans = report['management_resolution']['management_plan']
    findings = report['physiological_interactions']
    lines = [report['title_fa'], f"محصول: {report['crop_fa'] or 'ثبت نشده'} | دوره: {report['period_fa'] or 'ثبت نشده'}", report['executive_summary_fa']]
    if findings:
        lines.append('تحلیل یکپارچه فیزیولوژیک')
        for item in findings:
            lines.append(item['diagnosis_fa'])
    if plans:
        lines.append('برنامه مدیریت هماهنگ به ترتیب اولویت')
        for index, item in enumerate(plans, 1):
            lines.append(f"{index}. {item['recommendation_fa']}")
    lines.append('توصیه‌های تکمیلی سیستم خبره')
    lines.extend(deduplicate([x['text_fa'] for x in report['prioritized_actions']] + report['management_plan_fa']))
    lines.append('تفسیر عددی و محدوده‌های مرجع')
    lines.extend(x['interpretation_fa'] for x in report['numeric_interpretation'])
    lines.append(report['reference_scope_fa'])
    if report['combined_analysis_fa']:
        lines.append('تحلیل‌های تکمیلی')
        lines.extend(report['combined_analysis_fa'])
    lines.append('ارزیابی مجدد: پس از اصلاح شرایط، دما، رطوبت و در صورت امکان دمای برگ را دوباره اندازه‌گیری کنید. تغییر هم‌زمان چند متغیر باید با توجه به پاسخ واقعی گلخانه ارزیابی شود.')
    if reading.get('leaf_temp_c') is None:
        lines.append('دمای برگ ثبت نشده است؛ ارزیابی مستقیم میعان سطح برگ و VPD برگ محدود است.')
    if reading.get('rootzone_vwc_percent') is None:
        lines.append('رطوبت بستر ثبت نشده است؛ از اقلیم هوا به تنهایی نمی‌توان نیاز آبیاری را تعیین کرد.')
    lines.append('این گزارش توصیه کارشناسی است و فرمان خودکار تجهیزات صادر نمی‌کند.')
    refs = deduplicate(report['references'] + [x['reference'] for x in report['numeric_interpretation'] if x.get('reference')])
    if refs:
        lines.append('مراجع علمی و محدوده‌های مورد استفاده')
        lines.extend(refs)
    report['references'] = refs
    report['pdf_lines_fa'] = deduplicate(lines)
    return report
