'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Icon, order, Skeletons, useToast } from '@/components/motion';
import { Hanger, ItemImage } from '@/components/ui';
import {
  api,
  COLORS,
  type Item,
  type ItemPage,
  messageOf,
  OCCASIONS,
  SEASONS,
} from '@/lib/api';

const FILTERS = {
  slot: [
    'top',
    'bottom',
    'one_piece',
    'outerwear',
    'footwear',
    'bag',
    'jewellery',
    'accessory',
  ],
  color: Object.keys(COLORS),
  season: SEASONS,
  occasion: OCCASIONS,
  sort: ['newest', 'name', 'lastWorn', 'wearCount'],
};
const LABELS: Record<string, string> = {
  slot: 'All types',
  color: 'All colours',
  season: 'All seasons',
  occasion: 'All occasions',
};

export default function Wardrobe() {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ItemPage>();
  const [error, setError] = useState('');
  const toast = useToast();
  // Which heart was just pressed, so only that one animates.
  const [popped, setPopped] = useState('');

  const load = useCallback(async () => {
    const query = new URLSearchParams({ page: String(page) });
    for (const [key, value] of Object.entries(filters)) {
      if (value) query.set(key, value);
    }
    try {
      setResult(await api<ItemPage>(`/wardrobe/items?${query}`));
      setError('');
    } catch (failure) {
      setError(messageOf(failure));
    }
  }, [filters, page]);

  // A short delay, so typing does not send a request per letter.
  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  const set = (key: string, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };
  const deleted = filters.deleted === 'true';

  async function act(
    path: string,
    method: string,
    done: string,
    body?: unknown,
  ) {
    try {
      await api(path, { method, body });
      toast(done);
      await load();
    } catch (failure) {
      setError(messageOf(failure));
    }
  }

  const heart = (item: Item) => {
    setPopped(item.id);
    act(
      `/wardrobe/items/${item.id}`,
      'PATCH',
      item.isFavorite ? 'Removed from favourites' : 'Added to favourites',
      { isFavorite: !item.isFavorite },
    );
  };

  return (
    <>
      <div className="flex items-end justify-between gap-3">
        <h1 className="title">
          {deleted ? 'Deleted items' : 'My Wardrobe'}{' '}
          <span className="text-muted font-sans text-sm">
            {result?.total ?? ''} items
          </span>
        </h1>
        <Link href="/wardrobe/new" className="btn">
          + Add item
        </Link>
      </div>

      <input
        className="field mt-5"
        placeholder="Search name, brand or notes…"
        aria-label="Search"
        value={filters.q ?? ''}
        onChange={(e) => set('q', e.target.value)}
      />
      <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-5">
        {Object.entries(FILTERS).map(([key, options]) => (
          <select
            key={key}
            className="field capitalize"
            aria-label={key}
            value={filters[key] ?? ''}
            onChange={(e) => set(key, e.target.value)}
          >
            {key !== 'sort' && <option value="">{LABELS[key]}</option>}
            {options.map((option) => (
              <option key={option} value={option}>
                {option.replace('_', ' ')}
              </option>
            ))}
          </select>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <button
          className="chip"
          aria-pressed={filters.favorite === 'true'}
          onClick={() => set('favorite', filters.favorite ? '' : 'true')}
        >
          Favourites
        </button>
        <button
          className="chip"
          aria-pressed={deleted}
          onClick={() => set('deleted', deleted ? '' : 'true')}
        >
          Deleted
        </button>
      </div>

      {error && <p className="error mt-4">{error}</p>}
      {result?.data.length === 0 && (
        <div className="rise mt-12 flex flex-col items-center gap-3">
          <Hanger className="text-accent swing w-24" />
          <p className="text-muted text-sm">Nothing here yet.</p>
        </div>
      )}
      <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {!result && !error && <Skeletons count={8} className="aspect-[4/5]" />}
        {result?.data.map((item, i) => (
          <li key={item.id} className="rise zoom relative" style={order(i)}>
            {deleted ? (
              <>
                <ItemImage
                  id={item.id}
                  name={item.name}
                  hasImage={item.hasImage}
                  version={item.updatedAt}
                />
                <button
                  className="btn-outline mt-2 w-full"
                  onClick={() =>
                    act(
                      `/wardrobe/items/${item.id}/restore`,
                      'POST',
                      'Restored',
                    )
                  }
                >
                  Restore
                </button>
              </>
            ) : (
              <>
                <Link href={`/wardrobe/${item.id}`}>
                  <ItemImage
                    id={item.id}
                    name={item.name}
                    hasImage={item.hasImage}
                    version={item.updatedAt}
                  />
                </Link>
                <button
                  onClick={() => heart(item)}
                  aria-label={`Favourite ${item.name}`}
                  aria-pressed={item.isFavorite}
                  className={`bg-surface/85 absolute top-2 right-2 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full backdrop-blur transition-transform hover:scale-110 active:scale-90 ${item.isFavorite ? 'text-accent' : ''}`}
                >
                  <Icon
                    key={String(item.isFavorite)}
                    name="heart"
                    filled={item.isFavorite}
                    className={`h-4 w-4 ${popped === item.id ? 'pop' : ''}`}
                  />
                </button>
              </>
            )}
            <p className="mt-1 truncate text-sm">{item.name}</p>
            <p className="text-muted text-xs">{item.category.name}</p>
          </li>
        ))}
      </ul>

      {result && result.total > result.pageSize && (
        <div className="mt-6 flex justify-center gap-3">
          <button
            className="btn-outline"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <button
            className="btn-outline"
            disabled={page * result.pageSize >= result.total}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}
