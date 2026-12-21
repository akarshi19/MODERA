'use client';

import { useConfirm } from '@/components/confirm';
import { useCallback, useEffect, useState } from 'react';
import { ItemImage } from '@/components/ui';
import { api, type Item, type ItemPhoto, messageOf, photoUrl } from '@/lib/api';
import { checkFile } from './cutout-client';
import { ClosetDisplayModal } from './closet-display-modal';
import { Modal } from './modal';

// The picture's own backdrop in the closet: dark walnut, like the room.
export const WALNUT: React.CSSProperties = {
  background: 'radial-gradient(circle at 50% 30%, #6b4a33, #2e1c12)',
};

// An item's pictures beyond the product photo: how it looks on the owner, and
// the one chosen for the 3D closet. Each is separate and can change alone.
export function ItemPhotos({ item, onChanged }: { item: Item; onChanged?: () => void }) {
  const ask = useConfirm();
  const [photos, setPhotos] = useState<ItemPhoto[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<ItemPhoto>();
  const [changing, setChanging] = useState(false);
  const url = `/wardrobe/items/${item.id}/photos`;

  const load = useCallback(() => {
    api<ItemPhoto[]>(url)
      .then(setPhotos)
      .catch((failure) => setError(messageOf(failure)));
  }, [url]);
  useEffect(load, [load]);

  const wearing = photos.filter((p) => p.kind === 'wearing');
  const display = photos.find((p) => p.kind === 'closet_display');

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError('');
    try {
      for (const file of [...files]) {
        const issue = checkFile(file);
        if (issue) throw new Error(`${file.name}: ${issue}`);
        const form = new FormData();
        form.set('photo', file);
        await api(url, { method: 'POST', body: form });
      }
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
      load();
    }
  }

  async function remove(photo: ItemPhoto) {
    const yes = await ask(
      photo.kind === 'closet_display'
        ? {
            title: 'Remove closet picture?',
            message: 'Your 3D closet goes back to showing the product photo.',
            action: 'Remove',
          }
        : {
            title: 'Delete photo?',
            message: 'This photo of you wearing it is removed for good.',
            action: 'Delete',
          },
    );
    if (!yes) return;
    setError('');
    try {
      await api(`${url}/${photo.id}`, { method: 'DELETE' });
      setViewing(undefined);
      load();
      onChanged?.();
    } catch (failure) {
      setError(messageOf(failure));
    }
  }

  return (
    <section className="mt-8">
      {error && <p className="error mb-3">{error}</p>}
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="font-serif text-xl">How it looks on me</h2>
          <p className="text-muted mt-1 text-xs">
            Private to you. These photos stay in your account, are never drawn
            in your closet, and are never sent to ChatGPT or any other service.
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {wearing.map((photo) => (
              <button
                key={photo.id}
                type="button"
                className="bg-soft aspect-[3/4] cursor-pointer overflow-hidden rounded-lg"
                onClick={() => setViewing(photo)}
                aria-label={photo.note || 'View wearing photo'}
              >
                <img src={photoUrl(item.id, photo.id)} alt={photo.note || 'Wearing photo'} className="h-full w-full object-cover" />
              </button>
            ))}
            {wearing.length < 8 && (
              <label className="border-line hover:border-accent text-muted flex aspect-[3/4] cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-2 text-center text-xs transition">
                {busy ? <span className="spinner" /> : <span className="text-accent text-2xl">+</span>}
                {busy ? 'Saving…' : 'Add a photo'}
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={busy}
                  onChange={(event) => {
                    add(event.target.files);
                    event.target.value = '';
                  }}
                />
              </label>
            )}
          </div>
        </div>

        <div>
          <h2 className="font-serif text-xl">3D closet display</h2>
          <p className="text-muted mt-1 text-xs">
            {display
              ? 'Your chosen picture hangs in the closet. Your product photo is unchanged.'
              : 'The cleaned product photo is used. Choose another picture if it looks wrong in the closet.'}
          </p>
          <div className="mt-3 flex items-center gap-3">
            <div className="flex aspect-[4/5] w-32 items-center justify-center overflow-hidden rounded-lg p-2" style={WALNUT}>
              {display ? (
                <img src={photoUrl(item.id, display.id)} alt="Closet display" className="max-h-full max-w-full object-contain" />
              ) : (
                <ItemImage id={item.id} name={item.name} hasImage={item.hasImage} version={item.updatedAt} />
              )}
            </div>
            <div className="flex flex-col gap-2">
              <button type="button" className="btn-outline" onClick={() => setChanging(true)}>
                Change image
              </button>
              {display && (
                <button type="button" className="text-muted text-sm underline" onClick={() => remove(display)}>
                  Reset to product image
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {viewing && (
        <Modal title="How it looks on me" onClose={() => setViewing(undefined)} wide>
          <div className="bg-soft flex max-h-[65dvh] justify-center overflow-hidden rounded-lg">
            <img src={photoUrl(item.id, viewing.id, 'display')} alt={viewing.note || 'Wearing photo'} className="max-h-[65dvh] max-w-full object-contain" />
          </div>
          {viewing.note && <p className="mt-3 text-sm">{viewing.note}</p>}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <a className="btn-outline" href={photoUrl(item.id, viewing.id, 'original')} target="_blank" rel="noreferrer">
              View original
            </a>
            <button type="button" className="btn-outline" onClick={() => remove(viewing)}>
              Delete this photo
            </button>
          </div>
        </Modal>
      )}
      {changing && (
        <ClosetDisplayModal
          item={item}
          wearing={wearing}
          onClose={() => setChanging(false)}
          onSaved={() => {
            setChanging(false);
            load();
            onChanged?.();
          }}
        />
      )}
    </section>
  );
}
