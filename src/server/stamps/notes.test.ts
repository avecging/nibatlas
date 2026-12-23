import { describe, expect, it, vi } from 'vitest';
import { STAMP_OWNER, ISSUED_STAMP } from '@/src/test/stamp';
import { handleStampNote, type StampNoteGateway } from './notes';

const REVISION = '30000000-0000-4000-8000-000000000001';
const NOTE = { body: 'Bought ink', revision: REVISION, updatedAt: '2026-12-24T00:00:00Z' };
const ORIGIN = 'https://nibatlas.test';
const url = `${ORIGIN}/api/v1/collections/${ISSUED_STAMP.id}/note`;

function gateway(overrides: Partial<StampNoteGateway> = {}) {
  return { getIdentity: vi.fn(async () => STAMP_OWNER), read: vi.fn(async () => ({ code: 'ok', note: NOTE })),
    save: vi.fn(async () => ({ code: 'ok', note: NOTE })), remove: vi.fn(async () => ({ code: 'ok', note: null })), ...overrides };
}
function send(method: string, input?: unknown, origin = ORIGIN) {
  return new Request(url, { method, headers: { origin, 'content-type': 'application/json' },
    ...(input === undefined ? {} : { body: JSON.stringify(input) }) });
}
const run = (request: Request, g = gateway(), id: string = ISSUED_STAMP.id) => handleStampNote(request, id, g);

describe('stamp note route', () => {
  it('returns only the note fields, uncached', async () => {
    const response = await run(send('GET'), gateway({ read: async () => ({ code: 'ok', note: { ...NOTE, user_id: STAMP_OWNER } }) }));
    expect(await response.json()).toEqual({ ok: true, note: NOTE });
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });
  it('normalizes and saves, passing the revision being replaced', async () => {
    const g = gateway();
    expect((await run(send('PUT', { body: '  one\r\ntwo \n', revision: REVISION }), g)).status).toBe(200);
    expect(g.save).toHaveBeenCalledWith(ISSUED_STAMP.id, 'one\ntwo', REVISION);
  });
  it.each(['a', '墨', '🖋'])('accepts 2000 of %s and refuses 2001', async character => {
    expect((await run(send('PUT', { body: character.repeat(2000), revision: null }))).status).toBe(200);
    const g = gateway();
    expect((await run(send('PUT', { body: character.repeat(2001), revision: null }), g)).status).toBe(400);
    expect(g.save).not.toHaveBeenCalled();
  });
  it.each([
    { body: ' \n ', revision: null }, { body: 'x' }, { body: 'x', revision: 'no' }, { body: 1, revision: null },
    { body: 'x\0y', revision: null }, { body: 'x\ud800', revision: null }, { body: 'x', revision: null, userId: STAMP_OWNER },
    { body: 'x'.repeat(20_000), revision: null },
  ])('refuses an invalid save %#', async input => {
    const g = gateway();
    expect((await run(send('PUT', input), g)).status).toBe(400);
    expect(g.save).not.toHaveBeenCalled();
  });
  it('requires a revision to delete', async () => {
    const g = gateway();
    expect((await run(send('DELETE', {}), g)).status).toBe(400);
    expect(g.remove).not.toHaveBeenCalled();
    expect(await (await run(send('DELETE', { revision: REVISION }), g)).json()).toEqual({ ok: true, note: null });
  });
  it('returns the current note with a conflict', async () => {
    const response = await run(send('PUT', { body: 'x', revision: null }), gateway({ save: async () => ({ code: 'conflict', note: NOTE }) }));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ ok: false, error: { code: 'conflict' }, note: NOTE });
  });
  it.each(['PUT', 'DELETE'])('refuses a cross-origin %s before anything else', async method => {
    const g = gateway();
    expect((await run(send(method, { body: 'x', revision: REVISION }, 'https://evil.test'), g)).status).toBe(403);
    expect(g.getIdentity).not.toHaveBeenCalled();
  });
  it('refuses anonymous, unknown and malformed requests', async () => {
    const anonymous = gateway({ getIdentity: vi.fn(async () => null) });
    expect((await run(send('GET'), anonymous)).status).toBe(401);
    expect(anonymous.read).not.toHaveBeenCalled();
    expect((await run(send('GET'), gateway({ read: async () => ({ code: 'not_found' }) }))).status).toBe(404);
    expect((await run(send('GET'), gateway(), 'nope')).status).toBe(400);
  });
  it('contains provider failures without logging them', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await run(send('GET'), gateway({ read: async () => { throw new Error('private words'); } }));
    expect(await response.json()).toEqual({ ok: false, error: { code: 'service_unavailable' } });
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
