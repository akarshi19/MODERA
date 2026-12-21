'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { Skeletons, useToast } from '@/components/motion';
import { api, COLORS, messageOf } from '@/lib/api';
import { useUser } from '../layout';
import { Select } from '@/components/select';

interface Profile {
  heightIn: number | null;
  bodyShape: string | null;
  // Any of fitted, regular, relaxed, joined by commas.
  fitPreference: string | null;
  skinTone: string | null;
  undertone: string | null;
  preferredStyles: string[];
  preferredColors: string[];
  avoidedColors: string[];
  budgetMin: number | null;
  budgetMax: number | null;
  lifestyleNotes: string | null;
  homeCity: string | null;
}

const STEPS = ['Basics', 'Style', 'Lifestyle', 'Review'];
const SHAPES = ['hourglass', 'pear', 'apple', 'rectangle', 'inverted triangle'];
const FITS = ['fitted', 'regular', 'relaxed'];
const TONES = ['fair', 'light', 'medium', 'olive', 'tan', 'deep'];
const STYLES = [
  'classic',
  'minimal',
  'casual',
  'ethnic',
  'formal',
  'street',
  'bohemian',
  'sporty',
];

// Height is stored as total inches. It is shown as feet.inches, so 66 is "5.6".
// A list avoids the confusion a typed "5.1" or "5.10" would cause.
const HEIGHTS = Array.from({ length: 60 }, (_, i) => i + 36);
const feet = (inches: number) => `${Math.floor(inches / 12)}.${inches % 12}`;
const heightLabel = (inches: number) =>
  `${feet(inches)}  (${Math.floor(inches / 12)} ft ${inches % 12} in)`;

