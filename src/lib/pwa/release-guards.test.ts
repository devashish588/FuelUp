// Phase 10 release guards: static checks over app shell sources.
// These fail the build if mobile/PWA hardening regresses:
// viewport must not restrict zoom, reduced-motion + tap rules must exist,
// and the update banner must reach desktop users too.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function src(...parts: string[]): string {
  return readFileSync(join(process.cwd(), ...parts), 'utf8');
}

describe('mobile release guards', () => {
  it('viewport allows pinch zoom (no maximum-scale restriction)', () => {
    const layout = src('src', 'app', 'layout.tsx');
    expect(layout).toContain('width: "device-width"');
    expect(layout).not.toMatch(/maximumScale|maximum-scale/);
  });

  it('respects prefers-reduced-motion and removes tap highlight', () => {
    const css = src('src', 'app', 'globals.css');
    expect(css).toContain('prefers-reduced-motion');
    expect(css).toContain('-webkit-tap-highlight-color: transparent');
  });

  it('shows the PWA update banner on desktop as well as mobile', () => {
    const banner = src('src', 'components', 'pwa', 'pwa-update-banner.tsx');
    expect(banner).not.toContain('lg:hidden');
  });

  it('bottom navigation keeps 44px+ touch targets with safe-area padding', () => {
    const nav = src('src', 'components', 'layout', 'bottom-nav.tsx');
    expect(nav).toContain('h-12');
    expect(nav).toContain('safe-area-inset-bottom');
  });

  it('every number input asks for a number keyboard', () => {
    const files = readdirSync(join(process.cwd(), 'src'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
    const inputs = files.flatMap((f) => (src('src', f).match(/<input\b[^]*?\/>/g) ?? []).filter((tag) => tag.includes('type="number"')).map((tag) => ({ f, tag })));
    expect(inputs.length).toBeGreaterThan(15);
    expect(inputs.filter(({ tag }) => !tag.includes('inputMode')).map(({ f }) => f)).toEqual([]);
  });

  it('keeps resets inside a cascade layer, where they cannot override utilities', () => {
    const css = src('src', 'app', 'globals.css');
    expect(css).not.toMatch(/^\*[^{]*\{[^}]*(margin|padding)\s*:/m);
  });
});
