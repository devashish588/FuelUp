'use client';
import { Wordmark } from '@/components/layout/mark';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5">
      <Wordmark />
      <div role="alert">
        <h1 className="title text-[32px]">That screen broke</h1>
        <p className="mt-3 text-ink-2">Your log is safe on this device. Try the screen again; if it keeps happening, go back to today.</p>
      </div>
      <button type="button" className="btn" onClick={reset}>Try again</button>
      {/* A full load, so a broken state doesn't come along. */}
      <a href="/dashboard" className="btn-quiet">Go to today</a>
    </div>
  );
}
