// Phase 8 — AI config + rate limiter tests.
import { describe, expect, it } from 'vitest';
import { getAiConfig } from './config';
import { createMemoryLimiter } from '@/test/memory-limiter';
import { HOUR_MS, takeAiRequest } from './rate-limit';

describe('getAiConfig', () => {
  it('applies documented defaults', () => {
    const config = getAiConfig({});
    expect(config).toMatchObject({
      provider: 'openai-compatible',
      apiBaseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      timeoutMs: 20000,
      maxTextChars: 500,
      maxItems: 15,
      requestsPerHour: 20,
      requestsPerDayTotal: 300,
      enabled: false,
    });
  });

  it('reads overrides and enables when a key is present', () => {
    const config = getAiConfig({
      AI_PROVIDER: 'openai-compatible',
      AI_API_BASE_URL: 'https://x.test/v1',
      AI_API_KEY: 'sk-test',
      AI_MODEL: 'm',
      AI_TIMEOUT_MS: '5000',
      AI_REQUESTS_PER_HOUR: '5',
    });
    expect(config).toMatchObject({ apiBaseUrl: 'https://x.test/v1', model: 'm', timeoutMs: 5000, requestsPerHour: 5, enabled: true });
  });

  it('ignores invalid numerics', () => {
    expect(getAiConfig({ AI_TIMEOUT_MS: 'banana' }).timeoutMs).toBe(20000);
  });
});

describe('AI usage limits', () => {
  it('stop at the limit, start again next window, and keep people apart', async () => {
    let now = 1000;
    const limiter = createMemoryLimiter(() => now);
    const ask = (user: string) => takeAiRequest(limiter, user, 'text', 2, 100);
    expect([(await ask('a')).allowed, (await ask('a')).allowed]).toEqual([true, true]);
    expect(await ask('a')).toMatchObject({ allowed: false, reason: 'AI_RATE_LIMITED', resetMs: HOUR_MS - 1000 });
    expect((await ask('b')).allowed).toBe(true);
    now += HOUR_MS;
    expect((await ask('a')).allowed).toBe(true);
  });

  it('switching between text and photos resets neither', async () => {
    const limiter = createMemoryLimiter(() => 0);
    const text = () => takeAiRequest(limiter, 'a', 'text', 2, 100);
    const photo = () => takeAiRequest(limiter, 'a', 'image', 1, 100);
    expect([(await text()).allowed, (await photo()).allowed, (await text()).allowed]).toEqual([true, true, true]);
    expect([(await text()).allowed, (await photo()).allowed]).toEqual([false, false]);
  });

  it('cap everyone together, however many accounts there are', async () => {
    const limiter = createMemoryLimiter(() => 0);
    const results = [];
    for (let i = 0; i < 5; i++) results.push((await takeAiRequest(limiter, `user-${i}`, 'text', 20, 3)).reason);
    expect(results).toEqual([undefined, undefined, undefined, 'AI_QUOTA', 'AI_QUOTA']);
  });
});
