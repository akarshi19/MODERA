import type { CaptureKey } from '@/lib/capture';

// Simple line drawings, one per kind of item.
const PATHS: Record<CaptureKey, string> = {
  tops_outerwear: 'M8 3 3 6l2 4 3-1v12h8V9l3 1 2-4-5-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3z',
  dresses_sarees: 'M9 3l1 5-3 13h10L14 8l1-5M10 8h4',
  bottoms: 'M7 3h10l1 18h-4l-2-10-2 10H6z',
  shoes: 'M3 16v-3l5-1 3-4 3 2 6 3v3zM3 19h18',
  bags: 'M5 8h14l1 12H4zM9 8V6a3 3 0 0 1 6 0v2',
  jewellery: 'M12 10a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM9.5 6 12 3l2.5 3-2.5 4z',
  watches: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM9 7l1-4h4l1 4M9 17l1 4h4l1-4M12 10v2l1.5 1',
  belts: 'M2 10h20v4H2zM9 8h6v8H9zM12 11v2',
  ties: 'M10 3h4l-1 4 2 12-3 2-3-2 2-12z',
  accessories: 'M3 10h18M4 10a3.5 3.5 0 0 0 7 0M13 10a3.5 3.5 0 0 0 7 0M4 10 5 6M20 10l-1-4',
};

export function CaptureIcon({ name, className = 'h-9 w-9' }: { name: CaptureKey; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
