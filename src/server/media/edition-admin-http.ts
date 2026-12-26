import { validCreatorCredit } from '@/src/domain/creator-credit';
import { decodeAdminEditions } from '@/src/features/admin/edition-contract';
import { object, UUID } from '@/src/features/admin/shop-contract';
import { STAMP_INKS, STAMP_ORIGINS } from '@/src/features/admin/stamp-contract';
import { AdminForbiddenError, adminFailure, authorizeAdmin, type AdminGateway } from '@/src/server/admin/http';
import { ADMIN_HEADERS } from '@/src/server/admin/shop-http';
import { MediaOperationError, type PrivateMediaStore } from './http';
import { InvalidMedia, MAX_MEDIA_BYTES, readBounded } from './png';
import { stampOutline } from './stamp-outline';

export type EditionAction = 'list' | 'create' | 'discard' | 'outline_source' | 'outline' | 'release';
export interface EditionAdminGateway extends AdminGateway {
  operation(action: EditionAction, shopId: string, payload?: Record<string, unknown>): Promise<unknown>;
  store: PrivateMediaStore;
  /** Off unless the server says otherwise. Drafts can be prepared either way. */
  releaseEnabled: boolean;
}
const FIELDS: Record<string, readonly string[]> = {
  create: ['label', 'origin', 'creatorName', 'creatorUrl', 'ink'],
  discard: ['stampId'], outline: ['versionId'], release: ['stampId', 'revision', 'currentStampId'],
};
const fail = (code: string, status: number) => Response.json({ error: { code } }, { status, headers: ADMIN_HEADERS });

export async function handleEditionAdmin(request: Request, shopId: string, gateway: EditionAdminGateway): Promise<Response> {
  let action = 'list';
  try {
    const role = await authorizeAdmin(gateway, 'editor');
    if (role instanceof Response) return role;
    if (!UUID.test(shopId) || new URL(request.url).search || !['GET', 'POST'].includes(request.method)) return adminFailure('invalid_request');
    const reply = (value: unknown) => Response.json(
      { editions: decodeAdminEditions(value), releaseEnabled: gateway.releaseEnabled }, { headers: ADMIN_HEADERS });
    if (request.method === 'GET') return reply(await gateway.operation('list', shopId));
    if (request.headers.get('origin') !== new URL(request.url).origin) return adminFailure('forbidden');
    if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return adminFailure('invalid_request');
    let payload: Record<string, unknown>;
    try {
      payload = object(JSON.parse(new TextDecoder().decode(await readBounded(request.body, 4096))));
      action = String(payload.action);
      delete payload.action;
      const fields = Object.hasOwn(FIELDS, action) ? FIELDS[action]! : [];
      if (!fields.length || Object.keys(payload).some(key => !fields.includes(key))) throw Error();
      if (action === 'create') {
        for (const key of ['label', 'creatorName', 'creatorUrl']) {
          if (typeof payload[key] === 'string') payload[key] = payload[key].trim();
          if (payload[key] === null || payload[key] === '') delete payload[key];
        }
        if (!(payload.label === undefined || (typeof payload.label === 'string' && payload.label.length <= 40))
          || !STAMP_ORIGINS.includes(payload.origin as never) || !STAMP_INKS.includes(payload.ink as never)
          || !validCreatorCredit(payload.creatorName, payload.creatorUrl)) throw Error();
      } else for (const key of fields) {
        if (typeof payload[key] !== 'string' || !(key === 'revision' ? /^[a-f0-9]{32}$/ : UUID).test(payload[key])) throw Error();
      }
    } catch { return adminFailure('invalid_request'); }
    if (action === 'release') {
      if (role !== 'admin') return adminFailure('forbidden');
      if (!gateway.releaseEnabled) return fail('releases_off', 409);
    }
    if (action === 'outline') {
      const source = object(await gateway.operation('outline_source', shopId, payload));
      if (typeof source.storageKey !== 'string') throw Error();
      const stored = await gateway.store.get(source.storageKey);
      if (!stored || stored.contentType !== 'image/png') return fail('stamp_artwork_not_found', 404);
      payload = { ...payload, path: stampOutline(await readBounded(stored.body, MAX_MEDIA_BYTES)) };
    }
    return reply(await gateway.operation(action as EditionAction, shopId, payload));
  } catch (error) {
    if (error instanceof AdminForbiddenError) return adminFailure('forbidden');
    if (error instanceof InvalidMedia) return fail('outline_failed', 422);
    if (error instanceof MediaOperationError) {
      if (error.code === 'P0002') return fail('stamp_artwork_not_found', 404);
      if (error.code === 'PT409') return fail('revision_conflict', 409);
      if (error.code === '54000') return fail('stamp_limit', 429);
      if (error.code === '23505') return fail(action === 'release' ? 'duplicate_artwork' : 'draft_exists', 409);
      if (['22023', '23514', '23503', '22P02'].includes(error.code)) return fail('invalid_stamp_target', 422);
    }
    return adminFailure('service_unavailable');
  }
}
