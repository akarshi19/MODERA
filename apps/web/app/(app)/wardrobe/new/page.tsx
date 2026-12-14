'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { emptyDraft, ItemFields, toBody } from '@/components/item-fields';
import { Icon, useToast } from '@/components/motion';
import { api, type Category, type Item, messageOf } from '@/lib/api';

export default function AddItem() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [draft, setDraft] = useState(emptyDraft);
  const [photo, setPhoto] = useState<File>();
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  // Set once the item exists, so retrying a failed upload adds no duplicate.
  const [createdId, setCreatedId] = useState('');

  useEffect(() => {
    api<Category[]>('/categories')
      .then(setCategories)
      .catch((failure) => setError(messageOf(failure)));
  }, []);

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      let id = createdId;
      const body = toBody(draft);
      if (id) {
        await api(`/wardrobe/items/${id}`, { method: 'PATCH', body });
      } else {
        id = (await api<Item>('/wardrobe/items', { method: 'POST', body })).id;
        setCreatedId(id);
      }
      if (photo) {
        const form = new FormData();
        form.set('photo', photo);
        await api(`/wardrobe/items/${id}/image`, { method: 'PUT', body: form });
      }
      toast(`${draft.name} added`);
      router.push('/wardrobe');
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="title">Add item</h1>
      <form onSubmit={save} className="mt-5 grid gap-6 md:grid-cols-2">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            setPhoto(e.dataTransfer.files[0]);
          }}
          className={`bg-surface hover:border-accent flex aspect-[4/5] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed text-center transition ${dragging ? 'border-accent bg-soft scale-[1.02]' : 'border-line'}`}
        >
          {photo && preview ? (
            <img
              src={preview}
              alt="Chosen photo"
              className="fade h-full w-full object-contain"
            />
          ) : (
            <>
              <Icon
                name="upload"
                className={`text-accent h-10 w-10 ${dragging ? 'animate-bounce' : ''}`}
              />
              <span className="mt-2 text-sm">
                Drag a photo here, or click to browse
              </span>
              <span className="text-muted mt-1 text-xs">
                JPEG, PNG or WebP, up to 10 MB
              </span>
            </>
          )}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => setPhoto(e.target.files?.[0])}
          />
        </label>
        <div>
          <ItemFields
            draft={draft}
            categories={categories}
            onChange={setDraft}
          />
          {error && <p className="error mt-3">{error}</p>}
          <button className="btn mt-4 w-full" disabled={busy}>
            {busy && <span className="spinner" />}
            {busy ? 'Saving…' : 'Save item'}
          </button>
        </div>
      </form>
    </>
  );
}
