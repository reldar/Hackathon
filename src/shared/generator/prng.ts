/**
 * Twig & Fang — Deterministic Seeded PRNG (FNV-1a 32-bit + Mulberry32)
 *
 * Pure integer math: produces identical sequences across every JS engine and OS.
 * Never uses `Math.random()` or wall-clock timestamps.
 */

import { GENERATOR_VERSION } from '../daily';

/** FNV-1a 32-bit string hash returning an unsigned 32-bit integer seed. */
export function hashSeed(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export interface Rng {
  /** Uniform float in `[0, 1)`. */
  next(): number;
  /** Uniform integer in `[min, max]` (inclusive). */
  int(min: number, max: number): number;
  /** Picks one uniformly random element from a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** Returns `true` with probability `p`. */
  chance(p: number): boolean;
  /** In-place Fisher-Yates shuffle returning the same array. */
  shuffle<T>(items: T[]): T[];
}

/** Creates a deterministic `mulberry32` PRNG instance for a 32-bit integer seed. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    int(min: number, max: number): number {
      const lo = Math.ceil(Math.min(min, max));
      const hi = Math.floor(Math.max(min, max));
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) {
        throw new Error('Cannot pick from an empty array.');
      }
      return items[Math.floor(next() * items.length)]!;
    },
    chance(p: number): boolean {
      return next() < p;
    },
    shuffle<T>(items: T[]): T[] {
      for (let i = items.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        const tmp = items[i]!;
        items[i] = items[j]!;
        items[j] = tmp;
      }
      return items;
    },
  };
}

/**
 * Derives a deterministic 32-bit attempt seed from a secret `salt`, UTC `dayKey`,
 * `GENERATOR_VERSION`, and 0-based `attempt` index.
 */
export function seedFor(salt: string, dayKey: string, attempt: number): number {
  if (typeof salt !== 'string' || salt.trim().length === 0) {
    throw new Error('A non-empty secret seed salt is required.');
  }
  return hashSeed(`${salt}|twig-and-fang|v${GENERATOR_VERSION}|${dayKey}|${Math.trunc(attempt)}`);
}
