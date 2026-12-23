// اختبارات منطق مطابقة الخطة السنوية — node --test extension/test/
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../src/content/etimad-plan-match.js");

const ROW = {
  no: 3, itemId: "i3", title: "صيانة المباني", quarter: 2, quarterLabel: "الربع الثانى",
  year: 2027, place: "inside_ksa", placeLabel: "داخل المملكة", nature: "صيانة مباني المركز",
  description: "صيانة مبنى المركز", statusLabel: "معتمد", durationDays: 0, durationMonths: 0, durationYears: 3,
};

test("normalizeArabic: tatweel, diacritics, alef forms, ta marbuta, alef maqsura, digits, spaces", () => {
  assert.equal(M.normalizeArabic("  إسـمُ   المشروعِ*: "), "اسم المشروع");
  assert.equal(M.normalizeArabic("الربع الثانى"), "الربع الثاني");
  assert.equal(M.normalizeArabic("مدة التنفيذ (أيام)"), "مده التنفيذ ايام");
  assert.equal(M.normalizeArabic("٢٠٢٧"), "2027");
  assert.equal(M.normalizeArabic("آخر\u00A0أولى"), "اخر اولي");
});

test("classifyLabel: every Etimad plan column", () => {
  const cases = {
    "إسم المشروع": "title",
    "اسم المشروع *": "title",
    "الربع السنوي المتوقع": "quarter",
    "السنة": "year",
    "مكان التنفيذ": "place",
    "طبيعة المشروع": "nature",
    "وصف المشروع": "description",
    "الحالة": "status",
    "مده التنفيذ المتوقعه (أيام)": "durationDays",
    "مدة التنفيذ المتوقعة (شهور)": "durationMonths",
    "مده التنفيذ المتوقعه (سنين)": "durationYears",
    "مدة التنفيذ": "duration",
    "مدة التنفيذ المتوقعة": "duration",
  };
  for (const [label, key] of Object.entries(cases)) assert.equal(M.classifyLabel(label), key, label);
});

test("classifyLabel: unrelated or long texts are not fields", () => {
  assert.equal(M.classifyLabel("اسم المنافسة"), null);
  assert.equal(M.classifyLabel("السنة المالية القادمة للجهة الحكومية وفق الميزانية"), null);
  assert.equal(M.classifyLabel("يجب على كل جهة إعداد خطة المشتريات قبل بداية كل عام وذلك وفقًا للمشاريع المضمنة في السقف المرسل"), null);
  assert.equal(M.classifyLabel(""), null);
});

test("looksLikePlanForm needs the title plus two plan signals", () => {
  assert.equal(M.looksLikePlanForm(["title", "quarter", "nature"]), true);
  assert.equal(M.looksLikePlanForm(["title", "durationDays", "durationYears"]), true);
  assert.equal(M.looksLikePlanForm(["title", "quarter"]), false);
  assert.equal(M.looksLikePlanForm(["quarter", "nature", "place"]), false);
});

test("mentionsPlan / acceptsExcel", () => {
  assert.equal(M.mentionsPlan("إرفاق ملف الخطة"), true);
  assert.equal(M.mentionsPlan("رفع خطة المشتريات السنوية"), true);
  assert.equal(M.mentionsPlan("إرفاق كراسة الشروط"), false);
  assert.equal(M.acceptsExcel(".xls,.xlsx"), true);
  assert.equal(M.acceptsExcel("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"), true);
  assert.equal(M.acceptsExcel(""), true);
  assert.equal(M.acceptsExcel(".pdf"), false);
});

test("valueFor maps the payload row", () => {
  assert.equal(M.valueFor("title", ROW), "صيانة المباني");
  assert.equal(M.valueFor("quarter", ROW), "الربع الثانى");
  assert.equal(M.valueFor("year", ROW), "2027");
  assert.equal(M.valueFor("place", ROW), "داخل المملكة");
  assert.equal(M.valueFor("status", ROW), "معتمد");
  assert.equal(M.valueFor("durationDays", ROW), "0");
  assert.equal(M.valueFor("durationYears", ROW), "3");
  assert.equal(M.valueFor("duration", ROW), "3");
  assert.equal(M.valueFor("durationUnit", ROW), "سنين");
  assert.equal(M.valueFor("nature", { title: "x" }), null);
  assert.equal(M.valueFor("place", { place: "outside_ksa" }), "خارج المملكة");
});

test("pickDuration: largest unit when alone, else everything in the smallest non-zero unit", () => {
  assert.deepEqual(M.pickDuration({ durationYears: 3 }), { value: 3, unit: "years" });
  assert.deepEqual(M.pickDuration({ durationMonths: 6 }), { value: 6, unit: "months" });
  assert.deepEqual(M.pickDuration({ durationYears: 1, durationMonths: 6 }), { value: 18, unit: "months" });
  assert.deepEqual(M.pickDuration({ durationMonths: 6, durationDays: 15 }), { value: 195, unit: "days" });
  assert.deepEqual(M.pickDuration({}), { value: 0, unit: "days" });
});

test("matchOption: quarter with الثانى / الثاني / digits", () => {
  const opts = [{ text: "اختر", value: "" }, { text: "الربع الأول", value: "1" }, { text: "الربع الثاني", value: "2" }, { text: "الربع الثالث", value: "3" }];
  assert.equal(M.matchOption(opts, "الربع الثانى", "quarter").value, "2");
  const numeric = [{ text: "Q1", value: "a" }, { text: "Q2", value: "b" }];
  assert.equal(M.matchOption(numeric, "الربع الثانى", "quarter").value, "b");
  assert.equal(M.matchOption(opts, "الربع الرابع", "quarter"), null);
});

test("matchOption: status does not confuse معتمد with غير معتمد", () => {
  const opts = [{ text: "غير معتمد", value: "0" }, { text: "معتمدة", value: "1" }];
  assert.equal(M.matchOption(opts, "معتمد", "status").value, "1");
  assert.equal(M.matchOption(opts, "غير معتمد", "status").value, "0");
});

test("matchOption: place, year, contains, unit", () => {
  const place = [{ text: "داخل المملكة العربية السعودية", value: "in" }, { text: "خارج المملكة", value: "out" }];
  assert.equal(M.matchOption(place, "داخل المملكة", "place").value, "in");
  assert.equal(M.matchOption(place, "خارج المملكة", "place").value, "out");
  const years = [{ text: "2026", value: "2026" }, { text: "2027", value: "2027" }];
  assert.equal(M.matchOption(years, "2027", "year").value, "2027");
  const units = [{ text: "يوم", value: "D" }, { text: "شهر", value: "M" }, { text: "سنة", value: "Y" }];
  assert.equal(M.matchOption(units, "سنين", "durationUnit").value, "Y");
  assert.equal(M.matchOption(units, "شهور", "durationUnit").value, "M");
  const nature = [{ text: "صيانة وتشغيل", value: "1" }, { text: "توريد", value: "2" }];
  assert.equal(M.matchOption(nature, "توريد", "nature").value, "2");
  assert.equal(M.matchOption(nature, "إنشاءات", "nature"), null);
});

test("isFresh: 12 hours from generatedAt", () => {
  const now = Date.parse("2026-12-23T12:00:00Z");
  assert.equal(M.isFresh({ payload: { rows: [], generatedAt: "2026-12-23T01:00:00Z" } }, now), true);
  assert.equal(M.isFresh({ payload: { rows: [], generatedAt: "2026-12-22T23:00:00Z" } }, now), false);
  assert.equal(M.isFresh({ payload: { rows: [] }, savedAt: now - 1000 }, now), true);
  assert.equal(M.isFresh(null, now), false);
});
