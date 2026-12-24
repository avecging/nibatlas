import type { ReactNode } from 'react';

import { validCreatorCredit } from '@/src/domain/creator-credit';
import type { ShopStampDesign } from '@/src/domain/shop-detail';

/** The recorded creator, linked only when the link is usable; null when none was recorded. */
export function creatorCredit(stamp: ShopStampDesign): ReactNode | null {
  const name=stamp.sealArtwork?.creatorName ?? stamp.uploaded?.creatorName ?? stamp.commissioned?.illustratorCredit;
  const url=stamp.sealArtwork?.creatorUrl ?? stamp.uploaded?.creatorUrl ?? stamp.commissioned?.illustratorCreditUrl;
  if(!name) return null;
  return typeof url==='string' && validCreatorCredit(name,url)
    ? <a href={url} target="_blank" rel="noreferrer">{name}</a> : name;
}

export function StampCredit({stamp}:{stamp:ShopStampDesign}) {
  const credit=creatorCredit(stamp);
  return credit ? <p>created by: {credit}</p> : null;
}
