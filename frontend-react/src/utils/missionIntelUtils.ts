import type { MissionIntel } from '../types';

/** Map scenario payload to mission intel props. Used by Dashboard and MissionIntel component. */
export function scenarioToMissionIntel(
  scenario: Record<string, unknown> | null
): MissionIntel | null {
  if (!scenario || !scenario.title) return null;
  const difficulty = String(scenario.difficulty ?? scenario.difficulty_label ?? 'beginner').toLowerCase();
  const difficultyLabel =
    difficulty === 'beginner' ? 'NOVICE' : difficulty === 'intermediate' ? 'OPERATIVE' : 'SENTINEL';
  const tags = (scenario.tags as string[] | undefined) ?? (scenario.type ? [String(scenario.type)] : []);
  const learningTags = Array.isArray(tags) ? tags.map(String) : [];
  return {
    title: String(scenario.title),
    description: scenario.description != null ? String(scenario.description) : undefined,
    learningTags: learningTags.length > 0 ? learningTags : (scenario.type ? [String(scenario.type)] : undefined),
    difficultyLabel,
  };
}
