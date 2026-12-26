"use client";

import { useId, useRef, useState, type ReactNode } from "react";

import { useDialogFocus } from "@/src/components/hooks/useDialogFocus";
import { ImpressionPlate } from "@/src/components/stamps/ImpressionPlate";
import { ImpressionSheet } from "@/src/components/stamps/ImpressionSheet";
import { StampArt } from "@/src/components/stamps/StampArt";
import { creatorCredit } from "@/src/components/stamps/StampCredit";
import { StampNote } from "@/src/components/stamps/StampNote";
import { Icon } from "@/src/components/ui/Icon";
import type { StampCollection } from "@/src/domain/passport";

import styles from "./StampSheet.module.css";

/** Sideways travel that counts as moving to another stamp, in CSS pixels. */
const SWIPE_PX = 48;

/** A stamp this reader can collect now, shown before the ones they hold. */
export interface AvailableStamp {
  readonly plate: ReactNode;
  readonly body: ReactNode;
  readonly action: ReactNode;
}

/** Not an id any impression can have. */
const AVAILABLE = "available";

export interface StampSheetProps {
  /** The stamp to open on. */
  readonly collection: StampCollection;
  /**
   * Every stamp the reader has from this shop, newest first. One is the usual
   * case, and then there is nothing to move between and no controls for it.
   */
  readonly impressions?: readonly StampCollection[] | undefined;
  readonly onClose: () => void;
  readonly testId: string;
  /** Replaces the shop's name as the heading of the stamp opened on. */
  readonly title?: string | undefined;
  /** One line under the heading of the stamp opened on. */
  readonly lede?: string | undefined;
  /** Wraps the plate of the stamp opened on. The ceremony presses it. */
  readonly pressPlate?: ((plate: ReactNode) => ReactNode) | undefined;
  /** Follows the facts of the stamp opened on. */
  readonly children?: ReactNode;
  /** The sheet opens on this when given, and it is counted with the rest. */
  readonly available?: AvailableStamp | undefined;
  /** The one action the sheet ends on, for whichever stamp is showing. */
  readonly action: (collection: StampCollection) => ReactNode;
}

/**
 * One collected stamp, enlarged: the same sheet from a shop page and the
 * Passport. Only the closing action differs between the two.
 *
 * A shop can have released several stamps, so the sheet moves between the ones
 * this reader holds, and one they could collect now. The count covers those and
 * nothing else. A stamp that was missed is never mentioned, and edition numbers are not shown, because a gap
 * in them would say the same thing.
 */
