/** The text style an ANSI SGR sequence sets. */
export interface AnsiStyle {
  /** A colour index from 0 to 15 (8–15 are the bright colours), or `null` for the default. */
  readonly color: number | null;
  readonly bold: boolean;
}

/** A run of text with one style. */
export interface AnsiRun {
  readonly text: string;
  readonly style: AnsiStyle;
}

/** The default style. */
export const PLAIN: AnsiStyle = { color: null, bold: false };

// CSI sequences: ESC [ parameters final-byte. Only SGR ("m") changes the style.
// eslint-disable-next-line no-control-regex -- ANSI escape sequences start with ESC
const CSI = /\u001b\[([0-9;]*)([@-~])/g;

/** Applies the parameters of one SGR sequence to `style`. */
function applySgr(style: AnsiStyle, parameters: string): AnsiStyle {
  let { color, bold } = style;
  const codes = parameters === '' ? [0] : parameters.split(';').map((p) => Number(p || 0));
  for (const code of codes) {
    if (code === 0) {
      color = null;
      bold = false;
    } else if (code === 1) bold = true;
    else if (code === 22) bold = false;
    else if (code >= 30 && code <= 37) color = code - 30;
    else if (code >= 90 && code <= 97) color = code - 90 + 8;
    else if (code === 39) color = null;
  }
  return { color, bold };
}

/**
 * Splits `text` into styled runs. It understands the SGR subset that build tools print: reset,
 * bold and normal intensity, the 8 standard and 8 bright foreground colours, and the default
 * colour. Other escape sequences are removed.
 */
export function parseAnsi(
  text: string,
  initial: AnsiStyle = PLAIN,
): {
  readonly runs: readonly AnsiRun[];
  readonly style: AnsiStyle;
} {
  const runs: AnsiRun[] = [];
  let style = initial;
  let last = 0;
  for (const match of text.matchAll(CSI)) {
    if (match.index > last) runs.push({ text: text.slice(last, match.index), style });
    if (match[2] === 'm') style = applySgr(style, match[1] ?? '');
    last = match.index + match[0].length;
  }
  if (last < text.length) runs.push({ text: text.slice(last), style });
  return { runs, style };
}
