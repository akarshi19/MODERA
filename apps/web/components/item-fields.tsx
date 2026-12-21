'use client';

import { useConfirm } from '@/components/confirm';
import { useState } from 'react';
import {
  AVAILABILITY,
  type Item,
  MATERIALS,
  messageOf,
  OCCASIONS,
  SEASONS,
  GARMENT_LENGTHS,
  LENGTH_LABELS,
  SIZES,
  SLOTS,
} from '@/lib/api';
import type { Catalog } from '@/lib/catalog';
import { Combo, Select } from '@/components/select';

export interface ItemDraft {
  name: string;
  categoryId: string;
  colors: string[];
  seasons: string[];
  occasions: string[];
  size: string;
  garmentLength: string;
  notes: string;
  formality: number;
  warmth: number;
  availability: string;
  wearContext: Item['wearContext'];
  wearPreference: Item['wearPreference'];
  avoidStyle: 'inner' | 'open' | 'never' | '';
  material: string;
}

export const emptyDraft: ItemDraft = {
  name: '',
  categoryId: '',
  colors: [],
  seasons: [],
  occasions: [],
  size: '',
  garmentLength: '',
  notes: '',
  formality: 3,
  warmth: 3,
  availability: 'available',
  wearContext: 'outwear',
  wearPreference: 'neutral',
  avoidStyle: '',
  material: '',
};

// Empty text boxes are sent as null, which clears the field.
export const toBody = (draft: ItemDraft) => ({
  ...draft,
  categoryId: Number(draft.categoryId),
  size: draft.size.trim() || null,
  garmentLength: draft.garmentLength || null,
  notes: draft.notes || null,
  material: draft.material.trim() || null,
  // Only an avoided item has a way of being worn.
  avoidStyle: draft.wearPreference === 'avoid' ? draft.avoidStyle || null : null,
});

function Chips({
  label,
  options,
  value,
  max = options.length,
  swatches,
  onChange,
  children,
}: {
  label: string;
  options: string[];
  value: string[];
  max?: number;
  swatches?: Record<string, string>;
  onChange: (value: string[]) => void;
  children?: React.ReactNode;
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
              {swatches?.[option] && (
                <span
                  className="border-line mr-1 inline-block h-2.5 w-2.5 rounded-full border"
                  style={{ background: swatches[option] }}
                />
              )}
              {option}
            </button>
          );
        })}
        {children}
      </div>
    </fieldset>
  );
}

// One of a small set of choices, shown as chips.
function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [T, string][];
  value: T | '';
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="text-muted mb-1 text-xs">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map(([option, text]) => (
          <button key={option} type="button" className="chip" aria-pressed={value === option} onClick={() => onChange(option)}>
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

// A small form that opens in place, for adding a category or a colour.
function Adder({
  label,
  children,
}: {
  label: string;
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return open ? (
    <div className="card mt-2 flex flex-wrap items-center gap-2 p-2">{children(() => setOpen(false))}</div>
  ) : (
    <button type="button" className="chip border-dashed" onClick={() => setOpen(true)}>
      + {label}
    </button>
  );
}

function NewCategory({ catalog, onPick }: { catalog: Catalog; onPick: (id: number) => void }) {
  const [name, setName] = useState('');
  const [slot, setSlot] = useState('top');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Adder label="New category">
      {(close) => (
        <>
          <input className="field !w-40" placeholder="Category name" aria-label="New category name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          <Select className="field !w-44" aria-label="Where it is worn" value={slot} onChange={(e) => setSlot(e.target.value)}>
            {Object.entries(SLOTS).map(([id, text]) => (
              <option key={id} value={id}>
                {text}
              </option>
            ))}
          </Select>
          <button
            type="button"
            className="btn"
            disabled={busy || !name.trim()}
            onClick={async () => {
              setBusy(true);
              setProblem('');
              try {
                onPick((await catalog.addCategory(name.trim(), slot)).id);
                setName('');
                close();
              } catch (failure) {
                setProblem(messageOf(failure));
              } finally {
                setBusy(false);
              }
            }}
          >
            Add
          </button>
          <button type="button" className="text-muted text-sm underline" onClick={close}>
            Cancel
          </button>
          {problem && <p className="error w-full">{problem}</p>}
        </>
      )}
    </Adder>
  );
}

function NewColor({ catalog, onPick }: { catalog: Catalog; onPick: (name: string) => void }) {
  const [name, setName] = useState('');
  const [hex, setHex] = useState('#3f8f8f');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Adder label="Add colour">
      {(close) => (
        <>
          <input type="color" aria-label="Colour" className="h-9 w-10 cursor-pointer rounded border-0 bg-transparent p-0" value={hex} onChange={(e) => setHex(e.target.value)} />
          <input className="field !w-36" placeholder="Colour name" aria-label="New colour name" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} />
          <button
            type="button"
            className="btn"
            disabled={busy || !name.trim()}
            onClick={async () => {
              setBusy(true);
              setProblem('');
              try {
                onPick((await catalog.addColor(name.trim().toLowerCase(), hex)).name);
                setName('');
                close();
              } catch (failure) {
                setProblem(messageOf(failure));
              } finally {
                setBusy(false);
              }
            }}
          >
            Add
          </button>
          <button type="button" className="text-muted text-sm underline" onClick={close}>
            Cancel
          </button>
          {problem && <p className="error w-full">{problem}</p>}
        </>
      )}
    </Adder>
  );
}

