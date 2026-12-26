import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PassportPageView } from "@/src/components/passport/PassportPageView";
import { PassportScreen, type PassportTarget } from "@/src/components/passport/PassportScreen";
import { buildPassport } from "@/src/domain/passport";
import { deriveSeals } from "@/src/domain/seals";
import { designSeal, prototypeCoverageSets } from "@/src/fixtures/prototype-catalogue";
import {
  buildPassportPages,
  IDENTITY_PAGE_INDEX,
} from "@/src/features/passport/passport-pages";
import { AccountSessionProvider } from "@/src/features/account/AccountSessionProvider";
import {
  COLLECTION_STORAGE_KEYS,
  CollectionProvider,
} from "@/src/features/collection/collection-store";
import {
  PASSPORT_VIEW_STORAGE_KEYS,
  parsePassportView,
  serializePassportView,
  type PassportViewRecord,
} from "@/src/features/passport/passport-view-state";
import {
  prototypeSeedCollections,
  prototypeSeedSavedShopIds,
} from "@/src/fixtures/prototype-passport";
import { installAuthFetch } from "@/src/test/auth";
import { seedReviewerMode, WithReviewerMode } from "@/src/test/reviewer";

/*
 * The Passport reads the account only for the name on its identity page, and
 * every case here is a signed-out device. The session route is answered anyway
 * rather than left to a real `fetch`, so these renders make no request and the
 * screen is never asserted against a session that failed by accident.
 */
