// Tanfeeth → Etimad: the repeating tables of the booklet step — «المخرجات» and
// «المصطلحات والتعريفات».
//
// Both tables live only in the page until «حفظ ومتابعة»: Etimad's «إضافة»
// (addOutput / addDefinitionArry) reads the inputs, pushes to an in-page array
// and appends a row. So filling = type each row into the inputs like a person
// and press Etimad's own «إضافة». Nothing is sent to Etimad and nothing is
// saved (R-03). Rows already in the table are left alone, and the extension
// never deletes a row the user added.

"use strict";

(function () {
  const OUTPUT_LIMIT = { stage: 1000, name: 1000, description: 2000 };
  const DEFINITION_LIMIT = { term: 100, definition: 300 };

  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function text(value) {
    return typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
  }

  /** للمقارنة فقط: بلا تشكيل ولا مسافات زائدة، همزات وتاء وياء موحّدة. */
  function norm(value) {
    return text(value)
      .replace(/[ً-ْـ]/g, "")
      .replace(/[إأآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/["'«»]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  /** يقصّ عند آخر مسافة قبل الحد؛ ويقول إن قصّ. */
  function clip(value, max) {
    const t = text(value);
    if (t.length <= max) return { value: t, clipped: false };
    const cut = t.slice(0, max - 1);
    const space = cut.lastIndexOf(" ");
    return { value: (space > max * 0.6 ? cut.slice(0, space) : cut) + "…", clipped: true };
  }

  function setValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc && typeof desc.set === "function") desc.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /** زر «إضافة» الذي يستدعي الدالة المطلوبة (onclick="addOutput()"…). */
  function addButton(fnName) {
    const all = document.querySelectorAll("button[onclick], a[onclick], input[type=button][onclick]");
    for (let i = 0; i < all.length; i += 1) {
      if ((all[i].getAttribute("onclick") || "").replace(/\s/g, "").indexOf(fnName + "(") === 0) return all[i];
    }
    return null;
  }

  function columnTexts(tbody, column) {
    if (!tbody) return [];
    return Array.prototype.map.call(tbody.querySelectorAll("tr"), function (tr) {
      const cell = tr.children[column];
      return cell ? norm(cell.textContent) : "";
    });
  }

  /** وصف المخرج في اعتماد = الوصف + المدة + معيار القبول (اعتماد بلا حقول لها). */
  function outputDescription(d) {
    const parts = [text(d.description)];
    const due = text(d.dueDate);
    const duration = text(d.duration);
    if (duration) parts.push("المدة: " + duration);
    if (due) parts.push("موعد التسليم: " + due + (text(d.dueDateCalendar) ? " (" + text(d.dueDateCalendar) + ")" : ""));
    if (text(d.acceptance)) parts.push("معيار القبول: " + text(d.acceptance));
    return parts.filter(Boolean).join("\n");
  }

  async function fillOutputs(list, rows) {
    const stage = document.getElementById("outputStage");
    const name = document.getElementById("outputName");
    const description = document.getElementById("outputDescriptions");
    const button = addButton("addOutput");
    const tbody = document.getElementById("outputsList");
    if (!stage || !name || !description || !button || !tbody) return false;

    if (!list.length) {
      rows.push({ key: "المخرجات", status: "note", detail: "لا توجد مخرجات في المشروع" });
      return true;
    }
    for (const d of list) {
      const title = text(d && d.name);
      if (!title) continue;
      const key = "مخرج: " + title;
      if (columnTexts(tbody, 1).indexOf(norm(title)) !== -1) {
        rows.push({ key: key, status: "skipped", detail: "موجود في الجدول مسبقًا" });
        continue;
      }
      const stageValue = clip(text(d.phase) || title, OUTPUT_LIMIT.stage);
      const nameValue = clip(title, OUTPUT_LIMIT.name);
      const descValue = clip(outputDescription(d) || title, OUTPUT_LIMIT.description);
      setValue(stage, stageValue.value);
      setValue(name, nameValue.value);
      setValue(description, descValue.value);
      const before = tbody.querySelectorAll("tr").length;
      button.click();
      await sleep(150);
      const ok =
        tbody.querySelectorAll("tr").length > before && columnTexts(tbody, 1).indexOf(norm(nameValue.value)) !== -1;
      rows.push({
        key: key,
        status: ok ? "filled" : "failed",
        detail: ok
          ? "أُضيف إلى «المخرجات»" + (descValue.clipped ? " (الوصف اختُصر إلى حد اعتماد ٢٠٠٠ حرف)" : "")
          : "لم يظهر في الجدول بعد «إضافة» — راجع رسالة اعتماد",
      });
    }
    return true;
  }

  async function fillDefinitions(list, rows) {
    const term = document.getElementById("txtTerm");
    const definition = document.getElementById("txtDefintion");
    const button = addButton("addDefinitionArry");
    const tbody = document.getElementById("DefList");
    if (!term || !definition || !button || !tbody) return false;

    if (!list.length) {
      rows.push({ key: "المصطلحات والتعريفات", status: "note", detail: "لا توجد مصطلحات في المشروع" });
      return true;
    }
    for (const d of list) {
      const t = text(d && d.term);
      const def = text(d && d.definition);
      if (!t || !def) continue;
      const key = "مصطلح: " + t;
      if (columnTexts(tbody, 0).indexOf(norm(t)) !== -1) {
        rows.push({ key: key, status: "skipped", detail: "موجود في الجدول مسبقًا" });
        continue;
      }
      const termValue = clip(t, DEFINITION_LIMIT.term);
      const defValue = clip(def, DEFINITION_LIMIT.definition);
      setValue(term, termValue.value);
      setValue(definition, defValue.value);
      const before = tbody.querySelectorAll("tr").length;
      button.click();
      await sleep(120);
      const ok =
        tbody.querySelectorAll("tr").length > before && columnTexts(tbody, 0).indexOf(norm(termValue.value)) !== -1;
      rows.push({
        key: key,
        status: ok ? "filled" : "failed",
        detail: ok
          ? "أُضيف إلى «المصطلحات والتعريفات»" + (defValue.clipped ? " (التعريف اختُصر إلى حد اعتماد ٣٠٠ حرف)" : "")
          : "لم يظهر في الجدول بعد «إضافة» — راجع رسالة اعتماد",
      });
    }
    return true;
  }

  /**
   * @param payload حمولة تنفيذ الخام (deliverables + termsAndDefinitions)
   * @returns {{applicable:boolean, rows:Array<{key,status,detail,step}>}}
   */
  async function fill(payload) {
    const out = { applicable: false, rows: [] };
    if (!payload || typeof payload !== "object") return out;

    const outputs = [];
    if (await fillOutputs(Array.isArray(payload.deliverables) ? payload.deliverables : [], outputs)) {
      out.applicable = true;
      outputs.forEach(function (r) {
        out.rows.push(Object.assign({ step: "المخرجات" }, r));
      });
    }
    const definitions = [];
    if (
      await fillDefinitions(Array.isArray(payload.termsAndDefinitions) ? payload.termsAndDefinitions : [], definitions)
    ) {
      out.applicable = true;
      definitions.forEach(function (r) {
        out.rows.push(Object.assign({ step: "المصطلحات والتعريفات" }, r));
      });
    }
    return out;
  }

  window.TNF_LISTS = { fill: fill };
})();
