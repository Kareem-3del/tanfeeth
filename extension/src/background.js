// تنفيذ — عامل الخلفية
// • أيقونة الإضافة تفتح اللوحة الجانبية (المساعد).
// • المالك الوحيد لتجديد الرمز (single-flight) — انظر shared/api.js.
// • يجيب سكربتات المحتوى عن حال الدخول دون أن يسلمها أي رمز.
// • يفتح اللوحة من زر داخل الصفحة، ويفتح تبويب اعتماد بعد الالتقاط.
// • استفسارات الموردين: سكربت اعتماد يرسل الصفوف المقروءة، والخلفية وحدها تنادي
//   الخادم برمزها (TNF_INQ_MATCH / TNF_INQ_SYNC / TNF_INQ_INJECTED).
// • الخطة السنوية: سكربت صفحة الخطة في اعتماد يطلب ملف Excel لخطة بمعرّفها فقط
//   (TNF_PLAN_XLSX) — المسار يُبنى هنا.

import { apiGet, apiPost, authFetch, getSession, refreshDirect } from "./shared/api.js";
import { ETIMAD_ADD_TENDER_URL, ETIMAD_ORIGIN, KEYS } from "./shared/config.js";

function enablePanelOnActionClick() {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(function (err) {
    console.warn("[Tanfeeth] sidePanel behavior:", err);
  });
}

chrome.runtime.onInstalled.addListener(enablePanelOnActionClick);
chrome.runtime.onStartup.addListener(enablePanelOnActionClick);

let inflight = null;
function refreshOnce() {
  if (!inflight) {
    inflight = refreshDirect().finally(function () {
      inflight = null;
    });
  }
  return inflight;
}

function authState(session) {
  if (!session) return { signedIn: false };
  const user = session.user || {};
  return { signedIn: true, name: user.fullName || user.email || "", email: user.email || "" };
}

// ─────────────────────────────────────────────── استفسارات الموردين ──
// المدخلات من صفحة اعتماد — نقبل الحقول المعروفة فقط وبأطوال معقولة، والخادم
// يتحقق من جديد. لا نقص نص السؤال إلا عند حد مبالغ فيه.

const REF_RE = /^\d{6,20}$/;
const NATIVE_RE = /^\d{1,20}$/;
const NO_COMPETITION = "COMPETITIONS.INQUIRY_SYNC_NO_COMPETITION";

function fromEtimad(sender) {
  return Boolean(sender && sender.tab && typeof sender.url === "string" && sender.url.startsWith(ETIMAD_ORIGIN + "/"));
}

function str(v, max) {
  return typeof v === "string" ? v.slice(0, max) : null;
}

function syncBody(input) {
  const ref = String((input && input.etimadReference) || "");
  if (!REF_RE.test(ref)) return null;
  const rows = Array.isArray(input.rows) ? input.rows.slice(0, 5000) : [];
  return {
    etimadReference: ref,
    etimadTenderId: str(input.etimadTenderId, 200),
    tenderName: str(input.tenderName, 1000),
    complete: input.complete === true,
    rows: rows.map(function (r, i) {
      const row = r || {};
      const replies = Array.isArray(row.replies) ? row.replies.slice(0, 100) : [];
      return {
        domIndex: Number.isInteger(row.domIndex) ? row.domIndex : i,
        nativeId: typeof row.nativeId === "string" && NATIVE_RE.test(row.nativeId) ? row.nativeId : null,
        question: str(row.question, 20000) || "",
        askedBy: str(row.askedBy, 500),
        askedAtText: str(row.askedAtText, 100),
        replies: replies.map(function (p) {
          const rep = p || {};
          return {
            text: str(rep.text, 20000) || "",
            responder: str(rep.responder, 500),
            approved: rep.approved === true,
            statusText: str(rep.statusText, 100),
            repliedAtText: str(rep.repliedAtText, 100),
          };
        }),
      };
    }),
  };
}