export function ItemFields({
  draft,
  catalog,
  onChange,
}: {
  draft: ItemDraft;
  catalog: Catalog;
  onChange: (draft: ItemDraft) => void;
}) {
  const ask = useConfirm();
  const { categories, colors } = catalog;
  const [removeProblem, setRemoveProblem] = useState('');
  const chosen = categories.find((c) => String(c.id) === draft.categoryId);
  const set = <K extends keyof ItemDraft>(key: K, value: ItemDraft[K]) =>
    onChange({ ...draft, [key]: value });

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
      <Select
        className="field"
        aria-label="Category"
        required
        value={draft.categoryId}
        onChange={(e) => {
          const slot = categories.find((c) => String(c.id) === e.target.value)?.slot ?? '';
          const fits = GARMENT_LENGTHS[slot]?.some((l) => l === draft.garmentLength);
          onChange({ ...draft, categoryId: e.target.value, garmentLength: fits ? draft.garmentLength : '' });
        }}
      >
        <option value="">Choose a category…</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>
      {GARMENT_LENGTHS[chosen?.slot ?? ''] && (
        <fieldset>
          <legend className="text-muted mb-1 text-xs">
            Length. Your 3D closet hangs it to this length.
          </legend>
          <div className="flex flex-wrap gap-2">
            {GARMENT_LENGTHS[chosen!.slot]!.map((length) => (
              <button
                key={length}
                type="button"
                className="chip"
                aria-pressed={draft.garmentLength === length}
                onClick={() => set('garmentLength', draft.garmentLength === length ? '' : length)}
              >
                {LENGTH_LABELS[length]}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="-mt-1 flex flex-wrap items-center gap-2">
        <NewCategory catalog={catalog} onPick={(id) => set('categoryId', String(id))} />
        {chosen?.custom && (
          <button
            type="button"
            className="text-muted text-xs underline"
            onClick={async () => {
              const yes = await ask({
                title: 'Remove category?',
                message: `"${chosen.name}" will no longer be offered for your items.`,
                action: 'Remove',
              });
              if (!yes) return;
              setRemoveProblem('');
              try {
                await catalog.removeCategory(chosen.id);
                set('categoryId', '');
              } catch (failure) {
                setRemoveProblem(messageOf(failure));
              }
            }}
          >
            Remove &ldquo;{chosen.name}&rdquo;
          </button>
        )}
      </div>
      {removeProblem && <p className="error">{removeProblem}</p>}
      <Chips
        label="Colours (up to 3)"
        options={Object.keys(colors)}
        value={draft.colors}
        max={3}
        swatches={colors}
        onChange={(v) => set('colors', v)}
      >
        <NewColor
          catalog={catalog}
          onPick={(name) => draft.colors.length < 3 && set('colors', [...draft.colors, name])}
        />
      </Chips>
      {catalog.custom.length > 0 && (
        <p className="text-muted -mt-1 text-xs">
          Your colours:{' '}
          {catalog.custom.map((c) => (
            <button
              key={c.id}
              type="button"
              className="mr-2 underline"
              title="Remove this colour"
              onClick={async () => {
                const yes = await ask({
                  title: 'Remove colour?',
                  message: `"${c.name}" will no longer be offered as a colour.`,
                  action: 'Remove',
                });
                if (!yes) return;
                setRemoveProblem('');
                try {
                  await catalog.removeColor(c);
                  set('colors', draft.colors.filter((name) => name !== c.name));
                } catch (failure) {
                  setRemoveProblem(messageOf(failure));
                }
              }}
            >
              {c.name} ×
            </button>
          ))}
        </p>
      )}
      <Choice
        label="Where is it worn?"
        options={[
          ['homewear', 'Homewear'],
          ['outwear', 'Outerwear'],
        ]}
        value={draft.wearContext}
        onChange={(v) => set('wearContext', v)}
      />
      <Choice
        label="How do you feel about wearing it?"
        options={[
          ['love', 'Love to wear'],
          ['neutral', 'No preference'],
          ['avoid', 'Avoid wearing'],
        ]}
        value={draft.wearPreference}
        onChange={(v) => onChange({ ...draft, wearPreference: v, avoidStyle: v === 'avoid' ? draft.avoidStyle : '' })}
      />
      {draft.wearPreference === 'avoid' && (
        <Choice
          label="If you avoid it, how would you still wear it?"
          options={[
            ['inner', 'As an inner layer'],
            ['open', 'Open, like an open jacket'],
            ['never', 'Not at all'],
          ]}
          value={draft.avoidStyle}
          onChange={(v) => set('avoidStyle', v)}
        />
      )}
      <div>
        <Combo
          className="field"
          placeholder="Material (cotton, silk, wool…)"
          aria-label="Material"
          maxLength={40}
          value={draft.material}
          onChange={(v) => set('material', v)}
          options={[...MATERIALS].sort((a, b) => a.localeCompare(b))}
        />
      </div>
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
        <Combo
          className="field"
          placeholder="Size (e.g. M, 32, UK 8)"
          aria-label="Size"
          maxLength={20}
          value={draft.size}
          onChange={(v) => set('size', v)}
          options={SIZES}
        />
        <Select
          className="field capitalize"
          aria-label="Availability"
          value={draft.availability}
          onChange={(e) => set('availability', e.target.value)}
        >
          {AVAILABILITY.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </Select>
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
