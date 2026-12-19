const { evaluate } = require("../engine");

module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method === "GET") {
    return res.status(200).json({
      name: "Proofline Context War API",
      method: "POST",
      path: "/api/context-war",
      input: { case_id: "string", question: "string", documents: "array of records with id and text" },
      output: { case_id: "string", decision: "eligible | ineligible | insufficient_info", evidence: "one to five distinct document IDs" }
    });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }

  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const documents = body.documents;
    const question = typeof body.question === "string" ? body.question.trim() : "";
    if (!question || !Array.isArray(documents) || documents.length === 0) {
      return res.status(400).json({ error: "Expected a non-empty question and a non-empty documents array." });
    }
    if (documents.length > 250) {
      return res.status(413).json({ error: "Document packet is too large. Maximum: 250 records." });
    }
    const ids = documents.map(doc => doc && (doc.id ?? doc.document_id ?? doc.documentId ?? doc.record_id ?? doc.recordId)).filter(value => value !== undefined && value !== null && String(value).trim() !== "").map(value => String(value).trim());
    if (ids.length !== documents.length || new Set(ids).size !== ids.length) {
      return res.status(400).json({ error: "Every document must have a unique, non-empty ID." });
    }
    const result = evaluate({ case_id: body.case_id ?? body.caseId ?? "", question, documents });
    return res.status(200).json({
      case_id: result.case_id,
      decision: result.decision,
      evidence: result.evidence
    });
  } catch (error) {
    return res.status(500).json({ error: "The case could not be evaluated safely." });
  }
};
