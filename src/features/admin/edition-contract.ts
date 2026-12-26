import { isStampOutline } from '@/src/domain/stamp-outline';
import { object, UUID } from './shop-contract';
import { decodeAdminStamps, type AdminStampVersion } from './stamp-contract';

export interface AdminEditionVersion extends AdminStampVersion {
  /** The version readers of this edition collect, or will. */
  readonly latest: boolean;
  readonly outline: string | null;
}
export interface AdminEdition {
  readonly stampId: string;
  readonly number: number;
  readonly label: string | null;
  readonly state: 'current' | 'draft' | 'past';
  /** Whether anyone has it. Never how many: one could describe one person's visit. */
  readonly collected: boolean;
  readonly periods: readonly { readonly from: string; readonly to: string | null }[];
  readonly revision: string;
  readonly versions: readonly AdminEditionVersion[];
}
export interface AdminEditions { readonly editions: readonly AdminEdition[]; readonly releaseEnabled: boolean }

const isTime = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));

export function decodeAdminEditions(value: unknown): AdminEdition[] {
  if (!Array.isArray(value) || value.length > 50) throw Error('Invalid editions');
  return value.map(item => {
    const r = object(item);
    if (typeof r.stampId !== 'string' || !UUID.test(r.stampId) || !Number.isInteger(r.number) || Number(r.number) < 1
      || !(r.label === null || (typeof r.label === 'string' && r.label.length > 0 && r.label.length <= 40))
      || !['current', 'draft', 'past'].includes(String(r.state)) || typeof r.collected !== 'boolean'
      || typeof r.revision !== 'string' || !/^[a-f0-9]{32}$/.test(r.revision)
      || !Array.isArray(r.periods) || !Array.isArray(r.versions)) throw Error('Invalid edition');
    const periods = r.periods.map(entry => {
      const p = object(entry);
      if (!isTime(p.from) || !(p.to === null || isTime(p.to))) throw Error('Invalid edition period');
      return { from: p.from, to: p.to };
    });
    const extra = r.versions.map(entry => {
      const v = object(entry);
      if (typeof v.latest !== 'boolean' || !(v.outline === null || isStampOutline(v.outline))) throw Error('Invalid edition version');
      return { latest: v.latest, outline: v.outline };
    });
    return { stampId: r.stampId, number: Number(r.number), label: r.label, state: r.state as AdminEdition['state'],
      collected: r.collected, periods, revision: r.revision,
      versions: decodeAdminStamps(r.versions).map((version, i) => ({ ...version, ...extra[i]! })) };
  });
}
export const editionAdminPath = (shopId: string) => `/api/v1/admin/shops/${shopId}/stamp/editions`;
