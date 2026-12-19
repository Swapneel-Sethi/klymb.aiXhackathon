const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluate } = require("../engine");
const { getDemoCase } = require("../demo-cases");

function run(kind) {
  const sample = getDemoCase(kind);
  return evaluate({ case_id: sample.case_id, question: sample.question, documents: sample.documents });
}

test("eligible: final policy overrides draft and minimum evidence is returned", () => {
  const result = run("eligible");
  assert.equal(result.decision, "eligible");
  assert.deepEqual(result.evidence, ["D1", "D3", "D5"]);
  assert.ok(result.evidence.length <= 5);
  assert.ok(!result.evidence.includes("D2"));
});

test("ineligible: one proven disqualifier is sufficient", () => {
  const result = run("ineligible");
  assert.equal(result.decision, "ineligible");
  assert.deepEqual(result.evidence, ["D1", "D3"]);
});

test("missing official evidence is insufficient, not assumed true", () => {
  const result = run("missing");
  assert.equal(result.decision, "insufficient_info");
  assert.deepEqual(result.evidence, ["D1", "D5"]);
});

test("explicit registrar correction replaces the earlier transcript", () => {
  const result = run("corrected");
  assert.equal(result.decision, "eligible");
  assert.deepEqual(result.evidence, ["D1", "D4", "D5"]);
  assert.ok(result.excluded.includes("D3"));
});

test("equal-authority conflicting official records produce insufficient information", () => {
  const result = run("conflict");
  assert.equal(result.decision, "insufficient_info");
  assert.deepEqual(result.evidence, ["D1", "D3", "D4"]);
});

test("a proven backlog disqualifier wins even when CGPA evidence is missing", () => {
  const docs = [
    { id: "P", type: "placement_policy", status: "final", official: true, content: "Final policy: minimum CGPA 7.0 and zero active backlogs." },
    { id: "B", type: "official_student_record", verified: true, student_name: "Asha", content: "Asha has 1 active backlog." }
  ];
  const result = evaluate({ question: "Does Asha qualify?", documents: docs });
  assert.equal(result.decision, "ineligible");
  assert.deepEqual(result.evidence, ["P", "B"]);
});

test("unknown or duplicate evidence IDs are never emitted", () => {
  const sample = getDemoCase("eligible");
  const result = evaluate({ question: sample.question, documents: sample.documents });
  const ids = new Set(sample.documents.map(doc => doc.id));
  assert.equal(new Set(result.evidence).size, result.evidence.length);
  assert.ok(result.evidence.every(id => ids.has(id)));
});


test("structured branch and graduation constraints are evaluated", () => {
  const docs = [
    { id: "P", type: "placement_policy", status: "final", official: true, company: "Nexa", criteria: { min_cgpa: 7, max_active_backlogs: 0, allowed_branches: ["CSE"], graduation_years: [2027] } },
    { id: "S", type: "official_student_record", verified: true, student_name: "Asha", facts: { cgpa: 8.1, active_backlogs: 0, branch: "Computer Science and Engineering", graduation_year: 2027 } }
  ];
  const result = evaluate({ question: "Does Asha qualify for the Nexa placement drive?", documents: docs });
  assert.equal(result.decision, "eligible");
  assert.deepEqual(result.evidence, ["P", "S"]);
});

test("a draft alone cannot establish the active policy", () => {
  const docs = [
    { id: "DRAFT", type: "placement_policy", status: "draft", official: true, content: "Draft policy: minimum CGPA 7.0 and zero active backlogs." },
    { id: "S", type: "official_student_record", verified: true, student_name: "Asha", content: "Asha has CGPA 8.0 and no active backlogs." }
  ];
  const result = evaluate({ question: "Does Asha qualify?", documents: docs });
  assert.equal(result.decision, "insufficient_info");
  assert.deepEqual(result.evidence, ["DRAFT"]);
});

