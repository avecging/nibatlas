# Private media uploads v1 — M6 WP3

This is the media and stamp-artwork boundary within WP3, not a new package number.
Issue #73 supersedes older MVP paperwork gates. Photo/logo attachment plus the
simplified founder/admin stamp draft → PNG → preview → activation workflow are
specified below. Related issues: #32, #19 and #28. The current illustration guide
supersedes #28's old compact-proof/texture wording.

## HTTP contract

All routes require verified cookie identity and current editor/admin authority.
Every operation also checks/locks the current role in its database transaction.
Only the isolated Worker service client can invoke `media_upload_operation`;
a browser cannot assert a successful validation through PostgREST. The existing
service secret is reused; shop administration continues to use its ordinary
cookie client. Audit reads remain admin-only. Upload sessions belong to their
initiating account; even another editor/admin cannot take over that session.

| Route | Method | Input | Result |
| --- | --- | --- | --- |
| `/api/v1/admin/media/uploads` | POST | JSON manifest below | 201: id, pending status, expiry, null dimensions |
| `/api/v1/admin/media/uploads/[id]` | PUT | `image/png`, or `image/jpeg` for shop photos and logos | Uploaded; must still finalize |
| Same | POST | Empty body | Reads R2 bytes, validates, records validated manifest |
| Same | GET | No query | Private status/expiry/dimensions only; no file bytes |

Mutations require the matching Origin. No query parameters or arbitrary keys,
URLs, approval claims or actor IDs. No public GET, signed URL, anonymous upload,
CORS grant or cache entry. Every response is private/no-store. Raw provider
errors are redacted. UUID knowledge grants no access.

Initiation JSON (max 8 KiB): `shopId`, `purpose` (`shop_photo`, `shop_logo` or `artwork_png`),
`sha256` (64 lowercase hex), `byteSize` (integer, 1–5 MiB), `contentType`
(`image/png`, or `image/jpeg` for shop photos and logos). Photos/logos may omit all
metadata. If supplied, `sourceRef` (1–2000), `rightsBasis` (1–2000), `creditText`
(1–300), `altText` (1–1000) must be nonblank text. Omission stays null; no fake
permission, ownership, licence, credit or description is inserted. Existing
metadata is preserved. A source reference is private text and never fetched.

Artwork additionally requires an uploaded draft `artworkVersionId`. Its manifest
contains only the byte identity/target fields above: `sourceRef`, `rightsBasis`,
`creditText` and `altText` are rejected for `artwork_png` rather than fabricated.
Origin and creator attribution live on the immutable artwork version. Approved
artwork versions cannot be upload targets. Production rejects demo shops; archived
shops cannot receive/finalize new uploads.

## File validation and identity

The supported first-slice PNG subset is 8-bit RGB or RGBA, non-interlaced,
1–2048 px on each axis, at most 5 MiB. IHDR, consecutive nonempty IDAT and IEND
are required, with at most 1024 chunks total. Bounded optional colour/display chunks are
accepted once each, after IHDR and before the first IDAT, in any relative order:

| Chunk | Required payload |
| --- | --- |
| `sRGB` | Exactly 1 byte: rendering intent 0–3; cannot coexist with `iCCP` |
| `gAMA` | Exactly 4 bytes: gamma × 100000, integer 1–2147483647; must be 45455 when `sRGB` is also present |
| `pHYs` | Exactly 9 bytes: two integer pixel densities 0–2147483647 and unit 0 (unspecified) or 1 (metre) |
| `iCCP` | One zlib-compressed ICC profile, at most 128 KiB compressed and 1 MiB decoded, with a valid header |
| `cICP` | Exactly 4 bytes of colour information |
| `cHRM` | Exactly 32 bytes of bounded chromaticity values |

