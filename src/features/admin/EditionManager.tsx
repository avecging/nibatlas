'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

import { StampOutline } from '@/src/components/stamps/StampOutline';
import { SEAL_SHAPE_OUTLINES } from '@/src/domain/stamp-outline';
import { decodeAdminEditions, editionAdminPath, type AdminEdition, type AdminEditions } from './edition-contract';
import { STAMP_INKS } from './stamp-contract';
import { ArtworkPicker, call, post, StampPreview } from './StampArtworkTools';
import styles from './EditionManager.module.css';

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const nameOf = (edition: AdminEdition) => `Edition ${edition.number}${edition.label ? ` · ${edition.label}` : ''}`;
const STATE = { current: 'Current', draft: 'Private draft', past: 'Past' } as const;
const versionOf = (edition: AdminEdition) => edition.versions.find(version => version.latest) ?? edition.versions[0];
function outlineOf(edition: AdminEdition) {
  const version = versionOf(edition);
  return version?.outline ?? (version?.templateData?.shape ? SEAL_SHAPE_OUTLINES[version.templateData.shape] : null);
}
const needsOutline = (edition: AdminEdition) => versionOf(edition)?.kind === 'uploaded' && !versionOf(edition)?.outline;

/**
 * Collectible editions of one shop's stamp.
 *
 * Kept apart from fixing the current artwork, because the two look alike and do
 * opposite things: a fix never offers anyone a new stamp, and a release offers
 * one to everybody.
 */
