const test = require("node:test");
const assert = require("node:assert/strict");
const handler = require("../api/context-war");
const { getDemoCase } = require("../demo-cases");

function invoke(req) {
  const response = { statusCode: 200, headers: {}, payload: null };
  const res = {
    setHeader(key, value) { response.headers[key] = value; return this; },
    status(code) { response.statusCode = code; return this; },
    json(payload) { response.payload = payload; return this; }
  };
  handler(req, res);
  return response;
}

test("GET exposes the API contract", () => {
  const result = invoke({ method: "GET" });
  assert.equal(result.statusCode, 200);
  assert.equal(result.payload.path, "/api/context-war");
});

test("POST returns the sample compatible case ID, decision and evidence", () => {
  const result = invoke({
    method: "POST",
    body: {
      case_id: "CW-001",
      question: "Does Asha qualify for the Nexa drive?",
      documents: [
        { id: "D1", text: "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs." },
        { id: "D2", text: "Nexa drive policy (draft): CGPA of at least 7.5." },
        { id: "D3", text: "Official transcript, Asha: CGPA 7.2." },
        { id: "D4", text: "Message from a senior: Nexa now needs a CGPA of 8.0." },
        { id: "D5", text: "Exam cell record, Asha: no active backlogs." }
      ]
    }
  });
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.payload, {
    case_id: "CW-001",
    decision: "eligible",
    evidence: ["D1", "D3", "D5"]
  });
});

test("POST rejects duplicate document IDs", () => {
  const result = invoke({ method: "POST", body: { question: "Does Asha qualify?", documents: [{ id: "D1" }, { id: "D1" }] } });
  assert.equal(result.statusCode, 400);
});

test("unsupported methods return 405", () => {
  const result = invoke({ method: "PUT" });
  assert.equal(result.statusCode, 405);
  assert.equal(result.headers.Allow, "GET, POST");
});
