'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from 'react';
import { Icon, ToastProvider } from '@/components/motion';
import { Hanger, Logo, ThemeToggle } from '@/components/ui';
import { api, ApiError, messageOf, type User } from '@/lib/api';

const UserContext = createContext<User | null>(null);
export const useUser = () => useContext(UserContext)!;

const LINKS = [
  ['/home', 'Home', 'home'],
  ['/wardrobe', 'Wardrobe', 'wardrobe'],
  ['/outfits', 'Outfits', 'outfits'],
  ['/profile', 'Profile', 'profile'],
];
const LATER = ['Try-On', 'Closet 3D', 'Shopping'];

// Every page inside (app) needs a logged-in user.
export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState('');
  const active = LINKS.findIndex(([href]) => path.startsWith(href));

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

  async function logout() {
    await api('/auth/logout', { method: 'POST' });
    router.replace('/login');
  }

  return (
    <UserContext.Provider value={user}>
      <ToastProvider>
        <div className="md:flex md:min-h-screen">
          <aside className="border-line flex items-center justify-between border-b p-4 md:sticky md:top-0 md:h-screen md:w-56 md:flex-col md:items-stretch md:justify-start md:border-r md:border-b-0 md:p-5">
            <div className="md:mb-8">
              <Logo href="/home" />
            </div>

            {/* Bottom bar on phones, side list on larger screens. */}
            <nav className="border-line bg-surface/95 fixed inset-x-0 bottom-0 z-40 flex border-t backdrop-blur md:static md:flex-col md:border-0 md:bg-transparent">
              <div className="relative flex flex-1 md:flex-col">
                {active >= 0 && (
                  <span
                    className="bg-soft absolute inset-x-0 top-0 hidden h-10 rounded-lg transition-transform duration-300 md:block"
                    style={{ transform: `translateY(${active * 2.75}rem)` }}
                  />
                )}
                {LINKS.map(([href, label, icon], i) => (
                  <Link
                    key={href}
                    href={href}
                    aria-current={i === active ? 'page' : undefined}
                    className="text-muted hover:text-ink aria-[current=page]:text-ink relative flex flex-1 flex-col items-center gap-1 py-2 text-xs transition-colors aria-[current=page]:font-medium md:mb-1 md:h-10 md:flex-none md:flex-row md:gap-3 md:px-3 md:text-sm"
                  >
                    <Icon
                      name={icon}
                      className={`h-5 w-5 transition-transform md:h-4 md:w-4 ${i === active ? 'text-accent scale-110' : ''}`}
                    />
                    {label}
                  </Link>
                ))}
              </div>
              <div className="hidden md:block">
                {LATER.map((label) => (
                  <span
                    key={label}
                    className="text-muted flex justify-between px-3 py-2 text-sm opacity-60"
                  >
                    {label}
                    <span className="text-[10px]">Coming soon</span>
                  </span>
                ))}
              </div>
            </nav>

            <div className="flex items-center gap-3 text-sm md:mt-auto">
              <span className="bg-button text-button-ink flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium">
                {user.displayName.slice(0, 1).toUpperCase()}
              </span>
              <span className="mr-auto hidden truncate md:inline">
                {user.displayName}
              </span>
              <ThemeToggle />
              <button
                onClick={logout}
                className="text-muted hover:text-ink cursor-pointer text-xs transition-colors"
              >
                Log out
              </button>
            </div>
          </aside>
          <main className="mx-auto w-full max-w-5xl flex-1 p-5 pb-24 md:p-8">
            {/* The key restarts the animation on every page change. */}
            <div key={path} className="rise">
              {children}
            </div>
          </main>
        </div>
      </ToastProvider>
    </UserContext.Provider>
  );
}
