# Proofline

Evidence first placement eligibility decisions for Klymb Vibe Code Hackathon, Problem 1: Context War.

## Live product

The production application is live at https://proofline-context-war.vercel.app. The public source repository is https://github.com/Swapneel-Sethi/klymb.aiXhackathon.

## What it does

Proofline accepts a case question and a packet of records. It identifies the active placement policy, removes drafts when a final policy exists, applies explicit official corrections, distinguishes institutional records from requester claims, evaluates supported eligibility requirements, and returns a decision with a compact citation set.

The response contract matches the published Klymb example. The API accepts `case_id`, `question` and a `documents` array whose records use `id` and `text`.

```json
{
  "case_id": "CW-001",
  "decision": "eligible",
  "evidence": ["D1", "D3", "D5"]
}
```

The decision values are `eligible`, `ineligible`, and `insufficient_info`. Evidence IDs are distinct, must exist in the supplied packet, and are limited to five. The evaluator ignores additional response fields.

## Product flow

The live interface is intentionally reduced to the judge mental model:

1. Ask the eligibility question.
2. Load the record packet.
3. Check eligibility.
4. Show YES, NO, or CANNOT DETERMINE.
5. Show the supporting facts and the minimum evidence IDs.

The five demo cases are available as one click examples. The full record packet is available only when a judge wants to inspect it. Implementation details and API machinery stay out of the main decision path.

## Why this approach

The task is an evidence selection problem, not a persuasive writing problem. A deterministic engine is used so that identical packets produce identical decisions, unsupported claims cannot override verified records, and judges can inspect every rule. The runtime does not call an external language model or depend on an API key.

The engine supports structured fields and common plain language forms for:

1. Minimum CGPA
2. Maximum active backlog count
3. Allowed branches
4. Graduation year

It resolves explicit supersession references and correction metadata. When equal authority official records disagree, it returns `insufficient_info`. A verified disqualifier is decisive even if another unrelated fact is missing.

## Run locally

Requirements: Node.js 20 or newer.

```bash
npm test
```

The application is a static HTML frontend with a Node serverless API. It has no runtime package dependencies.

## API

### `POST /api/context-war`

Request:

```json
{
  "case_id": "CTX-001",
  "question": "Does Asha Rao qualify for the Nexa placement drive?",
  "documents": [
    { "id": "D1", "text": "Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs." },
    { "id": "D3", "text": "Official transcript, Asha: CGPA 7.2." },
    { "id": "D5", "text": "Exam cell record, Asha: no active backlogs." }
  ]
}
```

Response:

```json
{
  "decision": "eligible",
  "evidence": ["D1", "D3", "D5"]
}
```

A `GET` request returns the endpoint contract. Invalid packets return a clear 4xx response. Duplicate or missing document IDs are rejected before evaluation.

## Demo cases

The workbench includes five fictional 30 record packets:

1. Clean pass: final policy supersedes a draft and all required records pass.
2. Hard fail: a verified CGPA breach proves ineligibility.
3. Missing proof: a student message cannot replace the official backlog register.
4. Record corrected: an explicit registrar correction replaces an earlier transcript.
5. Authority conflict: conflicting official records produce insufficient information.

All people, institutions, companies and records in the demo are fictional.

## Test coverage

The automated tests cover final policy precedence, minimal evidence, decisive disqualifiers, missing evidence, explicit corrections, equal authority conflicts, and citation ID integrity.

## Limits and honest boundaries

This is a transparent rule engine, not a general language model. It recognizes the requirement and fact patterns documented above. An unfamiliar requirement or ambiguous record is not guessed; the result remains `insufficient_info`. For a production campus system, the parser should be extended against the institution's real document schema and reviewed policy taxonomy before decisions are used operationally.

## AI use and provenance

See `PROMPTS.md` for the AI usage log, implementation decisions and test revisions. AI assistance was used for research, architecture, implementation and debugging. The demo packet is synthetic. No student personal data or API secrets are included.
