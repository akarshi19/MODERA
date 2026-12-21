'use client';

import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { emptyDraft, ItemFields, toBody } from '@/components/item-fields';
import { Icon, useToast } from '@/components/motion';
import { Compare } from '@/components/prepare/compare';
import {
  checkFile,
  clean,
  type Cut,
  exportCutout,
  fromFile,
  isCutout,
  type Progress,
} from '@/components/prepare/cutout-client';
import { EditModal } from '@/components/prepare/edit-modal';
import { CaptureIcon } from '@/components/prepare/capture-icons';
import { EnhanceModal } from '@/components/prepare/enhance-modal';
import { PhotoEditor } from '@/components/prepare/photo-editor';
import { WearingPicker } from '@/components/prepare/wearing-picker';
import { CHECKERBOARD } from '@/components/prepare/modal';
import { api, type Item, messageOf } from '@/lib/api';
import { useCatalog } from '@/lib/catalog';
import { CAPTURE, type CaptureGroup, categoriesIn } from '@/lib/capture';

type Step = 'category' | 'pick' | 'prepare' | 'review' | 'details' | 'done';

const STAGES: Record<string, string> = {
  reading: 'Reading your photo…',
  cutting: 'Finding the garment…',
  refining: 'Tidying the edges…',
  finishing: 'Preparing the image…',
};

// A dropped connection is the one failure worth explaining in plain words.
const friendly = (failure: unknown) =>
  failure instanceof TypeError
    ? 'The connection was interrupted. Check your internet and try again. Nothing was lost.'
    : messageOf(failure);

