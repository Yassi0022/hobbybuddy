import { describe, it, expect, beforeEach } from 'vitest';
import {
  saveGuestQuiz, loadGuestQuiz, clearGuestQuiz,
  hasCompletedGuestQuiz, guestQuizRegistrationFields,
} from './guestQuiz';

const traits = { openness: 80, conscientiousness: 70, extraversion: 60, agreeableness: 75, neuroticism: 30 };

describe('guest quiz storage', () => {
  beforeEach(() => localStorage.clear());

  it('saves and reloads a completed guest quiz', () => {
    saveGuestQuiz({ answers: { 0: 5 }, traits, hobbies: ['hiking', 'reading', 'cooking'], archetypeName: 'The Champion' });
    const loaded = loadGuestQuiz();
    expect(loaded.completed).toBe(true);
    expect(loaded.archetypeName).toBe('The Champion');
    expect(hasCompletedGuestQuiz(loaded)).toBe(true);
  });

  it('builds registration fields that attach the quiz to the account', () => {
    saveGuestQuiz({ answers: {}, traits, hobbies: ['hiking', 'reading', 'cooking'], archetypeName: 'The Champion' });
    const fields = guestQuizRegistrationFields();
    expect(fields.openness).toBe(80);
    expect(fields.hobbies).toBe('hiking,reading,cooking');
    expect(fields.gdprConsent).toBe(true);
  });

  it('rejects partial or out-of-range guest data', () => {
    saveGuestQuiz({ answers: {}, traits: { ...traits, openness: 140 }, hobbies: ['hiking'] });
    expect(hasCompletedGuestQuiz()).toBe(false);
    expect(guestQuizRegistrationFields()).toEqual({});
  });

  it('clears after registration', () => {
    saveGuestQuiz({ answers: {}, traits, hobbies: ['a', 'b', 'c'] });
    clearGuestQuiz();
    expect(loadGuestQuiz()).toBeNull();
  });
});
