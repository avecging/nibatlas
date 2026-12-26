# Nib Atlas UX Foundation

**Status:** Implementation-ready
**Version:** 1.2
**Last updated:** 4 September 2026

## Experience model

Nib Atlas has two complementary collection surfaces:

- **Map = where I have explored.** Visited geography changes visibly over time.
- **Passport = what I have collected.** Stamps preserve individual place memories.

The map is the primary discovery surface. Passport is the durable personal archive. Me contains conventional profile, account, settings, privacy, help, export/deletion, and sign-out functions. Editorial discovery prompts may complement the map later but do not consume a primary navigation destination. Saved supports trip planning as a global Map-owned mode without becoming a full itinerary tool.

## Information architecture

### Primary navigation

| Destination | Purpose | Authentication |
| --- | --- | --- |
| **Map** | Geographic discovery, results, and global Saved mode | Public; persistent saves require authentication |
| **Passport** | Personal record of shop impressions and derived geographic seals, read as a list or as a book | Required |
| **Me** | Profile, account, settings, privacy, help, export/delete, and sign out | Public shell; personal data requires authentication |

This three-destination structure deliberately keeps Map central and Passport directly accessible. Saved places remain available through a complete cross-location Map mode rather than being duplicated inside Me. Countries and localities visited appear as concise profile geography in Me and as collection structure in Passport. Recent Impressions is deferred unless beta or post-launch evidence shows users want it.

### Route map

| Route | Screen | Access |
| --- | --- | --- |
| `/` | Map, search, filters, results | Public |
| `/shops/[slug]` | Stable shop detail | Public; actions gated |
| `/login` | Email OTP/magic link and Google sign-in | Public |
| `/auth/callback` | Authentication return | Public |
| `/saved` | Global Saved map/list mode with map return | Required |
| `/passport` | Passport overview | Required |
| `/passport/[country]` | Country collection | Required |
| `/passport/[country]/[locality]` | Locality stamps | Required |
| `/me` | Profile, account, settings, privacy controls, help, export/delete, sign out | Public shell; personal data required |
| `/privacy` | Plain-language Privacy Policy | Public |
| `/account` | Compatibility route redirecting to the relevant Me section | Required |
| `/admin` | Founder/editor dashboard | Admin |
| `/admin/about` | About content editor, private preview and publication | Admin only |
| `/admin/shops` | Shop list/import | Admin |
| `/admin/shops/[id]` | Shop and stamp editor | Admin |

## Major user journeys

### First visit: explore without commitment

1. User opens Nib Atlas.
2. A brief dismissible explanation says: “Find fountain pen shops. Visit them. Collect stamps.”
3. The map appears without account or location prompts.
4. User pans to a destination or uses destination search.
5. Shops load for the committed viewport.
6. User selects a cluster, marker, then card.
7. User opens a shop page and decides whether it is worth visiting.

Acceptance intent: a first-time user can reach a credible shop page without creating an account or granting location access.

The map also has a permanent **?** control beside Saved on mobile and at the upper-right on desktop. It opens a dismissible five-slide guide covering discovery, physical check-in, shop/locality/country seals and Passport. It opens only on request, preserves the map and filters beneath it, and uses illustrative impressions without issuing any collection. The brief introductory card remains independently dismissible.

### Near Me

1. User activates **Near Me**.
2. A short pre-permission explanation states why location is needed.
3. On approval, map centres once and searches the area.
4. Manual panning is respected; the map does not recenter automatically.
5. If denied, destination search remains fully functional.

An icon-only location control, labelled **Near me** for assistive technology,
sits at the lower-right of the map above the results sheet. It moves with the
sheet and hides while the sheet is full. Its explanation opens upward, with a
**Use my location** action. It makes one foreground request, never prompts on page load
and never follows the user. Exact coordinates are rounded to a 0.01-degree area
before reaching map state, provider requests, viewport queries or saved return
context. This is an approximate nearby-area view, not a precise location dot.
Cancelling, choosing another destination or moving the map abandons a pending fix.

### Explore anywhere

1. User pans and zooms freely worldwide.
2. Existing results do not continuously refetch while the map moves.
3. After movement settles, the visible bounds refresh after a short debounce.
4. Map and result list update together.

