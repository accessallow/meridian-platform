import { LayerDefinition, LayerEntry } from '@meridian/core';

/** What a piece of source text is, for colouring. */
export type TokenKind =
  'keyword' | 'string' | 'number' | 'comment' | 'name' | 'punctuation' | 'heading' | 'emphasis';

/** A coloured range of the text: `[start, end)`. */
export interface Token {
  readonly start: number;
  readonly end: number;
  readonly kind: TokenKind;
}

/**
 * Splits a file's text into tokens, in order and without overlaps. Text between tokens is
 * plain. It runs on every change, so keep it linear in the length of the text.
 */
export type Tokenizer = (text: string) => readonly Token[];

/** A tokenizer for one MIME type (see {@link registerHighlighters}). */
export interface HighlighterRegistration {
  readonly mimeType: string;
  /** Loads the tokenizer, for example `() => import('./lexer').then((m) => m.tokenize)`. */
  readonly tokenizer: () => Promise<Tokenizer>;
}

/** The folder of a MIME type's highlighter: `Editors/<mime>/Highlighting`. */
export function highlightingFolder(mimeType: string): string {
  return `Editors/${mimeType}/Highlighting`;
}

/**
 * Registers the tokenizers that colour the Source element, one per MIME type. The element uses
 * the first along the file's MIME chain, so `text/x-customer+json` gets the JSON colours unless
 * it has its own: the equivalent of a NetBeans lexer registered for a MIME type.
 */
export function registerHighlighters(...highlighters: HighlighterRegistration[]): LayerDefinition {
  const layer: Record<string, LayerEntry[]> = {};
  for (const { mimeType, tokenizer } of highlighters) {
    layer[highlightingFolder(mimeType)] = [{ id: 'tokenizer', instance: tokenizer }];
  }
  return layer;
}

/** A run of text and its kind, or `null` for plain text. */
export interface TextPiece {
  readonly text: string;
  readonly kind: TokenKind | null;
}

/** Cuts `text` into plain and coloured pieces, ignoring tokens out of order or out of range. */
export function textPieces(text: string, tokens: readonly Token[]): TextPiece[] {
  const pieces: TextPiece[] = [];
  let at = 0;
  for (const token of tokens) {
    if (token.start < at || token.end > text.length || token.end <= token.start) continue;
    if (token.start > at) pieces.push({ text: text.slice(at, token.start), kind: null });
    pieces.push({ text: text.slice(token.start, token.end), kind: token.kind });
    at = token.end;
  }
  if (at < text.length) pieces.push({ text: text.slice(at), kind: null });
  return pieces;
}
