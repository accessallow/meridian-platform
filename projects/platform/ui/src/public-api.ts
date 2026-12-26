/*
 * Public API surface of @meridian/ui.
 */

export { uiModule } from './lib/ui-module';
export { ThemeStyles } from './lib/theme/theme-styles';
export {
  FONT_SIZE_RANGE,
  ThemeService,
  type BrandTokens,
  type Density,
  type ThemeMode,
} from './lib/theme/theme-service';
export {
  BASE_TOKENS,
  checkContrast,
  COMFORTABLE_TOKENS,
  CONTRAST_REQUIREMENTS,
  contrastRatio,
  DARK_TOKENS,
  declarations,
  HIGH_CONTRAST_DARK_TOKENS,
  HIGH_CONTRAST_LIGHT_TOKENS,
  LIGHT_TOKENS,
  platformThemeCss,
  relativeLuminance,
  themeRules,
  type ContrastRequirement,
  type TokenSet,
} from './lib/theme/tokens';
export { Icon } from './lib/icons/icon';
export {
  IconService,
  MISSING_ICON,
  type IconColor,
  type IconDefinition,
  type IconRef,
} from './lib/icons/icon-service';
export { BUILTIN_ICONS } from './lib/icons/builtin-icons';
export { Button, IconButton } from './lib/button/button';
export { CanvasPainter, type Painter } from './lib/canvas/canvas-painter';
export { VirtualViewport } from './lib/virtual/virtual-viewport';
