import { Component, computed, inject, input, OnInit } from '@angular/core';
import { I18nService, MessageRef, msg, ResolvedEntry } from '@meridian/core';
import { Icon } from '@meridian/ui';
import { TemplateChooser } from './template-chooser';

let nextId = 0;

/** Moves through a list with the arrow, Home and End keys. Returns the new index or `null`. */
function step(event: KeyboardEvent, index: number, length: number): number | null {
  if (length === 0) return null;
  switch (event.key) {
    case 'ArrowDown':
      return Math.min(index + 1, length - 1);
    case 'ArrowUp':
      return Math.max(index - 1, 0);
    case 'Home':
      return 0;
    case 'End':
      return length - 1;
    default:
      return null;
  }
}

/**
 * The first panel of the New… wizard: categories, the templates of the selected category, and
 * the selected template's description. Both lists are listboxes where selection follows the
 * arrow keys.
 */
@Component({
  selector: 'mp-choose-template-panel',
  imports: [Icon],
  template: `
    <div class="lists">
      <div class="list">
        <span class="label" [id]="id + '-categories'">{{
          text('meridian.dialogs.categories')
        }}</span>
        <div
          class="box"
          role="listbox"
          tabindex="0"
          [attr.aria-labelledby]="id + '-categories'"
          [attr.aria-activedescendant]="categoryIndex() >= 0 ? id + '-c' + categoryIndex() : null"
          (keydown)="onCategoryKey($event)"
        >
          @for (category of chooser().categories(); track category.id; let i = $index) {
            <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- the listbox owns the focus and the keys -->
            <div
              role="option"
              class="option"
              [id]="id + '-c' + i"
              [attr.aria-selected]="i === categoryIndex()"
              (click)="chooseCategory(category.id)"
            >
              <mp-icon name="folder" />
              <span>{{ format(category.displayName) }}</span>
            </div>
          }
        </div>
      </div>
      <div class="list">
        <span class="label" [id]="id + '-templates'">{{ text('meridian.dialogs.templates') }}</span>
        <div
          class="box"
          role="listbox"
          tabindex="0"
          [attr.aria-labelledby]="id + '-templates'"
          [attr.aria-activedescendant]="templateIndex() >= 0 ? id + '-t' + templateIndex() : null"
          (keydown)="onTemplateKey($event)"
        >
          @for (template of chooser().templates(); track template.path; let i = $index) {
            <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- the listbox owns the focus and the keys -->
            <div
              role="option"
              class="option"
              [id]="id + '-t' + i"
              [attr.aria-selected]="i === templateIndex()"
              (click)="chooseTemplate(template)"
            >
              <mp-icon [name]="iconOf(template)" />
              <span>{{ nameOf(template) }}</span>
            </div>
          }
        </div>
      </div>
    </div>
    <span class="label" [id]="id + '-description'">{{ text('meridian.dialogs.description') }}</span>
    <div class="description" [attr.aria-labelledby]="id + '-description'" role="region">
      {{ description() }}
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--mp-space-2);
    }
    .lists {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--mp-space-4);
    }
    .list {
      display: flex;
      flex-direction: column;
      gap: var(--mp-space-2);
      min-inline-size: 0;
    }
    .box,
    .description {
      background: var(--mp-color-background);
      border: 1px solid var(--mp-color-border);
      border-radius: var(--mp-radius);
    }
    .box {
      block-size: 150px;
      overflow: auto;
    }
    .option {
      display: flex;
      align-items: center;
      gap: var(--mp-space-2);
      padding: var(--mp-space-1) var(--mp-space-3);
      white-space: nowrap;
    }
    .option[aria-selected='true'] {
      background: var(--mp-color-selected);
    }
    .description {
      min-block-size: 3.5em;
      padding: var(--mp-space-2) var(--mp-space-3);
    }
  `,
})
export class ChooseTemplatePanel implements OnInit {
  readonly chooser = input.required<TemplateChooser>();
  private readonly i18n = inject(I18nService);
  protected readonly id = `mp-choose-template-${String(++nextId)}`;

  protected readonly categoryIndex = computed(() => {
    const current = this.chooser().currentCategory();
    return this.chooser()
      .categories()
      .findIndex((c) => c.id === current?.id);
  });

  protected readonly templateIndex = computed(() => {
    const selected = this.chooser().template();
    return this.chooser()
      .templates()
      .findIndex((t) => t.path === selected?.path);
  });

  protected readonly description = computed(() => {
    const description = this.chooser().template()?.attrs['description'] as MessageRef | undefined;
    return description ? this.i18n.format(description) : '';
  });

  ngOnInit(): void {
    if (!this.chooser().template()) this.selectFirstTemplate();
  }

  protected text(key: string): string {
    return this.i18n.format(msg(key));
  }

  protected format(ref: MessageRef): string {
    return this.i18n.format(ref);
  }

  protected nameOf(template: ResolvedEntry): string {
    return this.format((template.attrs['displayName'] as MessageRef | undefined) ?? template.id);
  }

  protected iconOf(template: ResolvedEntry): string {
    return (template.attrs['icon'] as string | undefined) ?? 'file';
  }

  protected chooseCategory(id: string): void {
    this.chooser().selectCategory(id);
    this.selectFirstTemplate();
  }

  protected chooseTemplate(template: ResolvedEntry): void {
    void this.chooser().selectTemplate(template);
  }

  protected onCategoryKey(event: KeyboardEvent): void {
    const categories = this.chooser().categories();
    const index = step(event, this.categoryIndex(), categories.length);
    const category = index === null ? undefined : categories[index];
    if (!category) return;
    event.preventDefault();
    this.chooseCategory(category.id);
  }

  protected onTemplateKey(event: KeyboardEvent): void {
    const templates = this.chooser().templates();
    const index = step(event, this.templateIndex(), templates.length);
    const template = index === null ? undefined : templates[index];
    if (!template) return;
    event.preventDefault();
    this.chooseTemplate(template);
  }

  private selectFirstTemplate(): void {
    const first = this.chooser().templates()[0];
    if (first) this.chooseTemplate(first);
  }
}
