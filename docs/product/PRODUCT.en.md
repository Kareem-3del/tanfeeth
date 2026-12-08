# Tanfeeth — Product & Domain Specification (EN)

> Status: living document, **v2.0 (August 2026)**. Derived from `Tanfeeth_FRD.docx` and
> the `Flow & Functions` workbook. The Arabic master is [`PRODUCT.ar.md`](./PRODUCT.ar.md);
> the binding rules are in [`RULES.md`](./RULES.md). Requirement IDs use the
> convention **`FR-<module>-<n>`** (e.g. `FR-WF-012`).
>
> **New in 2.0:** §11 “Annual plan — announcement & submission cycle”
> (`FR-PL-001…014`), the notifications module (in‑app + email), a fixed
> permission catalog (no runtime permission creation), immediate session
> enforcement for deactivated/deleted accounts, and Arabic‑only error messages —
> see also rules R‑17 and R‑18 in `RULES.md`.

---

## 1. Vision, target & scope

### 1.1 What problem it solves
Saudi government entities run procurement through **Etimad** (the national
procurement platform) and authenticate through **Nafath**, but the *internal*
journey — drafting the request, budget approval, building the bid document
(كراسة), running committees (qualification, bid‑opening, technical, examination),
evaluating offers, awarding, drafting/signing the contract, commencing, amending,
and closing out — is fragmented across email, spreadsheets, and paper.

**Tanfeeth is the internal operating system around Etimad.** It orchestrates that
entire internal lifecycle, enforces who can do what and when, keeps an immutable
audit trail, surfaces the right dashboard to each persona, and adds an AI layer
that drafts, evaluates, predicts risk, and assists — always under human control.

### 1.2 Target users
A government entity’s procurement ecosystem: the **requesting departments**, the
**finance/budget** function, the **contracts & procurement department** (the
operational core), the statutory **committees**, **higher management**, supporting
functions (**legal**, **incoming/outgoing correspondence**), and the **external
contractor/supplier**.

### 1.3 Scope (the system does)
- Manage the **full competition lifecycle**: Order‑to‑Contract‑to‑Closeout.
- A **configurable workflow + business‑rules engine** (states, transitions, gates).
- **RBAC** across ~13 roles.
- **Integration** with Etimad, Nafath, MoF, GOSI and related platforms.
- An **AI layer** with mandatory **human‑in‑the‑loop (HITL)** controls.
- **Persona dashboards**: end user, contracts/procurement department, higher
  management, external contractor.
- **Vision 2030** alignment + local content + localization (Arabic RTL / English,
  Hijri + Gregorian, SAR).

### 1.4 The north‑star reference
The Etimad **“Executive Dashboard for Competitions” (اللوحة التنفيذية للمنافسات)**
— KPIs such as total competitions, invitations, offers, awarded suppliers,
estimated vs awarded value, and average days‑to‑award — is the reference for what
Tanfeeth’s executive layer must summarize for its own entity.

---

## 2. Personas

The FRD defines **four primary personas**; each maps to one or more roles.

1. **Internal entity users** — staff in the requesting, finance, contracts, legal,
   and correspondence functions, acting through their roles.
2. **Committees** — qualification, bid‑opening, technical evaluation, and bid
   examination (the last chaired with the Ministry of Finance).
3. **Higher management** — strategic & executive approval, signature, delegation,
   escalation, oversight.
4. **External contractor (supplier)** — reviews/signs the contract, initiates
   requests (extension, value change), submits progress updates, holds meetings.

---

## 3. Roles & access control (RBAC)

Authorization is **permission‑based with runtime roles**. The roles below are the
canonical set extracted from the process flow.

| Role | Core permissions |
|---|---|
| Requester Dept (End User) | Create order, fill fields, upload the bid document (كراسة) & docs, initiate commencement & evaluation requests. |
| Head of Requester Dept | Confirm / reject / edit the order before it advances. |
| Financial Manager / Budget Head | Confirm budget, return, comment, and **decide technical/financial document split** (see BR‑01). |
| Higher Management | Final approval, signature, delegation, escalation. |
| **Contract Dept Manager (CDM)** | Create the bid document, assign, review, initial‑sign; **permanent default access** to all actions on orders assigned to the department. |
| Contract Dept Staff | Execute assigned tasks, prepare the bid document, correspondence, draft contracts/procurements/letters. |
| Qualification Committee (Chair / Members / Secretary) | Enter company qualification scores, review, issue reports, launch the pre‑qualification announcement in Etimad. |
| Bid Opening Committee | Open technical & financial bids, upload opening minutes, receive offers from Etimad. |
| Technical Committee | Evaluate technical offers, enter scores, generate & sign reports. |
| Bid Examination Committee (MoF) | Confirm / return technical & financial reports, sign the letter of intent. |
| Incoming & Outgoing Dept | Issue official reference numbers & dates for correspondence. |
| Legal Dept | Review contracts/procurements and provide legal remarks. |
| Contractor (External) | Review & sign the contract, initiate requests, upload updates, hold meetings. |

**Access rules (binding):**
- **CDM default access** — the Contract Dept Manager always holds access to every
  action on the department’s orders and may act on a staff member’s behalf.
- **Assignment transfer** — when a task is assigned to a specific staff member,
  the *action* permission moves to that member while CDM access remains.
- Every transition is written to the **audit log** (actor, timestamp, before/after).

**v2.0 RBAC updates (binding):**
- **Fixed permission catalog** — permissions are seeded with the system
  (operational `resource.action` keys + the Etimad permission matrix v6);
  **no runtime permission creation** — no page, no API. Administration composes
  roles from the catalog only (R‑17).
- **Seeded annual‑plan roles** — Plan Announcer, Department Plan Coordinator,
  Department Plan Approver, Plan Reviewer (budget/preparation team), and Plan
  Approver — each carries exactly its own key plus read (see §11).
- **Session enforcement** — deactivating or deleting an account terminates its
  session immediately: every request re‑checks the account, and refresh/login
  are refused with a clear Arabic message.
- **Permission‑gated UI** — every page and action button sits behind its
  permission key (deep links show a “no permission” state); the sidebar mirrors
  granted permissions and refreshes periodically without re‑login.
- **Arabic error messages everywhere** — domain, HTTP, and validation errors
  reach the user in Arabic with stable machine codes (`USER.NOT_FOUND`, …).

---

## 4. The competition lifecycle (main path)

Ten stages, each a **state** in the workflow engine with role‑/rule‑gated
transitions. **Standard actions** available across stages: *Confirm, Reject,
Return‑with‑comment, Edit, Assign, Comment, Sign.* Every action is audited.

| # | Stage | Owner(s) |
|---|---|---|
| 1 | Order Creation & Approval | Requester → Head → Finance → Higher Mgmt (+ PMO, Cybersecurity, Local‑Content gates) |
| 2 | Bid Document Preparation (كراسة) | Contracts & Procurement (Manager/Staff) |
| 3 | Pre‑Qualification | Qualification Committee + Etimad |
| 4 | Project Announcement | Contracts staff + Etimad |
| 5 | Technical Bid Opening | Bid Opening Committee |
| 6 | Technical Evaluation | Technical Committee → Bid Examination (MoF) |
| 7 | Financial Bid Opening | Bid Opening Committee |
| 8 | Financial Evaluation & Award | Contracts → Bid Examination Committee |
| 9 | Contract Drafting & Signature | Contracts → Legal → Higher Mgmt → Contractor |
| 10 | Project Commencement | Branches by project type (Supply / Maintenance) |