The fixed numeric fields describe colour and pixel density, not location,
timestamps, authorship or arbitrary text. Density never overrides IHDR dimensions
or drives allocations. Rules follow the [PNG specification](https://www.w3.org/TR/png-3/)
sections 5.6, 7.1, 11.3.2.2, 11.3.2.5 and 11.3.4.3; the nonzero gamma requirement
rejects a meaningless declaration rather than silently repairing it.

Validate signature, chunk ordering/bounds, every CRC, deflate completion and
bounded decompression, exact scanline length, all five PNG filter modes, actual
size and SHA-256 over the prepared PNG file, including display chunks. Reject
trailing bytes, unknown critical chunks, palette PNG and animation (`acTL`,
`fcTL`, `fdAT`). Transparency keys (`tRNS`), significant bits (`sBIT`) and HDR
tone-mapping metadata (`mDCV`, `cLLI`) are rejected to avoid changing the image's
appearance. The normal picker removes ancillary export metadata, including
EXIF (`eXIf`), text (`tEXt`, `zTXt`, `iTXt`), timestamps (`tIME`) and unknown
ancillary chunks before computing the upload identity. Colour declarations and
bounded ICC profiles are retained to preserve wide-gamut appearance. It keeps the
compressed image data and decoded pixels intact. The
server validates the prepared file independently; direct callers must send a
prepared PNG. EXIF, text, timestamps and unknown ancillary chunks do not reach
R2. Retained colour profiles can contain profile names or other ICC tag data;
compare the saved preview with the source before activation.
Fixed display declarations are not a guarantee against sensitive content encoded
in pixels. Artwork requires RGBA, 1200 × 800 and transparent pixels.

Transport validation is not evidence of external illustrator approval. Under #73,
MVP activation deliberately does not require maker-mark confirmation, source/SVG
bundles, rights evidence or external sign-off; those commissioning requirements
are deferred to #71. WebP/AVIF, SVG and editable sources are not accepted by this
upload path. JPEG shop-image intake is described below.

A generated upload UUID identifies one immutable file version, separate from the
existing artwork/design identity. Keys are server generated:
`<environment>/media/<upload UUID>/v1/<sha256>.png`. Future replacement bytes get a
new upload UUID/key; later attachment points at the existing artwork version or
shop-image model. No slug, filename or user key becomes storage identity. No
existing artwork key, approval record, stamp or collected snapshot is changed.

The Worker validates before writing through the private binding and rechecks the
role after transfer/validation. R2 uses conditional creation (`If-None-Match: *`)
so a retry cannot overwrite an object. Finalization retrieves and independently
validates actual object bytes; no client-reported ETag/checksum is trusted as proof.
It then commits the manifest with its audit event and live role locked through
commit. Like any external write, an already-authorized R2 write may finish while
revocation races; it remains private and finalization checks the current role
again. There is no long-lived upload bearer URL after revocation.

## Logo picker preparation

The photo/logo picker detects PNG/JPEG from bytes rather than trusting a filename
or browser MIME hint. This chooses a transport path only; the server still fully
validates all uploaded bytes. No filename enters the storage identity.

For PNG logos, the browser first checks the 5 MiB input limit, IHDR dimensions
(8192 px per axis / 24 MP) and bounded static chunk structure, then decodes the
image. Animated PNG is refused. It renders a static PNG at at most 1024 px on the
longest edge, retaining the aspect ratio (whole-pixel rounding), transparency and
small-image size, without crop/stretch/upscale. The canvas export removes source
metadata; the server independently checks the exported PNG. The upload checksum
and size identify this prepared PNG, cached for retries, not the source file.
The selected PNG preview uses those prepared bytes only after bounded decoding.
JPEG photos and logos use the server pipeline below; their preview appears after processing
and private attachment. Both admin and public logo displays use `object-fit: contain`.
This preparation does not run for photos or stamp artwork; exact stamp dimensions,
transparency, validation, immutable version identity and activation remain intact.

## JPEG shop photos and logos: transformed input and output identity

JPEG is permitted for `shop_photo` and `shop_logo`, never `artwork_png`. Input manifest `sha256`, `byteSize` and
`contentType` describe the exact original bytes. Input remains at most 5 MiB.
Preflight checks JPEG markers/segment and entropy boundaries, exact EOI (no
unindexed trailing bytes), one 8-bit baseline/progressive three-component primary frame, at most
8192 px per axis / 24 million decoded pixels, 4096 markers and 128 scans.
The Cloudflare Images binding performs actual decoding, not signature-only
acceptance. No native Node decoder runs in the Worker.

EXIF IFD0 orientation is bounded and read in memory; GPS/thumbnail/other IFDs are
not followed. All APP/COM metadata is removed before decoding except bounded
ICC segments used for colour conversion and a canonical Adobe APP14 colour hint.
Adobe transform 0 (RGB) and 1 (YCbCr) are supported for three-component frames;
original version/flags are discarded. Duplicate, malformed, unsupported or
post-scan Adobe declarations are rejected. The decoder needs this hint before
the first scan; it never enters the stored PNG.
A bounded phone HDR JPEG subset is also accepted: a CIPA MP Index with exactly
one primary and one contiguous auxiliary JPEG, exact sizes/offsets covering the
whole file, no dependencies or next IFD, and the Adobe HDR gain-map XMP namespace
in both images. The auxiliary may have one or three components, must fit within
the primary dimensions, and may contain one fixed version-only MP Attribute IFD.
Nested indexes, additional pictures, gaps, overlaps and appended bytes are rejected.
Both frames receive structural/resource preflight; only the ordinary primary is
sent to Images. The auxiliary and all gain-map metadata are discarded. This stores
a standard-range photo, not an HDR rendition. The original 5 MiB / 24 MP / 8192-axis
primary limits and output limits remain unchanged. The discarded auxiliary is not
decoded or persisted; its marker/scan limits are bounded separately.
See [Android's format specification](https://developer.android.com/media/platform/hdr-image-format)
for the primary/auxiliary layout. This is not general MPO or motion-photo support.
Other multiple-picture/MPO, CMYK/YCCK,
grayscale, lossless/arithmetic/12-bit exports, malformed orientation/ICC sequences
and non-JPEG formats are unsupported. Ordinary baseline/progressive RGB JPEG
exports are supported. See the runbook for plain-language export guidance.

The binding decodes/resizes using only the longest-axis constraint, to a maximum
1024 px longest edge, with no upscaling/cropping. The Worker checks that long edge
exactly and accepts floor/ceiling whole-pixel rounding of the proportional short
edge, then uses the validated decoded dimensions for pixel buffers and orientation.
The Worker independently
validates/decompresses the returned PNG, applies all eight EXIF orientations to
pixels, and emits an RGBA PNG with **only IHDR, IDAT, IEND**. It validates this
output before any persistence. Sensitive/arbitrary metadata is therefore neither
persisted as an original nor copied into the final PNG. Input decoded resource
budget is 24 MP at the Images service; Worker output pixel buffers are bounded by
1024 × 1024 × 4 bytes each and all byte streams by 5 MiB. PNG paths keep their
original 2048-axis and PR #63 validation rules.

JPEG receipts initially have no storage key. A service-only `prepare` operation
reserves `output_sha256`, `output_byte_size`, `output_width`, `output_height`,
`output_content_type=image/png` and the key based on the **output** checksum.
It rechecks/locks current role, uploader, environment, expiry and target, and adds
an audit fingerprint. Input identity and a reserved output cannot be replaced.
Repeated prepare of the exact same output is a no-op; different output conflicts.
Only after this reservation does the Worker write the processed PNG conditionally.
The original JPEG is never written to R2, even temporarily. No public URL or cache
is used for processing. Browser-supplied output fields are rejected.

Finalization reads/decompresses actual R2 bytes without trusting the processor,
client or R2 ETag. It checks PNG MIME, output checksum/size and dimensions against
the reservation before the live-role transactional/audited finalization. Original
`sha256` is never compared as the checksum of transformed PNG bytes. Existing PNG
sessions retain their original storage keys/checksums and need no backfill.

Production API reference: [Images Workers binding](https://developers.cloudflare.com/images/optimization/binding/).
Local emulation has lower fidelity and does not prove remote decoding behavior;
actual staging verification remains a release gate. See
[processing/retry/setup details](../runbooks/media-uploads.md#jpeg-photo-intake--same-wp3-separate-from-artwork).

## Failure and recovery

- 400 malformed contract; 401 signed out; 403 role/origin denied; 404 unknown,
  other-account or wrong-environment upload; 409 missing object/already finalized
  PUT; 410 expired pending upload; 422 invalid bytes/target/metadata; 429 initiation
  limit; 503 storage/database/Images unavailable or decoder failure. Database-detected expiry during a
  finalization race is 422. Finalization bodies with data are rejected.
- Initiation limit: 100 manifests per account per rolling 24 hours, serialized
  through a dedicated per-actor transaction advisory lock across environments.
  Media transport and gallery operations use shared live-role locks, compatible
  with catalogue saves while still blocking concurrent role changes. Existing
  shop/receipt locks preserve attachment and publication serialization.
  Maximum newly accepted bytes is therefore 500 MiB/day.
- Pending uploads expire after 24 hours. GET still reports their expiry; they
  cannot finalize. Initiate again for a new attempt. No multipart upload exists.
- Missing, invalid or interrupted uploads never become validated or public.
  Retry the same exact PUT, then POST finalize. For JPEG, try finalization first
  after a lost successful PUT response; a changed processed checksum requires a
  new upload rather than replacing the reserved output. If a response is lost, GET the
  UUID first. A completed finalization POST is idempotent and adds no new audit.
- R2 and Postgres cannot share one transaction. If R2 succeeds but finalization
  fails, the file stays private and the manifest stays pending. Retry within the
  expiry. See the runbook for selective cleanup; do not use a blanket lifecycle
  deletion rule over keys that may later be attached to approved artwork.
- Validated manifests cannot be edited/deleted. Canonical initiation, JPEG output reservation and final
  metadata transitions append fingerprints and the verified actor to the existing
  audit in the same transaction. No filenames, rights text, evidence or bytes in
  audit summaries. Direct table writes and truncate are denied to API roles.

## Photo/logo attachment and deliberate delivery (#73)

| Route | Method | Input / output |
| --- | --- | --- |
| `/api/v1/admin/shops/[shopId]/media` | GET | At most 50 attached images, safe metadata/status/revision |
| Same | POST | `{action:"attach",id:<validated upload UUID>}` saves privately and is idempotent |
| Same | POST | `{action:"publish" or "hide",id:<image UUID>,revision:<32 hex>}`; admin only |
| Same plus `/[imageId]` | GET | Private attached PNG preview; editor/admin |
| `/api/v1/shops/[shopId]/media` | GET | Approved image metadata for a published shop |
| Same plus `/[imageId]` | GET | Approved PNG bytes for a published shop |

`shopId` is a UUID, including on the public media subroute (the surrounding
shop detail route uses a slug). The Worker alone invokes `shop_media_operation`;
no browser/anonymous role may invoke it or read/write `shop_images` directly.
Mutations require same-origin JSON, at most 2 KiB, strict fields/UUIDs and no
queries. Publish/hide require both HTTP and locked live database admin role.
Attachment checks initiating uploader, exact shop/environment, validated receipt
and current non-archived target. It copies only actual stored dimensions/key and
existing optional alt/credit/rights fields. Private sourceRef stays on the receipt;
it is not silently reclassified as a source URL. No expiry applies after validation.

Each shop holds at most 50 receipt attachments in this bounded MVP slice,
including retained private/replaced items. There is no deletion or reordering UI.
Publishing a logo hides the previous approved logo **in the same environment**;
its attachment, bytes and metadata remain intact. Photo publication is independent.
Saving never publishes. Media status is separate from catalogue working-copy
publication: approved media becomes publicly reachable when the shop is published.
Changes append verified-actor/fingerprint audit records. Receipt/attachment
identities are immutable and no existing artwork or collection is changed.

Public projection returns only id/kind/dimensions/altText/optional creditText.
Missing alt text becomes `Photo of <shop name>` or `<shop name> logo`; it does not
invent pictured details or authorship. Existing metadata is preserved. Old image
rows without validated receipt links stay stored but are not delivered here.
Every byte request resolves current shop publication/image approval/environment,
reads private R2, then rechecks access before response. PNG responses use nosniff,
CSP and private/no-store headers; no raw bucket URL, provider key, redirect, public
image proxy or persistent cache is exposed. Already downloaded pixels cannot be
retracted by hiding; new requests are denied. Private preview is attached media
only and permits current editors/admins, not just the original uploader.

Database statement/lock timeouts return `503 media_busy` without provider details.
Reload a failed image list; retry selected uploads with their existing session
and exact bytes. Do not automatically retry ambiguous publication mutations.

The photo and logo pickers can prepare and transfer files concurrently, including
while catalogue details are saving. Each picker keeps its own upload identity and
retry state. Attachment responses are applied in order so an older gallery
snapshot cannot discard the other image. Reload, caption/order, publication and
deletion controls wait for the active transfers to finish; each image stays private
until an admin explicitly shows it. Database shop/revision locks still protect
conflicting writes to the same record; unrelated shop saves do not lock media out
through the actor's shared role check.

Errors: 400 malformed; 401 identity; 403 role/origin; 404 absent/nonpublic/wrong
environment; 409 stale revision; 422 wrong/unvalidated target; 429 50-image limit;
503 unavailable. Reload after a lost publication response. Upload retry first
attempts finalization, then resends only if incomplete. Expired/conflicting upload
IDs are cleared so the next Save creates a new session for the selected file.

## Stamp artwork workflow — issue #73

`/api/v1/admin/shops/[shop]/stamp` lists versions and creates uploaded drafts
with explicit `founder_created`, `ai_assisted` or `commissioned` origin,
optional creator name, optional HTTP(S) creator link and ink. A supplied link requires a name. The normal file picker sends
a 1200 × 800 transparent PNG through the private upload transport, then attaches
the validated receipt. The admin surface previews the exact PNG at list,
Passport and detail sizes before activation.

`/api/v1/admin/shops/[shop]/stamp/editions` manages collectible editions (#70).
GET returns `{editions, releaseEnabled}`. POST actions, all same-origin:

- `create {label?, origin, creatorName?, creatorUrl?, ink}`: one private draft per
  published shop. Its PNG uses the same upload and `attach` as other versions.
- `outline {versionId}`: the server draws the outline from the stored PNG. The
  request cannot supply one.
- `discard {stampId}`: drafts only.
- `release {stampId, revision, currentStampId}`: admin only, for a draft or a past
  edition. Refused with 409 `releases_off` unless the server has
  `STAMP_EDITION_RELEASES=enabled`, `revision_conflict` if this edition changed or another is now current,
  and `duplicate_artwork` if another edition has the same file.

Responses say whether an edition has been collected, never how often. The older
`/stamp` route lists and changes only the current edition.

Activation is admin-only, revision-checked and explicit. It approves the attached
version and advances `stamps.current_design_version` on the same stamp identity.
Old approved versions and collection snapshots are never overwritten. Custom
art is delivered only to a reader whose own impression has that exact version,
whether it is current or historical. Current art is not public.
New uploaded impressions render their exact PNG and public credit as
`created by: name`, with the name linked only when a safe link exists. Legacy
commissioned snapshots and credits remain intact; their provider keys have not
been migrated to this delivery path, so they show an artwork-unavailable message
rather than substituted artwork. Public shop detail carries no artwork (issue #70, phase 2); the exact collected
artwork appears in ceremony and Passport list/book/detail.

This MVP keeps at most 50 versions per shop, including retained defaults and
history. Further draft creation returns `429 stamp_limit` before committing;
existing versions remain readable and activatable. There is no deletion UI.

Generated defaults remain valid. B1 adds `POST` to the existing stamp route with
exactly `{action:"ensure_default"}`. Editors/admins may prepare a default for an
older shop with no stamp. Same-origin/body/role/environment checks apply, and the
SQL operation locks the live role then shop before checking existing identities.
Any existing stamp makes this a no-op, including retired/custom/draft identities;
it cannot replace or reactivate art. No-op retries create no audit rows. Reads
remain read-only. Missing/archived/wrong-environment targets are rejected.

New catalogue creation initializes the default in its own transaction without
calling R2 or this HTTP route. The private helper records the actual account on
all stamp/artwork audit writes. Stored `templateData` (shop tier + supported motif)
is included only for generated rows in the private list; storage keys/evidence
are not exposed. The UI reuses `StampArt`, reading the stored motif and ink, with
only saved known locality/country labels. Unknown geography stays blank; actual
collection geography is snapshotted on issuance. Ordinary renames do not generate
artwork versions. Existing older API responses without template data remain
readable and do not receive an invented preview.

New defaults use frozen `shop-seal-v1` with `templateData` containing `tier:shop`,
a supported legacy `motif`, `template:shop-seal-v1`, and `shape` (`shield`, `oval`,
`rectangle`). Shape is selected blindly by the `shape:stamp-<shop UUID>` FNV-1a
namespace, independently of the established ink/motif namespaces, then saved.
The approval reference `system-generated-default:shop-seal-v1` describes system
initialization, not external artist approval or catalogue field verification.
No existing row is backfilled; absent template/shape retains the original renderer.

`POST {action:"create_generated",shape,ink,baseVersionId,baseRevision}` saves a
new private generated version on the same stamp identity. Both base fields are
explicitly null only when no active artwork exists. Otherwise the exact loaded
active version/revision is required; stale choices return `409 revision_conflict`.
Only editor/admin accounts can save; the SQL boundary rechecks current authority,
environment and shop under locks. Identical existing private drafts from the same
validated base ID/revision are reused on retry without additional versions/audit.
A changed active base creates a new version even if an older draft matches the design. The shared 50-version bound applies.
Randomise is local only and chooses a different shape AND ink on every click;
manual shape/ink selectors remain available. No request is sent until Save.
Uploaded artwork has no randomisation controls and keeps its existing contract.

The existing admin-only revision-checked activation accepts a generated draft
without a PNG receipt. It approves an additive version and advances the same
stamp identity; old approved versions stay immutable. Generated drafts are also
eligible for exact saved review/preview and combined publication, retaining its
position confirmation, revision binding and shop/stamp rollback unit. Upload
receipts remain mandatory for uploaded versions. Shape/template join the private
review allowlist/fingerprint and public/issued snapshot decoders. Names/geography
continue to use saved shop details, while issued impressions retain their snapshots.
Unique `(user_id, stamp_id)` duplicate
protection is unchanged, so collecting a later design again is still deferred to
#70. Commissioning/source/SVG/sign-off requirements are #71 and photo metadata is
#72. Imports remain WP4. Remote JPEG, photo/logo display, and the new stamp flow
still need post-merge staging acceptance; passing local/CI checks does not claim
that device/runtime acceptance.

### B2a optional credit and compatibility

New uploaded drafts may omit creatorName/creatorUrl. Blank optional UI credit is
normalized to absence before the service operation. Supplying a link requires a
nonblank name (at most 300 characters); new links must parse as HTTP(S) URLs and
fit 2000 characters. SQL independently enforces the conditional name/link shape.
Approval still requires an attached validated receipt and immutable PNG identity,
admin authority and a current revision. No commissioning paperwork is added.

Uploaded collection snapshots may omit both credit fields or hold JSON nulls.
The authoritative-art trigger still compares their exact values against the
approved version. Existing artwork, original credits, collection snapshots,
duplicate protection, locks and audit remain unchanged; migrations do not rewrite
any history. Older previously accepted HTTP(S)-prefix links remain readable;
rendering omits an unusable link while retaining its original name and snapshot.
No name means no invented credit or claim that uploaded work was generated.

## B3 image management

Admin media responses advertise `capabilities: ["remove","arrange"]`. These are
service capabilities; the UI additionally requires a confirmed admin role.
`remove` uses `{action,id,revision}` with the existing 32-character image token.
It soft-removes both private and public images by marking the immutable attachment
rejected. Removed images disappear from both lists and both byte routes; their
receipts cannot be reattached or revived. Receipts/bytes remain private for audit
and still count toward the existing 50-attachment lifetime cap. No stamp or
impression changes. Archived shops refuse removal; stale tokens return 409.

`arrange` takes `{action:"arrange",order:[id,...],captions:{id:textOrNull},revisions:{id:token}}`.
The complete current gallery (photos and logos) must appear exactly once, with a
revision for each image. Caption keys may be a subset; omission preserves,
null/blank clears, and text is at most 300 characters. Same-origin admin-only HTTP
forwards a bounded request to service-only `shop_media_arrange`. SQL validates the
whole environment-specific gallery under the shop/current-role lock before an
atomic audited update. Missing/unknown/duplicate IDs return 422; stale image
revisions return 409. Neither action publishes any private image.

`sort_order` already existed in the catalogue foundation; only `caption` is a new
column. Lists now use `sort_order,created_at,id` and expose `sortOrder` and
`caption`. The first public photo is the public cover. The admin's first photo
only becomes that cover if explicitly shown; private photos stay private. New
attachments append after existing positions. Captions and ordering on approved
images change the public gallery immediately. Captions render as escaped text,
separately from preserved credit. Normal catalogue saves still publish no media.

D1 changes only editor recovery/presentation: stable image IDs key caption inputs.
A gallery refresh retains unsaved caption text; a changed saved caption is shown
alongside it and replacement is deliberate. Arrange still binds every latest
image revision and never grants publication. No API, schema, retention, upload
metadata or authorization changes are introduced by this UI slice.

## Shared upload field and recovery

Photos, logos, stamp PNGs and CSV/JSON selection share `UploadField`. Private media
transfers share `usePrivateUpload`: purpose-specific preparation and attachment
remain separate. Stamp bytes are never normalized; MIME is detected from PNG bytes.
The visible filename is owned by the field, with named help/error feedback,
preparing/saving/saved states, clear and retry. No fake percentage is shown.
Local previews are limited to PNGs with an IHDR bounded to 2048 px per axis;
JPEG previews use the saved server-validated image. Logo PNG normalization remains
unchanged. CSV/JSON is parsed locally, has separate size/format rules and never
uses the image transfer hook.

A selected media file remains pending until attachment succeeds. Prepared bytes
and the immutable upload ID survive a retry; finalization is attempted before any
repeat PUT. Expired/conflicting sessions start a new ID with the same prepared
bytes. Replacement/clear is disabled during transfer. Unmount aborts transport,
and a late preparation result cannot start an upload. The shop footer identifies
unsaved media separately from saved shop fields, and leaving either media section
warns before discarding pending work. Upload/attachment never publishes an image
or activates stamp artwork.


### D4d combined publication consumer

The explicit admin-only combined action in `admin-shops-v1.md` now consumes a
current durable review and reuses these revision-checked writers. It does not
publish via save/upload/preview. Shop and selected stamp form a rollback unit;
selected photos and logo have durable, recoverable individual outcomes. Null
choices never hide/deactivate content; historical versions/impressions remain
immutable. Existing standalone photo/logo publication and stamp activation stay
available with their existing permissions and audit.
