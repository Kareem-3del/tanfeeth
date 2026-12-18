# نماذج جداول الكميات في اعتماد — حسب نوع الكراسة

آخر تحديث: 2026-12-17. المرجع لإضافة تنفيذ (الاستيراد في الخطوة ٦) ولكرّاسة تنفيذ (فصل «جدول الكميات والأسعار»).

## كيف يسمّي اعتماد الجدول

في خطوة «جداول الكميات» يعرض اعتماد نموذجًا لكل نوع جدول، ولكل نموذج «إضافة جدول» و«تحميل قالب فارغ».
اسم النموذج يجمع **نوع الجدول** و**نوع الكراسة**، بترتيبين رأيناهما:

- في صفحة الخطوة ٦ (زر «إضافة جدول»): `«المواد - تقنية معلومات»`، أي النوع ثم الكراسة.
- في الكراسة المطبوعة من اعتماد (فوق «اسم الجدول»): `«توريد عام المواد»`، `«صيانة وتشغيل القوى العاملة»`، أي الكراسة ثم النوع.

لذلك تطابق الإضافة **النوع أينما ورد في الاسم**، والأطول أولًا. «البند المحدد للمواد القابلة للتعويض» ليس «المواد».
والأعمدة لا تُحفظ في تنفيذ: الإضافة تقرأ رأس الجدول من قالب اعتماد الحي، ثم من رأس الجدول في الصفحة، وتطابق العناوين.

## ما تحقّقنا منه (من صفحات وكراسات اعتماد حقيقية)

| نوع الكراسة | نماذج الجداول | الأعمدة المميزة | المصدر |
|---|---|---|---|
| تقنية معلومات | القوى العاملة، المواد، المعدات والأجهزة، الخدمات والمخرجات | رمز الصنف، منتج من القائمة الإلزامية، الرمز الإنشائي، الكمية لكل سنة | صفحة الخطوة ٦ المحفوظة (منافسة 1119818) |
| الخدمات الاستشارية | الأربعة نفسها | «حالة الصنف» في الخدمات والمخرجات | `docs/product/boq-templates/` + كراسة 261139006109 |
| عام | «نموذج عام المواد» | بلد المنشأ، شهادة بلد المنشأ | كراسة 261139005967 |
| توريد عام | «توريد عام المواد» | بلد المنشأ، شهادة بلد المنشأ | كراسة 261139006567 |
| التشغيل والصيانة | «صيانة وتشغيل القوى العاملة»، «صيانة وتشغيل» (مواد)، «صيانة وتشغيل البند المحدد للمواد القابلة للتعويض» | القوى العاملة: المجموعة الرئيسية للمهن، المسمى الوظيفي، وصف البند (سعودي/غير سعودي)، أقل مؤهل للقبول، الحد الأدنى لسنوات الخبرة، العدد لكل سنة. المواد القابلة للتعويض: الفئة، البند، وصف البند، وحدة القياس، المواصفات، الكمية لكل سنة، بلا رمز صنف | كراسة 261139006593 |

الكراسات الحقيقية موجودة في `docs/updates/smart-fill-cycle-2026-11-26/*.zip` (مجلد «3 - أصل اعتماد»)، وكراسة 261139005967 في المجلد نفسه.

### أعمدة يكتبها المتنافس لا الجهة

«بلد المنشأ» و«شهادة بلد المنشأ»، وأعمدة الأسعار (سعر الوحدة، الإجمالي، الضريبة)، تبقى فارغة في ملف الجهة.
حقل `origin` في تنفيذ («وطني / أجنبي») **ليس** «بلد المنشأ» في اعتماد، فلا يُنقل إليه.

## ما لم نتحقق منه بعد

نماذج كراسات: الإعاشة، نظافة المدن، التشغيل والصيانة القائم على الأداء، تشغيل وصيانة الطرق، توريد الأدوية،
المستلزمات الطبية، التوريد العسكري، خدمات عام، الخدمات الهندسية (تصميم/إشراف)، إنشاءات عامة، إنشاء طرق،
المشاركة في الدخل، الاتفاقيات الإطارية الثلاث، ودراسة السعة والطلب ومكتب إدارة المشاريع.

