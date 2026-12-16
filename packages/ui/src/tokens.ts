import tokenStyles from './tokens.css?raw'

/** Design tokens scoped to a shadow root. */
export function getSbTokenStyles(): string {
  return tokenStyles.replaceAll(':root', ':host')
}
