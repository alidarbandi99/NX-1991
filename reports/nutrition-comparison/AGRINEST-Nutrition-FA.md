# گزارش مستقل موتور تغذیه و تخصیص مخازن AGRINEST

۲۱ دسامبر ۲۰۲۶ • مبنای سورس fefd0ce7 • بانک ۷۹ کود و ۱۰۳ فرمول

هر هشت مقایسهٔ عددی، غلظت عناصر را با اختلاف کمتر از ۰٫۰۰۰۰۰۰۰۲ میلی‌گرم بر لیتر بازتولید کردند. هر هشت نتیجه در وضعیت پیش‌نویس باقی ماندند. در ۵۴ طرح آماده‌سازی، موازنهٔ جرمی برقرار بود. این بررسی، ایمنی تزریق، رسوب، عملکرد تجهیزات یا مناسب بودن نسخه برای مزرعه را تأیید نمی‌کند.

## حل مستقل با همان داده‌ها

آنالیزها از گزارش‌های آزمایشگاهی موجود در سورس انتخاب شدند. مقادیر زیر حد تشخیص و Trace در محاسبه سهم عددی ندارند و به معنی صفر اندازه‌گیری‌شده نیستند. ۲۱۶۶۷ در جدول آزمایشگاه با شمارهٔ ۲۱۱۶۶۷ هم آمده است. سهم نیترات بر پایهٔ نیتروژن و سهم سولفات بر پایهٔ گوگرد کنترل شد. جرم مولی و آنالیز کودها مشترک بود. ماتریس سهم عناصر مستقیماً از CSV ساخته شد. در آزمون اول حل مستقل BVLS و در هفت آب با کلر بالاتر از حد داخلی ۷۰، حل مستقل برنامه‌ریزی خطی با متغیرهای انحراف مثبت و منفی به‌کار رفت. در این انتخاب کودها، کلر اضافی آب ثابت بود. مقایسه با کمترین مربعات بدون قید در این هفت مورد معتبر نبود.

|آزمون و داده|آب|فرمول|لیتر|بیشترین اختلاف دو حل mg/L|بیشترین فاصله از هدف mg/L|وضعیت|
|---|---|---|---:|---:|---|---|
|[solver-1](solver-1.json)|21666|p53_|1000|2.84e-14|Ca +15.900|draft_only|
|[solver-2](solver-2.json)|20885|p51_|1000|8.53e-14|Ca +43.791|draft_only|
|[solver-3](solver-3.json)|20857|p52_|500|1.14e-13|Ca +52.440|draft_only|
|[solver-4](solver-4.json)|20909|p54_|2000|1.87e-08|Cl +178.000|draft_only|
|[solver-5](solver-5.json)|20926|CUCUMBER_02|750|2.84e-14|S +18.891|draft_only|
|[solver-6](solver-6.json)|20933|CORNELL|1000|2.84e-14|S +61.132|draft_only|
|[solver-7](solver-7.json)|20934|p56_|1500|2.84e-14|K +145.275|draft_only|
|[solver-8](solver-8.json)|21667|p53_|1000|2.84e-14|S +270.750|draft_only|

در آب ۲۱۶۶۶، گوگرد آب ۴۱٫۷۲۴ و بور ۰٫۶۰۰ در برابر هدف ۳۲ و ۰٫۱۰۸ است. افزودن کود به حجم ثابت این بیشبود را رفع نمی‌کند. در آب ۲۰۹۰۹ دو ترکیب نیترات و سولفات پتاسیم و منیزیم با وجود اختلاف تا ۸۹۴٫۶ گرم برای یک کود، غلظت تقریباً یکسان دادند. مشابهت عددی برای تشخیص برتری اقتصادی یا سازگاری فیزیکی کافی نیست.

## بازسازی تخصیص یارا

