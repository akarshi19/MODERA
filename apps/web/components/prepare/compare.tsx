'use client';

import { type ReactNode, useRef, useState } from 'react';
import { CHECKERBOARD } from './modal';

type Backdrop = 'checker' | 'ivory' | 'walnut';
const BACKDROPS: Record<Backdrop, React.CSSProperties> = {
  checker: CHECKERBOARD,
  ivory: { background: '#f3ebe1' },
  walnut: { background: '#4a3426' },
};

// Original and result side by side, at the same zoom and position, over a
// backdrop you can change to check the edges. Nothing here changes either image.
export function Compare({
  originalUrl,
  processedUrl,
  actions,
}: {
  originalUrl: string;
  processedUrl: string;
  actions?: ReactNode;
}) {
  const [zoom, setZoom] = useState(1);
  const [backdrop, setBackdrop] = useState<Backdrop>('checker');
  const panes = useRef<(HTMLDivElement | null)[]>([]);
  const syncing = useRef(false);

  // Scrolling one picture scrolls the other to the same spot.
  function follow(from: number) {
    if (syncing.current) return;
    const source = panes.current[from]!;
    const other = panes.current[1 - from];
    if (!other) return;
    syncing.current = true;
    const xRange = source.scrollWidth - source.clientWidth || 1;
    const yRange = source.scrollHeight - source.clientHeight || 1;
    other.scrollLeft = (source.scrollLeft / xRange) * (other.scrollWidth - other.clientWidth);
    other.scrollTop = (source.scrollTop / yRange) * (other.scrollHeight - other.clientHeight);
    requestAnimationFrame(() => (syncing.current = false));
  }

  function reset() {
    setZoom(1);
    setBackdrop('checker');
    for (const pane of panes.current) pane?.scrollTo(0, 0);
  }

  const pane = (index: number, label: string, url: string, style?: React.CSSProperties) => (
    <figure className="min-w-0">
      <figcaption className="text-muted mb-1 text-xs tracking-wide uppercase">{label}</figcaption>
      <div
        ref={(node) => {
          panes.current[index] = node;
        }}
        onScroll={() => follow(index)}
        className="border-line relative aspect-[4/5] overflow-auto rounded-lg border"
        style={style}
      >
        <img
          src={url}
          alt={label}
          draggable={false}
          className="block max-w-none object-contain"
          style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}
        />
      </div>
    </figure>
  );

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 md:gap-5">
        {pane(0, 'Original', originalUrl, { background: '#f0e8de' })}
        {pane(1, 'Processed', processedUrl, BACKDROPS[backdrop])}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className="chip" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))}>
          −
        </button>
        <span className="text-muted w-12 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
        <button type="button" className="chip" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(4, +(z + 0.5).toFixed(1)))}>
          +
        </button>
        <button type="button" className="chip" onClick={() => setZoom(1)}>
          Fit to screen
        </button>
        <button type="button" className="chip" onClick={reset}>
          Reset
        </button>
        <span className="text-muted ml-2 hidden text-xs sm:inline">Backdrop</span>
        {(Object.keys(BACKDROPS) as Backdrop[]).map((name) => (
          <button key={name} type="button" className="chip capitalize" aria-pressed={backdrop === name} onClick={() => setBackdrop(name)}>
            {name === 'checker' ? 'Transparent' : name}
          </button>
        ))}
        <div className="ml-auto flex gap-2">{actions}</div>
      </div>
    </div>
  );
}
