'use client';

import { type ReactNode, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

// A centred dialog. Esc and a click outside close it, and focus moves into it.
export function Modal({
  title,
  onClose,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      previous?.focus();
    };
  }, [onClose]);
  // Drawn at the top of the page: an animated parent would otherwise make
  // "fixed" relative to itself and push the dialog off screen.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`card rise max-h-[92dvh] w-full overflow-y-auto rounded-b-none p-5 shadow-2xl outline-none sm:rounded-b-xl md:p-7 ${wide ? 'max-w-4xl' : 'max-w-2xl'}`}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="font-serif text-2xl">{title}</h2>
          <button
            type="button"
            className="text-muted cursor-pointer text-xl leading-none"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

// The chequerboard that shows a picture is really see-through.
export const CHECKERBOARD: React.CSSProperties = {
  backgroundColor: '#ffffff',
  backgroundImage:
    'linear-gradient(45deg,#d9d4cc 25%,transparent 25%,transparent 75%,#d9d4cc 75%),linear-gradient(45deg,#d9d4cc 25%,transparent 25%,transparent 75%,#d9d4cc 75%)',
  backgroundSize: '20px 20px',
  backgroundPosition: '0 0,10px 10px',
};
