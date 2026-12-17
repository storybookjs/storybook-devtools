/** Story previews. */
export const STORIES_STYLES = /* css */ `
  .stories {
    margin-bottom: 16px;
  }
  .story-preview {
    display: block;
    width: 100%;
    height: 140px;
    padding: 0;
    overflow: hidden;
    background: var(--sb-bgcolor-default);
    border: 1px solid var(--sb-bordercolor-default);
    border-radius: var(--sb-border-radius);
    cursor: pointer;
  }
  .story-preview:hover {
    border-color: var(--sb-color-secondary);
  }
  .story-preview iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: none;
    pointer-events: none;
  }
  .story-names {
    display: flex;
    gap: 4px;
    margin-top: 8px;
    overflow-x: auto;
  }
  .story-name {
    flex-shrink: 0;
    padding: 4px 8px;
    font: inherit;
    color: var(--sb-fgcolor-muted);
    background: transparent;
    border: none;
    border-radius: var(--sb-border-radius);
    cursor: pointer;
  }
  .story-name:hover {
    background: var(--sb-bgcolor-hover);
  }
  .story-name[aria-pressed='true'] {
    font-weight: 700;
    color: var(--sb-color-secondary);
    background: color-mix(in srgb, var(--sb-color-secondary) 12%, transparent);
  }
  .story-preview:focus-visible,
  .story-name:focus-visible,
  .stories-start:focus-visible {
    outline: 2px solid var(--sb-color-secondary);
    outline-offset: -2px;
  }
  .stories-message {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 48px;
    padding: 8px 12px;
    color: var(--sb-fgcolor-muted);
    border: 1px solid var(--sb-bordercolor-default);
    border-radius: var(--sb-border-radius);
  }
  .stories-start {
    padding: 6px 10px;
    font: inherit;
    font-weight: 700;
    color: var(--sb-color-secondary);
    background: transparent;
    border: none;
    border-radius: var(--sb-border-radius);
    cursor: pointer;
  }
  .stories-start:hover {
    background: var(--sb-bgcolor-hover);
  }
`