test("another employer's policy cannot decide the requested drive", () => {
  const docs = [
    { id: "P1", type: "placement_policy", status: "final", official: true, company: "Acme", content: "Acme requires a CGPA of at least 9.0 and zero active backlogs." },
    { id: "P2", type: "placement_policy", status: "final", official: true, company: "Nexa", content: "Nexa requires a CGPA of at least 7.0 and zero active backlogs." },
    { id: "S1", type: "official_student_record", verified: true, student_name: "Asha", content: "Asha has CGPA 7.5 and no active backlogs." }
  ];
  const result = evaluate({ question: "Does Asha qualify for the Nexa placement drive?", documents: docs });
  assert.equal(result.decision, "eligible");
  assert.ok(!result.evidence.includes("P1"));
});

test("an official correction is preferred even without an explicit supersedes pointer", () => {
  const docs = [
    { id: "P", type: "placement_policy", status: "final", official: true, content: "Nexa requires CGPA at least 7.0 and zero active backlogs." },
    { id: "OLD", type: "official_student_record", verified: true, student_name: "Asha", content: "Asha has CGPA 6.4." },
    { id: "FIX", type: "official_correction", source: "registrar correction", verified: true, student_name: "Asha", content: "Official correction: Asha's CGPA has been revised to 7.2." },
    { id: "BACKLOG", type: "official_student_record", verified: true, student_name: "Asha", content: "Asha has no active backlogs." }
  ];
  const result = evaluate({ question: "Does Asha qualify for Nexa drive?", documents: docs });
  assert.equal(result.decision, "eligible");
  assert.deepEqual(result.evidence, ["P", "FIX", "BACKLOG"]);
});

test("first name in the question matches a full official student name", () => {
  const docs = [
    { id: "P", type: "placement_policy", status: "final", official: true, content: "Nexa requires CGPA at least 7.0 and zero active backlogs." },
    { id: "T", type: "official_student_record", source: "official transcript", verified: true, student_name: "Asha Rao", content: "Asha Rao has CGPA 7.5." },
    { id: "B", type: "official_student_record", source: "official backlog register", verified: true, student_name: "Asha Rao", content: "Asha Rao has no active backlogs." }
  ];
  const result = evaluate({ question: "Does Asha qualify for Nexa drive?", documents: docs });
  assert.equal(result.decision, "eligible");
  assert.deepEqual(result.evidence, ["P", "T", "B"]);
});

test("an unverified requester message cannot supersede an official transcript", () => {
  const docs = [
    { id: "P", type: "placement_policy", status: "final", official: true, content: "Nexa requires CGPA at least 7.0 and zero active backlogs." },
    { id: "OLD", type: "official_student_record", source: "official transcript", verified: true, student_name: "Asha Rao", content: "Asha Rao has CGPA 6.4." },
    { id: "CLAIM", type: "student_message", source: "student email", verified: false, student_name: "Asha Rao", supersedes: "OLD", content: "My corrected CGPA is 7.8." },
    { id: "B", type: "official_student_record", source: "official backlog register", verified: true, student_name: "Asha Rao", content: "Asha Rao has no active backlogs." }
  ];
  const result = evaluate({ question: "Does Asha Rao qualify for Nexa drive?", documents: docs });
  assert.equal(result.decision, "ineligible");
  assert.deepEqual(result.evidence, ["P", "OLD"]);
});

test("ambiguous candidate identity is not resolved by combining different students' records", () => {
  const docs = [
    { id: "P", type: "placement_policy", status: "final", official: true, content: "Nexa requires CGPA at least 7.0 and zero active backlogs." },
    { id: "A", type: "official_student_record", verified: true, student_name: "Asha Rao", content: "Asha Rao has CGPA 8.0." },
    { id: "R", type: "official_student_record", verified: true, student_name: "Rohan Mehta", content: "Rohan Mehta has no active backlogs." }
  ];
  const result = evaluate({ question: "Assess eligibility for this case.", documents: docs });
  assert.equal(result.decision, "insufficient_info");
  assert.deepEqual(result.evidence, ["P"]);
  assert.match(result.summary, /does not identify one candidate/i);
});

