import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { CallbackKeys } from '@meridian/actions';
import { I18nService, msg } from '@meridian/core';
import { IconButton, ThemeService, VirtualViewport } from '@meridian/ui';
import { ViewContext } from '@meridian/windows';
import { FindMatch, findMatches, linePieces } from './find';
import { InputOutput, IOProvider, OutputLink } from './io';
import { ScrollIntoView, StickToBottom } from './output-directives';

/**
 * The Output window: one tab per {@link InputOutput}, with Clear, Word Wrap, Find (`Ctrl+F`, the
 * Find callback action) and Close Tab. Hyperlinks are buttons in the text, so they work with
 * the keyboard. Text is bound with `textContent` so that template whitespace never reaches the
 * preformatted output.
 *
 * Lines have a fixed height and only the visible ones are rendered. With Word Wrap, lines vary
 * in height, so all are rendered and the browser skips the work for those out of view.
 */
@Component({
  selector: 'mp-output-view',
  imports: [IconButton, ScrollIntoView, StickToBottom, VirtualViewport],
  template: `
    <div class="bar">
      @if (ios().length > 1) {
        <div class="tabs" role="tablist" [attr.aria-label]="text('meridian.output.tabs')">
          @for (io of ios(); track io; let i = $index) {
            <button
              type="button"
              role="tab"
              class="tab"
              [id]="id + '-tab-' + i"
              [attr.aria-selected]="io === selected()"
              [attr.aria-controls]="id + '-log'"
              [tabindex]="io === selected() ? 0 : -1"
              (click)="choose(io)"
              (keydown)="onTabKey($event, i)"
            >
              {{ io.name }}
            </button>
          }
        </div>
      } @else {
        <span class="title">{{ selected()?.name ?? '' }}</span>
      }
      <div class="tools" role="toolbar" [attr.aria-label]="text('meridian.output.tools')">
        <button
          mpIconButton
          type="button"
          icon="search"
          [label]="text('meridian.output.find')"
          [tooltip]="text('meridian.output.find') + ' (Ctrl+F)'"
          [disabled]="!selected()"
          (click)="openFind()"
        ></button>
        <button
          mpIconButton
          type="button"
          icon="wrap"
          [label]="text('meridian.output.wrap')"
          [pressed]="wrap()"
          (click)="wrap.set(!wrap())"
        ></button>
        <button
          mpIconButton
          type="button"
          icon="clear"
          [label]="text('meridian.output.clear')"
          [disabled]="!selected()"
          (click)="selected()?.clear()"
        ></button>
        <button
          mpIconButton
          type="button"
          icon="close"
          [label]="text('meridian.output.closeTab')"
          [disabled]="!selected()"
          (click)="selected()?.close()"
        ></button>
      </div>
    </div>
    @if (findOpen()) {
      <div class="find" role="search">
        <input
          #findInput
          type="search"
          [attr.aria-label]="text('meridian.output.findText')"
          [placeholder]="text('meridian.output.findText')"
          [value]="query()"
          (input)="setQuery($event)"
          (keydown)="onFindKey($event)"
        />
        <span class="count" aria-live="polite">{{ countText() }}</span>
        <button
          mpIconButton
          type="button"
          icon="chevron-up"
          [label]="text('meridian.output.previous')"
          [disabled]="matches().length === 0"
          (click)="move(-1)"
        ></button>
        <button
          mpIconButton
          type="button"
          icon="chevron-down"
          [label]="text('meridian.output.next')"
          [disabled]="matches().length === 0"
          (click)="move(1)"
        ></button>
        <button
          mpIconButton
          type="button"
          icon="close"
          [label]="text('meridian.output.closeFind')"
          (click)="closeFind()"
        ></button>
      </div>
    }
    <div
      #log
      #viewport="mpVirtualViewport"
      class="log"
      role="log"
      tabindex="0"
      [id]="id + '-log'"
      [class.wrap]="wrap()"
      [attr.aria-label]="selected()?.name ?? text('meridian.output.title')"
      [attr.aria-labelledby]="ios().length > 1 ? id + '-tab-' + selectedIndex() : null"
      [mpStickToBottom]="selected()?.lines()"
      [mpVirtualViewport]="wrap() ? 0 : rows().length"
      [mpVirtualRowHeight]="lineHeight()"
      [style.--mp-output-line.px]="lineHeight()"
    >
      <div class="spacer" role="none" [style.height.px]="wrap() ? null : viewport.totalHeight()">
        <div
          class="window"
          role="none"
          [style.transform]="wrap() ? null : 'translateY(' + viewport.offset() + 'px)'"
        >
          @for (row of visibleRows(); track row.id) {
            <div class="line">
              @for (piece of row.pieces; track $index) {
                @if (piece.link; as link) {
                  <button
                    type="button"
                    [class]="piece.classes"
                    [class.match]="piece.match !== null"
                    [class.current]="piece.match !== null && piece.match === current()"
                    [mpScrollIntoView]="piece.match !== null && piece.match === current()"
                    [textContent]="piece.text"
                    (click)="follow(link)"
                  ></button>
                } @else {
                  <span
                    [class]="piece.classes"
                    [class.match]="piece.match !== null"
                    [class.current]="piece.match !== null && piece.match === current()"
                    [mpScrollIntoView]="piece.match !== null && piece.match === current()"
                    [textContent]="piece.text"
                  ></span>
                }
              }
            </div>
          } @empty {
            <div class="empty">{{ text('meridian.output.empty') }}</div>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    :host {
      --mp-ansi-0: light-dark(#1e1e1e, #9a9a9a);
      --mp-ansi-1: light-dark(#b3261e, #f2857b);
      --mp-ansi-2: light-dark(#1d6b22, #7fcf86);
      --mp-ansi-3: light-dark(#7a5600, #e3c35a);
      --mp-ansi-4: light-dark(#0b5cad, #6aaef0);
      --mp-ansi-5: light-dark(#8a2d8a, #df8be0);
      --mp-ansi-6: light-dark(#0b6b73, #6fd3db);
      --mp-ansi-7: light-dark(#5a5a5a, #d0d0d0);
      display: flex;
      flex-direction: column;
      block-size: 100%;
      min-block-size: 0;
      background: var(--mp-color-surface);
    }
    .bar,
    .find {
      display: flex;
      align-items: center;
      gap: var(--mp-space-2);
      min-block-size: calc(var(--mp-control-height) + 4px);
      padding-inline: var(--mp-space-2);
      border-block-end: 1px solid var(--mp-color-border);
    }
    .tabs {
      display: flex;
      flex: 1;
      overflow-x: auto;
    }
    .title {
      flex: 1;
      padding-inline: var(--mp-space-2);
      color: var(--mp-color-text-muted);
    }
    .tab {
      padding: var(--mp-space-1) var(--mp-space-3);
      font: inherit;
      color: var(--mp-color-text-muted);
      background: transparent;
      border: 0;
      border-block-end: 2px solid transparent;
      white-space: nowrap;
    }
    .tab[aria-selected='true'] {
      color: var(--mp-color-text);
      border-block-end-color: var(--mp-color-accent);
    }
    .tools {
      display: flex;
    }
    .find input {
      flex: 0 1 240px;
      min-block-size: var(--mp-control-height);
      padding-inline: var(--mp-space-2);
      font: inherit;
      color: inherit;
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-control-border);
      border-radius: var(--mp-radius);
    }
    .count {
      min-inline-size: 6em;
      color: var(--mp-color-text-muted);
    }
    .log {
      flex: 1;
      min-block-size: 0;
      overflow: auto;
      padding: var(--mp-space-2) var(--mp-space-3);
      font-family: var(--mp-font-family-mono);
      font-size: var(--mp-font-size-small);
      line-height: var(--mp-output-line);
      white-space: pre;
    }
    .log.wrap {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .log:not(.wrap) .spacer {
      position: relative;
    }
    .log:not(.wrap) .window {
      position: absolute;
      inset-block-start: 0;
      inset-inline-start: 0;
      min-inline-size: 100%;
      inline-size: max-content;
    }
    .line {
      block-size: var(--mp-output-line);
    }
    .log.wrap .line {
      block-size: auto;
      min-block-size: var(--mp-output-line);
      content-visibility: auto;
      contain-intrinsic-block-size: auto var(--mp-output-line);
    }
    .err {
      color: var(--mp-color-danger);
    }
    .bold {
      font-weight: 700;
    }
    .c0,
    .c8 {
      color: var(--mp-ansi-0);
    }
    .c1,
    .c9 {
      color: var(--mp-ansi-1);
    }
    .c2,
    .c10 {
      color: var(--mp-ansi-2);
    }
    .c3,
    .c11 {
      color: var(--mp-ansi-3);
    }
    .c4,
    .c12 {
      color: var(--mp-ansi-4);
    }
    .c5,
    .c13 {
      color: var(--mp-ansi-5);
    }
    .c6,
    .c14 {
      color: var(--mp-ansi-6);
    }
    .c7,
    .c15 {
      color: var(--mp-ansi-7);
    }
    button.link {
      padding: 0;
      font: inherit;
      color: var(--mp-color-accent);
      text-decoration: underline;
      background: none;
      border: 0;
      cursor: pointer;
      white-space: inherit;
    }
    button.link.important {
      font-weight: 700;
    }
    .match {
      background: light-dark(#fff0a8, #5c4b00);
    }
    .match.current {
      outline: 2px solid var(--mp-color-focus);
    }
    .empty {
      color: var(--mp-color-text-muted);
      font-family: var(--mp-font-family);
    }
  `,
})
export class OutputView {
  private readonly provider = inject(IOProvider);
  private readonly i18n = inject(I18nService);
  private readonly view = inject(ViewContext, { optional: true });
  private readonly injector = inject(Injector);
  private readonly theme = inject(ThemeService);
  private readonly log = viewChild.required<ElementRef<HTMLElement>>('log');
  private readonly viewport = viewChild.required(VirtualViewport);
  private readonly findInput = viewChild<ElementRef<HTMLInputElement>>('findInput');
  private static nextId = 0;

