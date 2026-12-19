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
  const metaOf = doc => [
    doc.type, doc.kind, doc.category, doc.document_type, doc.record_type, doc.source_type,
    doc.title, doc.source, doc.authority, doc.authority_level, doc.status,
    doc.document_status, doc.approval_status, doc.version, doc.verification,
    bodyOf(doc)
  ].map(norm).join(" ");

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
    if (/\b(?:eligibility policy|placement policy|drive policy|campus drive policy|drive criteria|placement criteria|eligibility criteria|placement requirements|drive requirements)\b/.test(title)) return true;
    return /\b(?:requires?|requirements?|\bdrive policy\b|\bfinal policy\b|\bdraft policy\b|eligibility criteria|minimum cgpa|cgpa threshold|must meet the following|candidates must have)\b/.test(text);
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
    return /student.?message|student.?email|email from student|message from a senior|customer.?message|whatsapp|chat|requester|student claim|student says|unverified|personal email|social media|forwarded message/.test(metaOf(doc));
  }

  function isOfficial(doc) {
    const meta = metaOf(doc);
    if (isUntrusted(doc)) return false;
    if (doc.official === false || doc.verified === false || doc.is_official === false) return false;
    if (doc.official === true || doc.verified === true || doc.is_official === true) return true;
    if (typeof doc.authority_level === "number" && doc.authority_level >= 4) return true;
    return /official|registrar|university|student information system|sis|transcript|academic record|backlog register|exam cell|placement office|verified|correction|corrected|institutional|primary source/.test(meta);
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

    const allowedBranches = first(structured.allowed_branches, structured.allowedBranches, structured.branches, doc.allowed_branches, doc.allowedBranches);
    if (allowedBranches !== undefined) add("branch", "in", asArray(allowedBranches).map(norm));
    if (!out.some(item => item.key === "branch")) {
      const match = text.match(/\b(?:eligible|permitted|allowed)\s+branches?\s*(?:are|include|:|=)\s*([^.;\n]+)/i);
      if (match) add("branch", "in", match[1].split(/,|\bor\b/i).map(norm).filter(Boolean));
    }

    const allowedYears = first(structured.graduation_years, structured.allowed_graduation_years, structured.graduation_year, structured.graduationYears, doc.graduation_years, doc.allowed_graduation_years);
    if (allowedYears !== undefined) add("graduation_year", "in", asArray(allowedYears).map(numeric).filter(v => v !== null));
    if (!out.some(item => item.key === "graduation_year")) {
      const match = text.match(/\b(?:graduating|graduation year|batch of)\s*(?:in|is|:|=|during)?\s*(20\d{2})\b/i);
      if (match) add("graduation_year", "in", [Number(match[1])]);
    }

    return out;
  }

  function parseFacts(doc) {
    if (!isOfficial(doc)) return [];
    const text = bodyOf(doc);
    const facts = [];
    const add = (key, value) => {
      if (value !== null && value !== undefined && value !== "" && !(typeof value === "number" && !Number.isFinite(value))) {
        facts.push({ key, value, docId: idOf(doc), rank: authorityRank(doc), date: first(doc.date, doc.created_at, doc.updated_at, doc.timestamp, ""), correction: doc.is_correction === true || doc.isCorrection === true || /correction|corrected|amended|revised/.test(metaOf(doc) + " " + norm(bodyOf(doc))) });
      }
    };
    const nestedStudent = doc.student && typeof doc.student === "object" ? doc.student : {};
    const structured = Object.assign({}, doc.facts || {}, doc.student_record || {}, doc.studentRecord || {}, doc.data || {}, doc.attributes || {}, doc.record_data || {}, doc.recordData || {}, doc.student_data || {}, doc.studentData || {}, nestedStudent);
    const cgpaValue = first(structured.cgpa, structured.current_cgpa, structured.currentCgpa, structured.cumulative_gpa, structured.cumulativeGpa, structured.grade_point_average, structured.cgpa_score, doc.cgpa, doc.current_cgpa, doc.cumulative_gpa);
    if (cgpaValue !== undefined) add("cgpa", numeric(cgpaValue));
    if (!facts.some(item => item.key === "cgpa")) {
      const match = text.match(/\bcgpa\b[^.;]{0,35}\b(?:corrected|updated|revised)\s+(?:to|as)\s*(\d+(?:\.\d+)?)/i) ||
        text.match(/\b(?:corrected|updated|revised)\s+cgpa\s*(?:is|to|:|=|of)?\s*(\d+(?:\.\d+)?)/i) ||
        text.match(/\bcgpa\b[^.;]{0,20}\bfrom\s+\d+(?:\.\d+)?\s+to\s+(\d+(?:\.\d+)?)/i) ||
        text.match(/\bcgpa\b\s*(?:is|of|:|=)?\s*(\d+(?:\.\d+)?)/i) || text.match(/\b(\d+(?:\.\d+)?)\s*cgpa\b/i);
      if (match) add("cgpa", Number(match[1]));
    }

    const backlogValue = first(structured.active_backlogs, structured.activeBacklogs, structured.active_backlog_count, structured.activeBacklogCount, structured.backlogs, structured.backlog_count, structured.backlogCount, doc.active_backlogs, doc.activeBacklogs, doc.active_backlog_count, doc.backlog_count);
    if (backlogValue !== undefined) add("active_backlogs", numeric(backlogValue));
    if (!facts.some(item => item.key === "active_backlogs")) {
      if (/\b(?:no|zero|0)\s+(?:current\s+)?active\s+backlogs?\b|\bno\s+backlogs?\b|\bbacklogs?\s+(?:are|is)\s+cleared\b/i.test(text)) add("active_backlogs", 0);
      else {
        const match = text.match(/\b(\d+)\s+active\s+backlogs?\b/i) || text.match(/\bactive\s+backlogs?\s*(?:are|is|:|=)?\s*(\d+)\b/i) || text.match(/\b(?:active\s+)?backlog\s+count\s*(?:is|:|=)?\s*(\d+)\b/i) || text.match(/\bbacklogs?\s*(?:are|is|:|=)\s*(\d+)\b/i);
        if (match) add("active_backlogs", Number(match[1]));
      }
    }

    const branchValue = first(structured.branch, structured.branch_name, structured.branchName, structured.department, doc.branch, doc.branch_name, doc.department);
    if (branchValue !== undefined) add("branch", norm(branchValue));
    if (!facts.some(item => item.key === "branch")) {
      const match = text.match(/\bbranch\s*(?:is|:|=)\s*([A-Za-z][A-Za-z &/.-]{1,55}?)(?:\s*(?:,|;|\.|\bwith\b|\bgraduat|\bcgpa\b|\broll\b)|$)/i);
      if (match) add("branch", norm(match[1]));
    }

    const yearValue = first(structured.graduation_year, structured.graduationYear, structured.grad_year, structured.expected_graduation_year, structured.expectedGraduationYear, doc.graduation_year, doc.grad_year, doc.expected_graduation_year);
    if (yearValue !== undefined) add("graduation_year", numeric(yearValue));
    if (!facts.some(item => item.key === "graduation_year")) {
      const match = text.match(/\b(?:graduat(?:e|es|ing)|graduation year|batch of)\s*(?:in|is|:|=|during)?\s*(20\d{2})\b/i);
      if (match) add("graduation_year", Number(match[1]));
    }
    return facts.filter(item => item.value !== null);
  }

  function explicitStudentName(doc) {
    const studentObject = doc.student && typeof doc.student === "object" ? doc.student : {};
    const candidateObject = doc.candidate && typeof doc.candidate === "object" ? doc.candidate : {};
    return first(doc.student_name, doc.studentName, typeof doc.student === "string" ? doc.student : undefined, doc.candidate_name, typeof doc.candidate === "string" ? doc.candidate : undefined, doc.person_name, studentObject.name, studentObject.full_name, candidateObject.name);
  }

  function matchesTarget(doc, target) {
    if (!target) return true;
    const explicit = explicitStudentName(doc);
    if (explicit) {
      const name = norm(explicit);
      return name === target || name.startsWith(target + " ") || target.startsWith(name + " ");
    }
    const text = norm(bodyOf(doc));
    return text.includes(target);
  }

  function resolveFacts(facts, superseded) {
    const grouped = Object.fromEntries(CRITERIA.map(key => [key, []]));
    for (const fact of facts) {
      if (!superseded.has(fact.docId) && grouped[fact.key]) grouped[fact.key].push(fact);
    }
    const resolved = {};
    for (const key of CRITERIA) {
      let items = grouped[key];
      if (!items.length) { resolved[key] = { status: "missing", facts: [] }; continue; }
      const corrections = items.filter(item => item.correction);
      if (corrections.length && Math.max(...corrections.map(item => item.rank)) >= Math.max(...items.map(item => item.rank))) items = corrections;
      const topRank = Math.max(...items.map(item => item.rank));
      const top = items.filter(item => item.rank === topRank);
      const uniqueValues = new Map(top.map(item => [JSON.stringify(item.value), item]));
      if (uniqueValues.size > 1) {
        resolved[key] = { status: "conflict", facts: top };
      } else {
        const chosen = top.sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
        resolved[key] = { status: "known", facts: [chosen], value: chosen.value };
      }
    }
    return resolved;
  }

  function canonicalBranch(value) {
    const normalized = norm(value).replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();
    const aliases = {
      cse: "computer science and engineering", cs: "computer science", it: "information technology",
      ece: "electronics and communication engineering", cce: "computer and communication engineering",
      ee: "electrical engineering", me: "mechanical engineering", extc: "electronics and telecommunication engineering"
    };
    return aliases[normalized] || normalized;
  }

  function compare(condition, fact) {
    if (condition.key === "cgpa") return fact >= condition.value;
    if (condition.key === "active_backlogs") return fact <= condition.value;
    if (condition.key === "branch") return asArray(condition.value).some(value => canonicalBranch(value) === canonicalBranch(fact));
    if (condition.key === "graduation_year") return asArray(condition.value).some(value => Number(value) === Number(fact));
    return null;
  }

  function mentionsCriterion(doc, key) {
    const text = norm(bodyOf(doc));
    const patterns = {
      cgpa: /\bcgpa\b|grade point average|\bgpa\b/,
      active_backlogs: /backlog/,
      branch: /\bbranch\b|department|programme|program/,
      graduation_year: /graduat|batch year/
    };
    return Boolean(patterns[key] && patterns[key].test(text));
  }

  function chooseEvidence(items, fallbackIds = []) {
    const ids = [];
    for (const item of [...items, ...fallbackIds.map(id => ({ id }))]) {
      const id = clean(typeof item === "string" ? item : item && (item.id || item.policyId || item.docId));
      if (id && !ids.includes(id)) ids.push(id);
      if (ids.length === 5) break;
    }
    return ids;
  }

  function policyMatchesQuestion(doc, question) {
    const q = clean(question);
    const match = q.match(/\bfor\s+(?:the\s+)?([A-Z][A-Za-z0-9&.-]+)\s+(?:campus\s+)?(?:placement\s+)?drive\b/i);
    if (!match) return true;
    const company = norm(match[1]);
    const explicit = first(doc.company, doc.organization, doc.employer, doc.drive_name, doc.driveName);
    const haystack = norm([bodyOf(doc), explicit].filter(Boolean).join(" "));
    return haystack.includes(company);
  }

  function evaluate(input) {
    const documents = asArray(input && input.documents).filter(doc => doc && typeof doc === "object" && idOf(doc));
    const question = clean(input && input.question);
    const questionTarget = targetFromQuestion(question);
    const candidateNames = [...new Set(documents.filter(doc => !isPolicy(doc) && isOfficial(doc)).map(explicitStudentName).filter(Boolean).map(norm))];
    const ambiguousCandidate = !questionTarget && candidateNames.length > 1;
    const target = questionTarget || (candidateNames.length === 1 ? candidateNames[0] : "");
    const knownIds = new Set(documents.map(idOf));
    const superseded = supersessionMap(documents);
    const policyCandidates = documents.filter(doc => isPolicy(doc) && !superseded.has(idOf(doc)) && policyMatchesQuestion(doc, question));
    const policiesAll = policyCandidates.filter(isTrustedPolicy);
    const finalPolicies = policiesAll.filter(doc => !isDraft(doc));
    const policies = finalPolicies.length ? finalPolicies : policyCandidates.filter(isDraft);
    const draftOnlyPolicy = policies.length > 0 && policies.every(isDraft);
    const activePolicyIds = new Set(policies.map(idOf));
    const excluded = documents.filter(doc => superseded.has(idOf(doc)) || (isPolicy(doc) && !activePolicyIds.has(idOf(doc))) || (!isOfficial(doc) && !isPolicy(doc))).map(doc => idOf(doc));

    const parsed = policies.flatMap(parsePolicy);
    const conditions = [];
    const policyConflicts = [];
    for (const key of CRITERIA) {
      const entries = parsed.filter(item => item.key === key);
      if (!entries.length) continue;
      const bestRank = Math.max(...entries.map(item => item.rank));
      const best = entries.filter(item => item.rank === bestRank);
      const unique = new Map(best.map(item => [JSON.stringify([item.operator, item.value]), item]));
      if (unique.size > 1) policyConflicts.push({ key, entries: best });
      else conditions.push(best[0]);
    }

    const facts = ambiguousCandidate ? [] : documents.filter(doc => !isPolicy(doc) && matchesTarget(doc, target)).flatMap(parseFacts);
    const resolved = resolveFacts(facts, superseded);
    const checks = conditions.map(condition => {
      const fact = resolved[condition.key];
      if (!fact || fact.status === "missing") return { key: condition.key, status: "missing", policyId: condition.policyId };
      if (fact.status === "conflict") return { key: condition.key, status: "conflict", policyId: condition.policyId, evidence: fact.facts.map(item => item.docId) };
      const passed = compare(condition, fact.value);
      return { key: condition.key, status: passed ? "pass" : "fail", policyId: condition.policyId, factId: fact.facts[0].docId, actual: fact.value, required: condition.value };
    });

    let decision = "insufficient_info";
    let evidence = [];
    let summary = "The packet does not contain enough authoritative, non-conflicting evidence to prove eligibility.";

    const provenFailure = checks.find(check => check.status === "fail");
    if (provenFailure) {
      decision = "ineligible";
      evidence = chooseEvidence([provenFailure.policyId, provenFailure.factId]);
      summary = `${provenFailure.key.replace(/_/g, " ")} fails the active policy requirement. One proven disqualifier is sufficient to rule the candidate out.`;
    } else if (!policies.length || draftOnlyPolicy || !conditions.length || policyConflicts.length || checks.some(check => check.status === "missing" || check.status === "conflict")) {
      const candidateIds = [];
      if (policyConflicts.length) {
        for (const conflict of policyConflicts) candidateIds.push(...conflict.entries.map(item => item.policyId));
      } else {
        for (const check of checks) {
          if (check.status === "conflict") candidateIds.push(check.policyId, ...(check.evidence || []));
          else if (check.status === "missing") {
            candidateIds.push(check.policyId);
            if (!ambiguousCandidate) {
              const gapRecords = documents
                .filter(doc => !isPolicy(doc) && !superseded.has(idOf(doc)) && matchesTarget(doc, target) && mentionsCriterion(doc, check.key))
                .map(idOf);
              candidateIds.push(...gapRecords);
            }
          }
        }
      }
      if (!candidateIds.length) {
        const fallback = policies[0] || documents.find(doc => isOfficial(doc)) || documents[0];
        if (fallback) candidateIds.push(idOf(fallback));
      }
      evidence = chooseEvidence(candidateIds);
      if (policyConflicts.length) summary = "The active policy packet contains conflicting requirements of equal authority.";
      else if (!policies.length) summary = "No authoritative placement policy for the requested drive could be established from the supplied packet.";
      else if (draftOnlyPolicy) summary = "Only a draft policy is available. A draft cannot establish the active eligibility requirements.";
      else if (ambiguousCandidate) summary = "The question does not identify one candidate, and the packet contains official records for multiple students.";
      else if (!conditions.length) summary = "The active policy was found, but its eligibility requirements could not be interpreted safely.";
      else if (checks.some(check => check.status === "conflict")) summary = "Official records of equal authority conflict on a required fact. No version was selected without an explicit correction.";
      else summary = "At least one required official fact is missing. A requester statement cannot replace the missing record.";
    } else if (checks.length && checks.every(check => check.status === "pass")) {
      const requiredEvidence = checks.flatMap(check => [check.policyId, check.factId]);
      const minimalIds = [...new Set(requiredEvidence.filter(Boolean))];
      if (minimalIds.length > 5) {
        decision = "insufficient_info";
        evidence = chooseEvidence(minimalIds);
        summary = "The decision would require more than five distinct citations, so the evidence limit prevents a valid proof.";
      } else {
        decision = "eligible";
        evidence = chooseEvidence(minimalIds);
        summary = "Every recognized requirement in the active policy is satisfied by authoritative student records.";
      }
    }

    evidence = evidence.filter(id => knownIds.has(id)).slice(0, 5);
    if (!evidence.length && documents.length) evidence = [idOf(documents.find(doc => isPolicy(doc)) || documents[0])];

    const evidenceSet = new Set(evidence);
    const notUsed = documents.map(idOf).filter(id => !evidenceSet.has(id));
    return {
      case_id: clean(first(input && input.case_id, input && input.caseId, "")),
      decision,
      evidence,
      summary,
      checks,
      excluded: [...new Set(notUsed)],
      target: target || null,
      policy_documents: policies.map(idOf),
      diagnostics: {
        received_documents: documents.length,
        parsed_policy_conditions: conditions.length,
        parsed_official_facts: facts.length,
        policy_conflicts: policyConflicts.length,
        superseded_documents: [...superseded]
      }
    };
  }

  return { evaluate, parsePolicy, parseFacts, isOfficial, isPolicy, isDraft, targetFromQuestion };
});
