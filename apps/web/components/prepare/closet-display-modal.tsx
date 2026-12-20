'use client';

import { useEffect, useState } from 'react';
import { api, type Item, type ItemPhoto, messageOf, photoUrl } from '@/lib/api';
import { checkFile, clean, exportCutout, isCutout, type Progress } from './cutout-client';
import { Modal } from './modal';
import { PhotoEditor } from './photo-editor';

const WALNUT: React.CSSProperties = {
  background: 'radial-gradient(circle at 50% 30%, #6b4a33, #2e1c12)',
};

// Choose the picture that stands for an item in the 3D closet. The product
// photo and the wearing photos are never changed: this only picks, or adds, a
// separate closet picture.
export function ClosetDisplayModal({
  item,
  wearing,
  onClose,
  onSaved,
}: {
  item: Item;
  wearing: ItemPhoto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  // The candidate: a file, or one of the item's own wearing photos by id.
  const [file, setFile] = useState<File>();
  const [refId, setRefId] = useState<string>();
  // A transparent version, when the picture has one or after cleaning.
  const [cut, setCut] = useState<Blob>();
  const [uploadedCut, setUploadedCut] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [progress, setProgress] = useState<Progress>();
  const [working, setWorking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const shown = cut ?? file;
  useEffect(() => {
    if (shown) {
      const made = URL.createObjectURL(shown);
      setPreviewUrl(made);
      return () => URL.revokeObjectURL(made);
    }
    setPreviewUrl(refId ? photoUrl(item.id, refId, 'display') : '');
  }, [shown, refId, item.id]);

  async function pick(next: File | undefined) {
    if (!next) return;
    const issue = checkFile(next);
    if (issue) return setError(issue);
    setError('');
    setFile(next);
    setRefId(undefined);
    setCut(undefined);
    // A picture that already has a clear background is used as it is.
    const transparent = await isCutout(next).catch(() => false);
    setUploadedCut(transparent);
    if (transparent) setCut(next);
  }

  // A wearing photo is used by reference, with no copy, until it is changed.
  function chooseWearing(photo: ItemPhoto) {
    setFile(undefined);
    setCut(undefined);
    setUploadedCut(false);
    setRefId(photo.id);
    setError('');
  }

  // Cleaning or editing works on a real file, so fetch the wearing photo first.
  async function fileOfRef() {
    if (file) return file;
    const response = await fetch(photoUrl(item.id, refId!, 'original'));
    if (!response.ok) throw new Error('That photo could not be loaded.');
    const blob = await response.blob();
    return new File([blob], 'wearing-photo', { type: blob.type });
  }

  async function removeBackground() {
    setError('');
    setWorking(true);
    try {
      const source = await fileOfRef();
      setFile(source);
      const result = await clean(source, setProgress);
      setCut(await exportCutout(result.canvas));
      setRefId(undefined);
    } catch (failure) {
      setError(`${messageOf(failure)} You can use the picture as it is.`);
    } finally {
      setWorking(false);
    }
  }

  async function startEditing() {
    try {
      setFile(await fileOfRef());
      setEditing(true);
    } catch (failure) {
      setError(messageOf(failure));
    }
  }

  async function save() {
    setSaving(true);
    setError('');
    try {
      const base = `/wardrobe/items/${item.id}/closet-display`;
      if (refId && !file && !cut) {
        await api(`${base}/from/${refId}`, { method: 'PUT' });
      } else {
        const form = new FormData();
        // The picture as chosen is kept; a clear-background version goes with it.
        form.set('photo', file!);
        if (cut) form.set('processed', cut, cut.type === 'image/png' ? 'cutout.png' : 'cutout.webp');
        await api(base, { method: 'PUT', body: form });
      }
      onSaved();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setSaving(false);
    }
  }

  const hasPicture = Boolean(file || refId);
  const flat = hasPicture && !cut;

  return (
    <Modal title="Change 3D display image" onClose={onClose} wide>
      <p className="text-muted text-sm">
        Choose the picture that represents this item in your 3D closet. Your
        product photo and wearing photos are not changed.
      </p>
      <div className="mt-4 grid gap-5 md:grid-cols-[1fr_16rem]">
        <div className="flex flex-col gap-4">
          <label className="border-line hover:border-accent flex cursor-pointer flex-col items-center rounded-lg border-2 border-dashed p-4 text-center text-sm transition">
            <span className="font-medium">Upload a picture</span>
            <span className="text-muted text-xs">
              JPEG, PNG or WebP, up to 10 MB. A transparent PNG or WebP works best.
            </span>
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          {wearing.length > 0 && (
            <div>
              <p className="text-muted mb-1 text-xs">Or use one of your wearing photos</p>
              <div className="flex flex-wrap gap-2">
                {wearing.map((photo) => (
                  <button
                    key={photo.id}
                    type="button"
                    aria-pressed={refId === photo.id}
                    className={`h-20 w-16 cursor-pointer overflow-hidden rounded-md border-2 ${refId === photo.id ? 'border-accent' : 'border-transparent'}`}
                    onClick={() => chooseWearing(photo)}
                  >
                    <img src={photoUrl(item.id, photo.id)} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}
          {hasPicture && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="chip" disabled={working || uploadedCut} onClick={removeBackground}>
                {cut && !uploadedCut ? 'Remove background again' : 'Remove background'}
              </button>
              <button type="button" className="chip" disabled={working} onClick={startEditing}>
                Crop or edit
              </button>
              {cut && !uploadedCut && (
                <button type="button" className="chip" onClick={() => setCut(undefined)}>
                  Use without clearing
                </button>
              )}
            </div>
          )}
          {working && (
            <p className="text-muted flex items-center gap-2 text-sm" aria-live="polite">
              <span className="spinner" />
              {progress?.slow ? 'The first picture sets the cleaning tool up, which can take a few minutes.' : 'Finding the item…'}
            </p>
          )}
          {flat && !working && (
            <p className="card text-muted p-3 text-sm">
              This picture has a background, so it will hang in the closet as a
              rectangle. Remove the background for the best look.
            </p>
          )}
        </div>
        <div>
          <p className="text-muted mb-1 text-xs">Preview in the closet</p>
          <div className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-lg p-3" style={WALNUT}>
            {previewUrl ? (
              <img src={previewUrl} alt="Preview" className="max-h-full max-w-full object-contain drop-shadow-lg" />
            ) : (
              <span className="text-sm text-white/60">Nothing chosen yet</span>
            )}
          </div>
        </div>
      </div>
      {error && <p className="error mt-3">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="btn-outline" onClick={onClose} disabled={saving}>
          Cancel
        </button>
        <button type="button" className="btn" onClick={save} disabled={!hasPicture || saving || working}>
          {saving && <span className="spinner" />}
          Use in my closet
        </button>
      </div>
      {editing && file && (
        <PhotoEditor
          file={file}
          onClose={() => setEditing(false)}
          onDone={(edited) => {
            setEditing(false);
            setFile(edited);
            setRefId(undefined);
            // A new edit makes any earlier clear-background version out of date.
            setCut(undefined);
            setUploadedCut(false);
          }}
        />
      )}
    </Modal>
  );
}
