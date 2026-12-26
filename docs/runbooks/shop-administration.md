# Shop administration — M6 WP2

Use `/admin/shops` on the staging site after Deploy staging finishes. Sign in with
the existing founder account. Roles are separate in staging and production; use
[the existing setup procedure](admin-authorization.md) if access is missing.
The [HTTP contract](../api/admin-shops-v1.md) documents the bounded API.
No new secret, storage service or account-role setup is required for an existing
admin. Editor can maintain catalogue; admin alone can read the audit endpoint.
Role meanings, bootstrap and revocation are defined once in
`admin-authorization.md`. Publication, review, revision and archival rules
apply to every permitted operator.

1. Under **Add a shop**, enter a name and, if you want one, a URL name. Left
   blank, a stable URL name is generated. Choose **Create draft**.
2. The draft opens on **Shop & story**. Move between the seven sections in any
   order from the section navigation; nothing forces you through the ones in
   between. Enter what is known: the country and locality and one primary shop
   type, the street address, timezone, coordinates and stated accuracy. Internal
   notes and reference links are optional and private. Legacy sources are kept in
   a collapsed, explicitly-not-required block on **Review**; no claim tokens or
   dated evidence forms are needed. Admins can create or reuse a missing locality
   in **Location**, after choosing its country and entering an administrative area
   code when applicable. Choose one **Main store type** in **Experiences**.
   Add secondary features such as vintage stock and nib repair as manually
   written experiences. Select the choices and save the draft; editors can ask
   an admin to add missing localities.
3. **Save** keeps working without leaving the section. **Save and review** saves
   privately and opens **Review** on the saved version. Either way the confirmation
   appears at the top of the work area, not below the fold, and the public listing
   is unchanged. Another account without editor/admin access cannot read the
   preview even with its URL or UUID.
4. Resolve the listed publication requirements. In particular, a new shop needs
   an active approved Atlas Stamp. New drafts receive a generated default
   automatically. For an older draft with no stamp, use **Prepare generated
   default** in the stamp section. This preserves existing artwork/retired
   identities and private edits; no upload or creator credit is needed. Never
   manufacture a verified date to clear a catalogue gate.
5. In **Location**, beside the coordinates, choose **Confirm saved shop position**
   and deliberately confirm the saved location. Address/coordinate/accuracy
   changes invalidate this confirmation, so confirm again after a correction.
   Then, on **Review**, choose **Publish shop**, read the dialog and publish.
   The actual editor/time are recorded automatically; no blanket field
   verification is claimed. Check the public page afresh.
6. To close a published shop, first finish or discard its saved edits. Choose
   the appropriate **Mark …** operation and confirm after checking the evidence.
   A closure remains visible on the public page. Mark open only on actual evidence.
7. **Archive shop** and confirm to remove public discovery/detail permanently in
   this interface. This preserves all collected impressions and duplicate checks.
8. On **Revision conflict**, reload the saved version, review the other changes
   and reapply your intended edits. Unsaved editor navigation asks before leaving,
   including global links and browser Back. Do not blindly retry a publication after a
   lost response: reload first to determine whether it already succeeded.

## Staging acceptance (founder)

Use clearly named demo/test drafts; do not invent facts about real businesses.

The founder has confirmed the draft-create fix. Broader shop administration
acceptance below remains separate; draft creation alone does not prove
publication, closure, archival, conflicts or audit review. Keep these instructions
for new regressions, not a mandatory repeat of the confirmed fix:


1. In your existing signed-in staging browser, open `/api/v1/admin/access` and
   confirm `{"role":"admin"}`. No second role assignment is needed.
2. Open `/admin/shops`. Confirm the catalogue list loads without the access error.
3. Under **Add a shop**, name it **Admin acceptance test draft** and give it a
   unique URL name, such as `admin-acceptance-test-20260914`.
4. Choose **Create draft**. Change the name to **Admin acceptance test draft edited**
   and choose **Save**.
5. Return to **All shops**, reopen the draft, and confirm the changed name is
   still present. Open **Review** and check the preview. Keep this draft private.
6. In a signed-out browser, confirm `/admin/shops` asks for sign-in and its APIs
   reject access. An ordinary signed-in account must also remain denied.

The confirmed create-draft fix requires migration
`20260914000100_m6_deferred_catalogue_constraint.sql` as well as the Worker
release. The normal staging deployment applies it automatically. There is no
role reassignment or second catalogue membership to maintain. The regression
runs real Auth/PostgREST requests through the compiled Worker and checks refresh
cookies and transaction completion; no token manipulation is needed manually.