beforeEach(() => {
  installAuthFetch({ session: { kind: "signed-out" } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * The Passport screen as structure.
 *
 * The properties under test are the ones a reviewer cannot read off the diff:
 * which mode a clean device of each audience lands in, that a default is never
 * written down as a choice, that the two audiences' records cannot reach each
 * other, and that the enlarged stamp behaves as a modal dialog.
 *
 * Journeys across a reload and a navigation are in `tests/e2e/passport.spec.ts`;
 * this file is about the resolution rules at one render.
 */
function seed({
  reviewer = false,
  collection,
  view,
}: {
  readonly reviewer?: boolean;
  readonly collection?: "seeded" | undefined;
  readonly view?: Partial<PassportViewRecord> | string | undefined;
} = {}) {
  seedReviewerMode(reviewer);
  const scope = reviewer ? "reviewer" : "normal";

  if (collection === "seeded") {
    window.localStorage.setItem(
      COLLECTION_STORAGE_KEYS[scope],
      JSON.stringify({
        savedShopIds: prototypeSeedSavedShopIds,
        collections: prototypeSeedCollections,
      }),
    );
  } else {
    // Written as empty rather than left absent: an absent reviewer key means
    // "seeded baseline", which would defeat the point of an empty-state test.
    window.localStorage.setItem(
      COLLECTION_STORAGE_KEYS[scope],
      JSON.stringify({ savedShopIds: [], collections: [] }),
    );
  }

  if (view !== undefined) {
    window.localStorage.setItem(
      PASSPORT_VIEW_STORAGE_KEYS[scope],
      typeof view === "string"
        ? view
        : serializePassportView({
            mode: null,
            coverSeen: false,
            place: null,
            listScrollTop: 0,
            ...view,
          }),
    );
  }

}

function Passport({ target = { kind: "all" } }: { readonly target?: PassportTarget }) {
  return (
    <WithReviewerMode>
      <AccountSessionProvider>
        <CollectionProvider>
          <PassportScreen target={target} />
        </CollectionProvider>
      </AccountSessionProvider>
    </WithReviewerMode>
  );
}

async function renderPassport(target: PassportTarget = { kind: "all" }) {
  render(
    <WithReviewerMode>
      <AccountSessionProvider>
        <CollectionProvider>
          <PassportScreen target={target} />
        </CollectionProvider>
      </AccountSessionProvider>
    </WithReviewerMode>,
  );

  // The device's own state resolves after mount, so every assertion waits for
  // the toggle rather than reading the settling frame.
  await waitFor(() =>
    expect(screen.getByRole("group", { name: /passport view/i })).toBeInTheDocument(),
  );
}

function toggle() {
  return screen.getByRole("group", { name: /passport view/i });
}

function pressed() {
  return within(toggle())
    .getAllByRole("button")
    .filter((button) => button.getAttribute("aria-pressed") === "true")
    .map((button) => button.textContent);
}

/**
 * The button for one collected impression.
 *
 * By the shop's own name rather than by the date: a seal button also carries a
 * date in its accessible name now that seals are selectable, so a date alone no
 * longer identifies a stamp row.
 */
function stampRow(shopName: string | RegExp) {
  return screen.getByRole("button", {
    name: typeof shopName === "string" ? new RegExp(shopName) : shopName,
  });
}

function sealButtons(scope: "Country" | "Locality") {
  return screen.queryAllByRole("button", { name: new RegExp(`^${scope} seal,`) });
}

function storedView(scope: "normal" | "reviewer" = "normal") {
  return parsePassportView(
    window.localStorage.getItem(PASSPORT_VIEW_STORAGE_KEYS[scope]),
  );
}

describe("Passport mode defaults", () => {
  it("puts List on the left and Book on the right", async () => {
    seed({ collection: "seeded" });
    await renderPassport();

    const labels = within(toggle())
      .getAllByRole("button")
      .map((button) => button.textContent);

    expect(labels).toEqual(["List", "Book"]);
  });

  it("defaults a clean normal device to List", async () => {
    seed();
    await renderPassport();

    expect(pressed()).toEqual(["List"]);
  });

  it("defaults a clean reviewer device to Book", async () => {
    seed({ reviewer: true, collection: "seeded" });
    await renderPassport();

    expect(pressed()).toEqual(["Book"]);
  });

  it("does not write the default down as a choice", async () => {
    seed({ collection: "seeded" });
    await renderPassport();

    // Nothing has been chosen, so there is nothing to remember. A stored "list"
    // here would make the reviewer default unreachable for ever after.
    expect(window.localStorage.getItem(PASSPORT_VIEW_STORAGE_KEYS.normal)).toBeNull();
  });

  it("records an explicit choice, and honours it over the default", async () => {
    seed({ collection: "seeded" });
    await renderPassport();

    fireEvent.click(within(toggle()).getByRole("button", { name: "Book" }));

    expect(pressed()).toEqual(["Book"]);
    expect(storedView().mode).toBe("book");
  });

  it("honours a stored choice that contradicts the audience default", async () => {
    seed({ reviewer: true, collection: "seeded", view: { mode: "list" } });
    await renderPassport();

    expect(pressed()).toEqual(["List"]);
  });

  it("falls back to the default when the stored record is nonsense", async () => {
    seed({ reviewer: true, collection: "seeded", view: "{{ not json" });
    await renderPassport();

    expect(pressed()).toEqual(["Book"]);
  });

  it("keeps the two audiences' records apart", async () => {
    seed({ reviewer: true, collection: "seeded" });
    await renderPassport();

    fireEvent.click(within(toggle()).getByRole("button", { name: "List" }));

    expect(storedView("reviewer").mode).toBe("list");
    // The tester's own device is untouched, so it still gets its own default.
    expect(window.localStorage.getItem(PASSPORT_VIEW_STORAGE_KEYS.normal)).toBeNull();
  });
});

describe("List mode", () => {
  it("reports stamps, countries and localities from the collection", async () => {
    seed({ collection: "seeded" });
    await renderPassport();

    const stamps = screen.getByText("Shops visited").parentElement;
    const countries = screen.getByText("Countries").parentElement;
    const localities = screen.getByText("Localities").parentElement;

    expect(stamps?.textContent).toContain(String(prototypeSeedCollections.length));
    expect(countries?.textContent).toContain("3");
    expect(localities?.textContent).toContain("5");
  });

  it("keeps the country seal separate from the countries visited", async () => {
    seed({ collection: "seeded" });
    await renderPassport();

    // Three countries are visited; only Singapore's seal is earned. A seal
    // standing in for a visit would hide Japan and Taiwan.
    expect(screen.getByRole("link", { name: /japan/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /taiwan/i })).toBeInTheDocument();
    expect(sealButtons("Country")).toHaveLength(1);
    expect(sealButtons("Country")[0]).toHaveAccessibleName(
      /^Country seal, Singapore, earned 2026-06-03$/,
    );
  });

  it("links every country and locality to its own route", async () => {
    seed({ collection: "seeded" });
    await renderPassport();

    expect(screen.getByRole("link", { name: /japan/i })).toHaveAttribute(
      "href",
      "/passport/jp",
    );
    expect(screen.getByRole("link", { name: /chūō, tokyo/i })).toHaveAttribute(
      "href",
      "/passport/jp/chuo-tokyo",
    );
  });

  it("groups deterministically and orders impressions newest first", async () => {
    seed({ collection: "seeded" });
    await renderPassport();

    const countries = screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);

    expect(countries).toEqual(["Japan", "Singapore", "Taiwan"]);

    const localities = screen
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);

    expect(localities).toEqual([
      "Chūō, Tokyo",
      "Naka, Yokohama",
      "Singapore",
      "East District, Tainan",
      "Kaohsiung",
    ]);

    /*
     * Every impression is a row, and Singapore's two are newest first.
     *
     * Seal buttons are subtracted by identity rather than by text: their
     * `textContent` begins with the impression artwork's own SVG labels, so a
     * pattern over the text would not recognise them.
     */
    const seals = new Set([...sealButtons("Country"), ...sealButtons("Locality")]);
    const rows = screen
      .getAllByRole("button")
      .filter((button) => !seals.has(button))
      .filter((button) => /2026-/.test(button.textContent ?? ""))
      .map((button) => button.textContent ?? "");

    expect(rows).toHaveLength(prototypeSeedCollections.length);
    expect(rows[2]).toContain("2026-06-03");
    expect(rows[3]).toContain("2026-06-02");
  });

  it("narrows to one country on the country route", async () => {
    seed({ collection: "seeded" });
    await renderPassport({ kind: "country", country: "jp" });

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Japan");
    expect(screen.queryByText("Singapore")).not.toBeInTheDocument();
  });

  it("narrows to one locality on the locality route", async () => {
    seed({ collection: "seeded" });
    await renderPassport({
      kind: "locality",
      country: "jp",
      locality: "chuo-tokyo",
    });

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Chūō, Tokyo");
    expect(screen.getByRole("link", { name: "Japan" })).toHaveAttribute(
      "href",
      "/passport/jp",
    );
  });
});

describe("a stale or invalid destination", () => {
  it("says so rather than rendering an empty country", async () => {
    seed({ collection: "seeded" });
    render(
      <WithReviewerMode>
        <AccountSessionProvider>
          <CollectionProvider>
            <PassportScreen target={{ kind: "country", country: "xx" }} />
          </CollectionProvider>
        </AccountSessionProvider>
      </WithReviewerMode>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: /nothing collected in this country/i }),
      ).toBeInTheDocument(),
    );
    expect(screen.getByRole("link", { name: /open passport/i })).toHaveAttribute(
      "href",
      "/passport",
    );
  });

  it("says so for a locality the country does not hold", async () => {
    seed({ collection: "seeded" });
    render(
      <WithReviewerMode>
        <AccountSessionProvider>
          <CollectionProvider>
            <PassportScreen
              target={{ kind: "locality", country: "jp", locality: "nowhere" }}
            />
          </CollectionProvider>
        </AccountSessionProvider>
      </WithReviewerMode>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: /nothing collected in this locality/i }),
      ).toBeInTheDocument(),
    );
  });
});

