import type { PanelContext } from '../../../panel/context'
import type { AgentSummary, RegistryAgent } from '../types'
import { readChoices, writeChoices, type AddedAgent } from '../view/choices'
import { button, el } from '../view/dom'

/** Registry entries for the agents that come built in. */
const BUILTIN_REGISTRY_IDS: Record<string, string> = {
  claude: 'claude-acp',
  codex: 'codex-acp',
  copilot: 'github-copilot-cli',
}

/** Mounts the user's own choice of agents, kept in this browser. */
export function mount(pane: HTMLElement, panel: PanelContext): () => void {
  let disposed = false
  let registry: RegistryAgent[] | undefined
  let failure = ''

  const root = el('div', 'as-root')
  const own = el('ul', 'as-list')
  const search = el('input', 'cov-search')
  search.type = 'search'
  search.placeholder = 'Find an agent…'
  search.setAttribute('aria-label', 'Find an agent')
  search.addEventListener('input', renderRegistry)
  const others = el('div', 'as-registry')
  root.append(
    el('h2', 'as-title', 'Your agents'),
    el('p', 'as-hint', 'Offered when you choose Ask an agent. Saved in this browser.'),
    own,
    el('h2', 'as-title', 'Add an agent'),
    el('p', 'as-hint', 'From the Agent Client Protocol registry. Agents run on this machine with your permissions and can change files in this project.'),
    search,
    others,
    el('p', 'as-hint', 'Only agents that start through npx or uvx are listed. Others can be set up in the agents option.'),
  )
  pane.replaceChildren(root)

  const stop = panel.on('ready', () => {
    renderOwn()
    void loadRegistry()
  })
  renderOwn()
  void loadRegistry()

  return () => {
    disposed = true
    stop()
    pane.replaceChildren()
  }

  async function loadRegistry(): Promise<void> {
    if (!panel.rpcClient) return renderRegistry()
    failure = ''
    renderRegistry()
    try {
      const { agents } = await panel.rpcCall('component-highlighter:agent-registry') as { agents: RegistryAgent[] }
      registry = agents
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error)
    }
    if (disposed) return
    renderOwn()
    renderRegistry()
  }

  function render(): void {
    renderOwn()
    renderRegistry()
  }

  function renderOwn(): void {
    const { disabled, added } = readChoices()
    own.replaceChildren(
      ...panel.agents.map(agent => renderProjectAgent(agent, !disabled.includes(agent.id))),
      ...added.filter(({ id }) => !panel.agents.some(agent => agent.id === id)).map(renderAddedAgent),
    )
  }

  function renderProjectAgent({ id, name }: AgentSummary, isOn: boolean): HTMLElement {
    const row = el('li', 'as-row')
    const label = el('label', 'as-label')
    const toggle = el('input')
    toggle.type = 'checkbox'
    toggle.checked = isOn
    toggle.addEventListener('change', () => {
      const choices = readChoices()
      const disabled = choices.disabled.filter(item => item !== id)
      writeChoices({ ...choices, disabled: toggle.checked ? disabled : [...disabled, id] })
    })
    label.append(toggle, el('span', 'as-name', name))
    row.append(label, el('span', 'as-note', 'From this project'))
    return row
  }

  function renderAddedAgent({ id, name, version }: AddedAgent): HTMLElement {
    const row = el('li', 'as-row')
    const latest = registry?.find(agent => agent.id === id)
    row.append(el('span', 'as-name', name), el('span', 'as-note', version))
    if (latest && latest.version !== version) {
      row.append(button('ag-btn', `Update to ${latest.version}`, () => add(latest)))
    }
    const remove = button('ag-btn', 'Remove', () => {
      const choices = readChoices()
      writeChoices({ ...choices, added: choices.added.filter(agent => agent.id !== id) })
      render()
      search.focus()
    })
    remove.setAttribute('aria-label', `Remove ${name}`)
    row.append(remove)
    return row
  }

  function renderRegistry(): void {
    if (failure) {
      const message = el('div', 'as-failure', failure)
      message.setAttribute('role', 'alert')
      others.replaceChildren(message, button('ag-btn', 'Try again', () => { void loadRegistry() }))
      return
    }
    if (!registry) return others.replaceChildren(el('p', 'as-hint', 'Loading agents…'))
    const taken = new Set([
      ...panel.agents.flatMap(({ id }) => [id, BUILTIN_REGISTRY_IDS[id]]),
      ...readChoices().added.map(({ id }) => id),
    ])
    const query = search.value.trim().toLowerCase()
    const found = registry.filter(({ id, name, description }) =>
      !taken.has(id) && `${name} ${description}`.toLowerCase().includes(query))
    if (!found.length) return others.replaceChildren(el('p', 'as-hint', 'No agents found'))
    const list = el('ul', 'as-list')
    list.append(...found.map(renderRegistryAgent))
    others.replaceChildren(list)
  }

  function renderRegistryAgent(agent: RegistryAgent): HTMLElement {
    const row = el('li', 'as-row')
    const text = el('div', 'as-text')
    text.append(el('div', 'as-name', agent.name), el('div', 'as-description', agent.description))
    const action = button('ag-btn', 'Add', () => {
      add(agent)
      search.focus()
    })
    action.setAttribute('aria-label', `Add ${agent.name}`)
    row.append(text, el('span', 'as-note', agent.version), action)
    return row
  }

  function add({ id, name, version }: RegistryAgent): void {
    const choices = readChoices()
    writeChoices({ ...choices, added: [...choices.added.filter(agent => agent.id !== id), { id, name, version }] })
    render()
  }
}
