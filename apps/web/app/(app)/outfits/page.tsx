'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { order, ScoreRing, Skeletons, useToast } from '@/components/motion';
import { Hanger, ItemImage } from '@/components/ui';
import { api, messageOf, OCCASIONS, type OutfitItem, SEASONS } from '@/lib/api';

interface Suggestion {
  items: OutfitItem[];
  score: number;
  reasons: string[];
}
interface Saved {
  id: string;
  occasion: string | null;
  reaction: number | null;
  items: OutfitItem[];
}

function Pieces({ items }: { items: OutfitItem[] }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {items.map((item) => (
        <Link
          key={item.itemId}
          href={`/wardrobe/${item.itemId}`}
          title={item.name}
          className="zoom"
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
  );
}

export default function Outfits() {
  const [occasion, setOccasion] = useState('casual');
  const [season, setSeason] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>();
  const [warnings, setWarnings] = useState<string[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  // What the user has already done with each suggestion, by position.
  const [done, setDone] = useState<Record<number, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const fail = (failure: unknown) => setError(messageOf(failure));
  const loadSaved = () => api<Saved[]>('/outfits').then(setSaved).catch(fail);
  useEffect(() => {
    loadSaved();
  }, []);

  async function generate() {
    setError('');
    setBusy(true);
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

  async function keep(
    index: number,
    suggestion: Suggestion,
    reaction?: 1 | -1,
  ) {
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
    <>
      <h1 className="title">Outfits for You</h1>
      <div className="mt-4 flex flex-wrap gap-2">
        <select
          className="field w-auto capitalize"
          aria-label="Occasion"
          value={occasion}
          onChange={(e) => setOccasion(e.target.value)}
        >
          {OCCASIONS.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <select
          className="field w-auto capitalize"
          aria-label="Season"
          value={season}
          onChange={(e) => setSeason(e.target.value)}
        >
          <option value="">Any season</option>
          {SEASONS.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button className="btn" onClick={generate} disabled={busy}>
          {busy ? <span className="spinner" /> : '✦'}
          {busy ? 'Styling…' : 'Generate'}
        </button>
      </div>
      {error && <p className="error mt-3">{error}</p>}
      {warnings.map((warning) => (
        <p key={warning} className="text-muted mt-3 text-sm">
          {warning}
        </p>
      ))}
      {suggestions?.length === 0 && !warnings.length && (
        <p className="text-muted mt-3 text-sm">
          No new combinations for this choice.
        </p>
      )}

      <ul className="mt-5 grid gap-4 md:grid-cols-2">
        {busy && <Skeletons count={2} className="h-64" />}
        {suggestions?.map((suggestion, index) => (
          <li
            key={suggestion.items.map((i) => i.itemId).join()}
            className="card lift rise p-4"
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
              <div className="mt-3 flex gap-2">
                <button
                  className="btn"
                  onClick={() => keep(index, suggestion, 1)}
                >
                  ♥ Like and save
                </button>
                <button
                  className="btn-outline"
                  onClick={() => keep(index, suggestion)}
                >
                  Save
                </button>
                <button
                  className="btn-outline"
                  onClick={() => keep(index, suggestion, -1)}
                >
                  Not for me
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <h2 className="mt-10 font-serif text-2xl">Saved outfits</h2>
      {saved.length === 0 && (
        <div className="mt-6 flex flex-col items-center gap-2">
          <Hanger className="text-accent swing w-16" />
          <p className="text-muted text-sm">Nothing saved yet.</p>
        </div>
      )}
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {saved.map((outfit) => (
          <li key={outfit.id} className="card lift rise p-4">
            <Pieces items={outfit.items} />
            <div className="mt-3 flex items-center gap-2 text-sm">
              <span className="text-muted mr-auto capitalize">
                {outfit.occasion}
              </span>
              <button
                className="chip"
                aria-pressed={outfit.reaction === 1}
                onClick={() =>
                  change(`/outfits/${outfit.id}/feedback`, 'PUT', {
                    reaction: 1,
                  })
                }
              >
                Like
              </button>
              <button
                className="chip"
                aria-pressed={outfit.reaction === -1}
                onClick={() =>
                  change(`/outfits/${outfit.id}/feedback`, 'PUT', {
                    reaction: -1,
                  })
                }
              >
                Dislike
              </button>
              <button
                className="chip"
                onClick={() => change(`/outfits/${outfit.id}`, 'DELETE')}
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
