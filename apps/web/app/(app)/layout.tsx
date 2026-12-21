'use client';

import { resetWardrobeView } from '@/lib/wardrobe-view';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from 'react';
import { ConfirmProvider } from '@/components/confirm';
import { AccountActions } from '@/components/account-actions';
import { MobileHeader } from '@/components/mobile-header';
import { Icon, ToastProvider } from '@/components/motion';
import { Hanger, Logo } from '@/components/ui';
import { api, ApiError, messageOf, type User } from '@/lib/api';

const UserContext = createContext<User | null>(null);
export const useUser = () => useContext(UserContext)!;

// Address, name, icon. The ones without an address are not built yet.
const LINKS: [string, string, string][] = [
  ['/home', 'Home', 'home'],
  ['/wardrobe', 'Wardrobe', 'wardrobe'],
  ['/outfits', 'Outfits', 'outfits'],
  ['', 'Planner', 'planner'],
  ['/closet', 'Closet 3D', 'closet'],
  ['', 'Stylist AI', 'stylist'],
  ['', 'Wishlist', 'heart'],
  ['', 'Insights', 'insights'],
  ['/profile', 'Profile', 'profile'],
];

// Every page inside (app) needs a logged-in user.
export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState('');
  // Only the wide layout can fold its sidebar; phones use the bottom bar.
  const [folded, setFolded] = useState(false);
  const wide = path.startsWith('/closet');

  useEffect(() => {
    setFolded(localStorage.getItem('sidebar') === 'folded');
  }, []);

  useEffect(() => {
    api<{ user: User }>('/auth/me')
      .then((result) => setUser(result.user))
      .catch((failure) => {
        if (failure instanceof ApiError && failure.status === 401) {
          router.replace('/login');
        } else {
          setError(messageOf(failure));
        }
      });
  }, [router]);

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3">
        <Hanger className="text-accent swing w-20" />
        <p className="text-muted text-sm">
          {error || 'Opening your wardrobe…'}
        </p>
      </div>
    );
  }

  function toggleSidebar() {
    localStorage.setItem('sidebar', folded ? 'open' : 'folded');
    setFolded(!folded);
  }

  async function logout() {
    await api('/auth/logout', { method: 'POST' });
    router.replace('/login');
  }

  return (
    <UserContext.Provider value={user}>
      <ToastProvider>
      <ConfirmProvider>
        <div className="md:flex md:min-h-screen">
          <aside
            className={`border-line md:flex md:sticky md:top-0 md:h-screen md:flex-col md:items-stretch md:justify-start md:overflow-y-auto md:border-r md:p-5 ${folded ? 'md:w-[4.5rem] md:px-3' : 'md:w-60'}`}
          >
            <MobileHeader
              initial={user.displayName.slice(0, 1).toUpperCase()}
              onLogout={logout}
            />
            <div
              className={`border-line hidden items-center justify-between md:mb-5 md:flex md:border-b md:pb-5 ${folded ? 'md:flex-col md:gap-4' : ''}`}
            >
              {folded ? (
                <Link href="/home" className="font-serif text-2xl">
                  M
                </Link>
              ) : (
                <Logo href="/home" />
              )}
              <button
                onClick={toggleSidebar}
                aria-label={folded ? 'Open the sidebar' : 'Fold the sidebar'}
                title={folded ? 'Open the sidebar' : 'Fold the sidebar'}
                className="text-muted hover:text-ink flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-lg transition-colors"
              >
                {folded ? '›' : '‹'}
              </button>
            </div>

            {/* Bottom bar on phones, side list on larger screens. */}
            <nav className="border-line bg-surface/95 fixed inset-x-3 bottom-3 z-40 flex rounded-[2rem] border p-1.5 shadow-lg backdrop-blur md:static md:flex-col md:gap-1 md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none">
              {LINKS.map(([href, label, icon]) => {
                const on = !!href && path.startsWith(href);
                const look = `relative flex flex-1 flex-col items-center gap-1 rounded-3xl py-2 text-xs md:h-11 md:flex-none md:flex-row md:gap-4 md:rounded-xl md:px-4 md:text-sm ${folded ? 'md:justify-center md:px-0' : ''}`;
                const inside = (
                  <>
                    <Icon name={icon} className="h-5 w-5" />
                    <span className={folded ? 'md:hidden' : ''}>{label}</span>
                  </>
                );
                if (!href) {
                  return (
                    <span key={label} title={`${label}: coming soon`} className={`text-muted max-md:hidden ${look} cursor-default opacity-60`}>
                      {inside}
                      {!folded && <span className="ml-auto text-[10px]">Soon</span>}
                    </span>
                  );
                }
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={on ? 'page' : undefined}
                    className={`text-muted hover:text-ink aria-[current=page]:bg-button aria-[current=page]:text-button-ink transition-colors aria-[current=page]:font-medium ${href === '/profile' ? 'md:hidden' : ''} ${look}`}
                    title={label}
                    // The menu opens the whole wardrobe; only coming back
                    // from an item keeps the search.
                    onClick={href === '/wardrobe' ? resetWardrobeView : undefined}
                  >
                    {inside}
                  </Link>
                );
              })}
            </nav>

            {!folded && (
              <div className="border-line mt-5 hidden shrink-0 border-t pt-5 md:block">
                <div className="border-line bg-surface relative overflow-hidden rounded-2xl border p-4">
                  <img src="/wardrobe-bg.webp" alt="" aria-hidden className="absolute top-0 right-0 h-28 w-32 object-cover object-[18%_20%] [mask-image:linear-gradient(to_bottom_left,black_40%,transparent_75%)]" />
                  <p className="relative mt-12 font-serif">Your</p>
                  <p className="relative font-serif text-xl">3D Closet</p>
                  <p className="text-muted relative mt-1 text-xs">Explore your wardrobe in 3D</p>
                  <Link href="/closet" className="btn relative mt-3 !rounded-full !py-2">
                    Open Closet →
                  </Link>
                </div>
              </div>
            )}
          </aside>
          <main
            className={`mx-auto w-full min-w-0 flex-1 ${wide ? 'p-0 pb-[5.5rem] md:p-0' : `p-5 pb-28 md:p-8 ${path === '/wardrobe' || path === '/outfits' ? 'max-w-[100rem]' : 'max-w-5xl'}`}`}
          >
            {/* The wardrobe puts these beside its own search box. */}
            {!wide && path !== '/wardrobe' && (
              <div className="mb-2 hidden justify-end md:flex">
                <AccountActions />
              </div>
            )}
            {/* The key restarts the animation on every page change. */}
            <div key={path} className="rise">
              {children}
            </div>
          </main>
        </div>
      </ConfirmProvider>
      </ToastProvider>
    </UserContext.Provider>
  );
}
