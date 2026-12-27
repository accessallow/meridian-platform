import { Component, input } from '@angular/core';
import { Tone, TONES } from './tones';

/** A cell: text, with a tone when it says how something is, or a bar for a part of a whole. */
export type Cell =
  | string
  | { readonly text: string; readonly tone?: Tone }
  | { readonly part: number; readonly tone: Tone; readonly text: string };

export interface Column {
  readonly name: string;
  readonly numeric?: boolean;
}

export interface Row {
  readonly id: string;
  readonly cells: readonly Cell[];
  /** The row that something is happening in. */
  readonly active?: boolean;
}

/** A dense table. */
@Component({
  selector: 'mc-data-table',
  template: `
    <table [attr.aria-label]="label()">
      <thead>
        <tr>
          @for (column of columns(); track column.name) {
            <th scope="col" [class.numeric]="column.numeric">{{ column.name }}</th>
          }
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track row.id) {
          <tr [class.active]="row.active">
            @for (cell of row.cells; track $index) {
              <td [class.numeric]="columns()[$index]?.numeric" [class]="tone(cell)">
                @if (part(cell); as bar) {
                  <span class="bar" role="img" [attr.aria-label]="text(cell)"
                    ><span [style.inline-size.%]="bar.percent"></span
                  ></span>
                } @else {
                  {{ text(cell) }}
                }
              </td>
            }
          </tr>
        }
      </tbody>
    </table>
  `,
  styles: `
    ${TONES}
    table {
      inline-size: 100%;
      border-collapse: collapse;
      font-variant-numeric: tabular-nums;
    }
    th {
      padding: 0 6px 3px;
      color: var(--mp-color-text-muted);
      font-size: var(--mp-font-size-small);
      font-weight: 400;
      text-align: start;
      border-block-end: 1px solid var(--mp-color-border);
    }
    td {
      padding: 2px 6px;
      color: var(--tone, var(--mp-color-text));
      white-space: nowrap;
    }
    td:not(.plain) {
      font-weight: 600;
    }
    .numeric {
      text-align: end;
    }
    .active {
      background: color-mix(in srgb, var(--mp-color-accent) 16%, transparent);
    }
    .bar {
      display: block;
      min-inline-size: 48px;
      block-size: 6px;
      overflow: hidden;
      background: var(--mp-color-border);
      border-radius: 3px;
    }
    .bar > span {
      display: block;
      block-size: 100%;
      background: var(--tone);
    }
  `,
})
export class DataTable {
  readonly label = input.required<string>();
  readonly columns = input.required<readonly Column[]>();
  readonly rows = input.required<readonly Row[]>();

  protected tone(cell: Cell): Tone {
    return typeof cell === 'string' ? 'plain' : (cell.tone ?? 'plain');
  }

  protected text(cell: Cell): string {
    return typeof cell === 'string' ? cell : cell.text;
  }

  protected part(cell: Cell): { readonly percent: number } | null {
    return typeof cell !== 'string' && 'part' in cell
      ? { percent: Math.max(0, Math.min(1, cell.part)) * 100 }
      : null;
  }
}