/** خطأ الـ API برسالة عربية تعرضها الصفحة كما هي. */
function inquiryError(err) {
  const status = (err && err.status) || 0;
  const code = (err && err.code) || null;
  if (code === NO_COMPETITION) {
    return { ok: false, status, code, message: "لا توجد منافسة في تنفيذ بهذا الرقم المرجعي — سجّل الرقم في «اعتماد الطرح» أولًا" };
  }
  if (code === "AUTH_REQUIRED" || status === 401) {
    return { ok: false, status: 401, code: "AUTH_REQUIRED", message: "سجل الدخول بحساب تنفيذ أولا." };
  }
  if (status === 404) {
    return { ok: false, status, code, message: "مزامنة الاستفسارات غير متاحة على هذا الخادم بعد." };
  }
  return { ok: false, status, code, message: (err && err.message) || "تعذر تنفيذ الطلب." };
}

function answer(promise, sendResponse) {
  promise.then(
    function (data) {
      sendResponse({ ok: true, data });
    },
    function (err) {
      sendResponse(inquiryError(err));
    }
  );
  return true;
}


// ─────────────────────────────────────── ملفات المنافسة وجداول الكميات ──
// سكربت اعتماد يطلب ملفًا بنوعه فقط — المسار يُبنى هنا من قائمة ثابتة، فلا
// تطلب الصفحة أي مسار من الخادم برمز المستخدم.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ETIMAD_FILES = {
  booklet: { query: "format=pdf", fallback: "كراسة الشروط والمواصفات.pdf" },
  contract: { query: "format=pdf&part=contract", fallback: "نموذج العقد.pdf" },
};

