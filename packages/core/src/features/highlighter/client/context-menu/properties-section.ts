import type { ComponentInstance } from '../../../../kernel/framework'
import {
  esc,
  classifyProp,
  renderObjectTree,
  propEditability,
} from '../prop-utils'
import { createPropEditor, type SetPropPayload } from '@storybook/experimental-devtools-ui'
import { CHEVRON_LEFT_ICON, CHEVRON_DOWN_ICON, PENCIL_ICON, RESET_ICON } from '@storybook/experimental-devtools-ui'

/** Renders the props table; returns the dismiss function for its value popovers. */
export function buildPropertiesSection(
  body: HTMLElement,
  shadow: ShadowRoot,
  instance: ComponentInstance,
  propEntries: [string, unknown][],
  recording: boolean,
): () => void {
  let propsCollapsed = false
  const propsSection = document.createElement('div')
  propsSection.className = 'props-section'

  // Header with title + collapse button
  const propsHeaderRow = document.createElement('div')
  propsHeaderRow.className = 'props-header'

  const propsTitle = document.createElement('div')
  propsTitle.className = 'props-title'
  propsTitle.innerHTML = `Properties${propEntries.length > 0 ? ` <span class="props-count">(${propEntries.length})</span>` : ''}`
  propsHeaderRow.appendChild(propsTitle)

  const collapseBtn = document.createElement('button')
  collapseBtn.className = 'icon-btn'
  collapseBtn.innerHTML = CHEVRON_DOWN_ICON
  collapseBtn.title = 'Toggle props visibility'
  if (propEntries.length > 0) {
    propsHeaderRow.appendChild(collapseBtn)
  }

  propsSection.appendChild(propsHeaderRow)

  // Props as a 2-column scrollable grid (key | value badge)
  const propsTable = document.createElement('div')
  propsTable.className = 'props-table'

  // Track active popover for dismissal
  let activePopover: HTMLDivElement | null = null
  const dismissPopover = () => {
    if (activePopover) {
      activePopover.remove()
      activePopover = null
    }
  }

  if (propEntries.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'empty-props'
    empty.style.cssText =
      'grid-column: 1/-1; padding: 12px; text-align: center;'
    empty.textContent = 'No props'
    propsTable.appendChild(empty)
  }

  /** Open an object/JSX popover near the badge with a copy button */
  function openViewerPopover(
    badge: HTMLElement,
    displayKey: string,
    raw: unknown,
  ) {
    dismissPopover()

    const popover = document.createElement('div')
    popover.className = 'obj-popover'

    // Header with title + copy button
    const headerEl = document.createElement('div')
    headerEl.className = 'obj-popover-header'

    const title = document.createElement('span')
    title.className = 'obj-title'
    title.textContent = displayKey
    headerEl.appendChild(title)

    const copyBtn = document.createElement('button')
    copyBtn.className = 'copy-btn'
    copyBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg> Copy`
    copyBtn.addEventListener('click', () => {
      const text = typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2)
      navigator.clipboard.writeText(text).then(() => {
        copyBtn.classList.add('copied')
        copyBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg> Copied!`
        setTimeout(() => {
          if (popover.isConnected) {
            copyBtn.classList.remove('copied')
            copyBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg> Copy`
          }
        }, 1500)
      })
    })
    headerEl.appendChild(copyBtn)
    popover.appendChild(headerEl)

    // Scrollable body
    const bodyEl = document.createElement('div')
    bodyEl.className = 'obj-popover-body'

    const content = document.createElement('pre')
    content.style.cssText = 'margin:0;white-space:pre-wrap;'
    if (typeof raw === 'string') {
      content.innerHTML = `<span class="obj-tree-str">${esc(raw)}</span>`
    } else {
      content.innerHTML = renderObjectTree(raw)
    }
    bodyEl.appendChild(content)
    popover.appendChild(bodyEl)

    shadow.appendChild(popover)
    activePopover = popover

    // Position near the badge
    requestAnimationFrame(() => {
      const badgeRect = badge.getBoundingClientRect()
      const popRect = popover.getBoundingClientRect()
      const vw = window.innerWidth
      const vh = window.innerHeight

      let left = badgeRect.right + 6
      let top = badgeRect.top

      if (left + popRect.width > vw - 10)
        left = badgeRect.left - popRect.width - 6
      if (top + popRect.height > vh - 10) top = vh - popRect.height - 10
      if (left < 10) left = 10
      if (top < 10) top = 10

      popover.style.left = `${left}px`
      popover.style.top = `${top}px`
    })

    // Close on click outside
    const closeHandler = (ev: Event) => {
      const path = ev.composedPath()
      if (!path.includes(popover) && ev.target !== badge) {
        popover.remove()
        if (activePopover === popover) activePopover = null
        shadow.removeEventListener('click', closeHandler)
        document.removeEventListener('click', closeHandler)
      }
    }
    setTimeout(() => {
      shadow.addEventListener('click', closeHandler)
      document.addEventListener('click', closeHandler)
    }, 0)
  }

  const COPY_ICON_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>`
  const CHECK_ICON_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`

  for (const [key, value] of propEntries) {
    const displayKey = key.startsWith('slot:') ? key.slice(5) : key
    const info = classifyProp(key, value)

    // Key cell
    const keyCell = document.createElement('div')
    keyCell.className = 'prop-key'
    keyCell.textContent = displayKey

    // Value cell
    const valCell = document.createElement('div')
    valCell.className = 'prop-val'

    const badge = document.createElement('span')
    badge.className = `badge ${info.typeClass}`
    badge.textContent = info.display

    // Show full value as native tooltip on hover when truncated
    if (info.display.length > 18) {
      badge.title = info.display
    }

    if (info.viewable && info.raw != null) {
      badge.style.cursor = 'pointer'
      badge.addEventListener('click', (e) => {
        e.stopPropagation()
        openViewerPopover(badge, displayKey, info.raw!)
      })
    }

    valCell.appendChild(badge)

    // Per-prop copy button (visible on hover)
    let propCopyBtnRef: HTMLButtonElement | null = null
    if (info.raw != null) {
      const propCopyBtn = document.createElement('button')
      propCopyBtnRef = propCopyBtn
      propCopyBtn.className = 'prop-copy-btn'
      propCopyBtn.innerHTML = COPY_ICON_SVG
      propCopyBtn.title = 'Copy value'
      propCopyBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        const text =
          typeof info.raw === 'string'
            ? info.raw
            : JSON.stringify(info.raw, null, 2)
        navigator.clipboard.writeText(text).then(() => {
          propCopyBtn.classList.add('copied')
          propCopyBtn.innerHTML = CHECK_ICON_SVG
          setTimeout(() => {
            if (propCopyBtn.isConnected) {
              propCopyBtn.classList.remove('copied')
              propCopyBtn.innerHTML = COPY_ICON_SVG
            }
          }, 1200)
        })
      })
      valCell.appendChild(propCopyBtn)
    }

    // ── Live value accessors ──
    // The captured `value` goes stale after an edit (the menu DOM isn't
    // rebuilt). Read the freshest serialized value + edited-state from the
    // live registry so re-opening the editor seeds the *current* value and the
    // reset button reflects reality.
    const readLiveValue = (): unknown => {
      const reg = (
        window as unknown as {
          __componentHighlighterRegistry?: Map<
            string,
            { serializedProps?: Record<string, unknown> }
          >
        }
      ).__componentHighlighterRegistry
      const sp = reg?.get(instance.id)?.serializedProps
      return sp && key in sp ? sp[key] : value
    }
    const isEdited = (): boolean =>
      (
        (
          window as unknown as {
            __componentHighlighterGetEditedProps?: (id: string) => string[]
          }
        ).__componentHighlighterGetEditedProps?.(instance.id) ?? []
      ).includes(key)
    const refreshBadge = () => {
      const i = classifyProp(key, readLiveValue())
      badge.textContent = i.display
      badge.title = i.display.length > 18 ? i.display : ''
      badge.classList.toggle('prop-edited', isEdited())
    }

    // ── Inline live editor (React: drives renderer.overrideProps) ──
    const canEdit =
      (
        window as unknown as {
          __componentHighlighterCanEditProps?: () => boolean
        }
      ).__componentHighlighterCanEditProps?.() ?? false
    const editability = propEditability(value)

    if (canEdit && editability.editable && !recording) {
      // Reset-to-original button — visible on hover, only when the prop
      // currently differs from its original value.
      const resetBtn = document.createElement('button')
      resetBtn.className = 'prop-reset-btn'
      resetBtn.innerHTML = RESET_ICON
      resetBtn.title = `Reset ${displayKey} to original`
      const refreshReset = () => {
        resetBtn.style.display = isEdited() ? '' : 'none'
      }
      resetBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        const reset = (
          window as unknown as {
            __componentHighlighterResetProp?: (
              id: string,
              path: Array<string | number>,
            ) => { ok: boolean; error?: string }
          }
        ).__componentHighlighterResetProp
        const res = reset?.(instance.id, [key]) ?? { ok: false }
        if (res.ok) {
          refreshBadge()
          refreshReset()
        }
      })
      valCell.appendChild(resetBtn)

      const editBtn = document.createElement('button')
      editBtn.className = 'prop-edit-btn'
      editBtn.innerHTML = PENCIL_ICON
      editBtn.title = `Edit ${displayKey} live`

      const openEditor = () => {
        badge.style.display = 'none'
        if (propCopyBtnRef) propCopyBtnRef.style.display = 'none'
        editBtn.style.display = 'none'
        resetBtn.style.display = 'none'

        // Seed from the CURRENT value, not the value captured at menu build.
        const current = readLiveValue()
        const currentKind = propEditability(current).kind

        let form: HTMLElement
        const closeEditor = () => {
          form?.remove()
          badge.style.display = ''
          if (propCopyBtnRef) propCopyBtnRef.style.display = ''
          editBtn.style.display = ''
          refreshReset()
        }

        form = createPropEditor({
          parent: valCell,
          value: current,
          kind: currentKind,
          classes: {
            form: 'prop-edit-form',
            input: 'prop-edit-input',
            textarea: 'prop-edit-textarea',
            actions: 'prop-edit-actions',
            save: 'prop-edit-save',
            cancel: 'prop-edit-cancel',
            error: 'prop-edit-error',
          },
          // In-page: drive React's renderer.overrideProps synchronously.
          onApply: (payload) => {
            const setProp = (
              window as unknown as {
                __componentHighlighterSetProp?: (
                  id: string,
                  path: Array<string | number>,
                  p: SetPropPayload,
                ) => { ok: boolean; error?: string }
              }
            ).__componentHighlighterSetProp
            return (
              setProp?.(instance.id, [key], payload) ?? {
                ok: false,
                error: 'Editor unavailable',
              }
            )
          },
          onApplied: () => {
            // Live app is the source of truth — re-read it for the badge.
            refreshBadge()
            closeEditor()
          },
          onCancel: closeEditor,
        })
      }

      editBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        openEditor()
      })
      valCell.appendChild(editBtn)

      // Initial badge/reset state (the prop may already be edited from a prior
      // interaction before this menu was (re)built).
      refreshBadge()
      refreshReset()
    }

    propsTable.appendChild(keyCell)
    propsTable.appendChild(valCell)
  }

  propsSection.appendChild(propsTable)

  collapseBtn.addEventListener('click', () => {
    propsCollapsed = !propsCollapsed
    propsTable.style.display = propsCollapsed ? 'none' : ''
    collapseBtn.innerHTML = propsCollapsed ? CHEVRON_LEFT_ICON : CHEVRON_DOWN_ICON
  })

  body.appendChild(propsSection)

  // Recording warning
  if (recording) {
    const warnEl = document.createElement('div')
    warnEl.className = 'recording-warning'
    warnEl.innerHTML = `<span class="recording-dot"></span> Recording in progress — stop recording first.`
    body.appendChild(warnEl)
  }
  return dismissPopover
}
