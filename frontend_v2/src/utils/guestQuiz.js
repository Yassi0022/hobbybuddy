/**
 * Guest quiz state — the funnel core.
 *
 * A visitor can finish the whole quiz with no account. Answers, traits and
 * hobbies are kept on the device (localStorage) so they survive a reload,
 * and registration attaches them to the new account. Nothing here is sent
 * anywhere until the visitor chooses to register.
 *
 * Integration points for the landing/SEO/share batch:
 *  - Link CTAs straight to /quiz (route is public, no login redirect).
 *  - loadGuestQuiz() tells you if this visitor already has a vibe ready
 *    (e.g. to change a CTA to "Your vibe is ready — save it").
 *  - trackFunnel() in utils/funnel.js for visit/share measurement.
 */
export const GUEST_QUIZ_KEY = 'hobbybuddy_guest_quiz_v1';

const TRAIT_KEYS = ['openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism'];

export function saveGuestQuiz({ answers, traits, hobbies, archetypeName }) {
  try {
    const payload = {
      version: 1,
      answers: answers || {},
      traits: traits || null,
      hobbies: Array.isArray(hobbies) ? hobbies : [],
      archetypeName: archetypeName || null,
      completed: Boolean(traits),
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(GUEST_QUIZ_KEY, JSON.stringify(payload));
    return payload;
  } catch {
    return null;
  }
}

export function loadGuestQuiz() {
  try {
    const raw = localStorage.getItem(GUEST_QUIZ_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearGuestQuiz() {
  try {
    localStorage.removeItem(GUEST_QUIZ_KEY);
  } catch {
    // storage unavailable — nothing to clear
  }
}

/** True when a completed guest quiz is ready to attach to an account. */
export function hasCompletedGuestQuiz(guest) {
  const g = guest || loadGuestQuiz();
  if (!g || !g.completed || !g.traits) return false;
  return TRAIT_KEYS.every((k) => Number.isFinite(g.traits[k]) && g.traits[k] >= 0 && g.traits[k] <= 100)
    && Array.isArray(g.hobbies) && g.hobbies.length >= 3;
}

/**
 * Fields to merge into the registration payload so the backend attaches
 * the guest quiz to the new account (archetype is computed server-side).
 */
export function guestQuizRegistrationFields(guest) {
  const g = guest || loadGuestQuiz();
  if (!hasCompletedGuestQuiz(g)) return {};
  return {
    openness: g.traits.openness,
    conscientiousness: g.traits.conscientiousness,
    extraversion: g.traits.extraversion,
    agreeableness: g.traits.agreeableness,
    neuroticism: g.traits.neuroticism,
    hobbies: g.hobbies.join(','),
    gdprConsent: true,
  };
}
