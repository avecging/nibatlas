// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
import { AdminForbiddenError } from '@/src/server/admin/http';
import { handleEditionAdmin, type EditionAdminGateway } from './edition-admin-http';
import { MediaOperationError } from './http';
import { png } from './png.fixture';

const shop = '71000000-0000-4000-8000-000000000001', id = '71000000-0000-4000-8000-000000000002', rev = 'a'.repeat(32);
const version = { id, stampId: id, designVersion: 1, kind: 'uploaded', origin: 'commissioned', status: 'draft', ink: 'teal', creatorName: 'Synthetic Artist',
  creatorUrl: null, hasArtwork: true, active: false, revision: rev, templateData: null, latest: true, outline: null };
const row = { stampId: id, number: 2, label: 'Festive', state: 'draft', collected: false, periods: [], revision: rev, versions: [version] };
let gateway: EditionAdminGateway;
const post = (body: unknown, origin = 'https://nib.test') => handleEditionAdmin(new Request('https://nib.test/x', { method: 'POST',
  headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), shop, gateway);
const release = { action: 'release', stampId: id, revision: rev, currentStampId: shop };
const code = async (response: Response) => [response.status, ((await response.json()) as { error: { code: string } }).error.code];

beforeEach(() => {
  gateway = { getIdentity: vi.fn(async () => id), getAccess: vi.fn(async () => ({ role: 'admin' })), listAudit: vi.fn(), releaseEnabled: true,
    operation: vi.fn(async (action: string) => action === 'outline_source' ? { storageKey: 'private-key' } : [row]),
    store: { putOnce: vi.fn(), get: vi.fn(async () => ({ size: 1, contentType: 'image/png', body: new Blob([Uint8Array.from(png(1200, 800))]).stream() })) } };
});

it('lists editions for editors and says whether releases are on', async () => {
  gateway.getAccess = async () => ({ role: 'editor' });
  gateway.releaseEnabled = false;
  const response = await handleEditionAdmin(new Request('https://nib.test/x'), shop, gateway);
  expect(await response.json()).toEqual({ editions: [row], releaseEnabled: false });
  expect(response.headers.get('Cache-Control')).toContain('no-store');
});
it('turns away readers and other sites before any operation', async () => {
  expect((await post(release, 'https://evil.test')).status).toBe(403);
  gateway.getAccess = async () => ({ role: 'user' });
  expect((await post(release)).status).toBe(403);
  gateway.getIdentity = async () => null;
  expect((await post(release)).status).toBe(401);
  expect(gateway.operation).not.toHaveBeenCalled();
});
it('releases only for an admin, and only when the server allows it', async () => {
  expect((await post(release)).status).toBe(200);
  expect(gateway.operation).toHaveBeenCalledWith('release', shop, { stampId: id, revision: rev, currentStampId: shop });
  vi.mocked(gateway.operation).mockClear();
  gateway.releaseEnabled = false;
  expect(await code(await post(release))).toEqual([409, 'releases_off']);
  gateway.releaseEnabled = true;
  gateway.getAccess = async () => ({ role: 'editor' });
  expect((await post(release)).status).toBe(403);
  expect(gateway.operation).not.toHaveBeenCalled();
});
it('accepts a named draft and rejects anything it does not know', async () => {
  expect((await post({ action: 'create', label: ' Festive ', origin: 'commissioned', creatorName: '', creatorUrl: '', ink: 'teal' })).status).toBe(200);
  expect(gateway.operation).toHaveBeenCalledWith('create', shop, { label: 'Festive', origin: 'commissioned', ink: 'teal' });
  vi.mocked(gateway.operation).mockClear();
  for (const bad of [{ action: 'create', origin: 'commissioned', ink: 'teal', label: 'x'.repeat(41) }, { action: 'create', origin: 'commissioned', ink: 'red' },
    { action: 'outline', versionId: id, path: 'M0 0L9 0L9 9Z' }, { action: 'outline_source', versionId: id }, { action: 'list' }, { action: 'constructor' },
    { ...release, revision: 'x' }, { action: 'discard' }]) expect((await post(bad)).status).toBe(400);
  expect(gateway.operation).not.toHaveBeenCalled();
});
it('makes the outline from the stored artwork, never from the request', async () => {
  // The fixture is fully transparent, so there is nothing to draw.
  expect(await code(await post({ action: 'outline', versionId: id }))).toEqual([422, 'outline_failed']);
  expect(gateway.store.get).toHaveBeenCalledWith('private-key');
  const raw = Buffer.alloc(4801 * 800);
  for (let y = 200; y < 600; y++) raw.fill(255, y * 4801 + 1 + 800, y * 4801 + 1 + 4000);
  gateway.store.get = vi.fn(async () => ({ size: 1, contentType: 'image/png', body: new Blob([Uint8Array.from(png(1200, 800, { raw }))]).stream() }));
  expect((await post({ action: 'outline', versionId: id })).status).toBe(200);
  expect(gateway.operation).toHaveBeenLastCalledWith('outline', shop, { versionId: id, path: 'M50 50L250 50L250 150L50 150Z' });
});
it('explains why the database refused', async () => {
  for (const [sql, expected] of [['PT409', [409, 'revision_conflict']], ['23505', [409, 'duplicate_artwork']], ['22023', [422, 'invalid_stamp_target']]] as const) {
    gateway.operation = async () => { throw new MediaOperationError(sql); };
    expect(await code(await post(release))).toEqual(expected);
  }
  expect(await code(await post({ action: 'discard', stampId: id }))).toEqual([422, 'invalid_stamp_target']);
  gateway.operation = async () => { throw new AdminForbiddenError(); };
  expect((await post(release)).status).toBe(403);
});
