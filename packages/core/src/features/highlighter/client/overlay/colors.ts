
export const OVERLAY_Z_INDEX = {
  container: 2147483000,
  menu: 2147483647,
} as const

// Host-page overlays cannot consume shadow-root tokens.
export const COLORS = {
  uncovered: { stroke: '#006DEB', bg: 'rgba(0, 109, 235, 0.05)', selectedBg: 'rgba(0, 109, 235, 0.2)' }, // --sb-color-secondary
  covered: { stroke: '#FF4785', bg: 'rgba(255, 71, 133, 0.05)', selectedBg: 'rgba(255, 71, 133, 0.2)' }, // --sb-color-brand
}
