'use client';

import Link from 'next/link';
import { useState } from 'react';
import { imageUrl } from '@/lib/api';

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="font-serif text-xl tracking-[0.12em]">
      MODÉRA
    </Link>
  );
}

export function ThemeToggle() {
  const toggle = () => {
    const root = document.documentElement;
    const dark = root.dataset.theme
      ? root.dataset.theme === 'dark'
      : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    localStorage.setItem('theme', root.dataset.theme);
  };
  return (
    <button
      type="button"
      onClick={toggle}
      className="text-muted hover:text-ink cursor-pointer text-lg"
      aria-label="Switch between light and dark"
      title="Light / dark"
    >
      ◐
    </button>
  );
}

export function Hanger({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 48"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path d="M32 16v-3c0-2 5-3 5-7a5 5 0 0 0-10 0" />
      <path d="M32 16 5 36c-3 2-2 6 2 6h50c4 0 5-4 2-6Z" />
    </svg>
  );
}

// An item's photo, or a hanger when it has none.
export function ItemImage({
  id,
  name,
  hasImage,
  size = 'thumbnail',
  version,
  className = '',
}: {
  id: string;
  name: string;
  hasImage: boolean;
  size?: 'thumbnail' | 'display';
  version?: string;
  className?: string;
}) {
  const [whole, setWhole] = useState(false);
  return (
    <div
      className={`bg-soft flex aspect-[4/5] items-center justify-center overflow-hidden rounded-lg ${className}`}
    >
      {hasImage ? (
        // Signed-in images, served by our API: next/image cannot fetch them.
        <img
          src={imageUrl(id, size, version)}
          alt={name}
          // A tight cut-out is a different shape from a photo; showing all of
          // it is better than cropping its edges off.
          onLoad={(event) => {
            const { naturalWidth: w, naturalHeight: h } = event.currentTarget;
            setWhole(Math.abs(w / h - 0.8) > 0.1);
          }}
          className={`h-full w-full ${whole ? 'object-contain p-2' : 'object-cover'}`}
        />
      ) : (
        <Hanger className="text-muted w-1/3" />
      )}
    </div>
  );
}
