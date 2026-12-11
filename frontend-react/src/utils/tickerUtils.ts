export function normalizeTickerItems(payload: unknown): string[] {
  const candidate = Array.isArray(payload)
    ? payload
    : (payload as { events?: unknown; data?: unknown } | null | undefined)?.events
      ?? ((payload as { data?: unknown } | null | undefined)?.data as { events?: unknown } | null | undefined)?.events
      ?? (payload as { data?: unknown } | null | undefined)?.data;

  if (!Array.isArray(candidate)) return [];

  return candidate
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}
