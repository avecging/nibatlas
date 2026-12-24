"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  normalizeNote,
  noteLength,
  STAMP_NOTE_MAX,
  type StampNoteFailureCode,
  type StampNoteV1,
} from "@/src/api/v1/stamp-notes";
import { Button } from "@/src/components/ui/Button";
import { Icon } from "@/src/components/ui/Icon";
import { useCollection } from "@/src/features/collection/collection-store";
import { deleteNote, readNote, saveNote } from "@/src/features/collection/note-client";

import styles from "./StampNote.module.css";

type Mode = "view" | "edit" | "confirm-delete";

function failureMessage(code: StampNoteFailureCode, action: "saved" | "deleted"): string {
  if (code === "authentication_required") {
    return action === "saved"
      ? "Your session has ended. Copy your note, then sign in again to save it."
      : "Your session has ended. Sign in again to delete this note.";
  }
  if (code === "not_found") return "This stamp is no longer in your Passport.";
  return `Your note was not ${action}. Check your connection and try again.`;
}

/** In the reader's own time zone: this is when they wrote, not when they visited. */
function lastEdited(updatedAt: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(updatedAt));
}

/**
 * The reader's own note on one collected stamp.
 *
 * Shown wherever a stamp is enlarged: the Passport and a shop page. Only for
 * account collections — a preview impression has no account to keep a note with.
 *
 * Unsaved writing is held by the collection store, not here. A tap outside the
 * sheet closes it, and that must not cost anyone a paragraph.
 */
