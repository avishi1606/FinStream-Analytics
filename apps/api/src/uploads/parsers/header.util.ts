/** Normalize header and suffix duplicates (e.g. two "Gross Amo" → gross_amo, gross_amo_2). */
export function dedupeHeaderNames(headers: string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((col) => {
    const base = col.trim().toLowerCase().replace(/\s+/g, '_');
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}_${n}`;
  });
}
