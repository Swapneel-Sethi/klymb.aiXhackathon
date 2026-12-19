# AI usage log

## Project

Build work in this repository began on 19 December 2026, within the published 48 hour build window. No prebuilt application or starter repository was used.

Proofline, built for Klymb Vibe Code Hackathon, Problem 1: Context War.

## Tools used

ChatGPT (GPT 6) was used for official problem research, problem selection, architecture, implementation, test design, code review and debugging. The product runtime makes no external model calls. No third party codebase was copied into this repository.

## Prompt and iteration record

### 1. Problem research and selection

Prompt: Inspect the official hackathon page, retrieve all three problem statements, compare their scoring rules and choose the one that can be implemented and tested most reliably within the remaining build window.

Decision: Select Context War. Its input and output contract is explicit, the evidence scoring formula rewards minimal citations, and the rules can be tested deterministically. The festival optimizer has a much larger constraint search space. The deception challenge requires broader policy and transaction interpretation.

### 2. Architecture

Prompt: Design an end to end implementation for Context War. It must resolve final policy over draft, apply official corrections, ignore requester claims as proof, detect equal authority conflicts, allow a proven disqualifier to decide the case, and never return more than five distinct known IDs.

Decision: Use a deterministic evidence engine shared by the browser workbench and the serverless API. Keep the API output to the exact two required fields. Keep diagnostics in the UI only.

### 3. Test first implementation

Prompt: Build fictional 30 record cases for eligible, ineligible, missing evidence, corrected record and equal authority conflict. Add automated tests for expected decisions and minimal citation sets.

Result: Added twenty Node built in tests. The first run exposed a missing default argument in evidence selection and a target extraction issue that allowed another student's record into the candidate packet. Both were fixed and the full suite was rerun.

### 4. Adversarial review

Prompt: Review the engine against the stated judging rules. Check that irrelevant facts are not cited, unverified claims cannot fill missing official facts, corrections remove the earlier record, conflicts are not silently resolved by arbitrary document order, and unrelated placement policies do not contaminate the requested drive.

Changes: Added question based policy relevance filtering, explicit correction references, equal authority conflict handling, candidate identity checks, draft policy supersession guards, evidence minimization for insufficient information, citation of related requester claims only to demonstrate missing official proof, and a five citation feasibility guard.

### 5. Verification

Prompt: Run the automated suite after the changes and verify the exact expected evidence IDs for the canonical Nexa example.

Result: Twenty tests pass. The canonical eligible example returns `eligible` with `D1`, `D3`, and `D5`, matching the official demo case. The API handler enforces unique IDs and a non empty question and document packet.

## Synthetic data disclosure

All demo names, employers, policies and student records are fictional and created solely for exercising the required scenarios. No personal student data, private records or API keys are used.

## Known boundaries

The parser is deliberately conservative and supports minimum CGPA, active backlog limits, allowed branches and graduation year in structured fields and common plain language forms. Unrecognized or ambiguous criteria are not fabricated. They produce `insufficient_info` rather than a confident guess.


## 6. Product simplification after review

Prompt: Rework the live interface so a judge understands the product immediately from the same mental model as the problem statement: question and records in, eligibility answer out, with supporting facts and a small evidence set.

Decision: Remove the large workbench, methodology section, API documentation, raw JSON editor and diagnostic panels from the primary interface. Keep the five demo cases, but make them one click examples. Make the main screen show only the question, record count, CHECK ELIGIBILITY action, answer, reasons and proof.

Result: The live product now follows one visible flow: Question + records -> Verify facts -> Check the rule -> Answer + proof. The engine and API contract were preserved unchanged.

Rationale: The hackathon judges score the live product for coherent product judgment and polish as well as correctness. The internal reasoning is necessary for correctness, but forcing a judge to understand the internal machinery before seeing the answer is poor product design.


## 7. Contract alignment after official clarification

Prompt: Compare the implementation against the newly published Klymb Problem 1 sample request, sample reply and evidence rules. Treat the published `{id, text}` document shape as authoritative and verify all insufficient information evidence cases.

Finding: The first implementation accepted richer internal document metadata, but the published qualifying interface may provide only `id` and `text`. The parser therefore needed to infer final policies and official records directly from document text. This was a correctness issue, not a cosmetic change.

Changes: Text is now included in authority inference. Final policy wording, official transcript wording, exam cell wording and other institutional markers can establish authority from text alone. Missing evidence can cite a relevant record that shows the gap, such as a pending result. If no packet record mentions the missing criterion, the policy alone is returned. Equal authority conflicts cite the policy plus both conflicting records.

Verification targets added:
* Published five record Nexa sample: `eligible` with D1, D3, D5.
* Missing fact with a pending record: policy plus the gap record.
* Missing fact with no related record: policy only.
* Equal authority conflict: policy plus both conflicting records.

The API documentation and response shape were also aligned to the published sample while preserving the decision and evidence fields used for scoring.
