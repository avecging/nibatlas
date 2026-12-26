# Nib Atlas MVP Implementation Plan

**Status:** Active implementation; see current-work table
**Version:** 1.5
**Last updated:** 2 October 2026 (Singapore)

## Working model

All implementation happens in one GitHub repository. Repository documentation—not chat history—is authoritative.

### Responsibility split

GPT owns end-to-end implementation and initiates independent review under
`AGENTS.md`; Claude is an optional reviewer. The founder approves product
and scope decisions. A conductor/orchestrator has not been onboarded. `AGENTS.md`
is the shared working contract. This assignment covers every milestone; frontend work is not reserved for Claude.

## Current follow-up — Stamp notes (#11), 24 December 2026

Founder requested notes after tester feedback: a reader can add, read, edit and
delete a private note on each collected stamp, from the Passport and the shop
page, stored with the account and limited to 2,000 characters. Contract in
`docs/api/collections-v1.md`. No hosted migration, merge or deployment is
authorized by this checkpoint.

## Current follow-up — Environment isolation, resumed 3 November 2026

Founder authorized proceeding with the phased split after production recovery.
Keep the working live resources in place and continue PR #156, reconciled with
current main/staging including the deployed PNG fix. New staging provisioning
awaits organization selection, current cost approval and required provider access.
The organization is now Pro; do not reuse the historical $0 setup assumption.
Verify backup/recovery readiness before production mutations.

### Original preparation scope, 14 October 2026

Founder authorized split PR preparation and a new isolated staging environment.
Keep the current live database/users/media in place. Reconcile the already-live
staging application changes with main backup changes; reject the live project in
all new staging deployment paths. New staging resources require dashboard setup
and fixed registration. Production release/domain cutover, merges and production
schema changes remain separately approved. Production release is code-blocked
until legacy media paths and production data policy are separated through a
reviewed compatibility change. See `docs/runbooks/environment-isolation.md`.

## Current follow-up — Account deletion, 5 October 2026

Authenticated readers may permanently delete their account from Me after an
explicit inline warning whose safe initial focus is Cancel. The support fallback
is `hello@nibatlas.com`. The server validates the live Supabase user, globally
revokes sessions, then deletes only that identity through the server-held service
role. Private account and owner-scoped working data cascade away; canonical
catalogue contributions, uploaded media (including unpublished submissions) and
append-only audit history retain only an unresolvable opaque actor UUID. Update
privacy/auth documentation and cover ordinary plus admin/editor lifecycle
blockers. PR, review and CI only; no hosted migration, merge or deployment is
authorized by this checkpoint.

## Current follow-up — Tighter check-ins, 4 October 2026

Founder approved a 45 m default (replacing the initially proposed 60 m), tighter
accuracy, fresh tap-triggered location acquisition, clearer waiting/permission
recovery and per-shop radius controls with reasons. Location and nonce requests
start in parallel; phone fix is limited to 12 seconds and preflight to 20 seconds.
Server enforcement remains private, encrypted and explicit-confirmation bound.
Preserve controlled overrides, immutable impressions and all existing catalogue
contracts. PR/review/CI only; no hosted migration, merge or deployment authorized.
See `docs/api/stamp-verification-v1.md` and the verification runbook. Real iPhone
permission and indoor acceptance remain separate.

## Current follow-up — Shop default seals, 3 October 2026

