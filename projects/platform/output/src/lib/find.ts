import { OutputLine, OutputLink } from './io';

/** One occurrence of the search text. */
export interface FindMatch {
  readonly lineId: number;
  readonly start: number;
  readonly end: number;
}

/** A piece of a line as rendered: a segment, cut where search matches begin and end. */
export interface LinePiece {
  readonly text: string;
  /** CSS classes: the stream, colour, weight and link state. */
  readonly classes: string;
  readonly link: OutputLink | null;
  /** The index of the match this piece belongs to, or `null`. */
  readonly match: number | null;
}

/** Every case-insensitive occurrence of `query` in `lines`, in order. */
export function findMatches(lines: readonly OutputLine[], query: string): FindMatch[] {
  const needle = query.toLowerCase();
  if (!needle) return [];
  const matches: FindMatch[] = [];
  for (const line of lines) {
    const haystack = line.text.toLowerCase();
    for (
      let at = haystack.indexOf(needle);
      at >= 0;
      at = haystack.indexOf(needle, at + needle.length)
    ) {
      matches.push({ lineId: line.id, start: at, end: at + needle.length });
    }
  }
  return matches;
}

/**
 * Cuts `line` into pieces at the boundaries of `matches` (which must belong to the line and be
 * ordered). `firstMatch` is the index of the line's first match among all matches.
 */
export function linePieces(
  line: OutputLine,
  matches: readonly FindMatch[],
  firstMatch: number,
): LinePiece[] {
  const pieces: LinePiece[] = [];
  let offset = 0;
  for (const segment of line.segments) {
    const classes = [
      segment.stream,
      segment.color === null ? '' : `c${String(segment.color)}`,
      segment.bold ? 'bold' : '',
      segment.link ? 'link' : '',
      segment.link?.important ? 'important' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const end = offset + segment.text.length;
    let at = offset;
    while (at < end) {
      const index = matches.findIndex((m) => m.end > at && m.start < end);
      const match = index >= 0 ? matches[index] : undefined;
      let next: number;
      let inMatch: number | null = null;
      if (!match) next = end;
      else if (match.start > at) next = match.start;
      else {
        next = Math.min(match.end, end);
        inMatch = firstMatch + index;
      }
      pieces.push({
        text: segment.text.slice(at - offset, next - offset),
        classes,
        link: segment.link,
        match: inMatch,
      });
      at = next;
    }
    offset = end;
  }
  return pieces;
}
