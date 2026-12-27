import { Token, TokenKind } from '@meridian/resources';
import { STEP_KINDS } from './procedure';

const TEXTS = ['note', 'confirm', 'title'];
const PART = /[a-z]+\.[a-z]+\d*|<=|>=|[<>=]|\d+(?:\.\d+)?|\b(?:within|contact|min|s)\b/g;

/** The colours of a procedure's source: comments, step words, points and commands, numbers. */
export function tokenize(text: string): readonly Token[] {
  const tokens: Token[] = [];
  let offset = 0;
  for (const line of text.split('\n')) {
    const add = (start: number, length: number, kind: TokenKind) => {
      tokens.push({ start: offset + start, end: offset + start + length, kind });
    };
    const [, indent = '', word = ''] = /^(\s*)(\S*)/.exec(line) ?? [];
    const rest = indent.length + word.length;
    if (word.startsWith('#')) {
      add(indent.length, line.length - indent.length, 'comment');
    } else if (word === 'title') {
      add(indent.length, line.length - indent.length, 'heading');
    } else if (word === 'screen') {
      add(indent.length, word.length, 'keyword');
      if (line.length > rest) add(rest, line.length - rest, 'name');
    } else if (STEP_KINDS.some((k) => k === word)) {
      add(indent.length, word.length, 'keyword');
      if (TEXTS.includes(word)) {
        if (line.length > rest) add(rest, line.length - rest, 'string');
      } else {
        for (const match of line.slice(rest).matchAll(PART)) {
          const [part] = match;
          const kind = /^\d/.test(part)
            ? 'number'
            : /^[<>=]/.test(part)
              ? 'punctuation'
              : part.includes('.')
                ? 'name'
                : 'keyword';
          add(rest + match.index, part.length, kind);
        }
      }
    }
    offset += line.length + 1;
  }
  return tokens;
}
