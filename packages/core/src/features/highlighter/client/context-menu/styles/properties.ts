/** Properties section, props grid and value badges. */
export const PROPERTIES_STYLES = /* css */ `  /* ── Properties section ────────────────── */
  .props-section {
    margin-bottom: 4px;
  }
  .props-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
  }
  .props-title {
    font-weight: 700;
    font-size: var(--sb-font-size-s2);
    color: var(--sb-fgcolor-default);
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .props-count {
    font-weight: 400;
    color: var(--sb-fgcolor-muted);
    font-size: var(--sb-font-size-s2);
  }

  /* ── Props grid (scrollable 2-column table) ─── */
  .props-table {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 1px;
    max-height: 200px;
    overflow-y: auto;
    border-radius: var(--sb-border-radius);
    background: var(--sb-bgcolor-app);
    border: 1px solid var(--sb-bordercolor-default);
  }
  .props-table::-webkit-scrollbar {
    width: 4px;
  }
  .props-table::-webkit-scrollbar-track {
    background: transparent;
  }
  .props-table::-webkit-scrollbar-thumb {
    background: var(--sb-bordercolor-muted);
    border-radius: 2px;
  }
  .prop-key {
    padding: 6px 12px;
    font-family: var(--sb-font-mono);
    font-size: var(--sb-font-size-s1);
    color: var(--sb-fgcolor-muted);
    white-space: nowrap;
    background: var(--sb-bgcolor-app);
    display: flex;
    align-items: center;
  }
  .prop-val {
    padding: 5px 8px;
    background: var(--sb-bgcolor-default);
    display: flex;
    align-items: center;
    gap: 4px;
    overflow: hidden;
    position: relative;
  }
  .prop-copy-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    margin-left: auto;
    width: 22px;
    height: 22px;
    padding: 0;
    background: transparent;
    border: none;
    border-radius: var(--sb-border-radius);
    color: var(--sb-fgcolor-muted);
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
    opacity: 0;
    pointer-events: none;
  }
  .prop-val:hover .prop-copy-btn {
    opacity: 1;
    pointer-events: auto;
  }
  .prop-copy-btn:hover {
    background: var(--sb-bgcolor-hover);
    color: var(--sb-fgcolor-default);
  }
  .prop-copy-btn.copied {
    color: var(--sb-fgcolor-positive);
  }
  .prop-edit-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 22px;
    height: 22px;
    padding: 0;
    background: transparent;
    border: none;
    border-radius: var(--sb-border-radius);
    color: var(--sb-fgcolor-muted);
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
    opacity: 0;
    pointer-events: none;
  }
  .prop-val:hover .prop-edit-btn {
    opacity: 1;
    pointer-events: auto;
  }
  .prop-edit-btn:hover {
    background: var(--sb-bgcolor-hover);
    color: var(--sb-color-secondary, var(--sb-fgcolor-default));
  }
  .prop-reset-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 22px;
    height: 22px;
    padding: 0;
    background: transparent;
    border: none;
    border-radius: var(--sb-border-radius);
    color: var(--sb-fgcolor-muted);
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
    opacity: 0;
    pointer-events: none;
  }
  .prop-val:hover .prop-reset-btn {
    opacity: 1;
    pointer-events: auto;
  }
  .prop-reset-btn:hover {
    background: var(--sb-bgcolor-hover);
    color: var(--sb-color-warning, var(--sb-fgcolor-default));
  }
  .prop-edit-form {
    display: flex;
    align-items: center;
    gap: 4px;
    width: 100%;
    flex-wrap: wrap;
  }
  .prop-edit-input,
  .prop-edit-textarea {
    flex: 1 1 auto;
    min-width: 90px;
    font-family: var(--sb-font-mono);
    font-size: 11px;
    padding: 3px 6px;
    background: var(--sb-input-background, var(--sb-bgcolor-default));
    color: var(--sb-input-color, var(--sb-fgcolor-default));
    border: 1px solid var(--sb-input-border, var(--sb-color-border));
    border-radius: var(--sb-input-border-radius, 4px);
    outline: none;
  }
  .prop-edit-textarea {
    min-height: 60px;
    resize: vertical;
    white-space: pre;
  }
  .prop-edit-input:focus,
  .prop-edit-textarea:focus {
    border-color: var(--sb-color-secondary, #029cfd);
  }
  .prop-edit-actions {
    display: flex;
    gap: 4px;
  }
  .prop-edit-save,
  .prop-edit-cancel {
    font-size: 11px;
    padding: 3px 8px;
    border-radius: 4px;
    border: 1px solid transparent;
    cursor: pointer;
  }
  .prop-edit-save {
    background: var(--sb-color-secondary, #029cfd);
    color: #fff;
  }
  .prop-edit-cancel {
    background: transparent;
    color: var(--sb-fgcolor-muted);
    border-color: var(--sb-color-border);
  }
  .prop-edit-error {
    flex: 1 0 100%;
    color: var(--sb-fgcolor-negative, #d9304f);
    font-size: 10px;
  }
  .badge.prop-edited {
    outline: 1px dashed var(--sb-color-secondary, #029cfd);
  }

  /* ── Value badge (the colored chip) ──── */
  .badge {
    display: inline-block;
    font-family: var(--sb-font-mono);
    font-size: var(--sb-font-size-s1);
    padding: 2px 8px;
    border-radius: var(--sb-border-radius);
    white-space: nowrap;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
    vertical-align: middle;
  }
  .badge.str {
    color: var(--sb-syntax-string);
    background: color-mix(in srgb, var(--sb-syntax-string) 12%, var(--sb-bgcolor-muted));
  }
  .badge.num {
    color: var(--sb-syntax-number);
    background: color-mix(in srgb, var(--sb-syntax-number) 12%, var(--sb-bgcolor-muted));
  }
  .badge.bool {
    color: var(--sb-syntax-boolean);
    background: color-mix(in srgb, var(--sb-syntax-boolean) 12%, var(--sb-bgcolor-muted));
  }
  .badge.fn {
    color: var(--sb-syntax-function);
    background: color-mix(in srgb, var(--sb-syntax-function) 12%, var(--sb-bgcolor-muted));
  }
  .badge.jsx {
    color: var(--sb-syntax-function);
    background: color-mix(in srgb, var(--sb-syntax-function) 12%, var(--sb-bgcolor-muted));
  }
  .badge.slot {
    color: var(--sb-fgcolor-positive);
    background: var(--sb-bgcolor-positive);
  }
  .badge.obj {
    color: var(--sb-syntax-key);
    background: color-mix(in srgb, var(--sb-syntax-key) 12%, var(--sb-bgcolor-muted));
    cursor: pointer;
    transition: background 0.15s ease;
  }
  .badge.obj:hover {
    background: color-mix(in srgb, var(--sb-syntax-key) 20%, var(--sb-bgcolor-muted));
  }
  .badge.null {
    color: var(--sb-syntax-null);
    background: var(--sb-bgcolor-muted);
    font-style: italic;
  }

`
