import { getSbTokenStyles } from '@storybook/experimental-devtools-ui'
import chatStyles from '../view/chat.css?raw'

/** Stylesheet for the box's shadow root. */
export const AGENT_BOX_STYLES = /* css */ `
  ${getSbTokenStyles()}

  :host { all: initial; }

  *, *::before, *::after {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  [hidden] { display: none !important; }

  ${chatStyles}

  .ab-outline {
    position: fixed;
    pointer-events: none;
    outline: 2px solid var(--sb-color-secondary);
    outline-offset: 1px;
  }

  .ab-box {
    position: fixed;
    display: flex;
    flex-direction: column;
    width: 380px;
    max-width: calc(100vw - 20px);
    overflow: hidden;
    font-family: var(--sb-font-sans);
    font-size: var(--sb-font-size-s1);
    line-height: 1.4;
    color: var(--sb-fgcolor-default);
    background: var(--sb-bgcolor-default);
    border: 1px solid var(--sb-bordercolor-default);
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
  }

  .ab-header {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 6px 6px 12px;
    border-bottom: 1px solid var(--sb-bordercolor-default);
    flex-shrink: 0;
  }

  .ab-title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-weight: var(--sb-font-weight-bold);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ab-link {
    padding: 4px 6px;
    font: inherit;
    color: var(--sb-fgcolor-accent);
    background: none;
    border: none;
    cursor: pointer;
  }

  .ab-link:hover { text-decoration: underline; }

  .ab-failure {
    padding: 8px 12px 0;
    color: var(--sb-fgcolor-negative);
  }

  .act-btn {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    color: var(--sb-fgcolor-muted);
    background: none;
    border: none;
    border-radius: var(--sb-border-radius);
    cursor: pointer;
  }

  .act-btn:hover { background: var(--sb-bgcolor-hover); }

  .ag-composer { border-top: none; }
  .ag-context { flex-wrap: wrap; }
  .ag-input { resize: none; }
  .ag-thumbnail { max-width: 36px; }

  :focus-visible {
    outline: 2px solid var(--sb-color-secondary);
    outline-offset: 1px;
  }
`
