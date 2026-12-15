import type { PanelContext } from '../../../panel/context'
import { propEditability } from '../client/prop-utils'
import { createPropEditor } from '@storybook/experimental-devtools-ui'
import { fetchRegistry } from '../../coverage/panel/create-stories'
import { RESET_ICON, PENCIL_ICON } from '@storybook/experimental-devtools-ui'
import { type RegistryInstance } from '../../../panel/types'

/** Fills the Properties tab with the instance's serialized props. */
export function buildPropertiesSection(panel: PanelContext, comp: RegistryInstance, propertiesPanel: HTMLElement): void {
  // serializedProps is the single RPC-safe representation for every framework
  // (React markers, Vue/Svelte already-serialized values).
  const displayProps = comp.serializedProps || {}
  const propsEntries = Object.entries(displayProps)
  if (propsEntries.length > 0) {
    const propsSection = document.createElement('div')
    propsSection.className = 'hl-section'

    const propsHdr = document.createElement('div')
    propsHdr.className = 'hl-section-hdr'
    propsHdr.innerHTML = `<span class="hl-section-title">Properties <span class="cov-section-count">${propsEntries.length}</span></span>`
    propsSection.appendChild(propsHdr)

    const propsTable = document.createElement('div')
    propsTable.className = 'hl-props-table'

    for (const [key, initialValue] of propsEntries) {
      const row = document.createElement('div')
      row.className = 'hl-prop-row'

      const label = document.createElement('div')
      label.className = 'hl-prop-key'
      label.textContent = key

      const val = document.createElement('div')
      val.className = 'hl-prop-val'

      // The value captured when the panel was built goes stale after an edit
      // (the app pushes the new value back via the registry shared state, with
      // a short debounce). Read the freshest value + edited-state from the
      // registry so re-opening the editor seeds the *current* value and the
      // reset button reflects reality.
      const liveInstance = () => fetchRegistry(panel).find((i) => i.id === comp.id)
      const liveValue = (): unknown => {
        const sp = liveInstance()?.serializedProps
        return sp && key in sp ? sp[key] : initialValue
      }
      const isEdited = (): boolean =>
        (liveInstance()?.editedProps ?? []).includes(key)

      // Read-only renderer for the current value (+ edit / reset affordances).
      const renderValue = () => {
        val.innerHTML = ''
        const value = liveValue()
        const isObj = value && typeof value === 'object'
        const isFunction =
          isObj && (value as Record<string, unknown>)['__isFunction']
        const isJSX = isObj && (value as Record<string, unknown>)['__isJSX']
        const isObjMarker =
          isObj && (value as Record<string, unknown>)['__isObject']
        const edit = propEditability(value)

        if (isFunction) {
          const fn = value as { __isFunction: true; name: string }
          val.innerHTML = `<span class="hl-prop-fn">${fn.name ? fn.name : '() => {}'}</span>`
        } else if (isJSX) {
          const jsx = value as { __isJSX: true; source: string }
          const wrapper = document.createElement('details')
          wrapper.className = 'hl-prop-details'
          const summary = document.createElement('summary')
          summary.innerHTML = `<span class="hl-prop-jsx-badge">JSX</span>`
          wrapper.appendChild(summary)
          const code = document.createElement('pre')
          code.className = 'hl-prop-code'
          code.textContent = jsx.source
          wrapper.appendChild(code)
          val.appendChild(wrapper)
        } else if (
          typeof value === 'string' ||
          typeof value === 'number' ||
          typeof value === 'boolean'
        ) {
          const span = document.createElement('span')
          span.className = `hl-prop-scalar hl-prop-${typeof value}`
          span.textContent = String(value)
          val.appendChild(span)
        } else if (value === null || value === undefined) {
          val.innerHTML = `<span class="hl-prop-null">${String(value)}</span>`
        } else if (isObjMarker) {
          const o = value as { name?: string }
          val.innerHTML = `<span class="hl-prop-obj">${o.name || 'Object'}</span>`
        } else if (isObj && (value as Record<string, unknown>)['__isDate']) {
          const span = document.createElement('span')
          span.className = 'hl-prop-scalar'
          span.textContent = String(
            (value as { iso?: string }).iso ?? 'Invalid Date',
          )
          val.appendChild(span)
        } else {
          const wrapper = document.createElement('details')
          wrapper.className = 'hl-prop-details'
          const summary = document.createElement('summary')
          summary.innerHTML = `<span class="hl-prop-obj">${Array.isArray(value) ? `Array(${(value as unknown[]).length})` : 'Object'}</span>`
          wrapper.appendChild(summary)
          const code = document.createElement('pre')
          code.className = 'hl-prop-code'
          try {
            code.textContent = JSON.stringify(value, null, 2)
          } catch {
            code.textContent = String(value)
          }
          wrapper.appendChild(code)
          val.appendChild(wrapper)
        }
        if (edit.editable) {
          const editBtn = document.createElement('button')
          editBtn.className = 'hl-prop-edit-btn'
          editBtn.title = `Edit ${key} live`
          editBtn.innerHTML = PENCIL_ICON
          editBtn.addEventListener('click', (e) => {
            e.stopPropagation()
            openEditor()
          })
          val.appendChild(editBtn)
        }
        if (isEdited()) {
          const resetBtn = document.createElement('button')
          resetBtn.className = 'hl-prop-reset-btn'
          resetBtn.title = `Reset ${key} to original`
          resetBtn.innerHTML = RESET_ICON
          resetBtn.addEventListener('click', (e) => {
            e.stopPropagation()
            panel.rpcCall('component-highlighter:reset-prop', {
              id: comp.id,
              path: [key],
            })
            // Re-render now, then again after the debounced registry push so
            // the reverted value + cleared reset state are reflected.
            renderValue()
            setTimeout(renderValue, 600)
          })
          val.appendChild(resetBtn)
        }
      }

      const openEditor = () => {
        val.innerHTML = ''
        // Seed from the CURRENT value, not the value captured at build time.
        const current = liveValue()
        createPropEditor({
          parent: val,
          value: current,
          kind: propEditability(current).kind,
          classes: {
            form: 'hl-prop-edit-form',
            input: 'hl-prop-input',
            textarea: 'hl-prop-input hl-prop-textarea',
            actions: 'hl-prop-edit-actions',
            save: 'hl-prop-edit-save',
            cancel: 'hl-prop-edit-cancel',
            error: 'hl-prop-edit-error',
          },
          // Panel: route the edit through RPC (relayed to the client's
          // __componentHighlighterSetProp). Fire-and-forget — the live app is
          // the source of truth and pushes the new value back via the registry.
          onApply: (payload) => {
            panel.rpcCall('component-highlighter:set-prop', {
              id: comp.id,
              path: [key],
              payload,
            })
          },
          onApplied: () => {
            renderValue()
            // Pick up the serialized value + edited-state after the debounced
            // registry push settles.
            setTimeout(renderValue, 600)
          },
          onCancel: () => renderValue(),
        })
      }

      renderValue()
      row.appendChild(label)
      row.appendChild(val)
      propsTable.appendChild(row)
    }

    propsSection.appendChild(propsTable)
    propertiesPanel.appendChild(propsSection)
  } else {
    propertiesPanel.innerHTML = '<div class="hl-sb-status"><div class="hl-sb-status-msg">No properties to inspect</div><div class="hl-sb-status-sub">This component has no captured props.</div></div>'
  }
}