export function EditionManager({ shopId, shopName, currentVersionId, disabled, released }: {
  readonly shopId: string; readonly shopName: string; readonly disabled: boolean;
  /** Reloads the list when a fix elsewhere on the page changes the current artwork. */
  readonly currentVersionId: string;
  /** The current edition changed, so everything else on the page is out of date. */
  readonly released: () => Promise<void>;
}) {
  const path = editionAdminPath(shopId);
  const [data, setData] = useState<AdminEditions | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [working, setWorking] = useState(false);
  const [confirming, setConfirming] = useState<{ id: string; action: 'release' | 'discard' } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const reload = useRef<AbortController | null>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const busy = working || disabled;

  const receive = useCallback((value: { editions?: unknown; releaseEnabled?: unknown }) => {
    const next = { editions: decodeAdminEditions(value.editions), releaseEnabled: value.releaseEnabled === true };
    setData(next);
    return next;
  }, []);
  useEffect(() => {
    const current = new AbortController();
    controller.current = current;
    return () => current.abort();
  }, []);
  useEffect(() => {
    // Its own signal: a release changes the version, and must not cancel itself.
    const current = new AbortController();
    reload.current = current;
    call(path, current.signal).then(value => { if (!current.signal.aborted) receive(value); }).catch((cause: Error) => { if (!current.signal.aborted) setError(cause.message); });
    return () => current.abort();
  }, [path, receive, currentVersionId]);
  useEffect(() => { if (confirming) confirmRef.current?.focus(); }, [confirming]);
  useEffect(() => { if (error || notice) feedbackRef.current?.focus(); }, [error, notice]);

  async function run(work: (signal: AbortSignal) => Promise<void>) {
    const signal = controller.current!.signal;
    // Every action answers with the full list, so an older one must not follow it.
    reload.current?.abort();
    setWorking(true); setError(''); setNotice('');
    try { await work(signal); }
    catch (cause) { if (!signal.aborted) setError(cause instanceof Error ? cause.message : 'The edition could not be changed.'); }
    finally { if (!signal.aborted) setWorking(false); }
  }
  const makeOutline = async (edition: AdminEdition, signal: AbortSignal) =>
    receive(await call(path, signal, post({ action: 'outline', versionId: versionOf(edition)!.id })));

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async signal => {
      receive(await call(path, signal, post({ action: 'create', ...Object.fromEntries(form) })));
      setNotice('Private draft started. Add its artwork below.');
    });
  }
  function ask(button: HTMLElement, id: string, action: 'release' | 'discard') {
    opener.current = button;
    setConfirming({ id, action });
  }
  function bringBack(edition: AdminEdition, button: HTMLElement) {
    void run(async signal => {
      // Older artwork may predate outlines. The admin sees it before confirming.
      if (needsOutline(edition)) await makeOutline(edition, signal);
      ask(button, edition.stampId, 'release');
    });
  }

  const editions = data?.editions ?? [];
  const current = editions.find(edition => edition.state === 'current');
  const draft = editions.find(edition => edition.state === 'draft');
  const chosen = confirming ? editions.find(edition => edition.stampId === confirming.id) : undefined;
  const draftVersion = draft ? versionOf(draft) : undefined;

  function confirm(edition: AdminEdition) {
    void run(async signal => {
      const discard = confirming?.action === 'discard';
      receive(await call(path, signal, post(discard ? { action: 'discard', stampId: edition.stampId }
        : { action: 'release', stampId: edition.stampId, revision: edition.revision, currentStampId: current!.stampId })));
      setConfirming(null);
      setNotice(discard ? 'Draft edition discarded.' : `${nameOf(edition)} is now the stamp people collect.`);
      // The release is done whatever happens to this follow-up read.
      if (!discard) await released().catch(() => { if (!signal.aborted) setError('The edition was released, but the rest of this page could not refresh. Reload stamps.'); });
    }).finally(() => { if (confirming?.action === 'release') setConfirming(null); });
  }

  const outline = (edition: AdminEdition) => {
    const shape = outlineOf(edition);
    return shape ? <figure className={styles.outline}>
      <StampOutline path={shape} label={`Outline of ${nameOf(edition)}`} />
      <figcaption>What returning collectors see first</figcaption>
    </figure> : null;
  };

  return <section className={styles.editions} aria-labelledby="stamp-editions-title">
    <h3 id="stamp-editions-title">Editions</h3>
    <p className={styles.help}>A new edition is a new stamp. People who have an earlier one keep it, and can collect the new one on their next visit. Only one edition can be collected at a time.</p>
    <div ref={feedbackRef} tabIndex={-1}>
      {error ? <p role="alert">{error}</p> : null}
      <p role="status">{notice || (working ? 'Saving…' : '')}</p>
    </div>
    <button type="button" disabled={busy} onClick={() => void run(async signal => { receive(await call(path, signal)); setConfirming(null); })}>Reload editions</button>
    {data && !data.releaseEnabled ? <p className={styles.off}>Releasing is switched off on this server. You can still prepare a draft.</p> : null}

    {data ? <table className={styles.table}>
      <thead><tr><th scope="col">Edition</th><th scope="col">Collectable</th><th scope="col">Creator</th><th scope="col">Fixes</th><th scope="col">Collected</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead>
      <tbody>{editions.map(edition => <tr key={edition.stampId} data-state={edition.state}>
        <th scope="row">{nameOf(edition)}<span className={styles.state}>{STATE[edition.state]}</span></th>
        <td data-label="Collectable">{edition.periods.length ? edition.periods.map(period => <span key={period.from} className={styles.period}>
          {day.format(new Date(period.from))} to {period.to ? day.format(new Date(period.to)) : 'now'}</span>) : 'Not released'}</td>
        <td data-label="Creator">{versionOf(edition)?.creatorName ?? (versionOf(edition)?.kind === 'generated_template' ? 'Default seal' : 'Not credited')}</td>
        <td data-label="Fixes">{Math.max(0, edition.versions.filter(version => version.status === 'approved').length - 1) || 'None'}</td>
        <td data-label="Collected">{edition.collected ? 'Yes' : 'Not yet'}</td>
        <td>{edition.state === 'past' && versionOf(edition)?.kind !== 'commissioned' ? <button type="button" disabled={busy || !data.releaseEnabled}
          aria-label={`Bring back ${nameOf(edition)}`} onClick={event => bringBack(edition, event.currentTarget)}>Bring back</button> : null}</td>
      </tr>)}</tbody>
    </table> : null}

    {draft && draftVersion ? <div className={styles.draft} role="group" aria-label={`Draft ${nameOf(draft)}`}>
      <h4>{nameOf(draft)}: private draft</h4>
      {draftVersion.hasArtwork ? <>
        <StampPreview shopId={shopId} entry={draftVersion} />
        {outline(draft) ?? <p>No outline yet. <button type="button" disabled={busy} onClick={() => void run(async signal => { await makeOutline(draft, signal); })}>Make outline</button></p>}
        <p className={styles.help}>Check the artwork, the credit and the outline. To use different artwork, discard this draft and start again.</p>
      </> : <ArtworkPicker shopId={shopId} version={draftVersion} disabled={busy} run={run} attached={() => {
        void run(async signal => { receive(await call(path, signal)); setNotice('Artwork saved privately. Check it below before releasing.'); });
      }} />}
      <div className={styles.actions}>
        <button type="button" disabled={busy || !data!.releaseEnabled || !draftVersion.hasArtwork || needsOutline(draft)}
          onClick={event => ask(event.currentTarget, draft.stampId, 'release')}>Release this edition (admin)</button>
        <button type="button" disabled={busy} onClick={event => ask(event.currentTarget, draft.stampId, 'discard')}>Discard draft</button>
      </div>
    </div> : data ? <details className={styles.create}><summary>Start a new edition</summary>
      <form onSubmit={create}><fieldset disabled={busy}><legend>New edition</legend>
        <label>Name (optional)<input name="label" maxLength={40} placeholder="Festive" /></label>
        <p className={styles.help}>Collectors see this name, but never an edition number. It cannot be changed after release.</p>
        <label>Origin<select name="origin" defaultValue="commissioned"><option value="founder_created">Founder-created</option><option value="ai_assisted">AI-assisted</option><option value="commissioned">Commissioned</option></select></label>
        <label>Creator name (optional)<input name="creatorName" maxLength={300} /></label>
        <label>Creator link (optional)<input name="creatorUrl" type="url" maxLength={2000} placeholder="https://…" /></label>
        <label>Ink<select name="ink" defaultValue="teal">{STAMP_INKS.map(ink => <option key={ink} value={ink}>{ink}</option>)}</select></label>
        <button>Start private draft</button>
      </fieldset></form>
    </details> : null}

    {chosen && current ? <div className={styles.confirm} role="alertdialog" aria-labelledby="edition-confirm-title" aria-describedby="edition-confirm-text" ref={confirmRef} tabIndex={-1}>
      <h4 id="edition-confirm-title">{confirming!.action === 'discard' ? 'Discard' : chosen.state === 'past' ? 'Bring back' : 'Release'} {nameOf(chosen)}?</h4>
      {confirming!.action === 'discard' ? <p id="edition-confirm-text">Its artwork will no longer be offered here. Nobody has collected it.</p> : <>
        {outline(chosen)}
        <ul id="edition-confirm-text">
          <li>It replaces {nameOf(current)} at {shopName} straight away.</li>
          <li>Everyone keeps the stamps they already have.</li>
          <li>{chosen.state === 'past' ? 'People without it can collect it. People who have it cannot collect it twice.' : 'Anyone can collect it on their next visit, including people who have an earlier edition.'}</li>
          <li>{nameOf(current)} can no longer be collected unless you bring it back.</li>
        </ul>
      </>}
      <div className={styles.actions}>
        <button type="button" disabled={busy} onClick={() => confirm(chosen)}>{confirming!.action === 'discard' ? 'Discard draft edition' : chosen.state === 'past' ? 'Bring it back' : 'Release edition'}</button>
        <button type="button" disabled={busy} onClick={() => { setConfirming(null); opener.current?.focus(); }}>Cancel</button>
      </div>
    </div> : null}
  </section>;
}
