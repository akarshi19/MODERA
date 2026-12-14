'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { type ItemDraft, ItemFields, toBody } from '@/components/item-fields';
import { Skeletons, useToast } from '@/components/motion';
import { ItemImage } from '@/components/ui';
import { api, type Category, COLORS, type Item, messageOf } from '@/lib/api';

const toDraft = (item: Item): ItemDraft => ({
  name: item.name,
  categoryId: String(item.category.id),
  colors: item.colors,
  seasons: item.seasons,
  occasions: item.occasions,
  pattern: item.pattern ?? '',
  brand: item.brand ?? '',
  notes: item.notes ?? '',
  purchasePrice: item.purchasePrice ?? '',
  formality: item.formality,
  warmth: item.warmth,
  availability: item.availability,
});

export default function ItemDetails() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [item, setItem] = useState<Item>();
  const [draft, setDraft] = useState<ItemDraft>();
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState('');
  const toast = useToast();
  const url = `/wardrobe/items/${id}`;

  const fail = (failure: unknown) => setError(messageOf(failure));
  const reload = () => api<Item>(url).then(setItem).catch(fail);

  useEffect(() => {
    reload();
    api<Category[]>('/categories').then(setCategories).catch(fail);
  }, [id]);

  if (!item) {
    if (error) return <p className="error">{error}</p>;
    return (
      <div className="grid gap-6 md:grid-cols-2">
        <Skeletons count={2} className="aspect-[4/5]" />
      </div>
    );
  }

  async function run(done: string, action: () => Promise<unknown>) {
    setError('');
    try {
      await action();
      await reload();
      toast(done);
    } catch (failure) {
      fail(failure);
    }
  }

  const save = (event: FormEvent) => {
    event.preventDefault();
    run('Changes saved', async () => {
      await api(url, { method: 'PATCH', body: toBody(draft!) });
      setDraft(undefined);
    });
  };
  const upload = (file?: File) => {
    if (!file) return;
    const form = new FormData();
    form.set('photo', file);
    run('Photo updated', () =>
      api(`${url}/image`, { method: 'PUT', body: form }),
    );
  };
  const remove = async () => {
    if (!confirm(`Delete "${item.name}"? You can restore it later.`)) return;
    try {
      await api(url, { method: 'DELETE' });
      toast(`${item.name} deleted`);
      router.push('/wardrobe');
    } catch (failure) {
      fail(failure);
    }
  };
  // The date where the user is, as YYYY-MM-DD.
  const today = new Date().toLocaleDateString('en-CA');

  const details: [string, string | null][] = [
    ['Category', item.category.name],
    ['Pattern', item.pattern],
    ['Brand', item.brand],
    ['Formality', `${item.formality} / 5`],
    ['Warmth', `${item.warmth} / 5`],
    ['Seasons', item.seasons.join(', ')],
    ['Occasions', item.occasions.join(', ')],
    ['Availability', item.availability],
    ['Price', item.purchasePrice && `₹${item.purchasePrice}`],
    ['Worn', `${item.wearCount} times`],
    ['Last worn', item.lastWornOn],
    ['Notes', item.notes],
  ];

  return (
    <>
      <Link href="/wardrobe" className="text-muted text-sm">
        ← My Wardrobe
      </Link>
      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div>
          <ItemImage
            id={id}
            name={item.name}
            hasImage={item.hasImage}
            size="display"
            version={item.updatedAt}
          />
          <label className="btn-outline mt-2 w-full">
            {item.hasImage ? 'Change photo' : 'Add photo'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => upload(e.target.files?.[0])}
            />
          </label>
        </div>

        <div>
          {error && <p className="error mb-3">{error}</p>}
          {draft ? (
            <form onSubmit={save}>
              <ItemFields
                draft={draft}
                categories={categories}
                onChange={setDraft}
              />
              <div className="mt-4 flex gap-2">
                <button className="btn">Save</button>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setDraft(undefined)}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              <h1 className="title">{item.name}</h1>
              <div className="mt-2 flex gap-1.5">
                {item.colors.map((color) => (
                  <span
                    key={color}
                    title={color}
                    className="border-line h-5 w-5 rounded-full border"
                    style={{ background: COLORS[color] }}
                  />
                ))}
              </div>
              <dl className="mt-4 text-sm">
                {details.map(
                  ([label, value]) =>
                    value && (
                      <div
                        key={label}
                        className="border-line flex justify-between gap-4 border-b py-2"
                      >
                        <dt className="text-muted">{label}</dt>
                        <dd className="text-right capitalize">{value}</dd>
                      </div>
                    ),
                )}
              </dl>
              <div className="mt-4 flex flex-wrap gap-2">
                <button className="btn" onClick={() => setDraft(toDraft(item))}>
                  Edit
                </button>
                <button
                  className="btn-outline"
                  onClick={() =>
                    run(
                      item.lastWornOn === today ? 'Removed' : 'Marked as worn',
                      () =>
                        api(`${url}/wears/${today}`, {
                          method: item.lastWornOn === today ? 'DELETE' : 'PUT',
                        }),
                    )
                  }
                >
                  {item.lastWornOn === today ? 'Undo worn today' : 'Wore today'}
                </button>
                <button className="btn-outline" onClick={remove}>
                  Delete
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
