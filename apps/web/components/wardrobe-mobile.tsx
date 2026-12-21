'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/motion';

// The phone's wardrobe header, the category tiles and the card menu.

export function WardrobeHero({ title, total }: { title: string; total?: number }) {
  return (
    <div className="relative -mx-5 -mt-5 md:hidden">
      <div className="absolute inset-x-0 top-0 h-60 overflow-hidden" aria-hidden>
        <img src="/wardrobe-bg.webp" alt="" className="h-full w-full object-cover object-top" />
        <div className="from-bg absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t to-transparent" />
      </div>
      <div className="relative px-5 pt-14 pb-1">
        {/* The picture is light in both themes, so the words stay dark. */}
        <h1 className="font-serif text-3xl text-[#2a201a]">{title}</h1>
        <p className="text-[#5d5046]">{total ?? ''} Items</p>
        <div className="mt-6 flex gap-2.5">
          <Link href="/wardrobe/new" className="btn flex-1 !rounded-xl !py-3">
            <Icon name="add" className="h-5 w-5" /> Add Item
          </Link>
          <Link
            href="/outfits"
            aria-label="Outfit ideas"
            className="border-line bg-surface flex w-14 items-center justify-center rounded-xl border shadow-sm"
          >
            <Icon name="sparkle" className="h-5 w-5" />
          </Link>
        </div>
      </div>
    </div>
  );
}

const TILES = [
  ['', 'All', 'grid'],
  ['top', 'Tops', 'tops'],
  ['bottom', 'Bottoms', 'bottoms'],
  ['one_piece', 'Dresses', 'dresses'],
  ['footwear', 'Footwear', 'footwear'],
  ['bag', 'Bags', 'bags'],
  ['outerwear', 'Outerwear', 'outerwear'],
  ['jewellery', 'Jewellery', 'jewellery'],
  ['accessory', 'Accessories', 'accessory'],
] as const;

export function CategoryTiles({
  value,
  onPick,
}: {
  value: string;
  onPick: (slot: string) => void;
}) {
  return (
    <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:mx-0 md:mt-0 md:gap-3 md:px-0">
      {TILES.map(([slot, label, icon]) => (
        <button
          key={label}
          aria-pressed={value === slot}
          onClick={() => onPick(slot)}
          className="border-line bg-surface aria-pressed:border-button aria-pressed:bg-button aria-pressed:text-button-ink flex h-16 min-w-14 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-2 text-xs md:h-[4.5rem] md:min-w-[4.75rem] md:flex-1 md:gap-1.5 md:rounded-2xl md:px-3 md:text-sm"
        >
          <Icon name={icon} className="h-5 w-5 md:h-6 md:w-6" />
          {label}
        </button>
      ))}
    </div>
  );
}

export function CardMenu({
  name,
  href,
  onOpen,
  onDelete,
}: {
  name: string;
  href: string;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', down);
    return () => document.removeEventListener('pointerdown', down);
  }, [open]);

  return (
    <div ref={box} className="relative shrink-0">
      <button
        aria-label={`More for ${name}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="cursor-pointer p-1"
      >
        <Icon name="dots" className="h-5 w-5" />
      </button>
      {open && (
        <div className="card rise absolute right-0 bottom-full z-30 flex w-36 flex-col p-1 text-sm shadow-xl">
          <Link href={href} onClick={onOpen} className="hover:bg-soft rounded-md px-3 py-2">
            View details
          </Link>
          <button
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
            className="hover:bg-soft cursor-pointer rounded-md px-3 py-2 text-left"
          >
            Delete
          </button>
        </div>
      )}
    </div>
  );
}
