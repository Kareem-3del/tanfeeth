# Tanfeeth — Binding Rules / القواعد المُلزِمة

> These rules are **binding** for every contributor, feature, and AI agent working
> on Tanfeeth. They are derived from the FRD, the Flow & Functions workbook, and the
> non‑functional requirements. They are referenced from the root `CLAUDE.md`. When a
> rule and a quick implementation conflict, **the rule wins** — raise it, don’t work
> around it. Full context: [`PRODUCT.en.md`](./PRODUCT.en.md) · [`PRODUCT.ar.md`](./PRODUCT.ar.md).
>
> هذه القواعد **مُلزِمة** لكل مساهم وميزة ووكيل ذكاء اصطناعي يعمل على «تنفيذ». وهي
> مشتقّة من الـFRD ومصنّف التدفق والمتطلبات غير الوظيفية، ومُشار إليها من `CLAUDE.md`
> الجذري. عند تعارض قاعدة مع حلٍّ سريع، **تُقدَّم القاعدة** — أثرها ولا تلتفّ عليها.

---

### R‑01 — Workflow integrity / سلامة سير العمل
**EN:** Every state change is a **gated transition** in the workflow engine: allowed
only for the owning role(s) and only when the stage’s business rules pass. Never
mutate a competition/contract state by a side path. Model the 10 main‑path stages
and the exceptional paths exactly as in `PRODUCT`.
**AR:** كل تغيير حالة هو **انتقال محكوم** في محرك سير العمل: مسموح فقط للدور المالك
وعند استيفاء قواعد المرحلة. لا تُغيّر حالة منافسة/عقد عبر مسار جانبي. والتزم بالمراحل
العشر والمسارات الاستثنائية كما في `PRODUCT`.

### R‑02 — Audit everything / دقّق كل شيء
**EN:** Every transition and impactful action is written to an **immutable audit
log**: actor, timestamp, action, and state before/after. No silent state changes.
**AR:** يُسجَّل كل انتقال وإجراء ذي أثر في **سجل تدقيق غير قابل للتلاعب**: الفاعل،
الوقت، الإجراء، والحالة قبل/بعد. لا تغييرات صامتة.

### R‑03 — Human‑in‑the‑loop (HITL) is mandatory / الإشراف البشري إلزامي
**EN:** No AI output with **financial, contractual, or regulatory** impact is acted
upon without **explicit human review + approval**. Every AI recommendation must ship
with **explainability** (why it was produced). AI assists; humans decide.
**AR:** لا يُنفَّذ أي مخرَج للذكاء الاصطناعي ذي أثر **مالي أو تعاقدي أو تنظيمي** دون
**مراجعة واعتماد بشري صريح**. وكل توصية آلية تُرفق بـ**تفسيرها**. الذكاء يساعد،
والبشر يقرّرون.

### R‑04 — RBAC & the CDM access rule / الصلاحيات وقاعدة وصول CDM
**EN:** Access is **permission‑based**. The **Contract Dept Manager (CDM)** has
permanent default access to all actions on the department’s orders. **Assignment**
transfers the *action* permission to the assignee while CDM access remains.
**AR:** الوصول **قائم على الصلاحيات**. لـ**مدير العقود والمشتريات (CDM)** وصول دائم
افتراضي لكل إجراء على طلبات إدارته. و**الإسناد** ينقل صلاحية *الإجراء* للمُسنَد إليه
مع بقاء صلاحية CDM.

### R‑05 — Standard actions / الإجراءات القياسية
**EN:** Stage actions are drawn from the canonical set — **Confirm, Reject,
Return‑with‑comment, Edit, Assign, Comment, Sign** — and each is permission‑checked
and audited. Don’t invent per‑screen bespoke verbs.
**AR:** إجراءات المراحل من المجموعة المعيارية — **اعتماد، رفض، إرجاع مع تعليق، تعديل،
إسناد، تعليق، توقيع** — وكلٌّ مُتحقَّق من صلاحيته ومُدقَّق. لا أفعال مخصّصة لكل شاشة.

### R‑06 — BR‑01: configurable 5M split / فصل المستندات عند 5 ملايين
**EN:** When the budget is set, value **> 5M SAR** ⇒ split technical & financial
documents; otherwise merge. The threshold is **configurable** in the rules engine,
never hard‑coded.
**AR:** عند تحديد الميزانية، القيمة **> 5 ملايين ريال** ⇐ فصل المستندين الفني
والمالي؛ وإلا الدمج. والحدّ **قابل للتهيئة** في محرك القواعد، لا ثابتاً في الكود.