Founder approved horizontal shield, oval and rectangle shop seals using the
locality-style content. New defaults pin shape and one global ink once. Default
seal editing offers Randomise shape and ink plus manual selectors; choices remain
private until explicit activation or reviewed combined publication. The frozen
`shop-seal-v1` template and saved shape travel through collection snapshots
(public reads carried them until #70, phase 2). Legacy/custom artwork and existing impressions remain unchanged.
Founder authorizes PR, independent senior review, checks, merge and staging
migration/deployment. Production is excluded. See the media contract/runbook.

## Current follow-up — Bulk importer table (#123), 3 October 2026

Replace the 1–6 wizard with one whole-job table: automatic valid-row selection,
blocked invalid/duplicates, correction CSV and targeted row_id re-upload, direct
draft save and selected publication, partial outcomes and exceptions focus.
Existing guarded APIs remain authoritative. Same-target corrections use a fresh
reviewed operation revision while retaining completed outcomes. All supported
fields and coordinates get persistence regressions. See `docs/api/admin-import-v1.md`.
PR only: no merge, hosted migration, deployment or founder acceptance is authorized.

## Current follow-up — Main store type, 3 October 2026

Founder approved one main store type per shop. Add Bookshop, Art Supply Store,
Brand Boutique, Luxury Shop, Maker / Workshop, Department Store and Distributor
alongside Fountain Pen Specialist and Stationery Store. Retire Vintage / Used
and Nib / Repair Services; those features belong in manually authored Experiences.
The editor uses one selector. A supplied bulk-import type replaces the old type;
blank values preserve it. Preserve selected-type provenance, other relationships,
draft/public boundaries and historical impressions. Migration checks for live,
draft and pending-import use before retirement. No automatic shop reclassification
or experience creation. Staging delivery and founder acceptance are separate.

## Current follow-up — About page editor (#17), 2 October 2026

Founder confirms geographic seals PR #117 merged and founder-accepted. About is
now the approved focused Package E increment: one admin-only rich-text editor,
private draft/preview/publish, separate team/thanks content, optional hidden
external support CTA, and no catalogue statistics. No general CMS/media-library/payment
scope, extra approval steps or Workers plan change. The implementation includes
an additive About-only migration and meaningful privacy/publication regressions;
see `docs/api/about-page-v1.md`. PR review/CI, founder visual acceptance and
separately approved migration/deployment remain release gates. No hosted changes.
Founder deployed PR #118 to staging and reports it generally works. Approved
follow-up: responsive unboxed team/thanks grid, larger two-line serif names,
Website/LinkedIn/Instagram icons below each name (founder visual correction), and main-body image upload with
alt text/captions. Team/thanks remain text-only. This follow-up uses an additive
migration and the existing private upload/publication boundaries; hosted migration,
redeployment and visual acceptance of the follow-up remain separate.
Founder authorized squash merge after the final icon-position and clear field-error
corrections pass checks/review. Final About copy and support wording/destination
remain founder content decisions.

## Current follow-up — Geographic seals (#114), 1 October 2026

Founder rejected PR #117's first admin interface on 1 October. The revised scope
is a paginated/searchable seal dashboard with explicit country/locality scope,
separate editors, published version history, and PNG/SVG artwork with credits.
Eligible shops follow current published geography automatically. Founder confirmed
all eligible shops qualify when fewer than two (locality) or five (country) exist.
Changing a shop's locality changes future eligibility; earned seals stay intact.
Generated cartouches, old-visit reconciliation, Passport progress and the combined
ceremony remain. Special stamps and redesigned-edition recollection are deferred.
On 24 December 2026 the founder approved the stamp editions design for issue #70.
Its first phase is interface only: the app can show several impressions from one
shop. Issuance, eligibility and the database are unchanged, and each later phase,
merge, hosted migration and release needs its own founder approval.
Phase 2 keeps uncollected artwork private: public shop reads carry no stamp design
and artwork files go only to readers whose own impression has that version.
Phase 3 adds editions: numbering and release history, private drafts, outlines,
release and bring-back tools, and the new-stamp page for returning collectors.
Releases stay off (`STAMP_EDITION_RELEASES`) until phases 4 (staging) and 5.
The missed-reveal acknowledgement finding is accepted as non-blocking for MVP;
a replay button is a future option. PR #117 is merged and founder-accepted, as confirmed on 2 October.
The historical implementation checkpoints below do not reopen that acceptance. Imports, production, #97 and anomaly UI remain deferred.
See `docs/api/collections-v1.md` for the revised contract.

## Current follow-up — Related shops (#112), 30 September 2026

Founder confirms Package D, social/contact #111 and Website & social card #115
merged, deployed and accepted. #113 is explicitly rejected; never revive it.
The approved next task is #112 before Package E. Shared Branch/Related shop label,
independent per-side visibility, private reciprocal links and Nearby deduplication
are being implemented through the existing Save/Publish flow. Once Nearby stops
showing a target, Related shops stays off until explicitly enabled. No separate
approval step, group manager or Workers plan change. Technical review/CI and
founder staging acceptance are separate; no hosted changes are implied.

After #112, discuss #114's geographic-seal rules, visitor explanations and minimal
admin controls before implementing Package E's persisted awards. The anomaly
screen is deferred until concrete cost/monetisation risk warrants it. Catalogue
imports, production, #97 and hosted reset/seed remain outside this increment.

## Current work — Q4 stability and admin/import sequence, 20 September 2026

| Area | State / next action |
| --- | --- |
| M0–M4 foundations | Implemented: app, catalogue reads, frontend integration, auth and saves. Production setup is separate. |
| M1.5 | WP1–WP7 implemented; preserve the historical record unchanged. WP-D desktop review still needs founder feedback. |
| M5 | Verification and account collection integration implemented. Geographic seal persistence/versioned coverage sets and broader indoor field validation remain outstanding. |
| M6 WP1/WP2 | Authorization/audit and shop operations implemented. Founder confirmed draft creation; broader admin acceptance is separate. The seven-section editor rebuild answering the 20 September founder feedback is on `claude/nib-atlas-admin-rebuild-20rvho`; its backend dependencies merged through #80/#79 at `dc063747` and deployed successfully (35498543648). Founder reports checks 1–6 otherwise work, except logo intake; `fix/logo-image-intake` addresses that rejection and requested automatic resizing, pending review/CI/deployment/retest. |
| M6 WP3 | Issue #73 governs simplified MVP uploads. Photo/logo picker, private attachment/publication delivery, and truthful stamp draft → PNG → list/Passport/detail preview → admin activation → versioned delivery/creator credit are merged in PR #74 at `3732018a0ca023a2dc7e8ae0eef7a26061e8470a`; main CI 35446023895 and staging deployment 35446031047 passed. Remote acceptance is separate. Generated defaults/history/duplicate protection remain intact; #70/#71/#72 stay deferred. Remote JPEG, photo/logo display and stamp end-to-end acceptance remain unverified; see `docs/runbooks/media-uploads.md`. |
| M6 WP4 | Mandatory usable CSV/JSON onboarding for approximately 200 shops: shared contracts first, then dry run/mapping/dedupe/private import, safe correction/resume/updates and selected batch review/publication. Bring forward before final rich-editor polish; no 200-form manual-entry substitute. |
| M6 anomaly list | Inventory implementation and give an explicit disposition in Package E; not established complete by this inspection. |
| M7/M8 | Catalogue quality, production setup, account export, monitoring, backup/restore, rollback and launch acceptance remain. Account deletion is implemented on the current follow-up branch and still requires review, CI and deployment. Public commitment is Q4 2026. October is the working target; November/December are contingency, not expanded scope. |

Passport animation remains in place for launch despite known roughness;
[issue #68](https://github.com/avecging/nibatlas/issues/68) tracks post-launch investigation and the opening-geometry decision.

Read `docs/runbooks/launch-backlog.md` for existing issue dispositions. Acceptance
records live with the feature: shop-admin in its runbook, phone checks in
`staging-phone-test.md`, PNG/JPEG transport in `media-uploads.md`. Do not infer
untested behavior from a neighboring feature's success.

## Approved delivery sequence and acceptance matrix

This table is the authoritative sequencing/status record. The approved admin
rework and supplemental Q4 handoffs (20 September) govern scope; the prototype
is a layout/behaviour reference, not verified catalogue content. Packages may
span sessions; finish coherent reviewed draft PRs rather than concurrent edits
to shared migrations/contracts. No package here authorizes production release.

| Package | Required result | Current acceptance / dependencies |
| --- | --- | --- |
| A — Stability | Investigate 1102 against route/release and authorized resource telemetry; useful non-JSON recovery; independent WebGL fallback; separate media acceptance. | PR #75 merged at `7074656bdc3e7aa945ad208a0fbdd036410fac82`; main CI 35458434251 passed all six jobs and staging deployment 35458739061 succeeded at that commit. Authenticated recovery/screenshots and real JPEG/photo/logo/stamp/device acceptance remain pending; original 1102 root cause lacks reproduction/telemetry. See staging/media runbooks; CI/public smoke is not that acceptance. |
| B — Shared contract and essentials | One normalized manual/import draft and publication contract; additive compatibility/public decoding; trusted-admin review without mandatory claim tokens; protected private working copies; idempotent audited generated defaults for new shops; canonical locality/brand mapping/creation; essential seven-section editor. | B1 implements atomic generated defaults on manual create, idempotent preparation for older drafts with no stamp, and stored-template admin preview. PR #76 merged at `6938ceebea364a13902e6fc2e2a10310fe9d4110`; main CI 35462044811 and staging deployment 35462072430 passed. Founder acceptance remains separate. PR #77 merged at `28742a3454abab9c40a9cc48402e0242b97be509`; main CI 35471228640 and staging deployment 35471233475 passed. Founder mobile usability acceptance failed (empty choices, save/upload/error friction); correction is in progress on `fix/admin-mobile-save-feedback`. B3 essentials merged/deployed in #79; founder reports checks 1–6 otherwise pass, with logo intake/automatic resizing follow-up pending. Do not infer stamp or bulk-import acceptance. Retain IDs/slugs, legacy provenance, relationships, custom art and impressions. Optional creator name/link, with name required for a supplied link; no invented verification facts. |
| C — Bulk onboarding | Versioned downloadable CSV/JSON template, column and grouped vocabulary mapping, dry run/dedupe, selected private import, correction reports, stable row identity/operation revisions, resumable safe updates and batch review/publication. | C1 dry-run checkpoint merged in PR #85 at `38f2ca7`: versioned templates, CSV/JSON parsing, column/grouped canonical mapping, backend validation, conservative duplicate preview and correction reports. See `docs/api/admin-import-v1.md` for the contract/Claude coordination boundary. C2 selected private import, safe updates and durable correction/retry/resume merged in PR #88 at `c573e45`; all six final PR/main CI jobs passed. Staging run 35573185161 applied migration `20260921000100` and deployed the Worker, but failed the unrelated addressless-demo shop-map smoke. The staging cleanup schedule is configured; its first execution and founder import acceptance remain pending. See the staging runbook. No real catalogue imports. C3 merged in PR #93 at `64243cf88e1f8abd13deac87996401a25d120eca`; post-merge CI 35680370585 passed and staging deployment 35702964089 succeeded at that revision. It implements saved-batch review, explicit position confirmation and selected revision-bound publication with durable partial outcomes; technical checks/review are recorded in #93. Combined C2+C3 founder acceptance remains pending; green CI is not founder acceptance. Main map refresh stays post-MVP #87. Mandatory before catalogue preparation; at least 200 synthetic mixed-quality rows in isolated tests. Omitted/blank fields preserve data; explicit clearing and before/after preview; draft/public revision conflicts require re-review. Bounded chunks/concurrency, private batch audit/retention and formula-safe reports. Dry run does not mutate catalogue/media/stamps. C1/C2 behavior remains intact; C3 completes the deployed implementation path; combined founder acceptance is still pending. |
| D — Complete approved editor | Shop & story; experiences; location; visit details; photos/logo; stamp; review. Full editorial/paragraph fields, repeatable experiences, optional practical fields, split/overnight hours and dated exceptions, gallery cover/order/captions, private pending media/stamp selection, accurate mobile/desktop public preview and field-level Fix actions. | D1 merged in PR #94 (`ad86d18a`) and founder-accepted on staging with a selected-import-filename follow-up. D2 merged in PR #96 at `515034bf`; the founder reports it generally works. D3 merged in PR #99; current main also includes the founder-approved experience icons from #100. D4a adds a read-only comparison of saved photos/logo and active or pending stamp artwork inside Review, checked against the saved shop revision. D4b connects those temporary choices to the actual mobile/desktop page preview and separate exact collection-artwork views, refusing changed media/artwork snapshots. D4c adds owner-private durable photo/logo/stamp review choices bound to saved/canonical/gallery/artwork/vocabulary state, with stale re-review and competing-tab protection (merged #108; main CI passed; migration/deployment not yet applied). D4d implements deliberate admin-only combined publication and durable outcomes with guarded retry (proposed PR; hosted approval/acceptance pending); neither preview authorizes or executes publication. Carry B/C data without re-entry. Review/publication binds the reviewed revisions and reports recoverable partial outcomes; draft saves never silently publish media/activate artwork. Optional postcodes/references/hours/photos are not arbitrary blockers. |
| E — Catalogue and core acceptance | Locate actual founder dataset; map once, dry-run/correct/import, review genuine coordinates/timezones/unknowns; truthful public About; geographic seal/versioned coverage and anomaly-list dispositions; changed admin/public flows, field checks and five-user usability. | No fabricated catalogue or verification dates. Keep WP-D founder desktop feedback, broader device/indoor checks and #17 About accuracy explicit. Imports never create visits or derive award denominators from batch size. |
| F — Production and release | Production/auth/domain/SMTP/OAuth, server account export/deletion consistent with immutable history/privacy, monitoring/spend alerts, terms/privacy, backups/restore and rollback drills, accessibility/performance/security, launch publication audit and founder acceptance. | Infrastructure discovery and independent account lifecycle work can start before D/E finish. Actual promotion follows authorized gates. Read closed-beta runbook before gating; preserve automation/alternate-route protection; no tester invitations here. |

### Current follow-up — shop social/contact fields (#110)

Package D was merged in #109, deployed and founder-tested (founder confirmation,
30 September 2026). Historical D checkpoint entries below describe delivery at
the time and do not reopen that work. The approved next increment is #110:
Social Media/Contact pickers in Shop & story, public messaging plus a separate
Website & social card, and matching CSV/JSON safe-update support. All use existing
private save/preview/publication; no channel-specific review or confirmation.

Implementation and one additive links migration are proposed in the #110 PR;
merge, hosted migration and deployment await founder approval. Workers Free,
#97, Packages E/F, catalogue preparation and production remain out of scope.

### Package D1 — bounded editor polish

The approved admin handoff allows coherent slices with the remainder recorded.
D1 carries existing B/C data without schema/API changes: weekly Unknown/Open/Closed
entries, split/overnight spans, full-day copying, deliberate clearing and inline
validation; stable caption edits across media refresh/conflict; separate private
save, gallery-save and publication wording; read-only latest-saved comparison
following a failed save; mobile/desktop saved-text preview with explicit exclusions.
The existing private/public revision, location invalidation and C3 re-review rules
are unchanged. Gallery arrangement still affects approved images immediately;
private images remain private. No new combined publication transaction is implied.

Remaining **within D**, not reassigned to E/F: structured dated exceptions (requires
an additive normalizer/SQL/public-decoder contract across manual/import consumers),
actual-public-renderer preview parity, pending photo/logo/stamp selection integrated
with revision-bound review and recoverable partial media outcomes. Existing prose
holiday notes and separate media/artwork review remain usable. D1 does not claim
the complete approved editor or founder acceptance. Public-page/map redesign #87,
catalogue research, hosted data/migrations and production are excluded.

D2 merged in PR #96 at `515034bfc7b02e337c01da14ded8e1c5f0cbfccf`;
the founder reports it generally works. It adds structured dated exceptions and
corrects selected-import-filename feedback. D3 is the bounded saved-preview slice:
the actual public renderer in real 360/1280 px viewports, exact saved revision,
approved photos/logo via private authorized delivery and truthful preview-only
review wording. The actions are inert and no nearby/account state is simulated.
Incomplete drafts keep editing/Fix available and receive a clear incomplete-preview
notice, rather than invented position/type data. A small read-only options migration
aligns tied vocabulary ordering with the public projection. Full integrated pending
photo/logo/stamp decisions, revision-bound combined review and recoverable partial
publication outcomes remain **within D**, next after D3. The preview is not that
publication transaction and approved-media reads are separate current snapshots.
Map tile report #97 is excluded from current Package D work; the founder reports it is no longer an issue. No hosted changes
or deployment are authorized by these checkpoints.

### Package D4b — integrated selected preview

After #101 (read-only comparison) and #104 (HDR/shared upload component), the
next visual dependency is to see selected private images in the actual page.
D4b adds an on-demand mobile/desktop frame bound to the compared saved shop and
media/artwork metadata; changed inputs require deliberate reload/reselection.
Exact stamp artwork/credit stays in a separate collection-artwork view, preserving
the public header design. The approved-only D3 frame and every explicit writer
remain unchanged. This is a temporary preview, not a durable approval receipt.
Next: persist server-owned revision-bound review, then add explicit combined
publication with recoverable outcomes. Package D remains unfinished; catalogue
preparation is not started. No schema or hosted changes in this increment.

### Upload follow-up — issues #102 and #103

The phone-photo/shared-picker follow-up accepts a bounded two-image HDR JPEG
subset and saves its standard primary image through the existing metadata-free
processor. Photos, logos, stamp PNGs and importer selection now share one upload
field; private image transfers share retry state while retaining separate purpose
validation and exact stamp bytes. Failed/pending media is distinguished from saved
shop details. Local verification is recorded in the follow-up PR; hosted acceptance
requires a separately authorized deployment and phone retest. This does not complete
Package D's integrated publication work or change approved experience icons.

### Package B checkpoints and field mapping

B1 removes the missing-default obstacle without concealing the still-existing
claim-token publication gates. It creates no catalogue source, verification date,
position attestation or private content field. It uses the established template
renderer and the same FNV palette/motif rules pinned to shop UUID rather than name.
A name-only draft still needs a stable unique slug; automatic slug assistance is
implemented in B2a for creation only; ordinary renames retain their URLs. Stamp readiness alone never makes an incomplete shop public.

| Checkpoint | Included / remaining |
| --- | --- |
| **B1 — Generated defaults** | Shared private SQL initializer, atomic manual creation, explicit safe older-draft preparation, current-role/audit/concurrency protection, no upload quota, stored-template preview and later uploaded versions on the same identity. Existing art/retired identities untouched; no automatic backfill. |
| **B2a — Input and stamp compatibility checkpoint** | Shared full-document manual/mapped-import normalization, bounded field errors and focusable correction controls; creation-only stable URL assistance; optional uploaded creator credit through storage/API/issued snapshots; active stored generated artwork in public detail fixes PR #76’s post-merge review finding. B2a is merged/deployed with PR #77; founder usability acceptance is not complete. No import UI or trusted-publication claim. |
| **B2 — Shared editorial/publication contract** | Merged/deployed in PR #77 (founder usability acceptance not complete): shared manual/import normalization and structured field errors; trusted-editor publication without mandatory claim tokens, truthful public review attribution plus retained legacy sources, automatic actual reviewer/time, optional private notes/reference links, explicit position confirmation/invalidation, optional creator name/link validation across DB/API/collection decoders. Additive migrations/public decoding must ship with real editing and publication. |
| **B3 — Canonical vocabulary and essential editor** | Bounded locality/brand creation/reuse and country/locality consistency; reusable mappings once per distinct import value, seven directly reachable sections, essential field editing, precise blockers. Finish before C; may combine with B2 if reviewable. **B3a (frontend) is implemented** on `claude/nib-atlas-admin-rebuild-20rvho`: the seven approved sections, a persistent save/review action above the app navigation, feedback beside the work with dialogs reserved for decisions, a searchable IANA timezone field, explicit private/public image states with retry and honest removal wording, and position confirmation beside the coordinates. **B3b (backend) merged/deployed through #80/#79; founder reports checks 1–6 otherwise pass, except logo intake**: media removal, gallery cover/order/captions, capability advertisement and bounded locality/shop-type creation, all specified with acceptance cases in `docs/api/admin-b3-contract-handoff.md`. Brand/specialty creation remains available to editors; admins can create/reuse localities and shop types. New types carry compatible public labels. Independent technical review and founder acceptance are separate. |

This maps the full approved prototype to existing storage and the next additions;
the demo values/photos are never catalogue input. Preserve all current IDs,
source relationships, ordinary rename URLs, stamps and impressions.

| Approved section | Existing spine | Additions / completion |
| --- | --- | --- |
| Shop & story | `shops.name`, `short_description`, `website_url`, operational status; local name in aliases | B2 implemented: separate intro/headline/field-note heading/body with paragraphs; optional admin-only notes/references and truthful public review. B3: friendly essentials; D: final rich editing/preview. |
| Experiences | Canonical types/services/specialties/brands and relationship notes | B2 implemented shared shapes for repeatable category/title/description and edition text; B3 mappings/essential controls; D full repeats and public layout. No mandatory evidence tokens. |
| Location | Country/locality IDs, city/admin area/neighbourhood, address lines, postal code, finite position pair/precision | B2 implemented confirmation/invalidation and local-address/unit/station/exit/walk/entrance fields; B3 friendly mapping/creation. Canonical locality is not a display string; zero coordinates valid. |
| Visit details | Timezone/phone, appointment/accessibility, weekly hours JSON | B2 implemented public mapping with unknown preserved; D dated exceptions/holiday notes, split/overnight hours, copying days, payments/languages. Existing data survives. |
| Photos | Private validated receipts, attachments and separate explicit publication | D private pending cover/order/removal/captions/logo choices and reviewed revision binding; existing transport limits retained. |
| Stamp | Versioned templates/custom artwork and immutable impressions | B1 generated defaults; B2a optional creator credit and stored generated public art; D pending selection/activation integrated with Review. No recollection or commissioning paperwork. |
| Review | Private working copy/revision, atomic catalogue publish; current basic saved preview | B2 implemented truthful trusted review and field errors; B3 section Fix links; D actual public desktop/mobile preview plus recoverable partial media outcomes. Catalogue save never activates uploads. |

B2b now replaces mandatory source/claim tokens in SQL and public decoding with
explicit editorial publication. It records the actual actor/time privately and
an honest public Nib Atlas review line, retains legacy provenance, keeps optional
notes/references private and binds position confirmation to the saved location.
No source/date/confirmation backfill occurs. Shared scalar editorial/practical
fields and repeatable experience rows now save, preview and publish end to end;
D retains dated exceptions/day copying, richer layout and media/artwork choices.
B2 is deployed; founder mobile feedback requires the documented save/choice/upload/error correction before acceptance.

B3's seven-section essentials are implemented in the interface; canonical
locality preparation is implemented in the integration follow-up, pending acceptance before C. The shared normalizer consumes a complete document, not a
partial row; C must merge/preview safe patches against reviewed private revisions.
Input checks do not substitute for SQL vocabulary/identity validation, deliberate
position/review actions, import idempotency or 200-row mixed-quality acceptance.

C must reuse the B contracts and initializer; do not feed partial rows into the
full replacement document RPC. Stable batch/row/operation identities, preserved
omitted/blank values, explicit clears, private-edit conflicts, grouped mapping,
bounded chunks and selected partial publication remain mandatory. B1's focused
200-default SQL check is **not** the 200-shop mixed-quality import acceptance or
Worker resource measurement. No CSV/JSON import interface ships in B1.

Bulk catalogue import is distinct from mass media upload: retain 100 upload
manifests/account/rolling 24 hours and 50 attachments/50 stamp versions per shop.
Generated defaults support onboarding without 200 uploads. Never scrape or fetch
arbitrary image URLs in catalogue import. Measure aggregate preview/page/request
work; select bounded processing budgets from observations, not an assumed plan
upgrade or an unmeasured queue requirement. Coordinate confirmation and admin
review require deliberate attestations, not successful import or decimal precision.

Preserve anonymous discovery, Saved state, current-role checks, private notes,
existing accepted PNG/phone/draft results, immutable history and duplicate
protection. Keep #68 animation, #70 recollection, #71 commissioning, #72 photo
paperwork, social/sharing and itineraries deferred. No M5–M8
obligation disappears because it is outside the editor.

## Definition of done for every milestone

- Scope and explicit exclusions are respected.
- Acceptance criteria are demonstrated in the PR.
- Required checks pass locally/CI.
- New environment variables are documented in `.env.example` without values.
- Database changes include migration and tests.
- Frontend changes include mobile/desktop evidence and accessibility checks.
- Prototype data uses a small, source-reviewed subset of real shops already known to the project; uncertain fields are omitted or clearly marked, and no listing is presented as fully verified.
- Docs are updated when contracts or operational steps change.
- PR names assumptions, known gaps, and handoff owner.

## Milestone sequence

M0–M5 sections below preserve the original scope and acceptance criteria as a
reference. Their "do not build yet" lists applied at those milestones, not to
current work. Use the current-work table above to choose the next task.

### Milestone 0 — Repository and engineering foundation

**Owner:** GPT implementation; review per `AGENTS.md`; founder product acceptance.

**Objective**

Create a reproducible, deployable skeleton with shared contracts and safe collaboration boundaries.

**Scope**

- Next.js App Router + TypeScript scaffold.
- Package manager and lockfile.
- Tailwind and semantic token foundation from `BRAND.md`.
- ESLint/formatting, strict TypeScript, Vitest, Testing Library, Playwright.
- Cloudflare OpenNext/Wrangler configuration.
- Supabase CLI layout and empty initial migration structure.
- `.env.example`, secret-handling policy, CI workflow.
- Root `AGENTS.md` and `CLAUDE.md` active.
- Shared domain/API TypeScript types and fixture contract.
- Minimal health route and Cloudflare-compatible build.

**Dependencies**

- GitHub repository access.
- Cloudflare account and zone can be added during milestone; no production domain required to start.
- Supabase CLI available locally/CI.

**Acceptance criteria**

- Fresh clone installs and runs from documented commands.
- `lint`, `typecheck`, unit test, build, and Playwright smoke command pass.
- Supabase local reset succeeds from empty migrations.
- Cloudflare preview build succeeds.
- No secrets are committed.
- Implementer and reviewer can identify ownership and source-of-truth documents.

**Tests/checks**

- CI on a sample PR.
- Secret scan.
- Dependency lockfile check.
- Local/CI build parity.

**Do not build yet**

- Real shop database.
- Authentication UI/flows.
- Stamp verification.
- Admin CRUD.
- Production deployment.

### Milestone 1 — Frontend interaction prototype

**Owner:** GPT implementation; review per `AGENTS.md`; founder product acceptance.

**Objective**

Prove that map-first shop discovery and a tactile, believable Passport work responsively before production APIs, authentication, or visit verification are connected.

**Scope**

- Approved design tokens and font setup.
- Responsive app shell with three primary destinations: Map, Passport, and Me.
- Me as one conventional page for profile, countries/localities visited, account, settings, privacy, help, export/delete, and sign-out placeholders.
- MapLibre adapter using a small, source-reviewed subset of real shops already known to the project across launch geographies. Omit unverified details; do not imply catalogue completeness.
- Destination and shop-name search UI with prototype-local results.
- Marker states, clusters, selected halo, and a global Saved mode owned by Map.
- **Search this area** camera/committed-bounds behavior.
- Mobile Peek/Half/Full bottom sheet and desktop 65/35 map/list split.
- Marker/card synchronization and shop-detail presentation.
- Passport overview with shop stamps plus derived locality/country seal examples.
- Desktop Passport as a believable modern-passport object: closed cover state and open two-page spread.
- Mobile Passport as a single-page reading mode for the MVP.
- Spine-aware page turns, stamp ceremony, and reduced-motion equivalents.
- Component screenshots at representative breakpoints.

**Dependencies**

- Milestone 0.
- `PRODUCT.md`, `BRAND.md`, `UX.md`, `docs/passport-interaction-spec.md`, and the shared data contract.

**Acceptance criteria**

- User can complete: Explore map → select shop → open shop → simulate collection → see visited state → open Passport.
- The primary navigation is Map / Passport / Me. Discover appears only as contextual/editorial prompts; Saved is a global Map mode, not a primary destination.
- Recent Impressions is absent. The interface does not imply passive location tracking.
- Saved results can be viewed across locations and return to the relevant selected shop on the map.
- Passport desktop and mobile behavior matches the interaction specification, including the fixed spine, believable page stacks, keyboard controls, and reduced motion.
- Locality seals derive on the first verified shop stamp. Country seals derive at five verified shop stamps or completion of a versioned eligible set containing fewer than five shops; earned seals are never revoked.
- Standard stamps use exactly one ink from the shared eight-colour palette. Future dual/spectrum impressions do not appear in the MVP.
- Selected real-shop prototype records contain no invented operational facts and do not claim catalogue completeness.
- Map, list, and Passport status remain consistent.
- 360 × 800, tablet, and desktop evidence is included.

**Tests/checks**

- `pnpm verify`.
- `pnpm test:e2e`.
- `pnpm build:cloudflare`.
- Playwright coverage for map, sheet, collection, Passport, Me, Saved mode, keyboard, and reduced motion.
- Manual real-device PWA review on iOS Safari and Android Chrome.
- No unrelated changes to migrations, API contracts, Cloudflare configuration, CI or secrets.

**Explicitly deferred**

- Recent Impressions.
- Manual sideways phone-reading mode and rotate-phone cue (post-MVP, candidate for late closed beta).
- Multiple Passport books / “Library of places I’ve visited.”
- Real authentication, saves, visit verification, or check-ins.
- Dual-ink and spectrum/rainbow stamp editions.
- Feed, ratings, social graph, named trips, merchant tools, or catalogue-completion claims.

### Milestone 2 — PostGIS data foundation and read APIs

**Owner:** GPT implementation; review per `AGENTS.md`; founder product acceptance.

**Objective**

Replace fixture-only domain assumptions with a production-shaped, secured data spine.

**Scope**

- PostGIS/pg_trgm migrations.
- Core tables, constraints, indexes, RLS, seed vocabularies.
- Deterministic demo fixtures.
- Viewport, shop-detail, alias search, and Near Me RPCs/endpoints.
- Public projection separated from admin provenance.
- Antimeridian handling, result caps, cache headers.
- Shared generated types and API contract tests.
- Synthetic tens-of-thousands-shop performance dataset in test only.

**Dependencies**

- Milestone 0 contracts.
- `DATA-MODEL.md`.

**Acceptance criteria**

- Empty database migration/reset succeeds.
- Public can read only published shop projection.
- Draft/provenance data is inaccessible anonymously.
- Viewport filters and antimeridian tests pass.
- p95 database query meets agreed budget on synthetic dataset.
- API does not leak provider/database shapes into frontend contract.

**Tests/checks**

- pgTAP or SQL policy tests.
- Migration forward/reset test.
- API contract tests.
- Query plan/index assertions for representative bounds.
- Load/performance check.

**Do not build yet**

- Saves/authenticated state.
- Stamp issuance.
- Contributions/campaign tables beyond explicitly required compatibility.
- Real production shop import.

### Milestone 3 — Frontend/read-data integration

**Owner:** GPT implementation; review per `AGENTS.md`; founder product acceptance.

**Objective**

Connect the approved map experience to real viewport contracts without regressing interaction quality.

**Scope**

- Frontend data adapter replacing fixtures behind the same interface.
- Loading, stale, error, empty, truncated-result states.
- Destination geocoder adapter and canonical shop search.
- Cache/debounce and request cancellation behavior.
- Stable shop URLs and metadata.

**Dependencies**

- Milestones 1 and 2.

**Acceptance criteria**

- Fixture and API modes render through one domain contract.
- Old results remain usable during a failed/slow viewport refresh.
- Selected shop survives safe refreshes and detail navigation.
- Geocoder destination results and canonical shop results are distinguishable.
- No continuous map-movement request storm.

**Tests/checks**

- Mocked network timing/error tests.
- Playwright marker/list/detail journey.
- API payload-size check.
- Cloudflare preview integration test.

**Do not build yet**

- User accounts/saves.
- Collect Stamp.
- Production analytics beyond technical smoke events.

### Milestone 4 — Authentication and saved shops

**Owner:** GPT implementation; review per `AGENTS.md`; founder product acceptance.

**Objective**

Add persistent personal planning without obstructing anonymous discovery.

**Scope**

- Supabase email OTP/magic-link auth.
- Google OAuth configuration before public beta; implementation may follow email flow within milestone.
- Auth callback and return-to-intent contract.
- Profile row creation and RLS.
- Save/unsave endpoints and optimistic UI with reconciliation.
- Saved screen and map status integration.
- Account/privacy shell.

**Dependencies**

- Milestone 3.
- Staging Supabase callback URLs and custom SMTP plan.

**Acceptance criteria**

- Anonymous exploration still works fully.
- Save interruption returns to the same viewport/shop and completes once.
- Users cannot access or mutate another user’s saves/profile.
- Saved state is consistent on map, card, shop page, and Saved.
- Session refresh/logout behavior is predictable.

**Tests/checks**

- RLS negative tests.
- Auth callback/returnTo integration tests.
- Playwright anonymous → save → login → saved journey.
- CSRF/open-redirect review.

**Do not build yet**

- Public profiles.
- Named trips.
- Social sharing/history.
- Stamp collection.

### Milestone 5 — Atlas Stamp verification and Passport data

**Owner:** GPT implementation; review per `AGENTS.md`; founder product acceptance.

**Objective**

Complete the real-world core loop with privacy-safe, idempotent collection.

**Scope**

- Stamp and collection migrations.
- Verification attempts with 30-day retention.
- Short-lived nonce and throttled verification endpoint.
- Adaptive geofence, accuracy, freshness, duplicate logic.
- Atomic stamp issuance with historical snapshots.
- Immutable artwork-version and illustrator-credit data in each collected
  stamp snapshot.
- Permission explanation, retry, denial, outside-radius, duplicate, and support paths.
- Stamp ceremony connected to real issuance.
- Passport overview/country/locality backed by collections.
- Map/shop/Passport cache invalidation.

**Dependencies**

- Milestone 4 auth.
- Shop coordinates/timezones and active Atlas Stamp fixtures.

**Acceptance criteria**

- Successful eligible collection creates exactly one immutable record.
- Duplicate/concurrent requests cannot create duplicates.
- Raw coordinates are absent from database, analytics, and logs.
- Poor accuracy and denied permission yield useful recovery.
- Map, shop, and Passport update consistently.
- Collection date displays in the shop timezone snapshot.

**Tests/checks**

- Boundary tests inside/outside geofence.
- Accuracy/freshness tests.
- Concurrency/idempotency tests.
- RLS/direct-insert negative tests.
- Playwright mocked geolocation flows.
- Real-device staging test at multiple shop-like/mall conditions.

**Do not build yet**

- QR/NFC/merchant stamps.
- Historic self-attestation.
- Rewards, achievements, or campaigns.

### Milestone 6 — Founder admin and data import

**Owner:** GPT implementation; review per `AGENTS.md`; founder product acceptance.

**Objective**

Make the catalogue maintainable without code deployments.

**Scope**

- Admin/editor server role checks.
- Shop/stamp CRUD and preview/publish workflow.
- Founder/admin stamp-artwork upload, truthful origin, creator credit, version preview and activation per #73. Commissioning paperwork is deferred to #71.
- Catalogue provenance, freshness and operational status fields. Photo/logo metadata is optional per #73/#72.
- R2 upload/variant flow.
- CSV/JSON import contract, dry run, validation, deduplication report.
- Import batches and admin audit log.
- Basic verification anomaly list.

**Dependencies**

- Milestones 2, 4, and 5 schema.

**Acceptance criteria**

- Non-admin users cannot reach admin data/actions even by direct request.
- Founder can correct/publish/close a shop without code deployment.
- Import dry run reports row-level errors and changes nothing.
- Photo/logo upload and publication require no paperwork or mandatory description; accessible fallback text remains truthful.
- Stamp uploads accept founder-created, commissioned and AI-assisted artwork with truthful attributes and optional creator link. MVP activation must not require source/SVG bundles, rights evidence or external illustrator sign-off (#73); existing version/history integrity remains mandatory.
- Preview verifies the unchanged artwork in list, book and detail contexts; the
  delivery path resamples but never crops, recolours or draws over it.
- Every canonical admin change is audited.

**Tests/checks**

- Authorization negative tests.
- Import contract fixtures and idempotency tests.
- Malformed file/upload tests.
- R2 access-policy tests.
- Admin audit assertions.

**Do not build yet**

- Merchant dashboard/claim workflow.
- A new contribution moderation platform; existing public forms/Sheets intake remain supported.
- General-purpose CMS.

### Milestone 7 — Verified catalogue data and field test

**Owner:** GPT implementation; review per `AGENTS.md`; founder product acceptance.

**Objective**

Populate a credible sourced catalogue and test the core loop in real conditions.

**Scope**

- Validate and expand sourced shop records from the catalogue actually available at implementation time. The existing Singapore, Japan, and Taiwan fixture is a starting dataset, not a coverage promise or rollout boundary.
- Coordinate, official-link, hours, status, type, service, and provenance checks.
- Authorized/rights-cleared imagery only.
- Field collection tests on Android/iOS and difficult indoor locations.
- Core event instrumentation.
- Five-user unmoderated usability pass plus qualitative interviews.

**Dependencies**

- Milestones 5 and 6.

**Acceptance criteria**

- No demo listing is represented as verified.
- Public catalogue scope is derived from actual records and framed as incomplete, without future-country or national-coverage promises.
- Founder can refresh/correct data through operations tooling.
- Field collection succeeds reliably enough to be trusted.
- Users understand **Search this area**, Saved, and Passport without coaching.

**Tests/checks**

- Import validation report.
- Duplicate/coordinate outlier review.
- Spot checks against official sources.
- Real-device field log.
- Usability issue severity review.

**Do not build yet**

- Unsourced geographic expansion or public coverage promises; sourced records may be added in any country.
- A new contribution moderation platform beyond the existing forms/Sheets intake.
- Merchant or campaign features.

### Milestone 8 — Staging hardening and public MVP launch

**Owner:** GPT implementation; review per `AGENTS.md`; founder product acceptance.

**Objective**

Ship a secure, observable, accessible MVP with rollback and operating procedures.

**Scope**

- Cross-browser/responsive/accessibility hardening.
- Cloudflare staging and production deployment workflows.
- Backups, migrations, rollback, spend alerts, rate limits, and incident runbook.
- SEO/share metadata for shop pages.
- Privacy, terms, account export/deletion.
- Custom domain, SMTP, OAuth, analytics, and monitoring.
- Final performance/security review.

**Dependencies**

- Milestone 7 acceptance.

**Acceptance criteria**

- Launch checklist passes.
- Production deploy is reproducible from GitHub.
- Database backup/restore and application rollback are documented/tested.
- WCAG AA audit has no critical blockers.
- Location/privacy copy is plain and accurate.
- Spend/error alerts reach the founder.
- Production contains no demo labels/data leakage or test secrets.

**Tests/checks**

- Full Playwright suite.
- Lighthouse/performance budget.
- Accessibility audit.
- Dependency/secret/security scan.
- Migration rehearsal on staging snapshot.
- Rollback drill.

**Do not build yet**

- Phase 2 or later features.

### Milestone 9 — Evidence-led post-launch review

**Owner:** GPT implementation; review per `AGENTS.md`; founder product acceptance.

**Objective**

Decide what deserves Phase 2 based on observed behavior and operational burden.

Evaluate:

- Are map exploration and shop discovery enjoyable?
- Do saved shops lead to visits?
- Does collection feel ceremonial but fast?
- Do users revisit Passport?
- Is data maintenance or product friction the greater burden?
- Which features are unnecessary?

Likely routing:

- data-maintenance bottleneck → contributions/moderation;
- planning behavior → named trips;
- collection retention → richer Passport/coverage statistics;
- merchant demand → claim/official-stamp discovery work, not automatic build.

## Setup and verification references

The application already exists. Use `docs/runbooks/local-development.md` for
setup and the six established CI job names; use `docs/runbooks/staging-deployment.md`
for staging configuration. Do not create another scaffold or duplicate workflow.

Production setup remains M8: separate Supabase/Worker/R2 credentials, final
hostnames and auth callbacks, SMTP/OAuth, spend/error alerts, backup/restore and
rollback. Before closed beta follow `docs/runbooks/closed-beta-access.md`.
Brand launch validation remains in `BRAND.md`; licensing in `NOTICE.md`.

Preserve PR-before-merge, required checks and conversation resolution; retain
review approval when configured and squash merging. Do not weaken branch
protection, allow force pushes/deletions, or skip secret/dependency scanning to
complete a task. Production promotion requires its configured approval gate.
Use least-privilege environment-scoped deployment tokens and origin-restricted
MapTiler keys. Enable provider spend limits/alerts before launch. Public release
still requires the publication audit; private agreements, personal information,
artwork rights and catalogue licensing boundaries in `CONTRIBUTING.md` and
`NOTICE.md` remain in force.

## JPEG continuation

PR #66 is merged and deployed to staging. Continue remote runtime verification
from `docs/runbooks/jpeg-intake-handoff.md`; do not reopen the completed merge
steps. Attachment/public delivery and the founder photo interface remain later
WP3 work. Existing generated/commissioned artwork is never replaced in place;
new #73 uploads are additive versions on the same stamp identity. WP4 remains imports.

### Mobile usability correction after B2

Bounded Brand/Specialty creation/reuse is brought forward to remove empty
dropdown dead ends, with audited canonical identities. This does not complete
B3: locality creation, grouped vocabulary mapping and the essential seven-section
layout remain. C's mandatory 200-shop workflow, D's integrated media review and
all Package A/M5–M8 acceptance/deferral obligations remain unchanged.

### Package D4a — saved media/artwork comparison

The Review section can compare optional private photos, one logo and an uploaded
stamp draft alongside the current approved selections. It reuses the public gallery
and existing intact stamp-size previews. Choices exist only in component memory;
reload, leaving Review or a new saved shop revision resets them. Shop reads before
and after the separate media/stamp reads reject a changed saved revision. Media
and artwork are independently authorized current snapshots, not an atomic review
or a publication approval. Failed reads show no partial comparison.

This bounded increment makes no mutations, adds no API/schema, and preserves
D3's approved-media-only public-page frame and the approved experience artwork.
Existing separate photo/logo publishing and stamp activation remain deliberate.
**Still within D:** selections carried into the full public-renderer preview,
durable combined review bound to catalogue/media/artwork revisions, execution
with safe re-review and recoverable partial outcomes. D4a does not complete D.

### Package D4c — durable saved review (implementation checkpoint)

Adds explicit **Save reviewed choices**, private per-account/shop/environment
storage and server-owned freshness checks. Reload restores choices; saved content
changes require deliberate re-review, and concurrent review edits conflict. Review
saves are audited, never publish media, activate stamps or confirm position.
The D4b preview and all existing writers remain intact. See the shop API contract
and founder runbook for the additive migration, boundaries and acceptance steps.
Local/CI/review evidence belongs in the PR; hosted deployment/migration and founder
phone acceptance are separate and unclaimed. Next is the explicit combined
publication executor with recoverable outcomes. Package D remains unfinished;
no catalogue preparation, #97, reset/seed or production work is included.


### Package D4d — combined publication and remaining MVP engineering

D4d consumes the exact saved D4c receipt, keeps shop/stamp in one rollback unit,
then publishes selected photos/logo with durable per-part outcomes. Lost responses
are reconciled by read; retry skips successes and refuses intervening changes.
Current-role checks, position confirmation, existing writer audit, immutable art
and C contracts remain. It is the final planned D4 publication implementation
slice, subject to final CI/review and approved hosted migration/deployment plus
founder desktop acceptance. No catalogue preparation is started by this checkpoint.

Remaining **engineering after D**, separately from catalogue/acceptance:
- E: geographic seal persistence/versioned eligible coverage sets; verification
  anomaly-list implementation or explicit approved disposition. Current verification
  stores anomaly flags, but no anomaly admin route/UI exists. Wire truthful About
  coverage to the real published catalogue (the page still counts fixtures).
- F: server account export/deletion (Me explicitly says unavailable), production
  configuration/auth/domain/SMTP/OAuth, monitoring/spend alerts, backup/restore and
  rollback verification, and final accessibility/performance/security release gates.
  Inspect actual infrastructure before selecting a bounded implementation; no
  production provisioning or release is authorized here.
- **Catalogue work (E), not engineering completion:** source research, mapping,
  dry-run/correction/import and coordinate/timezone/content review of the real set.
- **Founder/launch acceptance:** PC admin checks, public/device/indoor field checks,
  five-user usability, accurate founder/legal copy, publication audit and explicit
  production approval. Green CI is not acceptance; no phone-admin test is required.

This is the approved MVP backlog, not a guarantee that all release gates can be
finished this week. Optional polish, #97 and deferred features remain excluded.
