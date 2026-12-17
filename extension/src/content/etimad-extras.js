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
    boq.done = {};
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

  function renderBoq(ctx) {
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
    if (boq.busy) {
      out.actions.push(ctx.button("btn btn-primary", "loader", "جار الاستيراد", function () {}, { spin: true, disabled: true }));
      out.sub = boq.result ? boq.result.text : "جار الاستيراد…";
      return out;
    }
    if (!boq.page) {
      out.sub = "افتح جدولًا في اعتماد («إضافة جدول» تحت النوع) ليظهر زر الاستيراد";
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
      out.sub = "«" + (boq.page.tableName || "الجدول") + "» فيه " + boq.page.items + " بند — للاستيراد أضف جدولًا فارغًا";
    } else if (list.length) {
      // زر واحد: الشريط لا يتسع لأكثر من ذلك مع العنوان وسطر الحال.
      const next = list[0];
      out.actions.push(ctx.button("btn btn-primary", "upload", "استيراد " + count(next.table.rows.length, "بند", "بندين", "بنود"), function () {
        importTable(next);
      }));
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
    const dt = new DataTransfer();
    ready.forEach(function (f) { dt.items.add(f); });
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    files.result = { tone: "", text: "يرفع اعتماد " + count(ready.length, "ملفًا", "ملفين", "ملفات") + "…" };
    UI.requestBarRender();
    const outcome = await waitUploads(ready.map(function (f) { return f.name; }), 120000);
    files.busy = false;
    const parts = [];
    if (outcome.ok) parts.push("أرفقنا " + count(outcome.ok, "ملفًا", "ملفين", "ملفات") + " في «الملفات الداعمة»");
    if (outcome.failed) parts.push("رفض اعتماد " + count(outcome.failed, "ملفًا", "ملفين", "ملفات") + " — راجع الحجم والصيغة");
    if (outcome.timeout) parts.push("الرفع لم ينته بعد — راجع القائمة");
    if (outcome.notStarted) parts.push("رافع اعتماد لم يستلم الملفات — أعد تحميل الصفحة ثم حاول، أو أرفقها بـ«إختر ملفًا»");
    files.result = { tone: outcome.failed || outcome.timeout || outcome.notStarted || notes.length ? "warn" : "ok", text: parts.concat(notes).join(" — ") };
    UI.requestBarRender();
  }

  function renderFiles(ctx) {
    if (!attachInput()) return null;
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