### R‑07 — BR‑02: commencement branches by project type / تفرّع المباشرة
**EN:** Commencement follows project type: **Supply** ⇒ direct commencement letter;
**Maintenance** ⇒ adds site‑handover minute + site‑handover committee approval.
**AR:** تتبع المباشرة نوع المشروع: **توريد** ⇐ خطاب مباشرة مباشر؛ **صيانة** ⇐ إضافة
محضر استلام موقع + اعتماد لجنة استلام الموقع.

### R‑08 — Etimad/Nafath/MoF are the source of truth / المنصات الوطنية مصدر الحقيقة
**EN:** **Etimad, Nafath, and the Ministry of Finance** are **critical** integrations.
Authentication is via Nafath; competitions are published and offers received via
Etimad; budget/examination via MoF. **Reflect Etimad/MoF state in Tanfeeth and
vice‑versa** — never let the two drift. Design for their contracts, not mocks.
**AR:** **اعتماد ونفاذ ووزارة المالية** تكاملات **حرجة**. المصادقة عبر نفاذ؛ ونشر
المنافسات واستلام العروض عبر اعتماد؛ والميزانية/الفحص عبر المالية. **اعكس حالة اعتماد/
المالية في تنفيذ والعكس** — دون انفصال بينهما. صمّم لعقودها لا لمحاكاتها.

### R‑09 — Official correspondence gets a reference / المراسلات الرسمية برقم مرجعي
**EN:** Any official external letter/correspondence must obtain a **reference number
& date** via the Incoming & Outgoing department integration before it leaves the
entity. No external letter without a reference.
**AR:** أي خطاب/مراسلة خارجية رسمية يجب أن تحصل على **رقم وتاريخ مرجعي** عبر تكامل
الوارد والصادر قبل خروجها. لا خطاب خارجي بلا مرجع.

### R‑10 — Data residency & security / إقامة البيانات والأمن
**EN:** Host **inside Saudi Arabia**; encrypt sensitive data at‑rest/in‑transit;
comply with **NCA/CST**. Never log or expose secrets, national IDs, or full
financial credentials.
**AR:** الاستضافة **داخل المملكة**؛ تشفير البيانات الحسّاسة عند التخزين/النقل؛ التوافق
مع **NCA/CST**. لا تُسجّل أو تكشف الأسرار أو الهويات الوطنية أو بيانات مالية كاملة.

### R‑11 — One entity per deployment / جهة واحدة لكل نشر
**EN:** Tanfeeth is **not SaaS and not multi‑tenant**. Each government entity gets its
own isolated deployment (API + frontend + database). Inside a deployment there is
exactly one entity; its identity lives in the **entity profile** (`/settings/entity-profile`).
Do not add organizations, memberships, tenant scoping, `organization_id` columns or
subscription concepts.
**AR:** تنفيذ **ليست SaaS ولا متعدّدة المستأجرين**. لكل جهة حكومية نشرٌ مستقلّ (خادم
وواجهة وقاعدة بيانات). داخل النشر جهةٌ واحدة، وهويّتها في **ملف الجهة**. لا تُضِف
منظّماتٍ ولا عضوياتٍ ولا عزلَ مستأجرين ولا أعمدة `organization_id` ولا اشتراكات.

### R‑12 — Bilingual, RTL‑first, localized / ثنائية اللغة وRTL والتوطين
**EN:** Arabic (RTL) + English are first‑class everywhere; no hard‑coded user‑facing
strings. Support **Hijri + Gregorian** calendars and **SAR**. Use logical
(RTL‑aware) layout. (See the frontend i18n rule in the root `CLAUDE.md`.)
**AR:** العربية (RTL) والإنجليزية من الدرجة الأولى في كل مكان؛ لا نصوص مكتوبة بثبات
للمستخدم. ودعم **الهجري والميلادي** و**الريال**. واستخدم تخطيطاً منطقياً مراعياً
للـRTL. (راجع قاعدة i18n للواجهة في `CLAUDE.md`.)

### R‑13 — Configurable engine over hard‑coding / محرك قابل للتهيئة لا كود ثابت
**EN:** Thresholds, approval chains, document‑split rules, and stage gates live in
the **configurable rules/workflow engine**, not scattered in code. New entities
reuse the engine; they don’t fork a parallel flow.
**AR:** الحدود وسلاسل الاعتماد وقواعد فصل المستندات وبوابات المراحل في **محرك القواعد/
سير العمل القابل للتهيئة**، لا مبعثرةً في الكود. والجهات الجديدة تعيد استخدام المحرك
ولا تنشئ تدفّقاً موازياً.

