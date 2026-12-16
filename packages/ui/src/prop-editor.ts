import { type EditKind, type SetPropPayload, editInitialText } from './prop-editor-values'

/** Result of applying an edit. `undefined`/void is treated as success. */
export interface PropEditResult {
  /** Whether the edit was accepted. */
  ok: boolean
  /** Error shown beside the input. */
  error?: string
}

/** CSS class names for the editor's elements (consumer-specific styling). */
export interface PropEditorClassNames {
  /** Editor container. */
  form: string
  /** Single-line input or select. */
  input: string
  /** Multiline JSON input. */
  textarea: string
  /** Action button container. */
  actions: string
  /** Apply button. */
  save: string
  /** Cancel button. */
  cancel: string
  /** Inline error message. */
  error: string
}

/** Value, styling, and callbacks for one inline editor. */
export interface PropEditorOptions {
  /** Element the editor form is appended to. */
  parent: HTMLElement
  /** Current (serialized) value being edited. */
  value: unknown
  /** How to interpret/seed the input. */
  kind: EditKind
  /** Consumer-specific element classes. */
  classes: PropEditorClassNames
  /** Apply label; defaults to "Apply". */
  saveLabel?: string
  /** Cancel label; defaults to "Cancel". */
  cancelLabel?: string
  /** Return a failure to keep the form open with an inline error. */
  onApply: (
    payload: SetPropPayload,
  ) => PropEditResult | void | Promise<PropEditResult | void>
  /** Called once after a successful apply (caller tears down / re-renders). */
  onApplied?: (payload: SetPropPayload) => void
  /** Called when the user cancels (Escape / Cancel button). */
  onCancel: () => void
}

/** Append and focus the editor; the caller owns its removal. */
export function createPropEditor(opts: PropEditorOptions): HTMLElement {
  const { parent, value, kind, classes } = opts

  const form = document.createElement('div')
  form.className = classes.form

  let inputEl: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  const initial = editInitialText(value, kind)

  if (kind === 'boolean') {
    const sel = document.createElement('select')
    sel.className = classes.input
    sel.innerHTML = `<option value="true">true</option><option value="false">false</option>`
    sel.value = initial
    inputEl = sel
  } else if (kind === 'json') {
    const ta = document.createElement('textarea')
    ta.className = classes.textarea
    ta.value = initial
    ta.spellcheck = false
    inputEl = ta
  } else {
    const inp = document.createElement('input')
    inp.className = classes.input
    inp.type = kind === 'number' ? 'number' : 'text'
    inp.value = initial
    inputEl = inp
  }
  form.appendChild(inputEl)

  const actions = document.createElement('div')
  actions.className = classes.actions
  const saveBtn = document.createElement('button')
  saveBtn.className = classes.save
  saveBtn.textContent = opts.saveLabel ?? 'Apply'
  const cancelBtn = document.createElement('button')
  cancelBtn.className = classes.cancel
  cancelBtn.textContent = opts.cancelLabel ?? 'Cancel'
  actions.appendChild(saveBtn)
  actions.appendChild(cancelBtn)
  form.appendChild(actions)

  const errEl = document.createElement('div')
  errEl.className = classes.error
  errEl.style.display = 'none'
  form.appendChild(errEl)

  const apply = async (): Promise<void> => {
    const text = 'value' in inputEl ? String(inputEl.value) : ''
    const payload: SetPropPayload = { kind, text }
    let res: PropEditResult | void
    try {
      res = await opts.onApply(payload)
    } catch (e) {
      res = { ok: false, error: (e as Error).message }
    }
    if (res && res.ok === false) {
      errEl.textContent = res.error || 'Failed to apply'
      errEl.style.display = ''
      return
    }
    opts.onApplied?.(payload)
  }

  saveBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    void apply()
  })
  cancelBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    opts.onCancel()
  })
  inputEl.addEventListener('keydown', (e) => {
    const ke = e as KeyboardEvent
    if (ke.key === 'Enter' && kind !== 'json') {
      e.preventDefault()
      void apply()
    } else if (ke.key === 'Escape') {
      e.preventDefault()
      opts.onCancel()
    }
  })

  parent.appendChild(form)
  inputEl.focus()
  return form
}
