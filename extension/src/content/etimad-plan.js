// تنفيذ — الخطة السنوية في اعتماد | سكربت صفحة نشر الخطة
// إن ظهر في الصفحة نموذج بعناوين حقول الخطة («اسم المشروع» مع «الربع» / «طبيعة المشروع» /
// «مدة التنفيذ» / «مكان التنفيذ»)، أو حقل رفع ملف بجانب نص يذكر الخطة، وكانت في الإضافة خطة
// مجهّزة (تبويب «الخطة» في اللوحة)، يتولّى شريط تنفيذ الصفحة:
//   «خطة 2027 · البند 3 من 12» ← السابق / التالي · «تعبئة البند» · «إرفاق ملف Excel».
// التعبئة بنص العنوان (أسماء حقول اعتماد في هذه الصفحة غير ملتقطة بعد) — المنطق النقي في
// etimad-plan-match.js. لا نضغط «حفظ» ولا «إضافة» ولا «نشر» أبدًا (R-03).
// غير مُجرَّب على اعتماد الحي بعد: صفحات نشر الخطة لم تصلنا.

"use strict";

(function () {
  if (typeof TNF_UI === "undefined" || typeof TNF_PLAN_MATCH === "undefined") return;
  const UI = TNF_UI;
  const P = TNF_PLAN_MATCH;

  const CONTROL_SEL =
    'input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="file"]):not([type="image"]):not([type="checkbox"]), select, textarea';
  const LABEL_TEXT = {
    title: "اسم المشروع",
    quarter: "الربع السنوي المتوقع",
    year: "السنة",
    place: "مكان التنفيذ",
    nature: "طبيعة المشروع",
    description: "وصف المشروع",
    status: "الحالة",
    duration: "مدة التنفيذ",
    durationUnit: "وحدة المدة",
    durationDays: "المدة (أيام)",
    durationMonths: "المدة (شهور)",
    durationYears: "المدة (سنين)",
  };
  const FILL_ORDER = ["title", "quarter", "year", "place", "nature", "description", "status", "durationDays", "durationMonths", "durationYears", "duration", "durationUnit"];

  const view = {
    record: null, // { planId, payload, savedAt }
    index: 0,
    scan: { labels: [], keys: [], isForm: false, fileInputs: [] },
    busy: false,
    attaching: false,
    sub: "",
    tone: "",
    results: null,
  };

  // ─────────────────────────────────────────────────────────── القراءة ──

  function visible(el) {
    if (!el || !el.isConnected) return false;
    if (el.closest("[hidden]")) return false;
    const r = el.getClientRects();
    return r.length > 0;
  }

  /** عناوين حقول الخطة في الصفحة: [{ key, el }] بترتيب المستند (قد يتكرر المفتاح: رأس جدول ثم النموذج). */
  function findLabels(doc) {
    const out = [];
    const seenEl = new Set();
    const root = doc.body || doc.documentElement;
    if (!root) return out;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        const t = n.nodeValue ? n.nodeValue.trim() : "";
        if (t.length < 3 || t.length > 80) return NodeFilter.FILTER_REJECT;
        const p = n.parentElement;
        if (!p || /^(SCRIPT|STYLE|OPTION|SELECT|TEXTAREA|NOSCRIPT|BUTTON)$/.test(p.tagName)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let n;
    let guard = 0;
    while ((n = walker.nextNode()) && guard++ < 20000) {
      const p = n.parentElement;
      if (seenEl.has(p)) continue;
      const whole = (p.textContent || "").trim();
      let key = whole.length <= 60 && !p.querySelector(CONTROL_SEL) ? P.classifyLabel(whole) : null;
      if (!key) key = P.classifyLabel(n.nodeValue);
      if (!key || !visible(p)) continue;
      seenEl.add(p);
      out.push({ key: key, el: p });
    }
    return out;
  }

  function isControl(el) {
    return Boolean(el && el.matches && el.matches(CONTROL_SEL));
  }

  /** أول حقل بعد العنوان في المجموعة نفسها، دون العبور إلى عنوان حقل آخر. */
  function controlFor(label, labelEls, claimed) {
    const el = label.el;
    const free = function (c) {
      return c && !claimed.has(c) && (c.tagName === "SELECT" || visible(c));
    };
    const forId = (el.closest("label") || el).getAttribute("for");
    if (forId) {
      const c = document.getElementById(forId);
      if (isControl(c) && free(c)) return c;
    }
    const inLabel = el.closest("label") && el.closest("label").querySelector(CONTROL_SEL);
    if (free(inLabel)) return inLabel;
    // عنوان في رأس عمود جدول: الحقل في العمود نفسه، لا في الأخ التالي.
    if (el.closest("th")) return tableCellControl(el, claimed);
    return siblingControl(el, labelEls, free) || tableCellControl(el, claimed);
  }

  function siblingControl(el, labelEls, free) {
    const firstOtherLabel = function (node) {
      for (let i = 0; i < labelEls.length; i++) {
        const other = labelEls[i];
        if (other !== el && (node === other || node.contains(other))) return other;
      }
      return null;
    };
    let node = el;
    for (let depth = 0; node && depth < 5 && node !== document.body; depth++) {
      for (let sib = node.nextElementSibling; sib; sib = sib.nextElementSibling) {
        if (isControl(sib) && free(sib)) return sib;
        const all = sib.querySelectorAll ? sib.querySelectorAll(CONTROL_SEL) : [];
        const other = firstOtherLabel(sib);
        // حقل قبل أي عنوان آخر داخل هذا الأخ — وإلا فالحقل لعنوان غيره.
        for (let i = 0; i < all.length; i++) {
          if (!free(all[i])) continue;
          if (other && (other.compareDocumentPosition(all[i]) & Node.DOCUMENT_POSITION_FOLLOWING)) return null;
          return all[i];
        }
        if (other) return null;
      }
      node = node.parentElement;
      if (node && node.tagName === "FORM") break;
    }
    return null;
  }

  /** جدول: العنوان في رأس العمود والحقل في الخلية نفسها من صف تالٍ (أول صف فارغ). */
  function tableCellControl(el, claimed) {
    const cell = el.closest("th, td");
    const row = cell && cell.parentElement;
    const table = row && row.closest("table");
    if (!table) return null;
    const col = Array.prototype.indexOf.call(row.children, cell);
    const rows = Array.prototype.slice.call(table.querySelectorAll("tr"));
    const start = rows.indexOf(row);
    let first = null;
    for (let i = start + 1; i < rows.length; i++) {
      const c = rows[i].children[col];
      const ctl = c && c.querySelector(CONTROL_SEL);
      if (!ctl || claimed.has(ctl)) continue;
      if (!first) first = ctl;
      if (!ctl.value) return ctl;
    }
    return first;
  }

  /** حقول رفع ملف الخطة: داخل نموذج الخطة، أو بجانب نص يذكر الخطة، وتقبل Excel. */
  function findFileInputs(formRoot) {
    const inputs = Array.prototype.slice.call(document.querySelectorAll('input[type="file"]'));
    return inputs.filter(function (input) {
      if (!P.acceptsExcel(input.getAttribute("accept"))) return false;
      if (formRoot && formRoot.contains(input)) return true;
      let node = input.parentElement;
      for (let depth = 0; node && depth < 4; depth++) {
        if ((node.textContent || "").length < 600 && P.mentionsPlan(node.textContent)) return true;
        node = node.parentElement;
      }
      return false;
    });
  }

  function scanPage() {
    const labels = findLabels(document);
    const keys = labels.map(function (l) { return l.key; }).filter(function (k, i, all) { return all.indexOf(k) === i; });
    const isForm = P.looksLikePlanForm(keys);
    let formRoot = null;
    if (isForm) {
      const titles = labels.filter(function (l) { return l.key === "title"; });
      const inForm = titles.find(function (l) { return l.el.closest("form"); });
      formRoot = inForm ? inForm.el.closest("form") : null;
    }
    return { labels: labels, keys: keys, isForm: isForm, fileInputs: findFileInputs(formRoot) };
  }

  // ─────────────────────────────────────────────────────────── الكتابة ──

  function setNativeValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc && typeof desc.set === "function") desc.set.call(el, value);
    else el.value = value;
  }

  function fire(el, types) {
    types.forEach(function (type) {
      try {
        el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
      } catch (_e) {
        /* ignore */
      }
    });
  }

  let bridgeAsked = false;
  let bridgeId = 0;
  /** select2 في اعتماد يتبع jQuery — جسر الصفحة (page-bridge.js) يحرّكه. */
  function jquerySync(el, value) {
    try {
      if (!bridgeAsked && !document.documentElement.hasAttribute("data-tnf-bridge")) {
        bridgeAsked = true;
        const s = document.createElement("script");
        s.src = chrome.runtime.getURL("src/content/page-bridge.js");
        s.onload = function () { s.remove(); };
        (document.head || document.documentElement).appendChild(s);
      }
      if (!el.hasAttribute("data-tanfeeth-id")) {
        bridgeId += 1;
        el.setAttribute("data-tanfeeth-id", "plan-" + bridgeId);
      }
      document.dispatchEvent(new CustomEvent("tanfeeth:jquery-sync", { detail: JSON.stringify({ id: el.getAttribute("data-tanfeeth-id"), values: value }) }));
    } catch (_e) {
      /* ignore */
    }
  }

  function radioText(r) {
    const wrap = r.closest("label");
    if (wrap) return wrap.textContent || "";
    if (r.id) {
      const l = document.querySelector('label[for="' + CSS.escape(r.id) + '"]');
      if (l) return l.textContent || "";
    }
    let text = "";
    for (let n = r.nextSibling; n && !(n.tagName === "INPUT"); n = n.nextSibling) text += n.textContent || "";
    return text || r.value;
  }

  /** يكتب القيمة في الحقل: { status: filled|no-option|no-value, detail }. */
  function writeControl(control, key, value) {
    if (value == null) return { status: "no-value", detail: "لا قيمة في الخطة" };
    if (control.tagName === "SELECT") {
      const options = Array.prototype.slice.call(control.options).map(function (o) {
        return { text: o.textContent, value: o.value, el: o };
      });
      const hit = P.matchOption(options, value, key);
      if (!hit) return { status: "no-option", detail: "لا خيار مطابق: " + value };
      setNativeValue(control, hit.value);
      fire(control, ["input", "change", "blur"]);
      jquerySync(control, hit.value);
      return { status: "filled", detail: (hit.text || "").trim() };
    }
    if (control.type === "radio") {
      const group = control.name
        ? Array.prototype.slice.call((control.form || document).querySelectorAll('input[type="radio"][name="' + CSS.escape(control.name) + '"]'))
        : [control];
      const options = group.map(function (r) { return { text: radioText(r), value: r.value, el: r }; });
      const hit = P.matchOption(options, value, key);
      if (!hit) return { status: "no-option", detail: "لا خيار مطابق: " + value };
      if (!hit.el.checked) hit.el.click();
      fire(hit.el, ["input", "change"]);
      return { status: "filled", detail: (hit.text || "").trim() };
    }
    const text = control.type === "number" ? String(value).replace(/[^\d.]/g, "") : String(value);
    control.focus({ preventScroll: true });
    setNativeValue(control, text);
    fire(control, ["input", "change", "blur"]);
    return { status: "filled", detail: text.slice(0, 60) };
  }

  /** وحدة المدة حين يكون للمدة حقل واحد: قائمة بجانبه فيها أيام/شهور/سنين. */
  function unitSelectNear(control, claimed) {
    let node = control.parentElement;
    for (let depth = 0; node && depth < 3; depth++) {
      const selects = Array.prototype.slice.call(node.querySelectorAll("select"));
      const hit = selects.find(function (s) {
        return s !== control && !claimed.has(s) && Array.prototype.some.call(s.options, function (o) { return P.unitOf(o.textContent); });
      });
      if (hit) return hit;
      node = node.parentElement;
    }
    return null;
  }

  function currentRow() {
    const rows = (view.record && view.record.payload && view.record.payload.rows) || [];
    return rows[Math.min(Math.max(0, view.index), rows.length - 1)] || null;
  }

  /** «حقل» / «حقلان» / «3 حقول» / «11 حقلًا». */
  function fields(n) {
    if (n === 1) return "حقل واحد";
    if (n === 2) return "حقلان";
    return n + (n >= 3 && n <= 10 ? " حقول" : " حقلًا");
  }

  async function fillRow() {
    const row = currentRow();
    if (!row || view.busy) return;
    view.busy = true;
    view.sub = "جار تعبئة البند…";
    view.tone = "";
    UI.requestBarRender();
    const scan = scanPage();
    view.scan = scan;
    const labelEls = scan.labels.map(function (l) { return l.el; });
    const claimed = new Set();
    const results = [];
    const byKey = {};
    scan.labels.forEach(function (l) { (byKey[l.key] = byKey[l.key] || []).push(l); });
    const hasSplitDuration = Boolean(byKey.durationDays || byKey.durationMonths || byKey.durationYears);

    FILL_ORDER.forEach(function (key) {
      if (key === "duration" && hasSplitDuration) return;
      if (key === "durationUnit" && !byKey.durationUnit) return; // يُكتب مع «duration» إن وُجدت قائمته
      if (/^duration(Days|Months|Years)$/.test(key) && !hasSplitDuration) return;
      const candidates = byKey[key];
      if (!candidates) {
        results.push({ key: key, label: LABEL_TEXT[key], status: "missing", detail: "لم نجد الحقل في الصفحة" });
        return;
      }
      let control = null;
      for (let i = 0; i < candidates.length && !control; i++) control = controlFor(candidates[i], labelEls, claimed);
      if (!control) {
        results.push({ key: key, label: LABEL_TEXT[key], status: "missing", detail: "وجدنا العنوان دون حقل بجانبه" });
        return;
      }
      claimed.add(control);
      let res;
      try {
        res = writeControl(control, key, P.valueFor(key, row));
      } catch (err) {
        res = { status: "no-option", detail: String((err && err.message) || err) };
      }
      results.push(Object.assign({ key: key, label: LABEL_TEXT[key] }, res));
      if (res.status === "filled") control.setAttribute("data-tanfeeth-filled", "1");

      if (key === "duration" && !byKey.durationUnit) {
        const unit = unitSelectNear(control, claimed);
        if (unit) {
          claimed.add(unit);
          results.push(Object.assign({ key: "durationUnit", label: LABEL_TEXT.durationUnit }, writeControl(unit, "durationUnit", P.valueFor("durationUnit", row))));
        }
      }
    });

    view.results = results;
    view.busy = false;
    const filled = results.filter(function (r) { return r.status === "filled"; });
    const failed = results.filter(function (r) { return r.status !== "filled"; });
    if (filled.length) {
      view.sub = "عُبّئ " + fields(filled.length) + (failed.length ? " · لم يُعبّأ " + failed.length + " (" + failed.map(function (r) { return r.label; }).join("، ") + ")" : "") + " — راجع ثم اضغط حفظ بنفسك";
      view.tone = failed.length ? "warn" : "ok";
    } else {
      view.sub = "لم نجد حقول البند في هذه الصفحة — افتح نموذج إضافة البند ثم أعد المحاولة";
      view.tone = "warn";
    }
    await UI.storageSet({ [UI.KEYS.planLog]: { planId: view.record.planId, index: view.index, no: row.no, title: row.title, at: Date.now(), results: results } });
    UI.requestBarRender();
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function attachExcel() {
    if (view.attaching || !view.record) return;
    const input = scanPage().fileInputs[0];
    if (!input) {
      view.sub = "لم نجد حقل رفع ملف في الصفحة";
      view.tone = "warn";
      UI.requestBarRender();
      return;
    }
    view.attaching = true;
    view.sub = "نجهّز ملف Excel من تنفيذ…";
    view.tone = "";
    UI.requestBarRender();
    const res = await UI.send({ type: "TNF_PLAN_XLSX", planId: view.record.planId });
    view.attaching = false;
    if (!res || !res.ok || !res.base64) {
      view.sub = (res && res.message) || "تعذر تجهيز ملف Excel.";
      view.tone = "warn";
      UI.requestBarRender();
      return;
    }
    try {
      const file = new File([base64ToBytes(res.base64)], res.name, { type: res.mime });
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      fire(input, ["input", "change"]);
      view.sub = "أرفقنا «" + res.name + "» — راجع ثم اضغط حفظ أو رفع بنفسك";
      view.tone = "ok";
    } catch (err) {
      view.sub = "تعذر وضع الملف في حقل الرفع: " + String((err && err.message) || err);
      view.tone = "warn";
    }
    UI.requestBarRender();
  }

  async function move(delta) {
    const rows = (view.record && view.record.payload.rows) || [];
    if (!rows.length) return;
    view.index = Math.min(rows.length - 1, Math.max(0, view.index + delta));
    view.results = null;
    view.sub = "";
    view.tone = "";
    await UI.storageSet({ [UI.KEYS.planCursor]: { planId: view.record.planId, index: view.index } });
    UI.requestBarRender();
  }

  // ──────────────────────────────────────────────────────── شريط تنفيذ ──

  function barMode() {
    return {
      id: "annual-plan",
      signedOutTitle: "تنفيذ — نشر الخطة السنوية في اعتماد",
      matches: function () {
        return Boolean(view.record) && (view.scan.isForm || view.scan.fileInputs.length > 0);
      },
      render: function (kit) {
        const payload = view.record.payload;
        const rows = payload.rows || [];
        const fresh = P.isFresh(view.record);
        const title = "خطة " + payload.year + (rows.length ? " · البند " + (view.index + 1) + " من " + rows.length : " · لا بنود");
        const actions = [];
        if (!fresh) {
          actions.push(kit.button("btn btn-primary", "refresh", "تحديث الخطة", function () { UI.openPanel("plan"); }));
          return { title: title, sub: "بيانات الخطة أقدم من ١٢ ساعة — حدّثها من تبويب «الخطة» في اللوحة", tone: "warn", actions: actions };
        }
        const row = currentRow();
        if (view.scan.isForm && rows.length) {
          actions.push(kit.button("icon-btn", "chevronRight", "البند السابق", function () { move(-1); }, { disabled: view.index <= 0 || view.busy }));
          actions.push(kit.button("icon-btn", "chevronLeft", "البند التالي", function () { move(1); }, { disabled: view.index >= rows.length - 1 || view.busy }));
          actions.push(kit.button("btn btn-primary", view.busy ? "loader" : "fill", view.busy ? "جار التعبئة" : "تعبئة البند", fillRow, { spin: view.busy, disabled: view.busy }));
        }
        if (view.scan.fileInputs.length) {
          actions.push(kit.button(view.scan.isForm ? "btn btn-ghost" : "btn btn-primary", view.attaching ? "loader" : "upload", "إرفاق ملف Excel", attachExcel, { spin: view.attaching, disabled: view.attaching }));
        }
        actions.push(kit.button("icon-btn", "list", "تفاصيل الخطة", function () { UI.openPanel("plan"); }));
        const sub = view.sub || (row ? row.no + ". " + row.title + " — صفحة الخطة غير مُجرّبة على اعتماد الحي بعد، راجع كل حقل" : "");
        return { title: title, sub: sub, tone: view.tone || "", actions: actions };
      },
    };
  }

  // ─────────────────────────────────────────────────────────── التشغيل ──

  function signature(scan) {
    return scan.keys.join(",") + "|" + scan.isForm + "|" + scan.fileInputs.length;
  }

  let timer = 0;
  function rescan() {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (!view.record) return; // لا خطة مجهزة: لا نقرأ الصفحة أصلًا
      const before = signature(view.scan);
      view.scan = scanPage();
      if (signature(view.scan) !== before) UI.requestBarRender();
    }, 500);
  }

  async function loadRecord() {
    const items = await UI.storageGet([UI.KEYS.plan, UI.KEYS.planCursor]);
    const rec = items[UI.KEYS.plan];
    view.record = rec && rec.payload && Array.isArray(rec.payload.rows) ? rec : null;
    const cur = items[UI.KEYS.planCursor];
    view.index = view.record && cur && cur.planId === view.record.planId ? Number(cur.index) || 0 : 0;
    if (view.record) {
      view.scan = scanPage();
    } else {
      view.scan = { labels: [], keys: [], isForm: false, fileInputs: [] };
    }
    UI.requestBarRender();
  }

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== "local") return;
    if (changes[UI.KEYS.plan]) {
      view.results = null;
      view.sub = "";
      loadRecord();
    } else if (changes[UI.KEYS.planCursor] && view.record) {
      const cur = changes[UI.KEYS.planCursor].newValue;
      if (cur && cur.planId === view.record.planId && cur.index !== view.index) {
        view.index = Number(cur.index) || 0;
        view.results = null;
        view.sub = "";
        UI.requestBarRender();
      }
    }
  });

  try {
    new MutationObserver(rescan).observe(document.documentElement, { childList: true, subtree: true });
  } catch (_e) {
    /* ignore */
  }

  UI.registerBarMode(barMode());
  loadRecord();
})();