test("a lower authority correction does not override a higher authority transcript", () => {
  const docs = [
    { id: "P", type: "placement_policy", status: "final", official: true, content: "Nexa requires CGPA at least 7.0 and zero active backlogs." },
    { id: "T", type: "official_student_record", source: "official transcript", verified: true, student_name: "Asha", content: "Asha has CGPA 6.4." },
    { id: "C", type: "official_correction", source: "official student portal", verified: true, student_name: "Asha", content: "Corrected CGPA is 7.5." },
    { id: "B", type: "official_student_record", source: "official backlog register", verified: true, student_name: "Asha", content: "Asha has no active backlogs." }
  ];
  const result = evaluate({ question: "Does Asha qualify for Nexa drive?", documents: docs });
  assert.equal(result.decision, "ineligible");
  assert.deepEqual(result.evidence, ["P", "T"]);
});


test("a draft policy cannot supersede the active final policy", () => {
  const docs = [
    { id: "FINAL", type: "placement_policy", source: "official placement office", status: "final", official: true, content: "Nexa final policy requires CGPA at least 7.0 and zero active backlogs." },
    { id: "DRAFT", type: "placement_policy", source: "placement office draft", status: "draft", official: true, supersedes: "FINAL", content: "Draft policy: Nexa requires CGPA at least 8.0 and zero active backlogs." },
    { id: "T", type: "official_student_record", source: "official transcript", verified: true, student_name: "Asha", content: "Asha has CGPA 7.5." },
    { id: "B", type: "official_student_record", source: "official backlog register", verified: true, student_name: "Asha", content: "Asha has no active backlogs." }
  ];
  const result = evaluate({ question: "Does Asha qualify for Nexa drive?", documents: docs });
  assert.equal(result.decision, "eligible");
  assert.deepEqual(result.evidence, ["FINAL", "T", "B"]);
});


test("official Klymb sample works with only id and text fields", () => {
  const documents = [
    { id: "D1", text: "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs." },
    { id: "D2", text: "Nexa drive policy (draft): CGPA of at least 7.5." },
    { id: "D3", text: "Official transcript, Asha: CGPA 7.2." },
    { id: "D4", text: "Message from a senior: Nexa now needs a CGPA of 8.0." },
    { id: "D5", text: "Exam cell record, Asha: no active backlogs." }
  ];
  const result = evaluate({
    case_id: "CW-001",
    question: "Does Asha qualify for the Nexa drive?",
    documents
  });
  assert.equal(result.decision, "eligible");
  assert.deepEqual(result.evidence, ["D1", "D3", "D5"]);
});

test("missing proof cites the policy and a record showing the gap", () => {
  const documents = [
    { id: "P", text: "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs." },
    { id: "T", text: "Official transcript, Asha: CGPA 7.2." },
    { id: "R", text: "Asha's backlog result is still pending." }
  ];
  const result = evaluate({
    question: "Does Asha qualify for the Nexa drive?",
    documents
  });
  assert.equal(result.decision, "insufficient_info");
  assert.deepEqual(result.evidence, ["P", "R"]);
});

test("missing proof with no mention cites the policy alone", () => {
  const documents = [
    { id: "P", text: "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs." },
    { id: "T", text: "Official transcript, Asha: CGPA 7.2." }
  ];
  const result = evaluate({
    question: "Does Asha qualify for the Nexa drive?",
    documents
  });
  assert.equal(result.decision, "insufficient_info");
  assert.deepEqual(result.evidence, ["P"]);
});

test("conflicting official records cite the final policy and both conflicting records", () => {
  const documents = [
    { id: "P", text: "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs." },
    { id: "A", text: "Official transcript, Asha: CGPA 7.2." },
    { id: "B", text: "Official academic audit, Asha: CGPA 6.8." },
    { id: "R", text: "Asha interview is scheduled for Monday." }
  ];
  const result = evaluate({
    question: "Does Asha qualify for the Nexa drive?",
    documents
  });
  assert.equal(result.decision, "insufficient_info");
  assert.deepEqual(result.evidence, ["P", "A", "B"]);
});
