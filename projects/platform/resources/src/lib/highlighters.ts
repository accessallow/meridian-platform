import { Token, TokenKind } from './syntax';

/** Collects tokens in order, skipping empty ones. */
class Tokens {
  readonly list: Token[] = [];

  add(start: number, end: number, kind: TokenKind): void {
    if (end > start) this.list.push({ start, end, kind });
  }
}

const JSON_TOKEN =
  /"(?:[^"\\\n]|\\.)*"?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\b(?:true|false|null)\b|[{}[\],:]/g;

/** JSON: property names, strings, numbers, `true`, `false` and `null`, and punctuation. */
export function json(text: string): readonly Token[] {
  const tokens = new Tokens();
  for (const match of text.matchAll(JSON_TOKEN)) {
    const value = match[0];
    const start = match.index;
    const end = start + value.length;
    const first = value.charAt(0);
    if (first === '"') {
      tokens.add(start, end, /^\s*:/.test(text.slice(end)) ? 'name' : 'string');
    } else if (/[-\d]/.test(first)) {
      tokens.add(start, end, 'number');
    } else if (/[a-z]/.test(first)) {
      tokens.add(start, end, 'keyword');
    } else {
      tokens.add(start, end, 'punctuation');
    }
  }
  return tokens.list;
}

const XML_TOKEN = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<[?!/]?[^<>]*>?/g;
const XML_ATTRIBUTE = /([^\s=/>]+)(\s*=\s*)?("[^"]*"?|'[^']*'?)?/g;

/** XML and HTML: tags, attribute names and values, comments and CDATA. */
export function xml(text: string): readonly Token[] {
  const tokens = new Tokens();
  for (const match of text.matchAll(XML_TOKEN)) {
    const value = match[0];
    const start = match.index;
    if (value.startsWith('<!--')) {
      tokens.add(start, start + value.length, 'comment');
      continue;
    }
    if (value.startsWith('<![CDATA[')) {
      tokens.add(start, start + value.length, 'string');
      continue;
    }
    const name = /^<[?!/]?([^\s/>]*)/.exec(value);
    const open = name?.[0].length ?? 1;
    const nameLength = name?.[1]?.length ?? 0;
    tokens.add(start, start + open - nameLength, 'punctuation');
    tokens.add(start + open - nameLength, start + open, 'keyword');
    const close = /[?/]?>$/.exec(value)?.[0].length ?? 0;
    const body = value.slice(open, value.length - close);
    for (const attr of body.matchAll(XML_ATTRIBUTE)) {
      const at = start + open + attr.index;
      const [, attrName = '', equals = '', attrValue = ''] = attr;
      tokens.add(at, at + attrName.length, 'name');
      tokens.add(at + attrName.length, at + attrName.length + equals.length, 'punctuation');
      const valueAt = at + attrName.length + equals.length;
      tokens.add(valueAt, valueAt + attrValue.length, 'string');
    }
    tokens.add(start + value.length - close, start + value.length, 'punctuation');
  }
  return tokens.list;
}

const MARKDOWN_INLINE =
  /(`+)[^`\n]*?\1|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\s][^*\n]*\*|_[^_\s][^_\n]*_|\[[^\]\n]*\]\([^)\n]*\)/g;

/** Markdown: headings, quotes, list markers, fences, code spans, emphasis and links. */
export function markdown(text: string): readonly Token[] {
  const tokens = new Tokens();
  let offset = 0;
  let fenced = false;
  for (const line of text.split('\n')) {
    const end = offset + line.length;
    if (/^\s*(```|~~~)/.test(line)) {
      tokens.add(offset, end, 'comment');
      fenced = !fenced;
    } else if (fenced) {
      tokens.add(offset, end, 'string');
    } else if (/^#{1,6}\s/.test(line)) {
      tokens.add(offset, end, 'heading');
    } else if (/^\s*>/.test(line)) {
      tokens.add(offset, end, 'comment');
    } else {
      const marker = /^\s*(?:[-*+]|\d+[.)])\s/.exec(line);
      if (marker) tokens.add(offset, offset + marker[0].length, 'punctuation');
      for (const match of line.matchAll(MARKDOWN_INLINE)) {
        const start = offset + match.index;
        const value = match[0];
        if (value.startsWith('`')) {
          tokens.add(start, start + value.length, 'string');
        } else if (value.startsWith('[')) {
          const label = value.indexOf('](') + 1;
          tokens.add(start, start + label, 'name');
          tokens.add(start + label, start + value.length, 'string');
        } else {
          tokens.add(start, start + value.length, 'emphasis');
        }
      }
    }
    offset = end + 1;
  }
  return tokens.list;
}
