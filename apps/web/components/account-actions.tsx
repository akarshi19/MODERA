'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useUser } from '@/app/(app)/layout';
import { Icon, useToast } from '@/components/motion';
import { ThemeToggle } from '@/components/ui';
import { api } from '@/lib/api';

// Notifications and the account menu, top right on wider screens.
export function AccountActions() {
  const user = useUser();
  const router = useRouter();
  const toast = useToast();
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

  async function logout() {
    await api('/auth/logout', { method: 'POST' });
    router.replace('/login');
  }

  return (
    <div className="flex shrink-0 items-center gap-4">
      <button
        aria-label="Notifications"
        onClick={() => toast('No notifications yet')}
        className="bg-surface/70 cursor-pointer rounded-full p-2 backdrop-blur"
      >
        <Icon name="bell" className="h-5 w-5" />
      </button>
      <div ref={box} className="relative">
        <button
          aria-label="Your account"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="bg-surface/70 flex cursor-pointer items-center gap-2 rounded-full pr-2 backdrop-blur"
        >
          <span className="bg-button text-button-ink flex h-10 w-10 items-center justify-center rounded-full font-serif">
            {user.displayName.slice(0, 1).toUpperCase()}
          </span>
          <Icon name="chevron" />
        </button>
        {open && (
          <div className="card rise absolute top-12 right-0 z-50 flex w-52 flex-col p-2 text-sm shadow-xl">
            <p className="text-muted truncate px-3 py-1 text-xs">{user.displayName}</p>
            <Link href="/profile" className="hover:bg-soft rounded-md px-3 py-2">
              Profile
            </Link>
            <span className="flex items-center justify-between px-3 py-2">
              Light / dark <ThemeToggle />
            </span>
            <button onClick={logout} className="hover:bg-soft cursor-pointer rounded-md px-3 py-2 text-left">
              Log out
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
