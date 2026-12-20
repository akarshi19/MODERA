'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import type { View } from '@/components/closet/scene';
import { Hanger, ItemImage } from '@/components/ui';
import { api, type Category, messageOf, photoUrl } from '@/lib/api';
import {
  toggleInZone,
  type Arrange,
  type ClosetItem,
  computePlacements,
  type Filters,
  itemsByZone,
  pageCount,
  type SortMode,
  type ZoneId,
  ZONES,
  zoneOf,
} from '@/lib/closet-layout';
import { Select } from '@/components/select';

// The 3D code is large and needs a browser, so it is loaded only on this page.
const Scene = dynamic(() => import('@/components/closet/scene'), {
  ssr: false,
  // Behind the doors while the room loads, in the same dark as the doorway.
  loading: () => <div className="h-full w-full bg-[#170f0a]" />,
});

// An item's picture here: the one chosen for the closet, else its product photo.
function Picture({ item }: { item: ClosetItem }) {
  if (item.displayPhotoId) {
    return (
      <img
        src={photoUrl(item.id, item.displayPhotoId)}
        alt={item.name}
        className="bg-soft aspect-[4/5] w-full rounded-lg object-contain p-2"
      />
    );
  }
  return (
    <ItemImage id={item.id} name={item.name} hasImage={item.hasImage} version={item.version} />
  );
}

const ZONE_IDS = Object.keys(ZONES) as ZoneId[];
// A category is offered for browsing once there are this many items in it.
const LISTED_FROM = 2;

interface Layout {
  filters: Filters;
  arrange: Arrange;
}

// This device's copy, for when the server cannot be reached.
function localLayout(): Layout {
  try {
    return {
      filters: JSON.parse(localStorage.getItem('closet-filters') ?? '{}'),
      arrange: JSON.parse(localStorage.getItem('closet-arrange') ?? '{}'),
    };
  } catch {
    return { filters: {}, arrange: {} };
  }
}

function saveLayout({ filters, arrange }: Layout) {
  try {
    localStorage.setItem('closet-filters', JSON.stringify(filters));
    localStorage.setItem('closet-arrange', JSON.stringify(arrange));
  } catch {}
  api('/closet/settings', { method: 'PUT', body: { filters, arrange } }).catch(() => {});
}