### Business rules embedded in the main path
- **BR‑01 (document split).** When the budget is set, if the project value **> 5M
  SAR**, the system splits the **technical** and **financial** documents into two;
  otherwise they are merged into one. **The threshold must be configurable** in the
  rules engine.
- **BR‑02 (commencement branch).** Commencement follows the **project type**.
  *Supply* projects take the direct commencement‑letter path. *Maintenance*
  projects add a **site‑handover minute** and **site‑handover committee** approval.

### Stage details, user stories & scenarios

#### Stage 1 — Order Creation & Approval (`FR-WF-001…009`)
**Steps:** Requester creates & submits the order (fields + brief + documents) →
Head of Requester confirms/rejects/edits → Finance Manager & Budget Head confirm
budget (and apply BR‑01) → optional **PMO**, **Cybersecurity**, **Local‑Content**
gates → Higher Management final approval → CDM begins order processing.

- *User story:* “As a **requester**, I create a project order with all fields and
  attachments and submit it, so the procurement journey can start.”
- *User story:* “As the **Budget Head**, when I set the budget I decide — by the 5M
  rule — whether technical and financial requirements are one document or two.”
- **Scenario (happy path):** Requester submits → Head confirms → Finance confirms
  budget (value 8.2M → BR‑01 splits docs) → PMO/Cyber/Local‑Content approve →
  Higher Mgmt approves → order moves to Stage 2.
- **Options / alternatives:** any approver may **Return‑with‑comment** (sends it
  back to the previous owner) or **Edit**; a **Reject** terminates the order with a
  reason; **Assign** delegates the next action.

#### Stage 2 — Bid Document Preparation / كراسة (`FR-WF-006…012` processing)
CDM creates the bid document (output: **PDF or Word**), may comment, return to the
end user, edit, or **assign to a staff member** (action permission then transfers).
- *User story:* “As the **CDM**, I assign the bid‑document preparation to a staff
  member while retaining oversight and the ability to act.”
- **Scenario:** CDM assigns to staff → staff drafts the كراسة, comments to CDM →
  CDM reviews → ready for pre‑qualification.

#### Stage 3 — Pre‑Qualification (`FR-WF-008…012`)
Qualification Committee chair reviews/assigns to the secretary and distributes to
members; once approved, the **secretary launches the pre‑qualification
announcement in Etimad** and the chair approves; members enter qualification
scores; the secretary consolidates (Excel/PDF report) and raises to the chair, who
raises to the Contracts Dept.
- *User story:* “As a **qualification committee member**, I score each company
  against the eligibility criteria and submit.”
- **Option:** pre‑qualification may be skipped for tender methods that don’t
  require it — a configurable rule.

#### Stage 4 — Project Announcement (`FR-WF-013…017`)
Contracts staff insert project details **from Etimad** and launch the public
announcement; the bid‑opening committee chair assigns the secretary and notifies
members.

#### Stage 5 — Technical Bid Opening (`FR-WF-013…017`)
Bid‑opening committee opens technical bids; members acknowledge the opening date;
the coordinator uploads the **signed opening minute** and the **technical offers
received from Etimad** and submits to the chair, who reviews and forwards to the
Technical Committee.
- *User story:* “As the **bid‑opening coordinator**, I upload the signed opening
  minute and the technical offers pulled from Etimad.”

#### Stage 6 — Technical Evaluation (`FR-WF-018…022`)
Technical Committee chair assigns secretary & members; members review offers, enter
scores, comment, and may **request information**; the secretary generates the
report; members sign; the chair approves & signs; the **Bid Examination Committee
(MoF)** confirms or returns the technical report.
- **Platform value‑add:** Tanfeeth evaluates whether items are on the **mandatory
  list**, the **local‑content** requirement, and whether the company is an **SME**
  (data to be supplied later).
- *User story (HITL):* “As a **technical evaluator**, I receive AI‑suggested
  proposal scores with explanations, but the committee’s score is the decision.”

#### Stage 7 — Financial Bid Opening (`FR-WF-023`)
The opening cycle repeats for **financial** bids (assign, acknowledge date, upload
signed minute + financial offers from Etimad).
- **Platform value‑add:** Tanfeeth **reviews bills of quantities (BOQ), checks
  prices, proposes lowest‑offer reports, and produces a ready comparison** of
  offers.

#### Stage 8 — Financial Evaluation & Award (`FR-WF-023…031`)
CDM assigns staff to review the financial offer → staff generate the **awarding
letter/report** → CDM reviews & initial‑signs → Bid Examination Committee members
sign → chair signs & approves → chair + authorized signatory sign the **letter of
intent** → **post‑qualification** by the Qualification Committee (if applicable) →
Budget Head confirms the **final budget commitment** for the award amount →
authorized owner approves the award → Incoming/Outgoing issues the **reference
number**.
- *User story:* “As the **Budget Head**, I confirm the final commitment of the
  award amount before the award is approved.”
- **Option:** the award may be **rejected** by the authorized owner with reasons,
  returning the file for re‑examination.

#### Stage 9 — Contract Drafting & Signature (`FR-WF-029…033`)
Two scenarios (BR‑driven):
- **Scenario A — signed in Etimad:** the contract is approved/signed in Etimad; the
  staff member **uploads the contract data (PDF) and reflects it in Tanfeeth.**
- **Scenario B — signed outside Etimad:** the staff member **creates the contract
  data from Tanfeeth‑approved drafts**; the manager reviews and confirms.

Then: Legal reviews and adds remarks → CDM confirms remarks → staff reflect legal
remarks → CDM initial‑signs → Budget Head confirms final commitment → contractor
reviews/approves the **milestones schedule** → Higher Management reviews/edits and
signs → Contractor (external) reviews/edits and signs.
- *User story:* “As the **contractor**, I review the milestones and the contract,
  request edits if needed, and sign electronically.”
- *Note:* an additional signing scenario is pending stakeholder discussion.
- *Built — approved contract templates & generated draft (`FR-WF-029`):* the entity
  keeps its **approved contract templates** («نماذج العقود المعتمدة», Entity
  settings → Business rules, `entity.manage`): Word `.docx` files with merge fields
  such as `{{contractor_name}}`, `{{contract_value}}`, `{{final_guarantee_number}}`,
  optionally restricted to a project type (supply / maintenance / works / services),
  one of them default; replaced files become a new version, archived ones leave the
  generator. In «إعداد العقد» step 1 the drafter **generates the draft from the
  template** — fields filled from the competition, awarded offer, final guarantee,
  booklet and entity profile; anything missing is printed as a highlighted
  «[غير متوفر: …]» gap, never left blank — or uploads a ready draft. Either way it
  becomes the next draft version and runs the same legal → financial → CDM reviews
  (HITL). Reviewers read the draft **inside the app** (Word laid out page by page with
  gaps marked, PDF inline) with download kept. In‑app editing / track changes is not
  built: edits are made in Word and uploaded as a new version.

