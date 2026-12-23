// تنفيذ — الخطة السنوية في اعتماد | منطق المطابقة النقي (بلا chrome ولا DOM)
// يُحمَّل قبل etimad-plan.js في صفحات اعتماد، ويُختبر في Node:
//   node --test extension/test/
//
// صفحة «نشر الخطة» في اعتماد لم تصلنا بعد، فأسماء حقولها مجهولة: نطابق بنص
// العنوان (label) بعد تطبيع العربية، والقوائم المنسدلة بنص الخيار.
// الحمولة: GET /annual-plans/:id/etimad-fill-payload (docs/product/ANNUAL-PLAN-ETIMAD-EXPORT.md §3).

"use strict";

var TNF_PLAN_MATCH = (function () {
  /** الحمولة صالحة ١٢ ساعة من generatedAt (أو من وقت حفظها). */
  const MAX_AGE_MS = 12 * 60 * 60 * 1000;
  /** عنوان الحقل قصير؛ النص الأطول فقرة شرح لا عنوان. */
  const MAX_LABEL_LEN = 60;

  function toLatinDigits(s) {
    return String(s).replace(/[٠-٩۰-۹]/g, function (d) {
      const code = d.charCodeAt(0);
      return String(code - (code <= 0x0669 ? 0x0660 : 0x06f0));
    });
  }

  /**
   * تطبيع للمقارنة: أرقام لاتينية، بلا تطويل ولا تشكيل، أإآٱ←ا، ة←ه، ى←ي،
   * بلا علامات (* : ؟ …)، ومسافة واحدة. الأقواس تبقى نصًا (الوحدة «(أيام)» فيها).
   */
  function normalizeArabic(v) {
    return toLatinDigits(String(v == null ? "" : v))
      .replace(/[\u0640\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/[()[\]{}*:：.،,؛;!؟?"'«»\-–—_/\\|]/g, " ")
      .replace(/[\s\u00A0\u200B-\u200F]+/g, " ")
      .trim()
      .toLowerCase();
  }

  /** وحدة المدة من نص (عنوان أو خيار): days / months / years أو null. */
  function unitOf(text) {
    const t = " " + normalizeArabic(text) + " ";
    if (/ (ايام|يوم|يوما|ايام عمل|days?) /.test(t)) return "days";
    if (/ (شهور|اشهر|شهر|شهرا|months?) /.test(t)) return "months";
    if (/ (سنين|سنوات|سنه|سنوي|سنتين|years?) /.test(t)) return "years";
    return null;
  }

  /**
   * مفتاح الحقل من نص عنوانه، أو null.
   * title · quarter · year · place · nature · description · status ·
   * durationDays · durationMonths · durationYears · duration (حقل واحد ووحدته منفصلة) · durationUnit
   */
  function classifyLabel(text) {
    const t = normalizeArabic(text);
    if (!t || t.length > MAX_LABEL_LEN) return null;
    const has = function (s) {
      return t.indexOf(s) !== -1;
    };
    if (has("مده") && (has("تنفيذ") || has("متوقعه") || has("المشروع"))) {
      const unit = unitOf(t);
      if (unit === "days") return "durationDays";
      if (unit === "months") return "durationMonths";
      if (unit === "years") return "durationYears";
      return "duration";
    }
    if (t === "الوحده" || t === "وحده المده" || t === "نوع المده") return "durationUnit";
    if (has("اسم المشروع") || has("اسم العمليه") || t === "اسم المشروع العمليه") return "title";
    if (has("الربع")) return "quarter";
    if (has("مكان التنفيذ")) return "place";
    if (has("طبيعه المشروع")) return "nature";
    if (has("وصف المشروع") || has("نبذه عن المشروع")) return "description";
    if (t === "السنه" || t === "سنه الخطه" || t === "السنه الميلاديه" || t === "سنه التنفيذ" || t === "سنه الطرح") return "year";
    if (t === "الحاله" || has("حاله المشروع") || has("حاله البند") || has("حاله الاعتماد")) return "status";
    return null;
  }

  /** الحقول التي تدل على نموذج الخطة (غير «اسم المشروع» نفسه). */
  const PLAN_SIGNALS = ["quarter", "nature", "place", "duration", "durationDays", "durationMonths", "durationYears"];

  /** نموذج خطة = «اسم المشروع» ومعه حقلان على الأقل من حقول الخطة. */
  function looksLikePlanForm(keys) {
    const set = new Set(keys);
    if (!set.has("title")) return false;
    let n = 0;
    PLAN_SIGNALS.forEach(function (k) {
      if (set.has(k)) n += 1;
    });
    return n >= 2;
  }

  /** نص قريب من حقل رفع ملف يذكر الخطة. */
  function mentionsPlan(text) {
    const t = normalizeArabic(text);
    return /(^| )(ال)?خطه( |$)/.test(t) || t.indexOf("خطه المشتريات") !== -1;
  }

  /** حقل رفع يقبل Excel (أو لا يقيّد الأنواع). */
  function acceptsExcel(accept) {
    const a = String(accept || "").toLowerCase().trim();
    if (!a) return true;
    return /\.xlsx?\b|spreadsheet|ms-excel|officedocument\.spreadsheetml|\*\/\*/.test(a);
  }

  /** المدة لحقل واحد بوحدة: أكبر وحدة غير صفرية إن كانت وحدها، وإلا كل المدة بأصغر وحدة غير صفرية. */
  function pickDuration(row) {
    const y = Math.max(0, Number(row && row.durationYears) || 0);
    const m = Math.max(0, Number(row && row.durationMonths) || 0);
    const d = Math.max(0, Number(row && row.durationDays) || 0);
    if (!y && !m && !d) return { value: 0, unit: "days" };
    if (d) return { value: d + m * 30 + y * 365, unit: "days" };
    if (m) return { value: m + y * 12, unit: "months" };
    return { value: y, unit: "years" };
  }

  /** القيمة المطلوبة لمفتاح الحقل من بند الحمولة (نص)، أو null إن لم تكن لدينا. */
  function valueFor(key, row) {
    if (!row) return null;
    const s = function (v) {
      return v == null || v === "" ? null : toLatinDigits(String(v)).trim();
    };
    switch (key) {
      case "title":
        return s(row.title);
      case "quarter":
        return s(row.quarterLabel) || (row.quarter ? s(quarterLabel(row.quarter)) : null);
      case "year":
        return s(row.year);
      case "place":
        return s(row.placeLabel) || (row.place === "outside_ksa" ? "خارج المملكة" : row.place === "inside_ksa" ? "داخل المملكة" : null);
      case "nature":
        return s(row.nature);
      case "description":
        return s(row.description);
      case "status":
        return s(row.statusLabel);
      case "durationDays":
        return String(Math.max(0, Number(row.durationDays) || 0));
      case "durationMonths":
        return String(Math.max(0, Number(row.durationMonths) || 0));
      case "durationYears":
        return String(Math.max(0, Number(row.durationYears) || 0));
      case "duration":
        return String(pickDuration(row).value);
      case "durationUnit":
        return UNIT_LABEL[pickDuration(row).unit];
      default:
        return null;
    }
  }

  const UNIT_LABEL = { days: "أيام", months: "شهور", years: "سنين" };

  function quarterLabel(q) {
    return ["", "الربع الأول", "الربع الثانى", "الربع الثالث", "الربع الرابع"][Number(q)] || null;
  }

  const ORDINALS = [
    ["الاول", "اول", "1", "q1"],
    ["الثاني", "ثاني", "2", "q2"],
    ["الثالث", "ثالث", "3", "q3"],
    ["الرابع", "رابع", "4", "q4"],
  ];

  /** رقم الربع (1..4) من نص: «الربع الثانى» / «الثاني» / «Q2» / «2». */
  function quarterOf(text) {
    const words = normalizeArabic(text).split(" ");
    for (let i = 0; i < ORDINALS.length; i++) {
      for (let j = 0; j < ORDINALS[i].length; j++) {
        if (words.indexOf(ORDINALS[i][j]) !== -1) return i + 1;
      }
    }
    const digit = /([1-4])/.exec(normalizeArabic(text));
    return digit ? Number(digit[1]) : null;
  }

  /**
   * الخيار المطابق من [{ text, value }] لقيمة الحقل، أو null.
   * تطابق تام بعد التطبيع ← ثم احتواء من الجهتين (خيار وحيد) ← ثم قواعد خاصة
   * (الربع برقمه، الوحدة بنوعها، الحالة: «غير معتمد» لا تطابق «معتمد»).
   */
  function matchOption(options, want, key) {
    const list = (options || []).filter(function (o) {
      return o && normalizeArabic(o.text || o.value) !== "" && !/^(اختر|--|اختيار|select)/.test(normalizeArabic(o.text));
    });
    const w = normalizeArabic(want);
    if (!w) return null;
    const textOf = function (o) {
      return normalizeArabic(o.text);
    };

    if (key === "quarter") {
      const q = quarterOf(want);
      const hit = list.filter(function (o) {
        return quarterOf(o.text) === q || normalizeArabic(o.value) === String(q);
      });
      return hit.length ? hit[0] : null;
    }
    if (key === "durationUnit") {
      const unit = unitOf(want) || want;
      const hit = list.filter(function (o) {
        return unitOf(o.text) === unit || normalizeArabic(o.value) === unit;
      });
      return hit.length ? hit[0] : null;
    }

    const exact = list.filter(function (o) {
      return textOf(o) === w || normalizeArabic(o.value) === w;
    });
    if (exact.length) return exact[0];

    if (key === "status") {
      const negative = /(^| )غير /.test(w + " ") || w.indexOf("غير") === 0;
      const hit = list.filter(function (o) {
        const t = textOf(o);
        const neg = t.indexOf("غير") !== -1;
        return neg === negative && (t.indexOf(w.replace(/^غير /, "")) !== -1 || w.indexOf(t.replace(/^غير /, "")) !== -1);
      });
      return hit.length === 1 ? hit[0] : null;
    }
    if (key === "place") {
      const outside = w.indexOf("خارج") !== -1;
      const hit = list.filter(function (o) {
        const t = textOf(o);
        return outside ? t.indexOf("خارج") !== -1 : t.indexOf("داخل") !== -1;
      });
      return hit.length === 1 ? hit[0] : null;
    }

    const near = list.filter(function (o) {
      const t = textOf(o);
      const shorter = t.length < w.length ? t : w;
      return shorter.length >= 2 && (t.indexOf(w) !== -1 || w.indexOf(t) !== -1);
    });
    return near.length === 1 ? near[0] : null;
  }

  /** الحمولة صالحة: rows مصفوفة، وعمرها أقل من ١٢ ساعة. */
  function isFresh(record, now) {
    if (!record || !record.payload || !Array.isArray(record.payload.rows)) return false;
    const at = Date.parse(record.payload.generatedAt || "") || record.savedAt || 0;
    return (now || Date.now()) - at <= MAX_AGE_MS;
  }

  return {
    MAX_AGE_MS: MAX_AGE_MS,
    toLatinDigits: toLatinDigits,
    normalizeArabic: normalizeArabic,
    unitOf: unitOf,
    classifyLabel: classifyLabel,
    looksLikePlanForm: looksLikePlanForm,
    mentionsPlan: mentionsPlan,
    acceptsExcel: acceptsExcel,
    pickDuration: pickDuration,
    valueFor: valueFor,
    quarterOf: quarterOf,
    matchOption: matchOption,
    isFresh: isFresh,
  };
})();

if (typeof module !== "undefined" && module.exports) module.exports = TNF_PLAN_MATCH;