export default function AddItem() {
  const toast = useToast();
  const [step, setStep] = useState<Step>('category');
  const rawCatalog = useCatalog();
  // What is being added. It decides which prompt ChatGPT gets and which
  // categories the details form offers.
  const [group, setGroup] = useState<CaptureGroup>();
  const [chosenGroup, setChosenGroup] = useState<CaptureGroup>();
  const catalog = group
    ? { ...rawCatalog, categories: categoriesIn(group, rawCatalog.categories) }
    : rawCatalog;
  const [draft, setDraft] = useState(emptyDraft);
  const [error, setError] = useState('');

  // The photo exactly as uploaded. It is saved as it is and never edited.
  const [original, setOriginal] = useState<File>();
  const [originalUrl, setOriginalUrl] = useState('');
  // The photo after the person's own crop and touch-ups, when they made any.
  // It is what gets cleaned or sent to ChatGPT; `original` itself stays as picked.
  const [edited, setEdited] = useState<File>();
  const [editingPhoto, setEditingPhoto] = useState(false);
  // Photos of the owner wearing the item: optional, private, saved as they are.
  const [wearing, setWearing] = useState<File[]>([]);
  const sent = useRef(new Set<File>());
  const productSaved = useRef(false);
  const photo = edited ?? original;
  // The cleaned version, when there is one.
  const [cut, setCut] = useState<Cut>();
  const [cutBlob, setCutBlob] = useState<Blob>();
  const [cutUrl, setCutUrl] = useState('');

  const [progress, setProgress] = useState<Progress>();
  const [working, setWorking] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState('');
  const [suggested, setSuggested] = useState<string>();
  const [busy, setBusy] = useState(false);
  // Set once the item exists, so retrying a failed upload adds no duplicate.
  const [createdId, setCreatedId] = useState('');
  const [savedId, setSavedId] = useState('');
  const abort = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    if (!photo) return setOriginalUrl('');
    const url = URL.createObjectURL(photo);
    setOriginalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    if (!cutBlob) return setCutUrl('');
    const url = URL.createObjectURL(cutBlob);
    setCutUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [cutBlob]);

  // Leaving the page cancels any cleaning in progress.
  useEffect(() => () => abort.current?.abort(), []);

  function discardCut() {
    setCut(undefined);
    setCutBlob(undefined);
    setNote('');
  }

  function startOver() {
    abort.current?.abort();
    discardCut();
    setOriginal(undefined);
    setEdited(undefined);
    setProgress(undefined);
    setWorking(false);
    setError('');
    setStep('pick');
  }

  // A chosen photo goes straight to the prepare screen, where it can be
  // edited, cleaned, enhanced, replaced or removed.
  function choose(file: File | undefined, advance = true) {
    if (!file) return;
    const issue = checkFile(file);
    if (issue) return setError(issue);
    setError('');
    discardCut();
    setEdited(undefined);
    setOriginal(file);
    if (advance) setStep('prepare');
  }

  // Choosing a kind of item goes straight on to the photo.
  function continueWithCategory(next: CaptureGroup) {
    setChosenGroup(next);
    setGroup(next);
    // A watch, belt or tie is a single category, so it is already chosen.
    const only = categoriesIn(next, rawCatalog.categories);
    setDraft((current) => ({ ...current, categoryId: only.length === 1 ? String(only[0]!.id) : '' }));
    setStep('pick');
  }

  // Both "Clean with MODÉRA" and a returned ChatGPT image end up here.
  const runClean = useCallback(async (file: File) => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setError('');
    setWorking(true);
    setProgress({ stage: 'reading' });
    try {
      const result = await clean(file, setProgress, controller.signal);
      const blob = await exportCutout(result.canvas);
      setCut(result);
      setCutBlob(blob);
      setNote(result.warning ?? '');
      setStep('review');
    } catch (failure) {
      if ((failure as Error).name !== 'AbortError') {
        setError(
          `${messageOf(failure)} You can try again, or use your photo as it is.`,
        );
      }
    } finally {
      if (abort.current === controller) setWorking(false);
    }
  }, []);

  // The image that came back from ChatGPT. One with a clear background is used
  // as it is; a flat one gets the ordinary cleaning.
  async function receiveEnhanced(file: File) {
    setEnhancing(false);
    setError('');
    try {
      if (await isCutout(file)) {
        const result = await fromFile(file);
        const blob = await exportCutout(result.canvas);
        setCut(result);
        setCutBlob(blob);
        setNote('Using the transparent image you brought back from ChatGPT.');
        setStep('review');
      } else {
        setNote('That image had no transparent background, so MODÉRA cleared it.');
        await runClean(file);
      }
    } catch (failure) {
      setError(messageOf(failure));
    }
  }

  async function replaceOriginal(file: File | undefined) {
    if (!file) return;
    const issue = checkFile(file);
    if (issue) return setError(issue);
    discardCut();
    setEdited(undefined);
    setOriginal(file);
    setStep('prepare');
    setError('');
  }

  async function applyEdit() {
    if (!cut) return;
    try {
      setCutBlob(await exportCutout(cut.canvas));
      setEditing(false);
    } catch (failure) {
      setError(messageOf(failure));
    }
  }

  function approve(useCut: boolean) {
    if (!useCut) discardCut();
    // A suggestion fills the colour only when nothing was chosen.
    if (useCut && cut?.suggestedColor && draft.colors.length === 0) {
      setDraft({ ...draft, colors: [cut.suggestedColor] });
      setSuggested(cut.suggestedColor);
    }
    setStep('details');
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!original && wearing.length === 0) return;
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
      if (original && !productSaved.current) {
        const form = new FormData();
        // With a cut-out the original goes in untouched; otherwise the photo as edited.
        form.set('photo', cutBlob ? original : (photo ?? original));
        if (cutBlob) {
          form.set('processed', cutBlob, cutBlob.type === 'image/png' ? 'cutout.png' : 'cutout.webp');
        }
        await api(`/wardrobe/items/${id}/image`, { method: 'PUT', body: form });
        productSaved.current = true;
      }
      // Each wearing photo is sent once, so a retry adds no duplicates.
      for (const file of wearing) {
        if (sent.current.has(file)) continue;
        const form = new FormData();
        form.set('photo', file);
        await api(`/wardrobe/items/${id}/photos`, { method: 'POST', body: form });
        sent.current.add(file);
      }
      setSavedId(id);
      toast(`${draft.name} added`);
      setStep('done');
    } catch (failure) {
      setError(friendly(failure));
    } finally {
      setBusy(false);
    }
  }

  function addAnother() {
    abort.current?.abort();
    discardCut();
    setOriginal(undefined);
    setEdited(undefined);
    setWearing([]);
    sent.current = new Set();
    productSaved.current = false;
    setDraft(emptyDraft);
    setCreatedId('');
    setSavedId('');
    setSuggested(undefined);
    setError('');
    setGroup(undefined);
    setChosenGroup(undefined);
    setStep('category');
  }

  const stage = progress ? STAGES[progress.stage] : '';

  return (
    <>
      <h1 className="title">Add item</h1>
      <ol className="text-muted mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Steps">
        {(['Category', 'Photo', 'Prepare', 'Review', 'Details'] as const).map((label, i) => {
          const at = ['category', 'pick', 'prepare', 'review', 'details'].indexOf(step === 'done' ? 'details' : step);
          return (
            <li key={label} className={i === at ? 'text-ink font-medium' : ''} aria-current={i === at}>
              {i + 1}. {label}
            </li>
          );
        })}
      </ol>

      {(error || catalog.problem) && <p className="error mt-3" role="alert">{error || catalog.problem}</p>}

      {step === 'category' && (
        <div className="mt-6">
          <h2 className="font-serif text-2xl">What are you adding to your wardrobe?</h2>
          <p className="text-muted mt-1 text-sm">
            Tap the closest match. It decides how your photo is prepared.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
            {CAPTURE.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => continueWithCategory(item)}
                className={`card flex cursor-pointer flex-col items-center gap-2 border-2 p-4 text-center shadow-sm transition hover:-translate-y-0.5 hover:border-accent hover:shadow-md active:translate-y-0 active:scale-95 ${chosenGroup?.key === item.key ? 'border-accent bg-soft' : ''}`}
              >
                <CaptureIcon name={item.key} className={`h-9 w-9 ${chosenGroup?.key === item.key ? 'text-accent' : 'text-muted'}`} />
                <span className="font-serif text-lg leading-tight">{item.label}</span>
                <span className="text-muted text-xs">{item.hint}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'pick' && group && (
        <div className="mt-6">
          <h2 className="font-serif text-2xl">Add your product photograph</h2>
          <p className="text-muted mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <span className="chip inline-flex items-center gap-1.5 !px-3 !py-1.5 whitespace-nowrap" aria-pressed="true">
              <CaptureIcon name={group.key} className="h-4 w-4" /> {group.label}
            </span>
            The photo will be prepared for this kind of item.
            <button type="button" className="underline" onClick={() => { startOver(); setStep('category'); }}>
              Change category
            </button>
          </p>
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            choose(e.dataTransfer.files[0]);
          }}
          className={`bg-surface hover:border-accent mt-4 flex min-h-[40dvh] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${dragging ? 'border-accent bg-soft scale-[1.01]' : 'border-line'}`}
        >
          <Icon name="upload" className={`text-accent h-10 w-10 ${dragging ? 'animate-bounce' : ''}`} />
          <span className="font-serif mt-3 text-xl">Add a photo of your garment</span>
          <span className="text-muted mt-1 text-sm">Drag it here, or click to browse</span>
          <span className="text-muted mt-1 text-xs">JPEG, PNG or WebP, up to 10 MB</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => choose(e.target.files?.[0])}
          />
        </label>
        </div>
      )}

      {step === 'pick' && group && (
        <div className="card mt-6 p-5">
          <WearingPicker files={wearing} onChange={setWearing} />
          {wearing.length > 0 && (
            <button type="button" className="text-muted mt-3 text-sm underline" onClick={() => setStep('details')}>
              I only have a photo of me wearing it. Continue without a product photo.
            </button>
          )}
        </div>
      )}

      {step === 'prepare' && original && (
        <div className="mt-5 grid gap-6 md:grid-cols-2">
          <div className="bg-soft flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl">
            {originalUrl && <img src={originalUrl} alt="Your photo" className="fade h-full w-full object-contain" />}
          </div>
          <div className="flex flex-col justify-center gap-4">
            <div>
              <h2 className="font-serif text-2xl">Prepare for your closet</h2>
              {group && (
                <p className="text-muted mt-1 text-xs">
                  {group.label} ·{' '}
                  <button type="button" className="underline" onClick={() => setStep('category')}>
                    change
                  </button>
                </p>
              )}
              <p className="text-muted mt-1 text-sm">
                A clean, see-through cut-out looks best on the hanger in your 3D
                closet. Your original photo is always kept untouched.
              </p>
            </div>

            {working ? (
              <div className="card p-4" aria-live="polite">
                <div className="flex items-center gap-3">
                  <span className="spinner" />
                  <span className="text-sm">{stage}</span>
                </div>
                {progress?.stage === 'cutting' && (
                  <p className="text-muted mt-2 text-xs">
                    {progress.slow
                      ? 'The first photo sets the cleaning tool up, which can take a few minutes. After that it takes only seconds.'
                      : 'This takes a few seconds.'}
                  </p>
                )}
                <button type="button" className="text-muted mt-3 text-sm underline" onClick={() => abort.current?.abort()}>
                  Cancel
                </button>
              </div>
            ) : (
              <>
                <button type="button" className="card hover:border-accent block cursor-pointer p-4 text-left transition" onClick={() => setEditingPhoto(true)}>
                  <span className="font-serif block text-lg">{edited ? 'Edit photo again' : 'Edit photo'}</span>
                  <span className="text-muted mt-1 block text-sm">
                    {edited ? 'Edited. This version is used next.' : 'Crop, rotate or brighten it first.'}
                  </span>
                </button>
                {edited && (
                  <button type="button" className="text-muted -mt-2 self-start text-sm underline" onClick={() => setEdited(undefined)}>
                    Undo edits
                  </button>
                )}
                <button type="button" className="card hover:border-accent block cursor-pointer p-4 text-left transition" onClick={() => runClean(photo ?? original)}>
                  <span className="flex items-center justify-between">
                    <span className="font-serif text-lg">Clean with MODÉRA</span>
                    <span className="text-accent text-xs tracking-wide uppercase">Recommended</span>
                  </span>
                  <span className="text-muted mt-1 block text-sm">
                    Removes the background and hanger and keeps your
                    garment&apos;s real colour and fabric. Nothing is redrawn.
                  </span>
                </button>
                <button type="button" className="card hover:border-accent block cursor-pointer p-4 text-left transition" onClick={() => setEnhancing(true)}>
                  <span className="flex items-center justify-between">
                    <span className="font-serif text-lg">Enhance with AI</span>
                    <span aria-hidden className="text-accent text-xl">✦</span>
                  </span>
                  <span className="text-muted mt-1 block text-sm">Get a polished image from ChatGPT in a few quick steps.</span>
                </button>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                  <button type="button" className="text-muted underline" onClick={() => approve(false)}>
                    Use my photo as it is
                  </button>
                  <button type="button" className="text-muted underline" onClick={startOver}>
                    Replace or remove photo
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {step === 'review' && original && cut && cutUrl && (
        <div className="mt-5">
          <h2 className="font-serif text-2xl">Review the result</h2>
          <p className="text-muted mb-3 text-sm">
            Check the edges against the different backdrops. Nothing is saved
            until you add the garment to your wardrobe.
          </p>
          {note && <p className="card text-muted mb-3 p-3 text-sm">{note}</p>}
          <Compare
            originalUrl={originalUrl}
            processedUrl={cutUrl}
            actions={
              <>
                <label className="chip cursor-pointer">
                  Replace image
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => replaceOriginal(e.target.files?.[0])} />
                </label>
                <a className="chip" href={cutUrl} download={`${draft.name || 'garment'}-cutout.${cutBlob?.type === 'image/png' ? 'png' : 'webp'}`}>
                  Download result
                </a>
              </>
            }
          />
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => approve(true)}>
              Use this image
            </button>
            <button type="button" className="btn-outline" onClick={() => { discardCut(); setStep('prepare'); }}>
              Try again
            </button>
            <button type="button" className="btn-outline" onClick={() => setEditing(true)}>
              Edit image
            </button>
            <button type="button" className="btn-outline" onClick={() => setEnhancing(true)}>
              Enhance with AI again
            </button>
            <button type="button" className="btn-outline" onClick={startOver}>
              Start over
            </button>
            <button type="button" className="text-muted px-2 text-sm underline" onClick={() => approve(false)}>
              Keep my original photo instead
            </button>
          </div>
        </div>
      )}

      {step === 'details' && (original || wearing.length > 0) && (
        <form onSubmit={save} className="mt-5 grid gap-6 md:grid-cols-2">
          <div>
            {original ? (
              <>
                <div
                  className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl"
                  style={cutUrl ? CHECKERBOARD : { background: 'var(--soft)' }}
                >
                  <img src={cutUrl || originalUrl} alt="Your garment" className="h-full w-full object-contain p-2" />
                </div>
                <p className="text-muted mt-2 text-xs">
                  {cutUrl ? 'Cleaned image. Your original photo is saved as well.' : 'Your original photo, as it is.'}{' '}
                  <button type="button" className="underline" onClick={() => setStep(cutUrl ? 'review' : 'prepare')}>
                    Change
                  </button>
                </p>
              </>
            ) : (
              <div className="bg-soft text-muted flex aspect-[4/5] flex-col items-center justify-center rounded-xl p-6 text-center text-sm">
                <span className="font-serif text-lg">No product photo</span>
                <span className="mt-1">It will show as a plain shape in your closet until you add one or choose a closet picture later.</span>
                <label className="btn-outline mt-3 cursor-pointer">
                  Add a product photo
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => choose(e.target.files?.[0])} />
                </label>
              </div>
            )}
            <div className="mt-5">
              <WearingPicker
                files={wearing}
                onChange={setWearing}
                slot={catalog.categories.find((c) => String(c.id) === draft.categoryId)?.slot}
              />
            </div>
          </div>
          <div>
            <ItemFields draft={draft} catalog={catalog} onChange={(next) => { setDraft(next); if (suggested && next.colors.join() !== suggested) setSuggested(undefined); }} />
            {suggested && (
              <p className="text-muted mt-2 text-xs">
                Colour suggested from your photo. Change it if it is wrong.
              </p>
            )}
            <button className="btn mt-4 w-full" disabled={busy}>
              {busy && <span className="spinner" />}
              {busy ? 'Saving…' : 'Add to wardrobe'}
            </button>
          </div>
        </form>
      )}

      {step === 'done' && (
        <div className="card mx-auto mt-8 max-w-md p-6 text-center">
          <div className="mx-auto aspect-[4/5] w-40 overflow-hidden rounded-lg" style={cutUrl ? CHECKERBOARD : { background: 'var(--soft)' }}>
            {(cutUrl || originalUrl) && <img src={cutUrl || originalUrl} alt={draft.name} className="h-full w-full object-contain p-1" />}
          </div>
          <h2 className="font-serif mt-4 text-2xl">{draft.name} is in your wardrobe</h2>
          <p className="text-muted mt-1 text-sm">
            {cutUrl ? 'It is hanging in your 3D closet now.' : 'It is in your wardrobe and your 3D closet.'}{' '}
            You can choose a different 3D display picture on its page.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Link href={`/closet?item=${savedId}`} className="btn">
              See it in the 3D closet
            </Link>
            <Link href={`/wardrobe/${savedId}`} className="btn-outline">
              View details
            </Link>
            <button type="button" className="text-muted text-sm underline" onClick={addAnother}>
              Add another garment
            </button>
          </div>
        </div>
      )}

      {editingPhoto && photo && (
        <PhotoEditor
          file={photo}
          onClose={() => setEditingPhoto(false)}
          onDone={(file) => {
            setEdited(file);
            setEditingPhoto(false);
          }}
        />
      )}
      {enhancing && original && (
        <EnhanceModal
          group={group ?? CAPTURE[0]!}
          subcategory={catalog.categories.find((c) => String(c.id) === draft.categoryId)?.name}
          original={photo ?? original} onClose={() => setEnhancing(false)} onReturn={receiveEnhanced} />
      )}
      {editing && cut && (
        <EditModal cut={cut} onClose={() => setEditing(false)} onDone={applyEdit} />
      )}
    </>
  );
}
