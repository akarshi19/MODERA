'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon, useToast } from '@/components/motion';
import { Logo, ThemeToggle } from '@/components/ui';

// The phone's top bar. Wider screens have the sidebar instead.
export function MobileHeader({
  initial,
  onLogout,
}: {
  initial: string;
  onLogout: () => void;
}) {
  const path = usePathname();
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  function search() {
    const box = document.getElementById('wardrobe-search');
    if (box) box.focus();
    else router.push('/wardrobe?find');
  }

  return (
    <div className="relative flex h-16 items-center px-3 md:hidden">
      <button
        aria-label="Menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="cursor-pointer p-1"
      >
        <Icon name="menu" className="h-6 w-6" />
      </button>
      <span className="pointer-events-none absolute inset-x-0 text-center [&_a]:pointer-events-auto [&_a]:text-xl">
        <Logo href="/home" />
      </span>
      <div className="relative ml-auto flex items-center gap-1.5">
        <button aria-label="Search your wardrobe" onClick={search} className="cursor-pointer p-1">
          <Icon name="search" className="h-5 w-5" />
        </button>
        <button
          aria-label="Notifications"
          onClick={() => toast('No notifications yet')}
          className="cursor-pointer p-1"
        >
          <Icon name="bell" className="h-5 w-5" />
        </button>
        <Link
          href="/profile"
          aria-label="Your profile"
          className="bg-button text-button-ink flex h-8 w-8 items-center justify-center rounded-full font-serif"
        >
          {initial}
        </Link>
      </div>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="card rise absolute top-14 left-3 z-50 flex w-48 flex-col p-2 text-sm shadow-xl">
            <Link href="/profile" className="hover:bg-soft rounded-md px-3 py-2">
              Profile
            </Link>
            <span className="flex items-center justify-between px-3 py-2">
              Light / dark <ThemeToggle />
            </span>
            <button onClick={onLogout} className="hover:bg-soft cursor-pointer rounded-md px-3 py-2 text-left">
              Log out
            </button>
          </div>
        </>
      )}
    </div>
  );
}
