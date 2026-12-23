// الخطة — الخطط السنوية من تنفيذ (GET /annual-plans)، واختيار خطة لتعبئة «نشر الخطة» في اعتماد:
// GET /annual-plans/:id/etimad-fill-payload يُحفظ (صالح ١٢ ساعة من generatedAt) ويقرؤه سكربت
// صفحة الخطة في اعتماد (etimad-plan.js)، و«تنزيل Excel لاعتماد» = etimad-export?format=xlsx.
// العقد: docs/product/ANNUAL-PLAN-ETIMAD-EXPORT.md §3–§4.

import { apiFile, apiGet } from "../../shared/api.js";
import { KEYS, PLAN_MAX_AGE_MS } from "../../shared/config.js";
import { ago, h, icon } from "../dom.js";

const STATUS = {
  draft: ["مسودة", "neutral"],
  announced: ["معلنة", "info"],
  reviewed: ["تمت المراجعة", "info"],
  approved: ["معتمدة", "success"],
  active: ["نشطة", "success"],
  closed: ["مغلقة", "outline"],
};

const RESULT = {
  filled: ["circleCheck", "success", "عُبّئ"],
  missing: ["circleMinus", "neutral", "لم يُعثر عليه"],
  "no-option": ["circleX", "danger", "لا خيار مطابق"],
  "no-value": ["circleMinus", "warning", "فارغ في الخطة"],
};

const memo = { items: null, at: 0, serverId: null };

/** «3 سنين» / «6 شهور» / «15 يوم» — كما في الحمولة. */
function durationText(r) {
  const parts = [];
  if (r.durationYears) parts.push(r.durationYears + " سنين");
  if (r.durationMonths) parts.push(r.durationMonths + " شهور");
  if (r.durationDays) parts.push(r.durationDays + " أيام");
  return parts.join(" و") || "—";
}

/** «بند واحد» / «بندان» / «3 بنود» / «12 بندًا». */
function itemsText(n) {
  if (n === 1) return "بند واحد";
  if (n === 2) return "بندان";
  return n + (n >= 3 && n <= 10 ? " بنود" : " بندًا");
}

function freshness(record) {
  const at = Date.parse((record && record.payload && record.payload.generatedAt) || "") || (record && record.savedAt) || 0;
  return { at, stale: Date.now() - at > PLAN_MAX_AGE_MS };
}