function fileNameOf(disposition, fallback) {
  const star = /filename\*=UTF-8''([^;]+)/i.exec(disposition || "");
  if (star) {
    try {
      return decodeURIComponent(star[1]);
    } catch (_e) {
      /* ignore */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(disposition || "");
  return plain ? plain[1] : fallback;
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

async function etimadFile(competitionId, kind) {
  const spec = ETIMAD_FILES[kind];
  const res = await authFetch("/competitions/" + encodeURIComponent(competitionId) + "/booklet-document/file?" + spec.query, {
    method: "GET",
  });
  if (res.status === 404) return { ok: true, missing: true, kind };
  if (!res.ok) {
    return { ok: false, kind, status: res.status, message: res.status === 403 ? "لا صلاحية لقراءة الكراسة" : "تعذر تجهيز الملف (" + res.status + ")" };
  }
  const buffer = await res.arrayBuffer();
  return {
    ok: true,
    kind,
    name: fileNameOf(res.headers.get("content-disposition"), spec.fallback),
    mime: res.headers.get("content-type") || "application/pdf",
    size: buffer.byteLength,
    base64: toBase64(buffer),
  };
}

/** ملف «نموذج نشر الخطة على منصة اعتماد» (xlsx) لخطة — GET /annual-plans/:id/etimad-export?format=xlsx. */
async function planXlsx(planId) {
  const res = await authFetch("/annual-plans/" + encodeURIComponent(planId) + "/etimad-export?format=xlsx", { method: "GET" });
  if (res.status === 404) return { ok: false, status: 404, message: "تصدير الخطة لاعتماد غير متاح على هذا الخادم بعد." };
  if (!res.ok) {
    return { ok: false, status: res.status, message: res.status === 403 ? "لا صلاحية لقراءة الخطة" : "تعذر تجهيز ملف Excel (" + res.status + ")" };
  }
  const buffer = await res.arrayBuffer();
  return {
    ok: true,
    name: fileNameOf(res.headers.get("content-disposition"), "خطة-المشتريات-نموذج-اعتماد.xlsx"),
    mime: res.headers.get("content-type") || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    size: buffer.byteLength,
    base64: toBase64(buffer),
  };
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || typeof message.type !== "string") return false;

  switch (message.type) {
    case "TNF_AUTH_STATE":
      getSession().then(function (s) {
        sendResponse(authState(s));
      });
      return true;

    case "TNF_REFRESH":
      // مصدرها صفحات الإضافة فقط (اللوحة) — لا سكربتات المحتوى.
      if (sender.tab) return false;
      refreshOnce().then(
        function (s) {
          sendResponse({ ok: Boolean(s) });
        },
        function (err) {
          sendResponse({ ok: false, network: true, message: String((err && err.message) || err) });
        }
      );
      return true;

    case "TNF_OPEN_PANEL": {
      // sidePanel.open يحتاج لمسة المستخدم — يُستدعى قبل أي await.
      const tabId = sender.tab && sender.tab.id;
      const windowId = sender.tab && sender.tab.windowId;
      const intent = { view: message.view || "chat", prompt: message.prompt || null, at: Date.now() };
      let opening;
      try {
        opening = tabId != null ? chrome.sidePanel.open({ tabId }) : chrome.sidePanel.open({ windowId });
      } catch (err) {
        opening = Promise.reject(err);
      }
      chrome.storage.local.set({ [KEYS.intent]: intent });
      opening.then(
        function () {
          sendResponse({ ok: true });
        },
        function (err) {
          console.warn("[Tanfeeth] sidePanel.open:", err);
          sendResponse({ ok: false });
        }
      );
      return true;
    }

    case "TNF_INQ_MATCH": {
      if (!fromEtimad(sender)) return false;
      const refs = (Array.isArray(message.references) ? message.references : [])
        .map(String)
        .filter(function (r, i, all) {
          return REF_RE.test(r) && all.indexOf(r) === i;
        })
        .slice(0, 100);
      if (!refs.length) {
        sendResponse({ ok: true, data: [] });
        return false;
      }
      return answer(apiGet("/competitions/etimad-inquiries/match?references=" + encodeURIComponent(refs.join(","))), sendResponse);
    }

    case "TNF_INQ_SYNC": {
      if (!fromEtimad(sender)) return false;
      const body = syncBody(message.body);
      if (!body) {
        sendResponse({ ok: false, code: "BAD_REFERENCE", message: "لم نجد الرقم المرجعي للمنافسة في هذه الصفحة." });
        return false;
      }
      return answer(apiPost("/competitions/etimad-inquiries/sync", body), sendResponse);
    }

    case "TNF_INQ_INJECTED": {
      if (!fromEtimad(sender)) return false;
      const ref = String(message.etimadReference || "");
      const fingerprints = (Array.isArray(message.fingerprints) ? message.fingerprints : [])
        .filter(function (f) {
          return typeof f === "string" && f.length > 0 && f.length <= 200;
        })
        .slice(0, 5000);
      if (!REF_RE.test(ref) || !fingerprints.length) {
        sendResponse({ ok: true, data: { updated: 0 } });
        return false;
      }
      return answer(apiPost("/competitions/etimad-inquiries/injected", { etimadReference: ref, fingerprints }), sendResponse);
    }

    case "TNF_ETIMAD_BOQ": {
      if (!fromEtimad(sender)) return false;
      const id = String(message.competitionId || "");
      if (!UUID_RE.test(id)) {
        sendResponse({ ok: false, code: "NO_PROJECT", message: "لا نعرف مشروع تنفيذ لهذه التعبئة — اختر المشروع من جديد." });
        return false;
      }
      apiGet("/competitions/" + encodeURIComponent(id) + "/etimad-fill-payload").then(
        function (fill) {
          sendResponse({ ok: true, data: fill.etimadBoq || null });
        },
        function (err) {
          sendResponse(inquiryError(err));
        }
      );
      return true;
    }

    case "TNF_ETIMAD_FILE": {
      if (!fromEtimad(sender)) return false;
      const id = String(message.competitionId || "");
      const kind = String(message.kind || "");
      if (!UUID_RE.test(id) || !ETIMAD_FILES[kind]) {
        sendResponse({ ok: false, code: "BAD_REQUEST", message: "طلب ملف غير معروف." });
        return false;
      }
      etimadFile(id, kind).then(sendResponse, function (err) {
        sendResponse(inquiryError(err));
      });
      return true;
    }

    case "TNF_PLAN_XLSX": {
      if (!fromEtimad(sender)) return false;
      const id = String(message.planId || "");
      if (!UUID_RE.test(id)) {
        sendResponse({ ok: false, code: "NO_PLAN", message: "لا نعرف خطة تنفيذ لهذه الصفحة — اختر الخطة من تبويب «الخطة»." });
        return false;
      }
      planXlsx(id).then(sendResponse, function (err) {
        sendResponse(inquiryError(err));
      });
      return true;
    }

    case "TANFEETH_OPEN_ETIMAD":
      chrome.tabs.create({ url: ETIMAD_ADD_TENDER_URL }, function () {
        sendResponse({ ok: !chrome.runtime.lastError });
      });
      return true;

    default:
      return false;
  }
});