If a request fails, retain the `shop_admin_failure` browser-console reference.
It identifies the HTTP phase and a safe database-error category without account
information or credentials. The page's `nibatlas-release` metadata and response's
`X-Nib-Atlas-Release` identify the deployed commit. See the
[authorization diagnosis](admin-authorization.md#confirmed-draft-create-failure-after-pr-64).

- Mobile and desktop: create an incomplete draft, save a changed name, preview,
  and confirm the signed-out public URL is unavailable.
- Existing demo shop with approved stamp: save a small factual/demo edit, verify
  public data still shows the old value, publish, then verify a fresh public read.
- Record a temporary closure, reopen, and record a permanent closure; confirm
  public status and collection refusal. Restore only the known fixture status.
- Archive a disposable test record, confirm fresh discovery/detail exclude it.
  Do not archive the phone venue while field tests are still pending.
- Two tabs: save in one; attempt a save with the older revision in the other.
  Expect a conflict, with no overwritten changes.
- Admin: inspect `/api/v1/admin/audit` for account, request ID, entity and status
  changes. UUID pagination is not chronological. Keep account history private.
- Existing impressions remain unchanged after editing/closure/archive. Sign out;
  private admin fields disappear and direct APIs reject access.

Automated tests use explicit demo fixtures. Phone collection acceptance is
recorded in `staging-phone-test.md`; it is separate from admin acceptance.

## Deployment and rollback

Migrations run before the Worker via the existing Deploy staging workflow. This
migration preserves old public APIs and existing data. Reverting the Worker to
pre-WP2 removes the editor but does not lose canonical or private saved data.
Do not roll back by deleting tables or impressions. Retain the new published
geography constraint and audit history. A pre-WP2 CDN response may persist until
its previous TTL expires; use a fresh/no-cache acceptance request or purge old
cached catalogue URLs. New responses are no-store.
Shop detail and correction pages explicitly render on each request; they do not
retain statically generated HTML after publication or archival.

B1 defaults and B2 input/editorial contracts are implemented on PR #77's draft
branch; check its current CI and deployment before testing. B3 canonical mappings
and the essential seven-section layout, then C's usable 200-shop CSV/JSON workflow
remain required. D adds full rich-editor/media/public-preview integration. About
accuracy #17 and geographic seals #27 remain outstanding.

Catalogue tables reject `TRUNCATE`; use audited row operations. Existing source
identities, evidence notes and dates are retained. Never invent claims or dates
just to complete an editor form.

## B1 acceptance and preservation

On the B1 revision, create a clearly named synthetic private draft; confirm a
generated default appears without upload or geography. Save/reopen known location
details and verify the preview uses them. Existing older drafts may explicitly
prepare a missing default; reloading/retrying preserves identity and causes no
new versions. New custom drafts belong to that same stamp and do not activate
until the separate admin confirmation. Do not test by resetting real collections
or by replacing founder content. These are pending deployed acceptance steps,
not a claim that they were executed on staging. Local/CI evidence lives in the PR.

Package A telemetry/recovery, JPEG/photo/logo/artwork/device acceptance and
existing deferrals remain unchanged. No new hosted acceptance is inferred.

## B2a checkpoint

New drafts need only a name: leaving URL name blank creates a stable assisted
URL name once. Renaming the shop later keeps it. Manual saves now identify
malformed fields in a correction list; select a message to focus its control.
Failed validation retains unsaved work. Optional blank fields remain unknown;
zero coordinates, text postal codes, paragraphs and valid split/overnight hours
are retained. Database conflicts still require reloading/reviewing the saved
version, not blindly overwriting it.

Uploaded stamps may omit credit; a link requires a name. Public shop
detail shows no stamp art before it is collected; the admin template preview
matches the future collection snapshot. Existing historical impressions remain unchanged.

## B2b checkpoint and acceptance

Trusted publication, actual reviewer/time, private notes/references, deliberate
position review and the B2 story/experience/location/practical fields now share
storage/API/editor/public mappings. This is not the final seven-section design.
Dated exceptions/day-copy controls, full rich layout, gallery and pending-art
integration remain D; B3 and mandatory 200-shop C remain required.

In an isolated synthetic demo: save paragraphs/experiences/private notes, reload,
preview, confirm the saved position and publish with sources/references/postcode/
hours/photos absent. Public detail must show the editorial review and public
content but no private notes/reference URLs or actor IDs. Change a coordinate,
address or precision: save must clear confirmation and leave public detail
unchanged. Reverting a saved change must not revive confirmation; discard restores
the public version. Try a stale second tab and verify a conflict. Existing real
sources, stamp identity and impressions must remain intact. These checks are
covered by local/CI regression tests as recorded in the PR; hosted/founder visual
acceptance remains separate, as do Package A's outstanding checks.

## Founder mobile acceptance correction after PR #77

PR #77 merged at `28742a3454abab9c40a9cc48402e0242b97be509`; main CI
35471228640 and staging deployment 35471233475 passed. Founder phone feedback
identified empty Brand/Specialty choices, poor save progression, tedious image
saving and errors without useful destinations. This is failed usability
acceptance, despite green technical CI.

The correction adds a persistent Save and review action, exact validation focus
and inline errors, publication Fix destinations, add/reuse for Brand/Specialty
names, and hidden optional legacy source/date fields. Unavailable choice lists
state why they are empty and cannot add an unfillable row. Photo/logo/stamp file
selection starts PRIVATE upload/attachment; explicit publish/activation remains
separate. Pending selected files participate in the same leave-page warning as
unsaved catalogue edits.

Retest on a phone: save/review and return to editing; invalid country/locality
and nested fields retain work and focus the correction; create/reuse a brand
and specialty then save/reopen; select a supported image, verify automatic
private save, interrupt/retry and verify no duplicate attachment; deliberately
publish/activate after checking the preview. Hosted and founder acceptance of
this correction remain pending until it is explicitly deployed and tested.

## B3 seven-section editor rebuild

The approved seven-section design in `nib-atlas-admin-rework-handoff.md` and
`nib-atlas-admin-prototype.html` is now the editor's actual structure. The
backend contract this depends on is `docs/api/admin-b3-contract-handoff.md`;
Codex owns everything listed there.

**How the editor is laid out.** Shop & story, Experiences, Location, Visit
details, Photos & logo, Stamp, Review — reachable in any order from the section
navigation, never as a forced sequence. The layout adds no field and removes
none: `editor-sections.ts` is a view over the same shared `SHOP_FIELDS` and
`GROUPS` contract that a Package C import will write, and a unit test fails if
any approved field or repeatable group stops being reachable.

**Where feedback appears.** One notice region sits at the top of the work area
and stays in view while the page scrolls. Routine success (save, position
confirmed, image shown or hidden) is a notice and never moves focus. A failure
moves focus to the first field that has to change, or to the notice when there
is no such field. Decisions that are hard to reverse — publish, discard,
archive, close, confirm position, show or hide an image, delete an image — open
a centred dialog rather than a panel appended below the section.

**The persistent action.** A fixed bar holds the save and review actions at
every scroll position, sitting above the app's own Map/Passport/Me navigation
below 1024px. It shows whether work is unsaved, saved privately or in progress,
and it disables itself while a request is in flight so a second tap cannot
submit twice. A successful **Save and review** opens the Review section on the
saved version.

**Country.** The approved friendly selector: search a country by name — accents
optional, so "curacao" finds Curaçao — and the two-letter code is what is
stored. A code the runtime cannot name can still be typed and chosen, because
storage accepts any two uppercase letters and the selector must not narrow that.
Withdrawn codes CLDR still names, such as `DD` for Germany or `UK` for the
United Kingdom, are left out: the runtime's own alias table identifies them, so
a search for a country never hands back a dead code. `src/domain/geo.ts` still refuses to
enumerate countries in the contract — storage accepts any two uppercase ASCII
letters — so a saved code this runtime cannot name is kept and shown as the
code rather than rejected. CLDR entries that are not a country a shop can be in
(`ZZ` "Unknown Region", `QO`, `EU`, `EZ`, `UN`, `XA`, `XB`) are left out of the
list so a record cannot acquire a placeholder country.

**Timezone.** A searchable list of every IANA zone the runtime supports, showing
the readable place and its *current* UTC offset. The stored value is always the
IANA identifier; a fixed offset such as `Etc/GMT-8` is labelled as a fixed
offset and sorted below real places. An existing valid identifier the runtime
does not list — a legacy alias — is kept and remains selectable. A country
suggestion is offered only where the country has one civil timezone, and is
never applied for the editor.

**Images.** Each image shows its state in words: *Private to this draft* or *On
the public page*. **Show on public page** and **Remove from the public page**
are per-image admin actions and are spelled out in the dialog, including that
hiding leaves the image saved in the draft. A failed upload keeps the chosen
file on screen with **Retry saving this photo** and **Discard this file**;
nothing has to be found again, and leaving the Photos section while an upload is
in flight asks first, because unmounting the uploader cancels it. Two separate gates decide which image controls
appear. The **actor** gate reads the signed-in role from
`GET /api/v1/admin/access`: showing, hiding and deleting an image are admin-only
on the server, so an editor sees none of them and is told an admin has to review
the upload. The **deployment** gate is the `remove` capability the media list
advertises: until request A in the contract handoff ships, permanent deletion is
not offered and the section says so. Together they are what makes every
image control in this section one that can succeed — neither gate is sufficient
alone. The Atlas Stamp section is not gated this way; its **Activate this design
(admin)** button names the requirement instead. The Review section states how many images are saved and how many are
on the public page, so the path from upload to public visibility is visible
where publication is decided.

**Position confirmation** now sits beside the coordinates it attests to, in the
Location section, and states that an address, coordinate or accuracy change
clears the previous confirmation.

**Stamps** are their own section. The generated default still needs no upload
and no creator credit; uploaded artwork still requires an explicit admin
activation, and saving ordinary shop details still activates nothing.

Retest on a phone: reach all seven sections from the navigation; save and see
the confirmation without scrolling; enter an invalid coordinate, follow the
error to the field, correct it and save successfully; search the timezone list
for a city; upload a photo, show it on the public page, take it off again, and
open the public shop page to check; confirm the position after changing an
address; publish from Review. Hosted and founder acceptance remain pending
until this is deployed and tested on a real device.

### B3 backend integration follow-up

The Codex integration branch builds on Claude PR #79. It completes media removal,
capability advertisement, gallery cover/order/captions and admin locality/type
creation. The Photos summary callback is stable (fixing a render loop), and an
unknown account role never enables admin image controls. After deploying the
additive migrations with the application, an admin can add/reuse a locality in
Location using the selected country/area. The 3 October refinement replaces the
type rows and primary checkbox with one **Main store type** selector. Types have
public labels across discovery, detail and Saved; fixed public filter tabs stay
unchanged.

Gallery actions save separately from shop details. Deletion is irreversible from
this interface and withdraws public delivery while retaining private audit receipts
and the existing 50-image cap. Cover/order/caption changes affect already-public
images immediately and never publish private images. A private first photo is not
the public cover until explicitly shown.

Technical tests and independent review are not founder acceptance. Staging still
needs the real-device create/correct/save/publish, JPEG/photo/logo display/removal,
gallery and stamp checks, including the earlier Package A acceptance gaps. The
mandatory 200-shop bulk-import Package C and Package D dated hours/richer review
remain separate and unimplemented by this follow-up.

### Founder B3 acceptance report and logo follow-up

After reporting staging deployed, the founder reports checks 1–6 otherwise work:
section navigation/save/reload, actionable validation corrections, timezone and
vocabulary selection, photo visibility, gallery/removal, review/publication and
private-field separation. Logo intake failed for the supplied JPEG named
`logo-ab.png`; logo acceptance remains open until the intake/automatic-resize fix
is deployed and retested. This is founder-reported acceptance, not additional
automated or device-specific evidence. Stamp upload/activation/collection/history,
Package A 1102 investigation, bulk import and other retained obligations remain.

## Package C1: bulk dry-run acceptance (not deployed)

From the shop list, an admin can follow **Preview a bulk CSV / JSON import**.
Download a v1 template, fill a source file, choose it, match columns and resolve
shared vocabulary values. **Run dry-run preview** checks rows without saving.
Filter corrections/duplicates, open a row's before/after and download the
formula-safe correction report. Fix the source file and reselect it; mappings
remain in memory for the current signed-in workspace. Details and next checkpoint
are in `docs/api/admin-import-v1.md`.

Founder acceptance after a separately authorized preview/deployment:

- Load ~200 real source rows; map a repeated brand/place once; check affected rows.
- Check invalid coordinates and ambiguous/missing vocabulary have useful guidance.
- Confirm similar names produce candidates and no implicit overwrite target.
- Preview an explicit existing ID with blank fields and an explicit clear; inspect
  preserved private content/URL and the intended before/after.
- Filter/search/page through results, export corrections and reload the catalogue:
  nothing was created, changed or published.
- Check mobile controls and signed-out/editor denial.

This is not import/publication acceptance. No catalogue dataset or synthetic test
rows have been imported. Existing launch obligations and deferrals are unchanged.


## Package C2+C3 combined founder staging acceptance

C2 and C3 are merged. C3 is main `64243cf` from PR #93; post-merge CI
35680370585 and staging deployment 35702964089 succeeded. This is deployed
implementation, not founder acceptance. Combined C2+C3 founder testing remains
pending and is handled separately from Package D. Use disposable clearly labelled
synthetic shops for acceptance; D does not authorize any hosted mutations.

1. Preview a mixed CSV/JSON file. Select new drafts and explicit updates, inspect
   preserved blank fields and deliberate clears, deselect a row and import
   privately. Public pages/media/stamps must remain unchanged.
2. Refresh, reopen the saved batch and finish remaining private imports. Completed
   rows must retain their shop IDs and must not import again.
3. Choose **Load publication review**. Check new/private-update/already-published
   and unresolved rows. Search, filter and change pages; selection starts empty.
4. Inspect saved/public content in the batch, including hours/relationships and
   private notes, without reopening each editor. Use correction links as needed.
   Select the intended rows, check the total, and **Mark selected reviewed**.
5. **Confirm selected positions** only after checking saved addresses/coordinates.
   Check the second confirmation list; cancel once, then confirm deliberately.
   Incomplete rows must retain precise blockers and prevent their publication.
6. Select only publishable rows, deselect one, then **Publish selected rows**.
   Check the exact count/list before confirming. Follow public links and verify
   stable URLs, expected content and private-field exclusion. Media/artwork
   activation and existing collections must remain unchanged.
7. Change a reviewed draft in another tab. Publication must conflict and require
   fresh review. Coordinate/address changes must require fresh confirmation.
   A public-base conflict requires reconciling the editor copy before review.
8. Interrupt/reload while publishing. Reload publication review, verify successful
   rows, and select only remaining eligible rows. Failed rows can retry after
   recovery; stale/corrected rows must be reviewed again. No successful write is
   repeated. Verify latest outcome/time and the resulting shop links.
9. Repeat key steps on a phone: labels/checkboxes/counts/confirmation lists,
   keyboard focus, comparison readability and no horizontal overflow. Another
   admin must not access your batch; ordinary/editor/revoked accounts are denied.

Record founder observations separately from automated test evidence and the
actual deployment SHA. Production promotion, Package D polish, catalogue research,
main map #87 and other launch/field acceptance remain out of scope.


## Experience icon picker — founder follow-up

In **Experiences**, choose one of ten labelled hobby icons for each experience.
Writing is the unchanged default for old entries. Icons are independent of the
experience category, and save/publish with the text through the existing controls.
No image upload or artwork activation is involved.

After a separately authorized deployment/migration, check on mobile and desktop:
1. Open an older experience: Writing is selected and its content is intact.
2. Choose Ink bottles or Nib testing, save privately, and reopen the shop. The
   selection survives; the live shop remains unchanged until explicit publication.
3. Review the saved preview, publish deliberately, and check the public card uses
   the same icon while retaining its title/category/description.
4. Use Tab and arrow keys to choose an icon. Labels and visible focus must remain
   clear; the picker should fit a narrow phone without page overflow.

## D1 editor polish — PR only, not deployed or founder-accepted

- **Visit details:** Unknown, Open and Closed are distinct. Add one entry per
  opening period; duplicate weekdays preserve split hours. An earlier closing time
  is labelled next day. Open without recorded times remains supported. Copy a day
  carries every period/note and asks before replacing existing destination entries.
  Clear all hours deliberately sets the weekly document to null; the separate
  holiday note remains. Simply opening the editor does not materialize empty days.
  Date-specific information could use the holiday note in prose in D1; D2 adds
  structured date exceptions without changing older saved notes.
- **Photos & logo:** arrangement/captions save separately. The first approved
  photo is identified as the public cover; a private first photo is not claimed
  as live. For an unpublished shop, approved images are marked for publication.
  A failed caption save keeps typed text after the latest gallery loads. If the
  saved caption differs, compare it and explicitly replace it or use saved text.
  Existing upload retry, immutable attachments, metadata safeguards and admin-only
  media actions are unchanged.
- **Review:** the desktop/mobile surface is explicitly a saved shop-text preview.
  It excludes unsaved edits and does not claim full live-page parity. Photos,
  map and artwork have separate review controls. Private notes/reference links
  never appear in that content preview. Published content remains unchanged by
  draft saves; review/publication and artwork activation remain separate.
- **Failed save:** local edits remain in the editor. Compare latest saved version
  reads the newest content without changing the editor or its original revision.
  This cannot silently rebase a full-document write over someone else's changes.
  Discard local edits and reload is explicit. After a lost response, comparison
  may show identical content; reload to recover the current revision. No private
  drafts are persisted to browser storage.

### Founder checklist — only after a separately authorized later deployment

1. Reopen a synthetic draft with paragraphs, relationship rows, private notes,
   weekly notes and split/overnight hours. Edit/save/reopen; verify all survive.
2. Enter an invalid time, save, follow the field error, correct it and save. Copy
   a day, cancel/accept replacement, and verify every span/note. Clear weekly hours
   deliberately and verify holiday notes remain. Unknown must not become closed.
3. Change a caption, provoke a second-tab conflict, and check your text survives.
   Compare the saved value before explicit replacement. Reorder/cover/save/reopen;
   verify stable images and private/public boundaries, including an unpublished shop.
4. With unsaved shop text, open Review: preview must show the saved text and say
   edits are excluded. Save privately; check public content/artwork is unchanged.
5. Save against a stale revision; compare without losing local edits or changing
   the revision. Reload only deliberately. Check leaving with dirty text/caption
   or pending upload asks first, keyboard focus, labels and narrow-screen overflow.
6. Change saved coordinates: confirmation must invalidate; previously reviewed C3
   rows require re-review. Saving text or arranging media never publishes a shop,
   activates artwork or changes collected impressions. Existing role denial remains.

Technical evidence belongs in the D1 PR. Actual public-renderer
preview and integrated pending-media/artwork review remain in Package D. Combined
C2+C3 founder testing continues independently; it is not implied by CI.

## D2 dated hours and import file feedback — PR only

The Visit details editor accepts dated exception rows alongside weekly hours.
Enter a shop-local date, choose Unknown/Open/Closed, and optionally enter paired
24-hour times and a note. Two open rows on one date create split periods; an
earlier closing time means the following day. A closed date stands alone. The
weekly rows, general holiday note and pre-existing shop records remain intact.
Save privately, then deliberately publish the shop text for the date entries to
appear under “Before you go” on the public detail. The read-only saved-text
preview and C3 saved/public comparison include exceptions; public-renderer parity
and integrated media/artwork review remain separate D work.

The import picker displays the successfully loaded filename independently of its
cleared native file input, so the same filename can be reselected after editing.
Selecting a replacement updates the display; starting a new batch or reopening
another batch restores “No file chosen”. Import mapping and publication are unchanged.


## D3 saved public-page preview — PR checkpoint

D2 is merged in #96 and founder-reported generally working. D3 replaces the
separate text mockup with the public shop renderer, including approved gallery
and logo, in a real Mobile (360 px) or Desktop (1280 px) viewport. On a narrow
screen the desktop frame scrolls sideways; it does not widen the editor. Refresh
preview rereads the saved revision and current approved images. A changed saved
revision requires reloading/reviewing the shop. This action does not save, publish
or activate anything. Optional private images remain in Photos & logo, and stamp
choices remain in Stamp. Combined pending-media review/publication is still D work.

After a separately authorized deployment:

1. Open a synthetic shop with complete saved location/timezone/type and story,
   multiple experiences, split/overnight/dated hours, one approved photo/logo and
   one private photo. Choose Review, then Mobile and Desktop. Check the familiar
   public layout, approved gallery and logo, full images/captions and readable
   hours. Open/close a photo with keyboard and Escape; the editor should fit your
   phone. Nearby/account state and the future review date are explicitly omitted.
2. Keep a text change unsaved, then open Review. The frame must show saved text;
   save privately to include it. Public content/artwork must remain unchanged.
3. Confirm internal notes/reference links/evidence notes and private images are
   absent in the frame. Save/Collect/Directions do not act from this preview.
4. Save a newer revision in a second tab, then Refresh preview in the old tab.
   Expect the changed-version notice, with no silent rebase or publication.
5. A name-only draft shows its saved name and an incomplete-preview explanation.
   Use the existing Fix actions to complete known facts; do not fabricate them.
6. Sign out or use an ordinary account: direct preview links reveal no private
   content. Image delivery retains its existing live editor/admin check.

A small read-only vocabulary ordering migration is included, with no catalogue
row changes. It has not been applied to hosted projects by this work. Map tiles
reported by the founder are tracked separately in #97; D3 makes no map-fix claim.


## D4a media/artwork comparison — PR checkpoint

Open **Review → Compare saved images and artwork**. Approved photos start included;
select private photos to compare in saved gallery order, one logo and an active
or PNG-ready draft stamp. Inspect gallery zoom/captions and the existing three
stamp sizes. The generated default remains a valid choice. Choices are temporary,
with no catalogue, media, stamp or collection writes. The saved public-page frame
below continues to show approved images only.

**Manage photos & logo** and **Manage stamp artwork** open the established tools
for explicit publication/activation. Leaving Review, reloading the comparison or
saving a new shop revision resets comparison choices. Reload after changes in
another tab. A changed saved shop requires **Reload saved version** before another
comparison; failed or denied reads show an error with no partial content.

After a separately authorized deployment, check on mobile and desktop:
1. Try private photos and a replacement logo, open/close gallery zoom, then inspect
   a saved stamp PNG and its credit. Confirm approved/default art is preserved.
2. Confirm choices make no public changes, and D3's public-page frame excludes
   the private choices. Save/publish shop and artwork activation remain separate.
3. Reload or leave/reopen Review: choices reset to approved/current selections.
4. Save in a second tab before reloading the comparison: expect a stale-version
   notice and deliberate reload of the saved shop. Denied/failed media reads must
   not show a partial gallery as a completed comparison.
5. Check keyboard labels/focus, image failure messages and narrow-screen overflow.

Combined publication, durable revision-bound media/artwork decisions and recovery
remain within Package D. This checkpoint does not claim hosted/founder acceptance.

## D4b selected page and collection-artwork preview

Within **Review → Compare saved images and artwork**, choose the photos, logo
and saved stamp, then **Preview these choices on the page**. This opens the real
shop-page layout with those images. Use **Selected mobile / Selected desktop**
and scroll inside the frame. The stamp appears separately below the page with
its existing List / Passport / Detail views and credit; it is not added to the
public header. The approved-only preview remains below for comparison.

After a separately approved deployment, check:
1. Select a private photo, replacement logo and PNG-ready stamp. Open the selected
   preview; inspect the saved caption, gallery zoom/Escape, logo proportions and
   exact stamp/credit in both widths. No unsaved shop text or internal notes appear.
2. Change a photo/logo choice: the selected frame updates. The approved-only frame
   and actual public shop stay unchanged. Save/publish/activate remain separate.
3. Change a saved caption, media status or active stamp in another tab. **Refresh
   selected preview** must show a changed-media notice, without newer/partial
   content. **Reload media comparison**, inspect again and deliberately reselect.
4. Reload or leave Review: temporary choices and the selected frame reset. Sign
   out: private content disappears. A standalone selected-preview link cannot
   recover these in-memory choices.

No hosted migration is required. Durable revision-bound review and recoverable
combined publication remain within Package D. Technical checks do not establish
founder phone acceptance of this preview or #104's HDR upload support.

## D4c — remember reviewed choices (after approved migration/deployment)

In **Review**, choose the saved private photos, logo and stamp you want to compare.
Use **Preview these choices on the page** to inspect them, then **Save reviewed
choices**. Returning to Review or reloading restores your saved choices for your
account. Saving the review publishes nothing; existing publication/activation
buttons remain separate.

If any underlying saved shop/gallery/artwork content changes, the next reload
shows **Review again**. Your old choices remain visible so you can check them
against the new content and deliberately save another review. Removed/unavailable
choices require replacement or **Clear unavailable choices**; the app does not
pick replacements for you. If another tab changes content or your saved review
while you are looking at it, saving is rejected: reload the comparison and review
again. If the save response is lost, reload to check whether it was saved.

Founder checklist (phone acceptance remains separate from CI):
1. Select a private photo, replacement logo and stamp. Save reviewed choices;
   leave Review and return, then reload the page. Check all three are remembered.
2. Change a saved caption or shop detail in another tab. Reload Review and check
   **Review again** appears with the old choices retained. Inspect and save again.
3. Change content in another tab without reloading the first tab; change a choice
   there and try saving. It should ask you to reload/re-review.
4. Confirm the live shop and active stamp did not change just from saving review.
   Sign out; private review choices should disappear from the screen.

This checkpoint adds private review tables/RPCs only. Merge, migration and staging
deployment each require founder approval; no hosted data is reset or seeded.
Combined publication with recoverable outcomes remains unfinished Package D work.


## Package D4d — desktop combined publication

Starting-state verification on 29 September: #108 merged at `6e95e14`; main CI
36548107732 passed. Latest successful staging deployment is still 36379655930,
and hosted staging migration inventory ends at `20260925105642`. D4c is therefore
not deployed/applied. No hosted changes were made during D4d implementation.
Approve/apply D4c then D4d migrations before deploying the reviewed combined build.
Migration files are additive; do not reset or seed hosted data.

On PC, save shop edits and confirm its saved position in **Location**. In
**Review**, select saved private photos/logo/stamp, inspect the selected page and
exact stamp preview, then **Save reviewed choices**. An admin may now choose
**Publish reviewed shop and choices** and confirm inline. Approved photos stay;
a selected logo replaces the current logo; no logo selection keeps it. No stamp
selection keeps the active design. The old shop-only publish remains separate.

A recorded result lists shop/stamp/photos/logo separately. **Partly published**
means successful parts are live; failed parts remain unchanged. If the response
is lost, **Check publication outcome** or reload. **Retry unfinished parts** skips
successes and checks the saved content again. If content changed, reload the saved
version, inspect the new snapshot and save a new review. Never infer success from
a network error or retry a different set without reviewing it. The displayed
outcome describes that attempt, not the live state after subsequent edits.

Desktop founder checklist after approved migration/deployment:
1. Pick one private photo, replacement logo and stamp, save the review. Cancel
   combined publication once: the live page must stay unchanged.
2. Confirm publication. Expect each part marked Done; reload the editor and check
   the public shop's photo/logo plus the current stamp in Stamp. Older Passport
   impressions should retain their original artwork.
3. Change a saved caption/detail in a second tab, then publish the first tab's old
   review: expect reload/re-review, with no surprise publication.
4. Reload after publication: **Check publication outcome** should show the same
   result. If a real partial failure occurs, retry only unfinished parts; do not
   deliberately break hosted services. Failure/lost-response coverage is automated.

Founder admin acceptance is on PC. Automated coverage continues across desktop,
tablet and both mobile viewports; public field/device/launch acceptance is separate.

### Related shops

In **Shop & story**, search for an existing shop and add it to **Related shops**.
Choose **Branch** or **Related shop**; the label is shared on both sides. Different
branch names may show a helpful, non-blocking note. **Show on this shop's public
page** affects only this page. The other shop gets a private backlink after Save;
open that shop separately if its backlink should be public. Use the existing
Save/Publish flow. Another open editor may need to reload after a reciprocal edit.

Nearby takes priority. When a linked shop is already in the actual Nearby list,
the display switch is off/disabled; the information control explains why. If it
later leaves Nearby, enable display deliberately and publish again. It does not
switch itself back on. Only published target listings can appear publicly.

**Remove** removes both links when saved, and public links when published. Turn
off public display instead to hide only one side. No extra confirmation is added.

Founder staging check after an approved migration/deployment: link two synthetic
shops far enough apart that neither appears in Nearby; publish one side and check
its card/name/place/tag. Confirm the other side is still hidden and its unrelated
private edits remain. Enable/publish the other side, then hide one side and remove
the pair. Check that a Nearby target has a disabled switch and no duplicate card.
On a narrow viewport Related shops follows Nearby; on desktop it is in the left
column. Actual founder acceptance remains separate from automated checks.

## Geographic seals — revised founder acceptance

After an authorized staging migration/deployment, open **Shops → Stamps & seals**
(`/admin/seals`). The landing page lists name, Country/Locality scope, place,
published version and Edit. Use search/country/scope filters and Previous/Next
for large catalogues. Add new is at the top right.

1. Choose **Add new seal**, enter the name, select Country or Locality and its
   place. Singapore country and Singapore locality are separate entries.
2. For a generated cartouche choose its ink. For an upload choose its truthful
   origin, PNG or SVG, and optional creator name/link. A link needs a name.
3. **Save privately** uploads selected artwork and opens the saved editor.
   Inspect the saved design, then **Publish saved seal**. Save alone awards nothing.
4. **Version history** shows every published design with name, origin, creator
   name/link and ink. Publishing changed artwork retains the earlier version.
5. Check Passport with earlier verified visits. Shops qualify automatically by
   their published geography: two distinct shops per locality, five per country,
   or all eligible shops when fewer exist. There is no shop selection step.
6. Move a synthetic shop's locality through ordinary shop Save/Publish. Its future
   eligibility follows the new locality. Already-earned seals remain collected.
7. Change a seal's design/name/credit, save and publish. Existing collectors keep
   their old design and credit; new collectors receive the current version.
   Unpublish and verify old impressions remain in List and Book.

PNG accepts RGB/RGBA exports up to 2048 px per side and 5 MiB. If a file named
`.png` contains JPEG data, the uploader explains the mismatch: export an actual
PNG from the image editor, then select it and save again. Renaming does not convert
the format; saved seal details are retained after a rejected upload. SVG accepts a
self-contained static path/shape/text export up to 512 KiB with a viewBox up to
2048 units per side; export text as paths if an unavailable font matters. Scripts,
CSS, external links/resources, embedded images and unsupported exports are
rejected. Safe inline presentation styles, XML declarations and comments are accepted.
SVG uses the selected Ink in the editor preview and newly published versions;
transparent areas remain clear. PNG keeps its original colours. Saving an older
uploaded design adopts the new SVG ink treatment; earlier published versions and
already-collected impressions keep their original appearance. Use a transparent
SVG background: opaque white shapes are painted areas and take the chosen ink too.
No founder acceptance or hosted deployment is claimed by these instructions.


## Default shop seal designs

In a shop's **Stamp** section, **Create stamp version** (or **Fix the current
artwork** once it has an active stamp) **→ Stamp design → Default seal** shows the proposed design. Choose a shape/ink, or use **Randomise shape and
ink** as often as desired. Both change on each click; the Ink selector remains
available afterward. These local choices are not saved yet.

