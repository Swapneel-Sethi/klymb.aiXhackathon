(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ContextWarEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const CRITERIA = ["cgpa", "active_backlogs", "branch", "graduation_year"];
  const asArray = value => Array.isArray(value) ? value : value == null ? [] : [value];
  const first = (...values) => values.find(value => value !== undefined && value !== null && value !== "");
  const clean = value => String(value == null ? "" : value).replace(/[\u2010-\u2015]/g, "-").replace(/\s+/g, " ").trim();
  const norm = value => clean(value).normalize("NFKC").toLowerCase();
  const numeric = value => {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    const match = clean(value).replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
    return match ? Number(match[0]) : null;
  };
  const idOf = doc => clean(first(doc.id, doc.document_id, doc.documentId, doc.record_id, doc.recordId));
  const bodyOf = doc => clean([
    doc.content, doc.text, doc.body, doc.description, doc.summary, doc.statement,
    doc.details, doc.value, doc.record, doc.title, doc.name
  ].filter(Boolean).join(". "));
  const metaOf = doc => [doc.type, doc.kind, doc.category, doc.document_type, doc.record_type, doc.source_type, doc.title, doc.source, doc.authority, doc.authority_level, doc.status, doc.document_status, doc.approval_status, doc.version, doc.verification].map(norm).join(" ");

  function targetFromQuestion(question) {
    const q = clean(question);
    const patterns = [
      /\b(?:does|is|can)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\s+(?:qualify|eligible|meet)\b/i,
      /\b(?:whether|if)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\s+(?:qualifies|is eligible|meets)\b/i,
      /\bfor\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\s+(?:for\s+)?(?:the\s+)?[A-Z][A-Za-z0-9_-]*\s+drive\b/i,
      /\b(?:student|candidate|applicant)\s*[:=]?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\b/i
    ];
    for (const pattern of patterns) {
      const match = q.match(pattern);
      if (match) return norm(match[1]);
    }
    return "";
  }

  function isPolicy(doc) {
    const typeMeta = [doc.type, doc.kind, doc.category, doc.document_type, doc.record_type].map(norm).join(" ");
    const title = norm(doc.title);
    const text = norm(bodyOf(doc));
    if (/policy|eligibility_criteria|drive_criteria|placement_criteria|requirement_sheet|^eligibility$/.test(typeMeta)) return true;
    if (/\b(?:eligibility policy|placement policy|drive criteria|placement criteria|eligibility criteria|placement requirements|drive requirements)\b/.test(title)) return true;
    return /\b(?:requires?|requirements?|eligibility criteria|minimum cgpa|cgpa threshold|must meet the following|candidates must have)\b/.test(text);
  }

  function isDraft(doc) {
    const explicitStatus = norm(first(doc.status, doc.document_status, doc.approval_status, ""));
    if (/\b(?:draft|proposed|tentative)\b/.test(explicitStatus)) return true;
    if (/\b(?:final|approved|published)\b/.test(explicitStatus)) return false;
    const meta = metaOf(doc);
    const text = norm(bodyOf(doc));
    return /\bdraft\b|\bproposed\b|\btentative\b/.test(meta + " " + text) && !/\bfinal\b/.test(meta + " " + text);
  }

  function isUntrusted(doc) {
    return /student.?message|student.?email|email from student|customer.?message|whatsapp|chat|requester|student claim|unverified|personal email|social media|forwarded message/.test(metaOf(doc));
  }

  function isOfficial(doc) {
    const meta = metaOf(doc);
    if (isUntrusted(doc)) return false;
    if (doc.official === false || doc.verified === false || doc.is_official === false) return false;
    if (doc.official === true || doc.verified === true || doc.is_official === true) return true;
    if (typeof doc.authority_level === "number" && doc.authority_level >= 4) return true;
    return /official|registrar|university|student information system|sis|transcript|academic record|backlog register|placement office|verified|correction|corrected|institutional|primary source/.test(meta);
  }

  function isTrustedPolicy(doc) {
    if (isUntrusted(doc) || doc.official === false || doc.verified === false || doc.is_official === false) return false;
    return isOfficial(doc) || /\b(?:final|approved|published)\b/.test(metaOf(doc));
  }

  function authorityRank(doc) {
    const meta = metaOf(doc);
    let rank = isOfficial(doc) ? 4 : 1;
    if (/registrar|university|student information system|official transcript|official register|official academic/.test(meta)) rank = 5;
    if (/final|approved|published/.test(meta)) rank = Math.max(rank, 5);
    if (/draft|proposed|tentative/.test(meta)) rank = 1;
    return rank;
  }

  function referencedIds(doc, fieldNames) {
    const values = fieldNames.flatMap(key => asArray(doc[key]));
    const text = bodyOf(doc);
    const patterns = [
      /\b(?:corrects?|supersedes?|replaces?|amends?|updates?)\s+(?:the\s+)?(?:earlier\s+)?(?:record\s+|document\s+)?([A-Z][A-Z0-9_-]{0,15})\b/gi,
      /\bcorrection\s+(?:to|for)\s+(?:record\s+|document\s+)?([A-Z][A-Z0-9_-]{0,15})\b/gi
    ];
    for (const regex of patterns) {
      let match;
      while ((match = regex.exec(text))) values.push(match[1]);
    }
    return values.map(value => clean(typeof value === "object" ? first(value.id, value.document_id, value.documentId) : value)).filter(Boolean);
  }

  function supersessionMap(documents) {
    const superseded = new Set();
    for (const doc of documents) {
      const trustedCorrectionOrRecord = isOfficial(doc) && !isPolicy(doc);
      const trustedPolicyVersion = isPolicy(doc) && isTrustedPolicy(doc) && !isDraft(doc);
      if (!trustedCorrectionOrRecord && !trustedPolicyVersion) continue;
      for (const id of referencedIds(doc, ["supersedes", "supersedes_id", "supersedesId", "replaces", "replaces_id", "replacesId", "corrects", "corrects_id", "correctsRecordId", "corrects_document_id", "superseded_document_id", "supersededDocumentId"])) {
        if (id !== idOf(doc)) superseded.add(id);
      }
      if (asArray(doc.superseded_by || doc.supersededBy).some(Boolean)) superseded.add(idOf(doc));
    }
    for (const doc of documents) {
      if (/\bsuperseded\b|\bwithdrawn\b|\bvoid\b/.test(metaOf(doc))) superseded.add(idOf(doc));
    }
    return superseded;
  }

  function parsePolicy(doc) {
    const text = bodyOf(doc);
    const lower = norm(text);
    const structured = Object.assign({}, doc.criteria || {}, doc.requirements || {}, doc.rules || {}, doc.eligibility_criteria || {}, doc.eligibilityCriteria || {}, doc.conditions || {}, doc.constraints || {});
    const out = [];
    const add = (key, operator, value) => {
      if (value !== null && value !== undefined && value !== "") out.push({ key, operator, value, policyId: idOf(doc), rank: authorityRank(doc) });
    };

    const minCgpa = first(structured.min_cgpa, structured.minimum_cgpa, structured.cgpa_min, structured.minCgpa, structured.minimumCgpa, structured.cgpaMinimum, doc.min_cgpa, doc.minimum_cgpa, doc.minimumCgpa);
    if (minCgpa !== undefined) add("cgpa", "min", numeric(minCgpa));
    if (!out.some(item => item.key === "cgpa")) {
      const patterns = [
        /\b(?:cgpa|cumulative grade point average)\s*(?:must\s+be\s*)?(?:of\s*)?(?:at\s+least|minimum(?:\s+of)?|no\s+less\s+than|>=)\s*(\d+(?:\.\d+)?)/i,
        /\b(?:minimum|min\.?|at\s+least|no\s+less\s+than)\s*(?:required\s+)?(?:cgpa\s*)?(?:of\s*)?(\d+(?:\.\d+)?)\s*(?:or\s+above\s*)?(?:cgpa)?\b/i,
        /\brequires?\s+(?:a\s+)?(?:minimum\s+of\s+)?(?:a\s+)?cgpa\s+(?:of\s+)?(\d+(?:\.\d+)?)(?:\s+or\s+above)?\b/i,
        /\bcgpa\s+(?:should|must)\s+be\s+(\d+(?:\.\d+)?)(?:\s+(?:or\s+)?(?:above|higher))?\b/i,
        /\bcgpa\s*(?:of\s*)?(\d+(?:\.\d+)?)(?:\s*(?:or\s+above|and\s+above|or\s+higher))\b/i
      ];
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) { add("cgpa", "min", Number(match[1])); break; }
      }
    }

    const maxBacklogs = first(structured.max_active_backlogs, structured.maximum_active_backlogs, structured.active_backlogs_max, structured.maxActiveBacklogs, structured.maxActiveBacklogs, doc.max_active_backlogs, doc.maxActiveBacklogs);
    if (maxBacklogs !== undefined) add("active_backlogs", "max", numeric(maxBacklogs));
    if (!out.some(item => item.key === "active_backlogs")) {
      if (/\b(?:zero|no)\s+active\s+backlogs?\b|\bmust\s+have\s+no\s+active\s+backlogs?\b|\bactive\s+backlogs?\s*(?:must\s+be\s*)?(?:=|:|is)?\s*0\b/i.test(text)) {
        add("active_backlogs", "max", 0);
      } else {
        const match = text.match(/\b(?:maximum|no\s+more\s+than|at\s+most)\s+(?:of\s+)?(\d+)\s+active\s+backlogs?\b/i) || text.match(/\b(?:active\s+)?backlog\s+count\s*(?:must\s+be|:|=|is)?\s*(\d+)\b/i);
        if (match) add("active_backlogs", "max", Number(match[1]));
      }
    }