  protected readonly id = `mp-output-${String(++OutputView.nextId)}`;
  protected readonly ios = this.provider.ios;
  protected readonly selected = this.provider.selected;
  protected readonly selectedIndex = computed(() => {
    const selected = this.selected();
    return selected ? this.ios().indexOf(selected) : -1;
  });

  /** Whether long lines wrap. */
  readonly wrap = signal(false);
  /** Whether the find bar is open. */
  readonly findOpen = signal(false);
  /** The search text. */
  readonly query = signal('');

  /** The matches of the search text in the selected tab. */
  readonly matches = computed(() =>
    this.findOpen() ? findMatches(this.selected()?.lines() ?? [], this.query()) : [],
  );

  /** The index of the current match, reset when the matches change. */
  readonly current = linkedSignal<readonly FindMatch[], number | null>({
    source: this.matches,
    computation: (matches) => (matches.length ? 0 : null),
  });

  protected readonly countText = computed(() => {
    const matches = this.matches();
    const current = this.current();
    if (!this.query()) return '';
    if (current === null) return this.text('meridian.output.noMatches');
    return this.i18n.format(
      msg('meridian.output.matchCount', { current: current + 1, total: matches.length }),
    );
  });

  protected readonly rows = computed(() => {
    const lines = this.selected()?.lines() ?? [];
    const matches = this.matches();
    let index = 0;
    return lines.map((line) => {
      const first = index;
      while (index < matches.length && matches[index]?.lineId === line.id) index++;
      return {
        id: line.id,
        pieces: linePieces(line, matches.slice(first, index), first),
      };
    });
  });

