'use client';

import { useEffect, useRef, useState } from 'react';
import { api, imageUrl, type Item, messageOf } from '@/lib/api';
import { clean, type Cut, exportCutout, fromFile, isCutout, type Progress } from './cutout-client';
import { EditModal } from './edit-modal';
import { groupOf } from '@/lib/capture';
import { EnhanceModal } from './enhance-modal';
import { Modal } from './modal';

type State =
  | { name: 'loading' }
  | { name: 'offer' }
  | { name: 'cleaning'; progress?: Progress }
  | { name: 'edit'; cut: Cut }
  | { name: 'saving'; cut: Cut };

// Edit the picture of a garment that is already in the wardrobe. The saved
// original is fetched and kept as it is; what is saved is a new cut-out made
// from it, or from the one already there.
export function ItemImageEditor({
  item,
  onClose,
  onSaved,
}: {
  item: Item;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [state, setState] = useState<State>({ name: 'loading' });
  const [error, setError] = useState('');
  const [enhancing, setEnhancing] = useState(false);
  // The cut-out the garment already has, if any, so it can be touched up.
  const existing = useRef<Cut | undefined>(undefined);
  const original = useRef<Blob | undefined>(undefined);
  const abort = useRef<AbortController | undefined>(undefined);

  const fetchImage = async (size: 'original' | 'processed') => {
    const response = await fetch(imageUrl(item.id, size, item.updatedAt));
    if (!response.ok) throw new Error('The saved picture could not be loaded.');
    return response.blob();
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        original.current = await fetchImage('original');
        if (item.imageProcessed) {
          existing.current = await fromFile(await fetchImage('processed'));
        }
        if (!cancelled) setState({ name: 'offer' });
      } catch (failure) {
        if (!cancelled) setError(messageOf(failure));
      }
    })();
    return () => {
      cancelled = true;
      abort.current?.abort();
    };
  }, [item.id]);

  // Starts again from the saved original, with the whole garment to work on.
  async function cleanOriginal() {
    if (!original.current) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setError('');
    setState({ name: 'cleaning' });
    try {
      const cut = await clean(
        original.current,
        (progress) => setState({ name: 'cleaning', progress }),
        controller.signal,
      );
      setState({ name: 'edit', cut });
    } catch (failure) {
      if ((failure as Error).name === 'AbortError') return;
      setError(messageOf(failure));
      setState({ name: 'offer' });
    }
  }

  // The picture that came back from ChatGPT: used as it is when it has a clear
  // background, otherwise cleaned like any other photo.
  async function receiveEnhanced(file: File) {
    setEnhancing(false);
    setError('');
    try {
      if (await isCutout(file)) {
        setState({ name: 'edit', cut: await fromFile(file) });
      } else {
        original.current = original.current ?? file;
        setState({ name: 'cleaning' });
        const cut = await clean(file, (progress) => setState({ name: 'cleaning', progress }));
        setState({ name: 'edit', cut });
      }
    } catch (failure) {
      setError(messageOf(failure));
      setState({ name: 'offer' });
    }
  }

  async function save(cut: Cut) {
    setState({ name: 'saving', cut });
    setError('');
    try {
      const blob = await exportCutout(cut.canvas);
      const form = new FormData();
      form.set('photo', original.current!, 'original');
      form.set('processed', blob, blob.type === 'image/png' ? 'cutout.png' : 'cutout.webp');
      await api(`/wardrobe/items/${item.id}/image`, { method: 'PUT', body: form });
      onSaved();
    } catch (failure) {
      setError(
        failure instanceof TypeError
          ? 'The connection was interrupted. Try again; nothing was changed.'
          : messageOf(failure),
      );
      setState({ name: 'edit', cut });
    }
  }

  if (state.name === 'edit' || state.name === 'saving') {
    const { cut } = state;
    return (
      <>
        <EditModal
          cut={cut}
          onClose={onClose}
          onDone={() => save(cut)}
          doneLabel="Save to wardrobe"
          busy={state.name === 'saving'}
          extra={
            <button type="button" className="chip" onClick={cleanOriginal}>
              Redo from original
            </button>
          }
        />
        {error && (
          <p className="error fixed bottom-4 left-1/2 z-[60] -translate-x-1/2" role="alert">
            {error}
          </p>
        )}
      </>
    );
  }

  return (
    <Modal title="Edit image" onClose={onClose}>
      {state.name === 'loading' && !error && (
        <p className="flex items-center gap-3 text-sm">
          <span className="spinner" /> Loading your picture…
        </p>
      )}
      {state.name === 'offer' && (
        <div className="flex flex-col gap-3">
          <p className="text-muted text-sm">
            Choose how to improve this picture. Your original photo always stays
            as it is.
          </p>
          {existing.current && (
            <button
              type="button"
              className="card hover:border-accent block cursor-pointer p-4 text-left transition"
              onClick={() => setState({ name: 'edit', cut: existing.current! })}
            >
              <span className="font-serif block text-lg">Touch up the current image</span>
              <span className="text-muted mt-1 block text-sm">Erase, restore or crop.</span>
            </button>
          )}
          <button type="button" className="card hover:border-accent block cursor-pointer p-4 text-left transition" onClick={cleanOriginal}>
            <span className="flex items-center justify-between">
              <span className="font-serif text-lg">Clean with MODÉRA</span>
              {!existing.current && <span className="text-accent text-xs tracking-wide uppercase">Recommended</span>}
            </span>
            <span className="text-muted mt-1 block text-sm">
              Removes the background and hanger and keeps your garment&apos;s real
              colour and fabric.
            </span>
          </button>
          <button type="button" className="card hover:border-accent block cursor-pointer p-4 text-left transition" onClick={() => setEnhancing(true)}>
            <span className="flex items-center justify-between">
              <span className="font-serif text-lg">Enhance with AI</span>
              <span aria-hidden className="text-accent text-xl">✦</span>
            </span>
            <span className="text-muted mt-1 block text-sm">Get a polished image from ChatGPT in a few quick steps.</span>
          </button>
          <button type="button" className="text-muted self-start text-sm underline" onClick={onClose}>
            Cancel
          </button>
        </div>
      )}
      {state.name === 'cleaning' && (
        <div aria-live="polite">
          <p className="flex items-center gap-3 text-sm">
            <span className="spinner" /> Finding the garment…
          </p>
          {state.progress?.slow && (
            <p className="text-muted mt-2 text-xs">
              The first photo sets the cleaning tool up, which can take a few
              minutes.
            </p>
          )}
          <button type="button" className="text-muted mt-3 text-sm underline" onClick={() => { abort.current?.abort(); onClose(); }}>
            Cancel
          </button>
        </div>
      )}
      {error && <p className="error mt-3" role="alert">{error}</p>}
      {enhancing && original.current && (
        <EnhanceModal
          group={groupOf(item.category.slot, item.category.slug)!}
          subcategory={item.category.name}
          original={new File([original.current], `${item.name}.${original.current.type === 'image/png' ? 'png' : original.current.type === 'image/webp' ? 'webp' : 'jpg'}`, { type: original.current.type })}
          onClose={() => setEnhancing(false)}
          onReturn={receiveEnhanced}
        />
      )}
    </Modal>
  );
}
