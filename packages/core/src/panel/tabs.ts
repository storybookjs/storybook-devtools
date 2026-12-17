import type { ModuleUi, PanelContext, PanelTab } from './context'

/** Controls the active tab lifecycle. */
export interface PanelTabs {
  /** Opens a contribution by ID. Resolves to whether the host offers it. */
  openTab(id: string): Promise<boolean>
  /** Cleans up the active contribution. */
  dispose(): void
}

/** Mounts only the active tab; the Storybook dock group chooses it. */
export function createPanelTabs(
  app: HTMLElement,
  modules: readonly { name: string; ui?: ModuleUi }[],
  panel: PanelContext,
  onChange: (id: string) => void = () => {},
): PanelTabs {
  const tabs = modules.flatMap(module => module.ui?.panelTabs ?? [])
  const panes = new Map<string, HTMLElement>()
  let active: string | undefined
  let cleanup: (() => void) | undefined
  let pending: Promise<void> | undefined
  let version = 0

  app.className = 'tab-content'
  for (const tab of tabs) {
    const pane = document.createElement('div')
    pane.className = 'tab-pane'
    pane.id = `pane-${tab.id}`
    app.append(pane)
    panes.set(tab.id, pane)
  }

  return {
    async openTab(id) {
      const tab = tabs.find(tab => tab.id === id)
      if (!tab) return false
      if (id !== active) pending = show(tab)
      await pending
      return true
    },
    dispose() {
      version++
      cleanup?.()
      cleanup = undefined
      active = undefined
      app.replaceChildren()
    },
  }

  async function show(tab: PanelTab): Promise<void> {
    const request = ++version
    cleanup?.()
    cleanup = undefined
    active = tab.id
    for (const [id, pane] of panes) pane.classList.toggle('active', id === tab.id)
    onChange(tab.id)
    try {
      const { mount } = await tab.load()
      if (request === version) cleanup = mount(panes.get(tab.id)!, panel)
    } catch (error) {
      if (request !== version) return
      active = undefined
      console.error(`Could not mount panel tab "${tab.id}"`, error)
    }
  }
}