Panning and zooming make no data requests during movement. Browser-chrome resizes
during a gesture must not mark the new view as already searched.

### Search destination or shop

1. User opens search.
2. Search accepts city, neighbourhood, locality, or shop name.
3. Destination results and known shop results are visually distinct.
4. Selecting a destination moves the map, then commits that viewport.
5. Selecting a shop moves/selects the marker and exposes the corresponding card.

### Save a shop

1. User taps Save on a marker card or shop page.
2. If anonymous, a lightweight sign-in sheet opens.
3. After sign-in, the user returns to the same place and the original save intent completes.
4. Saved state updates on marker, card, shop page, and Saved screen.

### Collect an Atlas Stamp

1. At the shop, authenticated user taps **Collect Stamp**.
2. The app explains the one-time location use.
3. Browser supplies a fresh foreground position and reported accuracy.
4. Server validates signed-in identity, nonce, freshness, accuracy, distance, rate limit, and duplicate state.
5. If eligible, user confirms **I am at this shop**.
6. Server commits the immutable collection record.
7. A short stamp-press ceremony appears, in the stamp pop-up described below.
8. The new impression shows shop, locality/country, and local collection date.
9. Marker becomes Visited and Passport updates immediately.

Failure paths:

- Permission denied: explain how to enable it; no stamp issued.
- Accuracy too poor: offer one immediate retry and practical movement advice.
- Outside geofence: show distance-neutral wording with only **Try again** and
  **Cancel**. Retry starts a fresh check; do not expose anti-abuse thresholds.
- Duplicate: show the existing collected date and Passport link.
- Persistent legitimate GPS failure: direct to logged support/manual review; do not silently widen the radius.

### Browse Passport

1. User opens Passport, in the mode they last chose.
2. Overview shows shops visited, stamps, countries, and localities.
3. User opens a country and then a locality — from the list, from the book's
   country/locality index, or from a direct URL.
4. Stamps appear in collection-date order by default. The list keeps one row per
   shop, showing its latest stamp; the book gives every impression its own place.
5. Selecting a stamp enlarges the impression; from there the shop page opens with
   Passport return context preserved, including the page the stamp was on.
6. When artwork has a credited illustrator, the enlarged view names them under
   **Created by**, outside the artwork. The maker mark remains
   inside the artwork exactly where the illustrator placed it.

The interface may show level, collection date, place, translation, full credit
and accessibility text beside an impression. It must not crop, recolour, draw
over, translate over or otherwise alter the approved artwork. List rows, book
pages and the detail view all use the same approved file; they change its display
size only. Artwork seen outside the interface does not identify its level, which
is an accepted consequence of keeping classification out of the illustration.

## Mobile behaviour

### Application shell

- Mobile-first baseline at 360 px width.
- Persistent bottom navigation: Map, Passport, Me.
- Map occupies the full working canvas above navigation.
- Search sits near the top safe area; key actions remain reachable one-handed where feasible.
- Location, zoom, and filter controls do not compete with the results sheet handle.

### Results bottom sheet

Three stable states:

| State | Purpose |
| --- | --- |
| Peek | Shows result count and selected/first card summary while preserving map |
| Half | Browsable cards plus meaningful map context |
| Full | Scrollable list and filters; map remains behind but is not primary |

Rules:

- Tapping a marker raises the sheet to at least Peek and scrolls to its card.
- Tapping the body of a card opens the shop. On touch there is no hover to
  distinguish, and a tap that only selected left nothing visible behind a sheet
  that already covers most of the map.
- Selecting a marker recentres it only enough to reveal it; never reset the
  user's broader viewport.
- Sheet drag must not accidentally pan the map.
- Browser Back closes detail/sheet layers in a predictable order before leaving the map route.
- Map viewport and filter state survive shop-detail navigation.

## Desktop behaviour

- At 1024 px and above, use a map/list split, initially about 65/35.
- Search and filters sit above the coordinated map/list workspace.
- List scroll and map pan are independent.
- Selecting a marker scrolls to and marks its row.
- Hovering a row on a pointer-capable device highlights and synchronises its
  marker; keyboard focus gives the equivalent highlight. Neither is a selection.
