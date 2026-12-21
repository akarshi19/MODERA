'use client';

import { useConfirm } from '@/components/confirm';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Icon, order, ScoreRing, Skeletons, useToast } from '@/components/motion';
import { Hanger, ItemImage } from '@/components/ui';
import {
  api,
  imageUrl,
  messageOf,
  OCCASIONS,
  type OutfitItem,
  SEASONS,
  type StylistRating,
  type Taste,
} from '@/lib/api';
import type { ClosetItem } from '@/lib/closet-layout';
import { Select } from '@/components/select';
import { OutfitsArt } from '@/components/outfits-art';

interface Suggestion {
  items: OutfitItem[];
  score: number;
  reasons: string[];
}
interface Saved {
  id: string;
  occasion: string | null;
  reaction: number | null;
  stylist: { score: number; verdict: string } | null;
  items: OutfitItem[];
}

type Tab = 'create' | 'ai' | 'saved';

// The categories to choose from. Jewellery and accessories share one tile.
const GROUPS: { id: string; label: string; icon: string; slots: string[] }[] = [
  { id: 'top', label: 'Tops', icon: 'tops', slots: ['top'] },
  { id: 'bottom', label: 'Bottoms', icon: 'bottoms', slots: ['bottom'] },
  { id: 'one_piece', label: 'Dresses', icon: 'dresses', slots: ['one_piece'] },
  { id: 'outerwear', label: 'Outerwear', icon: 'outerwear', slots: ['outerwear'] },
  { id: 'footwear', label: 'Footwear', icon: 'footwear', slots: ['footwear'] },
  { id: 'bag', label: 'Bags', icon: 'bags', slots: ['bag'] },
  { id: 'accessory', label: 'Accessories', icon: 'accessory', slots: ['jewellery', 'accessory'] },
];

const SLOT_NAME: Record<string, string> = {
  top: 'Top',
  bottom: 'Bottom',
  one_piece: 'Dress',
  outerwear: 'Outerwear',
  footwear: 'Footwear',
  bag: 'Bag',
  jewellery: 'Jewellery',
  accessory: 'Accessory',
};
const SLOT_ORDER = ['outerwear', 'top', 'one_piece', 'bottom', 'footwear', 'bag', 'jewellery', 'accessory'];

function Pieces({ items }: { items: OutfitItem[] }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {items.map((item) => (
        <Link key={item.itemId} href={`/wardrobe/${item.itemId}`} title={item.name} className="zoom">
          <ItemImage id={item.itemId} name={item.name} hasImage={item.hasImage} />
          <p className="text-muted mt-1 truncate text-xs">{item.name}</p>
        </Link>
      ))}
    </div>
  );
}

// The chosen pieces laid out as one look, inside an arch.
function Preview({ chosen }: { chosen: ClosetItem[] }) {
  const has = (slot: string) => chosen.find((item) => item.slot === slot);
  const body = [has('outerwear') ?? has('top') ?? has('one_piece'), has('bottom')].filter(Boolean) as ClosetItem[];
  const feet = has('footwear');
  const bag = has('bag');
  const picture = (item: ClosetItem, className: string) =>
    item.hasImage ? (
      <img
        key={item.id}
        src={imageUrl(item.id, 'thumbnail', item.version)}
        alt={item.name}
        className={`object-contain ${className}`}
      />
    ) : (
      <Hanger key={item.id} className={`text-muted ${className}`} />
    );
  return (
    <div className="arch relative flex aspect-[2/3.1] flex-col items-center justify-center gap-0.5 overflow-hidden rounded-t-[999px] rounded-b-3xl px-5 pt-14 pb-12">
      {chosen.length === 0 && (
        <p className="text-muted px-3 text-center text-sm">Pick pieces on the left to see your look here.</p>
      )}
      {body.map((item) => picture(item, body.length === 2 ? 'h-[38%] max-w-[78%]' : 'h-[64%] max-w-[78%]'))}
      {feet && picture(feet, 'h-[15%] max-w-[55%] self-start ml-[6%]')}
      {bag && <div className="absolute right-[9%] bottom-[21%] h-[27%] w-[38%]">{picture(bag, 'h-full w-full')}</div>}
      {/* The little stage the look stands on */}
      <div className="arch-stage absolute inset-x-[6%] bottom-3 h-[11%] rounded-[50%]" />
    </div>
  );
}