function Choices({
  label,
  options,
  value,
  onToggle,
}: {
  label: string;
  options: string[];
  value: string[];
  onToggle: (option: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            className="chip"
            aria-pressed={value.includes(option)}
            onClick={() => onToggle(option)}
          >
            {COLORS[option] && (
              <span
                className="border-line mr-1 inline-block h-2.5 w-2.5 rounded-full border"
                style={{ background: COLORS[option] }}
              />
            )}
            {option}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export default function ProfilePage() {
  const user = useUser();
  const router = useRouter();
  const toast = useToast();
  const [profile, setProfile] = useState<Profile>();
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Profile>('/profile')
      .then(setProfile)
      .catch((failure) => setError(messageOf(failure)));
  }, []);

  if (!profile) {
    return error ? (
      <p className="error">{error}</p>
    ) : (
      <Skeletons count={1} className="h-80" />
    );
  }

  const set = <K extends keyof Profile>(key: K, value: Profile[K]) =>
    setProfile({ ...profile, [key]: value });
  const toggle = (
    key: 'preferredStyles' | 'preferredColors' | 'avoidedColors',
    option: string,
  ) =>
    set(
      key,
      profile[key].includes(option)
        ? profile[key].filter((v) => v !== option)
        : [...profile[key], option],
    );
  const fits = profile.fitPreference ? profile.fitPreference.split(',') : [];
  const last = step === STEPS.length - 1;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!last) {
      setStep(step + 1);
      return;
    }
    setError('');
    try {
      await api('/profile', { method: 'PATCH', body: profile });
      toast('Profile saved');
      router.push('/home');
    } catch (failure) {
      setError(messageOf(failure));
    }
  }

  const number = (key: 'budgetMin' | 'budgetMax', label: string) => (
    <label className="text-sm">
      {label}
      <input
        className="field mt-1"
        type="number"
        min={0}
        max={10000000}
        value={profile[key] ?? ''}
        onChange={(e) =>
          set(key, e.target.value === '' ? null : Number(e.target.value))
        }
      />
    </label>
  );
  const select = (
    key: 'bodyShape' | 'skinTone' | 'undertone' | 'fitPreference',
    label: string,
    options: string[],
  ) => (
    <label className="text-sm">
      {label}
      <Select
        className="field mt-1 capitalize"
        value={profile[key] ?? ''}
        onChange={(e) => set(key, e.target.value || null)}
      >
        <option value="">Prefer not to say</option>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </Select>
    </label>
  );

  const summary: [string, string | number | null][] = [
    ['Height', profile.heightIn && heightLabel(Math.round(profile.heightIn))],
    ['Body shape', profile.bodyShape],
    ['Fit', fits.join(', ')],
    ['Skin tone', profile.skinTone],
    ['Undertone', profile.undertone],
    ['Styles', profile.preferredStyles.join(', ')],
    ['Favourite colours', profile.preferredColors.join(', ')],
    ['Colours to avoid', profile.avoidedColors.join(', ')],
    ['City', profile.homeCity],
    ['Budget (₹)', [profile.budgetMin, profile.budgetMax].join(' – ')],
    ['Notes', profile.lifestyleNotes],
  ];

  return (
    <>
      <h1 className="title">Tell us about you</h1>
      <p className="text-muted mt-1 text-sm">
        {user.email} · Everything is optional. Your colours shape outfit
        suggestions.
      </p>

      <div className="mt-6 grid gap-6 md:grid-cols-[11rem_1fr]">
        <ol className="flex gap-4 md:flex-col">
          {STEPS.map((name, i) => (
            <li key={name}>
              <button
                type="button"
                onClick={() => setStep(i)}
                aria-current={i === step ? 'step' : undefined}
                className="text-muted aria-[current=step]:text-ink flex cursor-pointer items-center gap-2 text-sm aria-[current=step]:font-medium"
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs transition ${i <= step ? 'border-button bg-button text-button-ink' : 'border-line'}`}
                >
                  {i + 1}
                </span>
                <span className="hidden sm:inline">{name}</span>
              </button>
            </li>
          ))}
        </ol>

        <form onSubmit={submit} className="card max-w-xl p-5">
          {/* The key restarts the animation for every step. */}
          {/* Above the buttons below it, so an open list is not covered by them. */}
          <div key={step} className="rise relative z-10 flex flex-col gap-4">
            {step === 0 && (
              <>
                <label className="text-sm">
                  Height (feet.inches)
                  <Select
                    ordered
                    className="field mt-1"
                    value={
                      profile.heightIn === null
                        ? ''
                        : Math.round(profile.heightIn)
                    }
                    onChange={(e) =>
                      set(
                        'heightIn',
                        e.target.value ? Number(e.target.value) : null,
                      )
                    }
                  >
                    <option value="">Prefer not to say</option>
                    {HEIGHTS.map((inches) => (
                      <option key={inches} value={inches}>
                        {heightLabel(inches)}
                      </option>
                    ))}
                  </Select>
                </label>
                {select('bodyShape', 'Body shape', SHAPES)}
                <Choices
                  label="Fit preference (choose any)"
                  options={FITS}
                  value={fits}
                  onToggle={(fit) =>
                    set(
                      'fitPreference',
                      FITS.filter((f) => (f === fit ? !fits.includes(f) : fits.includes(f))).join(',') || null,
                    )
                  }
                />
                {select('skinTone', 'Skin tone', TONES)}
                {select('undertone', 'Undertone', ['warm', 'cool', 'neutral'])}
              </>
            )}
            {step === 1 && (
              <>
                <Choices
                  label="Styles you like"
                  options={STYLES}
                  value={profile.preferredStyles}
                  onToggle={(v) => toggle('preferredStyles', v)}
                />
                <Choices
                  label="Colours you love"
                  options={Object.keys(COLORS)}
                  value={profile.preferredColors}
                  onToggle={(v) => toggle('preferredColors', v)}
                />
                <Choices
                  label="Colours you avoid"
                  options={Object.keys(COLORS)}
                  value={profile.avoidedColors}
                  onToggle={(v) => toggle('avoidedColors', v)}
                />
              </>
            )}
            {step === 2 && (
              <>
                <label className="text-sm">
                  Home city
                  <input
                    className="field mt-1"
                    maxLength={80}
                    value={profile.homeCity ?? ''}
                    onChange={(e) => set('homeCity', e.target.value || null)}
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {number('budgetMin', 'Budget from (₹)')}
                  {number('budgetMax', 'Budget to (₹)')}
                </div>
                <label className="text-sm">
                  Your days
                  <textarea
                    className="field mt-1"
                    rows={3}
                    maxLength={500}
                    placeholder="College on weekdays, family functions often…"
                    value={profile.lifestyleNotes ?? ''}
                    onChange={(e) =>
                      set('lifestyleNotes', e.target.value || null)
                    }
                  />
                </label>
              </>
            )}
            {last && (
              <dl className="text-sm">
                {summary.map(([label, value]) => (
                  <div
                    key={label}
                    className="border-line flex justify-between gap-4 border-b py-2"
                  >
                    <dt className="text-muted">{label}</dt>
                    <dd className="text-right capitalize">{value || '—'}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {error && <p className="error mt-4">{error}</p>}
          <div className="mt-5 flex justify-between gap-2">
            <button
              type="button"
              className="btn-outline"
              disabled={step === 0}
              onClick={() => setStep(step - 1)}
            >
              Back
            </button>
            {/* Separate keys stop one click from pressing both buttons. */}
            <button key={last ? 'save' : 'next'} className="btn">
              {last ? 'Save profile' : 'Next →'}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