- Activating the body of a row opens the shop.
- Shop detail may use a route-level side panel on wide screens, but the stable shop URL remains canonical.
- Passport and Me use centred content layouts rather than forcing map split everywhere.

## Map interactions

### Viewport state

Maintain two bounds:

- `cameraBounds`: what the user currently sees.
- `committedBounds`: bounds used for the displayed result query.

Refresh the settled visible bounds after roughly 400 ms. Do not query every frame;
cancel superseded requests and keep recent exact viewport results briefly.

### Automatic area search

- Settled pan/zoom commits visible bounds and active filters after a short debounce.
- Shows quiet loading without blanking the old result set.
- On failure, retains old results and offers Retry.

### Clusters

- Cluster dense points at broad zoom.
- Cluster tap zooms to expansion bounds.
- Cluster count remains readable against the basemap.
- At low zoom, communicate capped/truncated results and ask users to zoom if necessary.

### Marker/list synchronization

One selected shop ID is shared across map and list. Selection comes from the map:
clicking or tapping a marker selects it and reveals its card. Selection is not
navigation.

A second, transient link runs the other way. Hovering a card on a pointer-capable
device, or giving it keyboard focus, highlights its marker without selecting it,
without moving the camera, and without surviving the pointer or focus leaving.

Opening detail is an explicit action, and on a card it is the card itself:
activating the body of a card opens the shop. Explicit controls inside a card —
**Save** above all — perform their own action and never open the shop.

Persisted marker priority:

1. Visited
2. Saved
3. Unvisited

Selected adds a temporary halo to whichever persisted state applies. Highlighted
adds a lighter ring, distinct from the selection halo because it means something
different and does not persist.

Where the highlighted shop's own marker is clustered away at the current zoom,
the cluster standing for it takes the ring. Clustering is never rearranged to
suit a hover: the answer is where the shop is, not a marker that appears and
disappears under the pointer.

### Filters

Visit status is a segment, always visible beside the results:

- All
- Unvisited
- Saved
- Visited

The four choices are **independent sets**, not four points on one axis:

- **Unvisited** — not in the visited set. A shop the reader has saved but not yet
  been to is in it.
- **Saved** — in the saved set, whether visited or not.
- **Visited** — in the visited set, whether saved or not.

Marker priority is a separate, presentation-only rule and is unchanged: visited
outranks saved outranks unvisited. A card draws no "not visited" badge; see
*Shop card hierarchy*.

Shop type and availability live behind one labelled **Filters** button that opens
a drawer:

- Shop type — Fountain Pen Specialist, Stationery Store, Vintage / Used,
  Nib / Repair Services.
- Availability — Any recorded status, Recorded as open, Hide recorded closures.
  This filters the operational status a record carries. Opening hours are not
  modelled, current availability is never inferred from partial hours, and
  nothing here may read as *Open now*.

The button carries a badge counting the criteria applied inside the drawer. The
segment is not counted there because it is already on screen.

**How a filter commits:**

- The **visit segment** is a top-level control. Pressing it is its commit: it is
  decided over the result set already in hand, so it lands whole and at once.
- The **drawer is a transaction.** Shop type and availability are edited as a
  draft and commit together on **Apply filters**, which also closes the drawer.
  Closing or cancelling discards the draft. **Clear** inside the drawer clears
  the draft controls it holds — shop type and availability, never the segment
  outside it; applying that cleared state updates the results.

One commit action, never a partial one: availability must not land while a shop
type is still waiting on a query. The drawer shows the number of matching shops
for the current draft whenever it can be counted exactly from the results already
loaded, and says nothing rather than guessing when it cannot — a draft that
widens the committed shop types, or a truncated result set.

If the camera has moved, applying filters commits those bounds and filters
together, cancelling the pending automatic refresh.

Clearing every applied filter, the segment included, is one action from outside
the drawer.

## Shop discovery

### Shop card hierarchy

