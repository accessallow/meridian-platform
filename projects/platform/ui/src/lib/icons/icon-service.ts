import { computed, inject, Injectable, Signal } from '@angular/core';
import { ContributionRegistry, LogService } from '@meridian/core';

/** The colours an icon can have of its own, by design token. They adapt to the theme. */
export type IconColor = 'accent' | 'danger' | 'muted' | 'warning';

const COLORS: Readonly<Record<IconColor, string>> = {
  accent: 'var(--mp-color-accent)',
  danger: 'var(--mp-color-danger)',
  muted: 'var(--mp-color-text-muted)',
  warning: 'var(--mp-color-warning)',
};

/** A vector icon: SVG path data, stroked with the current color unless `filled`. */
export interface IconDefinition {
  /** Default `'0 0 24 24'`. */
  readonly viewBox?: string;
  readonly paths: readonly string[];
  /** Fill the paths instead of stroking them. */
  readonly filled?: boolean;
  /** For icons that show a state. Default: the colour of the text around it. */
  readonly color?: IconColor;
}

/** A reference to an icon by name, e.g. `'delete'`. */
export type IconRef = string;

/** Shown for a name no module defines. */
export const MISSING_ICON: IconDefinition = { paths: ['M5 5h14v14H5z', 'M5 5l14 14'] };

/**
 * Resolves icon names through the `Icons` registry folder. Entry attributes hold the icon data
 * (see {@link IconDefinition}), so icons are plain data and branding can replace any of them.
 */
@Injectable({ providedIn: 'root' })
export class IconService {
  private readonly registry = inject(ContributionRegistry);
  private readonly logger = inject(LogService).forSource('meridian.ui');
  private readonly reported = new Set<string>();

  /** The icon named `name`, or {@link MISSING_ICON}. Live: follows registry changes. */
  icon(name: IconRef): Signal<IconDefinition> {
    return computed(() => this.resolve(name));
  }

  /** The icon named `name` now. Reads signals. */
  resolve(name: IconRef): IconDefinition {
    const attrs = this.registry.entry(`Icons/${name}`)?.attrs;
    const paths = attrs?.['paths'];
    if (Array.isArray(paths) && paths.every((p) => typeof p === 'string')) {
      const viewBox = attrs?.['viewBox'];
      return {
        paths,
        ...(typeof viewBox === 'string' ? { viewBox } : {}),
        ...(attrs?.['filled'] === true ? { filled: true } : {}),
        ...(isIconColor(attrs?.['color']) ? { color: attrs['color'] } : {}),
      };
    }
    if (!this.reported.has(name)) {
      this.reported.add(name);
      this.logger.warn(`No module defines the icon "${name}".`);
    }
    return MISSING_ICON;
  }
}

/** The CSS colour of an icon, or `null` for the colour of the text around it. */
export function iconColor(icon: IconDefinition): string | null {
  return icon.color ? COLORS[icon.color] : null;
}

function isIconColor(value: unknown): value is IconColor {
  return typeof value === 'string' && Object.hasOwn(COLORS, value);
}