function canDraw3d() {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

export default function Closet() {
  const [items, setItems] = useState<ClosetItem[]>();
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('overview');
  const [pages, setPages] = useState<Partial<Record<ZoneId, number>>>({});
  const [selectedId, setSelectedId] = useState<string>();
  const [openDrawers, setOpenDrawers] = useState<number[]>([]);
  const [flat, setFlat] = useState(false);
  const [entered, setEntered] = useState(false);
  const [supported, setSupported] = useState(true);
  // What each zone shows (empty means everything), and the right-click menu.
  const [filters, setFilters] = useState<Filters>({});
  // How each section is ordered, and the item waiting to be swapped.
  const [arrange, setArrange] = useState<Arrange>({});
  const [swapFrom, setSwapFrom] = useState<string>();
  const [swapNote, setSwapNote] = useState('');
  const [menu, setMenu] = useState<{ zone: ZoneId; x: number; y: number }>();
  const box = useRef<HTMLDivElement>(null);
  // Every category the person can use, so the menu can list empty ones too.
  const [categories, setCategories] = useState<Category[]>([]);
  const [adding, setAdding] = useState(false);
  // What is typed in the menu's category search.
  const [search, setSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [newSlot, setNewSlot] = useState('');
  const [addError, setAddError] = useState('');

  // The layout belongs to the account, so every device shows the same one.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const show = (saved: Layout) => {
      setFilters(saved.filters);
      setArrange(saved.arrange);
    };
    api<{ settings: Layout | null }>('/closet/settings')
      .then(({ settings }) => {
        if (settings) return show(settings);
        // Nothing saved yet: a computer's own layout becomes the account's.
        // A phone does not, so an old layout there cannot take over.
        if (window.innerWidth < 768) return;
        const local = localLayout();
        show(local);
        saveLayout(local);
      })
      // The server could not be asked, so use what this device remembers.
      .catch(() => show(localLayout()))
      .finally(() => setReady(true));
  }, []);

  // Arriving from "Add item" with ?item=<id> goes straight to that garment.
  const arrived = useRef(false);
  useEffect(() => {
    if (!items || !ready || arrived.current) return;
    arrived.current = true;
    const id = new URLSearchParams(window.location.search).get('item');
    if (!id) return;
    // Where the garment is now, which may not be its usual section.
    const grouped = itemsByZone(items, filters, arrange);
    const target = ZONE_IDS.find((z) => grouped[z].some((item) => item.id === id));
    if (!target) return;
    const at = grouped[target].findIndex((item) => item.id === id);
    setPages((current) => ({ ...current, [target]: Math.floor(at / ZONES[target].capacity) }));
    setView(target);
    setSelectedId(id);
    setOpenDrawers(target === 'drawers' ? [0] : target === 'display' ? [5, 6] : []);
  }, [items, ready]);

  useEffect(() => {
    if (!menu) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(undefined);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menu]);

  useEffect(() => {
    setSupported(canDraw3d());
    api<Category[]>('/categories').then(setCategories).catch(() => {});
    api<{ items: ClosetItem[] }>('/closet')
      .then((result) => setItems(result.items))
      .catch((failure) => setError(messageOf(failure)));
  }, []);

  const placements = useMemo(
    () => computePlacements(items ?? [], pages, filters, arrange),
    [items, pages, filters, arrange],
  );

  if (error) return <p className="error">{error}</p>;
  // While the clothes are fetched, the closed doors are already there.
  if (!items || !ready) {
    return (
      <div className="h-[calc(100dvh-9.5rem)] bg-[#170f0a] md:h-screen" />
    );
  }

  const zones = itemsByZone(items, {}, arrange); // each section's own items
  const shown = itemsByZone(items, filters, arrange); // what the room shows
  const zoneOfId = (id: string) => ZONE_IDS.find((z) => shown[z].some((i) => i.id === id));
  const selected = items.find((item) => item.id === selectedId);
  const show2d = flat || !supported;

  function goTo(next: View) {
    setView(next);
    setSelectedId(undefined);
    // Going to the drawers opens the top one, so its contents can be seen.
    // The island's two open together, so you see the watches and the belts.
    setOpenDrawers(next === 'drawers' ? [0] : next === 'display' ? [5, 6] : []);
  }

  // Categories with enough items to list, and the section each one is in now,
  // so a category moved elsewhere is still found.
  const browse = [...new Set(items.map((item) => item.category))].flatMap((slug) => {
    const count = items.filter((item) => item.category === slug).length;
    const zone = ZONE_IDS.find((z) => shown[z].some((item) => item.category === slug));
    if (count < LISTED_FROM || !zone) return [];
    const name = categories.find((c) => c.slug === slug)?.name ?? slug.replace('-', ' ');
    return [{ slug, name, count, zone }];
  });

  function goToCategory(slug: string) {
    const found = browse.find((c) => c.slug === slug);
    if (!found) return;
    const at = shown[found.zone].findIndex((item) => item.category === slug);
    const { capacity } = ZONES[found.zone];
    goTo(found.zone);
    setPages((current) => ({ ...current, [found.zone]: Math.floor(at / capacity) }));
    // Open the drawer that holds the first of them.
    if (found.zone === 'drawers') setOpenDrawers([Math.floor((at % capacity) / 9)]);
  }

  // Back out to the entrance and shut the doors.
  function closeDoors() {
    goTo('overview');
    setMenu(undefined);
    setSwapFrom(undefined);
    setEntered(false);
  }

  function turnPage(zone: ZoneId, step: number) {
    const count = pageCount(zone, shown[zone].length);
    const current = Math.min(pages[zone] ?? 0, count - 1);
    setPages({ ...pages, [zone]: (current + step + count) % count });
    setSelectedId(undefined);
  }

  function toggleCategory(target: ZoneId, category?: string, own: string[] = []) {
    // No category means back to the section's own items.
    const updated = category
      ? toggleInZone(filters, target, own, category)
      : { ...filters, [target]: [] };
    setFilters(updated);
    setPages({ ...pages, [target]: 0 });
    setSelectedId(undefined);
    saveLayout({ filters: updated, arrange });
  }

  function commitArrange(next: Arrange) {
    setArrange(next);
    saveLayout({ filters, arrange: next });
  }

  function setSort(target: ZoneId, sort: SortMode) {
    // "My order" starts from what is on show now.
    commitArrange({
      ...arrange,
      [target]: {
        sort,
        order: sort === 'manual' ? shown[target].map((i) => i.id) : arrange[target]?.order,
      },
    });
    setPages({ ...pages, [target]: 0 });
  }

  // Moves an item one place, or swaps two items in the same section. Either
  // way the section switches to "My order".
  function reorder(zone: ZoneId, mutate: (ids: string[]) => string[], follow: string) {
    const ids = mutate(shown[zone].map((i) => i.id));
    commitArrange({ ...arrange, [zone]: { sort: 'manual', order: ids } });
    setPages({ ...pages, [zone]: Math.floor(ids.indexOf(follow) / ZONES[zone].capacity) });
  }

  function move(id: string, step: -1 | 1) {
    const zone = zoneOfId(id);
    if (!zone) return;
    reorder(
      zone,
      (ids) => {
        const i = ids.indexOf(id);
        const j = i + step;
        if (j < 0 || j >= ids.length) return ids;
        [ids[i], ids[j]] = [ids[j]!, ids[i]!];
        return ids;
      },
      id,
    );
  }

  function swap(a: string, b: string) {
    const zone = zoneOfId(a);
    if (!zone || zone !== zoneOfId(b)) {
      setSwapNote('Pick an item in the same section to swap with.');
      return;
    }
    reorder(
      zone,
      (ids) => {
        const i = ids.indexOf(a);
        const j = ids.indexOf(b);
        [ids[i], ids[j]] = [ids[j]!, ids[i]!];
        return ids;
      },
      a,
    );
    setSwapFrom(undefined);
    setSwapNote('');
  }

  function select(id: string | undefined) {
    if (id && swapFrom && id !== swapFrom) return swap(swapFrom, id);
    setSelectedId(id);
  }

  async function addCategory(target: ZoneId) {
    const slot = newSlot || ZONES[target].slots[0]!;
    try {
      const made = await api<Category>('/categories', {
        method: 'POST',
        body: { name: newName.trim(), slot },
      });
      setCategories((all) => [...all, made]);
      setAdding(false);
      setNewName('');
      setAddError('');
    } catch (failure) {
      setAddError(messageOf(failure));
    }
  }

  const zone = view === 'overview' ? undefined : view;
  const total = zone ? shown[zone].length : 0;

  return (
    <div
      ref={box}
      className="relative h-[calc(100dvh-9.5rem)] overflow-hidden md:h-screen"
      onContextMenu={(event) => event.preventDefault()}
    >
      {show2d ? (
        <div className="h-full overflow-y-auto px-5 pt-20 pb-8 md:px-8">
          <div className="flex flex-col gap-6">
            {!supported && (
              <p className="text-muted text-sm">
                This browser cannot show 3D, so here is your closet as a list.
              </p>
            )}
            {items.length === 0 && (
              <p className="text-muted text-sm">
                Your closet is empty.{' '}
                <Link href="/wardrobe/new" className="text-ink underline">
                  Add your first item
                </Link>
              </p>
            )}
            {ZONE_IDS.filter((id) => zones[id].length).map((id) => (
              <section key={id}>
                <h2 className="font-serif text-xl">{ZONES[id].label}</h2>
                <div className="mt-2 grid grid-cols-3 gap-3 md:grid-cols-6">
                  {zones[id].map((item) => (
                    <Link key={item.id} href={`/wardrobe/${item.id}`}>
                      <Picture item={item} />
                      <p className="mt-1 truncate text-xs">{item.name}</p>
                    </Link>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      ) : (
        <>
          <Scene
            placements={placements}
            view={view}
            selectedId={selectedId}
            openDrawers={openDrawers}
            onSelect={select}
            onDeselect={() => {
              setSelectedId(undefined);
              setMenu(undefined);
            }}
            onMenu={(target, x, y) => {
              const rect = box.current!.getBoundingClientRect();
              setSearch('');
              setMenu({ zone: target, x: x - rect.left, y: y - rect.top });
            }}
            entered={entered}
            onOpen={() => setEntered(true)}
            // One drawer at a time: an open drawer would hide the one below.
            onToggleDrawer={(drawer) => {
              setSelectedId(undefined);
              // The island's drawers (5 and up) can be open together; the
              // others open one at a time, as an open one hides the one below.
              setOpenDrawers((open) => {
                if (open.includes(drawer)) return open.filter((d) => d !== drawer);
                return drawer >= 5
                  ? [...open.filter((d) => d >= 5), drawer]
                  : [drawer];
              });
            }}
          />

          {zone && entered && !menu && (
            <button
              className="chip bg-surface/70 absolute top-16 left-3 backdrop-blur"
              onClick={() => {
                setSearch('');
                setSelectedId(undefined);
                setMenu({ zone, x: 12, y: 104 });
              }}
            >
              Show &amp; sort
            </button>
          )}

          {selected && (
            <div
              key={selected.id}
              className="card rise absolute inset-x-2 bottom-2 flex gap-3 p-3 shadow-lg md:inset-x-auto md:top-16 md:right-3 md:bottom-auto md:block md:w-44"
            >
              <div className="w-24 shrink-0 self-start md:w-auto">
                <Picture item={selected} />
              </div>
              <div className="min-w-0 flex-1">
              <p className="text-sm font-medium md:mt-2">{selected.name}</p>
              <p className="text-muted text-xs capitalize">
                {selected.category.replace('-', ' ')} ·{' '}
                {selected.availability}
              </p>
              <Link
                href={`/wardrobe/${selected.id}`}
                className="btn mt-2 w-full"
              >
                Details
              </Link>
              <div className="mt-2 flex gap-1">
                <button className="chip flex-1" aria-label="Move earlier" onClick={() => move(selected.id, -1)}>
                  ◀
                </button>
                <button className="chip flex-1" aria-label="Move later" onClick={() => move(selected.id, 1)}>
                  ▶
                </button>
              </div>
              {swapFrom === selected.id ? (
                <p className="text-muted mt-2 text-xs">
                  Now click another item to swap.{' '}
                  <button className="underline" onClick={() => { setSwapFrom(undefined); setSwapNote(''); }}>
                    Cancel
                  </button>
                </p>
              ) : (
                <button className="chip mt-1 w-full" onClick={() => { setSwapFrom(selected.id); setSwapNote(''); }}>
                  Swap with…
                </button>
              )}
              {swapNote && <p className="text-muted mt-1 text-xs">{swapNote}</p>}
              </div>
            </div>
          )}

          {menu && (
            <>
              <div
                className="absolute inset-0 z-30"
                onClick={() => setMenu(undefined)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setMenu(undefined);
                }}
              />
              <div
                role="menu"
                className="card rise absolute inset-x-2 bottom-2 z-40 p-2 text-sm shadow-lg md:inset-x-auto md:top-(--menu-y) md:bottom-auto md:left-(--menu-x) md:w-64"
                style={
                  {
                    '--menu-x': `${Math.max(8, Math.min(menu.x, (box.current?.clientWidth ?? 600) - 264))}px`,
                    '--menu-y': `${Math.max(8, Math.min(menu.y, (box.current?.clientHeight ?? 400) - 520))}px`,
                  } as CSSProperties
                }
              >
                <p className="text-muted px-2 pb-1 text-xs">
                  {ZONES[menu.zone].label}
                </p>
                {(() => {
                  const target = menu.zone;
                  // Every category, from every section, with how many items it has.
                  const options = new Map<string, { name: string; count: number; slot: string }>();
                  for (const c of categories) {
                    if (c.slug) options.set(c.slug, { name: c.name, count: 0, slot: c.slot });
                  }
                  for (const item of items) {
                    const found = options.get(item.category);
                    if (found) found.count += 1;
                    else {
                      options.set(item.category, {
                        name: item.category.replace('-', ' '),
                        count: 1,
                        slot: item.slot,
                      });
                    }
                  }
                  const sort = arrange[target]?.sort ?? 'light';
                  // The section's own categories, less any another section took.
                  const taken = new Set(
                    Object.entries(filters).flatMap(([zone, list]) => (zone === target ? [] : list)),
                  );
                  const own = [...options]
                    .filter(([slug, o]) => zoneOf({ category: slug, slot: o.slot }) === target && !taken.has(slug))
                    .map(([slug]) => slug);
                  const chosen = filters[target] ?? [];
                  const ticked = chosen.length ? chosen : own;
                  const slots = ZONES[target].slots;
                  // A to Z, narrowed by the search.
                  const wanted = search.trim().toLowerCase();
                  const matches = [...options]
                    // Ticked ones stay listed, so they can be unticked.
                    .filter(([slug, o]) => o.count >= LISTED_FROM || chosen.includes(slug))
                    .filter(([, o]) => o.name.toLowerCase().includes(wanted))
                    .sort(([, a], [, b]) => a.name.localeCompare(b.name));
                  return (
                    <div
                      className="flex flex-col overflow-y-auto [scrollbar-width:thin] [scrollbar-color:var(--color-line)_transparent]"
                      style={{ maxHeight: Math.min(380, (box.current?.clientHeight ?? 600) - 200) }}
                    >
                      <p className="text-muted px-2 pt-1 text-xs">Order</p>
                      <div className="grid shrink-0 grid-cols-2 gap-1 px-1 pb-2">
                        {([['light', 'Light → dark'], ['dark', 'Dark → light'], ['short', 'Short → long'], ['long', 'Long → short'], ['manual', 'Mine']] as const).map(([mode, label]) => (
                          <button
                            key={mode}
                            className="chip !px-1 text-xs"
                            aria-pressed={sort === mode}
                            onClick={() => setSort(target, mode)}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <p className="text-muted px-2 text-xs">Show</p>
                      <input
                        type="search"
                        className="field my-1 shrink-0 !py-1.5"
                        placeholder="Search categories…"
                        aria-label="Search categories"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                      />
                      <button
                        role="menuitemradio"
                        aria-checked={chosen.length === 0}
                        className="hover:bg-surface flex cursor-pointer justify-between rounded px-2 py-1.5 text-left"
                        onClick={() => toggleCategory(target)}
                      >
                        <span>{chosen.length === 0 ? '✓ ' : ''}This section&apos;s own</span>
                        <span className="text-muted">{zones[target].length}</span>
                      </button>
                      {matches.map(([slug, { name, count }]) => (
                        <button
                          key={slug}
                          role="menuitemcheckbox"
                          aria-checked={ticked.includes(slug)}
                          className="hover:bg-surface flex cursor-pointer justify-between rounded px-2 py-1.5 text-left capitalize"
                          onClick={() => toggleCategory(target, slug, own)}
                        >
                          <span>
                            {ticked.includes(slug) ? '✓ ' : ''}
                            {name}
                          </span>
                          <span className="text-muted">{count}</span>
                        </button>
                      ))}
                      {matches.length === 0 && (
                        <p className="text-muted px-2 py-1">
                          {wanted ? 'No category by that name.' : `Categories show once they have ${LISTED_FROM} items.`}
                        </p>
                      )}
                      <div className="border-line mt-1 border-t pt-1">
                        {adding ? (
                          <form
                            className="flex flex-col gap-1.5 p-1"
                            onSubmit={(event) => {
                              event.preventDefault();
                              if (newName.trim()) addCategory(target);
                            }}
                          >
                            <input
                              autoFocus
                              className="field !py-1.5"
                              placeholder="Category name"
                              maxLength={40}
                              value={newName}
                              onChange={(event) => setNewName(event.target.value)}
                            />
                            {slots.length > 1 && (
                              <Select
                                className="field !py-1.5"
                                value={newSlot || slots[0]}
                                onChange={(event) => setNewSlot(event.target.value)}
                              >
                                {slots.map((slot) => (
                                  <option key={slot} value={slot}>
                                    {slot.replace('_', ' ')}
                                  </option>
                                ))}
                              </Select>
                            )}
                            {addError && <p className="error">{addError}</p>}
                            <div className="flex gap-2">
                              <button className="btn flex-1" disabled={!newName.trim()}>
                                Add
                              </button>
                              <button
                                type="button"
                                className="btn-outline"
                                onClick={() => {
                                  setAdding(false);
                                  setAddError('');
                                }}
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        ) : (
                          <button
                            className="hover:bg-surface w-full cursor-pointer rounded px-2 py-1.5 text-left"
                            onClick={() => setAdding(true)}
                          >
                            + New category
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </>
          )}

          {zone && total > ZONES[zone].capacity && (
            <div className={`card absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-3 px-3 py-1.5 text-sm ${selected ? 'max-md:hidden' : ''}`}>
              <button
                className="cursor-pointer"
                aria-label="Previous items"
                onClick={() => turnPage(zone, -1)}
              >
                ←
              </button>
              {Math.min(pages[zone] ?? 0, pageCount(zone, total) - 1) + 1} /{' '}
              {pageCount(zone, total)}
              <button
                className="cursor-pointer"
                aria-label="Next items"
                onClick={() => turnPage(zone, 1)}
              >
                →
              </button>
            </div>
          )}

          {items.length === 0 && entered && (
            <Hanger className="text-accent swing pointer-events-none absolute top-24 left-1/2 w-16 -translate-x-1/2" />
          )}

          {entered && (
            <p className="text-muted pointer-events-none absolute bottom-3 left-4 hidden text-xs md:block">
              Drag to look around · scroll or pinch to zoom · click a garment or a
              drawer · right-click to choose what shows
            </p>
          )}
        </>
      )}

      {!show2d && !entered && (
        <button
          type="button"
          onClick={() => setEntered(true)}
          className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 cursor-pointer items-center gap-4 text-xs tracking-[0.3em] whitespace-nowrap text-[#e3be88] uppercase transition-opacity hover:opacity-80"
        >
          <span className="h-px w-10 bg-[#c9a37a]/60 md:w-24" />
          Open your closet
          <span className="h-px w-10 bg-[#c9a37a]/60 md:w-24" />
        </button>
      )}

      <div className="absolute inset-x-3 top-3 z-20 flex items-center gap-2 [&_.chip:not([aria-pressed=true])]:bg-surface/70 [&_.chip]:backdrop-blur">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {!show2d && entered && (
            <>
              <button
                className="chip shrink-0"
                aria-pressed={view === 'overview'}
                onClick={() => goTo('overview')}
              >
                <span className="max-md:hidden">Whole </span>Room
              </button>
              <Select
                className="field min-w-0 flex-1 !py-1.5 md:w-72 md:flex-none"
                aria-label="Go to a category"
                value=""
                onChange={(event) => goToCategory(event.target.value)}
              >
                <option value="">Go to a category…</option>
                {browse.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {`${c.name} (${c.count}) · ${ZONES[c.zone].label}`}
                  </option>
                ))}
              </Select>
            </>
          )}
          {show2d && <span className="font-serif text-lg">Your closet</span>}
        </div>
        {!show2d && entered && (
          <button className="btn-outline shrink-0" onClick={closeDoors}>
            <span>
              Close<span className="max-md:hidden"> doors</span>
            </span>
          </button>
        )}
        {supported && (
          <button
            className="btn-outline shrink-0"
            onClick={() => setFlat(!flat)}
          >
            {flat ? '3D view' : 'List view'}
          </button>
        )}
      </div>
    </div>
  );
}
