/** Kinds of editable prop the inline editor supports. */
export type EditKind =
  | 'string'
  | 'number'
  | 'boolean'
  | 'date'
  | 'json' // objects, arrays, null, undefined, or any pure JSON value

/** Payload sent to the runtime to apply a live prop override. */
export interface SetPropPayload {
  /** How to interpret the entered text. */
  kind: EditKind
  /** Raw text the user entered (interpreted by `kind`). */
  text: string
}

/** Pretty default text to seed the editor input for a given value. */
export function editInitialText(value: unknown, kind: EditKind): string {
  if (kind === 'date') {
    const iso = (value as { iso?: string })?.iso
    return typeof iso === 'string' ? iso : new Date().toISOString()
  }
  if (kind === 'string') return String(value ?? '')
  if (kind === 'number') return String(value ?? 0)
  if (kind === 'boolean') return value ? 'true' : 'false'
  // json
  if (value === undefined) return 'null'
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return 'null'
  }
}
