import { isStampOutline, OUTLINE_HEIGHT as H, OUTLINE_WIDTH as W } from '@/src/domain/stamp-outline';
import { InvalidMedia, validatePng } from './png';

/**
 * How far a gap is bridged, in grid cells (32 px of artwork). Wide enough that
 * separate strokes and letters join into one shape instead of showing through.
 */
const CLOSE = 8;
/** Faint paper texture and soft edges are not part of the shape. */
const SOLID = 32;
const CELL = 4;

/** Grows (or, inverted, shrinks) a mask by CLOSE cells: rows, then columns. */
function grow(mask: Uint8Array, width: number, height: number, on: 0 | 1): Uint8Array {
  let from = mask;
  for (const [length, lines, step, stride] of [[width, height, 1, width], [height, width, width, 1]] as const) {
    const to = new Uint8Array(from.length).fill(1 - on);
    for (let line = 0; line < lines; line++) {
      let last = -Infinity;
      const base = line * stride;
      for (let i = 0; i < length; i++) {
        if (from[base + i * step] === on) last = i;
        if (i - last <= CLOSE) to[base + i * step] = on;
      }
      last = Infinity;
      for (let i = length - 1; i >= 0; i--) {
        if (from[base + i * step] === on) last = i;
        if (last - i <= CLOSE) to[base + i * step] = on;
      }
    }
    from = to;
  }
  return from;
}

function simplify(points: readonly (readonly [number, number])[], tolerance: number): (readonly [number, number])[] {
  const keep = new Uint8Array(points.length);
  const stack: [number, number][] = [[0, points.length - 1]];
  keep[0] = keep[points.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = points[a]!, [bx, by] = points[b]!;
    const length = Math.hypot(bx - ax, by - ay);
    let far = tolerance, at = -1;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = points[i]!;
      const d = length ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length : Math.hypot(x - ax, y - ay);
      if (d > far) { far = d; at = i; }
    }
    if (at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return points.filter((_, i) => keep[i]);
}

/**
 * The filled shape of a stamp, for collectors who have an earlier one.
 *
 * Never a recoloured copy: a one-ink stamp's transparency is the drawing. The
 * artwork is reduced to a coarse grid, gaps are bridged, everything enclosed is
 * filled, and only the outer edge is kept, as a path of whole numbers.
 */
export function stampOutline(png: Uint8Array): string {
  const pixels = new Uint8Array(1200 * 800 * 4);
  validatePng(png, true, pixels);

  // A border as wide as the bridging, so shapes touching the edge behave the same.
  const w = W + CLOSE * 2 + 2, h = H + CLOSE * 2 + 2, pad = CLOSE + 1;
  let mask: Uint8Array = new Uint8Array(w * h);
  for (let y = 0; y < 800; y++) for (let x = 0; x < 1200; x++) {
    if (pixels[(y * 1200 + x) * 4 + 3]! >= SOLID) mask[(Math.floor(y / CELL) + pad) * w + Math.floor(x / CELL) + pad] = 1;
  }
  mask = grow(grow(mask, w, h, 1), w, h, 0);

  // Whatever the outside cannot reach is inside.
  const outside = new Uint8Array(w * h), queue = [0];
  outside[0] = 1;
  while (queue.length) {
    const at = queue.pop()!, x = at % w;
    for (const next of [x > 0 ? at - 1 : -1, x < w - 1 ? at + 1 : -1, at - w, at + w]) {
      if (next >= 0 && next < w * h && !outside[next] && !mask[next]) { outside[next] = 1; queue.push(next); }
    }
  }
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && !outside[(y + pad) * w + x + pad];

  // Walk each edge between inside and outside, keeping the inside on the right.
  const edges = new Map<number, number[]>();
  const key = (x: number, y: number) => y * (W + 1) + x;
  const edge = (ax: number, ay: number, bx: number, by: number) => {
    const from = key(ax, ay);
    edges.set(from, [...(edges.get(from) ?? []), key(bx, by)]);
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!inside(x, y)) continue;
    if (!inside(x, y - 1)) edge(x, y, x + 1, y);
    if (!inside(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
    if (!inside(x, y + 1)) edge(x + 1, y + 1, x, y + 1);
    if (!inside(x - 1, y)) edge(x, y + 1, x, y);
  }
  const loops: { path: string; area: number }[] = [];
  for (const start of edges.keys()) {
    while (edges.get(start)?.length) {
      const points: [number, number][] = [];
      let at = start;
      do {
        points.push([at % (W + 1), Math.floor(at / (W + 1))]);
        at = edges.get(at)!.pop()!;
      } while (at !== start);
      const area = Math.abs(points.reduce((sum, [x, y], i) => {
        const [nx, ny] = points[(i + 1) % points.length]!;
        return sum + x * ny - nx * y;
      }, 0)) / 2;
      // Split at the farthest point: a closed loop has no two ends of its own.
      const [sx, sy] = points[0]!;
      const far = points.reduce((best, [x, y], i) => {
        const [bx, by] = points[best]!;
        return Math.hypot(x - sx, y - sy) > Math.hypot(bx - sx, by - sy) ? i : best;
      }, 0);
      const line = [...simplify(points.slice(0, far + 1), 0.7),
        ...simplify([...points.slice(far), points[0]!], 0.7).slice(1, -1)];
      if (line.length >= 3) loops.push({ area, path: `M${line.map(([x, y]) => `${x} ${y}`).join('L')}Z` });
    }
  }
  loops.sort((a, b) => b.area - a.area);
  // Specks would hint at detail; the largest shape always stays.
  const path = loops.filter((loop, i) => i === 0 || loop.area >= 120).map(loop => loop.path).join('');
  if (!isStampOutline(path)) throw new InvalidMedia('No usable outline');
  return path;
}
