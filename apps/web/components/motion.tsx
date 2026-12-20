'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { order } from './order';

export { order };

// Fades its content in when it is scrolled into view.
export function Reveal({
  children,
  index = 0,
  className = '',
}: {
  children: ReactNode;
  index?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setShown(true);
        observer.disconnect();
      }
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      data-shown={shown || undefined}
      className={`reveal ${className}`}
      style={order(index)}
    >
      {children}
    </div>
  );
}

export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min((now - start) / 800, 1);
      setShown(Math.round(value * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown}</>;
}

export function Skeletons({
  count,
  className,
}: {
  count: number;
  className: string;
}) {
  return Array.from({ length: count }, (_, i) => (
    <div key={i} className={`skeleton ${className}`} aria-hidden="true" />
  ));
}

export function ScoreRing({ score }: { score: number }) {
  const percent = Math.round(score * 100);
  return (
    <div
      className="relative h-14 w-14 shrink-0"
      role="img"
      aria-label={`${percent}% match`}
    >
      <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
        <circle
          cx="18"
          cy="18"
          r="16"
          fill="none"
          stroke="var(--line)"
          strokeWidth="3"
        />
        <circle
          className="ring"
          cx="18"
          cy="18"
          r="16"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="3"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray="100"
          strokeDashoffset={100 - percent}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-medium">
        {percent}%
      </span>
    </div>
  );
}

const ToastContext = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);

// Short confirmations in the corner, so every action visibly does something.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; message: string }[]>([]);
  const nextId = useRef(0);
  const show = useCallback((message: string) => {
    const id = ++nextId.current;
    setToasts((current) => [...current, { id, message }]);
    setTimeout(
      () => setToasts((current) => current.filter((t) => t.id !== id)),
      3000,
    );
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-24 z-50 flex flex-col items-end gap-2 md:bottom-4"
      >
        {toasts.map((toast) => (
          <p
            key={toast.id}
            className="toast bg-button text-button-ink rounded-lg px-4 py-2.5 text-sm shadow-lg"
          >
            ✓ {toast.message}
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

const PATHS: Record<string, string> = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  sparkle: 'M10 4l1.8 5.2L17 11l-5.2 1.8L10 18l-1.8-5.2L3 11l5.2-1.8zM18 3v4M16 5h4M18 16v4M16 18h4',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  list: 'M4 7h16M4 12h16M4 17h16',
  sort: 'M8 19V5M4 9l4-4 4 4M16 5v14M12 15l4 4 4-4',
  dots: 'M12 5v.01M12 12v.01M12 19v.01',
  tops: 'M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3c-1 3-7 3-8 0Z',
  bottoms: 'M8 3h8l2 18h-4l-2-12-2 12H6z',
  dresses: 'M9 3v3l1.5 4L6 21h12l-4.5-11L15 6V3M9 6c1 1.500 5 1.500 6 0',
  footwear: 'M3 19v-5c5-1 9-4 12-9l3 2-2 7c3 0 5 2 5 5h-7l-4-3-4 1v2z',
  bags: 'M5 9h14l1 11H4zM9 9V7a3 3 0 0 1 6 0v2',
  outerwear: 'M9 3 4 6v15h16V6l-5-3-3 5zM12 8v13',
  jewellery: 'M12 21a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM9 6l3-3 3 3-3 3z',
  accessory: 'M7 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM17 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM10 13c1-1 3-1 4 0M4 13l1-5M20 13l-1-5',
  planner: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
  stylist: 'M11 5l1.6 4.4L17 11l-4.400 1.6L11 17l-1.6-4.400L5 11l4.4-1.6zM18 4v3M16.500 5.500h3',
  insights: 'M5 20v-6h3v6zM10.500 20V9h3v11zM16 20V4h3v16z',
  chevron: 'm6 9 6 6 6-6',
  closet: 'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-4 4-6 8-6s8 2 8 6',
  home: 'M3 11 12 3l9 8M5 9.5V21h5v-6h4v6h5V9.5',
  wardrobe: 'M4 3h16v17H4zM12 3v17M9 11v2M15 11v2M6 20v2M18 20v2',
  outfits: 'M12 3l2.2 6.3L21 12l-6.8 2.7L12 21l-2.2-6.3L3 12l6.8-2.7z',
  add: 'M12 5v14M5 12h14',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.6.500 1 1.200 1 2.100h5c0-.9.4-1.600 1-2.100A6 6 0 0 0 12 3Z',
  refresh: 'M20 12a8 8 0 1 1-2.400-5.700M20 4v4h-4',
  hanger: 'M12 8V7c0-1 2-1.500 2-3.200a2 2 0 0 0-4 0M12 8 3 15c-1 .8-.5 2 1 2h16c1.500 0 2-1.200 1-2Z',
  bookmark: 'M7 4h10v17l-5-4-5 4z',
  upload: 'M12 16V4M7 9l5-5 5 5M4 17v3h16v-3',
  heart:
    'M12 20S3 14.5 3 8.8A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 9 2.8C21 14.5 12 20 12 20Z',
};

export function Icon({
  name,
  className = 'h-4 w-4',
  filled = false,
}: {
  name: string;
  className?: string;
  filled?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
