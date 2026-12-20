'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { visibleBounds } from '@/lib/cutout';
import type { Cut } from './cutout-client';
import { CHECKERBOARD, Modal } from './modal';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const copyOf = (from: HTMLCanvasElement) => {
  const canvas = document.createElement('canvas');
  canvas.width = from.width;
  canvas.height = from.height;
  canvas.getContext('2d')!.drawImage(from, 0, 0);
  return canvas;
};

// Replaces a canvas's size and contents, keeping the same element.
function setTo(target: HTMLCanvasElement, from: HTMLCanvasElement, box?: Box) {
  const area = box ?? { x: 0, y: 0, width: from.width, height: from.height };
  target.width = area.width;
  target.height = area.height;
  target
    .getContext('2d')!
    .drawImage(from, area.x, area.y, area.width, area.height, 0, 0, area.width, area.height);
}

// Touch-up for a cut-out: rub out what should not be there (a hanger, a bit of
// background), bring back what was lost, or crop to the garment. Restoring
// copies the photo's own pixels back, so the garment is never repainted.
export function EditModal({
  cut,
  onClose,
  onDone,
  doneLabel = 'Apply changes',
  busy = false,
  extra,
}: {
  cut: Cut;
  onClose: () => void;
  onDone: () => void;
  doneLabel?: string;
  busy?: boolean;
  extra?: ReactNode;
}) {
  const view = useRef<HTMLCanvasElement>(null);
  // Where "restore" takes its pixels from, kept the same size as the view.
  const source = useRef<HTMLCanvasElement>(document.createElement('canvas'));
  const first = useRef<{ view: HTMLCanvasElement; source: HTMLCanvasElement }>(undefined);
  const history = useRef<ImageData[]>([]);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [mode, setMode] = useState<'erase' | 'restore' | 'crop'>('erase');
  const [size, setSize] = useState(28);
  const [undoable, setUndoable] = useState(false);
  const [selection, setSelection] = useState<Box>();
  const [anchor, setAnchor] = useState<{ x: number; y: number }>();

  useEffect(() => {
    setTo(view.current!, cut.canvas);
    // With no separate photo (a cut-out brought from elsewhere), restore can
    // only bring back what this session erased.
    setTo(source.current, cut.source);
    first.current = { view: copyOf(cut.canvas), source: copyOf(cut.source) };
  }, [cut]);

  const point = (event: React.PointerEvent) => {
    const canvas = view.current!;
    const box = canvas.getBoundingClientRect();
    return {
      x: Math.min(canvas.width, Math.max(0, ((event.clientX - box.left) / box.width) * canvas.width)),
      y: Math.min(canvas.height, Math.max(0, ((event.clientY - box.top) / box.height) * canvas.height)),
      scale: canvas.width / box.width,
    };
  };

  function dab(x: number, y: number, radius: number) {
    const context = view.current!.getContext('2d')!;
    context.save();
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    if (mode === 'erase') {
      context.globalCompositeOperation = 'destination-out';
      context.fill();
    } else {
      context.clip();
      // Clear first so a half-clear edge is replaced, not blended.
      context.clearRect(x - radius, y - radius, radius * 2, radius * 2);
      context.drawImage(source.current, 0, 0);
    }
    context.restore();
  }

  function stroke(event: React.PointerEvent) {
    const { x, y, scale } = point(event);
    const radius = (size / 2) * scale;
    const from = last.current ?? { x, y };
    const distance = Math.hypot(x - from.x, y - from.y);
    const steps = Math.max(1, Math.ceil(distance / (radius / 3)));
    for (let i = 1; i <= steps; i++) {
      dab(from.x + ((x - from.x) * i) / steps, from.y + ((y - from.y) * i) / steps, radius);
    }
    last.current = { x, y };
  }

  function down(event: React.PointerEvent) {
    event.currentTarget.setPointerCapture(event.pointerId);
    if (mode === 'crop') {
      const { x, y } = point(event);
      setAnchor({ x, y });
      setSelection({ x, y, width: 0, height: 0 });
      return;
    }
    const canvas = view.current!;
    history.current.push(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height));
    // Keep only a few steps back, to spare memory.
    if (history.current.length > 5) history.current.shift();
    setUndoable(true);
    last.current = null;
    stroke(event);
  }

  function move(event: React.PointerEvent) {
    if (!event.buttons) return;
    if (mode === 'crop') {
      if (!anchor) return;
      const { x, y } = point(event);
      setSelection({
        x: Math.min(anchor.x, x),
        y: Math.min(anchor.y, y),
        width: Math.abs(x - anchor.x),
        height: Math.abs(y - anchor.y),
      });
    } else {
      stroke(event);
    }
  }

  function up() {
    last.current = null;
    setAnchor(undefined);
  }

  function undo() {
    const previous = history.current.pop();
    if (previous) view.current!.getContext('2d')!.putImageData(previous, 0, 0);
    setUndoable(history.current.length > 0);
  }

  function reset() {
    if (!first.current) return;
    setTo(view.current!, first.current.view);
    setTo(source.current, first.current.source);
    history.current = [];
    setUndoable(false);
    setSelection(undefined);
  }

  // Cropping changes the size, so earlier brush steps cannot be undone after it.
  function crop(box: Box) {
    const area = {
      x: Math.round(box.x),
      y: Math.round(box.y),
      width: Math.round(box.width),
      height: Math.round(box.height),
    };
    if (area.width < 8 || area.height < 8) return;
    setTo(view.current!, copyOf(view.current!), area);
    setTo(source.current, copyOf(source.current), area);
    history.current = [];
    setUndoable(false);
    setSelection(undefined);
  }

  function fitToGarment() {
    const canvas = view.current!;
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    const box = visibleBounds(pixels.data, canvas.width, canvas.height, { margin: 0.04 });
    if (box) crop(box);
  }

  function done() {
    setTo(cut.canvas, view.current!);
    if (cut.source !== cut.canvas) setTo(cut.source, source.current);
    onDone();
  }

  const canvas = view.current;
  const shown = selection && canvas && selection.width > 0 ? selection : undefined;

  return (
    <Modal title="Edit image" onClose={onClose} wide>
      <p className="text-muted text-sm">
        Erase anything that should not be there, such as a hanger or a patch of
        background. Restore brings part of the garment back. Crop frames the
        garment.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {(['erase', 'restore', 'crop'] as const).map((name) => (
          <button key={name} type="button" className="chip capitalize" aria-pressed={mode === name} onClick={() => setMode(name)}>
            {name}
          </button>
        ))}
        {mode === 'crop' ? (
          <>
            <button type="button" className="chip" onClick={fitToGarment}>
              Fit to garment
            </button>
            <button type="button" className="chip" disabled={!shown} onClick={() => selection && crop(selection)}>
              Apply crop
            </button>
            <span className="text-muted text-xs">Drag on the picture to choose the area.</span>
          </>
        ) : (
          <label className="text-muted ml-2 flex items-center gap-2 text-xs">
            Brush
            <input type="range" min={6} max={90} value={size} onChange={(e) => setSize(Number(e.target.value))} className="accent-accent" />
          </label>
        )}
        <button type="button" className="chip" disabled={!undoable} onClick={undo}>
          Undo
        </button>
        <button type="button" className="chip" onClick={reset}>
          Reset
        </button>
        {extra}
      </div>
      <div className="border-line bg-soft mt-3 flex max-h-[58dvh] justify-center overflow-hidden rounded-lg border">
        <div className="relative max-h-[58dvh] max-w-full" style={{ touchAction: 'none', ...CHECKERBOARD }}>
          <canvas
            ref={view}
            className={`block max-h-[58dvh] max-w-full ${mode === 'crop' ? 'cursor-crosshair' : 'cursor-cell'}`}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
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
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="btn-outline" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="btn" onClick={done} disabled={busy}>
          {busy && <span className="spinner" />}
          {doneLabel}
        </button>
      </div>
    </Modal>
  );
}