مرجع [چاپ پنجم یارا، ژانویه ۲۰۲۶](https://www.yara.be/contentassets/8845374c86734386b7362c263ab25d43/nutrient-solutions-for-greenhouse-crops-v5.pdf) و دو تصویر ارسالی صفحات ۴۷ و ۵۳ است. حجم هر مخزن ۱۰۰۰ لیتر، ضریب ۱۰۰، حجم نهایی ۱۰۰۰۰۰ لیتر و آب ورودی ۲۱۶۶۶ است. مبنای آب مخزن طبق فرض موتور بدون یون است. در حالت مستقیم مخزن مادر وجود ندارد.

|صفحه|محصول و بستر|نیترات پتاسیم کتاب A / B، کیلوگرم|تخصیص خودکار A / B|تفاوت جای سایر مواد|
|---|---|---|---|---|
|42|خیار خنثی|18 / 55|17.5910 / 55.4090|—|
|45|بادمجان خنثی|36 / 28|9.1390 / 54.8610|نیترات منیزیم در A|
|47|بادمجان خاکی|11 / 24|11.2445 / 23.7555|—|
|51|فلفل خنثی|0 / 51|0.0000 / 51.0000|—|
|53|فلفل خاکی|14 / 27|14.2445 / 26.7555|—|
|54|گوجه خنثی|23 / 20|21.3280 / 21.6720|بوراکس در A|
|55|گوجه آلی|20 / 19|17.9165 / 21.0835|—|
|56|گوجه خاکی|25 / 26|25.2445 / 25.7555|—|

تقسیم خودکار بار مخازن می‌تواند با اعداد گرد شدهٔ کتاب متفاوت باشد. در صفحات ۴۷، ۵۳ و ۵۶ تقسیم صریح کتاب دقیقاً بازسازی شد. در آزمون ۱۲ مخزن دستی، نیترات پتاسیم بین چهار مخزن آخر تقسیم شد. در تخصیص خودکار، خالی ماندن بعضی مخازن مجاز است. هم‌مخزنی سولفات منیزیم با فسفات در B به علت نامعلوم بودن pH مخزن نیازمند بررسی است. همهٔ محاسبات این بخش با بررسی تفصیلی شیمی رسوب غیرفعال اجرا شدند.

محصولات از بانک بر اساس آنالیز انتخاب شدند. بوراکس نظری بانک حدود ۱۱٫۳۴٪ بور و مولیبدات سدیم ۳۹٫۶۵٪ مولیبدن دارد. در صفحات ۵۴ و ۵۵ فقط در محیط آزمون از ترکیب نظری CaCl₂ بی‌آب استفاده شد. [اروند پرک](https://arvandparak.com/محصولات/کلسیم-کلراید/) خلوص بالای ۹۴٪ را ذکر می‌کند و [مشخصات کم‌کرافت](https://chemkraft.ir/wp-content/uploads/2024/11/Calcium-Chloride-94-Fa.pdf) مربوط به گرید ۹۴٪ است. این مشخصات برای ثبت معادل دقیق مادهٔ نظری در بانک کافی نیستند. هیچ محصولی جایگزین یا اضافه نشد.

## پیوست نتایج

هر پیوند جزئیات محصول، دوز، مخزن، سهم آب، موازنه و هشدار را نشان می‌دهد. auto تخصیص مقدار کتاب، fixed تخصیص صریح و solve حل مجدد با آب واقعی است. اختلاف ستون آخر بین غلظت حل و غلظت بازسازی‌شده پس از تحویل است.

|پرونده|مخزن فعال|آب حامل L|موازنه|وضعیت کاربرد|بیشترین اختلاف تحویل mg/L|
|---|---:|---:|---|---|---:|
|[yara-42-ab-auto](yara-42-ab-auto.json)|2|98000.00|balanced|—|—|
|[yara-42-ab-solve](yara-42-ab-solve.json)|2|98000.00|balanced|draft_only|1.14e-13|
|[yara-42-direct-auto](yara-42-direct-auto.json)|0|100000.00|balanced|—|—|
|[yara-42-direct-solve](yara-42-direct-solve.json)|0|100000.00|balanced|draft_only|2.84e-14|
|[yara-42-multi-auto](yara-42-multi-auto.json)|3|97000.00|balanced|—|—|
|[yara-42-multi-solve](yara-42-multi-solve.json)|3|97000.00|balanced|draft_only|5.68e-14|
|[yara-45-ab-auto](yara-45-ab-auto.json)|2|98000.00|balanced|—|—|
|[yara-45-ab-solve](yara-45-ab-solve.json)|2|98000.00|balanced|draft_only|8.53e-14|
|[yara-45-direct-auto](yara-45-direct-auto.json)|0|100000.00|balanced|—|—|
|[yara-45-direct-solve](yara-45-direct-solve.json)|0|100000.00|balanced|draft_only|7.11e-15|
|[yara-45-multi-auto](yara-45-multi-auto.json)|3|97000.00|balanced|—|—|
|[yara-45-multi-solve](yara-45-multi-solve.json)|3|97000.00|balanced|draft_only|5.68e-14|
|[yara-47-ab-auto](yara-47-ab-auto.json)|2|98000.00|balanced|—|—|
|[yara-47-ab-fixed](yara-47-ab-fixed.json)|2|98000.00|balanced|—|—|
|[yara-47-ab-solve](yara-47-ab-solve.json)|2|98000.00|balanced|draft_only|2.84e-14|
|[yara-47-direct-auto](yara-47-direct-auto.json)|0|100000.00|balanced|—|—|
|[yara-47-direct-solve](yara-47-direct-solve.json)|0|100000.00|balanced|draft_only|1.42e-14|
|[yara-47-multi-auto](yara-47-multi-auto.json)|3|97000.00|balanced|—|—|
|[yara-47-multi-fixed](yara-47-multi-fixed.json)|12|88000.00|balanced|—|—|
|[yara-47-multi-solve](yara-47-multi-solve.json)|2|98000.00|balanced|draft_only|2.84e-14|
|[yara-51-ab-auto](yara-51-ab-auto.json)|2|98000.00|balanced|—|—|
|[yara-51-ab-solve](yara-51-ab-solve.json)|2|98000.00|balanced|draft_only|2.84e-14|
|[yara-51-direct-auto](yara-51-direct-auto.json)|0|100000.00|balanced|—|—|
|[yara-51-direct-solve](yara-51-direct-solve.json)|0|100000.00|balanced|draft_only|2.84e-14|
|[yara-51-multi-auto](yara-51-multi-auto.json)|3|97000.00|balanced|—|—|
|[yara-51-multi-solve](yara-51-multi-solve.json)|3|97000.00|balanced|draft_only|5.68e-14|
|[yara-53-ab-auto](yara-53-ab-auto.json)|2|98000.00|balanced|—|—|
|[yara-53-ab-fixed](yara-53-ab-fixed.json)|2|98000.00|balanced|—|—|
|[yara-53-ab-solve](yara-53-ab-solve.json)|2|98000.00|balanced|draft_only|2.84e-14|
|[yara-53-direct-auto](yara-53-direct-auto.json)|0|100000.00|balanced|—|—|
|[yara-53-direct-solve](yara-53-direct-solve.json)|0|100000.00|balanced|draft_only|2.84e-14|
|[yara-53-multi-auto](yara-53-multi-auto.json)|3|97000.00|balanced|—|—|
|[yara-53-multi-fixed](yara-53-multi-fixed.json)|12|88000.00|balanced|—|—|
|[yara-53-multi-solve](yara-53-multi-solve.json)|2|98000.00|balanced|draft_only|2.84e-14|
|[yara-54-ab-auto](yara-54-ab-auto.json)|2|98000.00|balanced|—|—|
|[yara-54-ab-solve](yara-54-ab-solve.json)|2|98000.00|balanced|draft_only|1.14e-13|
|[yara-54-direct-auto](yara-54-direct-auto.json)|0|100000.00|balanced|—|—|
|[yara-54-direct-solve](yara-54-direct-solve.json)|0|100000.00|balanced|draft_only|2.84e-14|
|[yara-54-multi-auto](yara-54-multi-auto.json)|3|97000.00|balanced|—|—|
|[yara-54-multi-solve](yara-54-multi-solve.json)|3|97000.00|balanced|draft_only|5.68e-14|
|[yara-55-ab-auto](yara-55-ab-auto.json)|2|98000.00|balanced|—|—|
|[yara-55-ab-solve](yara-55-ab-solve.json)|2|98000.00|balanced|draft_only|8.53e-14|
|[yara-55-direct-auto](yara-55-direct-auto.json)|0|100000.00|balanced|—|—|
|[yara-55-direct-solve](yara-55-direct-solve.json)|0|100000.00|balanced|draft_only|5.68e-14|
|[yara-55-multi-auto](yara-55-multi-auto.json)|3|97000.00|balanced|—|—|
|[yara-55-multi-solve](yara-55-multi-solve.json)|3|97000.00|balanced|draft_only|1.14e-13|
|[yara-56-ab-auto](yara-56-ab-auto.json)|2|98000.00|balanced|—|—|
|[yara-56-ab-fixed](yara-56-ab-fixed.json)|2|98000.00|balanced|—|—|
|[yara-56-ab-solve](yara-56-ab-solve.json)|2|98000.00|balanced|draft_only|4.26e-14|
|[yara-56-direct-auto](yara-56-direct-auto.json)|0|100000.00|balanced|—|—|
|[yara-56-direct-solve](yara-56-direct-solve.json)|0|100000.00|balanced|draft_only|2.84e-14|
|[yara-56-multi-auto](yara-56-multi-auto.json)|3|97000.00|balanced|—|—|
|[yara-56-multi-fixed](yara-56-multi-fixed.json)|12|88000.00|balanced|—|—|
|[yara-56-multi-solve](yara-56-multi-solve.json)|3|97000.00|balanced|draft_only|1.42e-14|

## سهم کلراید آب در نسخه‌های گوجه

در صفحات ۵۴ و ۵۵ با آب ۲۱۶۶۶، بازسازی دوز ثابت ۶ کیلوگرم کلرید کلسیم بی‌آب در ۱۰۰ هزار لیتر و حل مجدد با همین آب نتایج زیر را داشتند. اعداد کلراید بر حسب mg/L هستند.

|روش|دوز ثابت کتاب|حل مجدد|کلرید کلسیم در حل مجدد|
|---|---:|---:|---:|
|A/B|۸۳٫۶۰۸|۴۵٫۲۷۶|صفر|
|چندمخزنی|۸۳٫۱۴۶|۴۴٫۸۱۴|صفر|
|مستقیم|۸۴٫۵۳۲|۴۶٫۲۰۰|صفر|

کاهش نسبت به آب ورودی ۴۶٫۲ در دو روش اول از جایگزینی بخشی از آب حامل با آب بدون یون مخزن ناشی می‌شود. در هفت نمونه از هشت نمونهٔ انتخابی، کلراید آب از معیار داخلی ۷۰ بیشتر بود. این نمونه‌ها نمایندهٔ تمام آب‌های ایران نیستند. انتخاب محصول باید بر پایهٔ آنالیز همان منبع و محدودیت‌های نسخه باشد.