describe("the empty normal state", () => {
  it("says nothing has been collected and offers the map", async () => {
    seed();
    await renderPassport();

    expect(
      screen.getByRole("heading", { name: /no stamps collected yet/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /explore the map/i })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("contains no seeded personal history", async () => {
    seed();
    await renderPassport();

    // The Milestone 1 seed's own dates and shops, none of which this device has.
    expect(screen.queryByText(/2026-03-14/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ginza/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Japan/)).not.toBeInTheDocument();
  });
});

describe("the enlarged stamp", () => {
  async function openFirstStamp() {
    seed({ collection: "seeded" });
    await renderPassport();

    const opener = stampRow("Ginza Itoya Main Store");

    opener.focus();
    fireEvent.click(opener);

    return opener;
  }

  it("opens as a named modal dialog carrying what the impression records", async () => {
    await openFirstStamp();

    const dialog = screen.getByRole("dialog");

    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleName();
    expect(within(dialog).getByText("Shop stamp")).toBeInTheDocument();
    expect(within(dialog).getByText("Locality")).toBeInTheDocument();
    expect(within(dialog).getByText("Country")).toBeInTheDocument();
    expect(within(dialog).getByText("Collected")).toBeInTheDocument();
  });

  it("carries the Passport route through to the shop", async () => {
    await openFirstStamp();

    const link = within(screen.getByRole("dialog")).getByRole("link", {
      name: /open shop/i,
    });

    expect(link.getAttribute("href")).toContain("from=passport");
    expect(link.getAttribute("href")).toContain(
      `back=${encodeURIComponent("/passport")}`,
    );
  });

  it("closes on Escape and returns focus to the stamp that opened it", async () => {
    const opener = await openFirstStamp();

    fireEvent.keyDown(document, { key: "Escape" });

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(document.activeElement).toBe(opener);
  });

  it("closes on its own control and returns focus", async () => {
    const opener = await openFirstStamp();

    fireEvent.click(screen.getByRole("button", { name: /close stamp/i }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(document.activeElement).toBe(opener);
  });
});

/**
 * Another tab writing to the same record.
 *
 * `localStorage` is shared, and a `storage` event is what a browser sends to the
 * tabs that did *not* make the change. jsdom fires no such event of its own, so
 * the two halves are separated deliberately here: `writeElsewhere` is a change
 * this tab has not been told about, and `announceElsewhere` is the notification.
 */
function writeElsewhere(
  record: Partial<PassportViewRecord>,
  scope: "normal" | "reviewer" = "normal",
) {
  window.localStorage.setItem(
    PASSPORT_VIEW_STORAGE_KEYS[scope],
    serializePassportView({
      mode: null,
      coverSeen: false,
      place: null,
      listScrollTop: 0,
      ...record,
    }),
  );
}

function announceElsewhere(scope: "normal" | "reviewer" = "normal") {
  const key = PASSPORT_VIEW_STORAGE_KEYS[scope];

  window.dispatchEvent(
    new StorageEvent("storage", {
      key,
      newValue: window.localStorage.getItem(key),
      storageArea: window.localStorage,
    }),
  );
}

describe("two tabs on one record", () => {
  it("adopts a mode chosen in another tab", async () => {
    seed({ collection: "seeded" });
    await renderPassport();

    expect(pressed()).toEqual(["List"]);

    writeElsewhere({ mode: "book" });
    announceElsewhere();

    await waitFor(() => expect(pressed()).toEqual(["Book"]));
  });

  it("adopts an opened cover without springing the book open", async () => {
    seed({ collection: "seeded", view: { mode: "book" } });
    const first = render(<Passport />);

    await waitFor(() => expect(toggle()).toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /open passport/i })).toBeInTheDocument(),
    );

    writeElsewhere({ mode: "book", coverSeen: true });
    announceElsewhere();

    // The cover stays put. Another tab opening its own book is not a reason for
    // this page to move under the reader.
    await waitFor(() => expect(storedView().coverSeen).toBe(true));
    expect(
      screen.getByRole("button", { name: /open passport/i }),
    ).toBeInTheDocument();

    // But the fact was adopted, so the next visit does not ask again.
    first.unmount();
    render(<Passport />);

    await waitFor(() => expect(toggle()).toBeInTheDocument());
    expect(
      screen.queryByRole("button", { name: /open passport/i }),
    ).not.toBeInTheDocument();
  });

  it("ignores the other audience's key", async () => {
    seed({ collection: "seeded" });
    await renderPassport();

    writeElsewhere({ mode: "book" }, "reviewer");
    announceElsewhere("reviewer");

    // Still this device's own default, and its own record is still untouched.
    await waitFor(() => expect(pressed()).toEqual(["List"]));
    expect(window.localStorage.getItem(PASSPORT_VIEW_STORAGE_KEYS.normal)).toBeNull();
  });

  it("does not erase a field it was never told about", async () => {
    seed({ collection: "seeded", view: { mode: "book" } });
    await renderPassport();

    // Another tab records a scroll offset and a place. This tab is deliberately
    // not told, so its in-memory record is now stale — the exact state in which
    // Milestone 1.5's first WP3 implementation clobbered the other tab's work.
    writeElsewhere({
      mode: "book",
      listScrollTop: 999,
      place: { kind: "seals" },
    });

    // Now this tab writes something unrelated.
    fireEvent.click(screen.getByRole("button", { name: /open passport/i }));

    await waitFor(() => expect(storedView().coverSeen).toBe(true));

    const after = storedView();

    expect(after.listScrollTop).toBe(999);
    expect(after.mode).toBe("book");
    // `place` is the one field the book itself owns, so it is allowed to move —
    // but only to a real page, never back to null.
    expect(after.place).not.toBeNull();
  });

  it("keeps an opened cover opened when a stale tab writes", async () => {
    seed({ collection: "seeded", view: { mode: "book", coverSeen: true } });
    await renderPassport();

    // A tab that still believes the cover is closed writes a scroll offset.
    writeElsewhere({ mode: "book", coverSeen: false, listScrollTop: 120 });

    fireEvent.click(within(toggle()).getByRole("button", { name: "List" }));

    await waitFor(() => expect(storedView().mode).toBe("list"));
    expect(storedView().coverSeen).toBe(true);
  });

  it("resolves a cleared storage area to nothing remembered", async () => {
    seed({ collection: "seeded", view: { mode: "book" } });
    await renderPassport();

    expect(pressed()).toEqual(["Book"]);

    window.localStorage.clear();
    window.dispatchEvent(
      new StorageEvent("storage", { key: null, storageArea: window.localStorage }),
    );

    // Back to the audience default, not to an error.
    await waitFor(() => expect(pressed()).toEqual(["List"]));
  });
});

describe("derived seals", () => {
  /**
   * Opens the book on the geographic-seals page.
   *
   * Reached by seeding the remembered place rather than by turning a page: a leaf
   * in flight renders its faces inside an `aria-hidden` container, so a role
   * query during the turn finds nothing.
   */
  async function openSealsPage() {
    seed({
      collection: "seeded",
      view: { mode: "book", coverSeen: true, place: { kind: "seals" } },
    });
    await renderPassport();

    await waitFor(() =>
      expect(screen.getByText(/Geographic seals/i)).toBeInTheDocument(),
    );
  }

  it("shows an earned country seal as a selectable control in List", async () => {
    seed({ collection: "seeded" });
    await renderPassport();

    const seal = sealButtons("Country");

    expect(seal).toHaveLength(1);
    expect(seal[0]).toHaveAccessibleName(
      /^Country seal, Singapore, earned 2026-06-03$/,
    );
  });

  it("shows every earned locality seal as a selectable control in List", async () => {
    seed({ collection: "seeded" });
    await renderPassport();

    // Only Singapore has two distinct collected shops.
    expect(sealButtons("Locality")).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: /^Locality seal, Singapore, earned/ }),
    ).toBeInTheDocument();
  });

  it("shows no seal at all where none is earned", async () => {
    // Japan and Taiwan have not earned a country seal, and nothing stands in for
    // one: no locked silhouette, no "not yet" placeholder in List.
    seed({ collection: "seeded" });
    await renderPassport();

    expect(sealButtons("Country")).toHaveLength(1);
    expect(screen.queryByText(/not yet/i)).not.toBeInTheDocument();
  });

  it("opens a country seal with its own facts, and no Open shop", async () => {
    seed({ collection: "seeded" });
    await renderPassport();

    const opener = sealButtons("Country")[0] as HTMLElement;
    opener.focus();
    fireEvent.click(opener);

    const dialog = screen.getByRole("dialog");

    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAttribute("data-detail-kind", "seal");
    expect(dialog).toHaveAccessibleName("Singapore");
    expect(within(dialog).getByText("Country seal")).toBeInTheDocument();

    // Read off the list the facts are defined in, not off the artwork, which
    // prints the date too.
    const facts = within(dialog).getAllByRole("definition");

    expect(facts).toHaveLength(2);
    expect(facts[0]).toHaveTextContent("Singapore");
    expect(facts[1]).toHaveTextContent("2026-06-03");

    // A country seal names the country and nothing narrower.
    expect(within(dialog).queryByText("Locality")).not.toBeInTheDocument();
    expect(within(dialog).getByText("Country")).toBeInTheDocument();
    expect(within(dialog).getByText("Earned")).toBeInTheDocument();

    // A seal is derived from visits; it is not itself one.
    expect(
      within(dialog).queryByRole("link", { name: /open shop/i }),
    ).not.toBeInTheDocument();
    expect(within(dialog).queryByText("Collected")).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(document.activeElement).toBe(opener);
  });

  it("opens a locality seal with its locality, country and earned date", async () => {
    seed({ collection: "seeded" });
    await renderPassport();

    const opener = screen.getByRole("button", {
      name: /^Locality seal, Singapore, earned/,
    });
    opener.focus();
    fireEvent.click(opener);

    const dialog = screen.getByRole("dialog");

    expect(dialog).toHaveAccessibleName("Singapore");
    expect(within(dialog).getByText("Locality seal")).toBeInTheDocument();

    const facts = within(dialog).getAllByRole("definition");

    expect(facts[0]).toHaveTextContent("Singapore");
    expect(facts[1]).toHaveTextContent("Singapore");
    expect(facts[2]).toHaveTextContent("2026-06-03");

    expect(
      within(dialog).queryByRole("link", { name: /open shop/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /close seal/i }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(document.activeElement).toBe(opener);
  });

  it("makes the Book's country seals selectable too", async () => {
    await openSealsPage();

    const seal = sealButtons("Country");

    expect(seal).toHaveLength(1);

    fireEvent.click(seal[0] as HTMLElement);

    const dialog = screen.getByRole("dialog");

    expect(dialog).toHaveAttribute("data-detail-kind", "seal");
    expect(within(dialog).getByText("Country seal")).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("link", { name: /open shop/i }),
    ).not.toBeInTheDocument();
  });

  it("shows the Book's locality seal as artwork rather than as a line of text", async () => {
    seed({ collection: "seeded", view: { mode: "book", coverSeen: true } });
    await renderPassport();

    // The opening page is the most recently collected locality, which has a seal.
    const seal = sealButtons("Locality");

    expect(seal.length).toBeGreaterThan(0);

    // The WP3 text-only treatment is gone.
    expect(screen.queryByText(/^Locality seal earned/)).not.toBeInTheDocument();

    fireEvent.click(seal[0] as HTMLElement);
    expect(screen.getByRole("dialog")).toHaveAttribute("data-detail-kind", "seal");
  });

  it("keeps the shop-stamp overlay exactly as it was", async () => {
    seed({ collection: "seeded" });
    await renderPassport();

    fireEvent.click(stampRow("Ginza Itoya Main Store"));

    const dialog = screen.getByRole("dialog");

    expect(dialog).toHaveAttribute("data-detail-kind", "impression");
    expect(within(dialog).getByText("Shop stamp")).toBeInTheDocument();
    expect(within(dialog).getByText("Collected")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("link", { name: /open shop/i }),
    ).toBeInTheDocument();
  });
});

