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
  MATERIALS,
  messageOf,
  OCCASIONS,
  SEASONS,
} from '@/lib/api';
import { AccountActions } from '@/components/account-actions';
import { useConfirm } from '@/components/confirm';
import { Select } from '@/components/select';
import { CardMenu, CategoryTiles, WardrobeHero } from '@/components/wardrobe-mobile';
import { useCatalog } from '@/lib/catalog';
import { RESET_VIEW, SAVED_SCROLL, SAVED_VIEW } from '@/lib/wardrobe-view';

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
  material: [...MATERIALS],
  sort: ['newest', 'name', 'lastWorn', 'wearCount'],
};
// What each filter button says while nothing is chosen.
const SHORT: Record<string, string> = {
  slot: 'Type',
  color: 'Colour',
  season: 'Season',
  occasion: 'Occasion',
  material: 'Material',
};
const SORTS: Record<string, string> = {
  newest: 'Newest',
  name: 'Name',
  lastWorn: 'Last worn',
  wearCount: 'Most worn',
};
const PILL = '[&>button]:rounded-full max-md:[&>button]:!py-2';
const LABELS: Record<string, string> = {
  slot: 'All types',
  color: 'All colours',
  season: 'All seasons',
  occasion: 'All occasions',
  material: 'All materials',
};

