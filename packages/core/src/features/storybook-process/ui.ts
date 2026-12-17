import { SB_TAB_ICON } from '@storybook/experimental-devtools-ui'
import type { ModuleUi } from '../../panel/context'

/** Storybook manager and navigation from story creation. */
export const storybookProcessUi: ModuleUi = {
  panelTabs: [{
    id: 'storybook',
    title: 'Storybook UI',
    icon: SB_TAB_ICON,
    order: 10,
    load: () => import('./panel/storybook-tab'),
  }],
  setup(panel) {
    type Visit = { relativeFilePath: string; preferredStoryName?: string }
    const visit = (data: Visit): void => {
      void import('./panel/navigation').then(({ visitStory }) =>
        visitStory(panel, data.relativeFilePath, data.preferredStoryName),
      ).catch(error => console.warn('Could not open the Storybook story', error))
    }

    const stopAction = panel.onAction('component-highlighter:do-visit-story', visit)
    let stopVisit: (() => void) | undefined
    let disposed = false
    const stopReady = panel.on('ready', () => {
      void panel.sharedState?.get('component-highlighter:pending-visit').then(store => {
        if (disposed) return
        const consume = ({ value }: { value: Visit | null }): void => {
          if (!value) return
          store.mutate(draft => { draft.value = null })
          visit(value)
        }
        stopVisit = store.on('updated', consume)
        consume(store.value())
      }).catch(() => {})
    })
    return () => {
      disposed = true
      stopReady()
      stopAction()
      stopVisit?.()
    }
  },
}
