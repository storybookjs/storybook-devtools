import { getSbTokenStyles } from '@storybook/experimental-devtools-ui'

/** Host, breadcrumb and header row. */
export const BASE_STYLES = /* css */ `
  ${getSbTokenStyles()}

  :host {
    all: initial;
    display: block;
    pointer-events: none;
  }

  @media (prefers-color-scheme: dark) {
    :host {
      --sb-bordercolor-muted: hsl(0 0% 100% / 0.5);
    }
  }

  *, *::before, *::after {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  .panel {
    position: fixed;
    pointer-events: auto;
    font-family: var(--sb-font-sans);
    font-size: var(--sb-font-size-s1);
    color: var(--sb-fgcolor-default);
    line-height: 1.4;
    background: var(--sb-bgcolor-default);
    border-radius: 8px;
    width: 400px;
    max-width: 400px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
  }

  .panel-body {
    max-height: calc(100vh - 20px);
    padding: 16px 18px;
    overflow-y: auto;
  }

  /* ── Breadcrumb ────────────────────────── */
  .breadcrumb-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    margin-bottom: 6px;
    min-width: 0;
  }
  .breadcrumb {
    display: flex;
    align-items: center;
    flex-wrap: nowrap;
    gap: 2px;
    font-size: var(--sb-font-size-s1);
    color: var(--sb-fgcolor-muted);
    overflow: hidden;
    white-space: nowrap;
    font-family: inherit;
    min-width: 0;
    flex: 1;
  }
  .breadcrumb span {
    flex-shrink: 0;
  }
  .breadcrumb .sep {
    color: var(--sb-fgcolor-muted);
    font-size: 10px;
    margin: 0 1px;
  }
  .breadcrumb .file {
    color: var(--sb-fgcolor-muted);
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .breadcrumb-copy {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    margin-left: 4px;
    width: 18px;
    height: 18px;
    padding: 0;
    background: none;
    border: none;
    color: var(--sb-fgcolor-muted);
    cursor: pointer;
    transition: all 0.15s ease;
    opacity: 0;
    pointer-events: none;
    border-radius: var(--sb-border-radius);
  }
  .breadcrumb:hover .breadcrumb-copy {
    opacity: 1;
    pointer-events: auto;
  }
  .breadcrumb-copy:hover {
    color: var(--sb-fgcolor-default);
    background: var(--sb-bgcolor-hover);
  }
  .breadcrumb-copy.copied {
    color: var(--sb-fgcolor-positive);
  }

  /* ── Header row ────────────────────────── */
  .header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 16px;
  }
  .component-name {
    font-size: var(--sb-font-size-s2);
    font-weight: 700;
    color: var(--sb-fgcolor-default);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
    min-width: 0;
    padding-top: 4px;
  }
  .header-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .icon-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    padding: 0;
    background: transparent;
    border: none;
    border-radius: var(--sb-border-radius);
    color: var(--sb-fgcolor-muted);
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
    font-family: inherit;
  }
  .icon-btn:hover {
    background: var(--sb-bgcolor-hover);
    color: var(--sb-fgcolor-default);
  }


  .icon-btn.copy-prompt-btn.copied {
    color: var(--sb-fgcolor-positive);
  }

  .ask-agent {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    height: 32px;
    margin-bottom: 16px;
    font: inherit;
    font-weight: 700;
    color: var(--sb-color-secondary);
    background: color-mix(in srgb, var(--sb-color-secondary) 12%, transparent);
    border: none;
    border-radius: var(--sb-border-radius);
    cursor: pointer;
  }
  .ask-agent:hover {
    background: color-mix(in srgb, var(--sb-color-secondary) 20%, transparent);
  }
  .ask-agent:focus-visible {
    outline: 2px solid var(--sb-color-secondary);
    outline-offset: 2px;
  }
`
