import { expect, it } from 'vitest';
import { BufferLogic } from './buffer-logic';
import { IptvRetryRules } from './player-logic';

// Port of Android `PlayerBufferTest.kt` (1.4.8 `f4a0360`).
const mb = 1024 * 1024;

it('the byte limit grows with the heap (byteLimit_waechstMitHeap)', () => {
  // 256 MB heap (1 GB box): 12 % = 30 MB instead of 14 MB
  const a = BufferLogic.byteLimit(14 * mb, 256 * mb);
  expect(a).toBeGreaterThan(14 * mb);
  expect(a).toBeLessThan(32 * mb);
  // big heap: capped at 64 MB
  expect(BufferLogic.byteLimit(28 * mb, 2048 * mb)).toBe(64 * mb);
  // never below the planned value
  expect(BufferLogic.byteLimit(28 * mb, 64 * mb)).toBe(28 * mb);
  // no limit of our own stays no limit
  expect(BufferLogic.byteLimit(-1, 512 * mb)).toBe(-1);
});

it('retries only where they help (retry_nurWoSinnvoll)', () => {
  expect(IptvRetryRules.isFinalStatus(403)).toBe(true);
  expect(IptvRetryRules.isFinalStatus(404)).toBe(true);
  expect(IptvRetryRules.isFinalStatus(408)).toBe(false);
  expect(IptvRetryRules.isFinalStatus(429)).toBe(false);
  expect(IptvRetryRules.isFinalStatus(500)).toBe(false);
  expect(IptvRetryRules.isFinalStatus(512)).toBe(false);
});
