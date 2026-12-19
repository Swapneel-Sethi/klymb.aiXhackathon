(() => {
  "use strict";

  const $ = selector => document.querySelector(selector);
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, char => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[char]));

  const demos = window.ProoflineDemos;
  const engine = window.ContextWarEngine;

  let activeCase = demos.getDemoCase("eligible");
  let latestResult = null;
  let toastTimer;

  const criterionNames = {
    cgpa: "CGPA",
    active_backlogs: "Active backlogs",
    branch: "Branch",
    graduation_year: "Graduation year"
  };

  function notify(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  function sourceLabel(doc) {
    const source = String(doc.source || doc.authority || doc.type || "record").toLowerCase();
    if (/student.message|email|chat|forward|unverified/.test(source)) return "Unverified";
    if (/policy/.test(String(doc.type || ""))) return doc.status === "draft" ? "Draft policy" : "Active policy";
    if (/official|registrar|transcript|register|university|system/.test(source) || doc.verified === true || doc.official === true) return "Official";
    return String(doc.type || "Record").replace(/_/g, " ");
  }

  function excerpt(doc) {
    return String(doc.content || doc.text || doc.body || doc.description || doc.title || "No description supplied.");
  }

  function renderRecords() {
    const query = $("#doc-search").value.trim().toLowerCase();
    const docs = activeCase.documents.filter(doc => {
      const haystack = [
        doc.id, doc.title, doc.type, doc.source, excerpt(doc)
      ].join(" ").toLowerCase();
      return !query || haystack.includes(query);
    });

    $("#document-list").innerHTML = docs.map(doc => 
      '<article class="record-row">' +
        '<span class="record-id">' + esc(doc.id) + '</span>' +
        '<div>' +
          '<div class="record-title">' + esc(doc.title || doc.name || doc.id) + '</div>' +
          '<div class="record-text">' + esc(excerpt(doc)) + '</div>' +
        '</div>' +
      '</article>'
    ).join("") || 
      '<div class="record-row"><span class="record-id">—</span><div class="record-title">No matching records</div></div>';

    $("#doc-count").textContent = activeCase.documents.length;
    $("#visible-count").textContent = docs.length + " record" + (docs.length === 1 ? "" : "s");
  }

  function formatCheck(check) {
    const name = criterionNames[check.key] || check.key.replace(/_/g, " ");

    if (check.status === "pass") {
      if (check.key === "cgpa") return name + ": " + check.actual + " ≥ " + check.required;
      if (check.key === "active_backlogs") return name + ": " + check.actual + " ≤ " + check.required;
      if (Array.isArray(check.required)) return name + ": " + check.actual + " matches an allowed value";
      return name + ": " + check.actual + " matches the requirement";
    }

    if (check.status === "fail") {
      if (check.key === "cgpa") return name + ": " + check.actual + " < " + check.required;
      if (check.key === "active_backlogs") return name + ": " + check.actual + " > " + check.required;
      if (Array.isArray(check.required)) return name + ": " + check.actual + " is not allowed";
      return name + ": " + check.actual + " does not meet the requirement";
    }

    if (check.status === "conflict") {
      return name + ": official records " + check.evidence.join(" and ") + " disagree";
    }

    return name + ": the required official record is missing";
  }

  function renderReasons(result) {
    let checks = Array.isArray(result.checks) ? result.checks : [];

    if (result.decision === "ineligible") {
      checks = checks.filter(check => check.status === "fail");
    } else if (result.decision === "insufficient_info") {
      checks = checks.filter(check => check.status === "missing" || check.status === "conflict");
    }

    if (!checks.length && result.summary) {
      $("#reason-list").innerHTML = '<li class="unknown">' + esc(result.summary) + '</li>';
      return;
    }

    $("#reason-list").innerHTML = checks.map(check => {
      const tone = check.status === "fail" ? "fail" : check.status === "pass" ? "" : "unknown";
      return '<li class="' + tone + '">' + esc(formatCheck(check)) + '</li>';
    }).join("");

    if (result.decision === "ineligible") {
      $("#reason-list").insertAdjacentHTML(
        "beforeend",
        '<li class="fail">One proven disqualifier is enough to rule the student out.</li>'
      );
    }

    if (result.decision === "insufficient_info") {
      $("#reason-list").insertAdjacentHTML(
        "beforeend",
        '<li class="unknown">Proof is incomplete, so the system does not guess.</li>'
      );
    }
  }

  function renderEvidence(result) {
    const byId = new Map(activeCase.documents.map(doc => [String(doc.id), doc]));

    $("#evidence-list").innerHTML = result.evidence.map(id => {
      const doc = byId.get(String(id));
      if (!doc) return "";
      return (
        '<article class="proof-row">' +
          '<span class="proof-id">' + esc(id) + '</span>' +
          '<div>' +
            '<div class="proof-title">' + esc(doc.title || doc.name || id) + '</div>' +
            '<div class="proof-text">' + esc(excerpt(doc)) + '</div>' +
          '</div>' +
        '</article>'
      );
    }).join("") || '<div class="proof-empty">No sufficient record set was found.</div>';
  }

  function renderResult(result) {
    latestResult = result;

    const word = $("#decision-word");
    const label = $("#decision-label");
    const summary = $("#decision-summary");

    const wordText = result.decision === "eligible"
      ? "YES"
      : result.decision === "ineligible"
        ? "NO"
        : "CANNOT DETERMINE";

    const labelText = result.decision === "eligible"
      ? "ELIGIBLE"
      : result.decision === "ineligible"
        ? "INELIGIBLE"
        : "INSUFFICIENT INFORMATION";

    word.textContent = wordText;
    word.className = "answer-word " + result.decision;
    label.textContent = labelText;
    summary.textContent = result.summary || "The available records do not prove the requested decision.";

    renderReasons(result);
    renderEvidence(result);
  }

  function loadCase(key) {
    activeCase = demos.getDemoCase(key);

    $("#question-input").value = activeCase.question;
    $("#doc-search").value = "";
    $("#records-panel").open = false;

    document.querySelectorAll(".demo-button").forEach(button => {
      button.classList.toggle("active", button.dataset.case === key);
    });

    renderRecords();
    renderResult(engine.evaluate({
      case_id: activeCase.case_id,
      question: activeCase.question,
      documents: activeCase.documents
    }));
  }

  function readInput() {
    const question = $("#question-input").value.trim();
    if (!question) throw new Error("Add a decision question first.");

    activeCase.question = question;

    return {
      case_id: activeCase.case_id,
      question,
      documents: activeCase.documents
    };
  }

  async function runEvaluation() {
    const button = $("#run-button");
    button.disabled = true;
    button.querySelector("span").textContent = "CHECKING...";

    try {
      const input = readInput();
      const local = engine.evaluate(input);

      try {
        const response = await fetch("/api/context-war", {
          method: "POST",
          headers: {"Content-Type":"application/json"},
          body: JSON.stringify(input)
        });

        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "API request failed.");

        const sameDecision = payload.decision === local.decision;
        const sameEvidence = JSON.stringify(payload.evidence) === JSON.stringify(local.evidence);

        if (!sameDecision || !sameEvidence) {
          local.decision = payload.decision;
          local.evidence = payload.evidence;
          local.summary = "The server returned a different result from the browser trace. The server answer is shown.";
          renderResult(local);
          notify("Server result differs from local trace.");
        } else {
          renderResult(local);
          notify("Eligibility checked and API verified.");
        }
      } catch (apiError) {
        renderResult(local);
        notify("Local result shown. API unavailable: " + apiError.message);
      }
    } catch (error) {
      notify(error.message || "Could not evaluate this case.");
    } finally {
      button.disabled = false;
      button.querySelector("span").textContent = "CHECK ELIGIBILITY";
    }
  }

  $("#case-picker").addEventListener("click", event => {
    const button = event.target.closest("[data-case]");
    if (button) loadCase(button.dataset.case);
  });

  $("#toggle-docs").addEventListener("click", () => {
    const panel = $("#records-panel");
    panel.open = !panel.open;
    if (panel.open) panel.scrollIntoView({behavior:"smooth", block:"nearest"});
  });

  $("#doc-search").addEventListener("input", renderRecords);
  $("#run-button").addEventListener("click", runEvaluation);

  loadCase("eligible");
})();