#### Stage 10 — Project Commencement (`FR-WF-034…039`) — BR‑02
- **Supply projects:** Requester initiates the commencement request → CDM confirms
  → staff initiate the **commencement letter** → CDM signs → Incoming/Outgoing
  issues the reference number → letter emailed → contractor receives.
- **Maintenance projects:** add a **site‑handover report** initiated by staff, then
  reviewed/signed by the **site‑handover committee** (member then chair), a **cover
  letter**, reference number, and email to the contractor.

---

## 5. Exceptional paths (`FR-EX-001…013`)

Secondary flows beyond the main path.

### 5.1 Change orders / variation & cancellation (`FR-EX-001…006`)
Requester initiates a request to change contract terms (**value, duration,
terms**) → Head reviews & confirms → Higher Management approves/rejects/edits →
Contracts staff draft the **change‑order letter** (+ bid‑examination report if any),
initial‑sign → Bid Examination Committee (MoF) confirms/edits → Higher Mgmt +
committee members & chair sign → Correspondence issues reference number & date.
- *User story:* “As a **requester**, I request a variation to the contract value and
  track its approval through to the signed change‑order letter.”

### 5.2 Contract closeout (`FR-EX-007…009`)
Requester initiates the **preliminary acceptance certificate / site‑handover
report** → Contracts Dept initiates the certificate → contract/site‑handover
committee reviews, signs, and raises for approval → Higher Management approves or
rejects with comment.

### 5.3 Contractor evaluation (`FR-EX-010…011`)
Requester evaluates the contractor → Head reviews & confirms/edits → Higher
Management approves or rejects with comment. Feeds the supplier reliability index.

### 5.4 Subcontracting (`FR-EX-012…013`)
The main contractor assigns part of the contract works to a **subcontractor**; the
entity approves and tracks it. Statutory basis: **Article 71** of the Law and the
tender document's subcontracting clause; procedure **24** in the RGA manual.

**When it is declared:** the bidder submits the list of subcontractors **with the
offer** for approval (clause a), so anything declared in the offer is implicitly
approved on award; anything added after signature goes to the **manager of the
contract's supervising department** (then the deputy, then escalated to the parent
department), and the requester may never decide their own request (separation of
duties).

**Statutory caps:** subcontracted works must not exceed **30%** of the contract value
(clause d); from 30% and **below 50%** is allowed only with **prior approval from the
Expenditure Efficiency Authority** and assignment to **more than one subcontractor**
(clause j). The main contractor remains liable to the entity (clause f), and a
subcontractor may not sub-subcontract (clause g).

**Scope:** the works are identified as BOQ line items with a percentage each
(clause b); the sum allocated from one item across all subcontracts never exceeds 100%.

- **`FR-EX-012`** — register a subcontract (subcontractor from the contractor registry,
  allocated BOQ items with percentages, value, dates, licence, classification, contract
  file) with automatic statutory-limit checks.
- **`FR-EX-013`** — end a subcontract through a reasoned request approved by the
  department manager; the subcontractor does not leave until the exit is approved.

### 5.5 Statutory procedures — inquiries → contract, and cancellation (`FR-SP-001…013`)
Added October 2026 to close the gaps between the main path and the Government Tenders
and Procurement Law (GTPL) and its Implementing Regulation. Article ids refer to
the verified index in `backend/src/modules/training/domain/regulation-references.ts`
(`law-n` = Law article, `reg-n` = Regulation article). Etimad remains the source of
truth (R‑08): Tanfeeth **records** what is done on Etimad (reference, date, status)
and does not pretend to integrate.

**Before offers are submitted — bidder inquiries (`reg-8` e, f)**
- **`FR-SP-001`** — inquiry cycle: receive & register (portal or manual) → classify
  (technical / financial / contractual / administrative) → assign to a specialist →
  draft answer → review (answers the question, states the obligation, consistent with
  the documents and earlier answers) → approve (approver ≠ answerer) → publish to **all**
  bidders. Inquiries after the inquiries deadline need an override reason; answers
  past their due date are flagged; unpublished inquiries block the opening session
  (override with reason).
- **`FR-SP-002`** — clarification ≠ change: an approved answer that changes the
  requirements must be linked to a recorded **addendum** (what changed, which document
  version) and may extend the submission deadline (new date + reason), which moves the
  timeline.

**Offers (`law-39`, `reg-67`, `reg-68`, `law-47`, `reg-83`)**
- **`FR-SP-003`** — bid validity: 90 days from the opening date; an extension of up to
  90 days is requested from all bidders with the committee's reasons; each bidder agrees
  (and extends the bid guarantee) within two weeks or is treated as declining.
- **`FR-SP-004`** — offer withdrawal: before the submission deadline the bid guarantee
  is returned; during the validity period after opening it is not. Withdrawn offers
  leave ranking and award.
- **`FR-SP-005`** — negotiation: when the best price is clearly above market or above
  the approved budget, the committee sets a target amount and negotiates in rank order;
  the award goes to the first bidder who reaches it; if nobody does, the committee
  recommends cancellation to the authority.

**Award → contract (`law-53`, `reg-87`, `law-86`, `law-87`, `reg-153`, `law-61`, `reg-88`)**
- **`FR-SP-006`** — award notices to the winner and to the other bidders as official
  correspondence with a reference number (R‑09); the notice date starts the standstill
  and the final-guarantee clock.
- **`FR-SP-007`** — standstill (5–10 working days) and grievances: register, decide
  within 15 working days (silence = deemed rejected), escalation to the committee with
  the grievance guarantee. **Accepting a grievance requires a corrective action**: return
  to evaluation, revise the award, or — if the violation cannot be corrected —
  recommend cancellation. Award confirmation stays blocked until it is done.
- **`FR-SP-008`** — final guarantee: 5% of the contract value within 15 working days of
  the award notice, extendable once by an equal period; not required at or below
  100,000 SAR; any other exemption needs a written basis and a second approver; the
  amount is checked and verified by a different user; signing is blocked until the
  guarantee is verified or exempt.
- **`FR-SP-009`** — contract draft reviews before signing, in order: draft → legal review
  → financial controller (commitment and reference) → CDM confirmation; returns carry a
  mandatory reason and land with the drafter.
- **`FR-SP-010`** — signing per a configurable policy (required parties and order per
  scenario) and, in the Etimad scenario, the **Etimad contract registration** (contract
  number, date, status) recorded before the contract is concluded.
- **`FR-SP-011`** — failure to provide the guarantee or to sign: a signing date, a
  warning, and after 15 days without signing the contracting is ended and the final
  guarantee confiscated; the award moves to the next eligible bidder (back through
  notice and standstill), or, if none remains, cancellation is recommended.

**Cancellation (`law-51`, `law-52`, `reg-86`, `reg-83`)**
- **`FR-SP-012`** — cancelling a competition is a gated request: a **statutory ground** (a
  fixed list) + justification are required, and the authority approves (requester ≠
  approver). The grounds are: fundamental document errors that cannot be corrected,
  a procedure violation that cannot be corrected, indications of fraud/corruption/
  collusion, all offers non-compliant (excluded), all offers withdrawn, offers expired
  without award or extension, need ceased, public interest, price too high after
  negotiation, an uncorrectable violation after an accepted grievance, and the winner
  failing to sign with no other acceptable offer. The platform detects the grounds the
  data already proves (e.g. all offers excluded) and suggests them. The bidders'
  cancellation notice is recorded with a reference number, and whether document costs
  and bid guarantees are refunded (`law-52`, `reg-86`) is shown.