describe("the way in and out of the book", () => {
  it("offers one Open control, inside the pager, when the book is closed", async () => {
    seed({ collection: "seeded", view: { mode: "book" } });
    await renderPassport();

    const opener = screen.getByRole("button", { name: /open passport/i });

    // One control, not two: the floating opener that overlapped the pager pill
    // at 360 px is gone.
    expect(screen.getAllByRole("button", { name: /open passport/i })).toHaveLength(1);
    expect(opener).toHaveTextContent("Open");

    // And it is in the pager, alongside Contents. `_pager_` rather than `pager`,
    // so the button's own `_pagerCover_` class does not match.
    const pager = opener.closest("[class*='_pager_']");

    expect(pager).not.toBeNull();
    expect(
      within(pager as HTMLElement).getByRole("button", { name: /^contents$/i }),
    ).toBeInTheDocument();
    expect(
      within(pager as HTMLElement).getByTestId("passport-pager"),
    ).toBeInTheDocument();
  });

  it("turns that same control into Cover once the book is open", async () => {
    seed({ collection: "seeded", view: { mode: "book" } });
    await renderPassport();

    fireEvent.click(screen.getByRole("button", { name: /open passport/i }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^cover$/i })).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("button", { name: /open passport/i }),
    ).not.toBeInTheDocument();
  });

  it("returns to the cover through it, which offers Open again", async () => {
    seed({ collection: "seeded", view: { mode: "book", coverSeen: true } });
    await renderPassport();

    fireEvent.click(screen.getByRole("button", { name: /^cover$/i }));

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /open passport/i }),
      ).toBeInTheDocument(),
    );
  });
});

