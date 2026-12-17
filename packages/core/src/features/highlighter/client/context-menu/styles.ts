import { BASE_STYLES } from './styles/base'
import { POPOVER_STYLES } from './styles/popovers'
import { STORIES_STYLES } from './styles/stories'
import { PROPERTIES_STYLES } from './styles/properties'

/** Stylesheet injected into the context menu's shadow root. */
export const STYLES = BASE_STYLES + STORIES_STYLES + PROPERTIES_STYLES + POPOVER_STYLES