1. Shop name, which is also the link that opens the shop.
2. Locality/neighbourhood and primary type.
3. One useful specialty/service line.
4. Operational status, in three levels of attention: a success green for `Open`,
   the filled amber for a confirmed closure, a softer amber outline for
   `Status not confirmed`. This is about the shop, and stays separate from the
   reader's own state below.
5. Visited, when it applies. Saved is carried by the card's own **Save** control,
   which states it in text, icon and pressed state. Neither is drawn when it does
   not apply: there is no "not visited" badge. The staging finding was that these
   two and their absence were conflated into one pill; they are three separate
   facts, and one of them is an absence.
6. Primary image where rights are known.

### Shop page hierarchy

1. Identity and visit state.
2. Why it may be worth visiting: specialties, services, notable focus.
3. Practical visit information: address, hours, appointment needs, accessibility, official links.
4. Brands carried as supporting information, with freshness caveat where needed.
5. Save, external directions/official site, and Collect Stamp actions.
6. Data freshness and report-information link.

Do not centre ratings, user-generated review prose, stock claims, or e-commerce actions.

## Secondary discovery prompts

Editorial or rule-based prompts may later complement Map, including Near You, Cities and Localities to Explore, Recently Added, Worth a Detour, Independent Shops, and Nib & Repair Specialists. They are not a primary navigation destination in the current prototype.

Do not show “Popular” until there is a defensible signal. Do not use infinite scrolling or engagement ranking.

## Saved

- Saved is a Map-owned status and global mode, not a primary destination or a duplicate section inside Me.
- The global Saved mode must retrieve all saved shops across countries, not only saved shops inside the current viewport.
- Default list may be grouped by country/locality or recent save date.
- Each entry can open shop detail or return to the map with the shop selected.
- No named trips, schedule, route ordering, or itinerary optimization in MVP.

## Passport experience

Passport should feel browseable years later, not like a checklist.

### Two modes over one collection

List and Book are peer presentations of the same collection, not a screen and a
decoration on it. The overview is whichever one the reader last chose, and both
reach the same countries, localities and stamps.

- **List** is the browsing and accessible baseline: counts, then country and
  locality groups, then collected stamp rows. It must stay usable when motion or
  3D transforms are unavailable.
- **Book** is the tactile Passport object, with the page and leaf behaviour in
  `docs/passport-interaction-spec.md`.

Production-like mode defaults to List; reviewer mode may default to Book. Remember
the reader's own choice per device and honour it over either default.

### Hierarchy

The same hierarchy holds in both modes.

- Overview: shops visited, stamps collected, countries, localities, and
  earned locality/country seals.
- Country: earned country seal, localities visited, and shop-stamp count.
- Locality: locality seal and collected shop stamps.
- Stamp: the impression at a readable size, shop identity, location, local date,
  and a route on to the shop that preserves Passport return context.

### Stamp pop-up