describe("the identity page", () => {
  /*
   * Rendered on its own rather than through the book.
   *
   * The book paints only the spread that is showing, and the routine landing
   * spread is deliberately not the identity page — that is the point of WP3's
   * page order. Reaching it through the pager would make this a test of the
   * pager. `buildPassportPages` carrying the name is covered in
   * `passport-pages.test.ts`; what matters here is what the page renders.
   */
  function renderIdentity(displayName: string | null) {
    const passport = buildPassport(prototypeSeedCollections);
    const { seals, countryProgress } = deriveSeals({
      collections: prototypeSeedCollections,
      coverageSets: prototypeCoverageSets,
      designSeal,
    });
    const page = buildPassportPages({
      passport,
      seals,
      countryProgress,
      displayName,
    })[IDENTITY_PAGE_INDEX];

    render(
      <WithReviewerMode>
        <PassportPageView
          headingId="identity-heading"
          onJumpToPage={() => {}}
          onSelectSeal={() => {}}
          onSelectStamp={() => {}}
          page={page!}
        />
      </WithReviewerMode>,
    );
  }

  it("shows the display name from the account seam", () => {
    renderIdentity("Ada Lovelace");

    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
      "Ada Lovelace’s Passport",
    );
  });

  it("falls back to Your Passport, never to an address", () => {
    renderIdentity(null);

    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
      "Your Passport",
    );
    expect(screen.queryByText(/@/)).not.toBeInTheDocument();
  });

  it("reports the collection's own counts", () => {
    renderIdentity(null);

    expect(screen.getByText("Shops visited").parentElement?.textContent).toContain(
      String(prototypeSeedCollections.length),
    );
  });
});

