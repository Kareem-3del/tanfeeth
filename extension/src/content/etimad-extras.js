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
    done: {}, // فهرس جدول تنفيذ → معرّف جدول اعتماد الذي استُورد إليه
    observer: null,
  };

  // ما استوردناه يبقى بعد إعادة تحميل الصفحة — فلا نضيف الجدول نفسه مرتين.
  function doneKey(key) {
    return "tnf-boq-done:" + key + ":" + location.pathname;
  }
  function readDone(key) {
    try {
      return JSON.parse(sessionStorage.getItem(doneKey(key)) || "{}") || {};
    } catch (_e) {
      return {};
    }
  }
  function saveDone() {
    try {
      sessionStorage.setItem(doneKey(boq.key), JSON.stringify(boq.done));
    } catch (_e) {
      /* لا تخزين — يبقى في الذاكرة */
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
    boq.done = readDone(key);
    boq.result = null;
    const competitionId = record.meta && record.meta.competitionId;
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
      boq.done[c.index] = boq.page.tableId;
      saveDone();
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


  // ── التعبئة التلقائية: كل جداول تنفيذ بضغطة واحدة ──
  // لكل جدول: «إضافة جدول» تحت نوعه (أو الجدول الفارغ المفتوح من نوعه)، ننتظر أن
  // يفتحه اعتماد، نستورد بنوده، ونسميه باسمه في تنفيذ، ثم التالي. لا نضغط «حفظ
  // ومتابعة» — المراجعة والحفظ للمستخدم.
  const auto = { running: false, step: "", summary: null };

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  function importable(table) {
    return table && table.rows && table.rows.length &&
      !(table.missingItemCodes && !CODELESS_TYPES[norm(table.type)]);
  }

  function pendingTables() {
    if (!boq.data) return [];
    return boq.data.tables
      .map(function (table, index) { return { table: table, index: index }; })
      .filter(function (c) { return !boq.done[c.index] && c.table.rows && c.table.rows.length; });
  }

  function addButtonFor(type) {
    const buttons = document.querySelectorAll('button[onclick^="addTable("]');
    for (let i = 0; i < buttons.length; i += 1) {
      const b = buttons[i];
      if (formType(b.getAttribute("data-original-title") || b.getAttribute("title") || "") === type) return b;
    }
    return null;
  }

  /** تبويب جدول بالاسم الافتراضي تحت نوعه، لم نستعمله بعد. */
  function spareTab(type, used) {
    const button = addButtonFor(type);
    if (!button) return null;
    const links = document.querySelectorAll("#tableHeaderContainer_" + button.id + " li a");
    for (let i = 0; i < links.length; i += 1) {
      const a = links[i];
      const id = a.getAttribute("data-tableid") || a.getAttribute("data-tableId");
      if (!id || id === "0" || used[id]) continue;
      if (norm(a.textContent) === norm("اسم الجدول")) return a;
    }
    return null;
  }

  async function pageState() {
    const state = await ask("tanfeeth:boq-state", {}, 6000);
    return state && state.ok ? state : null;
  }

  async function waitForTable(test, timeoutMs) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      await sleep(800);
      const state = await pageState();
      if (state && test(state)) {
        await sleep(600); // يكمل اعتماد رسم الجدول
        return (await pageState()) || state;
      }
    }
    return null;
  }

  async function runAll() {
    if (auto.running || boq.busy || !boq.data) return;
    const list = pendingTables();
    if (!list.length) return;
    auto.running = true;
    boq.busy = true;
    boq.result = null;
    auto.summary = null;
    const used = {};
    Object.keys(boq.done).forEach(function (k) { used[boq.done[k]] = true; });
    const ok = [];
    const notes = [];
    let suggested = 0;
    let stopped = false;
    for (let i = 0; i < list.length && !stopped; i += 1) {
      const c = list[i];
      const type = formType(c.table.type);
      const label = tableLabel(c.table);
      auto.step = "(" + (i + 1) + "/" + list.length + ") " + label;
      UI.requestBarRender();
      if (!importable(c.table)) {
        notes.push(label + ": " + count(c.table.missingItemCodes, "بند", "بندان", "بنود") + " بلا «رمز الصنف» — اعتمد رموزها في تنفيذ");
        continue;
      }
      let state = await pageState();
      let reuse = state && formType(state.formTitle) === type && !state.items && !used[state.tableId];
      if (!reuse) {
        // جدول فارغ موجود تحت النوع (اسمه الافتراضي «اسم الجدول»): نفتحه بدل إضافة غيره.
        const spare = spareTab(type, used);
        if (spare) {
          auto.step = "(" + (i + 1) + "/" + list.length + ") نفتح الجدول الفارغ تحت «" + type + "»…";
          UI.requestBarRender();
          const wanted = spare.getAttribute("data-tableid") || spare.getAttribute("data-tableId");
          spare.click();
          const opened = await waitForTable(function (s) { return String(s.tableId) === String(wanted); }, 15000);
          used[wanted] = true; // لا نجرّبه مرة ثانية فارغًا كان أو لا
          if (opened && !opened.items && formType(opened.formTitle) === type) {
            state = opened;
            reuse = true;
          }
        }
      }
      if (!reuse) {
        const button = addButtonFor(type);
        if (!button) {
          notes.push(label + ": لا نموذج «" + type + "» في هذه المنافسة باعتماد");
          continue;
        }
        const before = state ? state.tableId : null;
        auto.step = "(" + (i + 1) + "/" + list.length + ") نضيف جدولًا تحت «" + type + "»…";
        UI.requestBarRender();
        button.click();
        state = await waitForTable(function (s) {
          return s.tableId !== before && !used[s.tableId] && formType(s.formTitle) === type && !s.items;
        }, 30000);
        if (!state) {
          notes.push(label + ": لم يفتح اعتماد الجدول الجديد — أعد المحاولة");
          stopped = true;
          break;
        }
      }
      boq.page = state;
      auto.step = "(" + (i + 1) + "/" + list.length + ") نستورد " + count(c.table.rows.length, "بندًا", "بندين", "بنود") + " إلى " + label + "…";
      UI.requestBarRender();
      const policy = c.table.type === "القوى العاملة" ? "repeat" : "first";
      const res = await ask("tanfeeth:boq-import", { tableId: state.tableId, rows: c.table.rows, policy: policy }, 120000);
      if (res && res.ok) {
        used[state.tableId] = true;
        boq.done[c.index] = state.tableId;
        saveDone();
        ok.push(c);
        suggested += c.table.suggestedItemCodes || 0;
        const name = (c.table.name || "").trim() || c.table.type;
        await ask("tanfeeth:boq-rename", { tableId: state.tableId, name: name }, 15000);
        if (res.emptyColumns && res.emptyColumns.length) {
          notes.push(label + ": أكمل " + res.emptyColumns.map(function (x) { return "«" + x + "»"; }).join("، "));
        }
        await sleep(1200);
      } else {
        const reason = res && res.reason;
        let text = IMPORT_ERRORS[reason] || "تعذر الاستيراد";
        if (reason === "ETIMAD_REJECTED") text = "رفضه اعتماد" + (res.message ? ": " + res.message : "");
        // الجدول الفارغ يبقى ويُعاد استعماله في المحاولة التالية.
        notes.push(label + ": " + text);
      }
    }
    auto.running = false;
    boq.busy = false;
    auto.step = "";
    const parts = [];
    if (ok.length) {
      const rows = ok.reduce(function (n, c) { return n + c.table.rows.length; }, 0);
      parts.push("استوردنا " + count(rows, "بندًا", "بندين", "بنود") + " في " + count(ok.length, "جدول", "جدولين", "جداول"));
    }
    if (suggested) parts.push(count(suggested, "رمز صنف مقترح", "رمزا صنف مقترحان", "رموز صنف مقترحة") + " من الدليل الموحد — راجعها");
    auto.summary = {
      tone: notes.length || suggested ? "warn" : "ok",
      text: parts.concat(notes).concat(["راجع الجداول ثم «حفظ ومتابعة» بنفسك"]).join(" — "),
    };
    refreshPageState();
    UI.requestBarRender();
  }

  // يبدأ وحده مرة لكل منافسة في الجلسة حين تُفتح صفحة الكميات وفيها ما يُستورد.
  function maybeAutoStart() {
    if (auto.running || auto.summary || !boq.data || !boq.key) return;
    const flag = "tnf-boq-auto:" + boq.key + ":" + location.pathname;
    try {
      if (sessionStorage.getItem(flag)) return;
    } catch (_e) {
      return;
    }
    if (!pendingTables().some(function (c) { return importable(c.table); })) return;
    if (!document.querySelector('button[onclick^="addTable("]')) return;
    try {
      sessionStorage.setItem(flag, "1");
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
    boq.data.tables.forEach(function (table, index) {
      if (boq.done[index] || !table.rows || !table.rows.length) return;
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
    const pendingAll = pendingTables();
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
      return !boq.done[c.index];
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

  function attachedNames() {
    const box = document.getElementById("attach_attachement_div");
    if (!box) return [];
    return Array.prototype.slice.call(box.querySelectorAll(".file_uploader_message a, .qq-upload-file")).map(function (a) {
      return norm(a.textContent);
    });
  }

  function fileFrom(res) {
    const binary = atob(res.base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new File([bytes], res.name, { type: res.mime || "application/pdf" });
  }

  /** ينتظر حتى ينهي رافع اعتماد ملفاتنا (نجاحًا أو فشلًا). */
  function waitUploads(names, timeoutMs) {
    const box = document.getElementById("attach_attachement_div");
    const wanted = names.map(norm);
    return new Promise(function (resolve) {
      const started = Date.now();
      (function poll() {
        const items = box ? Array.prototype.slice.call(box.querySelectorAll(".qq-upload-list li")) : [];
        const mine = items.filter(function (li) {
          const name = li.querySelector(".qq-upload-file");
          return name && wanted.indexOf(norm(name.textContent)) !== -1;
        });
        const ok = mine.filter(function (li) { return li.classList.contains("qq-upload-success"); }).length;
        const failed = mine.filter(function (li) { return li.classList.contains("qq-upload-fail"); }).length;
        const linked = attachedNames().filter(function (n) { return wanted.indexOf(n) !== -1; }).length;
        if (ok + failed >= wanted.length || linked >= wanted.length) {
          resolve({ ok: Math.max(ok, linked), failed: failed });
          return;
        }
        if (!mine.length && !linked && Date.now() - started > 8000) {
          resolve({ ok: 0, failed: 0, notStarted: true });
          return;
        }
        if (Date.now() - started > timeoutMs) {
          resolve({ ok: Math.max(ok, linked), failed: failed, timeout: true });
          return;
        }
        setTimeout(poll, 700);
      })();
    });
  }

  async function attachFiles(record) {
    const input = attachInput();
    const competitionId = record.meta && record.meta.competitionId;
    if (files.busy || !input) return;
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
      else if (present.indexOf(norm(res.name)) !== -1) notes.push(label + " مرفقة من قبل");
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
      const dt = new DataTransfer();
      dt.items.add(ready[i]);
      field.files = dt.files;
      field.dispatchEvent(new Event("change", { bubbles: true }));
      const one = await waitUploads([ready[i].name], 120000);
      outcome.ok += one.ok;
      outcome.failed += one.failed;
      if (one.timeout) outcome.timeout = true;
      if (one.notStarted) {
        outcome.notStarted = true;
        break;
      }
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
    const flag = "tnf-attach-auto:" + competitionId + ":" + record.savedAt + ":" + location.pathname;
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
