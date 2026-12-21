'use client';

import { useEffect, useState } from 'react';
import { checkFile } from './cutout-client';
import { Modal } from './modal';
import { api, messageOf } from '@/lib/api';
import type { CaptureGroup } from '@/lib/capture';
import { CHATGPT_URL, copyText } from './prompt';

// The ChatGPT hand-off. Nothing is sent anywhere by MODÉRA: the person copies
// the prompt, attaches their own photo in ChatGPT, and brings the result back.
// A web page cannot attach a file to another site, so the steps say so.
export function EnhanceModal({
  original,
  group,
  subcategory,
  onClose,
  onReturn,
}: {
  original: File;
  // What kind of item it is, so the prompt fits it.
  group: CaptureGroup;
  subcategory?: string;
  onClose: () => void;
  onReturn: (file: File) => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [note, setNote] = useState('');
  const [appliedNote, setAppliedNote] = useState('');
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState('');
  const [url, setUrl] = useState('');

  useEffect(() => {
    const made = URL.createObjectURL(original);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [original]);

  // The API writes the prompt for this kind of item.
  useEffect(() => {
    let live = true;
    const query = new URLSearchParams({ category: group.key });
    if (subcategory) query.set('subcategory', subcategory);
    if (appliedNote.trim()) query.set('note', appliedNote.trim());
    setPrompt('');
    api<{ prompt: string }>(`/wardrobe/enhance-prompt?${query}`)
      .then((result) => live && setPrompt(result.prompt))
      .catch((failure) => live && setProblem(`The prompt could not be loaded. ${messageOf(failure)}`));
    return () => {
      live = false;
    };
  }, [group.key, subcategory, appliedNote]);

  async function copy() {
    if (!prompt) return false;
    const ok = await copyText(prompt);
    setCopied(ok);
    if (!ok) setProblem('Could not copy automatically. Select the text and copy it yourself.');
    return ok;
  }

  async function open() {
    await copy();
    window.open(CHATGPT_URL, '_blank', 'noopener,noreferrer');
  }

  function receive(file: File | undefined) {
    if (!file) return;
    const issue = checkFile(file);
    if (issue) return setProblem(issue);
    setProblem('');
    onReturn(file);
  }

  return (
    <Modal title="Enhance with AI" onClose={onClose} wide>
      <p className="text-muted">
        Get a polished product-style image from ChatGPT, with your item
        left exactly as it is.
      </p>
      <p className="card text-muted mt-3 p-3 text-sm">
        <strong className="text-ink">Note:</strong> you share the photo with
        ChatGPT (OpenAI) yourself, and their privacy terms apply. Use product
        photos only, never personal wearing photos.
      </p>
      <div className="mt-5 grid gap-6 md:grid-cols-[200px_1fr]">
        <div>
          <div className="bg-soft flex aspect-[4/5] items-center justify-center overflow-hidden rounded-lg">
            {url && <img src={url} alt="Your original garment" className="h-full w-full object-contain" />}
          </div>
          <a
            href={url}
            download={original.name}
            className="text-accent mt-2 block text-center text-xs underline"
          >
            Download this photo to attach
          </a>
        </div>
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-muted mb-1 text-xs">
              Prompt for <strong className="text-ink">{group.label}</strong>. Read it, then copy it.
            </p>
            <textarea
              readOnly
              rows={10}
              value={prompt || 'Loading the prompt…'}
              aria-label="Enhancement prompt"
              className="field font-mono text-xs leading-relaxed"
              onFocus={(event) => event.currentTarget.select()}
            />
          </div>
          <label className="text-sm">
            <span className="text-muted text-xs">How would you like it shown? (optional)</span>
            <input
              className="field mt-1"
              maxLength={200}
              placeholder="For example: slightly angled, both shoes in view"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              onBlur={() => setAppliedNote(note)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={copy} disabled={!prompt}>
              {copied ? 'Copied ✓' : 'Copy prompt'}
            </button>
            <button type="button" className="btn-outline" onClick={open} disabled={!prompt}>
              Open ChatGPT {'↗\uFE0E'}
            </button>
          </div>
          <ol className="text-muted list-decimal space-y-1.5 pl-5 text-sm">
            <li>Open ChatGPT. The prompt is already copied.</li>
            <li>
              <strong className="text-ink">Attach your photo yourself</strong>,
              paste the prompt and send.
            </li>
            <li>Download the result, as a PNG if offered.</li>
            <li>Upload it back here.</li>
          </ol>
          <label className="border-line hover:border-accent flex cursor-pointer flex-col items-center rounded-lg border-2 border-dashed p-4 text-center text-sm transition">
            <span className="font-medium">Upload the edited image</span>
            <span className="text-muted text-xs">
              JPEG, PNG or WebP, up to 10 MB. If it has no transparent
              background, MODÉRA will clear it for you.
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(event) => receive(event.target.files?.[0])}
            />
          </label>
          {problem && <p className="error">{problem}</p>}
          <button type="button" className="text-muted self-start text-sm underline" onClick={onClose}>
            Return to MODÉRA without enhancing
          </button>
        </div>
      </div>
    </Modal>
  );
}