export function StampSheet({
  collection,
  impressions,
  onClose,
  testId,
  title,
  lede,
  pressPlate,
  children,
  available,
  action,
}: StampSheetProps) {
  const headingId = useId();
  const dialogRef = useDialogFocus<HTMLDivElement>(true, onClose);
  const [shownId, setShownId] = useState(available ? AVAILABLE : collection.id);
  const [editing, setEditing] = useState(false);
  const [noteActions, setNoteActions] = useState<HTMLDivElement | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  // A stamp issued a moment ago may not have reached the shared list yet.
  const all = impressions?.some((item) => item.id === collection.id)
    ? impressions
    : [collection, ...(impressions ?? [])];
  const offered = shownId === AVAILABLE ? available : undefined;
  const found = all.findIndex((item) => item.id === shownId);
  const shown = all[found === -1 ? 0 : found] ?? collection;
  const pages = [...(available ? [AVAILABLE] : []), ...all.map((item) => item.id)];
  const index = offered ? 0 : pages.indexOf(shown.id);
  const opened = shown.id === collection.id;
  const credit = creatorCredit(shown.stamp);

  function move(step: 1 | -1) {
    const next = pages[index + step];
    if (next) setShownId(next);
  }

  const plate = offered ? offered.plate : (
    <ImpressionPlate className={styles.impression} size="detail">
      <StampArt
        stamp={shown.stamp}
        title={shown.shopNameSnapshot}
        localTitle={shown.shopLocalNameSnapshot}
        localTitleLang={shown.shopLocalNameLangSnapshot}
        subtitle={shown.collectedOn}
      />
    </ImpressionPlate>
  );

  return (
    <ImpressionSheet
      framed
      closeLabel="Close stamp"
      dialogProps={{ "data-detail-kind": "impression" }}
      dialogRef={dialogRef}
      labelledBy={headingId}
      onClose={onClose}
      testId={testId}
      tier="Shop stamp"
      art={
        <div
          className={styles.plate}
          data-no-drag="true"
          onTouchStart={(event) => {
            const point = event.touches[0];
            touch.current = point ? { x: point.clientX, y: point.clientY } : null;
          }}
          onTouchEnd={(event) => {
            const start = touch.current;
            const point = event.changedTouches[0];
            touch.current = null;
            if (!start || !point) return;
            const dx = point.clientX - start.x;
            const dy = point.clientY - start.y;
            if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
          }}
        >
          {opened && !offered && pressPlate ? pressPlate(plate) : plate}
        </div>
      }
      nav={
        pages.length > 1 ? (
          <div className={styles.nav} role="group" aria-label="Your stamps from this shop">
            {/* `aria-disabled`, not `disabled`: reaching an end must not drop focus. */}
            <button type="button" aria-label="Newer stamp" aria-disabled={index === 0} onClick={() => move(-1)}>
              <Icon name="chevron-left" size={18} />
            </button>
            <span aria-live="polite">
              <span>{index + 1} of {pages.length}</span>
              <span className="visually-hidden">, {offered ? "new stamp" : `collected ${shown.collectedOn}`}</span>
            </span>
            <button type="button" aria-label="Older stamp" aria-disabled={index === pages.length - 1} onClick={() => move(1)}>
              <Icon name="chevron-right" size={18} />
            </button>
          </div>
        ) : null
      }
      footer={
        <>
          <div ref={setNoteActions} />
          {editing ? null : offered ? offered.action : action(shown)}
        </>
      }
    >
      {offered ? <div className={styles.offer}><h2 className={styles.name} id={headingId}>New stamp available</h2>{offered.body}</div> : <>
      <h2 className={styles.name} id={headingId}>
        {(opened && title) || shown.shopNameSnapshot}
      </h2>
      {shown.shopLocalNameSnapshot ? (
        <p className={styles.localName} lang={shown.shopLocalNameLangSnapshot} dir="auto">
          {shown.shopLocalNameSnapshot}
        </p>
      ) : null}
      {opened && lede ? <p className={styles.lede}>{lede}</p> : null}

      {/* Out of the way while writing: a phone keyboard leaves room for one of them. */}
      {editing ? null : (
        <dl className={styles.facts}>
          {opened && title ? (
            <div className={styles.wide}>
              <dt>Shop</dt>
              <dd>{shown.shopNameSnapshot}</dd>
            </div>
          ) : null}
          <div>
            <dt>Locality</dt>
            <dd>{shown.localityName}</dd>
          </div>
          <div>
            <dt>Country</dt>
            <dd>{shown.countryLabel}</dd>
          </div>
          <div>
            <dt>Collected</dt>
            <dd>
              <time dateTime={shown.collectedOn}>{shown.collectedOn}</time>
            </dd>
          </div>
          {credit ? (
            <div>
              <dt>Created by</dt>
              <dd>{credit}</dd>
            </div>
          ) : null}
          {shown.stamp.editionLabel ? (
            <div>
              <dt>Edition</dt>
              <dd>{shown.stamp.editionLabel}</dd>
            </div>
          ) : null}
        </dl>
      )}

      {opened && !editing ? children : null}

      {shown.simulated ? null : (
        <StampNote
          key={shown.id}
          collectionId={shown.id}
          actionsHost={noteActions}
          onEditingChange={setEditing}
        />
      )}
      </>}
    </ImpressionSheet>
  );
}
