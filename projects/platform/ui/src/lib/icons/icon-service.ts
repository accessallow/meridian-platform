import { computed, inject, Injectable, Signal } from '@angular/core';
import { ContributionRegistry, LogService } from '@meridian/core';

/** A vector icon: SVG path data, stroked with the current color unless `filled`. */
export interface IconDefinition {
  /** Default `'0 0 24 24'`. */
  readonly viewBox?: string;
  readonly paths: readonly string[];
  /** Fill the paths instead of stroking them. */
  readonly filled?: boolean;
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
      };
    }
    if (!this.reported.has(name)) {
      this.reported.add(name);
      this.logger.warn(`No module defines the icon "${name}".`);
    }
    return MISSING_ICON;
  }
}
