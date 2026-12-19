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

test("POST returns exactly the required decision and evidence fields", () => {
  const sample = getDemoCase("eligible");
  const result = invoke({ method: "POST", body: { case_id: sample.case_id, question: sample.question, documents: sample.documents } });
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.payload, { decision: "eligible", evidence: ["D1", "D3", "D5"] });
  assert.deepEqual(Object.keys(result.payload).sort(), ["decision", "evidence"]);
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
