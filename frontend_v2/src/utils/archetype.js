/**
 * Archetype definitions — single source of truth shared with the backend.
 *
 * These trait centers MUST match ArchetypeService.java on the backend
 * (openness, conscientiousness, extraversion, agreeableness, neuroticism,
 * all 0-100, neuroticism raw: higher = more neurotic). The quiz reveal and
 * the stored archetype are computed with the same 5-D Euclidean distance,
 * so the archetype shown after the quiz is always the one saved on the
 * profile — previously the frontend used a different 2-trait similarity
 * score and the two disagreed (e.g. "The Explorer" on the reveal vs
 * "The Champion" on the dashboard).
 */
const ARCHETYPES = [
  { name: 'The Visionary', emoji: '🔮', desc: 'Creative, curious, and always exploring new ideas.', traits: { openness: 80, conscientiousness: 50, extraversion: 60, agreeableness: 50, neuroticism: 50 } },
  { name: 'The Champion', emoji: '🏆', desc: 'Energetic, sociable, and natural-born leader.', traits: { openness: 50, conscientiousness: 60, extraversion: 80, agreeableness: 70, neuroticism: 50 } },
  { name: 'The Guardian', emoji: '🛡️', desc: 'Reliable, organized, and always there for others.', traits: { openness: 40, conscientiousness: 80, extraversion: 40, agreeableness: 70, neuroticism: 30 } },
  { name: 'The Diplomat', emoji: '🕊️', desc: 'Empathetic, cooperative, and a natural peacemaker.', traits: { openness: 55, conscientiousness: 50, extraversion: 50, agreeableness: 80, neuroticism: 45 } },
  { name: 'The Analyst', emoji: '🔬', desc: 'Thoughtful, detail-oriented, and intellectually sharp.', traits: { openness: 70, conscientiousness: 70, extraversion: 40, agreeableness: 45, neuroticism: 50 } },
  { name: 'The Explorer', emoji: '🧭', desc: 'Adventurous, open-minded, and always seeking new experiences.', traits: { openness: 80, conscientiousness: 45, extraversion: 70, agreeableness: 55, neuroticism: 50 } },
  { name: 'The Anchor', emoji: '⚓', desc: 'Calm, stable, and the rock everyone leans on.', traits: { openness: 40, conscientiousness: 70, extraversion: 40, agreeableness: 60, neuroticism: 20 } },
  { name: 'The Catalyst', emoji: '⚡', desc: 'Dynamic, inspiring, and sparks change wherever they go.', traits: { openness: 70, conscientiousness: 50, extraversion: 70, agreeableness: 50, neuroticism: 55 } },
];

const TRAIT_KEYS = ['openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism'];

export function getArchetype(traits) {
  if (!traits) return ARCHETYPES[0];
  const scores = {};
  TRAIT_KEYS.forEach((key) => {
    scores[key] = traits[key] ?? 50;
  });

  let bestMatch = ARCHETYPES[0];
  let bestDist = Infinity;

  ARCHETYPES.forEach((arch) => {
    let sumSq = 0;
    TRAIT_KEYS.forEach((key) => {
      const diff = (scores[key] ?? 50) - arch.traits[key];
      sumSq += diff * diff;
    });
    const dist = Math.sqrt(sumSq);
    if (dist < bestDist) {
      bestDist = dist;
      bestMatch = arch;
    }
  });

  return bestMatch;
}

export function getArchetypeFromScores(scores) {
  return getArchetype(scores);
}

export { ARCHETYPES };