### R‑14 — Traceability to requirements / التتبّع للمتطلبات
**EN:** Tie new work to a requirement ID (`FR-WF/EX/FT/CM/CT/HM/AI/V30`). If a
behavior isn’t in `PRODUCT`/the FRD, document it there first — don’t invent silent
domain behavior.
**AR:** اربط كل عمل جديد بمعرّف متطلب (`FR-WF/EX/FT/CM/CT/HM/AI/V30`). وإن لم يكن
السلوك في `PRODUCT`/الـFRD، فوثّقه هناك أولاً — لا تخترع سلوكاً مجالياً صامتاً.

### R‑15 — One domain model / نموذج مجال واحد
**EN:** Roles, stages, committees, and documents map to the single domain defined in
`PRODUCT`. Don’t introduce parallel role names, statuses, or lifecycles; extend the
canonical ones.
**AR:** الأدوار والمراحل واللجان والمستندات تنعكس على المجال الواحد في `PRODUCT`. لا
تُدخل أسماء أدوار أو حالات أو دورات حياة موازية؛ بل وسّع المعياري منها.

### R‑16 — Verify before claiming done / تحقّق قبل ادّعاء الإنجاز
**EN:** A workflow/integration/AI feature is “done” only when its transitions,
permissions, and audit entries are exercised and observed — not when it compiles.
Especially for impactful actions, demonstrate the gated path end‑to‑end.
**AR:** لا تُعدّ ميزة سير عمل/تكامل/ذكاء اصطناعي «منجزة» إلا بعد تشغيل ومعاينة
انتقالاتها وصلاحياتها وسجلات تدقيقها — لا بمجرّد نجاح البناء. وبخاصة للإجراءات ذات
الأثر، أثبت المسار المحكوم من طرف إلى طرف.

### R‑17 — Fixed permission catalog / كتالوج الصلاحيات ثابت (v2)
**EN:** Permissions are a seeded, closed catalog (operational `resource.action`
keys + the Etimad permission matrix v6). There is **no runtime permission
creation** — no page, no API. Administration composes roles from the catalog
only; new keys enter through the seed catalog in code review.
**AR:** الصلاحيات كتالوج مُغلق يُزرع مع النظام (المفاتيح التشغيلية
`resource.action` + مصفوفة صلاحيات اعتماد v6). **لا إنشاء صلاحيات وقت التشغيل**
— لا صفحة ولا API. الإدارة تكون بتركيب الأدوار من الكتالوج فقط، والمفاتيح
الجديدة تدخل عبر كتالوج الزرع بمراجعة كود.

### R‑18 — Annual plan runs on the announcement cycle / الخطة السنوية بدورة الإعلان (v2)
**EN:** The annual plan is assembled through announce → department submissions →
department‑manager approval → review → final approval. The submission window
state is **derived from server time on every request** (never stored, no
scheduler). Plans may target the current year up to five years ahead — never a
past year. A manager never decides an item they submitted themselves. Announcing
notifies every active user (in‑app + email). See `FR‑PL‑001…014`.
**AR:** تُبنى الخطة السنوية بدورة: إعلان → تقديم الإدارات → اعتماد مدير الإدارة
→ مراجعة → اعتماد نهائي. حالة نافذة التقديم **تُشتق من وقت الخادم عند كل طلب**
(لا تُخزَّن ولا مجدول). تُنشأ الخطة للسنة الحالية وحتى خمس سنوات قادمة فقط — لا
سنة ماضية. ولا يبت مدير في بند قدّمه بنفسه. الإعلان يبلّغ كل مستخدم نشط
(إشعار + بريد). انظر `FR‑PL‑001…014`.

### R‑19 — Statutory gates are cited, not guessed / البوابات النظامية بسندها لا بالتخمين
**EN:** Procedures the Law fixes — bid validity, withdrawal, negotiation, award
notices, standstill and grievances, final guarantee, failure to sign, and
cancellation — are modelled as gated transitions with their statutory deadlines
and a **cited article from the verified regulation index** (`law-n` / `reg-n` in
`training/domain/regulation-references.ts`). A rule with no verified article shows
no article; nobody invents one. Cancelling a competition always takes a ground from
the fixed statutory list + a justification, and is approved by the authority, never
by the requester. Accepting a grievance always requires a corrective action. Signing
is blocked until the final guarantee is verified or exempt. See `FR‑SP‑001…013`.
**AR:** الإجراءات التي يحدّدها النظام — سريان العروض، السحب، التفاوض، إشعارات
الترسية، فترة التوقف والتظلمات، الضمان النهائي، الامتناع عن التوقيع، والإلغاء —
تُبنى انتقالاتٍ لها بوابات بمددها النظامية و**سندٍ من فهرس المواد المتحقَّق منه**
(`law-n` / `reg-n`). والقاعدة التي لا مادة متحقَّقًا منها لها لا تُعرض لها مادة، ولا
يخترع أحدٌ رقمًا. وإلغاء المنافسة دائمًا بسببٍ من القائمة النظامية الثابتة ومبرّر،
ويعتمده صاحب الصلاحية لا مقدّم الطلب. وقبول التظلم يستلزم دائمًا إجراءً تصحيحيًا.
ولا توقيع قبل التحقق من الضمان النهائي أو ثبوت الإعفاء. انظر `FR‑SP‑001…013`.

