/** Private note on one collected stamp. Shared by the route and the browser. */
export const STAMP_NOTE_MAX = 2000;

export interface StampNoteV1 {
  readonly body: string;
  /** Opaque. Sent back with an edit or delete so an old copy cannot overwrite a newer one. */
  readonly revision: string;
  readonly updatedAt: string;
}

export const STAMP_NOTE_FAILURE_STATUS = {
  invalid_request: 400, authentication_required: 401, untrusted_origin: 403,
  not_found: 404, conflict: 409, service_unavailable: 503,
} as const;
export type StampNoteFailureCode = keyof typeof STAMP_NOTE_FAILURE_STATUS;

export type StampNoteResponseV1 =
  | { readonly ok: true; readonly note: StampNoteV1 | null }
  /** `note` is what is stored now; present only for `conflict`. */
  | { readonly ok: false; readonly error: { readonly code: StampNoteFailureCode }; readonly note?: StampNoteV1 | null };

/** Counts what a reader would call characters more closely than `.length`, and matches the database. */
export function noteLength(value: string): number { return [...value].length; }

/** What is stored: one newline form and no blank edges. */
export function normalizeNote(value: string): string { return value.replace(/\r\n?/g, '\n').trim(); }
