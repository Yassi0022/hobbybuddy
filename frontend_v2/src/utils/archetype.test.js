import { describe, it, expect } from 'vitest';
import { getArchetype, getArchetypeFromScores, ARCHETYPES } from './archetype';

describe('getArchetype', () => {
  it('returns The Visionary when no traits are given', () => {
    expect(getArchetype(null).name).toBe('The Visionary');
    expect(getArchetype(undefined).name).toBe('The Visionary');
  });

  it('matches a highly open and extraverted profile to The Explorer', () => {
    const result = getArchetype({
      openness: 95,
      extraversion: 75,
      conscientiousness: 50,
      agreeableness: 50,
      neuroticism: 50,
    });
    expect(result.name).toBe('The Explorer');
  });

  it('matches a highly conscientious and agreeable profile to The Guardian', () => {
    const result = getArchetype({
      openness: 40,
      extraversion: 20,
      conscientiousness: 95,
      agreeableness: 75,
      neuroticism: 50,
    });
    expect(result.name).toBe('The Guardian');
  });

  it('always returns one of the known archetypes', () => {
    const names = ARCHETYPES.map((a) => a.name);
    const result = getArchetype({
      openness: 10,
      extraversion: 10,
      conscientiousness: 10,
      agreeableness: 10,
      neuroticism: 90,
    });
    expect(names).toContain(result.name);
  });

  it('getArchetypeFromScores is the same function as getArchetype', () => {
    const traits = { openness: 90, extraversion: 80, conscientiousness: 50, agreeableness: 50, neuroticism: 50 };
    expect(getArchetypeFromScores(traits)).toEqual(getArchetype(traits));
  });
});