const TIPS = [
  'Start with the piece you most want to wear, then build around it.',
  'Keep to two or three colours, and let one piece stand out.',
  'Match the occasion: the stylist scores formality too.',
];

// Put an outfit together from your own wardrobe, ask the stylist what it
// thinks, and tell it whether you like it. Your answers teach the stylist.
function CreateOutfit({
  onSaved,
  occasion,
  season,
}: {
  onSaved: () => void;
  occasion: string;
  season: string;
}) {
  const [closet, setCloset] = useState<ClosetItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [group, setGroup] = useState('top');
  const [color, setColor] = useState('');
  const [material, setMaterial] = useState('');
  const [forOccasion, setForOccasion] = useState('');
  const [tips, setTips] = useState(false);
  const [rating, setRating] = useState<StylistRating>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const toast = useToast();

  useEffect(() => {
    api<{ items: ClosetItem[] }>('/closet')
      .then((r) => setCloset(r.items))
      .catch((failure) => setError(messageOf(failure)))
      .finally(() => setLoaded(true));
  }, []);
  // A rating is for one occasion and season.
  useEffect(() => setRating(undefined), [occasion, season]);

  const current = GROUPS.find((g) => g.id === group)!;
  const inGroup = closet.filter((item) => current.slots.includes(item.slot));
  const unique = (values: (string | null | undefined)[]) =>
    [...new Set(values.filter((v): v is string => !!v))].sort();
  const colours = useMemo(() => unique(inGroup.map((i) => i.color)), [inGroup]);
  const materials = useMemo(() => unique(inGroup.map((i) => i.material?.toLowerCase())), [inGroup]);
  const occasions = useMemo(() => unique(inGroup.flatMap((i) => i.occasions ?? [])), [inGroup]);
  const shown = inGroup.filter(
    (item) =>
      (!color || item.color === color) &&
      (!material || item.material?.toLowerCase() === material) &&
      (!forOccasion || item.occasions?.includes(forOccasion)),
  );
  const chosen = SLOT_ORDER.flatMap((slot) =>
    picked.map((id) => closet.find((item) => item.id === id)).filter((item): item is ClosetItem => item?.slot === slot),
  );

  function change(next: string[]) {
    setPicked(next);
    setRating(undefined);
    setSaved('');
  }
  function toggle(item: ClosetItem) {
    if (picked.includes(item.id)) return change(picked.filter((x) => x !== item.id));
    // One piece to a place: a second top replaces the first.
    const same = picked.filter((id) => closet.find((c) => c.id === id)?.slot === item.slot);
    const single = ['top', 'bottom', 'one_piece', 'footwear', 'bag', 'outerwear'].includes(item.slot);
    const rest = single ? picked.filter((id) => !same.includes(id)) : picked;
    if (rest.length >= 8) return;
    change([...rest, item.id]);
  }
  async function heart(item: ClosetItem) {
    const isFavorite = !item.isFavorite;
    setCloset((all) => all.map((c) => (c.id === item.id ? { ...c, isFavorite } : c)));
    try {
      await api(`/wardrobe/items/${item.id}`, { method: 'PATCH', body: { isFavorite } });
    } catch (failure) {
      setCloset((all) => all.map((c) => (c.id === item.id ? { ...c, isFavorite: !isFavorite } : c)));
      setError(messageOf(failure));
    }
  }

  async function ask() {
    setBusy(true);
    setError('');
    try {
      setRating(
        await api<StylistRating>('/outfits/rate', {
          method: 'POST',
          body: { itemIds: picked, occasion, season: season || undefined },
        }),
      );
    } catch (failure) {
      setError(messageOf(failure));
    }
    setBusy(false);
  }

  async function keep(reaction?: 1 | -1) {
    try {
      await api('/outfits', {
        method: 'POST',
        body: { itemIds: picked, occasion, reaction, isSaved: reaction !== -1 },
      });
      setSaved(
        reaction === -1
          ? 'Noted. I will remember you did not like this.'
          : reaction === 1
            ? 'Saved. I will remember you like this.'
            : 'Saved.',
      );
      toast(reaction === -1 ? 'Noted' : 'Outfit saved');
      onSaved();
    } catch (failure) {
      setError(messageOf(failure));
    }
  }

  const filter = (value: string, set: (v: string) => void, all: string, options: string[]) =>
    options.length > 1 && (
      <Select className="w-auto panel-select capitalize" aria-label={all} value={value} onChange={(e) => set(e.target.value)}>
        <option value="">{all}</option>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </Select>
    );

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_31rem]">
      <section className="panel p-4 md:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-3xl">Create your own outfit</h2>
            <p className="text-muted mt-1 text-sm">
              Choose the pieces, and the stylist will rate the look and tell you what to change.
            </p>
          </div>
          <button type="button" className="panel-pill hidden shrink-0 cursor-pointer items-center gap-2 sm:inline-flex" onClick={() => setTips(!tips)} aria-pressed={tips}>
            <Icon name="bulb" /> Style Tips
          </button>
        </div>
        {tips && (
          <ul className="rise bg-soft/70 text-muted mt-3 list-disc rounded-xl py-3 pr-4 pl-8 text-sm">
            {TIPS.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        )}

        <div className="-mx-1 mt-5 flex gap-2.5 overflow-x-auto px-1 pt-1 pb-2 [scrollbar-width:none]">
          {GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={group === g.id}
              onClick={() => {
                setGroup(g.id);
                setColor('');
                setMaterial('');
                setForOccasion('');
              }}
              className="panel-tile aria-pressed:border-button aria-pressed:bg-button aria-pressed:text-button-ink flex h-[4.5rem] min-w-[4.75rem] flex-1 shrink-0 cursor-pointer flex-col items-center justify-center gap-1.5 px-2 text-xs transition aria-pressed:shadow-lg md:text-sm"
            >
              <Icon name={g.icon} className="h-6 w-6" />
              {g.label}
            </button>
          ))}
        </div>

        <div className="mt-2 flex flex-wrap gap-2">
          {filter(color, setColor, 'All Colours', colours)}
          {filter(material, setMaterial, 'All Materials', materials)}
          {filter(forOccasion, setForOccasion, 'All Occasions', occasions)}
        </div>

        {!loaded && <Skeletons count={6} className="mt-4 h-28" />}
        {loaded && shown.length === 0 && (
          <p className="text-muted mt-6 text-sm">
            {closet.length === 0 ? 'Add some items to your wardrobe first.' : `No ${current.label.toLowerCase()} to show.`}
          </p>
        )}
        <div className="mt-4 grid max-h-[30rem] grid-cols-3 gap-3 overflow-y-auto p-1 pr-2 [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin] sm:grid-cols-4 md:grid-cols-5 2xl:grid-cols-6">
          {shown.map((item) => (
            <div key={item.id} className="relative">
              <button
                type="button"
                aria-pressed={picked.includes(item.id)}
                title={item.name}
                aria-label={item.name}
                onClick={() => toggle(item)}
                className="panel-tile aria-pressed:border-button block w-full cursor-pointer p-1.5 transition hover:-translate-y-0.5 aria-pressed:shadow-lg aria-pressed:ring-1 aria-pressed:ring-[var(--button)]"
              >
                <ItemImage
                  id={item.id}
                  name={item.name}
                  hasImage={item.hasImage && !item.displayPhotoId}
                  version={item.version}
                  className="!aspect-square !bg-transparent"
                />
              </button>
              <button
                type="button"
                aria-label={`Favourite ${item.name}`}
                aria-pressed={!!item.isFavorite}
                onClick={() => heart(item)}
                className="text-ink aria-pressed:text-accent absolute top-2 left-2 z-10 cursor-pointer p-0.5 transition-transform hover:scale-110 active:scale-90"
              >
                <Icon name="heart" className="h-[1.15rem] w-[1.15rem]" filled={!!item.isFavorite} />
              </button>
              {picked.includes(item.id) && (
                <span className="bg-button text-button-ink pointer-events-none absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full text-xs">
                  ✓
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      <aside className="panel flex flex-col p-4 md:p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl">Your Outfit</h2>
          <button
            type="button"
            className="hover:text-accent flex cursor-pointer items-center gap-1.5 text-sm disabled:opacity-40"
            disabled={picked.length === 0}
            onClick={() => change([])}
          >
            <Icon name="refresh" /> Clear All
          </button>
        </div>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_9.5rem] gap-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
          <Preview chosen={chosen} />
          <ul className="flex flex-col gap-2.5 pt-2">
            {chosen.map((item) => (
              <li key={item.id} className="panel-tile flex items-center gap-2 p-1.5">
                <div className="h-11 w-11 shrink-0">
                  <ItemImage id={item.id} name={item.name} hasImage={item.hasImage && !item.displayPhotoId} version={item.version} className="!aspect-square !bg-transparent" />
                </div>
                <span className="min-w-0 flex-1 truncate text-sm">{SLOT_NAME[item.slot] ?? item.slot}</span>
                <button
                  type="button"
                  aria-label={`Remove ${item.name}`}
                  className="text-muted hover:text-ink cursor-pointer px-1.5"
                  onClick={() => change(picked.filter((id) => id !== item.id))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>

        <button type="button" className="btn-gold mt-5 w-full" disabled={picked.length === 0 || busy} onClick={ask}>
          {busy ? <span className="spinner" /> : <Icon name="sparkle" />} Get Outfit Feedback
        </button>
        {error && <p className="error mt-3">{error}</p>}

        {rating && (
          <div className="rise mt-4 flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <ScoreRing score={rating.score} />
              <p className="font-serif text-xl">{rating.verdict}</p>
            </div>
            <div className="text-sm">
              {rating.strengths.length > 0 && (
                <ul className="text-muted">
                  {rating.strengths.map((s) => (
                    <li key={s}>✓ {s}</li>
                  ))}
                </ul>
              )}
              {rating.tips.length > 0 && (
                <ul className="mt-1">
                  {rating.tips.map((tip) => (
                    <li key={tip}>→ {tip}</li>
                  ))}
                </ul>
              )}
            </div>
            {saved ? (
              <p className="text-accent text-sm">✓ {saved}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button className="btn" onClick={() => keep(1)}>♥ I like it, save</button>
                <button className="btn-outline" onClick={() => keep()}>Save</button>
                <button className="btn-outline" onClick={() => keep(-1)}>Not for me</button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}

function TastePanel({ taste }: { taste?: Taste }) {
  if (!taste) return null;
  const line = (label: string, values: string[]) =>
    values.length > 0 && (
      <p className="text-sm">
        <span className="text-muted">{label}: </span>
        <span className="capitalize">{values.join(', ')}</span>
      </p>
    );
  return (
    <section className="card mt-6 p-4 md:p-5">
      <h2 className="font-serif text-2xl">What your stylist has learned</h2>
      {taste.rated === 0 ? (
        <p className="text-muted mt-1 text-sm">
          Like or dislike a few outfits, yours or the stylist&apos;s, and your preferences will show up here.
        </p>
      ) : (
        <div className="mt-2 flex flex-col gap-1">
          <p className="text-muted text-xs">From {taste.rated} outfit{taste.rated === 1 ? '' : 's'} you rated.</p>
          {line('You tend to like', [...taste.likedColors, ...taste.likedCategories])}
          {line('You tend to avoid', [...taste.dislikedColors, ...taste.dislikedCategories])}
          {taste.likedColors.length + taste.likedCategories.length + taste.dislikedColors.length + taste.dislikedCategories.length === 0 && (
            <p className="text-muted text-sm">Not enough yet to see a pattern. Keep rating.</p>
          )}
        </div>
      )}
    </section>
  );
}

const TABS: [Tab, string, string][] = [
  ['create', 'Create Your Own Outfit', 'hanger'],
  ['ai', 'AI Outfit Suggestions', 'sparkle'],
  ['saved', 'Saved Looks', 'bookmark'],
];

export default function Outfits() {
  const ask = useConfirm();
  const [tab, setTab] = useState<Tab>('create');
  const [occasion, setOccasion] = useState('casual');
  const [season, setSeason] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>();
  const [warnings, setWarnings] = useState<string[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [taste, setTaste] = useState<Taste>();
  // What the user has already done with each suggestion, by position.
  const [done, setDone] = useState<Record<number, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const fail = (failure: unknown) => setError(messageOf(failure));
  const loadSaved = () =>
    Promise.all([api<Saved[]>('/outfits'), api<Taste>('/outfits/taste')])
      .then(([list, learned]) => {
        setSaved(list);
        setTaste(learned);
      })
      .catch(fail);
  useEffect(() => {
    loadSaved();
  }, []);

  async function generate() {
    setError('');
    setBusy(true);
    setTab('ai');
    setSuggestions(undefined);
    try {
      const result = await api<{
        outfits: Suggestion[];
        warnings: string[];
      }>('/outfits/generate', {
        method: 'POST',
        body: { occasion, season: season || undefined },
      });
      setSuggestions(result.outfits);
      setWarnings(result.warnings);
      setDone({});
    } catch (failure) {
      fail(failure);
    }
    setBusy(false);
  }

  async function keep(index: number, suggestion: Suggestion, reaction?: 1 | -1) {
    try {
      await api('/outfits', {
        method: 'POST',
        body: {
          itemIds: suggestion.items.map((i) => i.itemId),
          occasion,
          reaction,
          // A dislike is remembered but not added to the saved list.
          isSaved: reaction !== -1,
        },
      });
      setDone({
        ...done,
        [index]: reaction === -1 ? 'We will not suggest this again' : 'Saved',
      });
      toast(reaction === -1 ? 'Noted' : 'Outfit saved');
      await loadSaved();
    } catch (failure) {
      fail(failure);
    }
  }

  const change = (path: string, method: string, body?: unknown) =>
    api(path, { method, body }).then(loadSaved).catch(fail);

  return (
    <div className="relative">
      <OutfitsArt />
      <div className="relative z-10">
      <h1 className="title !text-4xl md:!text-5xl">Outfits for You</h1>
      <p className="text-muted mt-1 text-sm">
        Get outfit ideas, create your own looks, or let the stylist put them together.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Select className="w-auto panel-select capitalize" lead={<Icon name="tops" className="h-[1.15rem] w-[1.15rem] shrink-0" />} aria-label="Occasion" value={occasion} onChange={(e) => setOccasion(e.target.value)}>
          {OCCASIONS.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </Select>
        <Select className="w-auto panel-select capitalize" lead={<Icon name="planner" className="h-[1.15rem] w-[1.15rem] shrink-0" />} aria-label="Season" value={season} onChange={(e) => setSeason(e.target.value)}>
          <option value="">Any season</option>
          {SEASONS.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
        <button className="btn-gold" onClick={generate} disabled={busy}>
          {busy ? <span className="spinner" /> : <Icon name="sparkle" />}
          {busy ? 'Styling…' : 'Generate Outfits'}
        </button>
      </div>

      <div role="tablist" className="panel-tabs mt-6 mb-5 flex max-w-full gap-1 overflow-x-auto p-1.5 [scrollbar-width:none] md:inline-flex">
        {TABS.map(([id, label, icon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className="text-ink/80 aria-selected:bg-button aria-selected:text-button-ink flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-5 py-3 text-sm transition aria-selected:shadow-lg md:min-w-[13rem] md:justify-center"
          >
            <Icon name={icon} />
            {label}
          </button>
        ))}
      </div>

      {error && <p className="error mb-4">{error}</p>}

      {tab === 'create' && <CreateOutfit onSaved={loadSaved} occasion={occasion} season={season} />}

      {tab === 'ai' && (
        <>
          {warnings.map((warning) => (
            <p key={warning} className="text-muted mb-3 text-sm">
              {warning}
            </p>
          ))}
          {!busy && !suggestions && (
            <div className="mt-6 flex flex-col items-center gap-2">
              <Icon name="sparkle" className="text-accent h-10 w-10" />
              <p className="text-muted text-sm">Choose an occasion and press Generate Outfits.</p>
            </div>
          )}
          {suggestions?.length === 0 && !warnings.length && (
            <p className="text-muted text-sm">No new combinations for this choice.</p>
          )}
          <ul className="grid gap-4 md:grid-cols-2">
            {busy && <Skeletons count={2} className="h-64" />}
            {suggestions?.map((suggestion, index) => (
              <li
                key={suggestion.items.map((i) => i.itemId).join()}
                className="panel lift rise p-4"
                style={order(index * 2)}
              >
                <Pieces items={suggestion.items} />
                <div className="mt-3 flex items-center gap-3">
                  <ScoreRing score={suggestion.score} />
                  <ul className="text-muted text-xs">
                    {suggestion.reasons.map((reason) => (
                      <li key={reason}>• {reason}</li>
                    ))}
                  </ul>
                </div>
                {done[index] ? (
                  <p className="text-accent rise mt-3 text-sm">✓ {done[index]}</p>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button className="btn" onClick={() => keep(index, suggestion, 1)}>♥ Like and save</button>
                    <button className="btn-outline" onClick={() => keep(index, suggestion)}>Save</button>
                    <button className="btn-outline" onClick={() => keep(index, suggestion, -1)}>Not for me</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === 'saved' && (
        <>
          {saved.length === 0 && (
            <div className="mt-6 flex flex-col items-center gap-2">
              <Hanger className="text-accent swing w-16" />
              <p className="text-muted text-sm">Nothing saved yet.</p>
            </div>
          )}
          <ul className="grid gap-4 md:grid-cols-2">
            {saved.map((outfit) => (
              <li key={outfit.id} className="panel lift rise p-4">
                <Pieces items={outfit.items} />
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-muted mr-auto capitalize">
                    {outfit.occasion}
                    {outfit.stylist && (
                      <span className="normal-case">
                        {' · '}Stylist: {outfit.stylist.verdict} ({Math.round(outfit.stylist.score * 100)}%)
                      </span>
                    )}
                  </span>
                  <button className="chip" aria-pressed={outfit.reaction === 1} onClick={() => change(`/outfits/${outfit.id}/feedback`, 'PUT', { reaction: 1 })}>
                    Like
                  </button>
                  <button className="chip" aria-pressed={outfit.reaction === -1} onClick={() => change(`/outfits/${outfit.id}/feedback`, 'PUT', { reaction: -1 })}>
                    Dislike
                  </button>
                  <button
                    className="chip"
                    onClick={async () => {
                      const yes = await ask({
                        title: 'Remove outfit?',
                        message: 'It is taken off your saved outfits. Your clothes stay in your wardrobe.',
                        action: 'Remove',
                      });
                      if (yes) change(`/outfits/${outfit.id}`, 'DELETE');
                    }}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <TastePanel taste={taste} />
        </>
      )}
      </div>
    </div>
  );
}
