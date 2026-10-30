# ADR 025: Syntax highlighting in the Source element

- **Status:** Accepted
- **Date:** 2026-10-31
- **Amends:** ADR 012

## Context

The Source element was a plain text area. NetBeans colours source through lexers registered per
MIME type. A full code editor component (CodeMirror, Monaco) would bring its own keyboard model,
undo, accessibility and theming, all of which the platform already provides, and a large
dependency.

## Decision

- **Tokenizers are registered per MIME type** in `Editors/<mime>/Highlighting` with
  `registerHighlighters({ mimeType, tokenizer: () => import(…) })`. A tokenizer is a function
  from the text to ordered, non-overlapping tokens of a few kinds: keyword, string, number,
  comment, name, punctuation, heading and emphasis.
  - The Source element uses the first tokenizer along the file's MIME chain, so
    `text/x-crm-customer+json` gets the JSON colours. Modules can register their own for a more
    specific type.
  - `meridian.resources` ships small linear tokenizers for JSON, XML and Markdown, loaded lazily.
- **The text area stays the editor.** A coloured copy of the text lies under it (`aria-hidden`)
  and follows its scrolling. The text area's own text is transparent, so the caret, selection,
  typing, undo, spellcheck settings and assistive technology are the browser's.
  - Both layers share every text layout property and reserve the scroll bar gutter, so lines
    wrap at the same places.
- **The colours are theme tokens**: `color-syntax-keyword`, `-string`, `-number`, `-comment` and
  `-name`, with values for light, dark and both high-contrast themes. `checkContrast` requires
  4.5:1 on the surface for each.
- Texts over 200,000 characters are not coloured, so typing stays fast. A tokenizer that throws
  is logged and the text shows plain.

## Consequences

- No editor dependency, and the editor behaves like every other text field.
- It colours tokens only: no folding, bracket matching or code completion. Those would need a
  real code editor component behind the same `MultiView` element.
- Every keystroke re-tokenizes the whole text, which is fine up to the limit.
