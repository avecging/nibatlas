import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { StampCeremony } from "@/src/components/stamps/StampCeremony";
import { toStampCollection } from "@/src/fixtures/prototype-passport";
import { findPrototypeShop } from "@/src/fixtures/prototype-catalogue";
import {
  clearReviewerMode,
  seedReviewerMode,
  WithReviewerMode,
} from "@/src/test/reviewer";

vi.mock("@/src/features/collection/collection-store", () => ({
  useCollection: () => ({ noteDrafts: { read: () => undefined, write: () => {}, clear: () => {} } }),
}));
vi.mock("@/src/features/collection/note-client", () => ({
  readNote: async () => ({ ok: true, note: null }),
}));

const shop = findPrototypeShop("ginza-itoya-main-store")!;
const collection = toStampCollection(shop, "2026-06-12");

function setReducedMotion(reduced: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduced && query.includes("prefers-reduced-motion"),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

describe("StampCeremony", () => {
  it("presents the impression in a focused modal dialog", () => {
    setReducedMotion(false);
    render(
      <WithReviewerMode>
        <StampCeremony
          collection={collection}
          outcome="issued"
          passportHref={() => "/passport/jp/chuo-tokyo"}
          onClose={vi.fn()}
        />
      </WithReviewerMode>,
    );

    const dialog = screen.getByRole("dialog", { name: /impression collected/i });

    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveFocus();
  });

  it("shows shop, place, and local collection date", () => {
    setReducedMotion(false);
    render(
      <WithReviewerMode>
        <StampCeremony
          collection={collection}
          outcome="issued"
          passportHref={() => "/passport/jp/chuo-tokyo"}
          onClose={vi.fn()}
        />
      </WithReviewerMode>,
    );

    const facts = screen.getByRole("dialog").querySelector("dl");
    for (const fact of ["Ginza Itoya Main Store", "Chūō, Tokyo", "Japan", "2026-06-12"]) {
      expect(facts).toHaveTextContent(fact);
    }
    expect(screen.getByRole("link", { name: /open in passport/i })).toHaveAttribute(
      "href",
      "/passport/jp/chuo-tokyo",
    );
  });

  it("shows the completed impression instead of pressing it under reduced motion", () => {
    setReducedMotion(true);
    const { container } = render(
      <WithReviewerMode>
        <StampCeremony
          collection={collection}
          outcome="issued"
          passportHref={() => "/passport/jp/chuo-tokyo"}
          onClose={vi.fn()}
        />
      </WithReviewerMode>,
    );

    const plate = container.querySelector("[data-phase]");

    expect(plate).toHaveAttribute("data-reduced", "true");
    // Settled from the first frame: there is no press to skip past.
    expect(plate).toHaveAttribute("data-phase", "settled");
  });

  it("presses the impression when motion is allowed", () => {
    setReducedMotion(false);
    const { container } = render(
      <WithReviewerMode>
        <StampCeremony
          collection={collection}
          outcome="issued"
          passportHref={() => "/passport/jp/chuo-tokyo"}
          onClose={vi.fn()}
        />
      </WithReviewerMode>,
    );

    const plate = container.querySelector("[data-phase]");

    expect(plate).toHaveAttribute("data-reduced", "false");
    expect(plate).toHaveAttribute("data-phase", "pressing");
  });

  it("names an earned seal beside the heading", () => {
    setReducedMotion(true);
    render(
      <WithReviewerMode>
        <StampCeremony
          collection={{ ...collection, simulated: false }}
          outcome="issued"
          seals={[{
            id: "seal", scope: "country", countryCode: "JP", countryLabel: "Japan",
            earnedOn: "2026-06-12", derivedFromShopId: collection.shopId, stamp: collection.stamp,
          }]}
          passportHref={() => "/passport"}
          onClose={vi.fn()}
        />
      </WithReviewerMode>,
    );

    const line = screen.getByText(/^Japan country seal earned\./);
    const facts = screen.getByRole("dialog").querySelector("dl")!;
    expect(line.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("never presses an impression that was already collected", () => {
    setReducedMotion(false);
    const { container } = render(
      <WithReviewerMode>
        <StampCeremony
          collection={collection}
          outcome="duplicate"
          passportHref={() => "/passport/jp/chuo-tokyo"}
          onClose={vi.fn()}
        />
      </WithReviewerMode>,
    );

    expect(container.querySelector("[data-phase]")).toHaveAttribute(
      "data-phase",
      "settled",
    );
  });

  it("names a duplicate collection instead of pretending it is new", () => {
    setReducedMotion(false);
    render(
      <WithReviewerMode>
        <StampCeremony
          collection={collection}
          outcome="duplicate"
          passportHref={() => "/passport/jp/chuo-tokyo"}
          onClose={vi.fn()}
        />
      </WithReviewerMode>,
    );

    expect(screen.getByRole("dialog", { name: "Ginza Itoya Main Store" })).toHaveTextContent(
      "Already in your Passport.",
    );
  });

  it("closes on Escape", () => {
    setReducedMotion(false);
    const onClose = vi.fn();

    render(
      <WithReviewerMode>
        <StampCeremony
          collection={collection}
          outcome="issued"
          passportHref={() => "/passport/jp/chuo-tokyo"}
          onClose={onClose}
        />
      </WithReviewerMode>,
    );

    fireEvent.keyDown(document, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

/**
 * WP1 acceptance: the ceremony stays honest in both modes without narrating the
 * build to a normal tester.
 */
describe("ceremony copy and reviewer mode", () => {
  function renderCeremony(reviewer: boolean) {
    setReducedMotion(true);
    seedReviewerMode(reviewer);

    render(
      <WithReviewerMode>
        <StampCeremony
          collection={collection}
          outcome="issued"
          passportHref={() => "/passport/jp/chuo-tokyo"}
          onClose={vi.fn()}
        />
      </WithReviewerMode>,
    );

    return screen.getByRole("dialog", { name: /impression collected/i });
  }

  it("tells a normal tester their location was not checked, without simulation wording", () => {
    clearReviewerMode();
    const dialog = renderCeremony(false);

    expect(dialog.textContent).toMatch(/your location was not checked/i);
    expect(dialog.textContent).not.toMatch(/simulat/i);
    expect(dialog.textContent).not.toMatch(/milestone/i);
  });

  it("keeps the simulation wording for reviewers", () => {
    const dialog = renderCeremony(true);

    expect(dialog.textContent).toMatch(/simulated collection/i);
  });
});
