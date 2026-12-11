const userScope = (userId: string | number | null | undefined): string => {
  const normalized = userId == null ? '' : String(userId).trim();
  return normalized.length > 0 ? normalized : 'me';
};

export const queryKeys = {
  authUser: (userId: string | number | null | undefined) => ['authUser', userScope(userId)] as const,
  scenarios: () => ['scenarios'] as const,
  scenario: (scenarioId: string | number | null | undefined) => ['scenario', String(scenarioId ?? '')] as const,
  analytics: (userId: string | number | null | undefined, scenarioId: string | number | null | undefined) =>
    ['analytics', userScope(userId), String(scenarioId ?? '')] as const,
  analyticsMap: (userId: string | number | null | undefined, scenarioIdsKey: string) =>
    ['analyticsMap', userScope(userId), scenarioIdsKey] as const,
  progress: (userId: string | number | null | undefined) => ['progress', userScope(userId)] as const,
  ticker: (userId: string | number | null | undefined) => ['ticker', userScope(userId)] as const,
  companion: (userId: string | number | null | undefined) => ['aiCompanion', userScope(userId)] as const,
  companionStats: (userId: string | number | null | undefined) => ['companionStats', userScope(userId)] as const,
  avatar: (userId: string | number | null | undefined) => ['avatar', userScope(userId)] as const,
  userMe: (userId: string | number | null | undefined) => ['userMe', userScope(userId)] as const,
  items: (userId: string | number | null | undefined) => ['items', userScope(userId)] as const,
  collections: (userId: string | number | null | undefined) => ['collections', userScope(userId)] as const,
  intro: (scenarioId: string | number | null | undefined) => ['intro', String(scenarioId ?? '')] as const,
  leaderboard: () => ['leaderboard'] as const,
  adminStats: () => ['adminStats'] as const,
  adminUsers: (page: number) => ['adminUsers', page] as const,
} as const;
