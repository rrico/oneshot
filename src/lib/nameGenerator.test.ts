import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADJECTIVES, ANIMALS, VERBS, generateMixtapeName } from './nameGenerator';

afterEach(() => vi.restoreAllMocks());

describe('generateMixtapeName', () => {
  it('follows adjective-animal-verb', () => {
    for (let i = 0; i < 200; i++) {
      const parts = generateMixtapeName().split('-');
      expect(parts).toHaveLength(3);
      expect(ADJECTIVES).toContain(parts[0]);
      expect(ANIMALS).toContain(parts[1]);
      expect(VERBS).toContain(parts[2]);
    }
  });

  it('stays in range at both ends of Math.random', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    expect(generateMixtapeName()).toBe(`${ADJECTIVES[0]}-${ANIMALS[0]}-${VERBS[0]}`);
    vi.spyOn(Math, 'random').mockReturnValue(1 - Number.EPSILON);
    expect(generateMixtapeName()).toBe(`${ADJECTIVES.at(-1)}-${ANIMALS.at(-1)}-${VERBS.at(-1)}`);
  });

  it('has unique, lowercase words short enough for a phone header', () => {
    for (const words of [ADJECTIVES, ANIMALS, VERBS] as const) {
      expect(new Set<string>(words).size).toBe(words.length);
      for (const word of words) expect(word).toMatch(/^[a-z]{2,7}$/);
    }
  });
});
