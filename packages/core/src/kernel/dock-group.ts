import type {
  DevframeDockEntryIcon,
  DevframeHubContext,
  DevframeViewAction,
  DevframeViewGroup,
  DevframeViewIframe,
} from '@devframes/hub'
import { CROSSHAIR_ICON } from '@storybook/experimental-devtools-ui'
import type { ModuleUi, PanelHost, PanelTab } from '../panel/context'
import {
  PANEL_DOCK_ID,
  PANEL_HOME_TAB,
  STORYBOOK_DOCK_GROUP_ID,
} from '../shared/panel-docks'
import type { DevtoolsModule } from './module'

/** How the Storybook docks load the in-page client on a given host. */
export interface DockClientScript {
  importFrom: string
  importName?: string
}

export interface StorybookDocksOptions extends PanelHost {
  modules: readonly DevtoolsModule[]
  /** Dock ID of the component inspector. */
  inspectorDockId: string
  clientScript: DockClientScript
}

export const STORYBOOK_ICON =
  "data:image/svg+xml;utf8,<svg width='14' height='14' viewBox='0 0 14 14' fill='none' xmlns='http://www.w3.org/2000/svg'><g transform='translate(1.49,0)'><path d='M0.424547 12.6139L0.000492865 1.31474C-0.013512 0.941579 0.272618 0.625325 0.645319 0.602032L10.256 0.00136365C10.6354 -0.0223467 10.9621 0.265968 10.9858 0.645333C10.9867 0.659626 10.9872 0.673944 10.9872 0.688265V13.0006C10.9872 13.3808 10.679 13.6889 10.2989 13.6889C10.2886 13.6889 10.2783 13.6887 10.2681 13.6882L1.08142 13.2756C0.723641 13.2595 0.437978 12.9717 0.424547 12.6139Z' fill='%23FF4785'/></g><g transform='translate(4.32,0.05)'><path d='M2.8709 2.41309C4.66253 2.41309 5.64141 3.37189 5.64141 5.19531C5.39918 5.38328 3.59731 5.51136 3.59551 5.24414C3.63363 4.2224 3.17581 4.17676 2.92168 4.17676C2.6802 4.17684 2.27422 4.25082 2.27422 4.79785C2.27474 6.1477 5.75567 6.07536 5.75567 8.7998C5.75543 10.3321 4.50986 11.1787 2.92168 11.1787C1.28271 11.1786 -0.149264 10.5148 0.0125021 8.21582C0.0781737 7.94653 2.15713 8.01044 2.15996 8.21582C2.13456 9.16434 2.35021 9.4442 2.89629 9.44434C3.31561 9.44434 3.50664 9.21248 3.50664 8.82324C3.50588 7.43713 0.0764084 7.38812 0.0759787 4.84668C0.0759787 3.38715 1.07952 2.41323 2.8709 2.41309ZM6.72637 1.58008C6.72811 1.63655 6.68328 1.68357 6.62676 1.68555C6.60253 1.68637 6.57842 1.67907 6.55938 1.66406L6.05059 1.2627L5.44805 1.71973C5.40288 1.75399 5.33876 1.74536 5.30449 1.7002C5.29007 1.68118 5.28299 1.65764 5.28399 1.63379L5.34844 0.0830078L6.67071 0L6.72637 1.58008Z' fill='white'/></g></svg>"

/** Options for the dock the hub registers with the devframe. */
export const PANEL_DOCK = {
  title: 'Storybook UI',
  groupId: STORYBOOK_DOCK_GROUP_ID,
  frameId: PANEL_DOCK_ID,
  // The hub documents the reverse, but sorts lowest first.
  defaultOrder: 10,
} satisfies Partial<DevframeViewIframe>

/**
 * Registers the Storybook group, the on-page inspector and a dock per panel
 * view. The panel docks share one iframe, so switching keeps its state; `client/panel-docks.ts` tells the
 * panel which view to show.
 */
export function registerStorybookDocks(
  ctx: DevframeHubContext,
  { modules, inspectorDockId, clientScript, ...host }: StorybookDocksOptions,
): void {
  const group: DevframeViewGroup = {
    type: 'group',
    id: STORYBOOK_DOCK_GROUP_ID,
    title: 'Storybook',
    icon: STORYBOOK_ICON,
  }
  ctx.docks.register(group)

  const inspector: DevframeViewAction = {
    type: 'action',
    id: inspectorDockId,
    title: 'Component Inspector',
    icon: toDockIcon(CROSSHAIR_ICON),
    groupId: STORYBOOK_DOCK_GROUP_ID,
    defaultOrder: 20,
    action: clientScript,
  }
  ctx.docks.register(inspector)

  const home = ctx.docks.views.get(PANEL_DOCK_ID) as DevframeViewIframe | undefined
  if (!home) return
  ctx.docks.update({ ...home, clientScript })
  const tabs = modules.flatMap(({ ui }: { ui?: ModuleUi }): readonly PanelTab[] => ui?.panelTabs ?? [])
  for (const { id, title, icon, order, hidden, available } of tabs) {
    if (id === PANEL_HOME_TAB || available?.(host) === false) continue
    const dock: DevframeViewIframe = {
      type: 'iframe',
      id: `${PANEL_DOCK_ID}:${id}`,
      title,
      icon: toDockIcon(icon),
      url: `${home.url}#${id}`,
      groupId: STORYBOOK_DOCK_GROUP_ID,
      frameId: PANEL_DOCK_ID,
      defaultOrder: order,
      clientScript,
      // Still reachable by ID, unlike with `when`.
      ...(hidden ? { visibility: 'false' } : {}),
    }
    ctx.docks.register(dock)
  }
}

/** Icons render as images, which cannot inherit the dock's text color. */
function toDockIcon(svg: string): DevframeDockEntryIcon {
  const tint = (color: string): string =>
    `data:image/svg+xml;utf8,${encodeURIComponent(svg.replaceAll('currentColor', color))}`
  return { light: tint('#515151'), dark: tint('#c9cdcf') }
}
