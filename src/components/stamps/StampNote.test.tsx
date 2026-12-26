import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { NoteDraft, NoteDrafts } from "@/src/features/collection/collection-store";
import { deleteNote, readNote, saveNote } from "@/src/features/collection/note-client";

import { StampNote } from "./StampNote";

let drafts: Map<string, NoteDraft>;
let noteDrafts: NoteDrafts;

vi.mock("@/src/features/collection/note-client");
vi.mock("@/src/features/collection/collection-store", () => ({ useCollection: () => ({ noteDrafts }) }));

const ID = "20000000-0000-4000-8000-000000000001";
const note = (body: string, revision = "r1") => ({ body, revision, updatedAt: "2026-12-24T00:00:00Z" });

beforeEach(() => {
  vi.resetAllMocks();
  drafts = new Map();
  noteDrafts = {
    read: (id) => drafts.get(id),
    write: (id, draft) => void drafts.set(id, draft),
    clear: (id, body) => {
      if (body === undefined || drafts.get(id)?.body === body) drafts.delete(id);
    },
  };
  vi.mocked(readNote).mockResolvedValue({ ok: true, note: null });
});

const field = () => screen.getByRole("textbox", { name: "Private note" });
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const press = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));

describe("StampNote", () => {
  it("adds, edits and deletes a note", async () => {
    render(<StampNote collectionId={ID} />);
    await press("Add private note");
    expect(screen.getByRole("button", { name: "Save note" })).toBeDisabled();
    type("Lovely shop");
    vi.mocked(saveNote).mockResolvedValue({ ok: true, note: note("Lovely shop") });
    await press("Save note");
    expect(await screen.findByText("Lovely shop", { selector: "p" })).toBeVisible();
    expect(saveNote).toHaveBeenLastCalledWith(ID, "Lovely shop", null);
    expect(drafts.size).toBe(0);

    await press("Edit note");
    expect(field()).toHaveValue("Lovely shop");
    type("Lovely shop, go early");
    vi.mocked(saveNote).mockResolvedValue({ ok: true, note: note("Lovely shop, go early", "r2") });
    await press("Save note");
    expect(await screen.findByText("Lovely shop, go early", { selector: "p" })).toBeVisible();
    expect(saveNote).toHaveBeenLastCalledWith(ID, "Lovely shop, go early", "r1");

    expect(screen.queryByRole("button", { name: "Delete note" })).toBeNull();
    await press("Edit note");
    await press("Delete note");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(deleteNote).not.toHaveBeenCalled();
    vi.mocked(deleteNote).mockResolvedValue({ ok: true, note: null });
    await press("Delete note");
    expect(await screen.findByRole("button", { name: "Add private note" })).toBeVisible();
    expect(deleteNote).toHaveBeenCalledWith(ID, "r2");
  });

  it("returns to unsaved writing when a deletion is not confirmed", async () => {
    vi.mocked(readNote).mockResolvedValue({ ok: true, note: note("Original") });
    render(<StampNote collectionId={ID} />);
    await press("Edit note");
    type("Original, and more");
    await press("Delete note");
    await press("Keep note");
    expect(field()).toHaveValue("Original, and more");
    expect(deleteNote).not.toHaveBeenCalled();
    expect(drafts.get(ID)?.body).toBe("Original, and more");
  });

  it("keeps everything typed past the limit but will not save it", async () => {
    render(<StampNote collectionId={ID} />);
    await press("Add private note");
    type("墨".repeat(2001));
    expect(field()).toHaveValue("墨".repeat(2001));
    expect(screen.getByText("2,001 / 2,000")).toBeVisible();
    expect(screen.getByRole("button", { name: "Save note" })).toBeDisabled();
    type("🖋".repeat(2000));
    expect(screen.getByRole("button", { name: "Save note" })).toBeEnabled();
  });

  it("restores unsaved writing after the sheet is closed, and Cancel discards it", async () => {
    const first = render(<StampNote collectionId={ID} />);
    await press("Add private note");
    type("Half a thought");
    first.unmount();

    render(<StampNote collectionId={ID} />);
    expect(field()).toHaveValue("Half a thought");
    await press("Cancel");
    expect(await screen.findByRole("button", { name: "Add private note" })).toBeVisible();
    expect(drafts.size).toBe(0);
  });

  it("keeps the writing when a save fails", async () => {
    render(<StampNote collectionId={ID} />);
    await press("Add private note");
    type("Offline words");
    vi.mocked(saveNote).mockResolvedValue({ ok: false, error: { code: "service_unavailable" } });
    await press("Save note");
    expect(await screen.findByRole("alert")).toHaveTextContent("not saved");
    expect(field()).toHaveValue("Offline words");
    expect(drafts.get(ID)?.body).toBe("Offline words");
  });

  it("shows a version written elsewhere before replacing it", async () => {
    vi.mocked(readNote).mockResolvedValue({ ok: true, note: note("Original") });
    render(<StampNote collectionId={ID} />);
    await press("Edit note");
    type("Mine");
    vi.mocked(saveNote).mockResolvedValueOnce({ ok: false, error: { code: "conflict" }, note: note("Theirs", "r9") });
    await press("Save note");
    expect(await screen.findByText("Theirs")).toBeVisible();
    expect(field()).toHaveValue("Mine");
    vi.mocked(saveNote).mockResolvedValueOnce({ ok: true, note: note("Mine", "r10") });
    await press("Save note");
    await waitFor(() => expect(saveNote).toHaveBeenLastCalledWith(ID, "Mine", "r9"));
  });

  it("moves to a refusal, and asks again if the sheet was closed on it", async () => {
    vi.mocked(readNote).mockResolvedValue({ ok: true, note: note("Original") });
    const refused = { ok: false as const, error: { code: "conflict" as const }, note: note("Theirs", "r2") };
    vi.mocked(saveNote).mockResolvedValue(refused);
    const first = render(<StampNote collectionId={ID} />);
    await press("Edit note");
    // The editor takes focus on the next frame; an instant refusal must come after.
    await waitFor(() => expect(field()).toHaveFocus());
    type("Mine");
    await press("Save note");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveFocus());
    type("Mine, longer");
    first.unmount();

    // Reopened, nothing on screen says there is another version. Saving must not
    // replace it: the draft still names the revision it was started from.
    vi.mocked(readNote).mockResolvedValue({ ok: true, note: refused.note });
    render(<StampNote collectionId={ID} />);
    await waitFor(() => expect(readNote).toHaveBeenCalledTimes(2));
    expect(field()).toHaveValue("Mine, longer");
    await press("Save note");
    await waitFor(() => expect(saveNote).toHaveBeenLastCalledWith(ID, "Mine, longer", "r1"));
    expect(await screen.findByText("Theirs")).toBeVisible();
  });

  it("does not offer to delete a version the reader has not seen", async () => {
    drafts.set(ID, { body: "Mine", revision: "r1" });
    vi.mocked(readNote).mockResolvedValue({ ok: true, note: note("Theirs", "r2") });
    render(<StampNote collectionId={ID} />);
    await waitFor(() => expect(readNote).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve));
    expect(screen.queryByRole("button", { name: "Delete note" })).toBeNull();
  });

  it("does not offer to add a note when the existing one could not be read", async () => {
    vi.mocked(readNote).mockResolvedValueOnce({ ok: false, error: { code: "service_unavailable" } });
    render(<StampNote collectionId={ID} />);
    expect(await screen.findByText("Your note could not be loaded.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Add private note" })).toBeNull();
    vi.mocked(readNote).mockResolvedValueOnce({ ok: true, note: note("Still here") });
    await press("Try again");
    expect(await screen.findByText("Still here")).toBeVisible();
  });

  it("shows when the note was last edited, and an unchanged save does not move it", async () => {
    vi.mocked(readNote).mockResolvedValue({ ok: true, note: note("Original") });
    render(<StampNote collectionId={ID} />);
    const edited = await screen.findByText(/^Last edited/);
    expect(edited).toHaveTextContent(/2[34] Dec 2026/);
    expect(edited.querySelector("time")).toHaveAttribute("datetime", "2026-12-24T00:00:00Z");
    await press("Edit note");
    await press("Save note");
    expect(await screen.findByText(/^Last edited/)).toBeVisible();
    expect(saveNote).not.toHaveBeenCalled();
  });

  it.each(["save", "delete"])("keeps newer writing after a late %s response", async (action) => {
    vi.mocked(readNote).mockResolvedValue({ ok: true, note: note("Original") });
    const first = render(<StampNote collectionId={ID} />);
    await press("Edit note");
    type("First draft");
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    if (action === "save") {
      vi.mocked(saveNote).mockReturnValueOnce(pending.then(() => ({
        ok: false as const, error: { code: "conflict" as const }, note: note("Other", "r2"),
      })));
      await press("Save note");
      expect(saveNote).toHaveBeenCalled();
    } else {
      vi.mocked(deleteNote).mockReturnValueOnce(pending.then(() => ({ ok: true as const, note: null })));
      await press("Delete note");
      await press("Delete note");
      expect(deleteNote).toHaveBeenCalled();
    }
    first.unmount();
    render(<StampNote collectionId={ID} />);
    type("More writing");
    finish();
    await new Promise((resolve) => setTimeout(resolve));
    expect(drafts.get(ID)?.body).toBe("More writing");
  });

  it("is excluded from session replay", () => {
    render(<StampNote collectionId={ID} />);
    expect(screen.getByRole("region", { name: "Private note" })).toHaveAttribute("data-ph-no-capture");
  });
});
