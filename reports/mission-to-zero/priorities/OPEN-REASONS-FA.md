# علت اولیه پرونده‌های باز V32
بر اساس شاهد تاریخی V31، نه ممیزی تازه سورس. دسته‌های ترکیبی باید به بندهای اتمی جدا شوند. هیچ شدت یا خط قطعی بدون شاهد تعیین نشده است.
| معیار | علت اولیه | اقدام محدود |
|---|---|---|
| G02 | DOC_ONLY / SOURCE_REVIEW | تطبیق سوابق |
| G04 | DOC_ONLY | تطبیق منابع |
| G05 | SOURCE_REVIEW | ردیابی مسیرهای حل‌گر؛ فقط تکرار اثبات‌شده |
| G06 | SOURCE_REVIEW | ممیزی ارجاعات API/state |
| G08 | SOURCE_REVIEW | کنترل و state خصوصی |
| G09 | SOURCE_REVIEW | اثبات نبود تماس زنده آب |
| G12 | TEST_ONLY / SOURCE_REVIEW | کنترل مخازن و گزارش؛ علم ثابت |
| G13 | SOURCE_REVIEW | منشأ gating گزارش؛ طراحی ثابت |
| G15 | SOURCE_REVIEW | مالکیت آب و منشأ شکست تاریخی |
| G24 | SOURCE_REVIEW | مصرف‌کنندگان و چرخه‌ها |
| G28 | SOURCE_REVIEW / TEST_ONLY | CSS باقی و PDF |
| G29 | SOURCE_REVIEW | منشأ شکست persistence و امنیت |
| G31 | TEST_ONLY / SOURCE_REVIEW | مرورگر و ناوبری |
| G33 | TEST_ONLY / SOURCE_REVIEW | کنترل و parity |
| G36 | DOC_ONLY / SOURCE_REVIEW | نقشه و pin/restore؛ اثر runtime بررسی شود |
| G41 | CODE_MISSING (گزارش‌شده) | بسته مستقل و minify ناقص |
| G45 | SOURCE_REVIEW / TEST_ONLY | گراف و حذف |
| G46 | TEST_ONLY / SOURCE_REVIEW | صف شکست و تفکیک ریشه |
| G48 | TEST_ONLY | رگرسیون عددی ثابت |
| G49 | TEST_ONLY | کمپین ورودی/خروجی |
| G50 | TEST_ONLY / ENV_BLOCKED | ساخت و مجوز/محیط |
| G51 | TEST_ONLY | benchmark و CI |
| G52 | ACCEPTANCE_ONLY / SOURCE_REVIEW | sweep نهایی |
| G54 | ACCEPTANCE_ONLY | پذیرش نهایی |

## موارد تکمیلی شناخته‌شده
G18 (با وجود وضعیت تاریخی IMPLEMENTED): کنترل EC/اسید و C14/C16 نیازمند بررسی و تکمیل موضعی؛ ایمنی P0، بدون فرمان فیزیکی.
صف 61 شکست V29 تاریخی است؛ 8 رفع گزارش‌شده V30 مستقل تأیید نشده.
قالب ثبت: ID / Owner / File:Line / Expected / Observed / Evidence / Reason / Severity / Action / Source status / Test status / Acceptance.