  /** The height of a line in pixels: the small font size at a line height of 1.45. */
  protected readonly lineHeight = computed(() => Math.round((this.theme.fontSize() - 1) * 1.45));

  /** The rows to render: those in view, or all of them with Word Wrap. */
  protected readonly visibleRows = computed(() => {
    const rows = this.rows();
    if (this.wrap()) return rows;
    const { start, end } = this.viewport().range();
    return rows.slice(start, end);
  });

  constructor() {
    // Bring the current match's line into view, so that it is rendered.
    effect(() => {
      const match = this.matches()[this.current() ?? -1];
      if (!match || this.wrap()) return;
      const index = untracked(() => this.selected()?.lines() ?? []).findIndex(
        (line) => line.id === match.lineId,
      );
      if (index < 0) return;
      untracked(() => {
        this.viewport().reveal(index);
      });
    });
    this.view?.actionMap.set(CallbackKeys.find, {
      enabled: () => this.selected() !== null,
      perform: () => {
        this.openFind();
      },
    });
  }

  /** Opens the find bar and focuses it. */
  openFind(): void {
    this.findOpen.set(true);
    afterNextRender(
      () => {
        this.findInput()?.nativeElement.select();
        this.findInput()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  /** Closes the find bar and returns the focus to the output. */
  closeFind(): void {
    this.findOpen.set(false);
    this.log().nativeElement.focus();
  }

  /** Moves to the next (`1`) or previous (`-1`) match, wrapping around. */
  move(delta: 1 | -1): void {
    const total = untracked(this.matches).length;
    if (total === 0) return;
    const current = untracked(this.current) ?? 0;
    this.current.set((current + delta + total) % total);
  }

  protected choose(io: InputOutput): void {
    this.provider.setSelected(io);
  }

  protected follow(link: OutputLink): void {
    link.onClick();
  }

  protected text(key: string): string {
    return this.i18n.format(msg(key));
  }

  protected setQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected onFindKey(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.move(event.shiftKey ? -1 : 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.closeFind();
    }
  }

  protected onTabKey(event: KeyboardEvent, index: number): void {
    const ios = untracked(this.ios);
    const target =
      event.key === 'ArrowRight'
        ? (index + 1) % ios.length
        : event.key === 'ArrowLeft'
          ? (index - 1 + ios.length) % ios.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? ios.length - 1
              : null;
    if (target === null) return;
    const io = ios[target];
    if (!io) return;
    event.preventDefault();
    this.provider.setSelected(io);
    const tabs = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>(
      '[role="tab"]',
    );
    afterNextRender(
      () => {
        tabs?.[target]?.focus();
      },
      { injector: this.injector },
    );
  }
}
