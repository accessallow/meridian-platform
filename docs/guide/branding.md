# Branding

Branding turns the platform into your product without forking platform code or strings: the
NetBeans branding overlay (ADR 013). CRM Studio's is `projects/crm/branding`.

## The `Branding` object

```ts
export const ACME_BRANDING: Branding = {
  applicationName: 'Acme Workbench',
  version: '2.1.0',
  tagline: 'Everything Acme in one place',
  favicon: LOGO_URI,               // a URL or data: URI
  splashImage: LOGO_URI,
  wordmark: { title: 'Acme', subtitle: 'Workbench' }, // optional
  icons: { bell: { paths: ['…'] }, 'acme-logo': { paths: ['…'] } },
  tokens: {
    light: { 'color-accent': '#7b3fb3', 'color-focus': '#7b3fb3' },
    dark: { 'color-accent': '#c39be8' },
  },
  messages: { en: { 'meridian.notifications.none': 'Nothing new.' } },
};

bootstrapMeridian({ branding: ACME_BRANDING, … });
```

| Field                                   | Changes                                                   |
| --------------------------------------- | --------------------------------------------------------- |
| `applicationName`, `version`, `tagline` | Window title, splash screen, Help › About                 |
| `favicon`, `splashImage`                | The page icon and the splash artwork                      |
| `wordmark`                              | The name in two parts, beside the splash artwork          |
| `icons`                                 | Replaces built-in or module icons by id, or adds new ones |
| `tokens`                                | Design tokens per theme (`--mp-<name>`)                   |
| `messages`                              | Any module's message by key, per locale                   |

An SVG as the splash artwork can serve both themes: `@media (prefers-color-scheme: dark)` inside it
follows the theme chosen in Options (ADR 042). Mission Control's `branding.ts` does this.

## Design tokens

Tokens are defined as data in `@meridian/ui` (`tokens.ts`): spacing, radius, font, and colours
for light, dark, high-contrast light and high-contrast dark. Override only what you need; the
user's theme choice (Options › Appearance) still applies.

Check your colours with the built-in contrast check, as CRM Studio's tests do:

```ts
expect(checkContrast({ ...LIGHT_TOKENS, ...ACME_BRANDING.tokens?.light })).toEqual([]);
expect(checkContrast({ ...DARK_TOKENS, ...ACME_BRANDING.tokens?.dark })).toEqual([]);
```

It checks WCAG 2.2 AA: text at 4.5:1 on every surface, and focus indicators and control borders
(`color-control-border`) at 3:1. `color-border` only divides panels and may stay subtle
(ADR 018).

## Messages

Every platform string is a message key with an English bundle. Find a key in the module's
`i18n/messages.en.ts` and override it in `messages`. Add locales the same way; users switch them
in Options › General.

## Icons

Icons are 24×24 stroke paths in the `Icons` registry folder. A branding icon wins over a module's
icon with the same id. Modules can also contribute icons through their layer, as `crm.branding`
does.

An icon has the colour of the text around it. One that shows a state can have its own: set `color`
to `accent`, `danger`, `muted` or `warning`. Give each state its own shape too, because not everyone
can tell the colours apart (ADR 034).
