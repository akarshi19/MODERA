'use client';

import {
  AVAILABILITY,
  type Category,
  COLORS,
  OCCASIONS,
  SEASONS,
} from '@/lib/api';

export interface ItemDraft {
  name: string;
  categoryId: string;
  colors: string[];
  seasons: string[];
  occasions: string[];
  pattern: string;
  brand: string;
  notes: string;
  purchasePrice: string;
  formality: number;
  warmth: number;
  availability: string;
}

export const emptyDraft: ItemDraft = {
  name: '',
  categoryId: '',
  colors: [],
  seasons: [],
  occasions: [],
  pattern: '',
  brand: '',
  notes: '',
  purchasePrice: '',
  formality: 3,
  warmth: 3,
  availability: 'available',
};

// Empty text boxes are sent as null, which clears the field.
export const toBody = (draft: ItemDraft) => ({
  ...draft,
  categoryId: Number(draft.categoryId),
  pattern: draft.pattern || null,
  brand: draft.brand || null,
  notes: draft.notes || null,
  purchasePrice: draft.purchasePrice || null,
});

function Chips({
  label,
  options,
  value,
  max = options.length,
  onChange,
}: {
  label: string;
  options: string[];
  value: string[];
  max?: number;
  onChange: (value: string[]) => void;
}) {
  return (
    <fieldset>
      <legend className="text-muted mb-1 text-xs">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const on = value.includes(option);
          return (
            <button
              key={option}
              type="button"
              className="chip"
              aria-pressed={on}
              disabled={!on && value.length >= max}
              onClick={() =>
                onChange(
                  on ? value.filter((v) => v !== option) : [...value, option],
                )
              }
            >
              {COLORS[option] && (
                <span
                  className="border-line mr-1 inline-block h-2.5 w-2.5 rounded-full border"
                  style={{ background: COLORS[option] }}
                />
              )}
              {option}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function ItemFields({
  draft,
  categories,
  onChange,
}: {
  draft: ItemDraft;
  categories: Category[];
  onChange: (draft: ItemDraft) => void;
}) {
  const set = <K extends keyof ItemDraft>(key: K, value: ItemDraft[K]) =>
    onChange({ ...draft, [key]: value });
  const text = (key: 'pattern' | 'brand' | 'purchasePrice', label: string) => (
    <input
      className="field"
      placeholder={label}
      aria-label={label}
      value={draft[key]}
      onChange={(e) => set(key, e.target.value)}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      <input
        className="field"
        placeholder="Name"
        aria-label="Name"
        required
        maxLength={120}
        value={draft.name}
        onChange={(e) => set('name', e.target.value)}
      />
      <select
        className="field"
        aria-label="Category"
        required
        value={draft.categoryId}
        onChange={(e) => set('categoryId', e.target.value)}
      >
        <option value="">Choose a category…</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <Chips
        label="Colours (up to 3)"
        options={Object.keys(COLORS)}
        value={draft.colors}
        max={3}
        onChange={(v) => set('colors', v)}
      />
      <Chips
        label="Seasons"
        options={SEASONS}
        value={draft.seasons}
        onChange={(v) => set('seasons', v)}
      />
      <Chips
        label="Occasions"
        options={OCCASIONS}
        value={draft.occasions}
        onChange={(v) => set('occasions', v)}
      />
      <div className="grid grid-cols-2 gap-3">
        {(['formality', 'warmth'] as const).map((key) => (
          <label key={key} className="text-muted text-xs capitalize">
            {key}: {draft[key]} / 5
            <input
              type="range"
              min={1}
              max={5}
              className="accent-accent w-full"
              value={draft[key]}
              onChange={(e) => set(key, Number(e.target.value))}
            />
          </label>
        ))}
        {text('pattern', 'Pattern')}
        {text('brand', 'Brand')}
        {text('purchasePrice', 'Price (e.g. 1499)')}
        <select
          className="field capitalize"
          aria-label="Availability"
          value={draft.availability}
          onChange={(e) => set('availability', e.target.value)}
        >
          {AVAILABILITY.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </div>
      <textarea
        className="field"
        placeholder="Notes"
        aria-label="Notes"
        rows={2}
        maxLength={1000}
        value={draft.notes}
        onChange={(e) => set('notes', e.target.value)}
      />
    </div>
  );
}
