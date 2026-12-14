'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CountUp, Icon, order, Skeletons } from '@/components/motion';
import { ItemImage } from '@/components/ui';
import { api, type ItemPage, messageOf, type OutfitItem } from '@/lib/api';
import { useUser } from '../layout';

const ACTIONS = [
  ['/wardrobe/new', 'add', 'Add an item', 'Photograph something new'],
  ['/outfits', 'outfits', 'Style me', 'Get outfit ideas'],
  ['/wardrobe', 'wardrobe', 'Browse', 'See everything you own'],
];

export default function Home() {
  const user = useUser();
  const [stats, setStats] = useState<[string, number, string][]>();
  const [today, setToday] = useState<OutfitItem[]>();
  const [warning, setWarning] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api<ItemPage>('/wardrobe/items?pageSize=1'),
      api<ItemPage>('/wardrobe/items?pageSize=1&favorite=true'),
      api<unknown[]>('/outfits'),
      api<{ outfits: { items: OutfitItem[] }[]; warnings: string[] }>(
        '/outfits/generate',
        { method: 'POST', body: { occasion: 'casual', limit: 1 } },
      ),
    ])
      .then(([items, favorites, saved, generated]) => {
        setStats([
          ['Items', items.total, '/wardrobe'],
          ['Saved outfits', saved.length, '/outfits'],
          ['Favourites', favorites.total, '/wardrobe'],
        ]);
        setToday(generated.outfits[0]?.items ?? []);
        setWarning(generated.warnings[0] ?? '');
      })
      .catch((failure) => {
        setError(messageOf(failure));
        setStats([]);
        setToday([]);
      });
  }, []);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';

  return (
    <>
      <h1 className="title">
        Good {greeting}, <em className="text-accent">{user.displayName}</em>
      </h1>
      <p className="text-muted mt-1 text-sm">
        Here&apos;s your wardrobe at a glance.
      </p>
      {error && <p className="error mt-4">{error}</p>}

      <div className="mt-6 grid grid-cols-3 gap-3">
        {!stats && <Skeletons count={3} className="h-20" />}
        {stats?.map(([label, value, href], i) => (
          <Link
            key={label}
            href={href}
            className="card lift rise p-4"
            style={order(i)}
          >
            <div className="font-serif text-3xl">
              <CountUp value={value} />
            </div>
            <div className="text-muted text-xs">{label}</div>
          </Link>
        ))}
      </div>

      <section className="card mt-4 p-4">
        <h2 className="font-serif text-lg">Today&apos;s suggestion</h2>
        {!today ? (
          <div className="mt-3 grid grid-cols-3 gap-3 md:grid-cols-5">
            <Skeletons count={3} className="aspect-[4/5]" />
          </div>
        ) : today.length ? (
          <div className="mt-3 grid grid-cols-3 gap-3 md:grid-cols-5">
            {today.map((item, i) => (
              <Link
                key={item.itemId}
                href={`/wardrobe/${item.itemId}`}
                className="zoom rise"
                style={order(i + 2)}
              >
                <ItemImage
                  id={item.itemId}
                  name={item.name}
                  hasImage={item.hasImage}
                />
                <p className="text-muted mt-1 truncate text-xs">{item.name}</p>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-muted mt-2 text-sm">
            {warning || 'Add a few items to get suggestions.'}
          </p>
        )}
      </section>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {ACTIONS.map(([href, icon, title, text], i) => (
          <Link
            key={title}
            href={href}
            className="card lift rise group flex items-center gap-3 p-4"
            style={order(i + 4)}
          >
            <span className="bg-soft text-accent flex h-10 w-10 items-center justify-center rounded-full transition-transform group-hover:rotate-12">
              <Icon name={icon} className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-sm font-medium">{title}</span>
              <span className="text-muted block text-xs">{text}</span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