export function mountPlan(container, app) {
  const serverId = app.state.session && app.state.session.serverId;
  if (memo.serverId !== serverId) Object.assign(memo, { items: null, at: 0, serverId });
  let loading = false;
  let error = null;
  let picking = null;
  let downloading = false;
  let record = null;
  let cursor = null;
  let log = null;
  let request = null;

  const pane = h("div", { class: "pane" });
  container.appendChild(pane);

  async function readStored() {
    const items = await chrome.storage.local.get([KEYS.plan, KEYS.planCursor, KEYS.planLog]);
    const rec = items[KEYS.plan];
    record = rec && rec.serverId === serverId && rec.payload && Array.isArray(rec.payload.rows) ? rec : null;
    cursor = items[KEYS.planCursor] || null;
    log = items[KEYS.planLog] || null;
  }

  async function load() {
    if (request) request.abort();
    request = new AbortController();
    loading = true;
    error = null;
    render();
    try {
      const res = await apiGet("/annual-plans", request.signal);
      memo.items = (res.items || []).slice().sort(function (a, b) {
        return b.year - a.year || String(a.title).localeCompare(String(b.title), "ar");
      });
      memo.at = Date.now();
    } catch (err) {
      if (err && err.name === "AbortError") return;
      error = err;
    }
    loading = false;
    render();
  }

  async function pick(plan) {
    if (picking) return;
    picking = plan.id;
    render();
    try {
      const payload = await apiGet("/annual-plans/" + encodeURIComponent(plan.id) + "/etimad-fill-payload");
      const next = { planId: plan.id, serverId, payload, savedAt: Date.now() };
      await chrome.storage.local.set({ [KEYS.plan]: next, [KEYS.planCursor]: { planId: plan.id, index: 0 }, [KEYS.planLog]: null });
      record = next;
      cursor = { planId: plan.id, index: 0 };
      log = null;
      app.toast("جهزنا «" + (payload.planTitle || plan.title) + "» — " + itemsText(payload.rows.length) + " لاعتماد.", "success");
    } catch (err) {
      app.toast(err && err.status === 404 ? "تصدير الخطة لاعتماد غير متاح على هذا الخادم بعد." : (err && err.message) || "تعذر تجهيز الخطة.", "danger");
    }
    picking = null;
    render();
  }

  async function download() {
    if (!record || downloading) return;
    downloading = true;
    render();
    try {
      const file = await apiFile(
        "/annual-plans/" + encodeURIComponent(record.planId) + "/etimad-export?format=xlsx",
        "خطة-المشتريات-" + record.payload.year + "-نموذج-اعتماد.xlsx"
      );
      const url = URL.createObjectURL(file.blob);
      const a = h("a", { attrs: { href: url, download: file.name } });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      app.toast("نزّلنا «" + file.name + "».", "success");
    } catch (err) {
      app.toast(err && err.status === 404 ? "تصدير الخطة لاعتماد غير متاح على هذا الخادم بعد." : (err && err.message) || "تعذر تنزيل الملف.", "danger");
    }
    downloading = false;
    render();
  }

  async function setIndex(i) {
    if (!record) return;
    cursor = { planId: record.planId, index: i };
    await chrome.storage.local.set({ [KEYS.planCursor]: cursor });
    render();
  }

  function selectedSection() {
    const p = record.payload;
    const rows = p.rows || [];
    const f = freshness(record);
    const current = cursor && cursor.planId === record.planId ? cursor.index : 0;
    const nodes = [];
    nodes.push(h("div", { class: "card plan-sel" },
      h("div", { class: "project-top" },
        h("span", { class: "pill tone-" + (p.approved ? "success" : "warning") }, p.approved ? "معتمد" : "غير معتمد"),
        f.stale ? h("span", { class: "pill tone-warning" }, icon("clock", 12), "أقدم من ١٢ ساعة") : h("span", { class: "pill tone-leaf" }, icon("check", 12), "جاهزة لاعتماد")),
      h("h3", { class: "project-title" }, p.planTitle || "الخطة السنوية"),
      h("p", { class: "project-meta" }, ["سنة " + p.year, itemsText(rows.length), "جُهّزت " + ago(f.at)].join(" · ")),
      h("div", { class: "project-acts" },
        h("button", { class: "btn btn-primary btn-sm", type: "button", disabled: downloading, on: { click: download } },
          icon(downloading ? "loader" : "download", 15, downloading ? "spin" : ""), downloading ? "جار التنزيل…" : "تنزيل Excel لاعتماد"),
        h("button", { class: "btn btn-ghost btn-sm", type: "button", disabled: Boolean(picking), on: { click: function () { pick({ id: record.planId, title: p.planTitle }); } } },
          icon(picking ? "loader" : "refresh", 15, picking ? "spin" : ""), "تحديث"))));

    nodes.push(h("div", { class: "note" }, icon("alert", 16),
      h("span", null, "صفحة نشر الخطة في اعتماد لم تُجرَّب على اعتماد الحي بعد (طلبنا صورها من العميل). نعبّئ بمطابقة عناوين الحقول، فراجع كل حقل ثم اضغط «حفظ» بنفسك — لا نضغطه أبدًا.")));

    if (rows.length) {
      nodes.push(h("div", { class: "card flush" },
        h("table", { class: "plan-rows" },
          h("thead", null, h("tr", null, h("th", null, "م"), h("th", null, "اسم المشروع"), h("th", null, "الربع"), h("th", null, "السنة"), h("th", null, "المدة"))),
          h("tbody", null, rows.map(function (r, i) {
            return h("tr", {
              class: i === current ? "is-on" : "",
              attrs: { title: "اجعله البند المعروض في شريط اعتماد" },
              on: { click: function () { setIndex(i); } },
            }, h("td", null, String(r.no)), h("td", null, r.title), h("td", null, (r.quarterLabel || "").replace("الربع ", "")), h("td", null, String(r.year)), h("td", null, durationText(r)));
          })))));
    } else {
      nodes.push(h("div", { class: "empty sm" }, h("b", null, "لا بنود في هذه الخطة"), h("p", null, "البنود الملغاة لا تُصدَّر.")));
    }

    if (log && log.planId === record.planId && Array.isArray(log.results)) {
      nodes.push(h("div", { class: "card flush" },
        h("div", { class: "row" }, h("div", { class: "row-main" },
          h("span", { class: "row-key" }, "آخر تعبئة: البند " + log.no + " — " + log.title),
          h("span", { class: "row-detail" }, ago(log.at)))),
        log.results.map(function (r) {
          const meta = RESULT[r.status] || RESULT.missing;
          return h("div", { class: "row" },
            h("span", { class: "row-icon tone-" + meta[1] }, icon(meta[0], 16)),
            h("div", { class: "row-main" },
              h("span", { class: "row-key" }, r.label + " · " + meta[2]),
              r.detail ? h("span", { class: "row-detail" }, r.detail) : null));
        })));
    }
    return nodes;
  }

  function planCard(plan) {
    const s = STATUS[plan.status] || [plan.status, "neutral"];
    const isSelected = record && record.planId === plan.id;
    const busy = picking === plan.id;
    const years = plan.endYear && plan.endYear !== plan.year ? plan.year + "–" + plan.endYear : String(plan.year);
    return h("article", { class: "card project" + (isSelected ? " is-selected" : "") },
      h("div", { class: "project-top" },
        h("span", { class: "pill tone-" + s[1] }, s[0]),
        isSelected ? h("span", { class: "pill tone-leaf" }, icon("check", 12), "مختارة") : null),
      h("h3", { class: "project-title" }, plan.title),
      h("p", { class: "project-meta" }, "سنة " + years),
      h("div", { class: "project-acts" },
        h("button", { class: "btn btn-primary btn-sm", type: "button", disabled: Boolean(picking), on: { click: function () { pick(plan); } } },
          icon(busy ? "loader" : isSelected ? "refresh" : "calendar", 15, busy ? "spin" : ""),
          busy ? "جار التجهيز…" : isSelected ? "إعادة التجهيز" : "تجهيز لاعتماد")));
  }

  function render() {
    const nodes = [h("div", { class: "section-head" },
      h("div", null,
        h("h2", { class: "title-md" }, "الخطة السنوية في اعتماد"),
        h("p", { class: "muted sm" }, "اختر خطة؛ نعرض بنودها، وننزّل ملف Excel بنموذج اعتماد، ونعبّئ صفحة نشر الخطة بندًا بندًا.")))];
    if (record) nodes.push.apply(nodes, selectedSection());

    nodes.push(h("h3", { class: "title-sm plan-h" }, "الخطط"));
    if (error) {
      const forbidden = error.status === 403;
      nodes.push(h("div", { class: "empty" },
        h("span", { class: "empty-disc tone-danger" }, icon(forbidden ? "lock" : "alert", 20)),
        h("b", null, forbidden ? "لا تملك صلاحية عرض الخطط" : "تعذر تحميل الخطط"),
        h("p", null, forbidden ? "اطلب صلاحية قراءة الخطة السنوية من مسؤول النظام." : error.message),
        forbidden ? null : h("button", { class: "btn btn-ghost btn-sm", type: "button", on: { click: load } }, icon("refresh", 15), "أعد المحاولة")));
    } else if (!memo.items && loading) {
      for (let i = 0; i < 3; i++) nodes.push(h("div", { class: "card skeleton" }, h("i", { class: "sk sk-pill" }), h("i", { class: "sk sk-line" }), h("i", { class: "sk sk-line short" })));
    } else if (!memo.items || !memo.items.length) {
      nodes.push(h("div", { class: "empty" },
        h("span", { class: "empty-disc" }, icon("calendar", 20)),
        h("b", null, "لا خطط بعد"),
        h("p", null, "أعلن الخطة السنوية في تنفيذ لتظهر هنا.")));
    } else {
      memo.items.forEach(function (p) { nodes.push(planCard(p)); });
    }
    pane.replaceChildren.apply(pane, nodes);
  }

  function onStorage(changes, area) {
    if (area !== "local") return;
    if (changes[KEYS.plan] || changes[KEYS.planCursor] || changes[KEYS.planLog]) readStored().then(render);
  }
  chrome.storage.onChanged.addListener(onStorage);

  readStored().then(function () {
    if (memo.items && Date.now() - memo.at < 60000) render();
    else load();
  });

  return {
    destroy() {
      if (request) request.abort();
      chrome.storage.onChanged.removeListener(onStorage);
    },
  };
}
