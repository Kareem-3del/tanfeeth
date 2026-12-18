// تنفيذ — التعبئة في اعتماد | جداول الكميات وملفات المنافسة
// صفحتان في معالج اعتماد ليستا حقولًا تُملأ:
//   • الخطوة ٦ «جداول الكميات»: كل جدول يُستورد من Excel بزر «استيراد». نبني
//     الملف من جداول المشروع في تنفيذ على قالب اعتماد نفسه ونستورده إلى
//     الجدول المفتوح (page-bridge.js يتولى ما يحتاج jQuery وSheetJS في الصفحة).
//   • الخطوة ٧ «ملفات المنافسة»: نجهّز الكراسة ونموذج العقد PDF من تنفيذ
//     ونضعهما في «الملفات الداعمة» فيرفعهما اعتماد.
// كل ذلك بضغطة المستخدم في شريط تنفيذ، ولا نضغط «حفظ ومتابعة» ولا «إرسال».
// يعرّف TNF_EXTRAS، ويقرؤه etimad-fill.js عند رسم الشريط.

"use strict";

// eslint-disable-next-line no-unused-vars
const TNF_EXTRAS = (function () {
  const UI = TNF_UI;
  let reqCounter = 0;

  function norm(text) {
    return String(text == null ? "" : text)
      .replace(/[ً-ْـ*]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/\s+/g, " ")
      .trim();
  }

  function count(n, one, two, many) {
    if (n === 1) return one;
    if (n === 2) return two;
    return n + " " + many;
  }

  function injectBridge() {
    const root = document.documentElement;
    if (root.hasAttribute("data-tanfeeth-bridge")) return;
    root.setAttribute("data-tanfeeth-bridge", "1");
    const script = document.createElement("script");
    script.src = chrome.runtime.getURL("src/content/page-bridge.js");
    script.onload = function () {
      script.remove();
    };
    (document.head || root).appendChild(script);
  }

  /** طلب إلى page-bridge.js في عالم الصفحة وانتظار رده. */
  function ask(type, body, timeoutMs) {
    injectBridge();
    reqCounter += 1;
    const reqId = "tnf-" + Date.now() + "-" + reqCounter;
    return new Promise(function (resolve) {
      let timer = null;
      function onResult(event) {
        let data = null;
        try {
          data = JSON.parse(event.detail);
        } catch (_e) {
          return;
        }
        if (!data || data.reqId !== reqId) return;
        document.removeEventListener(type + "-result", onResult);
        clearTimeout(timer);
        resolve(data);
      }
      document.addEventListener(type + "-result", onResult);
      timer = setTimeout(function () {
        document.removeEventListener(type + "-result", onResult);
        resolve({ ok: false, reason: "TIMEOUT" });
      }, timeoutMs);
      // الجسر يُحقن أول مرة الآن — نمهله قليلًا قبل الطلب.
      setTimeout(function () {
        document.dispatchEvent(new CustomEvent(type, { detail: JSON.stringify(Object.assign({ reqId: reqId }, body)) }));
      }, 60);
    });
  }

  function onBoqPage() {
    return Boolean(document.querySelector('input[type="file"][id^="importFile_"]')) || /QuantitiesTableStep/i.test(location.pathname);
  }

  function attachInput() {
    const box = document.getElementById("attach_attachement_div");
    return box ? box.querySelector('input[type="file"]') : null;
  }

  // ───────────────────────────────────────────────── جداول الكميات ──

  const boq = {
    key: null, // competitionId + savedAt للحمولة المحمّلة
    data: null, // { years, tables, fileTables }
    error: "",
    loading: false,
    page: null, // حال الجدول المفتوح من page-bridge
    busy: false,
    result: null, // { tone, text }
    done: {}, // هوية جدول تنفيذ (النوع|الاسم) → معرّف جدول اعتماد الذي استُورد إليه
    competitionId: null,
    observer: null,
  };

  // ما استوردناه: هوية جدول تنفيذ → معرّف جدول اعتماد. يُحفظ لكل مشروع، ولا يُصدَّق
  // إلا إن كان في صفحة اعتماد الحالية تبويبٌ بهذا المعرّف (جدولٌ حُذف أو منافسةٌ أخرى
  // في اعتماد = غير مستورد). مصدرُ الحقيقة صفحةُ اعتماد، والقائمة اختصارٌ لها.
  function doneKey(competitionId) {
    return "tnf-boq-done:" + (competitionId || "");
  }
  function readDone(competitionId) {
    try {
      return JSON.parse(localStorage.getItem(doneKey(competitionId)) || "{}") || {};
    } catch (_e) {
      return {};
    }
  }
  /** يدمج مع المحفوظ (تبويبٌ آخر قد كتب) ثم يحفظ. */
  function saveDone(competitionId, done) {
    try {
      const merged = Object.assign(readDone(competitionId), done);
      localStorage.setItem(doneKey(competitionId), JSON.stringify(merged));
    } catch (_e) {
      /* لا تخزين — تبويبات اعتماد تكفي */
    }
  }

  function recordKey(record) {
    const meta = (record && record.meta) || {};
    return (meta.competitionId || "") + ":" + (record && record.savedAt);
  }

  async function loadBoq(record) {
    const key = recordKey(record);
    if (boq.key === key && (boq.data || boq.loading || boq.error)) return;
    boq.key = key;
    boq.data = null;
    boq.error = "";
    boq.result = null;
    const competitionId = record.meta && record.meta.competitionId;
    boq.competitionId = competitionId || null;
    boq.done = readDone(competitionId);
    auto.summary = null;
    auto.summaryTable = null;
    if (!competitionId) {
      boq.error = "اختر المشروع من الإضافة من جديد لنقرأ جداول كمياته";
      return;
    }
    boq.loading = true;
    UI.requestBarRender();
    const res = await UI.send({ type: "TNF_ETIMAD_BOQ", competitionId: competitionId });
    boq.loading = false;
    if (res && res.ok) boq.data = res.data || { years: 1, tables: [], fileTables: [] };
    else boq.error = (res && res.message) || "تعذر قراءة جداول الكميات من تنفيذ";
    UI.requestBarRender();
  }

  let stateTimer = null;
  function refreshPageState() {
    clearTimeout(stateTimer);
    stateTimer = setTimeout(async function () {
      const state = await ask("tanfeeth:boq-state", {}, 4000);
      const before = JSON.stringify(boq.page);
      boq.page = state && state.ok ? state : null;
      // نتيجة التشغيل تبقى حتى يفتح المستخدم جدولًا آخر.
      if (auto.summary && !auto.running && boq.page) {
        if (auto.summaryTable == null) auto.summaryTable = boq.page.tableId;
        else if (auto.summaryTable !== boq.page.tableId) auto.summary = null;
      }
      if (JSON.stringify(boq.page) !== before) UI.requestBarRender();
    }, 500);
  }

  function watchBoqPage() {
    if (boq.observer) return;
    boq.observer = new MutationObserver(function () {
      if (!boq.busy) refreshPageState();
      // اعتماد يعيد رسم رؤوس الأنواع أحيانًا فتضيع سماتنا.
      if (boq.data && !boq.error) markAddButtons();
    });
    // يكفي مراقبة قسم الجداول — باقي صفحة اعتماد يتحرك كثيرًا (قوائم، مؤقتات).
    const input = document.querySelector('input[type="file"][id^="importFile_"]');
    const scope = document.getElementById("app") || (input && input.closest(".card")) || document.body;
    boq.observer.observe(scope, { childList: true, subtree: true });
    refreshPageState();
  }

  // أنواع جداول تنفيذ كما تسميها اعتماد. اسم النموذج في اعتماد يجمع النوع ونوع
  // الكراسة بأي ترتيب: «المواد - تقنية معلومات»، «توريد عام المواد»، «صيانة وتشغيل
  // القوى العاملة». الأطول أولًا: «البند المحدد للمواد القابلة للتعويض» ليس «المواد».
  const BOQ_TYPES = [
    "البند المحدد للمواد القابلة للتعويض",
    "الخدمات والمخرجات",
    "المعدات والأجهزة",
    "القوى العاملة",
    "المواد",
  ];

  // نماذج اعتماد التي لا عمود «رمز الصنف» فيها.
  const CODELESS_TYPES = {};
  CODELESS_TYPES[norm("القوى العاملة")] = true;
  CODELESS_TYPES[norm("البند المحدد للمواد القابلة للتعويض")] = true;

  /** نوع جدول تنفيذ الذي يخص نموذج اعتماد المفتوح، أو null إن لم يُعرف. */
  function formType(title) {
    const form = norm(title);
    if (!form) return null;
    for (let i = 0; i < BOQ_TYPES.length; i += 1) {
      if (form.indexOf(norm(BOQ_TYPES[i])) !== -1) return BOQ_TYPES[i];
    }
    return null;
  }

  /** جداول تنفيذ التي تخص نموذج الجدول المفتوح. */
  function candidates() {
    if (!boq.data || !boq.page) return [];
    const type = formType(boq.page.formTitle);
    return boq.data.tables
      .map(function (table, index) {
        return { table: table, index: index };
      })
      .filter(function (c) {
        return type && norm(c.table.type) === norm(type);
      });
  }

  function tableLabel(table) {
    const name = table.name || table.type;
    return "«" + (name.length > 34 ? name.slice(0, 33) + "…" : name) + "»";
  }

  const IMPORT_ERRORS = {
    NO_XLSX: "صفحة اعتماد لم تحمّل أداة Excel بعد — أعد تحميل الصفحة ثم حاول",
    TABLE_CHANGED: "تغيّر الجدول المفتوح — اضغط الاستيراد من جديد",
    NOT_EMPTY: "الجدول المفتوح فيه بنود — أضف جدولًا فارغًا ثم استورد إليه",
    NO_HEADER: "لم نقرأ أعمدة الجدول في الصفحة",
    TIMEOUT: "لم يرد اعتماد على الاستيراد — راجع الجدول ثم أعد المحاولة",
  };

  async function importTable(c) {
    if (boq.busy || !boq.page) return;
    boq.busy = true;
    boq.result = { tone: "", text: "جار استيراد " + tableLabel(c.table) + "…" };
    UI.requestBarRender();
    // القوى العاملة تبقى كل سنة؛ المواد والمعدات والخدمات كميتها للسنة الأولى.
    const policy = c.table.type === "القوى العاملة" ? "repeat" : "first";
    const res = await ask(
      "tanfeeth:boq-import",
      { tableId: boq.page.tableId, rows: c.table.rows, policy: policy },
      120000
    );
    boq.busy = false;
    if (res && res.ok) {
      boq.done[tableIdentity(c, boq.data)] = boq.page.tableId;
      saveDone(boq.competitionId, boq.done);
      const parts = ["استوردنا " + count(res.rows, "بندًا واحدًا", "بندين", "بنود") + " من " + tableLabel(c.table)];
      if (c.table.missingItemCodes) {
        parts.push("اختر «رمز الصنف» لـ" + count(c.table.missingItemCodes, "بند واحد", "بندين", "بنود") + " من «البحث الذكي»");
      }
      if ((boq.page.years || 1) > 1 && policy === "first") parts.push("الكمية في السنة الأولى — وزّع السنوات الأخرى");
      if (res.emptyColumns && res.emptyColumns.length) {
        parts.push("أكمل في اعتماد: " + res.emptyColumns.map(function (c) { return "«" + c + "»"; }).join("، ") + " (لا بيانات لها في تنفيذ)");
      }
      parts.push("راجع ثم «حفظ ومتابعة»");
      boq.result = {
        tone: c.table.missingItemCodes || (res.emptyColumns && res.emptyColumns.length) ? "warn" : "ok",
        text: parts.join(" — "),
      };
    } else {
      const reason = res && res.reason;
      let text = IMPORT_ERRORS[reason] || "تعذر الاستيراد";
      if (reason === "ETIMAD_REJECTED") text = "اعتماد رفض الملف" + (res.message ? ": " + res.message : "");
      boq.result = { tone: "warn", text: text };
    }
    refreshPageState();
    UI.requestBarRender();
  }


  // ── التعبئة التلقائية: كل جداول تنفيذ بلا ضغطة ──
  // لكل جدول تنفيذ: مستوردٌ مؤكَّد (تبويبه في اعتماد) يُتخطّى. تبويبٌ باسمه نفتحه:
  // فيه بنود = مستورد، فارغ = نستورد إليه. وإلا فالجدول الفارغ المفتوح من نوعه، أو
  // تبويبٌ فارغ باسمه الافتراضي «اسم الجدول»، أو «إضافة جدول». نسمّيه باسمه في تنفيذ
  // قبل الاستيراد — فاستيرادٌ يكمله اعتماد بعد المهلة لا يُكرَّر. لا نضغط «حفظ ومتابعة».
  const auto = { running: false, step: "", summary: null, summaryTable: null };

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  /** الاسم كما يحفظه اعتماد: بلا <> وبحدّ طوله — ليطابق التبويبُ ما أرسلناه. */
  function cleanName(text) {
    return String(text || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 190);
  }

  /** اسم الجدول في اعتماد: اسمه في تنفيذ، ويُرقَّم إن تكرر في النوع نفسه. */
  function targetName(c, data) {
    if (!data) return "";
    const type = formType(c.table.type);
    const base = function (t) { return cleanName((t.name || "").trim() || t.type); };
    const mine = base(c.table);
    let seen = 0;
    let total = 0;
    data.tables.forEach(function (t, i) {
      if (formType(t.type) !== type || norm(base(t)) !== norm(mine)) return;
      total += 1;
      if (i <= c.index) seen += 1;
    });
    return total > 1 ? cleanName(mine.slice(0, 180) + " (" + seen + ")") : mine;
  }

  /** هوية جدول تنفيذ — نوعه واسمه، لا موضعه في القائمة. */
  function tableIdentity(c, data) {
    return formType(c.table.type) + "|" + norm(targetName(c, data));
  }

  function headerTabs(type) {
    const button = addButtonFor(type);
    if (!button) return [];
    return Array.prototype.slice.call(document.querySelectorAll("#tableHeaderContainer_" + button.id + " li a"));
  }

  function tabId(a) {
    return a.getAttribute("data-tableid") || a.getAttribute("data-tableId");
  }

  /** مستوردٌ مؤكَّد: سجّلناه، وتبويبه بالمعرّف نفسه ما زال في صفحة اعتماد هذه. */
  function verifiedDone(c, data, done) {
    const id = done[tableIdentity(c, data)];
    if (!id) return false;
    return headerTabs(formType(c.table.type)).some(function (a) { return tabId(a) === String(id); });
  }

  /** تبويب اعتماد الذي يحمل اسم هذا الجدول (قد يكون مستوردًا، أو سمّيناه ولم يكتمل). */
  function namedTab(c, data, used) {
    const want = norm(targetName(c, data));
    return headerTabs(formType(c.table.type)).find(function (a) {
      const id = tabId(a);
      return id && id !== "0" && !(used && used[id]) && norm(a.textContent) === want;
    }) || null;
  }

  function importable(table) {
    return table && table.rows && table.rows.length &&
      !(table.missingItemCodes && !CODELESS_TYPES[norm(table.type)]);
  }

  /** جداول تنفيذ غير المستوردة المؤكَّدة — تشمل ما له تبويبٌ باسمه (يُفحص عند التشغيل). */
  function pendingTables() {
    if (!boq.data) return [];
    const data = boq.data;
    return data.tables
      .map(function (table, index) { return { table: table, index: index }; })
      .filter(function (c) {
        if (!c.table.rows || !c.table.rows.length || !formType(c.table.type)) return false;
        return !verifiedDone(c, data, boq.done);
      });
  }

  /** ما لا أثر له في اعتماد أصلًا (لا مؤكَّد ولا تبويب باسمه) — يستحق البدء وحده. */
  function untouchedTables() {
    const data = boq.data;
    return pendingTables().filter(function (c) { return !namedTab(c, data, null); });
  }

  function addButtonFor(type) {
    if (!type) return null;
    const buttons = document.querySelectorAll('button[onclick^="addTable("]');
    for (let i = 0; i < buttons.length; i += 1) {
      const b = buttons[i];
      if (formType(b.getAttribute("data-original-title") || b.getAttribute("title") || "") === type) return b;
    }
    return null;
  }

  async function pageState() {
    const state = await ask("tanfeeth:boq-state", {}, 6000);
    return state && state.ok ? state : null;
  }

  /** فارغ فعلًا: لا شاشة تحميل، ولا بنود في Vue، ولا صفوف مرسومة. */
  function isEmpty(state) {
    return Boolean(state) && !state.loading && !state.items && !state.rows;
  }

  /**
   * ينتظر جدولًا يحقق الشرط ويبقى عليه ثلاث قراءات متتالية (الجدول نفسه، العدد نفسه)
   * — جدولٌ يُحمَّل يبدو فارغًا لحظة.
   */
  async function waitForTable(test, timeoutMs) {
    const started = Date.now();
    let streak = 0;
    let last = null;
    while (Date.now() - started < timeoutMs) {
      await sleep(700);
      const state = await pageState();
      if (state && !state.loading && test(state)) {
        const same = last && last.tableId === state.tableId && last.items === state.items && last.rows === state.rows;
        streak = same ? streak + 1 : 1;
        last = state;
        if (streak >= 3) return state;
      } else {
        streak = 0;
        last = null;
      }
    }
    return null;
  }

  /** يفتح تبويبًا وينتظره مستقرًا. */
  async function openTab(a) {
    const wanted = tabId(a);
    a.click();
    return waitForTable(function (s) { return String(s.tableId) === String(wanted); }, 20000);
  }

  // أسباب تعني أن الصفحة نفسها غير جاهزة — لا نكمل فنضيف جداول فارغة بلا فائدة.
  const STOP_REASONS = { NO_XLSX: true, NO_HEADER: true, TABLE_CHANGED: true, TIMEOUT: true, ERROR: true };

  async function runAll() {
    if (auto.running || boq.busy || !boq.data) return;
    // لقطة المشروع عند البدء: تبديل المشروع في أثناء التشغيل لا يكتب في سجلّ غيره.
    const runKey = boq.key;
    const data = boq.data;
    const competitionId = boq.competitionId;
    const done = boq.done;
    const list = pendingTables();
    if (!list.length) return;
    auto.running = true;
    boq.busy = true;
    boq.result = null;
    auto.summary = null;
    const used = {};
    Object.keys(done).forEach(function (k) { used[done[k]] = true; });
    const ok = [];
    const already = [];
    const notes = [];
    const retried = {};
    let suggested = 0;
    const alive = function () { return boq.key === runKey; };
    try {
      const first = await pageState();
      if (first && first.hasXlsx === false) {
        notes.push(IMPORT_ERRORS.NO_XLSX);
        try { sessionStorage.removeItem(autoFlag()); } catch (_e) { /* */ }
        return;
      }
      for (let i = 0; i < list.length; i += 1) {
        if (!alive()) {
          notes.push("تغيّر المشروع المختار — توقفنا");
          break;
        }
        const c = list[i];
        const type = formType(c.table.type);
        const label = tableLabel(c.table);
        const name = targetName(c, data);
        const identity = tableIdentity(c, data);
        const step = "(" + (i + 1) + "/" + list.length + ") ";
        auto.step = step + label;
        UI.requestBarRender();
        if (!importable(c.table)) {
          notes.push(label + ": " + count(c.table.missingItemCodes, "بند", "بندان", "بنود") + " بلا «رمز الصنف» — اعتمد رموزها في تنفيذ");
          continue;
        }
        let target = null;

        // ٠) تبويبٌ باسمه: فيه بنود = مستورد من قبل، فارغ = نستورد إليه.
        const named = namedTab(c, data, used);
        if (named) {
          auto.step = step + "نتحقق من «" + name + "» في اعتماد…";
          UI.requestBarRender();
          const opened = await openTab(named);
          if (!alive()) break;
          if (opened && formType(opened.formTitle) === type) {
            used[opened.tableId] = true;
            if (!isEmpty(opened)) {
              done[identity] = opened.tableId;
              saveDone(competitionId, done);
              already.push(c);
              continue;
            }
            target = opened;
          }
        }

        // ١) الجدول المفتوح إن كان من نوعه وفارغًا (بعد أن يستقر).
        let state = null;
        if (!target) {
          state = await waitForTable(function () { return true; }, 8000);
          if (state && formType(state.formTitle) === type && isEmpty(state) && !used[state.tableId]) target = state;
        }

        // ٢) تبويب فارغ تحت النوع باسمه الافتراضي.
        if (!target) {
          const spare = headerTabs(type).find(function (a) {
            const id = tabId(a);
            return id && id !== "0" && !used[id] && norm(a.textContent) === norm("اسم الجدول");
          });
          if (spare) {
            auto.step = step + "نفتح الجدول الفارغ تحت «" + type + "»…";
            UI.requestBarRender();
            const opened = await openTab(spare);
            if (opened && isEmpty(opened) && formType(opened.formTitle) === type) target = opened;
            else used[tabId(spare)] = true; // فيه بنود أو لم يُفتح — لا نعود إليه
          }
        }

        // ٣) «إضافة جدول» تحت النوع.
        if (!target) {
          const button = addButtonFor(type);
          if (!button) {
            notes.push(label + ": لا نموذج «" + type + "» في هذه المنافسة باعتماد");
            continue;
          }
          const before = state ? state.tableId : null;
          auto.step = step + "نضيف جدولًا تحت «" + type + "»…";
          UI.requestBarRender();
          button.click();
          target = await waitForTable(function (s) {
            return s.tableId !== before && !used[s.tableId] && formType(s.formTitle) === type && isEmpty(s);
          }, 30000);
          if (!target) {
            notes.push(label + ": لم يفتح اعتماد الجدول الجديد فارغًا — توقفنا، أعد المحاولة بالزر");
            break;
          }
        }
        if (!alive()) break;

        // نسمّيه أولًا: إن أكمل اعتماد الاستيراد بعد المهلة عرفناه باسمه ولم نكرره.
        if (norm(target.tableName || "") !== norm(name)) {
          const renamed = await ask("tanfeeth:boq-rename", { tableId: target.tableId, name: name }, 15000);
          if (!renamed || !renamed.ok) notes.push(label + ": لم نسمّه — سمّه «" + name + "» في اعتماد");
        }

        boq.page = target;
        auto.step = step + "نستورد " + count(c.table.rows.length, "بندًا", "بندين", "بنود") + " إلى " + label + "…";
        UI.requestBarRender();
        const policy = c.table.type === "القوى العاملة" ? "repeat" : "first";
        const res = await ask("tanfeeth:boq-import", { tableId: target.tableId, rows: c.table.rows, policy: policy }, 150000);
        used[target.tableId] = true;
        if (res && res.ok) {
          done[identity] = target.tableId;
          saveDone(competitionId, done);
          ok.push(c);
          suggested += c.table.suggestedItemCodes || 0;
          if (res.emptyColumns && res.emptyColumns.length) {
            notes.push(label + ": أكمل " + res.emptyColumns.map(function (x) { return "«" + x + "»"; }).join("، "));
          }
          await waitForTable(function (s) { return String(s.tableId) === String(target.tableId); }, 8000);
        } else {
          const reason = (res && res.reason) || "ERROR";
          if (reason === "NOT_EMPTY" && !retried[i]) {
            retried[i] = true; // جدولٌ امتلأ تحتنا — نعيد هذا الجدول في جدول آخر
            i -= 1;
            continue;
          }
          let text = IMPORT_ERRORS[reason] || "تعذر الاستيراد";
          if (reason === "ETIMAD_REJECTED") text = "رفضه اعتماد" + (res.message ? ": " + res.message : "");
          notes.push(label + ": " + text);
          if (STOP_REASONS[reason]) {
            notes.push("توقفنا — راجع الجدول ثم اضغط «استيراد كل الجداول»");
            break;
          }
          // رفضٌ من اعتماد: الجدول باسمه وفارغ — يعود إليه التشغيل التالي.
        }
      }
    } catch (err) {
      console.warn("[Tanfeeth] boq auto:", err);
      notes.push("خطأ غير متوقع — أعد المحاولة بالزر");
    } finally {
      auto.running = false;
      boq.busy = false;
      auto.step = "";
      if (alive()) {
        const parts = [];
        if (ok.length) {
          const rows = ok.reduce(function (n, c) { return n + c.table.rows.length; }, 0);
          parts.push("استوردنا " + count(rows, "بندًا", "بندين", "بنود") + " في " + count(ok.length, "جدول", "جدولين", "جداول"));
        }
        if (already.length) parts.push(count(already.length, "جدول", "جدولان", "جداول") + " في اعتماد من قبل");
        if (suggested) parts.push(count(suggested, "رمز صنف مقترح", "رمزا صنف مقترحان", "رموز صنف مقترحة") + " من الدليل الموحد — راجعها");
        if (!parts.length && !notes.length) parts.push("لا جديد للاستيراد");
        auto.summary = {
          tone: notes.length || suggested ? "warn" : "ok",
          text: parts.concat(notes).concat(ok.length ? ["راجع الجداول ثم «حفظ ومتابعة» بنفسك"] : []).join(" — "),
        };
        auto.summaryTable = null;
      }
      refreshPageState();
      UI.requestBarRender();
    }
  }

  function autoFlag() {
    return "tnf-boq-auto:" + boq.competitionId + ":" + location.pathname + location.search;
  }

  // يبدأ وحده مرة لكل منافسة في الجلسة حين تُفتح صفحة الكميات وفيها جدولٌ لا أثر له
  // في اعتماد. وما بعد ذلك (تحقق من تبويبات باسمها، إعادة) بالزر.
  function maybeAutoStart() {
    if (auto.running || boq.busy || auto.summary || !boq.data || !boq.competitionId) return;
    if (!untouchedTables().some(function (c) { return importable(c.table); })) return;
    if (!document.querySelector('button[onclick^="addTable("]')) return;
    try {
      if (sessionStorage.getItem(autoFlag())) return;
      sessionStorage.setItem(autoFlag(), "1");
    } catch (_e) {
      return;
    }
    setTimeout(runAll, 400);
  }

  // ── تظليل «إضافة جدول» في صفحة اعتماد نفسها ──
  // الشريط يقول «افتح جدولًا…»؛ هنا نُري المستخدم أين: زر «إضافة جدول» لكل نوع له
  // في تنفيذ بنود لم تُستورد يأخذ إطارًا برتقاليًا نابضًا، وعنوان النوع يأخذ شارة
  // بعدد البنود. سمات وCSS فقط — لا نضيف عناصر داخل شجرة Vue في اعتماد.
  const HINT_CSS =
    "button[data-tnf-add]{box-shadow:0 0 0 3px #f59e0b !important;animation:tnf-add-pulse 1.6s ease-out infinite}" +
    "@keyframes tnf-add-pulse{0%{box-shadow:0 0 0 3px #f59e0b,0 0 0 3px rgba(245,158,11,.5)}" +
    "70%{box-shadow:0 0 0 3px #f59e0b,0 0 0 12px rgba(245,158,11,0)}100%{box-shadow:0 0 0 3px #f59e0b,0 0 0 3px rgba(245,158,11,0)}}" +
    "a[data-tnf-hint]::after{content:attr(data-tnf-hint);display:inline-block;margin-inline-start:12px;padding:2px 10px;" +
    "border:1px solid #f59e0b;border-radius:999px;background:#fff7e6;color:#92400e;font-size:12px;font-weight:600;" +
    "line-height:20px;vertical-align:middle;white-space:nowrap}" +
    "@media (prefers-reduced-motion:reduce){button[data-tnf-add]{animation:none}}";

  function pendingByType() {
    const out = {};
    if (!boq.data) return out;
    untouchedTables().forEach(function (c) {
      const table = c.table;
      const type = formType(table.type);
      if (!type) return;
      out[type] = out[type] || { tables: 0, rows: 0 };
      out[type].tables += 1;
      out[type].rows += table.rows.length;
    });
    return out;
  }

  function setAttr(el, name, value) {
    if (!el) return;
    if (value == null) {
      if (el.hasAttribute(name)) el.removeAttribute(name);
    } else if (el.getAttribute(name) !== value) {
      el.setAttribute(name, value);
    }
  }

  function markAddButtons() {
    if (!document.getElementById("tnf-boq-hint-css")) {
      const style = document.createElement("style");
      style.id = "tnf-boq-hint-css";
      style.textContent = HINT_CSS;
      (document.head || document.documentElement).appendChild(style);
    }
    const pending = boq.busy ? {} : pendingByType();
    // الجدول المفتوح فارغ ومن نوع له بنود: زر الاستيراد في الشريط هو الخطوة التالية.
    const openType = boq.page && !boq.page.items ? formType(boq.page.formTitle) : null;
    const buttons = document.querySelectorAll('button[onclick^="addTable("]');
    Array.prototype.forEach.call(buttons, function (button) {
      const type = formType(button.getAttribute("data-original-title") || button.getAttribute("title") || "");
      const need = type && pending[type] && type !== openType ? pending[type] : null;
      const heading = document.getElementById("collapse_" + button.id);
      setAttr(button, "data-tnf-add", need ? "1" : null);
      setAttr(
        heading,
        "data-tnf-hint",
        need
          ? "تنفيذ: " + count(need.rows, "بند واحد", "بندان", "بنود") +
              (need.tables > 1 ? " في " + count(need.tables, "جدول", "جدولين", "جداول") : "") +
              " — اضغط «إضافة جدول»"
          : null
      );
    });
  }

  function clearAddButtons() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-tnf-add],[data-tnf-hint]"), function (el) {
      el.removeAttribute("data-tnf-add");
      el.removeAttribute("data-tnf-hint");
    });
  }

  function renderBoq(ctx) {
    const out = boqView(ctx);
    if (boq.data && !boq.error) markAddButtons();
    else clearAddButtons();
    return out;
  }

  function boqView(ctx) {
    loadBoq(ctx.record);
    watchBoqPage();
    const out = { actions: [], sub: "", tone: "" };
    if (boq.loading) {
      out.sub = "نقرأ جداول الكميات من تنفيذ…";
      return out;
    }
    if (boq.error) {
      out.sub = boq.error;
      out.tone = "warn";
      return out;
    }
    if (!boq.data) return null;
    if (!boq.data.tables.length && !boq.data.fileTables.length) {
      out.sub = "لا جداول كميات في المشروع بتنفيذ";
      out.tone = "warn";
      return out;
    }
    if (auto.running) {
      out.actions.push(ctx.button("btn btn-primary", "loader", "تعبئة الجداول", function () {}, { spin: true, disabled: true }));
      out.sub = auto.step || "نجهّز الجداول…";
      return out;
    }
    maybeAutoStart();
    const pendingAll = pendingTables().filter(function (c) { return importable(c.table); });
    if (pendingAll.length && !boq.busy) {
      out.actions.push(ctx.button("btn btn-primary", "upload", "استيراد كل الجداول (" + pendingAll.length + ")", function () {
        runAll();
      }));
    }
    if (auto.summary) {
      out.sub = auto.summary.text;
      out.tone = auto.summary.tone;
      return out;
    }
    if (boq.busy) {
      out.actions.push(ctx.button("btn btn-primary", "loader", "جار الاستيراد", function () {}, { spin: true, disabled: true }));
      out.sub = boq.result ? boq.result.text : "جار الاستيراد…";
      return out;
    }
    if (!boq.page) {
      const types = Object.keys(pendingByType());
      out.sub = types.length
        ? "اضغط «إضافة جدول» المظلَّل بالبرتقالي تحت " + types.map(function (t) { return "«" + t + "»"; }).join(" و") + " ثم افتح الجدول ليظهر زر الاستيراد"
        : "افتح جدولًا في اعتماد («إضافة جدول» تحت النوع) ليظهر زر الاستيراد";
      return out;
    }
    const list = candidates().filter(function (c) {
      return !verifiedDone(c, boq.data, boq.done) && !namedTab(c, boq.data, null);
    });
    const fileTables = boq.data.fileTables.filter(function (f) {
      return norm(f.type) === norm(formType(boq.page.formTitle) || "");
    });
    const filledHere = Object.keys(boq.done).some(function (k) {
      return boq.done[k] === boq.page.tableId;
    });
    if (filledHere && !boq.result) {
      out.sub = "استوردنا إلى هذا الجدول — للجدول التالي اضغط «إضافة جدول» ثم افتحه";
    } else if (filledHere) {
      // سطر النتيجة يظهر أدناه، ولا زر استيراد ثانٍ إلى الجدول نفسه.
    } else if (boq.page.items) {
      out.sub = "«" + (boq.page.tableName || "الجدول") + "» فيه " + count(boq.page.items, "بند واحد", "بندان", "بنود") + " — للاستيراد اضغط «إضافة جدول» المظلَّل لجدول فارغ";
    } else if (list.length && list[0].table.missingItemCodes && !CODELESS_TYPES[norm(list[0].table.type)]) {
      // اعتماد يرفض الملف كله إن خلا صف واحد من «رمز الصنف» (٨ أرقام) — لا نرسل
      // ملفًا نعرف أنه سيُرفض.
      const next = list[0];
      out.sub =
        "اعتماد يشترط «رمز الصنف» (٨ أرقام) لكل بند، و" +
        count(next.table.missingItemCodes, "بند واحد", "بندان", "بنود") +
        " من " + count(next.table.rows.length, "بند واحد", "بندين", "بنود") +
        " في " + tableLabel(next.table) + " بلا رمز — اربطها بالدليل الموحد للتصنيف في تنفيذ ثم أعد التعبئة";
      out.tone = "warn";
    } else if (list.length) {
      // زر واحد: الشريط لا يتسع لأكثر من ذلك مع العنوان وسطر الحال.
      const next = list[0];
      if (!out.actions.length) {
        out.actions.push(ctx.button("btn btn-primary", "upload", "استيراد " + count(next.table.rows.length, "بند", "بندين", "بنود"), function () {
          importTable(next);
        }));
      }
      out.sub = "الجدول المفتوح فارغ — نستورد إليه " + tableLabel(next.table);
      if (next.table.missingItemCodes) out.sub += "؛ " + count(next.table.missingItemCodes, "بند", "بندان", "بنود") + " بلا رمز صنف";
      if (list.length > 1) out.sub += " — وبعده " + count(list.length - 1, "جدول آخر", "جدولان آخران", "جداول أخرى") + " من النوع نفسه في جدول جديد";
    } else if (fileTables.length) {
      out.sub = "جدول " + tableLabel(fileTables[0]) + " في تنفيذ ملف مرفوع" + (fileTables[0].fileName ? " (" + fileTables[0].fileName + ")" : "") + " — استورده بزر «استيراد» بنفسك";
      out.tone = "warn";
    } else if (candidates().length) {
      out.sub = "استوردنا جداول هذا النوع كلها";
      out.tone = "ok";
    } else {
      const type = formType(boq.page.formTitle);
      out.sub = type
        ? "لا جدول «" + type + "» في المشروع بتنفيذ — انتقل إلى نوع آخر"
        : "نموذج «" + (boq.page.formTitle || "هذا الجدول") + "» غير معروف لتنفيذ — أدخل بنوده يدويًا وأخبرنا باسمه";
    }
    if (boq.result) {
      out.sub = boq.result.text;
      out.tone = boq.result.tone;
    }
    return out;
  }

  // ───────────────────────────────────────────────── ملفات المنافسة ──

  const files = { busy: false, result: null };

  /** أسماء الملفات المرفقة فعلًا: قائمة اعتماد المحفوظة ورفعاتنا الناجحة — لا الفاشلة. */
  function attachedNames() {
    const box = document.getElementById("attach_attachement_div");
    if (!box) return [];
    return Array.prototype.slice.call(box.querySelectorAll(".file_uploader_message a, .qq-upload-success .qq-upload-file")).map(function (a) {
      return norm(a.textContent);
    });
  }

  function fileFrom(res) {
    const binary = atob(res.base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new File([bytes], res.name, { type: res.mime || "application/pdf" });
  }

  /** الاسم نفسه — أو مختصرًا كما يعرضه رافع اعتماد («أول…آخر»). */
  function sameFileName(shown, full) {
    if (shown === full) return true;
    const cut = shown.split(/\.\.\.|…/);
    if (cut.length !== 2) return false;
    return full.indexOf(cut[0]) === 0 && full.slice(-cut[1].length) === cut[1] && cut[0].length + cut[1].length >= 8;
  }

  /** ينتظر أن يثبت عدد روابط المرفقات (رابط ملفٍ سابق قد يتأخر) — حتى ٣ ثوانٍ. */
  async function settleLinks() {
    let last = savedLinks();
    for (let k = 0; k < 6; k += 1) {
      await sleep(500);
      const now = savedLinks();
      if (now === last) return;
      last = now;
    }
  }

  function uploadItems() {
    const box = document.getElementById("attach_attachement_div");
    return box ? Array.prototype.slice.call(box.querySelectorAll(".qq-upload-list li")) : [];
  }

  function savedLinks() {
    const box = document.getElementById("attach_attachement_div");
    return box ? box.querySelectorAll(".file_uploader_message a").length : 0;
  }

  /**
   * ينتظر نتيجة ملفٍ واحد سُلّم لرافع اعتماد: سطرٌ جديد في قائمة الرفع (بعد اللقطة)
   * ينجح أو يفشل، أو رابطٌ جديد في قائمة المرفقات. لا نطابق بالاسم — قد يختصره اعتماد.
   */
  function waitOneUpload(beforeItems, beforeLinks, timeoutMs) {
    return new Promise(function (resolve) {
      const started = Date.now();
      (function poll() {
        const fresh = uploadItems().filter(function (li) { return beforeItems.indexOf(li) === -1; });
        const done = fresh.find(function (li) {
          return li.classList.contains("qq-upload-success") || li.classList.contains("qq-upload-fail");
        });
        if (done) {
          resolve(done.classList.contains("qq-upload-success") ? "ok" : "failed");
          return;
        }
        if (!fresh.length && savedLinks() > beforeLinks) {
          resolve("ok");
          return;
        }
        if (!fresh.length && Date.now() - started > 8000) {
          resolve("notStarted");
          return;
        }
        if (Date.now() - started > timeoutMs) {
          resolve("timeout");
          return;
        }
        setTimeout(poll, 700);
      })();
    });
  }

  async function attachFiles(record) {
    if (files.busy || !attachInput()) return;
    try {
      await attachFilesUnsafe(record);
    } catch (err) {
      console.warn("[Tanfeeth] attach:", err);
      files.result = { tone: "warn", text: "تعذر الإرفاق — أعد المحاولة بالزر" };
    } finally {
      files.busy = false;
      UI.requestBarRender();
    }
  }

  async function attachFilesUnsafe(record) {
    const input = attachInput();
    const competitionId = record.meta && record.meta.competitionId;
    if (!input) return;
    if (!competitionId) {
      files.result = { tone: "warn", text: "اختر المشروع من الإضافة من جديد لنجهّز ملفاته" };
      UI.requestBarRender();
      return;
    }
    files.busy = true;
    files.result = { tone: "", text: "نجهّز الكراسة ونموذج العقد من تنفيذ…" };
    UI.requestBarRender();
    const present = attachedNames();
    const ready = [];
    const notes = [];
    for (const kind of ["booklet", "contract"]) {
      const res = await UI.send({ type: "TNF_ETIMAD_FILE", competitionId: competitionId, kind: kind });
      const label = kind === "booklet" ? "الكراسة" : "نموذج العقد";
      if (!res || !res.ok) notes.push(label + ": " + ((res && res.message) || "تعذر تجهيزها"));
      else if (res.missing) notes.push(kind === "booklet" ? "لا كراسة للمشروع بعد — أكملها في تنفيذ" : "لا نموذج عقد منفصل");
      else if (present.some(function (shown) { return sameFileName(shown, norm(res.name)); })) notes.push(label + " مرفقة من قبل");
      else ready.push(fileFrom(res));
    }
    if (!ready.length) {
      files.busy = false;
      files.result = { tone: "warn", text: notes.join(" — ") || "لا ملفات جديدة للإرفاق" };
      UI.requestBarRender();
      return;
    }
    // رافع اعتماد يقبل ملفًا واحدًا في كل اختيار (_multiple = "False") ويبني حقلًا
    // جديدًا بعد كل اختيار — فنعطيه الملفات واحدًا واحدًا، كلٌّ في حقله الحالي.
    const outcome = { ok: 0, failed: 0, timeout: false, notStarted: false };
    for (let i = 0; i < ready.length; i += 1) {
      const field = attachInput();
      if (!field) {
        outcome.notStarted = true;
        break;
      }
      files.result = { tone: "", text: "يرفع اعتماد «" + ready[i].name + "» (" + (i + 1) + "/" + ready.length + ")…" };
      UI.requestBarRender();
      await settleLinks();
      const beforeItems = uploadItems();
      const beforeLinks = savedLinks();
      const dt = new DataTransfer();
      dt.items.add(ready[i]);
      field.files = dt.files;
      field.dispatchEvent(new Event("change", { bubbles: true }));
      const one = await waitOneUpload(beforeItems, beforeLinks, 120000);
      if (one === "ok") outcome.ok += 1;
      else if (one === "failed") outcome.failed += 1;
      else if (one === "timeout") outcome.timeout = true;
      else {
        // الرافع لم يستلم حتى الملف الأول — الملف التالي لن يُستلم أيضًا.
        outcome.notStarted = true;
        break;
      }
      await sleep(400); // يبني الرافع حقله الجديد
    }
    files.busy = false;
    const parts = [];
    if (outcome.ok) parts.push("أرفقنا " + count(outcome.ok, "ملفًا", "ملفين", "ملفات") + " في «الملفات الداعمة»");
    if (outcome.failed) parts.push("رفض اعتماد " + count(outcome.failed, "ملفًا", "ملفين", "ملفات") + " — راجع الحجم والصيغة");
    if (outcome.timeout) parts.push("الرفع لم ينته بعد — راجع القائمة");
    if (outcome.notStarted) parts.push("رافع اعتماد لم يستلم الملفات — أعد تحميل الصفحة ثم حاول، أو أرفقها بـ«إختر ملفًا»");
    files.result = { tone: outcome.failed || outcome.timeout || outcome.notStarted || notes.length ? "warn" : "ok", text: parts.concat(notes).join(" — ") };
    UI.requestBarRender();
  }

  // يرفق وحده مرة لكل منافسة في الجلسة حين تُفتح صفحة الملفات — والزر يعيدها.
  function maybeAutoAttach(record) {
    if (files.busy || files.result) return;
    const competitionId = record.meta && record.meta.competitionId;
    if (!competitionId) return;
    const flag = "tnf-attach-auto:" + competitionId + ":" + location.pathname + location.search;
    try {
      if (sessionStorage.getItem(flag)) return;
      sessionStorage.setItem(flag, "1");
    } catch (_e) {
      return;
    }
    // رافع اعتماد (FineUploader) يُبنى بعد تحميل الصفحة؛ ملفٌ يُعطى قبله يضيع.
    const started = Date.now();
    (function wait() {
      const box = document.getElementById("attach_attachement_div");
      const ready = document.readyState === "complete" && box && box.querySelector(".qq-uploader, .qq-upload-list");
      if (ready) {
        setTimeout(function () { attachFiles(record); }, 1200);
      } else if (Date.now() - started < 30000) {
        setTimeout(wait, 500);
      } else {
        try { sessionStorage.removeItem(flag); } catch (_e) { /* الزر يبقى */ }
      }
    })();
  }

  function renderFiles(ctx) {
    if (!attachInput()) return null;
    maybeAutoAttach(ctx.record);
    const out = { actions: [], sub: "", tone: "" };
    if (files.busy) {
      out.actions.push(ctx.button("btn btn-primary", "loader", "جار الإرفاق", function () {}, { spin: true, disabled: true }));
    } else {
      out.actions.push(ctx.button("btn btn-primary", "upload", "إرفاق الكراسة ونموذج العقد", function () {
        attachFiles(ctx.record);
      }));
    }
    if (files.result) {
      out.sub = files.result.text;
      out.tone = files.result.tone;
    }
    return out;
  }

  /**
   * أزرار الصفحة الحالية وسطر حالها — أو null إن لم تكن صفحة كميات ولا ملفات.
   * ctx = { record, button }.
   */
  function render(ctx) {
    if (!ctx || !ctx.record) return null;
    try {
      if (onBoqPage()) return renderBoq(ctx);
      return renderFiles(ctx);
    } catch (err) {
      console.warn("[Tanfeeth] extras:", err);
      return null;
    }
  }

  return { render: render };
})();
