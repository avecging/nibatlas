"use client";

import { useCallback, useId } from "react";

import { useDialogFocus } from "@/src/components/hooks/useDialogFocus";
import { passportHrefWithAnchor } from "@/src/components/shops/ShopBackLink";
import { ImpressionPlate } from "@/src/components/stamps/ImpressionPlate";
import { ImpressionSheet } from "@/src/components/stamps/ImpressionSheet";
import { StampArt } from "@/src/components/stamps/StampArt";
import { StampCredit } from "@/src/components/stamps/StampCredit";
import { StampSheet } from "@/src/components/stamps/StampSheet";
import { ButtonLink } from "@/src/components/ui/Button";
import type { StampCollection } from "@/src/domain/passport";
import type { EarnedSeal } from "@/src/domain/seals";

import styles from "./PassportDetailOverlay.module.css";

const TIER_LABEL = {
  shop: "Shop stamp",
  locality: "Locality seal",
  country: "Country seal",
} as const;

/**
 * What the overlay is showing.
 *
 * One overlay for every impression in the Passport, because a reader taps
 * artwork and expects it to get bigger — whichever kind of artwork it is. The
 * two kinds are not interchangeable in content, though: a shop stamp records a
 * visit and leads on to the shop, while a geographic seal is *derived* from
 * visits and leads nowhere. So the subject is a union rather than one shape with
 * optional fields, and each branch states only what its own kind records.
 */
export type PassportDetailSubject =
  | { readonly kind: "impression"; readonly collection: StampCollection }
  | { readonly kind: "seal"; readonly seal: EarnedSeal };

export function impressionSubject(
  collection: StampCollection,
): PassportDetailSubject {
  return { kind: "impression", collection };
}

export function sealSubject(seal: EarnedSeal): PassportDetailSubject {
  return { kind: "seal", seal };
}

export interface PassportDetailOverlayProps {
  readonly subject: PassportDetailSubject | null;
  /** Every stamp the reader holds from the subject's shop, newest first. */
  readonly impressions?: readonly StampCollection[] | undefined;
  readonly onClose: () => void;
  /**
   * The Passport route the reader is on.
   *
   * Carried to the shop page, with this impression's id appended, so its one
   * back control returns *here* — the locality route, and the exact page inside
   * it — and the Passport then reopens in the mode the reader chose. Browser Back
   * restores the route on its own; this is for the control, and for the page the
   * route alone cannot name.
   *
   * Unused for a seal, which has no shop to go on to.
   */
  readonly returnHref?: string | undefined;
}

/**
 * A derived geographic seal, at the same size, on the same paper.
 *
 * No shop fields and no **Open shop**. A seal falls out of verified visits
 * rather than being one: a country seal derives from five stamps or a complete
 * curated set, and a locality seal from two distinct shops or an explicit sole-shop set, so there is no
 * single shop for it to lead to. Offering one would misreport what the seal is.
 *
 * The sheet ends on the earned date with nothing in its place. The line that
 * used to explain why there is no shop to open was removed in WP3's final review
 * and does not come back: the interface does not narrate why an inapplicable
 * action is absent.
 */
function SealDetail({
  seal,
  headingId,
}: {
  readonly seal: EarnedSeal;
  readonly headingId: string;
}) {
  const isCountry = seal.scope === "country";
  const name = seal.name ?? (isCountry ? seal.countryLabel : (seal.localityName ?? seal.countryLabel));

  return (
    <>
      <h2 className={styles.name} id={headingId}>
        {name}
      </h2>

      <StampCredit stamp={seal.stamp} />
      <dl className={styles.facts}>
        {isCountry ? null : (
          <div>
            <dt>Locality</dt>
            <dd>{seal.localityName ?? "—"}</dd>
          </div>
        )}
        <div>
          <dt>Country</dt>
          <dd>{seal.countryLabel}</dd>
        </div>
        <div>
          <dt>Earned</dt>
          <dd>
            <time dateTime={seal.earnedOn}>{seal.earnedOn}</time>
          </dd>
        </div>
      </dl>
    </>
  );
}

/**
 * One overlay for everything the Passport can enlarge.
 *
 * Milestone 1 had no way to enlarge a stamp: the artwork existed only at
 * thumbnail size on a book page, which is where the founder's first review found
 * it. The founder's WP3 staging review found the same thing again for derived
 * seals — a country seal was artwork you could not open, and a locality seal was
 * a line of text. Both are now the same interaction as a shop stamp, in the same
 * overlay, because they are the same act: tap the artwork, see it properly.
 *
 * What differs is the content, and only the content. Each subject states what its
 * own kind records and nothing more — no rating, no sharing, no visit history. A
 * shop stamp also carries the reader's own private note; a seal, which is derived
 * rather than visited, does not.
 *
 * WP5 made the sheet itself shared material rather than a second approximation
 * of one. `ImpressionSheet` owns the surface, the header and the dismissal;
 * `ImpressionPlate` owns the paper; and `StampSheet` is the whole of a stamp's
 * detail, here and on a shop page, so the two are the same object.
 */
export function PassportDetailOverlay({
  subject,
  impressions,
  onClose,
  returnHref = "/passport",
}: PassportDetailOverlayProps) {
  const close = useCallback(() => onClose(), [onClose]);

  if (!subject) {
    return null;
  }

  if (subject.kind === "seal") {
    return <SealOverlay seal={subject.seal} onClose={close} />;
  }

  return (
    <StampSheet
      key={subject.collection.id}
      collection={subject.collection}
      impressions={impressions}
      onClose={close}
      testId="passport-detail"
      action={(shown) =>
        shown.shopSlug ? (
          <ButtonLink
            href={`/shops/${shown.shopSlug}?from=passport&back=${encodeURIComponent(
              // The anchor, not just the route: a stamp opened from a locality's
              // second page has to come back to that page.
              passportHrefWithAnchor(
                shown.countryCode === subject.collection.countryCode &&
                  shown.localitySlug === subject.collection.localitySlug
                  ? returnHref
                  : "/passport",
                shown.id,
              ),
            )}`}
            variant="primary"
            fullWidth
          >
            Open shop
          </ButtonLink>
        ) : (
          <p>This shop page is no longer available.</p>
        )
      }
    />
  );
}

function SealOverlay({ seal, onClose }: { readonly seal: EarnedSeal; readonly onClose: () => void }) {
  const headingId = useId();
  const dialogRef = useDialogFocus<HTMLDivElement>(true, onClose);

  return (
    <ImpressionSheet
      framed
      closeLabel="Close seal"
      dialogProps={{ "data-detail-kind": "seal" }}
      dialogRef={dialogRef}
      labelledBy={headingId}
      onClose={onClose}
      testId="passport-detail"
      tier={TIER_LABEL[seal.stamp.tier]}
      art={
        <div className={styles.plate} data-no-drag="true">
          <ImpressionPlate size="detail">
            <StampArt
              stamp={seal.stamp}
              title={seal.name ?? seal.localityName ?? seal.countryLabel}
              subtitle={seal.earnedOn}
            />
          </ImpressionPlate>
        </div>
      }
    >
      <SealDetail headingId={headingId} seal={seal} />
    </ImpressionSheet>
  );
}