**Knowledge**
- **`FR-SP-013`** — procurement glossary: a searchable list of procurement terms in
  plain Arabic, linked to the articles that govern them; the assistant answers «what
  does … mean» from it (`lookup_term`), not from guesswork.

**Communications — bidder inquiries and entity requests (`FR-SP-014…018`, design in
[`COMMUNICATIONS-MODULE.md`](COMMUNICATIONS-MODULE.md))**
- **`FR-SP-014`** — «اعتماد الطرح» with actual dates: when the project goes live on
  Etimad the procurement officer records the Etimad reference number, the actual
  bidding duration (days) and the actual offers-opening date/time (and the publish day).
  They replace the proposed dates in the tender document (the countdown, inquiry
  deadlines and reminders follow), the proposed values are kept for comparison, and the
  requesting/supervising departments are notified that their project is live.
- **`FR-SP-015`** — Etimad inquiry sync through the extension: the extension reads the
  tender's inquiries page (Etimad's own inquiry number per row) and sends the rows; the
  server de-duplicates by that number, or by a deterministic fingerprint when absent
  (normalized text + asked day + bidder + ordinal), so pulling repeatedly only adds new
  inquiries. Replies Etimad shows as «معتمد» are recorded as published (R-08).
- **`FR-SP-016`** — routing and answering: new inquiries are assigned to the project's
  supervising (else requesting) department, whose head gets one notice per sync; the
  department answers in «مركز المراسلات» (sees only its own); identical questions are
  linked and answered once; review/approval stays FR-SP-001 (approver ≠ answerer). The
  extension writes approved answers into Etimad's reply boxes and never submits — a
  person submits, and the next sync marks the inquiry published, or flags a mismatch.
- **`FR-SP-017`** — entity clarification requests (after bid opening): a technical
  committee member raises a request on one or more offers (technical clarification,
  abnormally-low-price justification, re-pricing, workshop, site visit, other); the bid
  examination committee consolidates and approves (approver ≠ raiser); an official letter
  with a reference number (R-09) is emailed to each contractor. Price reduction and bid
  validity extension stay on Etimad (FR-SP-003/005). The estimated value never appears in
  a letter ([estimated-value seal]).
- **`FR-SP-018`** — contractor replies by email are captured from the entity's own
  mailbox (KSA-resident, R-10), matched to the request by thread token / In-Reply-To /
  reference number, flagged when the sender is not the addressed contractor, and shown
  on the request and the offer's evaluation page; unmatched mail goes to a triage list.

**Offer intake from Etimad (`FR-SP-019`, stage 5 «العروض المسحوبة من اعتماد», FR-WF-013…017)**
- **`FR-SP-019`** — pulling bids from Etimad through the extension: on «تقرير الموردين»
  (or any bidder's «ملفات العرض») the opening-committee member opens the extension's
  «العروض» tab; it reads the report (every page) and each offer's files with the user's own
  Etimad session, and the server previews per bidder: registered here or new, and which
  files go into which envelope. One click then creates each missing offer (source «اعتماد»,
  matched by unified number — a name only matches an existing offer that has none — through
  the same add-offer path, barred-list guard included; Etimad's SME flag carried to new
  offers) and streams each file from Etimad straight into the offer's upload route (no disk,
  no manual upload; archives unpacked and read as usual). The envelope comes from Etimad's
  attachment type and the BR-01 gate decides: a combined file above the threshold, or a type
  that names no envelope on a split competition, is refused with its reason, never guessed.
  Re-pulling skips what is already attached (by name, sealed financial files included) and
  completes what failed. Withdrawn offers are not pulled. The server never holds the Etimad
  session — Etimad only serves files to the signed-in committee member — and the extension
  clicks nothing on Etimad (`competitions.committee`).

---

## 6. Platform modules & features

### 6.1 General features (`FR-FT-001…028`)
- **Access & references:** Etimad hyperlink, laws & regulations, **Scope‑of‑Work
  library**, framework agreements, **language switch (AR/EN)**.
- **Projects & tracking:** projects dashboard, new/upcoming (draft) projects,
  pending requests on contracts, **document status center**, project files (by
  stage), timeline tab.
- **Finance & guarantees:** **payment plan** (against MoF budget availability),
  **bank guarantees** with AI‑assisted tracking & renewal (with Monafasat AI),
  financial‑controller documents.
- **Correspondence & collaboration:** internal **messaging** with official
  number/date issuance for external correspondence, referral/handover with
  approval, team members (calls/chat/files/notes/Q&A), **committees tab** (a
  dashboard per committee the user belongs to).
- **Productivity & tasks:** productivity tab (deadlines + efficiency rate per
  member), notification center, **task center** (reminders + AI acting on the
  user’s behalf), user performance (score out of 100), staff knowledge testing.
- **Presentations & reports:** per‑project presentations (infographic or
  professional), **executive summary**, **report generator**, contractors center.

### 6.2 Contractor screen (`FR-CT-001…005`)
Contractor dashboard (project details, timeline, performance), contract section
(sign/review/download/share), request initiation (extension, value change),
updates window (record/write + images/video), meetings tab (with minutes,
recording, summary).

### 6.3 Contract Dept Manager screen (`FR-CM-001…010`)
Department performance vs higher‑management objectives, contracts summary
(active / nearing expiry with **color‑coded alerts** / pending / completed),
contracts repository (advanced search & filter), **lifecycle tracker** (visual
timeline), new contract from **dynamic templates + clause library** (templates
built — see Stage 9 «approved contract templates»; clause library not yet), configurable
**multi‑step approval flow** (delegate/escalate), **amendments with version control
& diff**, renewal/termination automation, collaboration & audit trail,
**reports & compliance** dashboard (highlights contracts missing mandatory clauses;
export Excel/PDF/CSV).

### 6.4 Higher Management module (`FR-HM-001…010`)
Strategic dashboard (competitions, ongoing projects, financial commitments,
supplier performance, compliance), customizable KPIs, department scorecards,
compliance dashboard, **supplier reliability index**, decision‑support (predictive
analytics, scenario planning, award‑recommendation summaries), financial oversight
(allocated / committed / remaining budgets, spend analysis, ROI), approval &
escalation management, **risk heatmap**, strategic planning (policy compliance,
sustainability & local‑content indicators).

