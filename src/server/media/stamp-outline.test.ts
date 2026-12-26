// @vitest-environment node
import { deflateSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { isStampOutline, SEAL_SHAPE_OUTLINES } from '@/src/domain/stamp-outline';
import { png } from './png.fixture';
import { stampOutline } from './stamp-outline';

/** Draws ink wherever `ink(x, y)` says so; colour is irrelevant to an outline. */
export function drawing(ink: (x: number, y: number) => boolean) {
  const raw = Buffer.alloc((1200 * 4 + 1) * 800);
  for (let y = 0; y < 800; y++) for (let x = 0; x < 1200; x++) if (ink(x, y)) raw.fill(255, y * 4801 + 1 + x * 4, y * 4801 + 5 + x * 4);
  return png(1200, 800, { compressed: deflateSync(raw, { level: 1 }) });
}
const numbers = (path: string) => path.match(/\d+/g)!.map(Number);
const ring = (x: number, y: number) => Math.abs(Math.hypot(x - 600, y - 400) - 300) < 4;

it('fills a drawn frame and says nothing about what is inside it', () => {
  const empty = stampOutline(drawing(ring));
  const busy = stampOutline(drawing((x, y) => ring(x, y) || (Math.hypot(x - 600, y - 400) < 280 && (x % 90 < 6 || y % 70 < 5))));
  expect(busy).toBe(empty);
  expect(empty.match(/M/g)).toHaveLength(1);
  const xs = numbers(empty).filter((_, i) => i % 2 === 0);
  expect(Math.min(...xs)).toBeGreaterThanOrEqual(73); expect(Math.max(...xs)).toBeLessThanOrEqual(227);
});
it('joins separate lettering into one shape instead of showing the letters', () => {
  const words = stampOutline(drawing((x, y) => y > 300 && y < 500 && x > 200 && x < 1000 && x % 50 < 20));
  expect(words.match(/M/g)).toHaveLength(1);
  expect(words.match(/L/g)!.length).toBeLessThan(8);
});
it('keeps a full frame a rectangle, right to the edge', () => {
  expect(stampOutline(drawing((x, y) => (x < 8 || y < 8 || x >= 1192 || y >= 792))).match(/L/g)).toHaveLength(3);
});
it('refuses artwork with nothing to outline', () => {
  expect(() => stampOutline(drawing(() => false))).toThrow();
});
it('accepts only plain paths', () => {
  for (const path of Object.values(SEAL_SHAPE_OUTLINES)) expect(isStampOutline(path)).toBe(true);
  expect(isStampOutline(stampOutline(drawing(ring)))).toBe(true);
  for (const bad of [null, '', 'M0 0Z', 'M0 0L9 9Z', 'M0 0L9 0L9 9', 'm0 0L9 0L9 9Z', 'M0 0L9 0L9 9Z"/>', 'M0 0L9 0L9 9ZL1 1Z', 'M0.5 0L9 0L9 9Z']) expect(isStampOutline(bad)).toBe(false);
});
