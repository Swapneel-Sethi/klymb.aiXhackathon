const baseExtras = [
  ["D6", "student_message", "Student email", "Asha says a recruiter informally told her that 6.5 CGPA would be enough.", "student email", "unverified"],
  ["D7", "placement_notice", "Interview schedule", "The Nexa pre-placement talk is scheduled for Monday at 4 PM."],
  ["D8", "official_student_record", "Rohan transcript", "Rohan Mehta has a CGPA of 8.1.", "official transcript", "verified", "Rohan Mehta"],
  ["D9", "official_student_record", "Asha attendance", "Asha Rao has 91 percent attendance.", "student information system", "verified", "Asha Rao"],
  ["D10", "placement_notice", "Application window", "Applications close on 22 December. Submit the form through the placement portal."],
  ["D11", "student_message", "Group chat", "A student claims Nexa waived every eligibility condition last year.", "group chat", "unverified"],
  ["D12", "official_student_record", "Asha enrollment", "Asha Rao is enrolled in Computer and Communication Engineering.", "student information system", "verified", "Asha Rao"],
  ["D13", "placement_notice", "Role description", "Nexa is recruiting software engineering interns for its Mumbai office."],
  ["D14", "official_student_record", "Rohan backlog register", "Rohan Mehta has zero active backlogs.", "official backlog register", "verified", "Rohan Mehta"],
  ["D15", "student_message", "Forwarded message", "Forwarded message: the CGPA threshold may be 6.0. No official source is attached.", "forwarded message", "unverified"],
  ["D16", "placement_notice", "Required documents", "Shortlisted candidates must carry a college identity card and resume."],
  ["D17", "official_student_record", "Asha semester result", "Asha Rao passed Semester 3.", "student information system", "verified", "Asha Rao"],
  ["D18", "placement_notice", "Company profile", "Nexa builds enterprise workflow software."],
  ["D19", "official_student_record", "Asha enrollment year", "Asha Rao joined the institute in 2024.", "student information system", "verified", "Asha Rao"],
  ["D20", "placement_notice", "Interview format", "The selection process includes a coding round and two interviews."],
  ["D21", "official_student_record", "Rohan branch", "Rohan Mehta studies Mechanical Engineering.", "student information system", "verified", "Rohan Mehta"],
  ["D22", "placement_notice", "Contact", "Questions about the drive should be sent to the placement office."],
  ["D23", "student_message", "Asha note", "Asha believes the draft policy is the newest version.", "student email", "unverified", "Asha Rao"],
  ["D24", "official_student_record", "Asha library status", "Asha Rao has no pending library dues.", "student information system", "verified", "Asha Rao"],
  ["D25", "placement_notice", "Role location", "The role is based in Mumbai with a hybrid work arrangement."],
  ["D26", "official_student_record", "Asha degree", "Asha Rao is pursuing a Bachelor of Technology degree.", "student information system", "verified", "Asha Rao"],
  ["D27", "placement_notice", "Offer details", "Compensation details will be shared with shortlisted candidates."],
  ["D28", "student_message", "Unverified screenshot", "A screenshot claims a special CGPA exception was granted to another student.", "unverified screenshot", "unverified"],
  ["D29", "official_student_record", "Asha identity", "Asha Rao is an active student at the institute.", "student information system", "verified", "Asha Rao"],
  ["D30", "placement_notice", "Drive reference", "Nexa campus recruitment drive reference: NX-27."]
];

function buildCase(kind = "eligible") {
  const cgpa = kind === "ineligible" ? "6.8" : kind === "corrected" ? "6.4" : "7.2";
  const docs = [
    { id: "D1", type: "placement_policy", source: "official placement office", authority: "official", status: "final", official: true, title: "Nexa eligibility policy · final", content: "Nexa final placement policy: candidates need a CGPA of at least 7.0 and zero active backlogs." },
    { id: "D2", type: "placement_policy", source: "placement office draft", authority: "draft", status: "draft", title: "Nexa eligibility policy · draft", content: "DRAFT: Nexa requires a CGPA of at least 7.5 and zero active backlogs. This draft is not the approved policy." },
    { id: "D3", type: "official_student_record", source: "official transcript", authority: "official", verified: true, student_name: "Asha Rao", title: "Asha Rao · transcript", content: `Asha Rao's official transcript records a CGPA of ${cgpa}.` },
    { id: "D4", type: "official_student_record", source: "student information system", verified: true, student_name: "Asha Rao", title: "Asha Rao · programme", content: "Asha Rao is enrolled in Computer and Communication Engineering." },
    { id: "D5", type: "official_student_record", source: "official backlog register", verified: true, student_name: "Asha Rao", title: "Asha Rao · backlog register", content: "Asha Rao has no active backlogs." }
  ];

  if (kind === "missing") {
    docs[4] = { id: "D5", type: "student_message", source: "student email", verified: false, student_name: "Asha Rao", title: "Asha's unverified claim", content: "Asha says she has no active backlogs, but the official backlog register is not available." };
  }
  if (kind === "corrected") {
    docs[3] = { id: "D4", type: "official_correction", source: "registrar correction", authority: "official", verified: true, student_name: "Asha Rao", supersedes: "D3", title: "Registrar correction · transcript", content: "Official correction: Asha Rao's corrected CGPA is 7.2. This correction replaces the earlier transcript entry." };
  }
  if (kind === "conflict") {
    docs[3] = { id: "D4", type: "official_student_record", source: "official academic audit", authority: "official", verified: true, student_name: "Asha Rao", title: "Asha Rao · academic audit", content: "Asha Rao's official academic audit records a CGPA of 6.8." };
  }

  for (const row of baseExtras) {
    const [id, type, title, content, source, verification, student_name] = row;
    docs.push({ id, type, title, content, ...(source ? { source } : {}), ...(verification === "verified" ? { verified: true } : verification === "unverified" ? { verified: false } : {}), ...(student_name ? { student_name } : {}) });
  }
  return docs;
}

const definitions = {
  eligible: { case_id: "CTX-001", label: "Eligible · Asha Rao", description: "Final policy wins over the draft. Both official student facts satisfy the active rule.", question: "Does Asha Rao qualify for the Nexa placement drive?" },
  ineligible: { case_id: "CTX-002", label: "Ineligible · CGPA breach", description: "A single verified disqualifier is enough. Missing unrelated facts cannot rescue the case.", question: "Does Asha Rao qualify for the Nexa placement drive?" },
  missing: { case_id: "CTX-003", label: "Insufficient · missing register", description: "A student's own claim cannot substitute for the unavailable official backlog register.", question: "Does Asha Rao qualify for the Nexa placement drive?" },
  corrected: { case_id: "CTX-004", label: "Eligible · corrected record", description: "The registrar's explicit correction supersedes the earlier transcript value.", question: "Does Asha Rao qualify for the Nexa placement drive?" },
  conflict: { case_id: "CTX-005", label: "Insufficient · equal authority conflict", description: "Two official CGPA records disagree and neither explicitly corrects the other.", question: "Does Asha Rao qualify for the Nexa placement drive?" }
};

function getDemoCase(kind = "eligible") {
  const definition = definitions[kind] || definitions.eligible;
  return { ...definition, documents: buildCase(kind) };
}

const demoApi = { getDemoCase, buildCase, definitions };
if (typeof module !== "undefined" && module.exports) module.exports = demoApi;
if (typeof window !== "undefined") window.ProoflineDemos = demoApi;
