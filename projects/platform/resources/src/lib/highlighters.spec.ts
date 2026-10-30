import { json, markdown, xml } from './highlighters';
import { registerHighlighters, textPieces, Token, Tokenizer } from './syntax';

/** The text and kind of every coloured piece. */
function colours(tokenize: Tokenizer, text: string): [string, string][] {
  return textPieces(text, tokenize(text)).flatMap((p) => (p.kind ? [[p.text, p.kind]] : []));
}

describe('syntax highlighting', () => {
  it('colours JSON names, strings, numbers, literals and punctuation', () => {
    expect(colours(json, '{ "a": "x\\"y", "n": -1.5e3, "t": [true, null] }')).toEqual([
      ['{', 'punctuation'],
      ['"a"', 'name'],
      [':', 'punctuation'],
      ['"x\\"y"', 'string'],
      [',', 'punctuation'],
      ['"n"', 'name'],
      [':', 'punctuation'],
      ['-1.5e3', 'number'],
      [',', 'punctuation'],
      ['"t"', 'name'],
      [':', 'punctuation'],
      ['[', 'punctuation'],
      ['true', 'keyword'],
      [',', 'punctuation'],
      ['null', 'keyword'],
      [']', 'punctuation'],
      ['}', 'punctuation'],
    ]);
    // An unterminated string stops at the end of its line.
    expect(colours(json, '"open\n1')).toEqual([
      ['"open', 'string'],
      ['1', 'number'],
    ]);
  });

  it('colours XML tags, attributes, comments and CDATA', () => {
    expect(
      colours(xml, '<?xml version="1.0"?><a href=\'x\' hidden/><!-- c --><![CDATA[<b>]]></a>'),
    ).toEqual([
      ['<?', 'punctuation'],
      ['xml', 'keyword'],
      ['version', 'name'],
      ['=', 'punctuation'],
      ['"1.0"', 'string'],
      ['?>', 'punctuation'],
      ['<', 'punctuation'],
      ['a', 'keyword'],
      ['href', 'name'],
      ['=', 'punctuation'],
      ["'x'", 'string'],
      ['hidden', 'name'],
      ['/>', 'punctuation'],
      ['<!-- c -->', 'comment'],
      ['<![CDATA[<b>]]>', 'string'],
      ['</', 'punctuation'],
      ['a', 'keyword'],
      ['>', 'punctuation'],
    ]);
    expect(colours(xml, '<!-- open')).toEqual([['<!-- open', 'comment']]);
  });

  it('colours Markdown headings, quotes, lists, fences, code, emphasis and links', () => {
    const text = [
      '# Title',
      '> quoted',
      '- item with `code` and **bold**',
      '1. see [docs](https://x.y)',
      '```',
      'let a = 1;',
      '```',
      'plain _em_',
    ].join('\n');
    expect(colours(markdown, text)).toEqual([
      ['# Title', 'heading'],
      ['> quoted', 'comment'],
      ['- ', 'punctuation'],
      ['`code`', 'string'],
      ['**bold**', 'emphasis'],
      ['1. ', 'punctuation'],
      ['[docs]', 'name'],
      ['(https://x.y)', 'string'],
      ['```', 'comment'],
      ['let a = 1;', 'string'],
      ['```', 'comment'],
      ['_em_', 'emphasis'],
    ]);
  });

  it('cuts text into pieces, skipping tokens out of order or range', () => {
    const tokens: Token[] = [
      { start: 1, end: 3, kind: 'string' },
      { start: 2, end: 4, kind: 'number' },
      { start: 5, end: 5, kind: 'number' },
      { start: 5, end: 99, kind: 'number' },
    ];
    expect(textPieces('abcdef', tokens)).toEqual([
      { text: 'a', kind: null },
      { text: 'bc', kind: 'string' },
      { text: 'def', kind: null },
    ]);
    expect(textPieces('', [])).toEqual([]);
  });

  it('registers one tokenizer per MIME type', () => {
    const tokenizer = () => Promise.resolve(json);
    const layer = registerHighlighters({ mimeType: 'text/x-a', tokenizer });
    expect(layer['Editors/text/x-a/Highlighting']).toEqual([
      { id: 'tokenizer', instance: tokenizer },
    ]);
  });
});
