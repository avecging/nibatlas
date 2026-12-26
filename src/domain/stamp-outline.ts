import type { ShopSealShape } from './shop-seal';

/** Outlines are drawn on this grid, a quarter of the 1200 x 800 artwork. */
export const OUTLINE_WIDTH = 300;
export const OUTLINE_HEIGHT = 200;

/** Exactly what the database accepts: whole numbers and straight lines, nothing else. */
export function isStampOutline(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 8 && value.length <= 8000
    && /^[MLZ0-9 ]+$/.test(value)
    && value.slice(0, -1).split('Z').every(loop => /^M\d{1,3} \d{1,3}(?:L\d{1,3} \d{1,3}){2,}$/.test(loop))
    && value.endsWith('Z');
}

/** Default seals have a fixed frame, so their outline is that frame, filled. */
export const SEAL_SHAPE_OUTLINES: Record<ShopSealShape, string> = {
  shield: 'M18 31L60 26L150 20L240 26L282 31L282 109L262 141L215 162L150 184L85 162L38 141L18 109Z',
  rectangle: 'M18 26L282 26L282 174L18 174Z',
  oval: 'M286 100L275 70L246 47L202 32L150 26L98 32L54 47L25 70L14 100L25 130L54 153L98 168L150 174L202 168L246 153L275 130Z',
};
