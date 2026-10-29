import {
  formatKeySequence,
  hasCommandModifier,
  isMacPlatform,
  keyOf,
  keyStrokeFromEvent,
  parseKeySequence,
  parseKeyStroke,
} from './keystroke';

const event = (init: Partial<KeyboardEvent>) => ({
  key: '',
  code: '',
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...init,
});

describe('parseKeyStroke', () => {
  it.each([
    ['ctrl+s', 'Ctrl+S'],
    ['Shift+Ctrl+p', 'Ctrl+Shift+P'],
    ['meta+alt+shift+ctrl+x', 'Ctrl+Alt+Shift+Meta+X'],
    ['cmd+option+k', 'Alt+Meta+K'],
    ['Control+Return', 'Ctrl+Enter'],
    ['del', 'Delete'],
    ['esc', 'Escape'],
    ['f2', 'F2'],
    ['ctrl+f12', 'Ctrl+F12'],
    ['space', 'Space'],
    ['Alt+up', 'Alt+ArrowUp'],
    ['Ctrl++', 'Ctrl++'],
    ['+', '+'],
    ['ctrl+plus', 'Ctrl++'],
    ['shift+/', 'Shift+/'],
    ['ContextMenu', 'ContextMenu'],
    ['ctrl+pageDown', 'Ctrl+PageDown'],
    ['mediaPlayPause', 'MediaPlayPause'],
  ])('%j is %j', (text, expected) => {
    expect(parseKeyStroke(text)).toBe(expected);
  });

  it('maps Mod to Meta on macOS and Ctrl elsewhere', () => {
    expect(parseKeyStroke('Mod+S', true)).toBe('Meta+S');
    expect(parseKeyStroke('Mod+S', false)).toBe('Ctrl+S');
  });

  it.each(['', '   ', 'ctrl+', 'ctrl++shift', 'ctrl+a+b', 'shift+ctrl'])('rejects %j', (text) => {
    expect(parseKeyStroke(text)).toBeNull();
  });
});

describe('parseKeySequence', () => {
  it('parses chords', () => {
    expect(parseKeySequence('ctrl+k  ctrl+s')).toEqual(['Ctrl+K', 'Ctrl+S']);
    expect(parseKeySequence('F2')).toEqual(['F2']);
  });

  it('rejects empty and malformed sequences', () => {
    expect(parseKeySequence('  ')).toBeNull();
    expect(parseKeySequence('ctrl+k ctrl+')).toBeNull();
  });
});

describe('keyStrokeFromEvent', () => {
  it('uses physical letters and digits, so modified characters still match', () => {
    expect(keyStrokeFromEvent(event({ key: 'ß', code: 'KeyS', altKey: true }))).toBe('Alt+S');
    expect(keyStrokeFromEvent(event({ key: '!', code: 'Digit1', shiftKey: true }))).toBe('Shift+1');
    expect(
      keyStrokeFromEvent(event({ key: 's', code: 'KeyS', ctrlKey: true, shiftKey: true })),
    ).toBe('Ctrl+Shift+S');
  });

  it('names other keys like the binding syntax', () => {
    expect(keyStrokeFromEvent(event({ key: 'Delete', code: 'Delete' }))).toBe('Delete');
    expect(keyStrokeFromEvent(event({ key: ' ', code: 'Space', ctrlKey: true }))).toBe(
      'Ctrl+Space',
    );
    expect(keyStrokeFromEvent(event({ key: 'F5', code: 'F5', metaKey: true }))).toBe('Meta+F5');
    expect(keyStrokeFromEvent(event({ key: '/', code: 'Slash' }))).toBe('/');
  });

  it('ignores lone modifiers', () => {
    for (const key of ['Control', 'Shift', 'Alt', 'Meta'])
      expect(keyStrokeFromEvent(event({ key }))).toBeNull();
  });
});

describe('formatting and inspection', () => {
  it('formats Meta as Cmd on macOS', () => {
    expect(formatKeySequence(['Ctrl+K', 'Shift+Meta+S'], true)).toBe('Ctrl+K Shift+Cmd+S');
    expect(formatKeySequence(['Shift+Meta+S'], false)).toBe('Shift+Meta+S');
    expect(formatKeySequence(['Meta'], true)).toBe('Meta');
  });

  it('knows command modifiers and keys', () => {
    expect(hasCommandModifier('Ctrl+S')).toBe(true);
    expect(hasCommandModifier('Alt+Shift+R')).toBe(true);
    expect(hasCommandModifier('Shift+F10')).toBe(false);
    expect(hasCommandModifier('Delete')).toBe(false);
    expect(keyOf('Ctrl+Shift+P')).toBe('P');
    expect(keyOf('Ctrl++')).toBe('+');
  });

  it('detects macOS from the user agent', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)',
    );
    expect(isMacPlatform()).toBe(true);
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Windows NT 10.0)');
    expect(isMacPlatform()).toBe(false);
    vi.restoreAllMocks();
  });
});
