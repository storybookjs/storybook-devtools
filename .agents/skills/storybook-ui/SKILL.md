# Skill: storybook-ui

Use this skill when styling or reviewing the DevTools panel or context menu. Both use vanilla TypeScript and DOM APIs; do not introduce React or Emotion.

## Shared UI package

`packages/ui` (`@storybook/experimental-devtools-ui`) owns the shared tokens, SVG icons, and inline prop editor. Reuse its exports before introducing a helper.

The single token source is [`packages/ui/src/tokens.css`](../../../packages/ui/src/tokens.css). Update light and dark values there. Do not copy the token block into another surface or documentation.

## Style contexts

| Context | Token injection |
| --- | --- |
| Panel iframe (`packages/core/src/panel/panel.css`) | `@import '@storybook/experimental-devtools-ui/tokens.css';` uses `:root` |
| Shadow root (context menu or dock chrome) | `getSbTokenStyles()` scopes the same CSS to `:host` |
| Host page overlays | Shadow-root tokens are unavailable; use the corresponding token values directly |

The DevTools dock lives inside `<devframes-dock-embedded>` with a shadow root. The panel iframe is a separate document. The context menu owns a separate shadow root.

```ts
import { getSbTokenStyles } from '@storybook/experimental-devtools-ui'

const style = document.createElement('style')
style.textContent = getSbTokenStyles()
shadowRoot.prepend(style)
```

Document resets belong to `packages/core/src/panel/styles/base.css`; feature styling belongs beside the feature's panel code. Surface-specific overrides follow the shared token injection. The context menu preserves its darker muted-border contrast with a local dark-mode override.

## Styling

Use `--sb-*` variables for colors, typography, and spacing where tokens exist. Include dark-mode overrides when introducing a light-mode value.

```css
.dock-button {
  color: var(--sb-fgcolor-default);
  background: var(--sb-bgcolor-default);
  border: 1px solid var(--sb-bordercolor-default);
  border-radius: var(--sb-border-radius);
  font-family: var(--sb-font-sans);
  font-size: var(--sb-font-size-s2);
}

.dock-button:hover {
  background: var(--sb-bgcolor-hover);
  color: var(--sb-bar-hover);
}
```

Omit unavailable actions from the DOM instead of rendering disabled buttons. Keep existing element IDs, classes, and `data-tab` attributes stable for browser tests. Interactive elements need accessible labels.

## Review checklist

- Shared tokens are imported or injected, never duplicated.
- Both light and dark modes remain usable.
- Feature CSS stays scoped to its surface.
- Icons and prop editors reuse the UI package.
- No React, Emotion, or theming dependency is added.
- Compare built panel CSS before and after changes to token ownership.
