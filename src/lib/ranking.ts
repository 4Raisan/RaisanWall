import type { CodingAgentRanking } from './types';

/** Stored in the existing settings table so a ranking update never touches posts. */
export const CODING_AGENT_RANKING_KEY = 'coding_agent_ranking';

export const RANKING_LIMITS = {
  title: 80,
  bestBrain: 120,
  name: 60,
  tag: 40,
  note: 180,
  items: 8,
} as const;

const seed: CodingAgentRanking = {
  title: 'AI Coding Agent Platforms',
  best_brain: 'Codex (Astro & Sol 6.2)',
  updated_at: null,
  items: [
    { name: 'Grok Build', note: 'Best cloud platform (zero-friction setup, Windows cloud)', tag: 'Best cloud' },
    { name: 'Codex', note: 'Best for local work (and top coding models: Astro / Sol 6.2)', tag: 'Best local' },
    { name: 'Antigravity', note: 'Strong runner-up for local', tag: 'Runner-up' },
  ],
};

/** A fresh copy of the ranking shown before any Studio or API save. */
export function defaultCodingAgentRanking(): CodingAgentRanking {
  return { ...seed, items: seed.items.map(item => ({ ...item })) };
}
