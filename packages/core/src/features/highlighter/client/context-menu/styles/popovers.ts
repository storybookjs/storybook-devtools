/** Value popover, recording warning, story form and empty state. */
export const POPOVER_STYLES = /* css */ `  /* ── Object viewer popover ─────────────── */
  .obj-popover {
    position: fixed;
    min-width: 260px;
    max-width: 360px;
    background: var(--sb-bgcolor-default);
    border: 1px solid var(--sb-bordercolor-default);
    border-radius: var(--sb-border-radius);
    z-index: 100;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
    font-family: var(--sb-font-mono);
    font-size: var(--sb-font-size-s1);
    line-height: 1.6;
    overflow: hidden;
    pointer-events: auto;
  }
  .obj-popover-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 14px 8px;
    border-bottom: 1px solid var(--sb-bordercolor-default);
  }
  .obj-popover-header .obj-title {
    font-weight: 700;
    color: var(--sb-fgcolor-default);
    font-size: var(--sb-font-size-s2);
    font-family: var(--sb-font-sans);
  }
  .copy-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: var(--sb-bgcolor-muted);
    border: 1px solid var(--sb-bordercolor-default);
    border-radius: var(--sb-border-radius);
    color: var(--sb-fgcolor-muted);
    cursor: pointer;
    padding: 3px 8px;
    font-size: var(--sb-font-size-s1);
    font-family: var(--sb-font-sans);
    transition: background 0.15s ease, color 0.15s ease;
  }
  .copy-btn:hover {
    background: var(--sb-bgcolor-hover);
    color: var(--sb-fgcolor-default);
  }
  .copy-btn.copied {
    color: var(--sb-fgcolor-positive);
    border-color: var(--sb-bordercolor-positive);
  }
  .obj-popover-body {
    max-height: 260px;
    overflow-y: auto;
    padding: 10px 14px 12px;
  }
  .obj-popover-body::-webkit-scrollbar {
    width: 4px;
  }
  .obj-popover-body::-webkit-scrollbar-thumb {
    background: var(--sb-bordercolor-muted);
    border-radius: 2px;
  }
  .obj-tree-key { color: var(--sb-syntax-key); }
  .obj-tree-str { color: var(--sb-syntax-string); }
  .obj-tree-num { color: var(--sb-syntax-number); }
  .obj-tree-bool { color: var(--sb-syntax-boolean); }
  .obj-tree-null { color: var(--sb-syntax-null); font-style: italic; }
  .obj-tree-punct { color: var(--sb-fgcolor-muted); }
  .obj-tree-toggle {
    cursor: pointer;
    user-select: none;
  }
  .obj-tree-toggle:hover {
    color: var(--sb-fgcolor-default);
  }


  /* ── Recording warning ─────────────────── */
  .recording-warning {
    color: var(--sb-fgcolor-negative);
    font-size: var(--sb-font-size-s1);
    margin-bottom: 10px;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .recording-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--sb-fgcolor-negative);
    flex-shrink: 0;
    animation: blink 1s step-start infinite;
  }
  @keyframes blink {
    50% { opacity: 0.2; }
  }

  /* ── Create Story section ──────────────── */
  .create-story-title {
    font-weight: 700;
    font-size: var(--sb-font-size-s2);
    color: var(--sb-fgcolor-default);
    margin-bottom: 12px;
  }
  .story-input-wrapper {
    position: relative;
    margin-bottom: 14px;
  }
  .story-input {
    width: 100%;
    padding: 10px 12px;
    background: var(--sb-bgcolor-muted);
    border: 1px solid var(--sb-bordercolor-default);
    border-radius: var(--sb-border-radius);
    color: var(--sb-fgcolor-default);
    font-size: var(--sb-font-size-s2);
    font-family: inherit;
    outline: none;
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
  }
  .story-input:focus {
    border-color: var(--sb-color-brand);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--sb-color-brand) 20%, transparent);
  }
  .story-input::placeholder {
    color: var(--sb-fgcolor-muted);
  }
  .story-label {
    position: absolute;
    top: -9px;
    left: 10px;
    background: var(--sb-bgcolor-default);
    padding: 1px 6px;
    font-size: var(--sb-font-size-s1);
    color: var(--sb-color-secondary);
    letter-spacing: 0.02em;
    line-height: 1.3;
    pointer-events: none;
    z-index: 1;
    border-radius: var(--sb-border-radius);
  }

  .btn-row {
    display: flex;
    gap: 8px;
  }
  .btn {
    flex: 1;
    padding: 10px 14px;
    border: none;
    border-radius: var(--sb-border-radius);
    font-size: var(--sb-font-size-s1);
    font-weight: 700;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
    font-family: inherit;
  }
  .btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .btn-save {
    background: var(--sb-color-secondary);
    color: var(--sb-fgcolor-inverse);
  }
  .btn-save:hover:not(:disabled) {
    background: color-mix(in srgb, white 12%, var(--sb-color-secondary));
  }
  .btn-save:focus-visible {
    outline: 2px solid var(--sb-color-secondary);
    outline-offset: 2px;
  }
  .btn-save.success {
    background: var(--sb-fgcolor-positive);
  }
  .btn-save.error {
    background: var(--sb-fgcolor-negative);
  }
  .btn-interactions {
    background: transparent;
    border: 1px solid var(--sb-color-secondary);
    color: var(--sb-color-secondary);
  }
  .btn-interactions:hover:not(:disabled) {
    background: var(--sb-bgcolor-hover);
  }
  .btn-interactions:focus-visible {
    outline: 2px solid var(--sb-color-secondary);
    outline-offset: 2px;
  }

  /* ── Empty state ───────────────────────── */
  .empty-props {
    color: var(--sb-fgcolor-muted);
    font-size: var(--sb-font-size-s1);
    padding: 4px 0;
    font-style: italic;
  }
`
