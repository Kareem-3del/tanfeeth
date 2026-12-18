// تنفيذ — التعبئة في اعتماد | page-context bridge
// Injected into the Etimad page's main world (via web_accessible_resources).
// The isolated content script cannot reach the page's jQuery, Vue or SheetJS,
// so the few things that need them live here.
//
// 1) tanfeeth:jquery-sync — the content script tags an element with
//    data-tanfeeth-id="N" and dispatches { id, values }; we call
//    jQuery(el).val(values).trigger("change") so select2 widgets follow.
//
// 2) tanfeeth:boq-state → tanfeeth:boq-state-result — what the quantities step
//    (الخطوة ٦) shows now: the open table, its form (type), its header, rows.
//
// 3) tanfeeth:boq-import → tanfeeth:boq-import-result — builds an Excel file
//    for the open table with the page's own SheetJS, on Etimad's own export
//    template when it can be read, puts it in the table's «استيراد» input and
//    lets Etimad's own handler upload it. Etimad answers «تم الحفظ بنجاح» and
//    reloads the table; we pass its answer back.

"use strict";

(function () {
  if (window.__tanfeethBridgeInstalled) return;
  window.__tanfeethBridgeInstalled = true;

  function reply(type, reqId, data) {
    document.dispatchEvent(new CustomEvent(type, { detail: JSON.stringify(Object.assign({ reqId: reqId }, data)) }));
  }

  function parse(event) {
    try {
      return event && typeof event.detail === "string" ? JSON.parse(event.detail) : null;
    } catch (_e) {
      return null;
    }
  }

  document.addEventListener("tanfeeth:jquery-sync", function (event) {
    try {
      const msg = parse(event);
      if (!msg || msg.id == null) return;
      const el = document.querySelector('[data-tanfeeth-id="' + String(msg.id) + '"]');
      if (!el) return;
      const jq = window.jQuery || window.$;
      if (typeof jq !== "function") return;
      jq(el).val(msg.values).trigger("change");
    } catch (err) {
      // Never let the bridge break the host page.
      if (window.console && console.warn) console.warn("[Tanfeeth] bridge error:", err);
    }
  });

  // معايير التقييم: «إضافة» (addCriteria) تقرأ نموذج Vue لا الحقل، فنضبطه هنا.
  // لا نستدعي addCriteria ولا أي طلب — الضغط يبقى على زر اعتماد نفسه.
  document.addEventListener("tanfeeth:criteria-model", function (event) {
    try {
      const msg = parse(event);
      const app = window.app;
      if (!msg || !app || typeof app !== "object" || !("criterionName" in app)) return;
      if (msg.isLevelTwo === "true" || msg.isLevelTwo === "false") app.isLevelTwo = msg.isLevelTwo;
      if (typeof msg.criterionName === "string") app.criterionName = msg.criterionName;
      if (msg.selectedLevel !== undefined && msg.selectedLevel !== null && "selectedLevel" in app) {
        const wanted = String(msg.selectedLevel);
        const levels = Array.isArray(app.levels) ? app.levels : [];
        const hit = levels.find(function (l) { return String(l && l.tenderCriteriaId) === wanted; });
        app.selectedLevel = hit ? hit.tenderCriteriaId : wanted;
      }
    } catch (err) {
      if (window.console && console.warn) console.warn("[Tanfeeth] bridge error:", err);
    }
  });

  // ─────────────────────────────────────────── جداول الكميات (الخطوة ٦) ──

  /** يوحّد العنوان العربي: بلا تشكيل ولا نجمة، والهمزات والتاء والياء موحّدة. */
  function norm(text) {
    return String(text == null ? "" : text)
      .replace(/[ً-ْـ*]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/\s+/g, " ")
      .trim();
  }

  const ORDINALS = [
    ["الاولي", 1], ["الاول", 1], ["الثانيه", 2], ["الثاني", 2], ["الثالثه", 3], ["الثالث", 3],
    ["الرابعه", 4], ["الرابع", 4], ["الخامسه", 5], ["الخامس", 5],
  ];

  function yearOf(label) {
    for (let i = 0; i < ORDINALS.length; i++) {
      if (label.indexOf(ORDINALS[i][0]) !== -1) return ORDINALS[i][1];
    }
    const digit = label.match(/(?:السنه|year)\s*(\d)/i);
    return digit ? Number(digit[1]) : null;
  }

  /** الجدول المفتوح الآن: معرّفه من حقل «استيراد» الظاهر. */
  function openTable() {
    const inputs = Array.prototype.slice.call(document.querySelectorAll('input[type="file"][id^="importFile_"]'));
    const input = inputs.find(function (i) {
      return i.closest("#tableContainer") || i.closest(".card-body");
    }) || inputs[0];
    if (!input) return null;
    const tableId = input.id.slice("importFile_".length);
    const scope = input.closest("#tableContainer") || input.closest(".card-body") || document;
    const save = scope.querySelector("[data-table-id][data-form-id]");
    const formId = save ? save.getAttribute("data-form-id") : null;
    let formTitle = "";
    if (formId) {
      const add = document.getElementById(formId);
      formTitle = (add && (add.getAttribute("data-original-title") || add.getAttribute("title"))) || "";
    }
    const nameEl = scope.querySelector(".tableName");
    const table = scope.querySelector("table");
    return {
      input: input,
      scope: scope,
      table: table,
      tableId: tableId,
      formId: formId,
      formTitle: formTitle.trim(),
      tableName: nameEl ? nameEl.textContent.trim() : "",
    };
  }

  /** معرّف المنافسة الرقمي وعدد البنود من مكوّن Vue الذي يعرض الجدول. */
  function vueState() {
    const vm = window.Tender;
    const url = (vm && vm.resource_url) || "";
    const m = String(url).match(/tenderId=(\d+)/);
    let items = null;
    // totalCount = بنود الجدول المفتوح. QuantityTableItems في اعتماد الحي قائمة
    // الجداول نفسها (tableHtml لكل جدول) لا بنودها، فلا تُعدّ بنودًا.
    if (vm && typeof vm.totalCount === "number" && vm.totalCount > 0) items = vm.totalCount;
    return { tenderId: m ? m[1] : null, items: items };
  }

  /** عناوين الجدول المعروض كشبكة صفوف × أعمدة، بفكّ colspan/rowspan. */
  function domHeader(table) {
    if (!table) return null;
    const head = table.tHead || table.querySelector("thead");
    const trs = head ? Array.prototype.slice.call(head.rows) : [];
    if (!trs.length) return null;
    const grid = [];
    const merges = [];
    trs.forEach(function (tr, r) {
      grid[r] = grid[r] || [];
      let c = 0;
      Array.prototype.slice.call(tr.cells).forEach(function (cell) {
        while (grid[r][c] !== undefined) c += 1;
        const text = cell.textContent.replace(/\s+/g, " ").trim();
        const cs = Math.max(1, cell.colSpan || 1);
        const rs = Math.max(1, cell.rowSpan || 1);
        for (let dr = 0; dr < rs; dr++) {
          grid[r + dr] = grid[r + dr] || [];
          for (let dc = 0; dc < cs; dc++) grid[r + dr][c + dc] = dr === 0 && dc === 0 ? text : "";
        }
        if (cs > 1 || rs > 1) merges.push({ s: { r: r, c: c }, e: { r: r + rs - 1, c: c + cs - 1 } });
        c += cs;
      });
    });
    const width = grid.reduce(function (w, row) { return Math.max(w, row.length); }, 0);
    grid.forEach(function (row) { for (let c = 0; c < width; c++) if (row[c] === undefined) row[c] = ""; });
    // عمود الأزرار (بلا عنوان في كل الصفوف) ليس من القالب.
    const keep = [];
    for (let c = 0; c < width; c++) {
      if (grid.some(function (row) { return row[c]; })) keep.push(c);
    }
    const remap = {};
    keep.forEach(function (c, i) { remap[c] = i; });
    return {
      rows: grid.map(function (row) { return keep.map(function (c) { return row[c]; }); }),
      merges: merges.filter(function (m) { return remap[m.s.c] !== undefined && remap[m.e.c] !== undefined; })
        .map(function (m) { return { s: { r: m.s.r, c: remap[m.s.c] }, e: { r: m.e.r, c: remap[m.e.c] } }; }),
      source: "page",
    };
  }

  /** قالب اعتماد نفسه: تصدير الجدول المفتوح (فارغ = عناوين فقط). */
  async function exportHeader(t, tenderId, years) {
    const XLSX = window.XLSX;
    if (!XLSX || !tenderId || !t.formId) return null;
    const url = "/Tender/ExportTenderTableQuantityItemsAsync_New?tableId=" + encodeURIComponent(t.tableId) +
      "&isNewChange=false&tenderId=" + encodeURIComponent(tenderId) +
      "&yearsCount=" + encodeURIComponent(years) + "&formId=" + encodeURIComponent(t.formId);
    try {
      const res = await fetch(url, { credentials: "same-origin" });
      if (!res.ok) return null;
      const type = res.headers.get("content-type") || "";
      if (type.indexOf("html") !== -1 || type.indexOf("json") !== -1) return null;
      const wb = XLSX.read(new Uint8Array(await res.arrayBuffer()), { type: "array" });
      const name = wb.SheetNames[0];
      const sheet = wb.Sheets[name];
      const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false });
      // صفوف العنوان: الصفوف الأولى التي فيها نص قبل أول صف بيانات.
      const rows = [];
      for (let r = 0; r < Math.min(aoa.length, 4); r++) {
        const row = aoa[r].map(function (v) { return String(v == null ? "" : v).trim(); });
        if (!row.some(Boolean)) continue;
        if (rows.length && /^\d+$/.test(row[0])) break; // بداية البيانات
        rows.push(row);
      }
      if (!rows.length) return null;
      return { rows: rows, merges: (sheet["!merges"] || []).filter(function (m) { return m.s.r < rows.length; }), sheetName: name, source: "etimad" };
    } catch (_e) {
      return null;
    }
  }

  /** وصف كل عمود من صفوف العنوان (مع نسخ نص الخلية المدمجة إلى ما تغطيه). */
  function describeColumns(header) {
    const rows = header.rows.map(function (r) { return r.slice(); });
    (header.merges || []).forEach(function (m) {
      const text = (rows[m.s.r] || [])[m.s.c] || "";
      for (let r = m.s.r; r <= m.e.r; r++) {
        for (let c = m.s.c; c <= m.e.c; c++) if (rows[r] && !rows[r][c]) rows[r][c] = text;
      }
    });
    const width = rows.reduce(function (w, row) { return Math.max(w, row.length); }, 0);
    const cols = [];
    for (let c = 0; c < width; c++) {
      const parts = rows.map(function (row) { return norm(row[c] || ""); }).filter(Boolean);
      const label = parts.filter(function (p, i) { return parts.indexOf(p) === i; }).join(" ");
      let kind = "field";
      let year = null;
      const last = parts.length ? parts[parts.length - 1] : "";
      if (!label) kind = "empty";
      else if (last === "مسلسل" || last === "م" || last === "#") kind = "serial";
      else if (last.indexOf("مرفقات") !== -1) kind = "attachment";
      else if (label.indexOf("الكميه") !== -1 || yearOf(label) !== null) {
        kind = "quantity";
        year = yearOf(label) || 1;
      }
      cols.push({ index: c, label: label, last: last, kind: kind, year: year });
    }
    return cols;
  }

  /** «14000» ← 14000: الكميات والأعداد تُكتب أرقامًا لا نصوصًا. */
  function numeric(v) {
    if (typeof v === "number") return v;
    const t = String(v == null ? "" : v).replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x660); }).replace(/[,،\s]/g, "");
    return /^\d+(\.\d+)?$/.test(t) ? Number(t) : v;
  }

  function valueFor(col, row, index, policy) {
    const v = rawValueFor(col, row, index, policy);
    return col.kind === "quantity" || col.last === "العدد" ? numeric(v) : v;
  }

  function rawValueFor(col, row, index, policy) {
    if (col.kind === "serial") return index + 1;
    if (col.kind === "attachment" || col.kind === "empty") return "";
    const byLabel = {};
    Object.keys(row).forEach(function (k) { byLabel[norm(k)] = row[k]; });
    if (col.kind === "quantity") {
      const q = byLabel["الكميه"] != null ? byLabel["الكميه"] : byLabel["العدد"];
      if (q == null || q === "") return "";
      return col.year === 1 || policy === "repeat" ? q : "";
    }
    if (byLabel[col.last] != null) return byLabel[col.last];
    if (byLabel[col.label] != null) return byLabel[col.label];
    if (col.last === "العدد" && byLabel["الكميه"] != null) return byLabel["الكميه"];
    if (col.last === "الرمز الانشائي") return "غير محدد";
    return "";
  }

  async function boqState() {
    const t = openTable();
    if (!t) return { ok: false, reason: "NO_TABLE" };
    const vs = vueState();
    const header = domHeader(t.table);
    const cols = header ? describeColumns(header) : [];
    const years = cols.filter(function (c) { return c.kind === "quantity"; }).length || 1;
    // صفوف الجدول المرسومة، وشاشة «جار التحميل» في اعتماد: جدولٌ يُحمَّل يبدو فارغًا.
    const body = t.table && t.table.tBodies && t.table.tBodies[0];
    const rows = body ? Array.prototype.filter.call(body.rows, function (tr) { return tr.cells.length > 1; }).length : 0;
    const loader = document.getElementById("LoadingSite");
    // ‏#LoadingSite ثابت الموضع (offsetParent دائمًا null) — يُحكم بالعرض والشفافية.
    const ls = loader ? getComputedStyle(loader) : null;
    const loading = Boolean(ls && ls.display !== "none" && ls.visibility !== "hidden" && Number(ls.opacity) > 0.05 && loader.getClientRects().length > 0);
    return {
      ok: true,
      tableId: t.tableId,
      formId: t.formId,
      formTitle: t.formTitle,
      tableName: t.tableName,
      tenderId: vs.tenderId,
      items: vs.items,
      rows: rows,
      loading: loading,
      years: years,
      columns: cols.map(function (c) { return c.label; }),
      hasXlsx: Boolean(window.XLSX),
    };
  }

  document.addEventListener("tanfeeth:boq-state", function (event) {
    const msg = parse(event) || {};
    boqState().then(
      function (state) { reply("tanfeeth:boq-state-result", msg.reqId, state); },
      function (err) { reply("tanfeeth:boq-state-result", msg.reqId, { ok: false, reason: String(err && err.message || err) }); }
    );
  });

  // مراقبة طلب الاستيراد على مستوى XMLHttpRequest: تعمل أيًّا كانت نسخة jQuery
  // التي أطلقته، ولا تعتمد على أحداث ajax العامة.
  const importWatchers = [];
  (function watchXhr() {
    const proto = XMLHttpRequest.prototype;
    if (proto.__tanfeethWatched) return;
    proto.__tanfeethWatched = true;
    const open = proto.open;
    const send = proto.send;
    proto.open = function (method, url) {
      this.__tanfeethUrl = String(url || "");
      return open.apply(this, arguments);
    };
    proto.send = function () {
      const xhr = this;
      if (xhr.__tanfeethUrl && xhr.__tanfeethUrl.indexOf("ImportTenderTableQuantityItemsAsync") !== -1) {
        importWatchers.slice().forEach(function (w) { w.onSend(); });
        xhr.addEventListener("loadend", function () {
          let message = "";
          try {
            const text = String(xhr.responseText || "");
            try {
              const parsed = JSON.parse(text);
              // اعتماد يرد بنص، أو بكائن {message: "توجد مشكلة… العمود (…)، الصف رقم (…)"}.
              message =
                typeof parsed === "string"
                  ? parsed
                  : parsed && typeof parsed.message === "string"
                    ? parsed.message
                    : text;
            } catch (_e) {
              message = /<html/i.test(text) ? "" : text;
            }
          } catch (_e) { /* ignore */ }
          const result = { status: xhr.status, ok: xhr.status >= 200 && xhr.status < 300, message: message.slice(0, 400) };
          importWatchers.slice().forEach(function (w) { w.onDone(result); });
        });
      }
      return send.apply(this, arguments);
    };
  })();

  /** ينتظر طلب الاستيراد: started تُحل عند الإرسال (أو false بعد startMs)، done بالنتيجة. */
  function watchImport(startMs, doneMs) {
    let resolveStarted;
    let resolveDone;
    const started = new Promise(function (r) { resolveStarted = r; });
    const done = new Promise(function (r) { resolveDone = r; });
    const watcher = {
      onSend: function () { resolveStarted(true); },
      onDone: function (result) { finish(result); },
    };
    function finish(result) {
      const i = importWatchers.indexOf(watcher);
      if (i !== -1) importWatchers.splice(i, 1);
      resolveStarted(false);
      resolveDone(result);
    }
    importWatchers.push(watcher);
    setTimeout(function () { resolveStarted(false); }, startMs);
    setTimeout(function () { finish({ status: 0, ok: false, message: "TIMEOUT" }); }, doneMs);
    return { started: started, done: done };
  }

  async function boqImport(msg) {
    const XLSX = window.XLSX;
    if (!XLSX) return { ok: false, reason: "NO_XLSX" };
    const t = openTable();
    if (!t || t.tableId !== String(msg.tableId)) return { ok: false, reason: "TABLE_CHANGED" };
    const vs = vueState();
    if (vs.items) return { ok: false, reason: "NOT_EMPTY", items: vs.items };
    const body = t.table && t.table.tBodies && t.table.tBodies[0];
    const drawn = body ? Array.prototype.filter.call(body.rows, function (tr) { return tr.cells.length > 1; }).length : 0;
    if (drawn) return { ok: false, reason: "NOT_EMPTY", items: drawn };

    const pageHeader = domHeader(t.table);
    const years = pageHeader ? describeColumns(pageHeader).filter(function (c) { return c.kind === "quantity"; }).length || 1 : 1;
    const header = (await exportHeader(t, vs.tenderId, years)) || pageHeader;
    if (!header) return { ok: false, reason: "NO_HEADER" };
    const cols = describeColumns(header);
    if (!cols.some(function (c) { return c.kind === "field"; })) return { ok: false, reason: "NO_HEADER" };

    const rows = Array.isArray(msg.rows) ? msg.rows : [];
    const aoa = header.rows.map(function (r) {
      const out = r.slice();
      while (out.length < cols.length) out.push("");
      return out;
    });
    rows.forEach(function (row, i) {
      aoa.push(cols.map(function (col) { return valueFor(col, row || {}, i, msg.policy); }));
    });
    const sheet = XLSX.utils.aoa_to_sheet(aoa);
    if (header.merges && header.merges.length) sheet["!merges"] = header.merges;
    sheet["!views"] = [{ RTL: true }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, header.sheetName || "Sheet1");
    const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" });
    const file = new File([bytes], "tanfeeth-boq-" + t.tableId + ".xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const dt = new DataTransfer();
    dt.items.add(file);
    t.input.files = dt.files;
    const watch = watchImport(2500, 120000);
    t.input.dispatchEvent(new Event("change", { bubbles: true }));
    // زر «استيراد» يربط معالج Vue بحدث change؛ إن لم يبدأ الرفع خلال ثانيتين
    // ونصف نناديه مباشرة — مرة واحدة فقط، فلا يُستورد الجدول مرتين.
    if (!(await watch.started) && window.Tender && typeof window.Tender.performImport === "function") {
      window.Tender.performImport(t.tableId, t.formId, t.tableName, vs.tenderId, years);
    }
    const result = await watch.done;
    return {
      ok: result.ok,
      reason: result.ok ? null : result.message === "TIMEOUT" ? "TIMEOUT" : "ETIMAD_REJECTED",
      message: result.message,
      status: result.status,
      rows: rows.length,
      headerSource: header.source,
      columns: cols.map(function (c) { return c.label; }),
      // أعمدة نموذج اعتماد التي لا يحمل لها تنفيذ قيمة في أي صف — يكملها المستخدم.
      emptyColumns: rows.length
        ? cols
            .filter(function (col, at) {
              // «بلد المنشأ» و«شهادة بلد المنشأ» يكتبهما المتنافس في عرضه، لا الجهة.
              if (col.kind !== "field" || col.last === "رمز الصنف" || /بلد ?المنشا/.test(col.label)) return false;
              return aoa.slice(header.rows.length).every(function (r) {
                return r[at] === "" || r[at] == null;
              });
            })
            .map(function (col) { return col.last || col.label; })
        : [],
    };
  }

  document.addEventListener("tanfeeth:boq-import", function (event) {
    const msg = parse(event) || {};
    boqImport(msg).then(
      function (result) { reply("tanfeeth:boq-import-result", msg.reqId, result); },
      function (err) { reply("tanfeeth:boq-import-result", msg.reqId, { ok: false, reason: "ERROR", message: String(err && err.message || err) }); }
    );
  });

  // 4) tanfeeth:boq-rename → tanfeeth:boq-rename-result — اسم الجدول في اعتماد باسم
  //    جدول تنفيذ، بطلب اعتماد نفسه (UpdateTableName) وتحديث عنوانه في الصفحة.
  async function boqRename(msg) {
    const tableId = String(msg.tableId || "");
    const name = String(msg.name || "").replace(/[<>]/g, "").trim().slice(0, 200);
    const tenderId = vueState().tenderId;
    if (!tableId || !name || !tenderId) return { ok: false, reason: "BAD_INPUT" };
    const tokenEl = document.querySelector("input[name=__RequestVerificationToken]");
    const body = new URLSearchParams();
    body.append("__RequestVerificationToken", tokenEl ? tokenEl.value : "");
    const url = "/Tender/UpdateTableName?tableId=" + encodeURIComponent(tableId) +
      "&tenderId=" + encodeURIComponent(tenderId) + "&tableName=" + encodeURIComponent(name);
    const res = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" },
      body: body.toString(),
    });
    if (!res.ok) return { ok: false, reason: "HTTP_" + res.status };
    // صفحة دخول أو خطأ بحالة 200 ليست حفظًا.
    const answer = await res.text();
    if (/<html|<!doctype/i.test(answer) || /"(success|isSuccess)"\s*:\s*false/i.test(answer)) return { ok: false, reason: "REJECTED" };
    const safeId = window.CSS && CSS.escape ? CSS.escape(tableId) : tableId.replace(/[^0-9]/g, "");
    Array.prototype.forEach.call(document.querySelectorAll('[id^="tableHeaderContainer_"] a.nav-link[data-tableid="' + safeId + '"]'), function (a) {
      a.textContent = name;
    });
    const hidden = document.getElementById("TableName_" + tableId);
    if (hidden) hidden.value = name;
    const t = openTable();
    if (t && t.tableId === tableId) {
      const nameEl = t.scope.querySelector(".tableName");
      if (nameEl) nameEl.textContent = name;
    }
    return { ok: true };
  }

  document.addEventListener("tanfeeth:boq-rename", function (event) {
    const msg = parse(event) || {};
    boqRename(msg).then(
      function (result) { reply("tanfeeth:boq-rename-result", msg.reqId, result); },
      function (err) { reply("tanfeeth:boq-rename-result", msg.reqId, { ok: false, reason: "ERROR", message: String(err && err.message || err) }); }
    );
  });
})();
