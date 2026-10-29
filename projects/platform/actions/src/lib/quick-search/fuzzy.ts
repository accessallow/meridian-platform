/** A fuzzy match: a score (higher is better) and the matched character ranges `[start, end)`. */
export interface FuzzyMatch {
  readonly score: number;
  readonly ranges: readonly (readonly [number, number])[];
}

/**
 * Matches `query` against `text`, ignoring case. A contiguous substring scores best, especially at
 * the start or at a word start; otherwise the query's characters must appear in order, and
 * consecutive and word-start characters score higher. Spaces in the query are ignored for the
 * in-order match. `null` if there is no match. An empty query matches everything with score 0.
 */
export function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  const q = query.trim().toLowerCase();
  if (!q) return { score: 0, ranges: [] };
  const t = text.toLowerCase();

  const index = t.indexOf(q);
  if (index !== -1) {
    const score =
      1000 -
      index +
      (index === 0 ? 200 : isWordStart(text, index) ? 100 : 0) -
      (t.length - q.length);
    return { score, ranges: [[index, index + q.length]] };
  }

  const chars = q.replace(/\s+/g, '');
  const ranges: [number, number][] = [];
  let score = 0;
  let position = 0;
  let previous = -2;
  for (const ch of chars) {
    const found = t.indexOf(ch, position);
    if (found === -1) return null;
    score += 10 + (found === previous + 1 ? 15 : 0) + (isWordStart(text, found) ? 20 : 0);
    const last = ranges.at(-1);
    if (last?.[1] === found) last[1] = found + 1;
    else ranges.push([found, found + 1]);
    previous = found;
    position = found + 1;
  }
  return { score: score - (t.length - chars.length), ranges };
}

function isWordStart(text: string, index: number): boolean {
  if (index === 0) return true;
  const before = text.charAt(index - 1);
  const here = text.charAt(index);
  return (
    /[\s\-_./:]/.test(before) || (before === before.toLowerCase() && here !== here.toLowerCase())
  );
}
