import { CODE_ICON, DOCS_TAB_ICON, SB_LOGO_FULL } from '@storybook/experimental-devtools-ui'
import type { PanelContext } from '../../../panel/context'
import { esc } from '../../../panel/helpers'

/** Shows links to the project and framework documentation. */
export function mount(el: HTMLElement, panel: PanelContext): () => void {
  el.innerHTML = `
    <div class="about-root">
      <div class="about-logo">${SB_LOGO_FULL.replace('width="20" height="20"', 'width="48" height="48"')}</div>
      <div class="about-name">Storybook DevTools</div>
      <div class="about-version">@storybook/experimental-devtools</div>
      <a id="about-docs-link" class="about-link" href="${esc(panel.storybookDocsUrl)}" target="_blank" rel="noopener noreferrer">
        ${DOCS_TAB_ICON} Documentation
      </a>
      <a class="about-link" href="https://github.com/storybookjs/vite-plugin-experimental-storybook-devtools" target="_blank" rel="noopener noreferrer">
        ${CODE_ICON} View on GitHub
      </a>
    </div>`
  return panel.on('ready', () => {
    el.querySelector<HTMLAnchorElement>('#about-docs-link')!.href = panel.storybookDocsUrl
  })
}