### R‑20 — Two legal regimes, decided by the tender date / نظامان يحكمهما تاريخ الطرح
**EN:** Every competition, contract, framework agreement and purchase order has
one active **legal basis** (`legal_bases`): the law version, the tender date and
its source, and the basis of application. The basis is fixed at tender and
inherited by the contract. It is **never derived from a record's creation date**.
The 1448 law is active only from a **recorded and second-person-verified
effective date** (gazette publication + 120 days, not the decree date). After the
earliest possible date (2026-12-08), an unclassified record is "undetermined" and
its version-dependent actions are blocked. The 1448 implementing regulation
(MoF decision 443, 1448/06/12H; Umm Al-Qura 1448/06/23H = 2026-12-03; in force
from the law's effective date, reg Art. 180) is part of the rule book: every
rule the law left to it carries the regulation's own value and article
(`reg1448-N`, source `regulation_1448`), and **the 1440 value is never reused in
its place**. A rule still without a regulation text would be
`pending_regulation` and block the action that needs it; none is left today. A
value fixed by the law or its regulation cannot be overridden by an entered one. Legacy records are fixed only by a reviewable backfill (preview →
commit of what the transition rules decide) or by a documented classification
decided by another user. Every rule shown carries its version and article
(`law1448-N`, `reg1448-N`, `law-N`, `reg-N`). See `FR‑LAW‑001…068` and
`docs/product/LAW-1448-IMPLEMENTATION.md`.
**AR:** لكل منافسة وعقد واتفاقية إطارية وأمر شراء **سند نظامي** نافذ واحد
(`legal_bases`): النسخة، وتاريخ الطرح ومصدره، وأساس التطبيق. يُثبَّت السند عند
الطرح ويرثه العقد، **ولا يُشتق من تاريخ إنشاء السجل**. لا يُفعَّل نظام 1448 إلا
بتاريخ نفاذ **مسجّل ومعتمد من مستخدم آخر** (النشر في الجريدة الرسمية + 120 يومًا،
لا تاريخ المرسوم). وبعد أقرب تاريخ ممكن (2026-12-08) يبقى السجل غير المصنَّف «غير
محدد»، وتتوقف إجراءاته المتوقفة على النسخة. واللائحة التنفيذية لنظام 1448 (قرار
وزير المالية 443 وتاريخ 1448/06/12هـ، أم القرى 1448/06/23هـ، ويُعمل بها من نفاذ
النظام — ل180) جزء من سجل القواعد: كل ما أحاله النظام إليها يحمل قيمتها ومادتها
(`reg1448-N`)، **ولا تُستعمل فيه قيمة 1440**. وما بقي بلا نص من اللائحة يكون
معلّقًا يمنع الإجراء الذي يحتاجه، ولا شيء منه اليوم. ولا تغلب قيمةٌ مُدخلة ما
ثبّته النظام أو لائحته. ولا
يُثبَّت سند سجل قديم إلا بإسناد قابل للمراجعة (معاينة ثم تثبيت ما تحدده أحكام
الانتقال)، أو بتصنيف موثق يقرره مستخدم آخر. وكل قاعدة تُعرض بنسختها ومادتها.
انظر `FR‑LAW‑001…068`.

### R‑21 — The department is where a project starts / الإدارة هي منشأ المشروع

A project is created from inside a department, and creating one is a grant the
department gives its member — never a role. No role confers
`competitions.create`; nobody holds permissions on their own, every person works
from inside a department. A department may do more than one job (merged
departments) and answers for each. Read a department's jobs with `doesJob()`,
never `type ===`. See `FR‑HM‑027…029`.

المشروع ينشأ من داخل إدارة، وإنشاؤه مفتاح تمنحه الإدارة لعضوها لا دور. لا دور
يمنح `competitions.create`، ولا أحد يحمل صلاحيات منفردًا: كل شخص يعمل من داخل
إدارة. وقد تقوم الإدارة بأكثر من دور (إدارات مدمجة) فتُسأل عن كلٍّ منها. انظر
`FR‑HM‑027…029`.