- **نماذج وزارة المالية لا تذكرها.** نماذج الكراسات الـ٢٢ (روابطها في `booklet-model-documents.ts`) تقول في فقرة «جدول الكميات والأسعار» «ترفق الجداول المعدة» فقط. النماذج نفسها معرّفة داخل اعتماد.
- **الدليل لم يعد متاحًا.** «دليل المستخدم — جدول الكميات» (سبتمبر ٢٠٢٣) على موقع الوزارة يرد 404 اليوم.
- **ما تفعله الإضافة مع اسم لا تعرفه:** تقول في الشريط «نموذج … غير معروف لتنفيذ» ولا تستورد إليه. وحين يُفتح نموذج جديد في اعتماد، يُحفظ HTML صفحة الخطوة ٦ وتُضاف هنا أعماده.

## في تنفيذ

- أنواع الجداول (معالج v3 `BOQ_TABLE_TYPES`، الخادم `BOQ_TABLE_COLUMNS`): الأربعة، و«البند المحدد للمواد القابلة للتعويض» لكراسات التشغيل والصيانة.
- الكراسة تجمع الجداول تحت نوعها بترتيب اعتماد، ولكل جدول «اسم الجدول».
- حمولة الإضافة (`etimadBoq`) تكتب كل جدول بعناوين أعمدة اعتماد. رمز الصنف يأتي من سجل البنود (الدليل الموحد للتصنيف) ولا يُخمَّن.

## Item codes and automatic import (extension 0.5.4, 2026-12-17)

- Etimad rejects a whole BoQ file if any row in a form with «رمز الصنف» lacks an 8-digit code
  (verified live: «الرجاء ادخال رمز الصنف صحيح مكون من 8 ارقام»). القوى العاملة and
  البند المحدد للمواد القابلة للتعويض have no such column.
- Code order in the fill payload: code written in the row → code the user confirmed in Tanfeeth
  (`rowMeta.classificationCode`, dialog «رموز الأصناف لاعتماد») → the linked catalogue item's code →
  an item with the same name → the best suggestion from the unified classification guide
  (`POST /catalog/classifications/suggest`; text match, then AI picks among the candidates only).
  Suggested codes are counted per table (`suggestedItemCodes`), and the bar tells the user to review them before «حفظ».
- `window.Tender.QuantityTableItems` on live Etimad is the list of TABLES; `totalCount` is the row count of the open table.
- «إضافة جدول» = `addTable(formId, tenderId, years, groupId)` → GET `/Tender/AddNewTable` → opens the new table on the same page.
  Rename = POST `/Tender/UpdateTableName?tableId&tenderId&tableName` with `__RequestVerificationToken`.
- 0.5.4+ runs the whole step by itself once per competition per session: for each Tanfeeth table it reuses the open empty table, or (0.5.5) opens an existing tab still named «اسم الجدول» under its form, or
  table of its form or presses «إضافة جدول», waits for it, imports, renames it to the Tanfeeth table name, then moves on.
  Button «استيراد كل الجداول (N)» runs it again. It never presses «حفظ ومتابعة».
- 0.5.6: «ملفات المنافسة» attaches the booklet and contract form by itself once per competition per session, after Etimad's
  uploader is built. Etimad's uploader takes one file per pick (`_multiple = "False"`) and rebuilds its input after each
  pick, so files go one at a time into the current input. A file whose name is already attached is skipped.
- 0.5.7 (two review passes, tested offline on the saved Etimad pages; still to be checked on live Etimad):
  - Etimad's tabs are the record of what is imported. A table counts as done only if the Etimad tab id we saved is still
    under its form (a deleted table, or another Etimad tender, is imported again). A tab with the table's name is opened
    first: rows in it = already imported, skipped; empty = imported into.
  - A table is "empty" only after three equal readings with no loading screen, no Vue items and no drawn rows; the page
    bridge also refuses to import into a table with drawn rows.
  - The table is renamed before the import, so an import Etimad finishes after our 150 s wait is not imported twice.
  - The run keeps its project snapshot; switching project mid-run stops it without writing into the other project.
  - Page-level failures (no xlsx reader, no header, table changed, timeout) stop the run; Etimad rejecting one table does not.
  - Attachments: each file is tracked by the new upload-list entry it creates, failed uploads do not count as attached,
    names Etimad shortens («أول...آخر») still match, and the bar always leaves its busy state.
  - Same-name tables are numbered «(n)» by order; inserting one before another in Tanfeeth and resending can shift the
    numbers (needs a stable table id from the backend).
