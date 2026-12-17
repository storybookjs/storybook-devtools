/** Explains a failed capture to the user. */
export function describeError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'The screenshot was not allowed.'
    // The click that allows sharing expires after a few seconds.
    if (error.name === 'InvalidStateError') return 'The page was busy. Try the screenshot again.'
  }
  return error instanceof Error ? error.message : String(error)
}