#### 6.4.1 KPIs & scorecards (`FR-HM-011…020`) — built
Delivers the "customizable KPIs" and "department scorecards" above, on three levels: **entity**, **department**, **employee**.
- `FR-HM-011` **KPI definition**: name, description, unit, direction (higher/lower is better), a **formula** over letter variables (A…H) parsed safely (four operations, brackets, min/max/abs/round — never code execution), a **target** with per-period overrides, optional baseline, **frequency** (monthly/quarterly/semi-annual/annual), start/end, entry window, weight, green (100%) and amber (80%) thresholds. Ready templates.
- `FR-HM-012` **Variable sources**: entered each period, **computed from the platform** (17 metrics across tasks, projects, annual plan and contracts, registered by each module in a shared metric registry), or **rolled up from linked KPIs** (sum/avg/min/max of their actuals or achievements). No metric exposes the sealed estimated value.
- `FR-HM-013` **Cascade**: an employee KPI links up to its department's (or an ancestor's) KPI, a department KPI to a higher department's or an entity KPI — links only go up, so no cycles.
- `FR-HM-014` **Readings**: after a period closes the **reporter** enters manual values (the rest are computed at save time), the **owner** (else department manager, deputy, then ancestors) verifies, returns with a reason (10+ chars) or reopens a verified one with a reason. Readings keep their values and period target. Platform-only KPIs are snapshotted after the entry window. System tasks for entry and verification (R-01/02).
- `FR-HM-015` **Lock**: after the first reading the formula, variables, frequency, start, placement, unit and direction are locked — archive and create a new KPI; only a KPI with no readings or links can be deleted.
- `FR-HM-016` **Visibility & permissions** (R-04): an employee sees only their own KPIs, never a colleague's; a department manager/deputy manages their department, its sub-departments and its employees' KPIs **by their seat in the department register** (CDM-style); department KPIs can be shared with the department or the entity, entity KPIs with department managers or everyone; `kpis.read` sees all, `kpis.manage` manages all incl. entity KPIs. What a reader can't see answers "not found".
- `FR-HM-017` **Separation of duties**: nobody sets their own KPI, verifies a reading they entered, or verifies a reading of a KPI they are the subject of.
- `FR-HM-018` **Scorecards & reports**: yearly scorecard for an employee (self, manager chain), a department (with its people and sub-departments) and the entity (department ranking — `kpis.read` only); KPI score = average of measured periods capped at 100%, card score = weighted average with coverage; **PDF and Excel** export.
- `FR-HM-019` **Formula assistant** (section 2 of the KPI form, under HITL — R-03): describe the measure in your own words and it proposes the whole KPI — variables and sources, formula, unit and direction, target, frequency, start/end dates and entry window — and refines it on follow-ups; it knows every platform metric, template and lifecycle duration; proposals are vetted with the save rules and applied only by the user. Plus a visual formula builder: math rendering, Arabic reading, keypad, recipes, live checks and a sample-number test against the target.
- `FR-HM-020` **Duration between two events**: a user-built variable source — days between two lifecycle events of a contract (published, envelopes opened, award report, letter of award, signed, commencement letter, commenced, start, planned end, preliminary/final acceptance) or a project (created → contracted), with average/median/max/min/count/count and % done within N days/over N, over the records that reached the second event in the period. E.g. "contract signing speed after award", "commencement speed after signing".
- `FR-HM-021` **"My department" — the department manager's page**: every department manager and deputy (and whoever sits above them in the tree) runs their department and its branches from one page, **by their seat in the department register**, not by a permission key (R-04): the **team** with each person's load (open and overdue tasks, workflow tasks included) and KPI score; the **team's tasks**, overdue first, filtered by picking a person in the same list; **assigning a task** to people on the department's team only (delivered to the employee's Tasks with a notification); and the **department's work by its type**: the contracts department (CDM) sees **every contract of the entity** (live, ending within 60 days, past end date, suspended), procurement sees **every project in flight**, and a requesting or other department sees **its plan lines** (those awaiting the manager's decision first), **the projects it requested or supervises**, and **the contracts it supervises**. The page opens with **today's brief**: one sentence on what waits for the manager (items routed to them, plan lines awaiting their approval, contracts ending within 60 days, the team's overdue tasks), then an **"Awaiting your action"** panel with the manager's own items, kept apart from the team's tasks; **each section's counts are its filter** (pressing "ending within 60 days" shows those contracts alone), and contracts list what ends soon first, then suspended, then past-end newest first; a branch's head reads "branch manager", not "department manager". `departments.read` gives a read-only view without tasks or assignment. An employee cannot open their department's page.
- `FR-HM-022` **The manager seat comes from the member list**: a department's manager and deputy are members of it in those roles. Naming a manager on the department form goes through the same membership (someone in another department is refused, naming it), joining a department frees any old seat elsewhere, and leftover seats the membership does not back are shown on the department and the register with "move/add" or "free the seat". A department with members cannot be archived, and one anybody ever joined cannot be deleted.
- `FR-HM-027` **Department grants — creating a project is given by the department, never by a role**: a project is created from inside a department; a person in no department cannot create one. `competitions.create` is not conferred by any role: the department's manager or deputy opens and closes it for a named member (grant «creates projects», carrying what the request's owner needs), and may open «follows all the department's projects». The manager and deputy hold every grant by seat. Only the procurement manager names who in procurement holds the project when approving; other approvers only approve. The «Structure and grants» screen shows the entity as a tree, each person by job title with their grants, the core departments (procurement, contracts, finance, PMO, cybersecurity) with what is missing, and active people in no department. The UI names a department by its own name, never «the requesting department».
- `FR-HM-028` **Departments by entity kind (client guide, 10 Nov 2026)**: the entity's kind (ministry, regulator, municipality, university, hospital, fund, national centre, emirate, government company) is stored in the entity profile. «Start from a ready structure» offers the shared departments plus the kind's own, each with its mission, as a checklist — only what is ticked is created, and what exists by name is skipped. A department has a level (agency, general directorate, directorate, section, unit) that names its head, a one-line mission, and may do more than one job (e.g. procurement **and** contracts merged in one department): it then answers for each job in approval routing, «My department», project distribution and the core-departments check.
- `FR-HM-029` **The project request as its owner's task**: creating a request opens a system task for its creator with its three steps (what is needed — the only blocking one; what they know of place, dates, items and scope; hand-off to procurement). It completes on hand-off and records what was done. The project stepper rings in amber (red when overdue) every stage holding an unfinished task of the viewer, and names who the current stage waits on. The way of preparing the request is the first step of the request page and can be changed later without losing what was entered.
- `FR-HM-030` **My mailbox**: an employee links their work mailbox and reads and sends from it inside the platform, laid out as a mail client (mailboxes, message list with previews, reading pane). The provider is detected from the entity domain (MX records: Hostinger, Google Workspace, Microsoft 365, Zoho, Titan, or a typed IMAP/SMTP server), so only the mailbox password is left; the server signs in before saving. The password is stored encrypted and never returned; messages are read live from the mail server and not stored in the platform (R-10). Send, reply and forward go out through the employee's own account (cc/bcc, attachments, drafts) with a designed signature rendered by the server (four layouts, accent, image). Each message carries a rule-based "about" category (Etimad, inquiries, offers, contracts, finance, committees, approvals, suspected spam); suspicion is a warning, never an automatic move. Summaries and writing help come from the AI layer and are reviewed by the employee (R-03). HTML mail is shown in a script-less sandboxed frame with remote images blocked until asked. Each employee sees only their own mailbox. An employee may link several mailboxes (up to five) from different providers and switch between them from the mail menu; each keeps its own signature and password.

---

## 7. AI layer (`FR-AI-001…018`) — under mandatory HITL

A cross‑cutting layer (in collaboration with **Monafasat AI**). **Binding control —
HITL:** no AI recommendation or decision with **financial, contractual, or
regulatory** impact is acted upon without **explicit human review and approval**,
and the system must provide **explainability** for every automated recommendation.

- **Tender automation & evaluation:** draft tender documents from templates + prior
  context; NLP scoring of technical proposals + ML estimation of price
  competitiveness; auto‑qualification (eligibility checks); **award recommendation**
  with explainable justifications.
- **Contract & supplier management:** draft/renew contracts from approved templates;
  continuous **compliance enforcement** (clause scanning + deviation alerts);
  supplier performance monitoring; supplier matching to new competitions.
- **Risk & fraud:** risk prediction with mitigation; financial‑anomaly fraud
  detection; **bid‑collusion** detection (timing/pricing similarity); **conflict‑of‑
  interest** alerts (supplier ↔ internal‑stakeholder relationships).
- **Knowledge & assistant:** generative hub / chatbot for internal rules and the
  government tenders & procurement law; per‑contract analysis & summary; smart
  document summarization & contextual search; voice assistant.
- **Training Center (`FR-AI-017`):** an AI‑driven *autopilot* that teaches the
  platform on the platform itself — a lesson is a data script (no user input) the
  engine plays against the real UI (navigate, type, pick, click, wait for Smart
  Fill), narrated by a trainer voice (LLM‑written Riyadh‑dialect script →
  ElevenLabs TTS, cached). **Ask the trainer** answers free‑text questions about
  the platform, or jumps to the exact lesson step, streaming its reasoning and
  reply. Lessons: tender a competition, register a contract, announce the annual
  plan. Before a lesson starts the server *prepares* its prerequisites (a plan
  line to tender from, a contractor, a supervising department, a free plan
  year): existing records are preferred and only missing ones are created,
  tagged “(تدريب)”, so a lesson never stalls on an empty organization. Every step
  is tied to its **legal basis** in the Government Tenders and Procurement Law and
  its Implementing Regulations (edition 04, April 2024): article number, page in
  the document and the article text are spoken in the narration, shown in the
  autopilot dock and cited under Ask‑the‑trainer answers (the AI may cite only
  articles from the curated catalog). Training records are deletable per type;
  lessons never press an approval action (HITL preserved).

- **Booklet decisions and reviewers (`FR-AI-018`):** smart fill writes the booklet,
  then **two reviewers read it in parallel**. The **files reviewer** checks the
  draft against the project's files (wrong, missing, contradictory, unprintable).
  The **entity‑decisions reviewer** checks it against the entity's own decisions:
  the active *booklet controls* for its type and the *smart‑fill instructions*.
  Every note names its reviewer, and a decision note names the decision it cites
  (number, title, must/should). The server proves each note before it is shown: a
  decision note must cite a decision that was sent and quote the draft or the
  decision. The writer reads the same controls and instructions when it writes and
  when it fixes. One page, **«قرارات الكراسة ومراجعوها»** (entity settings → work
  rules), shows each expert's job, what it checks, what it never does, what counts
  as proof, and the decisions it reads now. These lines are the model's
  instructions word for word (single source `booklet-experts.ts`). Instructions are
  added and removed there (`smartfill.manage`); controls and the clause library
  keep their own pages. Nothing is saved without the owner (R‑03).
- **Booklet quality reviewer (`FR-AI-019`):** a third reviewer reads the draft
  against **built‑in quality rules** taken from the Implementing Regulation and
  the EXPRO booklet guides, whatever the files and the entity's decisions say.
  There are 16 rules (Q1–Q16), each with its source (article or guide page) and a
  must/should level. **The server computes the numeric rules** with no AI and in
  every round: the main evaluation weights add up to 100; each criterion's
  sub‑weights add up to its weight; sub‑weights fall within 5–25% (should);
  technical and financial add up to 100; every deliverable has a name and a
  description; every team role has a qualification and years of experience; every
  BoQ item has a unit and a numeric quantity (Art. 28/5); and training is written
  into the scope when the contract includes it. **The AI reads the wording rules**:
  - no brand, trade name or origin without «أو ما يعادلها» (Art. 28/1‑2‑4);
  - no condition that excludes the national product (Art. 28/3);
  - no open‑ended work («حسب الحاجة»، «حسبما تطلبه الجهة»، «العدد الكافي»);
  - acceptance of deliverables;
  - scope with context and phases;
  - durations for phased programmes;
  - objective evaluation criteria;
  - no restriction to bidders based in one city.

  The server proves each note: the rule must cover that field, the quote must be
  in that field's text, and the quote must contain what the rule is about (a brand
  token that is not a standard, a vague phrase, a location or origin condition,
  the word "phase"). Notes on text copied from the project's files, on the BoQ,
  and on phase durations go to the owner, not the writer. Statutory texts
  (penalties, guarantees) are outside every rule. The rules are listed on
  «قرارات الكراسة ومراجعوها»; the writer also reads them when it writes and fixes.
  **Quality score:** every check gives a percent on the rules that concern the
  booklet. Must rules weigh 2 and should rules 1. A rule passes if no proven note
  is on it, fails if one is or if its essential field is empty (the scope), and
  is left out if it does not concern this booklet (no BoQ, no training). An AI
  rule that was not read is left out too, and the score says it covers the
  computed rules alone. Grades: ≥90 excellent, ≥75 good, ≥50 needs work,
  otherwise weak. The smart‑fill dialogue shows the score from the first reading
  to the last. The wizard's **«جودة الكراسة»** button checks any booklet as it is
  in the form, written by smart fill or by hand (`POST
  /competitions/:id/booklet-quality`, `competitions.read`). It lists what fails
  with its rule, source and quote, and links to the field. Nothing is changed.

---

## 8. Vision 2030 & localization (`FR-V30-001…010`)

Localization dashboard (priority to local industries, SMEs, Saudi products),
supplier localization compliance (Nitaqat/Saudization, local materials), **Zakat &
VAT** automation, supplier localization index, regulatory non‑compliance alerts,
**mega‑project risk analysis** (e.g. NEOM, Red Sea, Diriyah Gate), budget‑to‑2030
alignment, government‑platform sync, **Arabic NLP**, and blockchain transparency
(future phase).

---

## 9. External integrations (`INT-01…09`)

| ID | System | Purpose | Criticality |
|---|---|---|---|
| INT‑01 | **Etimad** | Publish competitions, financial approval, receive offers, payment tracking. | Critical |
| INT‑02 | **Nafath** | National digital identity & authentication. | Critical |
| INT‑03 | **Ministry of Finance** | Budget, bid examination, payment plans. | Critical |
| INT‑04 | **GOSI** | Supplier compliance verification. | High |
| INT‑05 | **MISA** (Investment) | International suppliers per investment policy. | Medium |
| INT‑06 | **E‑Signature** | Digital contract signing (DocuSign / Adobe Sign). | High |
| INT‑07 | **ERP / CRM** | Contract sync & supplier data. | Medium |
| INT‑08 | **WhatsApp BSP** | HSM template notifications with opt‑in/out. | Medium |
| INT‑09 | **Monafasat AI** | Bank guarantees, generative AI, analytics. | High |

---

## 10. Non‑functional requirements (`NFR-01…08`)

- **Security** — encryption at‑rest/in‑transit, strict RBAC, full audit logs,
  - **Sign-in (ECC-2:2024, 2-2-3-2 and 2-15-3-5)** — two-step verification with an authenticator-app code: optional per employee from the account menu, and enforced for every account by the deployment setting `MFA_REQUIRED`, in which case it is set up at the first sign-in before any session exists. An account locks for fifteen minutes after five failed attempts; a user admin can reset the sign-in of someone who lost their phone.
  NCA/CST compliance.
- **Data residency** — hosted **inside Saudi Arabia**, government‑compliant data
  residency.
- **Performance** — acceptable response under expected load; horizontal scaling.
- **Availability** — high availability + business continuity & disaster recovery.
- **Tenancy** — **single entity per deployment**; each government entity runs its own isolated stack (no multi‑tenancy).
- **Localization** — full Arabic (RTL) + English, Hijri + Gregorian calendars, SAR.
- **Auditability** — comprehensive audit log per action (actor, time, before/after).
- **Accessibility** — accessible & responsive across devices.

---

## 11. Annual plan — announcement & submission cycle (`FR-PL-001…014`) — new in 2.0

The annual procurement plan is not built centrally; it runs on an
**announce → department submissions → department‑manager approval → review →
final approval** cycle, with a server‑enforced submission window.

### 11‑1 Roles (seeded by default)

| Role | Key | Sole capability |
|---|---|---|
| Plan Announcer (procurement dept) | `planning.announce` | Name the plan, set the submission window, announce it. |
| Department Plan Coordinator (dept employee) | `planning.submit` | Add & submit their own department’s items while the window is open. |
| Department Plan Approver (dept manager) | `planning.approve_department` | Approve/reject their department’s submitted items. |
| Plan Reviewer (budget / preparation team) | `planning.review` | Review the plan after the window closes. |
| Plan Approver | `planning.approve` | Final approval after review. |

### 11‑2 Cycle & requirements

- **`FR-PL-001` Announce** — the announcer creates + announces in one step: year,
  title, window open time, window close time (draft → announced). Window times
  are editable only before the window opens.
- **`FR-PL-002` Year constraint** — plans may target the **current year up to
  five years ahead only**; never a past year (R‑18).
- **`FR-PL-003` Server‑time window** — the window state (scheduled/open/closed)
  is **derived from server time on every request** — never stored, no scheduler;
  opening and closing take effect exactly at the boundary (R‑18).
- **`FR-PL-004` Announcement broadcast** — announcing delivers an **in‑app
  notification + email** to every active user with the plan name and window
  times (via the notifications module).
- **`FR-PL-005` Department submissions** — during the window a department
  employee adds items **for their own department exclusively** (the department
  is inferred from membership, never chosen); items start as drafts.
- **`FR-PL-006` Item lifecycle** — draft → submitted → dept‑approved / rejected
  (reason mandatory); rejected items can be edited and resubmitted; only
  draft/rejected items are editable or deletable, by their submitter only.
- **`FR-PL-007` Department‑manager decision** — the manager registered in the
  department register decides on **their own department’s items only**;
  deciding stays available while the plan is announced (including after the
  window closes, before review).
- **`FR-PL-008` Operational separation of duties** — a manager never decides an
  item **they submitted themselves**, even when holding both keys.
- **`FR-PL-009` Visibility** — all departments’ items are **visible** to any
  `planning.read` holder (product decision: mutual visibility is legitimate);
  only actions are restricted by ownership and stewardship.
- **`FR-PL-010` Review** — reviewing (announced → reviewed) is available **only
  after the window closes**, to the budget/preparation team.
- **`FR-PL-011` Final approval** — an announced plan is approvable **only after
  review** (reviewed → approved); activation and closing follow as in 1.0.
  Non‑announced plans keep the 1.0 path (draft → approved) for backward
  compatibility.
- **`FR-PL-012` Window guards every submission operation** — create/edit/delete/
  submit outside the window are refused with a clear Arabic message.
- **`FR-PL-013` Real‑time UI** — a live countdown to open/close flips the screen
  state at the boundaries, driven by the server‑derived state, not the browser
  clock.
- **`FR-PL-014` Notifications module** — in‑app notifications (bell with unread
  badge, mark‑read single/all) + email via SMTP when configured (log‑only in
  development); any producer publishes through the `NOTIFICATION_INBOX` port.

### 11‑3 State map

```
draft ──announce──▶ announced ──(window: scheduled → open → closed)──▶ reviewed ──▶ approved ──▶ active ──▶ closed
                        │
                        └─ department items: draft → submitted → dept_approved / rejected (↺ resubmit)
```

---

## 12. Glossary

| Term | Meaning |
|---|---|
| Etimad (اعتماد) | National unified government procurement platform (MoF). |
| Nafath (نفاذ) | National digital‑identity authentication platform. |
| Kraasa (كراسة) | The bid document / RFP booklet of conditions & specifications. |
| Competition (منافسة) | A government tender. |
| BRD / FRD | Business / Functional Requirements Document. |
| RBAC | Role‑Based Access Control. |
| CDM | Contract Dept Manager (default permanent access). |
| MoF | Ministry of Finance / Bid Examination Committee. |
| HITL | Human‑in‑the‑loop — mandatory human oversight of impactful AI output. |
| BOQ | Bill of Quantities. |
| Letter of Intent | The pre‑contract intent letter signed after award. |

---

## 13. Requirement modules & traceability

| Module prefix | Source | Description |
|---|---|---|
| `FR-WF-001…039` | Sheet 1 — Project Journey | Competition lifecycle (main path). |
| `FR-EX-001…013` | Sheet 2 — Other Project Cases | Change orders, closeout, contractor evaluation, subcontracting. |
| `FR-FT / CT / CM` | Sheet 3 — Other Required Features | General modules, contractor & CDM screens. |
| `FR-HM-001…010` | Sheet 3 — Higher Management | Strategic/executive module. |
| `FR-AI-001…016` | Sheet 4 — AI Upgrade | AI & automation layer. |
| `FR-AI-017` | Tanfeeth addition (Sept 2026) | Training Center: autopilot lessons + Ask‑the‑trainer + trainer voice. |
| `FR-AI-018` | Tanfeeth addition (Dec 2026) | Booklet decisions and reviewers: files reviewer + entity‑decisions reviewer, each note tied to its reviewer and decision; one page listing every expert's charter and the decisions it reads. |
| `FR-AI-019` | Tanfeeth addition (Dec 2026) | Booklet quality reviewer: 16 built‑in rules from Art. 28 and the EXPRO guides, numeric ones computed by the server, wording ones read by the AI and proved by the server; each note cites its rule and source. |
| `FR-V30-001…010` | Vision 2030 | Localization & Vision 2030. |
| `FR-PL-001…014` | v2.0 — product decisions (August 2026) | Annual plan: announcement, window, department submissions, review, approval + notifications. |
| `FR-SP-001…013` | GTPL & Implementing Regulation (October 2026) | Statutory procedures: inquiries & addenda, bid validity, withdrawal, negotiation, award notices, standstill & grievances, final guarantee, contract reviews, Etimad registration, failure to sign, cancellation grounds, glossary. |
| `FR-SP-014…018` | Client brief (October 2026) | Communications: publishing actuals, Etimad inquiry sync via the extension, department routing & answering, entity clarification requests by email, inbound reply capture. |
| `FR-SP-019` | Client brief (October 2026) | Offer intake: pulling bids and their files from Etimad into «استلام العروض» through the extension. |
| `FR-LAW-001…066` | Government Tenders & Procurement Law 1448H + comparison guide (EXP-AN0-MN-000089) | Dual legal regime: a law version per competition and contract set by the tender date and the transition provisions, activation counted from gazette publication, a rule registry with second-person-verified regulation values, a reviewable backfill for legacy records, and the 1448 rules across preparation, award and execution. Item-by-item traceability in [`LAW-1448-IMPLEMENTATION.md`](LAW-1448-IMPLEMENTATION.md). |

## 14. Governing law: 1440 and 1448 side by side (`FR-LAW-001…066`)

- **Each record carries its version.** A competition follows the version it was tendered under, and its contract inherits it. 1440 and its regulation govern what was tendered before 1448 takes effect, until completion. 1448 governs what was tendered after. **A record's creation date never decides this.**
- **Effective from publication.** The law takes effect 120 days after its publication in the Official Gazette. An administrator records the publication and effective dates with evidence, and another user verifies them. Anything tendered after the earliest possible effective day (2026-12-08) before that is recorded stays "version undetermined", and its version-dependent actions are blocked.
- **Regulation values are never guessed.** A rule that 1448 leaves to its new regulation is never filled with 1440's value.
- **The 1448 implementing regulation is adopted (`FR-LAW-068`).** MoF decision No. 443 dated 1448/06/12H approved it; it was published in Umm Al-Qura on 1448/06/23H (2026-12-03) and applies from the law's effective date (reg Art. 180). All 180 articles are in the verified index in full (`reg1448-N`, with the page of the approved PDF), searchable by the platform assistant, and chips read «المادة N من اللائحة التنفيذية للنظام الجديد». Every rule the law left to the regulation now carries the regulation's value and article, and no 1448 rule is left pending: reserve 10% and estimate valid one year (Art. 32); unified procurement review for every new-asset construction project and otherwise from SAR 25 million, 15 working days for review and for an exception, silence = approval (Arts. 4–5); technical/financial split from SAR 5 million (Art. 73); negotiation reply 5–10 working days (Art. 95); four standstill exemptions (Art. 99/4); MoF review of all contracts and framework purchase orders (Art. 106); subcontracting ceiling 50% inclusive, no approval band (Art. 142/4); cure period before termination 30 working days for construction and 10 otherwise (Art. 161); prequalification cases (Art. 66); bid validity extension reply within two weeks (Art. 80). The tender wizard asks whether the project is construction for a new asset (Art. 4/1). The manuals alignment (`FR-LAW-067`) writes these figures with their articles («بنص اللائحة»), and a separate qualification committee is now an explicit, required merge (Art. 71). The regulation's other deadlines (signing 30/35 working days, payment claims, suspension, extension, receipt, termination for public interest, results publication, committee formation and remuneration) are answered from its text and are listed as next work in `LAW-1448-IMPLEMENTATION.md`.
- **Legacy records.** A preview writes nothing. A commit fixes only what the transition provisions decide. The rest go through a documented classification request (version, reason, evidence) that another user decides.
- **UI.** «إعدادات الجهة ← النظام الحاكم», a version badge on competitions and contracts, and every citation names its version ("نظام 1448 م50").
- **Alignment with 1448 (`FR-LAW-066`).** «إعدادات الجهة ← المواءمة مع نظام 1448» reads the entity's setup as it is and proposes what to change for the new law. Each proposal cites its articles from the verified index and says how strong the basis is ("explicit text" or "completed by the regulation"):
  - **Qualification committee** (1440 regulation Art. 20): move its members into the opening & examination committee, because 1448 names no other committee for the offer stages (Art. 43/1) and leaves qualification to the regulation (Art. 19/2). Recommended, not required, and to be revisited if the regulation creates a separate qualification committee.
  - **Separate opening committee:** merge it into the opening & examination committee (Art. 43; 1440 Arts. 43–44 merged into it).
  - **Technical evaluation committee:** stays, as the specialists whose opinion the minute summarises (Art. 43/1). Informational.
  - **A committee seat combined with award authority** (Art. 43/6): the entity head, an award delegate or an award-permission holder sitting on the opening & examination committee.
  - **Entity head not named, award approvers without a delegation** (Arts. 1, 51), **effective date not verified** (Art. 101): done on the governing-law page.
  - **Moving members:** the proposal names each member, their destination seat, and why a seat changed. The user can change seats and the receiving committee in a dialog that re-plans every change with the committees module's own rules (named seats, no combined offices, quorum). Running it is one transaction with the formation decision number and date: the old committee's seats end and it is archived with its minutes, the members are seated, the receiving committee's previous decision is kept in its notes, and seat permissions are granted if asked.
  - **What is not merged:** a committee still working on a running competition that has not been awarded (Royal Decree M/76, item 3). The blocking competitions are listed by name, and the action becomes available once they finish.
  - **Decisions are kept:** a proposal is applied, dismissed with a written reason (10+ characters), or marked as read when informational. A dismissal holds while the data stays as seen; if it changes, the proposal reopens and shows the earlier reason. Applying is refused if the data changed between viewing and clicking.
- **Policies and manuals (`FR-LAW-067`).** The second tab of «المواءمة مع نظام 1448» asks the entity to upload its existing written manuals (procurement and contracts policies, procedure guides, authority matrix) as they are, and keeps them on the platform. Each document is read paragraph by paragraph and every paragraph that conflicts with Law 1448 gets a minimal proposed edit with its articles:
  - **Fixed terminology first** (no AI needed): the opening and examination committees become «لجنة فتح العروض وفحصها» (Art. 43), the qualification committee is assigned to it (recommended, Arts. 19 and 43), and the law reference becomes Royal Decree M/76 of 27/2/1448. Quoted definitions and historical references ("which replaced M/128") are left alone.
  - **Then a model review** of the paragraphs that touch one of 26 topics that changed between the two laws (direct purchase up to SAR 1 million, limited competition cases, guarantees, standstill, award authority and the SAR 50 million delegation ceiling, change orders, penalties, grievances, unified procurement…). The model may cite only that topic's articles from the verified index. What the law leaves to the unissued regulation is written as «وفق ما تحدده اللائحة التنفيذية», with no figures from its draft. The entity's internal thresholds, durations and approval levels stay unless they contradict the law.
  - **Human decision on every edit** (R-03): accept, accept in the user's own wording, reject, or undo; or accept all pending edits of one topic at once.
  - **Outputs:** a review copy with the original formatting and the changes highlighted in yellow, or as Word tracked changes; the approved copy (accepted edits only, no marks), saved on the platform next to the original once nothing is pending; and a change log in Word: key changes and their impact, each document's edits (original, updated, basis, number of places), an amendments appendix for PDF documents by page, and the points the entity must decide. Existing tracked changes in an upload are accepted before reading.

**Next steps (from the FRD):** per‑requirement traceability matrix, prototype
specs, architecture document, security assessment, and **MVP vs later‑phase
scoping**.
