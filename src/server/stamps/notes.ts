import { isShopId } from '@/src/api/v1/saved-shops';
import { normalizeNote, noteLength, STAMP_NOTE_FAILURE_STATUS, STAMP_NOTE_MAX,
  type StampNoteFailureCode, type StampNoteResponseV1, type StampNoteV1 } from '@/src/api/v1/stamp-notes';
import { createSupabaseServerClient } from '@/src/server/supabase/server-client';
import { body, object } from './http';

export interface StampNoteGateway {
  getIdentity(): Promise<string | null>;
  read(collectionId: string): Promise<unknown>;
  save(collectionId: string, note: string, revision: string | null): Promise<unknown>;
  remove(collectionId: string, revision: string): Promise<unknown>;
}

/** 2000 characters are at most 8 KB of UTF-8; the rest covers escaped newlines and the envelope. */
const MAX_BODY_BYTES = 16_384;

function json(payload: StampNoteResponseV1, status = 200) {
  return Response.json(payload, { status, headers: { 'Cache-Control': 'private, no-store', Pragma: 'no-cache', Vary: 'Cookie' } });
}
function failure(code: StampNoteFailureCode, note?: StampNoteV1 | null) {
  return json({ ok: false, error: { code }, ...(note === undefined ? {} : { note }) }, STAMP_NOTE_FAILURE_STATUS[code]);
}
function noteFrom(value: unknown): StampNoteV1 | null {
  if (value === null) return null;
  const note = object(value);
  if (typeof note['body'] !== 'string' || typeof note['revision'] !== 'string' || !isShopId(note['revision'])
    || typeof note['updatedAt'] !== 'string') throw new Error('Invalid note');
  return { body: note['body'], revision: note['revision'], updatedAt: note['updatedAt'] };
}

/** Never logs: a failure here may carry the reader's own words. */
export async function handleStampNote(request: Request, collectionId: string, gateway: StampNoteGateway): Promise<Response> {
  try {
    const url = new URL(request.url);
    const mutation = request.method !== 'GET';
    if (!isShopId(collectionId) || url.search) return failure('invalid_request');
    if (mutation && request.headers.get('origin') !== url.origin) return failure('untrusted_origin');
    const owner = await gateway.getIdentity();
    if (!owner || !isShopId(owner)) return failure('authentication_required');

    const id = collectionId.toLowerCase();
    let input: Record<string, unknown> = {};
    if (mutation) {
      try { input = await body(request, MAX_BODY_BYTES); } catch { return failure('invalid_request'); }
    }
    const revision = input['revision'];
    let result: unknown;
    if (request.method === 'GET') {
      result = await gateway.read(id);
    } else if (request.method === 'PUT') {
      if (Object.keys(input).some(key => key !== 'body' && key !== 'revision') || typeof input['body'] !== 'string'
        || (revision !== null && (typeof revision !== 'string' || !isShopId(revision)))) return failure('invalid_request');
      const note = normalizeNote(input['body']);
      // Postgres text cannot hold NUL or an unpaired surrogate.
      if (!note || noteLength(note) > STAMP_NOTE_MAX || /[\0\p{Cs}]/u.test(note)) return failure('invalid_request');
      result = await gateway.save(id, note, revision);
    } else if (request.method === 'DELETE') {
      if (Object.keys(input).some(key => key !== 'revision') || typeof revision !== 'string' || !isShopId(revision)) return failure('invalid_request');
      result = await gateway.remove(id, revision);
    } else return failure('invalid_request');

    const outcome = object(result);
    if (outcome['code'] === 'not_found') return failure('not_found');
    const note = noteFrom(outcome['note']);
    if (outcome['code'] === 'conflict') return failure('conflict', note);
    return outcome['code'] === 'ok' ? json({ ok: true, note }) : failure('service_unavailable');
  } catch { return failure('service_unavailable'); }
}

export async function stampNoteRoute(request: Request, collectionId: string): Promise<Response> {
  try {
    const client = await createSupabaseServerClient();
    const rpc = async (name: string, args: Record<string, unknown>) => {
      const { data, error } = await client.rpc(name, args);
      if (error) throw new Error('Note unavailable');
      return data as unknown;
    };
    return await handleStampNote(request, collectionId, {
      getIdentity: async () => {
        const { data, error } = await client.auth.getClaims();
        return !error && typeof data?.claims.sub === 'string' ? data.claims.sub : null;
      },
      read: id => rpc('read_stamp_note', { p_collection_id: id }),
      save: (id, note, revision) => rpc('save_stamp_note', { p_collection_id: id, p_body: note, p_revision: revision }),
      remove: (id, revision) => rpc('delete_stamp_note', { p_collection_id: id, p_revision: revision }),
    });
  } catch { return failure('service_unavailable'); }
}