Use **Save default seal privately**, inspect the saved version, then **Activate
this design (admin) → Confirm activation**. Alternatively select the private seal
in Review and complete the existing reviewed publication flow, including position
confirmation. Reloading shows the exact saved shape/ink in version history.
New collectors get the activated version; existing collectors keep their original.
Existing default/custom artwork is only changed by these explicit actions.
Choose **Uploaded artwork** for the unchanged private PNG/credit workflow.

## New editions of a stamp

Use **Fix the current artwork** for a cleaner export, a corrected credit or another
ink: nobody is offered the stamp again. Use **Editions → Start a new edition** only
for a genuinely new stamp that earlier collectors should be able to collect too.

1. Start the private draft, with a name if it has one. Add the PNG.
2. Check the three sizes, the credit and the outline. To change the artwork,
   discard the draft and start again.
3. **Release this edition (admin)** states what will happen. It takes effect at
   once: the previous edition stops being collectable and stays in every Passport.
4. **Bring back** makes a past edition current again, for example after a festive
   one, or to undo a mistaken release. Stamps already collected always stay.

Releases are off until the server has `STAMP_EDITION_RELEASES=enabled`. Do not set
it before the app version that shows several stamps per shop is live, the edition
migration is applied and the founder approves the first release. After a release,
do not roll the app back past that version. To stop, remove the setting and fix
forward; never delete an edition or an impression.
