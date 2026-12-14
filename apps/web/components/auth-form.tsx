'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Hanger, Logo, ThemeToggle } from '@/components/ui';
import { api, messageOf } from '@/lib/api';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const register = mode === 'register';
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { confirm, ...body } = Object.fromEntries(
      new FormData(event.currentTarget),
    );
    if (register && confirm !== body.password) {
      setError('The two passwords do not match');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api(`/auth/${mode}`, { method: 'POST', body });
      router.push(register ? '/profile' : '/home');
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <aside className="bg-soft hidden flex-col items-center justify-center gap-8 md:flex">
        <Hanger className="text-accent swing w-1/2" />
        <p className="rise font-serif text-2xl italic">
          Wear more of what you own.
        </p>
      </aside>
      <main className="flex flex-col px-6 py-5">
        <div className="flex items-center justify-between">
          <Logo />
          <ThemeToggle />
        </div>
        <form
          onSubmit={submit}
          className="rise m-auto flex w-full max-w-sm flex-col gap-3 py-10"
        >
          <h1 className="title">
            {register ? 'Create your account' : 'Welcome back'}
          </h1>
          <p className="text-muted mb-3 text-sm">
            {register
              ? 'Start your personal wardrobe journey'
              : 'Log in to your wardrobe.'}
          </p>
          {register && (
            <input
              className="field"
              name="displayName"
              placeholder="Display name"
              aria-label="Display name"
              required
              maxLength={80}
            />
          )}
          <input
            className="field"
            name="email"
            type="email"
            placeholder="Email"
            aria-label="Email"
            autoComplete="email"
            required
          />
          <input
            className="field"
            name="password"
            type={visible ? 'text' : 'password'}
            placeholder={register ? 'Password (min 10 characters)' : 'Password'}
            aria-label="Password"
            autoComplete={register ? 'new-password' : 'current-password'}
            minLength={register ? 10 : 1}
            required
          />
          {register && (
            <input
              className="field"
              name="confirm"
              type={visible ? 'text' : 'password'}
              placeholder="Confirm password"
              aria-label="Confirm password"
              autoComplete="new-password"
              required
            />
          )}
          <label className="text-muted flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={visible}
              onChange={(e) => setVisible(e.target.checked)}
            />
            Show password
          </label>
          {error && (
            <p className="error rise" role="alert">
              {error}
            </p>
          )}
          <button className="btn mt-2" disabled={busy}>
            {busy && <span className="spinner" />}
            {busy ? 'Please wait…' : register ? 'Create account' : 'Log in'}
          </button>
          <p className="text-muted text-center text-xs">
            {register ? 'Already have an account? ' : "Don't have an account? "}
            <Link
              href={register ? '/login' : '/register'}
              className="text-ink underline"
            >
              {register ? 'Log in' : 'Create one'}
            </Link>
          </p>
        </form>
      </main>
    </div>
  );
}
