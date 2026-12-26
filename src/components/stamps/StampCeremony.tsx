"use client";

import { useEffect, useState } from "react";

import { ImpressionPlate } from "@/src/components/stamps/ImpressionPlate";
import { StampArt } from "@/src/components/stamps/StampArt";
import { StampSheet } from "@/src/components/stamps/StampSheet";
import { ButtonLink } from "@/src/components/ui/Button";
import type { EarnedSeal } from "@/src/domain/seals";
import type { StampCollection } from "@/src/domain/passport";
import { useReviewerMode } from "@/src/features/reviewer/ReviewerModeProvider";

import styles from "./StampCeremony.module.css";

/** Poised, press, settle, date. 780 ms end to end, inside the 600-900 ms band. */
const CEREMONY_MS = 780;

/**
 * Why the sheet is open.
 *
 * - `issued`: a check-in has just collected this stamp. The only one that presses.
 * - `duplicate`: a check-in found the reader already had it, and must say so.
 * - `viewed`: the reader asked to see a stamp they hold. Nothing happened.
 */
export type StampOutcome = "issued" | "duplicate" | "viewed";

interface StampCeremonyProps {
  readonly collection: StampCollection;
  /** Everything the reader holds from this shop, newest first. */
  readonly impressions?: readonly StampCollection[];
  readonly seals?: readonly EarnedSeal[] | undefined;
  readonly outcome: StampOutcome;
  readonly passportHref: (collection: StampCollection) => string;
  readonly onClose: () => void;
  readonly onOpenPassport?: (() => void) | undefined;
}

function usesReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) {
    return false;
  }

  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function sealLabel(seal: EarnedSeal): string {
  const name = seal.name ?? seal.localityName ?? seal.countryLabel;
  return `${name} ${seal.scope === "locality" ? "locality" : "country"} seal`;
}

/**
 * The collection ceremony, and the stamps a shop page shows.
 *
 * Restrained by instruction: a poised stamp, a short press, the ink settling,
 * and then the place and date. No confetti, no points, no rarity reveal, no
 * streak, and no reward language anywhere in the copy.
 *
 * Under reduced motion the completed impression is simply there, with a fade
 * under 150 ms and no press at all.
 *
 * The sheet is `StampSheet`, exactly as in the Passport, so the two are visibly
 * the same object. Only the press, and any seals a check-in earned, are added.
 */
export function StampCeremony({
  collection,
  impressions,
  seals = [],
  outcome,
  passportHref,
  onClose,
  onOpenPassport,
}: StampCeremonyProps) {
  const reviewer = useReviewerMode();
  const reduced = usesReducedMotion();
  const issued = outcome === "issued";
  const [phase, setPhase] = useState<"pressing" | "settled">(
    issued && !reduced ? "pressing" : "settled",
  );

  useEffect(() => {
    if (phase !== "pressing") {
      return;
    }

    // One soft haptic cue, only where the platform supports it. Never a
    // requirement, and never repeated.
    try {
      navigator.vibrate?.(12);
    } catch {
      // Unsupported or blocked; the ceremony does not depend on it.
    }

    const timer = setTimeout(() => setPhase("settled"), CEREMONY_MS);

    return () => clearTimeout(timer);
  }, [phase]);

  /*
   * The sheet has to stay honest without becoming a bulletin. A preview stamp
   * says once that no position was checked. The implementation detail behind
   * that sentence belongs to reviewers.
   */
  const lede = outcome === "duplicate"
    ? "Already in your Passport."
    : collection.simulated
      ? reviewer
        ? "Simulated collection. This build does not use your location and issues no real stamp."
        : "A preview impression. Your location was not checked, so this is not a verified visit yet."
      : issued
        // Named here because the seals themselves can start below the fold.
        ? [...(phase === "settled" ? seals : []).map((seal) => `${sealLabel(seal)} earned.`), "Your verified visit is kept in your private Passport.",
          ...((impressions ?? []).some((held) => held.id !== collection.id) ? ["Your earlier stamp is still there too."] : [])].join(" ")
        : undefined;

  return (
    <StampSheet
      collection={collection}
      impressions={impressions}
      onClose={onClose}
      testId="stamp-ceremony"
      title={issued ? "Impression collected" : undefined}
      lede={lede}
      pressPlate={(plate) => (
        <div
          className={styles.press}
          data-phase={phase}
          data-reduced={reduced ? "true" : "false"}
        >
          <span className={styles.contactShadow} aria-hidden="true" />
          <div className={styles.plate}>{plate}</div>
          <span className={styles.pressFlash} aria-hidden="true" />
        </div>
      )}
      action={(shown) => (
        <ButtonLink href={passportHref(shown)} variant="primary" fullWidth onClick={onOpenPassport}>
          Open in Passport
        </ButtonLink>
      )}
    >
      {phase === "settled" && issued ? seals.map(seal=><section key={seal.id} className={styles.sealPress} data-reduced={reduced ? "true" : "false"}>
        <h3>{seal.scope === "locality" ? "Locality" : "Country"} seal earned</h3>
        <ImpressionPlate size="detail"><StampArt stamp={seal.stamp} title={seal.name??seal.localityName??seal.countryLabel} subtitle={seal.earnedOn}/></ImpressionPlate>
      </section>):null}
    </StampSheet>
  );
}
