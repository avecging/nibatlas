import { isShopId } from '@/src/api/v1/saved-shops';
import { STAMP_NOTE_FAILURE_STATUS, type StampNoteFailureCode, type StampNoteResponseV1,
  type StampNoteV1 } from '@/src/api/v1/stamp-notes';
import { record } from './collection-client';

const UNAVAILABLE: StampNoteResponseV1 = { ok: false, error: { code: 'service_unavailable' } };
const TIMEOUT_MS = 20_000;

function note(value: unknown): StampNoteV1 | null {
  if (value === null) return null;
  const { body, revision, updatedAt } = record(value);
  if (typeof body !== 'string' || typeof revision !== 'string' || !isShopId(revision)
    || typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt))) throw new Error('Invalid response');
  return { body, revision, updatedAt };
}

async function noteRequest(collectionId: string, init: RequestInit): Promise<StampNoteResponseV1> {
  try {
    const response = await fetch(`/api/v1/collections/${collectionId}/note`, {
      ...init, credentials: 'same-origin', cache: 'no-store',
      // A write always settles, so the reader is never left on "Saving…".
      signal: init.signal ?? AbortSignal.timeout(TIMEOUT_MS),
    });
    const value = record(await response.json());
    if (response.ok && value['ok'] === true) return { ok: true, note: note(value['note']) };
    const code = record(value['error'])['code'];
    if (typeof code !== 'string' || !Object.hasOwn(STAMP_NOTE_FAILURE_STATUS, code)) return UNAVAILABLE;
    return { ok: false, error: { code: code as StampNoteFailureCode },
      ...(code === 'conflict' ? { note: note(value['note']) } : {}) };
  } catch { return UNAVAILABLE; }
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export function readNote(collectionId: string, signal: AbortSignal) {
  return noteRequest(collectionId, { signal });
}
export function saveNote(collectionId: string, body: string, revision: string | null) {
  return noteRequest(collectionId, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ body, revision }) });
}
export function deleteNote(collectionId: string, revision: string) {
  return noteRequest(collectionId, { method: 'DELETE', headers: JSON_HEADERS, body: JSON.stringify({ revision }) });
}
