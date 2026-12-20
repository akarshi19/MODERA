'use client';

import { useEffect, useMemo, useState } from 'react';
import { checkFile, loadCanvas } from './cutout-client';

// Hints that fit what was bought, so the photo asked for makes sense.
const HINTS: Record<string, string> = {
  top: 'A full-body or upper-body photo works well.',
  outerwear: 'A full-body or upper-body photo works well.',
  bottom: 'A full-body photo, or one from the waist down.',
  one_piece: 'A full-body photo works well.',
  footwear: 'A close-up of your feet is enough.',
  bag: 'A photo of you carrying it.',
  jewellery: 'A close-up of you wearing it.',
  accessory: 'A close-up of you wearing or using it.',
};

// Optional photos of the owner wearing or using the item. They are kept
// privately with the item and never cut out or sent anywhere.
export function WearingPicker({
  files,
  onChange,
  slot,
  max = 8,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  slot?: string;
  max?: number;
}) {
  const [problem, setProblem] = useState('');
  const urls = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => urls.forEach((url) => URL.revokeObjectURL(url)), [urls]);

  async function add(list: FileList | null) {
    if (!list) return;
    const next = [...files];
    setProblem('');
    for (const file of list) {
      if (next.length >= max) {
        setProblem(`You can add up to ${max} photos.`);
        break;
      }
      const issue = checkFile(file);
      if (issue) {
        setProblem(`${file.name}: ${issue}`);
        continue;
      }
      // Make sure the browser can really read it.
      try {
        await loadCanvas(file);
      } catch {
        setProblem(`${file.name} could not be read. Try another photo.`);
        continue;
      }
      next.push(file);
    }
    onChange(next);
  }

  return (
    <div>
      <h2 className="font-serif text-xl">How it looks on me</h2>
      <p className="text-muted mt-1 text-sm">
        Optional. A photo of you wearing or using it.{' '}
        {(slot && HINTS[slot]) || 'Full-body or partial, whatever shows the item.'}
      </p>
      <p className="text-muted mt-1 text-xs">
        Stored privately in your account. It is never drawn in your closet and
        never sent to ChatGPT or any other service.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {files.map((file, index) => (
          <div key={`${file.name}-${index}`} className="relative h-28 w-20 overflow-hidden rounded-lg">
            <img src={urls[index]} alt="Wearing photo" className="h-full w-full object-cover" />
            <button
              type="button"
              aria-label="Remove this photo"
              className="absolute top-1 right-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white"
              onClick={() => onChange(files.filter((_, i) => i !== index))}
            >
              ×
            </button>
          </div>
        ))}
        {files.length < max && (
          <label className="border-line hover:border-accent text-muted flex h-28 w-20 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed text-center text-xs transition">
            <span className="text-accent text-2xl">+</span>
            Add photo
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(event) => {
                add(event.target.files);
                event.target.value = '';
              }}
            />
          </label>
        )}
      </div>
      {problem && <p className="error mt-2">{problem}</p>}
    </div>
  );
}
