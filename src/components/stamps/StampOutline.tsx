import { OUTLINE_HEIGHT, OUTLINE_WIDTH } from '@/src/domain/stamp-outline';

/** One flat neutral shape: no ink colour, texture or inner line of the real stamp. */
export function StampOutline({ path, label }: { readonly path: string; readonly label: string }) {
  return (
    <svg viewBox={`0 0 ${OUTLINE_WIDTH} ${OUTLINE_HEIGHT}`} role="img" aria-label={label}
      style={{ display: 'block', width: '100%', height: 'auto', color: 'var(--text-secondary)' }}>
      <path d={path} fill="currentColor" fillOpacity="0.35" strokeLinejoin="round" stroke="currentColor" strokeOpacity="0.35" strokeWidth="3" />
    </svg>
  );
}