describe("a link to a stamp", () => {
  const latest = prototypeSeedCollections[0]!;
  const earlier = { ...latest, id: "earlier", collectedOn: "2020-01-02", collectedAt: "2020-01-02T00:00:00Z" };

  function follow(id: string, mode: "list" | "book") {
    seed({ reviewer: true, view: { mode, coverSeen: true } });
    window.localStorage.setItem(
      COLLECTION_STORAGE_KEYS.reviewer,
      JSON.stringify({ savedShopIds: [], collections: [latest, earlier] }),
    );
    window.history.replaceState(null, "", `/passport?stamp=${id}`);
    return render(<Passport />);
  }

  afterEach(() => window.history.replaceState(null, "", "/"));

  it("opens an earlier stamp in List, once", async () => {
    const { unmount } = follow("earlier", "list");

    const sheet = await screen.findByTestId("passport-detail");
    expect(within(sheet).getByText("2020-01-02", { selector: "time" })).toBeInTheDocument();
    expect(within(sheet).getByText("2 of 2")).toBeInTheDocument();

    fireEvent.click(within(sheet).getByRole("button", { name: "Close stamp" }));
    expect(screen.queryByTestId("passport-detail")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "List" })).toHaveFocus());

    // A brief session change remounts the screen. The link was already answered.
    unmount();
    render(<Passport />);
    await screen.findByRole("group", { name: "Passport view" });
    expect(screen.queryByTestId("passport-detail")).not.toBeInTheDocument();
  });

  it.each([
    ["the latest stamp, which its row already shows", latest.id, "list"],
    ["a stamp that is not in the Passport", "unknown", "list"],
    ["an earlier stamp in Book, which opens its page", "earlier", "book"],
  ] as const)("opens nothing for %s", async (_, id, mode) => {
    follow(id, mode);

    await screen.findByRole("group", { name: "Passport view" });
    expect(screen.queryByTestId("passport-detail")).not.toBeInTheDocument();
  });

  it("does not open later, when a reader who arrived in Book switches to List", async () => {
    const { unmount } = follow("earlier", "book");

    fireEvent.click(await screen.findByRole("button", { name: "List" }));
    expect(screen.queryByTestId("passport-detail")).not.toBeInTheDocument();

    unmount();
    render(<Passport />);
    await screen.findByRole("group", { name: "Passport view" });
    expect(screen.queryByTestId("passport-detail")).not.toBeInTheDocument();
  });
});
