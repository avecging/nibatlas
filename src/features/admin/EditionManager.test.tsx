import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { AdminEdition } from './edition-contract';
import { EditionManager } from './EditionManager';
import { ShopStampAdmin } from './ShopStampAdmin';

const id = (n: number) => `71000000-0000-4000-8000-00000000000${n}`, rev = 'a'.repeat(32), outline = 'M10 10L290 10L290 190Z';
const edition = (n: number, state: AdminEdition['state'], more: Partial<AdminEdition> = {}, art: Record<string, unknown> = {}): AdminEdition => ({
  stampId: id(n), number: n, label: null, state, collected: state !== 'draft', revision: rev,
  periods: state === 'draft' ? [] : [{ from: '2026-01-01T00:00:00Z', to: state === 'past' ? '2026-06-01T00:00:00Z' : null }],
  versions: [{ id: id(n + 4), stampId: id(n), designVersion: 1, kind: 'uploaded', origin: 'commissioned', status: state === 'draft' ? 'draft' : 'approved', ink: 'teal',
    creatorName: 'Synthetic Artist', creatorUrl: null, hasArtwork: true, active: state === 'current', revision: rev, templateData: null, latest: true, outline, ...art }], ...more });
let calls: Record<string, unknown>[];
function setup(editions: AdminEdition[], { releaseEnabled = true, after = editions, refuse = '' } = {}) {
  calls = [];
  vi.stubGlobal('fetch', vi.fn(async (_: string, options: RequestInit) => {
    if (options.method !== 'POST') return Response.json({ editions, releaseEnabled });
    calls.push(JSON.parse(String(options.body)));
    return refuse ? Response.json({ error: { code: refuse } }, { status: 409 }) : Response.json({ editions: after, releaseEnabled });
  }));
  const released = vi.fn(async () => {});
  render(<EditionManager shopId={id(9)} shopName="Demo Shop" currentVersionId={id(5)} disabled={false} released={released} />);
  return released;
}
afterEach(() => vi.unstubAllGlobals());

it('lists editions with their periods and never a number of collectors', async () => {
  setup([edition(2, 'current', { label: 'Festive' }), edition(1, 'past')]);
  const row = (await screen.findByText('Edition 2 · Festive')).closest('tr')!;
  expect(row).toHaveTextContent('1 Jan 2026 to now'); expect(row).toHaveTextContent('Synthetic Artist'); expect(row).toHaveTextContent('Yes');
  expect(within(row).queryByRole('button')).toBeNull();
  expect(screen.getByRole('button', { name: 'Bring back Edition 1' })).toBeEnabled();
});
it('releases a draft only after spelling out what happens', async () => {
  const released = setup([edition(1, 'current'), edition(2, 'draft', { label: 'Festive' })], { after: [edition(2, 'current', { label: 'Festive' }), edition(1, 'past')] });
  fireEvent.click(await screen.findByRole('button', { name: 'Release this edition (admin)' }));
  const dialog = screen.getByRole('alertdialog', { name: 'Release Edition 2 · Festive?' });
  await waitFor(() => expect(dialog).toHaveFocus());
  expect(dialog).toHaveTextContent('Everyone keeps the stamps they already have.');
  expect(dialog).toHaveTextContent('Edition 1 can no longer be collected unless you bring it back.');
  expect(calls).toEqual([]);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Release edition' }));
  expect(await screen.findByText('Edition 2 · Festive is now the stamp people collect.')).toBeInTheDocument();
  expect(calls).toEqual([{ action: 'release', stampId: id(2), revision: rev, currentStampId: id(1) }]);
  expect(released).toHaveBeenCalledTimes(1);
});
it('makes a missing outline before bringing an older stamp back', async () => {
  const editions = [edition(2, 'current'), edition(1, 'past', {}, { outline: null })];
  setup(editions, { after: [editions[0]!, edition(1, 'past')] });
  fireEvent.click(await screen.findByRole('button', { name: 'Bring back Edition 1' }));
  const dialog = await screen.findByRole('alertdialog', { name: 'Bring back Edition 1?' });
  expect(calls).toEqual([{ action: 'outline', versionId: id(5) }]);
  expect(within(dialog).getByRole('img', { name: 'Outline of Edition 1' })).toBeInTheDocument();
  expect(dialog).toHaveTextContent('cannot collect it twice');
});
it('keeps releases shut while the server says so, but still allows drafts', async () => {
  setup([edition(1, 'current')], { releaseEnabled: false });
  expect(await screen.findByText(/Releasing is switched off/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Name (optional)'), { target: { value: 'Festive' } });
  fireEvent.click(screen.getByRole('button', { name: 'Start private draft' }));
  await waitFor(() => expect(calls).toEqual([{ action: 'create', label: 'Festive', origin: 'commissioned', creatorName: '', creatorUrl: '', ink: 'teal' }]));
});
it('closes the question and explains when someone else changed the editions', async () => {
  const released = setup([edition(1, 'current'), edition(2, 'draft')], { refuse: 'revision_conflict' });
  fireEvent.click(await screen.findByRole('button', { name: 'Release this edition (admin)' }));
  fireEvent.click(screen.getByRole('button', { name: 'Release edition' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('changed in another session');
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(released).not.toHaveBeenCalled();
});
it('keeps the result on screen, and the keyboard there, when the rest of the page reloads', async () => {
  Element.prototype.scrollIntoView = vi.fn();
  let done = false;
  const now = () => done ? [edition(2, 'current'), edition(1, 'past')] : [edition(1, 'current'), edition(2, 'draft')];
  vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
    if (options.method === 'POST') done = true;
    return Response.json(url.endsWith('/editions') ? { editions: now(), releaseEnabled: true } : { entries: now()[0]!.versions });
  }));
  const { rerender } = render(<ShopStampAdmin shopId={id(9)} shopName="Demo Shop" archived={false} published />);
  fireEvent.click(await screen.findByRole('button', { name: 'Release this edition (admin)' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByRole('button', { name: 'Release this edition (admin)' })).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Release this edition (admin)' }));
  fireEvent.click(screen.getByRole('button', { name: 'Release edition' }));
  const notice = await screen.findByText('Edition 2 is now the stamp people collect.');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Bring back Edition 1' })).toBeEnabled());
  expect(notice).toBeInTheDocument();
  expect(notice.parentElement).toHaveFocus();
  rerender(<ShopStampAdmin shopId={id(9)} shopName="Demo Shop" archived={false} published={false} />);
  expect(screen.queryByRole('region', { name: 'Editions' })).not.toBeInTheDocument();
});