export function StampNote({
  collectionId,
  actionsHost,
  onEditingChange,
}: {
  readonly collectionId: string;
  /** Where Cancel and Save go while editing: the sheet's own footer. */
  readonly actionsHost?: HTMLElement | null;
  readonly onEditingChange?: (editing: boolean) => void;
}) {
  const { noteDrafts } = useCollection();
  const fieldId = useId();
  const [initialDraft] = useState(() => noteDrafts?.read(collectionId));
  const [note, setNote] = useState<StampNoteV1 | null>(null);
  const [load, setLoad] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<Mode>(initialDraft ? "edit" : "view");
  const [draft, setDraft] = useState(initialDraft?.body ?? "");
  /** The revision being edited: what a save is allowed to replace. */
  const [base, setBase] = useState<string | null>(initialDraft?.revision ?? null);
  /**
   * The revision the reader actually started from, which is what a stored draft
   * keeps. A conflict lets this editor replace the version it has just shown, but
   * a reopened one has shown nothing, so the server must be able to object again.
   */
  const startedFrom = useRef<string | null>(initialDraft?.revision ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Set when the stored note changed under this edit. `null` means it was deleted. */
  const [other, setOther] = useState<StampNoteV1 | null | undefined>(undefined);
  const [status, setStatus] = useState("");
  const sectionRef = useRef<HTMLElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const problemRef = useRef<HTMLDivElement & HTMLParagraphElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void readNote(collectionId, controller.signal).then((response) => {
      if (controller.signal.aborted) return;
      if (response.ok) setNote(response.note);
      setLoad(response.ok ? "ready" : "error");
    });
    return () => controller.abort();
  }, [attempt, collectionId]);

  const editing = mode === "edit";

  useEffect(() => {
    onEditingChange?.(editing);
    return () => onEditingChange?.(false);
  }, [editing, onEditingChange]);

  // The buttons can be pinned while this text scrolls, so a refusal is brought to
  // the reader: tapping Save again must never be how they miss it.
  useEffect(() => {
    if (busy || (other === undefined && !error)) return;
    problemRef.current?.focus({ preventScroll: true });
    problemRef.current?.scrollIntoView?.({ block: "start" });
  }, [busy, error, other]);

  const length = noteLength(normalizeNote(draft));
  const over = length - STAMP_NOTE_MAX;

  /** The control that was just used is gone, so focus stays with the note. */
  function settle(next: Mode, message = "") {
    setMode(next);
    setError(null);
    setStatus(message);
    sectionRef.current?.focus();
  }

  function edit() {
    const body = note?.body ?? "";
    setDraft(body);
    setBase(note?.revision ?? null);
    startedFrom.current = note?.revision ?? null;
    setOther(undefined);
    setError(null);
    setStatus("");
    setMode("edit");
    requestAnimationFrame(() => fieldRef.current?.focus());
  }

  function cancel() {
    noteDrafts?.clear(collectionId);
    if (other !== undefined) setNote(other);
    settle("view");
  }

  async function save() {
    const body = normalizeNote(draft);
    if (note && note.revision === base && note.body === body) {
      // Nothing changed, so the last-edited time must not move.
      cancel();
      return;
    }
    setBusy(true);
    setError(null);
    const submitted = noteDrafts?.read(collectionId);
    const response = await saveNote(collectionId, body, base);
    setBusy(false);
    if (response.ok) {
      if (submitted && noteDrafts?.read(collectionId) === submitted) noteDrafts.clear(collectionId);
      setNote(response.note);
      setLoad("ready");
      settle("view", "Note saved.");
    } else if (response.error.code === "conflict") {
      const current = response.note ?? null;
      setOther(current);
      setBase(current?.revision ?? null);
      // onChange already stored the draft. A reopened editor may have changed it.
    } else {
      setError(failureMessage(response.error.code, "saved"));
    }
  }

  async function remove() {
    if (!note) return;
    setBusy(true);
    setError(null);
    const submitted = noteDrafts?.read(collectionId);
    const response = await deleteNote(collectionId, note.revision);
    setBusy(false);
    if (response.ok) {
      if (submitted && noteDrafts?.read(collectionId) === submitted) noteDrafts.clear(collectionId);
      setNote(null);
      settle("view", "Note deleted.");
    } else if (response.error.code === "conflict") {
      if (submitted && noteDrafts?.read(collectionId) === submitted) noteDrafts.clear(collectionId);
      setNote(response.note ?? null);
      settle("view", "This note was changed on another device, so it was not deleted. The latest version is shown.");
    } else {
      setError(failureMessage(response.error.code, "deleted"));
    }
  }

  const formId = `${fieldId}-form`;
  const editActions = (
    <div className={styles.actions}>
      <Button variant="quiet" disabled={busy} onClick={cancel}>
        Cancel
      </Button>
      <Button type="submit" form={formId} disabled={busy || load === "loading" || length === 0 || over > 0}>
        {busy ? "Saving…" : "Save note"}
      </Button>
    </div>
  );

  return (
    <section
      className={`${styles.note} ph-no-capture`}
      // Excluded from session replay altogether, not only masked.
      data-ph-no-capture="true"
      data-no-drag="true"
      aria-label="Private note"
      ref={sectionRef}
      tabIndex={-1}
    >
      {mode === "edit" ? (
        <form
          className={styles.form}
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy && load !== "loading" && length > 0 && over <= 0) void save();
          }}
        >
          <label className={styles.label} htmlFor={fieldId}>
            Private note
          </label>
          <textarea
            className={styles.field}
            id={fieldId}
            ref={fieldRef}
            rows={5}
            dir="auto"
            value={draft}
            readOnly={busy}
            aria-invalid={over > 0}
            aria-describedby={`${fieldId}-hint`}
            onChange={(event) => {
              setDraft(event.target.value);
              noteDrafts?.write(collectionId, { body: event.target.value, revision: startedFrom.current });
            }}
          />
          <div className={styles.hint} id={`${fieldId}-hint`}>
            <span>Only shown to you.</span>
            <span data-over={over > 0}>
              {length.toLocaleString("en")} / {STAMP_NOTE_MAX.toLocaleString("en")}
            </span>
          </div>
          {over > 0 ? (
            <p className={styles.error} role="alert">
              Your note is over the {STAMP_NOTE_MAX.toLocaleString("en")}-character limit.
            </p>
          ) : null}
          {other !== undefined ? (
            <div className={styles.conflict} role="alert" ref={error ? null : problemRef} tabIndex={-1}>
              {other === null ? (
                <p>This note was deleted on another device. Save to keep your version, or cancel to leave it deleted.</p>
              ) : (
                <>
                  <p>This note was changed on another device. Save to replace that version, or cancel to keep it:</p>
                  <p className={styles.body} dir="auto">{other.body}</p>
                </>
              )}
            </div>
          ) : null}
          {error ? <p className={styles.error} role="alert" ref={problemRef} tabIndex={-1}>{error}</p> : null}
          {actionsHost ? createPortal(editActions, actionsHost) : editActions}
          {/* Deleting starts here, so reading a note never sits beside it. Only for
              the version being edited: another one has not been shown. */}
          {note && note.revision === base && other === undefined ? (
            <button
              className={`${styles.textAction} ${styles.danger}`}
              type="button"
              disabled={busy}
              onClick={() => {
                setError(null);
                setMode("confirm-delete");
                requestAnimationFrame(() => sectionRef.current?.focus());
              }}
            >
              Delete note
            </button>
          ) : null}
        </form>
      ) : load === "loading" ? (
        <p className={styles.quiet}>Loading your note…</p>
      ) : load === "error" ? (
        <>
          <p className={styles.quiet} role="status">Your note could not be loaded.</p>
          <div className={styles.actions}>
            <Button
              variant="quiet"
              onClick={() => {
                setLoad("loading");
                setAttempt((value) => value + 1);
              }}
            >
              Try again
            </Button>
          </div>
        </>
      ) : note && mode === "confirm-delete" ? (
        <>
          <p className={styles.quiet}>Delete this note? This cannot be undone. Your stamp stays.</p>
          {error ? <p className={styles.error} role="alert" ref={problemRef} tabIndex={-1}>{error}</p> : null}
          <div className={styles.textActions}>
            <button
              className={`${styles.textAction} ${styles.danger}`}
              type="button"
              disabled={busy}
              onClick={() => void remove()}
            >
              {busy ? "Deleting…" : "Delete note"}
            </button>
            {/* Back to the editor: anything typed there is still waiting. */}
            <button
              className={styles.textAction}
              type="button"
              disabled={busy}
              onClick={() => {
                setError(null);
                setMode("edit");
                requestAnimationFrame(() => fieldRef.current?.focus());
              }}
            >
              Keep note
            </button>
          </div>
        </>
      ) : note ? (
        <div className={styles.saved}>
          <h3 className={styles.label}>Private note</h3>
          <p className={styles.body} dir="auto">{note.body}</p>
          <p className={styles.edited}>
            Last edited <time dateTime={note.updatedAt}>{lastEdited(note.updatedAt)}</time>
          </p>
          <button className={styles.editAction} type="button" aria-label="Edit note" onClick={edit}>
            <Icon name="pen" size={18} />
          </button>
        </div>
      ) : (
        <button className={styles.textAction} type="button" onClick={edit}>
          <Icon name="pen" size={18} />
          Add private note
        </button>
      )}
      <p className={status ? styles.quiet : styles.empty} role="status">{status}</p>
    </section>
  );
}