export default function Wardrobe() {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ItemPage>();
  const [error, setError] = useState('');
  // Colours the person added show up in the colour filter too.
  const [ownColors, setOwnColors] = useState<string[]>([]);
  useEffect(() => {
    api<{ name: string }[]>('/colors')
      .then((list) => setOwnColors(list.map((c) => c.name)))
      .catch(() => {});
  }, []);
  const toast = useToast();
  // The built-in categories and the person's own. With a type chosen, only
  // the categories of that type are offered.
  const { categories } = useCatalog();
  const offered = categories.filter((c) => !filters.slot || c.slot === filters.slot);
  // Which heart was just pressed, so only that one animates.
  const [popped, setPopped] = useState('');
  const ask = useConfirm();
  // A phone can show the items as a list instead of two columns.
  const [list, setList] = useState(false);
  useEffect(() => {
    setList(localStorage.getItem('wardrobe-list') === 'yes');
    // The search button in the top bar lands here.
    if (new URLSearchParams(window.location.search).has('find')) {
      document.getElementById('wardrobe-search')?.focus();
    }
  }, []);
  const showAs = (next: boolean) => {
    setList(next);
    localStorage.setItem('wardrobe-list', next ? 'yes' : 'no');
  };

  // Read after the first render: the server has no session storage.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SAVED_VIEW) ?? 'null');
      if (saved) {
        setFilters(saved.filters);
        setPage(saved.page);
      }
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      sessionStorage.setItem(SAVED_VIEW, JSON.stringify({ filters, page }));
    } catch {}
  }, [ready, filters, page]);

  useEffect(() => {
    const reset = () => {
      setFilters({});
      setPage(1);
      window.scrollTo(0, 0);
    };
    window.addEventListener(RESET_VIEW, reset);
    return () => window.removeEventListener(RESET_VIEW, reset);
  }, []);

  // Back to the same place in the list, once it is on screen again.
  useEffect(() => {
    if (!result) return;
    try {
      const y = sessionStorage.getItem(SAVED_SCROLL);
      if (y === null) return;
      sessionStorage.removeItem(SAVED_SCROLL);
      requestAnimationFrame(() => window.scrollTo(0, Number(y)));
    } catch {}
  }, [result]);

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
    if (!ready) return;
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [ready, load]);

  const set = (key: string, value: string) => {
    setFilters((current) => {
      const next = { ...current, [key]: value };
      // A category of another type would leave the list empty.
      if (key === 'slot') delete next.categoryId;
      return next;
    });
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

  const remove = async (item: Item) => {
    const yes = await ask({
      title: 'Delete item?',
      message: `"${item.name}" leaves your wardrobe and closet. You can restore it later.`,
      action: 'Delete',
    });
    if (yes) act(`/wardrobe/items/${item.id}`, 'DELETE', `${item.name} deleted`);
  };

  // Remembers the place in the list before opening an item.
  const keepPlace = () => {
    try {
      sessionStorage.setItem(SAVED_SCROLL, String(window.scrollY));
    } catch {}
  };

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
      <WardrobeHero
        title={deleted ? 'Deleted items' : 'My Wardrobe'}
        total={result?.total}
      />

      {/* Wider screens: search and account on top, then the title beside the
          picture of a wardrobe. */}
      <div className="relative -mx-8 -mt-8 hidden px-8 pt-6 pb-4 md:block">
        <img
          src="/wardrobe-bg.webp"
          alt=""
          aria-hidden
          className="pointer-events-none absolute top-0 right-0 h-full w-[68%] object-cover object-[center_18%] [mask-image:linear-gradient(to_right,transparent,black_35%),linear-gradient(to_top,transparent,black_18%)] [mask-composite:intersect] dark:opacity-40"
        />
        <div className="relative flex items-center justify-between gap-6">
          <div className="relative w-full max-w-xl">
            <Icon name="search" className="text-muted pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2" />
            <input
              className="field !rounded-xl !py-3 !pl-12"
              placeholder="Search your wardrobe or notes…"
              aria-label="Search"
              value={filters.q ?? ''}
              onChange={(e) => set('q', e.target.value)}
            />
          </div>
          <AccountActions />
        </div>
        <div className="relative pt-7 pb-5">
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="font-serif text-5xl">
              {deleted ? 'Deleted items' : 'My Wardrobe'}
            </h1>
            <span className="border-line bg-surface/80 rounded-xl border px-4 py-1.5 backdrop-blur">
              {result?.total ?? ''} Items
            </span>
          </div>
          <p className="text-muted mt-2">Your personal wardrobe, organized beautifully.</p>
          <div className="mt-4 flex gap-4">
            <Link href="/wardrobe/new" className="btn !rounded-xl !px-6 !py-3">
              <Icon name="add" /> Add Item
            </Link>
          </div>
        </div>
      </div>

      <div className="relative mt-3 md:hidden">
        <Icon name="search" className="text-muted pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2" />
        <input
          id="wardrobe-search"
          className="field !rounded-xl !py-2.5 !pl-11"
          placeholder="Search name, material or notes…"
          aria-label="Search"
          value={filters.q ?? ''}
          onChange={(e) => set('q', e.target.value)}
        />
      </div>

      <CategoryTiles value={filters.slot ?? ''} onPick={(slot) => set('slot', slot)} />

      <div className="md:mt-4 md:flex md:flex-wrap md:items-center md:gap-2.5">
      <div className="mt-3 flex flex-wrap items-center gap-2 md:contents">
        <Select
          className={`field ${PILL}`}
          blank="Category"
          aria-label="Category"
          value={filters.categoryId ?? ''}
          onChange={(e) => set('categoryId', e.target.value)}
        >
          <option value="">All categories</option>
          {offered.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        {Object.entries({ ...FILTERS, color: [...FILTERS.color, ...ownColors] }).map(([key, options]) => (
          <Select
            key={key}
            ordered={key === 'sort'}
            className={`field capitalize ${PILL} ${key === 'sort' ? 'ml-auto md:order-2' : ''}`}
            blank={SHORT[key]}
            lead={key === 'sort' ? <Icon name="sort" className="h-4 w-4" /> : undefined}
            aria-label={key}
            value={filters[key] ?? ''}
            onChange={(e) => set(key, e.target.value)}
          >
            {key !== 'sort' && <option value="">{LABELS[key]}</option>}
            {options.map((option) => (
              <option key={option} value={option}>
                {SORTS[option] ?? option.replace('_', ' ')}
              </option>
            ))}
          </Select>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 md:contents">
        <button
          className="chip inline-flex items-center gap-1.5 md:order-1 md:!py-2 md:!text-sm"
          aria-pressed={filters.favorite === 'true'}
          onClick={() => set('favorite', filters.favorite ? '' : 'true')}
        >
          <Icon name="heart" className="h-4 w-4" />
          Favourites
        </button>
        <button
          className="chip inline-flex items-center gap-1.5 md:order-1 md:!py-2 md:!text-sm"
          aria-pressed={deleted}
          onClick={() => set('deleted', deleted ? '' : 'true')}
        >
          <Icon name="trash" className="h-4 w-4" />
          Deleted
        </button>
        {Object.values(filters).some(Boolean) && (
          <button
            className="text-muted cursor-pointer text-xs underline md:order-1"
            onClick={() => {
              setFilters({});
              setPage(1);
            }}
          >
            Clear all
          </button>
        )}
        <div className="border-line bg-surface ml-auto flex shrink-0 rounded-xl border p-1 md:order-3 md:ml-0">
          {([['grid', false], ['list', true]] as const).map(([icon, value]) => (
            <button
              key={icon}
              aria-label={`Show as ${icon}`}
              aria-pressed={list === value}
              onClick={() => showAs(value)}
              className="aria-pressed:bg-button aria-pressed:text-button-ink cursor-pointer rounded-lg px-2.5 py-1.5"
            >
              <Icon name={icon} />
            </button>
          ))}
        </div>
      </div>
      </div>

      {error && <p className="error mt-4">{error}</p>}
      {result?.data.length === 0 && (
        <div className="rise mt-12 flex flex-col items-center gap-3">
          <Hanger className="text-accent swing w-24" />
          <p className="text-muted text-sm">Nothing here yet.</p>
        </div>
      )}
      <ul className={`mt-4 grid gap-3 md:mt-5 md:gap-4 ${list ? 'grid-cols-1 lg:grid-cols-2 xl:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6'}`}>
        {!result && !error && <Skeletons count={8} className="aspect-[4/5]" />}
        {result?.data.map((item, i) => (
          <li
            key={item.id}
            className={`rise zoom border-line bg-surface relative rounded-2xl border p-1.5 shadow-sm has-[[aria-expanded=true]]:z-20 ${list ? 'flex items-center gap-3' : ''}`}
            style={order(i)}
          >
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
                <Link
                  href={`/wardrobe/${item.id}`}
                  onClick={keepPlace}
                  className={list ? 'w-24 shrink-0' : 'block'}
                >
                  <ItemImage
                    id={item.id}
                    name={item.name}
                    hasImage={item.hasImage}
                    version={item.updatedAt}
                    className="md:aspect-square"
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
            <div className="flex min-w-0 flex-1 items-end gap-1 px-1.5 pb-1">
              <div className="min-w-0 flex-1">
                <p className="mt-1 truncate font-serif text-base">{item.name}</p>
                <p className="text-muted text-xs">{item.category.name}</p>
              </div>
              {!deleted && (
                <CardMenu
                  name={item.name}
                  href={`/wardrobe/${item.id}`}
                  onOpen={keepPlace}
                  onDelete={() => remove(item)}
                />
              )}
            </div>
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
