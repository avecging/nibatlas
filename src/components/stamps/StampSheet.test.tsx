import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StampSheet } from "@/src/components/stamps/StampSheet";
import { findPrototypeShop } from "@/src/fixtures/prototype-catalogue";
import { toStampCollection } from "@/src/fixtures/prototype-passport";

vi.mock("@/src/features/collection/collection-store", () => {
  const drafts = new Map();
  const noteDrafts = {
    read: (id: string) => drafts.get(id),
    write: (id: string, draft: unknown) => drafts.set(id, draft),
    clear: (id: string) => drafts.delete(id),
  };
  return { useCollection: () => ({ noteDrafts }) };
});

const base = toStampCollection(findPrototypeShop("ginza-itoya-main-store")!, "2026-01-02");
const stamps = [
  { ...base, id: "third", collectedOn: "2026-09-02" },
  { ...base, id: "second", collectedOn: "2026-05-02" },
  { ...base, id: "first", collectedOn: "2026-01-02" },
] as const;

function open(props: Partial<Parameters<typeof StampSheet>[0]> = {}) {
  const onClose = vi.fn();
  render(
    <StampSheet
      collection={stamps[0]}
      impressions={stamps}
      onClose={onClose}
      testId="sheet"
      action={(shown) => <a href={`/passport?stamp=${shown.id}`}>Open in Passport</a>}
      {...props}
    />,
  );
  return { dialog: screen.getByRole("dialog"), onClose };
}

const date = (dialog: HTMLElement) => dialog.querySelector("time")!.textContent;

afterEach(() => vi.unstubAllGlobals());

describe("StampSheet", () => {
  it("moves between a shop's stamps, and its link follows the one showing", () => {
    const { dialog } = open();
    const older = within(dialog).getByRole("button", { name: "Older stamp" });
    const newer = within(dialog).getByRole("button", { name: "Newer stamp" });

    expect(within(dialog).getByText("1 of 3")).toBeInTheDocument();
    expect(within(dialog).getByRole("group", { name: "Your stamps from this shop" })).toHaveTextContent("collected 2026-09-02");
    fireEvent.click(newer);
    expect(date(dialog)).toBe("2026-09-02");

    older.focus();
    fireEvent.click(older);
    fireEvent.click(older);
    expect(date(dialog)).toBe("2026-01-02");
    expect(within(dialog).getByRole("link")).toHaveAttribute("href", "/passport?stamp=first");

    // The end is announced, not removed: focus stays where the reader put it.
    expect(older).toHaveAttribute("aria-disabled", "true");
    expect(older).toHaveFocus();
    fireEvent.click(older);
    expect(within(dialog).getByText("3 of 3")).toBeInTheDocument();
  });

  it("opens on the stamp that was chosen", () => {
    const { dialog } = open({ collection: stamps[1] });

    expect(date(dialog)).toBe("2026-05-02");
    expect(within(dialog).getByText("2 of 3")).toBeInTheDocument();
  });

  it("moves on a sideways swipe and not on a scroll", () => {
    const { dialog } = open();
    const plate = dialog.querySelector('[data-no-drag="true"]')!;
    const swipe = (x: number, y: number) => {
      fireEvent.touchStart(plate, { touches: [{ clientX: 200, clientY: 200 }] });
      fireEvent.touchEnd(plate, { changedTouches: [{ clientX: x, clientY: y }] });
    };

    swipe(120, 40);
    expect(date(dialog)).toBe("2026-09-02");
    swipe(100, 205);
    expect(date(dialog)).toBe("2026-05-02");
    swipe(300, 205);
    expect(date(dialog)).toBe("2026-09-02");
  });

  it("offers nothing to move between when there is one stamp", () => {
    const { dialog } = open({ impressions: [stamps[0]] });

    expect(within(dialog).queryByRole("group", { name: "Your stamps from this shop" })).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/ of /)).not.toBeInTheDocument();
  });

  it("shows a stamp the shared list has not caught up with", () => {
    const { dialog } = open({ impressions: [stamps[1], stamps[2]] });

    expect(date(dialog)).toBe("2026-09-02");
    expect(within(dialog).getByText("1 of 3")).toBeInTheDocument();
  });

  it("keeps an announcement on the stamp it is about", () => {
    const { dialog } = open({ title: "Impression collected", lede: "Kept." });

    expect(dialog).toHaveAccessibleName("Impression collected");
    fireEvent.click(within(dialog).getByRole("button", { name: "Older stamp" }));
    expect(dialog).toHaveAccessibleName("Ginza Itoya Main Store");
    expect(within(dialog).queryByText("Kept.")).not.toBeInTheDocument();
  });

  it("keeps unsaved writing with its own stamp when moving away and back", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true, note: null })));
    const real = stamps.map((stamp) => ({ ...stamp, simulated: false }));
    const { dialog } = open({ collection: real[0]!, impressions: real });

    fireEvent.click(await within(dialog).findByRole("button", { name: "Add private note" }));
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "Half a thought" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Older stamp" }));
    expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "Open in Passport" })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Newer stamp" }));
    expect(within(dialog).getByRole("textbox")).toHaveValue("Half a thought");
    expect(within(dialog).getByRole("button", { name: "Save note" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  });

  it("puts Cancel and Save where the main action was while a note is edited", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true, note: null })));
    const { dialog } = open({ collection: { ...stamps[0], simulated: false }, impressions: undefined });

    fireEvent.click(await within(dialog).findByRole("button", { name: "Add private note" }));
    expect(within(dialog).queryByRole("link")).not.toBeInTheDocument();
    const save = within(dialog).getByRole("button", { name: "Save note" });
    expect(save.closest('[data-sheet-body="true"]')).toBeNull();
    // Outside the form in the document, still its submit button.
    expect((save as HTMLButtonElement).form).toBe(within(dialog).getByRole("textbox").closest("form"));

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(within(dialog).getByRole("link", { name: "Open in Passport" })).toBeInTheDocument();
  });
});