The shop page and the Passport open the same pop-up. Founder approved it on
24 December 2026 with the stamp editions design (issue #70).

- It is anchored to the top and keeps one height on a given screen. The header,
  the stamp and the main button never move; what is below the stamp scrolls. In a
  very short window the stamp scrolls too, so there is room to read.
- The main button is **Open in Passport** from a shop and **Open shop** from the
  Passport. While a note is being written, **Cancel** and **Save note** take its
  place. Closing is the × in the header, the backdrop, or Escape.
- When a reader has several stamps from one shop, arrows in the header and a
  sideways swipe move between them, newest first, with a count such as
  **2 of 3**. With one stamp there is no count and there are no arrows.
- A link to an earlier stamp opens the pop-up on that stamp in List, whose row
  shows only the shop's latest. In Book it opens the stamp's page.
- The count covers only stamps the reader has, and one they could collect now. A
  stamp that was missed is never
  mentioned, and edition numbers are never shown to readers.
- A second stamp from one shop is not a second visit. Shops and stamps are
  counted separately, and seals count shops.

### A new stamp at a shop already collected

A shop can release a new stamp (an edition). Someone who has an earlier one sees
**New stamp available** on the shop page's stamp button. It opens the stamp pop-up
on a new first page: a flat neutral outline, any edition name and creator credit,
and **Collect Stamp**. The usual location check and confirmation then run inside
the same pop-up, and the artwork appears only once the server confirms.

- This outline is the one exception to the no-silhouettes rule below. It never
  appears to someone who has no stamp from the shop, in the Passport, on the map or
  in a notification, and it carries no lock, question mark, countdown or rarity.
- The earlier stamp is kept, and the ceremony says so.
- If the stamp changes during a check-in, nothing is collected and the reader is
  told why.
- An edition may have a name, such as Festive. Readers never see its number.
- Fixing a stamp's artwork or credit is not a new stamp, and offers nothing.

### Empty states

- Explain how stamps are collected.
- Link to the map or a relevant locality.
- Do not show loot silhouettes, rarity tiers, or artificial locked rewards.

### Completion

- Progress may show the current automatic threshold. Catalogue growth or a shop moving changes future eligibility, never an already-earned seal. Original shop impressions and published design snapshots remain immutable.

- A locality seal requires two distinct verified visits to eligible shops, or the sole eligible shop when only one is published in that locality. Eligible shops follow current published country/locality assignments automatically.
- A country seal requires five distinct eligible shop visits, or all eligible published shops when fewer than five exist. Zero eligible shops cannot award. There is no manual shop-selection step.
- Preserve the exact published design version and never revoke an earned seal because the catalogue later changes.
- Treat a future check-in as an interface over the same verified-visit event; do not create a second unlock source.

## Authentication and interruption

- Authentication is an overlay/route interruption, not the beginning of the product.
- Keep the sign-in panel procedural rather than explanatory: account rationale belongs behind the **What we store** privacy link, not in introductory sign-in copy.
- Present email magic link first, followed by an **or** divider and a conventionally styled Google sign-in button using Google's established mark.
- In the dismissible overlay, **Not now** is a quiet text-link treatment rather than a bordered button. It remains a semantic button because it dismisses the current dialog rather than navigating.
- Preserve `returnTo`, selected shop, viewport, filters, and intended action.
- If the action was Save, finish it after successful auth.
- If the action was Collect, return to the collection preflight; never auto-request location in the auth callback.

## Accessibility requirements

- Every map result has an equivalent list representation.
- Status uses text/icon/shape as well as colour.
- Controls have visible focus and minimum 44 × 44 px targets.
- Bottom sheet is keyboard and screen-reader navigable.
- Modal/sheet focus is trapped appropriately and restored on close.
- Motion respects `prefers-reduced-motion`.
- Test at 200% zoom. English, Japanese, and Traditional Chinese are the minimum current fixture set; test every additional shipped language and script, including right-to-left direction when such content is added.
- Location permission explanations are plain language and never coercive.

## UX acceptance scenarios

The implementation is not coherent until users can complete these without coaching:

1. Singapore user pans to Tokyo and finds a specialist shop after the map settles.
2. User selects a marker and sees the same shop highlighted in the sheet/list.
3. Anonymous user saves a shop through auth without losing context.
4. User with poor GPS understands why collection failed and how to retry.
5. Successful collection updates shop, map, and Passport exactly once.
6. User can browse Passport and return to the originating map/shop context.

## Milestone 5 backend handoff

The two-stage collect journey now has a backend contract at
[stamp verification v1](docs/api/stamp-verification-v1.md). Presentation must
acquire a fresh foreground fix for a new nonce, then show **I am at this shop**
only after verification. Never replay cached Near Me coordinates. WP3 connects
this contract to the existing ceremony and shared map/shop/Passport user state.
WP3 now provides that connection in API mode. **Check my location** is the
explicit foreground permission action; **I am at this shop** appears only after
verification. Private history has loading/error/sign-in states. Outside-area
failures offer only **Try again** and **Cancel**; other failures retain collection
help. Passport recovery appears only when a collection request may have committed,
including a response lost during interruption; nonce/location-check failures alone
do not send the reader to Passport. Actual duplicates open the original impression. See
[collection reads and recovery](docs/api/collections-v1.md).

The staging phone venue uses the existing page and ceremony, labelled **Location
test** and **Staging test venue**. Pre-issuance field checks cancel at confirmation;
duplicate impressions are not treated as fresh GPS checks. Photos await M6 R2.
