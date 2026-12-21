'use client';

import { useEffect, useRef, useState } from 'react';
import { type Adjust, adjustPixels, isNeutral, NEUTRAL } from '@/lib/photo-adjust';
import { loadCanvas } from './cutout-client';
import { Modal } from './modal';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const blank = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

const copyOf = (from: HTMLCanvasElement) => {
  const canvas = blank(from.width, from.height);
  canvas.getContext('2d')!.drawImage(from, 0, 0);
  return canvas;
};

const SLIDERS = [
  ['brightness', 'Brightness'],
  ['contrast', 'Contrast'],
  ['saturation', 'Colour'],
  ['warmth', 'Warmth'],
] as const;

// Edit the photo you picked before it goes anywhere: crop, turn, flip, and
// adjust the light and colour. The file you picked is never changed; the edited
// copy is handed back as a new file.
export function PhotoEditor({
  file,
  onClose,
  onDone,
}: {
  file: File;
  onClose: () => void;
  onDone: (edited: File) => void;
}) {
  const view = useRef<HTMLCanvasElement>(null);
  const base = useRef<HTMLCanvasElement>(undefined);
  const history = useRef<HTMLCanvasElement[]>([]);
  const [ready, setReady] = useState(false);
  const [adjust, setAdjust] = useState<Adjust>(NEUTRAL);
  const [selection, setSelection] = useState<Box>();
  const [anchor, setAnchor] = useState<{ x: number; y: number }>();
  const [steps, setSteps] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function draw() {
    const canvas = view.current;
    const from = base.current;
    if (!canvas || !from) return;
    canvas.width = from.width;
    canvas.height = from.height;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(from, 0, 0);
    if (!isNeutral(adjust)) {
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      adjustPixels(pixels.data, adjust);
      context.putImageData(pixels, 0, 0);
    }
  }

  useEffect(() => {
    let live = true;
    loadCanvas(file)
      .then((canvas) => {
        if (!live) return;
        base.current = canvas;
        setReady(true);
      })
      .catch((failure) => live && setError((failure as Error).message));
    return () => {
      live = false;
    };
  }, [file]);

  useEffect(draw, [ready, adjust, steps]);

  // Replaces the picture with a changed copy, keeping the old one for Undo.
  function change(make: (from: HTMLCanvasElement) => HTMLCanvasElement) {
    if (!base.current) return;
    history.current.push(base.current);
    if (history.current.length > 6) history.current.shift();
    base.current = make(base.current);
    setSelection(undefined);
    setSteps((n) => n + 1);
  }

  const rotate = (clockwise: boolean) =>
    change((from) => {
      const out = blank(from.height, from.width);
      const context = out.getContext('2d')!;
      context.translate(out.width / 2, out.height / 2);
      context.rotate((clockwise ? 1 : -1) * (Math.PI / 2));
      context.drawImage(from, -from.width / 2, -from.height / 2);
      return out;
    });

  const flip = () =>
    change((from) => {
      const out = blank(from.width, from.height);
      const context = out.getContext('2d')!;
      context.translate(out.width, 0);
      context.scale(-1, 1);
      context.drawImage(from, 0, 0);
      return out;
    });

  function crop(box: Box) {
    const area = {
      x: Math.round(box.x),
      y: Math.round(box.y),
      width: Math.round(box.width),
      height: Math.round(box.height),
    };
    if (area.width < 16 || area.height < 16) return;
    change((from) => {
      const out = blank(area.width, area.height);
      out
        .getContext('2d')!
        .drawImage(from, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height);
      return out;
    });
  }

  function undo() {
    const previous = history.current.pop();
    if (!previous) return;
    base.current = previous;
    setSelection(undefined);
    setSteps((n) => n + 1);
  }

  function reset() {
    const first = history.current[0];
    if (first) base.current = first;
    history.current = [];
    setAdjust(NEUTRAL);
    setSelection(undefined);
    setSteps((n) => n + 1);
  }

  const point = (event: React.PointerEvent) => {
    const canvas = view.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.min(canvas.width, Math.max(0, ((event.clientX - rect.left) / rect.width) * canvas.width)),
      y: Math.min(canvas.height, Math.max(0, ((event.clientY - rect.top) / rect.height) * canvas.height)),
    };
  };

  function down(event: React.PointerEvent) {
    event.currentTarget.setPointerCapture(event.pointerId);
    const { x, y } = point(event);
    setAnchor({ x, y });
    setSelection({ x, y, width: 0, height: 0 });
  }

  function move(event: React.PointerEvent) {
    if (!anchor || !event.buttons) return;
    const { x, y } = point(event);
    setSelection({
      x: Math.min(anchor.x, x),
      y: Math.min(anchor.y, y),
      width: Math.abs(x - anchor.x),
      height: Math.abs(y - anchor.y),
    });
  }

  async function done() {
    const canvas = view.current;
    if (!canvas) return;
    if (history.current.length === 0 && isNeutral(adjust)) return onClose();
    setSaving(true);
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
    setSaving(false);
    if (!blob) return setError('The edited photo could not be saved. Try again.');
    const stem = file.name.replace(/\.[^.]+$/, '') || 'photo';
    onDone(new File([blob], `${stem}-edited.${type === 'image/jpeg' ? 'jpg' : 'webp'}`, { type }));
  }

  const canvas = view.current;
  const shown = selection && canvas && selection.width > 0 ? selection : undefined;
  const changed = history.current.length > 0 || !isNeutral(adjust);

  return (
    <Modal title="Edit photo" onClose={onClose} wide>
      <p className="text-muted text-sm">
        Get the photo right before it is cleaned or sent to ChatGPT. Drag on the
        picture to choose an area to crop. Your original file is kept as it is.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className="chip" disabled={!shown} onClick={() => selection && crop(selection)}>
          Apply crop
        </button>
        <button type="button" className="chip" onClick={() => rotate(false)} aria-label="Rotate left">
          ⟲ Rotate left
        </button>
        <button type="button" className="chip" onClick={() => rotate(true)} aria-label="Rotate right">
          ⟳ Rotate right
        </button>
        <button type="button" className="chip" onClick={flip}>
          Flip
        </button>
        <button
          type="button"
          className="chip"
          aria-pressed={adjust.auto}
          onClick={() => setAdjust({ ...adjust, auto: !adjust.auto })}
        >
          ✦ Auto enhance
        </button>
        <button type="button" className="chip" disabled={history.current.length === 0} onClick={undo}>
          Undo
        </button>
        <button type="button" className="chip" disabled={!changed} onClick={reset}>
          Reset
        </button>
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-[1fr_14rem]">
        <div className="border-line bg-soft flex max-h-[58dvh] justify-center overflow-hidden rounded-lg border">
          {!ready && !error && (
            <div className="flex h-64 items-center">
              <span className="spinner" />
            </div>
          )}
          <div className="relative max-h-[58dvh] max-w-full" style={{ touchAction: 'none', display: ready ? undefined : 'none' }}>
            <canvas
              ref={view}
              className="block max-h-[58dvh] max-w-full cursor-crosshair"
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={() => setAnchor(undefined)}
            />
            {shown && canvas && (
              <div
                className="pointer-events-none absolute border-2 border-dashed border-white"
                style={{
                  left: `${(shown.x / canvas.width) * 100}%`,
                  top: `${(shown.y / canvas.height) * 100}%`,
                  width: `${(shown.width / canvas.width) * 100}%`,
                  height: `${(shown.height / canvas.height) * 100}%`,
                  boxShadow: '0 0 0 9999px rgba(0,0,0,0.45)',
                }}
              />
            )}
          </div>
        </div>
        <div className="flex flex-col gap-3">
          {SLIDERS.map(([key, label]) => (
            <label key={key} className="text-sm">
              <span className="flex justify-between">
                {label}
                <span className="text-muted">{adjust[key]}</span>
              </span>
              <input
                type="range"
                min={-100}
                max={100}
                value={adjust[key]}
                onChange={(event) => setAdjust({ ...adjust, [key]: Number(event.target.value) })}
                className="accent-accent w-full"
              />
            </label>
          ))}
        </div>
      </div>
      {error && <p className="error mt-3">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="btn-outline" onClick={onClose} disabled={saving}>
          Cancel
        </button>
        <button type="button" className="btn" onClick={done} disabled={!ready || saving}>
          {saving && <span className="spinner" />}
          Use edited photo
        </button>
      </div>
    </Modal>
  );
}
