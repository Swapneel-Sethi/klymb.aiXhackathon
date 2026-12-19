(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  const demos = window.ProoflineDemos;
  const engine = window.ContextWarEngine;
  let activeKey = "eligible";
  let activeCase = demos.getDemoCase(activeKey);
  let latestResult = null;
  let showAllDocs = false;
  let toastTimer;

  function notify(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  function sourceLabel(doc) {
    const source = String(doc.source || doc.authority || doc.type || "record").toLowerCase();
    if (/student.message|email|chat|forward|unverified/.test(source)) return "UNVERIFIED";
    if (/policy/.test(String(doc.type || ""))) return doc.status === "draft" ? "DRAFT POLICY" : "ACTIVE POLICY";
    if (/official|registrar|transcript|register|university|system/.test(source) || doc.verified === true || doc.official === true) return "OFFICIAL";
    return String(doc.type || "RECORD").replace(/_/g, " ").toUpperCase();
  }

  function excerpt(doc) {
    return String(doc.content || doc.text || doc.body || doc.description || doc.title || "No description supplied.");
  }

  function renderDocs() {
    const query = $("#doc-search").value.trim().toLowerCase();
    const used = new Set((latestResult && latestResult.evidence) || []);
    const docs = activeCase.documents.filter(doc => {
      const haystack = [doc.id, doc.title, doc.type, doc.source, excerpt(doc)].join(" ").toLowerCase();
      return !query || haystack.includes(query);
    });
    const visible = showAllDocs || query ? docs : docs.slice(0, 8);
    $("#document-list").innerHTML = visible.map(doc => {
      const label = sourceLabel(doc);
      const claim = label === "UNVERIFIED";
      return `<article class="doc-row ${used.has(String(doc.id)) ? "is-used" : ""}">
        <span class="doc-id">${esc(doc.id)}</span>
        <div><div class="doc-row-title">${esc(doc.title || doc.name || doc.id)}</div><div class="doc-row-text">${esc(excerpt(doc))}</div></div>
        <span class="doc-type ${claim ? "claim" : /OFFICIAL|POLICY/.test(label) ? "official" : ""}">${esc(label)}</span>
      </article>`;
    }).join("") || `<div class="doc-row"><span class="doc-id">—</span><div class="doc-row-title">No matching records</div></div>`;
    $("#doc-count").textContent = activeCase.documents.length;
    $("#visible-count").textContent = `SHOWING ${visible.length} OF ${docs.length}`;
    $("#toggle-docs").innerHTML = showAllDocs ? 'SHOW LESS <span>↗</span>' : 'SHOW ALL <span>↗</span>';
  }

  function renderEvidence(result) {
    const byId = new Map(activeCase.documents.map(doc => [String(doc.id), doc]));
    $("#evidence-count").textContent = String(result.evidence.length).padStart(2, "0");
    $("#evidence-ratio").textContent = `${result.evidence.length} DISTINCT ID${result.evidence.length === 1 ? "" : "S"}`;
    $("#evidence-list").innerHTML = result.evidence.map(id => {
      const doc = byId.get(String(id));
      if (!doc) return "";
      return `<div class="evidence-row"><span class="evidence-id">${esc(id)}</span><div><div class="evidence-title">${esc(doc.title || doc.name || id)}</div><div class="evidence-detail">${esc(excerpt(doc))}</div></div><span class="evidence-source">${esc(sourceLabel(doc))}</span></div>`;
    }).join("") || `<div class="evidence-detail">No citable source was available in the packet.</div>`;
  }

  function renderChecks(result) {
    const names = { cgpa: "CGPA threshold", active_backlogs: "Active backlog limit", branch: "Eligible branch", graduation_year: "Graduation year" };
    $("#check-list").innerHTML = result.checks.length ? result.checks.map(check => {
      let detail = "Evidence missing";
      if (check.status === "pass" || check.status === "fail") {
        if (check.key === "cgpa") detail = `${check.actual} / ${check.required} min`;
        else if (check.key === "active_backlogs") detail = `${check.actual} / ${check.required} max`;
        else detail = `${check.actual} / ${Array.isArray(check.required) ? check.required.join(", ") : check.required}`;
      } else if (check.status === "conflict") detail = `${(check.evidence || []).join(" · ")} disagree`;
      return `<div class="check-row"><span class="check-name">${esc(names[check.key] || check.key)}</span><span class="check-detail">${esc(detail)}</span><span class="check-status ${esc(check.status)}">${esc(check.status.toUpperCase())}</span></div>`;
    }).join("") : `<div class="check-row"><span class="check-name">No interpretable constraints</span><span class="check-detail">Policy unavailable</span><span class="check-status missing">UNRESOLVED</span></div>`;
  }

  function renderResult(result, apiState = "ready") {
    latestResult = result;
    const decision = result.decision;
    const word = $("#decision-word");
    word.textContent = decision === "insufficient_info" ? "INSUFFICIENT INFO" : decision.toUpperCase();
    word.className = `decision-word ${decision}`;
    $("#decision-summary").textContent = result.summary || (decision === "eligible" ? "Every requirement is supported by authoritative records." : "The available packet does not prove the requested decision.");
    const symbol = $("#decision-symbol");
    symbol.textContent = decision === "eligible" ? "✓" : decision === "ineligible" ? "×" : "?";
    symbol.className = `decision-symbol ${decision === "ineligible" ? "fail" : decision === "insufficient_info" ? "unknown" : ""}`;
    $("#decision-target").textContent = result.target ? `CANDIDATE · ${result.target.toUpperCase()}` : "CANDIDATE · NOT IDENTIFIED";
    const passed = result.checks.filter(check => check.status === "pass").length;
    const total = result.checks.length;
    $("#decision-confidence").textContent = decision === "eligible" ? `${passed} / ${total} REQUIREMENTS PROVED` : decision === "ineligible" ? "PROVEN DISQUALIFIER FOUND" : "PROOF INCOMPLETE";
    $("#decision-stamp").textContent = `PROOFLINE / ${String(activeCase.case_id || "CUSTOM").replace(/[^A-Z0-9]/gi, "").slice(-3).padStart(3, "0")}`;
    $("#reviewed-count").innerHTML = `${activeCase.documents.length}<span> / ${activeCase.documents.length}</span>`;
    $("#excluded-count").textContent = result.excluded.length;
    $("#excluded-summary-count").innerHTML = `${result.excluded.length} RECORDS <b>＋</b>`;
    const excluded = new Set(result.excluded.map(String));
    $("#excluded-list").innerHTML = [...excluded].map(id => `<span class="excluded-chip">${esc(id)}</span>`).join("") || `<span class="excluded-chip">No records excluded</span>`;
    renderEvidence(result);
    renderChecks(result);
    renderDocs();
    const apiIndicator = $("#api-indicator");
    apiIndicator.innerHTML = apiState === "verified" ? '<span class="tiny-dot green"></span><span>API VERIFIED</span>' : apiState === "mismatch" ? '<span class="tiny-dot" style="background:#c65a4a;box-shadow:0 0 0 3px rgba(198,90,74,.12)"></span><span>API MISMATCH</span>' : apiState === "local" ? '<span class="tiny-dot" style="background:#d49a45;box-shadow:0 0 0 3px rgba(212,154,69,.12)"></span><span>LOCAL PREVIEW</span>' : '<span class="tiny-dot green"></span><span>API READY</span>';
    $("#json-result").textContent = JSON.stringify({ decision: result.decision, evidence: result.evidence }, null, 2);
  }

  function loadCase(key) {
    activeKey = key;
    activeCase = demos.getDemoCase(key);
    $("#case-id").textContent = activeCase.case_id;
    $("#question-input").value = activeCase.question;
    $("#doc-search").value = "";
    showAllDocs = false;
    $("#json-editor-wrap").open = false;
    $("#json-editor").value = JSON.stringify({ case_id: activeCase.case_id, question: activeCase.question, documents: activeCase.documents }, null, 2);
    document.querySelectorAll(".case-option").forEach(button => button.classList.toggle("selected", button.dataset.case === key));
    const local = engine.evaluate({ case_id: activeCase.case_id, question: activeCase.question, documents: activeCase.documents });
    renderResult(local);
  }

  function readInput() {
    activeCase.question = $("#question-input").value.trim();
    return { case_id: activeCase.case_id, question: activeCase.question, documents: activeCase.documents };
  }

  async function runEvaluation() {
    const button = $("#run-button");
    button.disabled = true;
    button.innerHTML = '<span>ANALYSING PACKET…</span><span class="run-arrow">↻</span>';
    try {
      const input = readInput();
      if (!input.question) throw new Error("Add a decision question before running the case.");
      const local = engine.evaluate(input);
      try {
        const response = await fetch("/api/context-war", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "API request failed.");
        const mismatch = payload.decision !== local.decision || JSON.stringify(payload.evidence) !== JSON.stringify(local.evidence);
        if (mismatch) {
          local.decision = payload.decision;
          local.evidence = payload.evidence;
          local.summary = "The server response differs from the local trace. The machine output below reflects the server API; inspect the packet and rerun.";
          renderResult(local, "mismatch");
          notify("Server and local traces differ. Review the case.");
        } else {
          renderResult(local, "verified");
          notify("Evaluation complete. API response verified.");
        }
      } catch (apiError) {
        renderResult(local, "local");
        notify(`API unavailable. Local result shown: ${apiError.message}`);
      }
    } catch (error) {
      notify(error.message || "Could not evaluate this packet.");
    } finally {
      button.disabled = false;
      button.innerHTML = '<span>RUN EVALUATION</span><span class="run-arrow">↗</span>';
    }
  }

  $("#case-picker").addEventListener("click", event => {
    const button = event.target.closest("[data-case]");
    if (button) loadCase(button.dataset.case);
  });
  $("#toggle-docs").addEventListener("click", () => { showAllDocs = !showAllDocs; renderDocs(); });
  $("#doc-search").addEventListener("input", renderDocs);
  $("#run-button").addEventListener("click", runEvaluation);
  $("#apply-json").addEventListener("click", () => {
    try {
      const parsed = JSON.parse($("#json-editor").value);
      if (!parsed || !Array.isArray(parsed.documents) || !parsed.question) throw new Error("JSON needs a question and documents array.");
      activeCase = { ...parsed, case_id: parsed.case_id || parsed.caseId || "CUSTOM", label: "Custom packet" };
      $("#case-id").textContent = activeCase.case_id;
      $("#question-input").value = activeCase.question;
      latestResult = null;
      showAllDocs = true;
      renderDocs();
      notify("Custom packet loaded. Run evaluation to verify it.");
    } catch (error) { notify(`Invalid JSON: ${error.message}`); }
  });
  $("#copy-output").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("#json-result").textContent); notify("API response copied."); }
    catch { notify("Clipboard permission was not available."); }
  });
  document.addEventListener("keydown", event => {
    if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
      event.preventDefault(); $("#doc-search").focus();
    }
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") runEvaluation();
  });

  loadCase("eligible");
})();
