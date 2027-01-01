/** The mark: a fuel gauge with the needle at full. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="15" fill="var(--hi)" />
      <path d="M12 43a20 20 0 0 1 40 0" fill="none" stroke="var(--on-hi)" strokeWidth="6.5" strokeLinecap="round" />
      <path d="M30 44 44.5 26.5" stroke="var(--on-hi)" strokeWidth="6.5" strokeLinecap="round" />
      <circle cx="31" cy="44" r="6.5" fill="var(--on-hi)" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ''}`}>
      <Mark className="h-8 w-8" />
      <span className="title text-[1.3125rem]">FuelUp</span>
    </span>
  );
}
