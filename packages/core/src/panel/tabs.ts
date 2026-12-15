import type { ModuleUi, PanelContext } from './context'

/** Controls the rail and the active tab lifecycle. */
export interface PanelTabs {
  /** The first tab in rail order. */
  firstId: string | undefined
  /** Opens a contribution by ID. */
  openTab(id: string): Promise<void>
  /** Cleans up the active contribution. */
  dispose(): void
}

/** Renders tab contributions and mounts only the active one. */
export function createPanelTabs(
  app: HTMLElement,
  modules: readonly { name: string; ui?: ModuleUi }[],
  panel: PanelContext,
  onChange: (id: string) => void = () => {},
): PanelTabs {
  const tabs = modules.flatMap(module => module.ui?.panelTabs ?? [])
    .sort((a, b) => a.order - b.order)
  const rail = document.createElement('div')
  rail.className = 'rail'
  const content = document.createElement('div')
  content.className = 'tab-content'
  const views = new Map<string, { button: HTMLButtonElement; pane: HTMLElement }>()
  let active: string | undefined
  let cleanup: (() => void) | undefined
  let pending: Promise<void> | undefined
  let version = 0

  for (const tab of tabs) {
    if (tab.end) {
      const spacer = document.createElement('div')
      spacer.className = 'rail-spacer'
      rail.append(spacer)
    }
    const button = document.createElement('button')
    button.className = 'rail-btn'
    button.dataset['tab'] = tab.id
    if (tab.buttonId) button.id = tab.buttonId
    button.title = tab.title
    button.innerHTML = tab.icon
    button.addEventListener('click', () => { void openTab(tab.id) })
    rail.append(button)

    const pane = document.createElement('div')
    pane.className = 'tab-pane'
    pane.id = `pane-${tab.id}`
    content.append(pane)
    views.set(tab.id, { button, pane })
  }
  app.style.display = 'flex'
  app.style.flexDirection = 'row'
  app.style.height = '100%'
  app.append(rail, content)

  return {
    firstId: tabs[0]?.id,
    openTab,
    dispose() {
      version++
      cleanup?.()
      cleanup = undefined
      active = undefined
      pending = undefined
    },
  }

  async function openTab(id: string): Promise<void> {
    const tab = tabs.find(tab => tab.id === id)
    if (!tab) return
    if (id === active) return pending
    const request = ++version
    cleanup?.()
    cleanup = undefined
    active = id
    for (const [viewId, { button, pane }] of views) {
      button.classList.toggle('active', viewId === id)
      pane.classList.toggle('active', viewId === id)
    }
    onChange(id)
    pending = tab.load().then(({ mount }) => {
      if (request === version) cleanup = mount(views.get(id)!.pane, panel)
    }).catch(error => {
      if (request !== version) return
      active = undefined
      console.error(`Could not mount panel tab "${id}"`, error)
    })
    return pending
  }
}
