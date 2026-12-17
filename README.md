# Storybook DevTools

Dev-server devtools for visual component highlighting and automatic Storybook story generation. It instruments React, Vue, and Nuxt SSR components on top of Vite, Rsbuild, or Next.js. Hover over components in your running app to see their details and create stories with a single click.

## Features

- Give agents live component context, a React component tree, and story gaps through [runtime MCP](./docs/RUNTIME_MCP.md).
- Highlight components and inspect or edit their live props.
- Create stories from current props, including JSX children and Vue slots.
- Record interactions and generate Storybook play functions.
- Preview stories and docs in the DevTools panel.
- Find components without stories and generate stories in bulk.
- Chat with a coding agent about the selected component and let it edit your code.

## Installation

Install the core package and the integration for your framework:

| Framework | Packages |
| --- | --- |
| React | `@storybook/experimental-devtools` `@storybook/experimental-devtools-react` |
| Vue | `@storybook/experimental-devtools` `@storybook/experimental-devtools-vue` |
| Nuxt | `@storybook/experimental-devtools` `@storybook/experimental-devtools-nuxt` |
| Next.js | `@storybook/experimental-devtools` `@storybook/experimental-devtools-next` |

```bash
pnpm add -D @storybook/experimental-devtools @storybook/experimental-devtools-react
```

### Peer Dependencies

- `storybook` 11.0 or newer.
- One bundler host: `vite` >= 5.0.0 with `@vitejs/devtools` >= 0.7.6, `@rsbuild/core` >= 1.1.7, or `next` (App Router, webpack dev)
- One of: `react` >= 18.0.0 or `vue` >= 3.0.0

## Quick Start

The core package provides one entry per builder (`/vite`, `/rsbuild`); each
takes a `framework` from a framework package.

### React

```typescript
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { DevTools } from '@vitejs/devtools'
import { storybookDevtools } from '@storybook/experimental-devtools/vite'
import { react as reactFramework } from '@storybook/experimental-devtools-react'

export default defineConfig({
  plugins: [
    react(),
    DevTools(),
    storybookDevtools({ framework: reactFramework() }),
  ],
})
```

### Vue

```typescript
// vite.config.ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { DevTools } from '@vitejs/devtools'
import { storybookDevtools } from '@storybook/experimental-devtools/vite'
import { vue as vueFramework } from '@storybook/experimental-devtools-vue'

export default defineConfig({
  plugins: [
    vue(),
    DevTools(),
    storybookDevtools({ framework: vueFramework() }),
  ],
})
```

> On Vite >= 8.3, setting `devtools: { enabled: true }` in the Vite config
> makes Vite mount `@vitejs/devtools` itself. Use either that option or the
> `DevTools()` plugin, not both — registering both fails with `DTK0034`.
>
> Storybook's own Vite builder loads this same config file when it runs, so
> both the `DevTools()` plugin above and `devtools: { enabled: true }` need
> disabling in that process (e.g. `process.env.STORYBOOK ? null : DevTools()`,
> or `enabled: !process.env.STORYBOOK`) to avoid loading DevTools inside Storybook.

### Nuxt SSR

For Nuxt 4.5:

```typescript
// nuxt.config.ts
import { defineNuxtConfig } from 'nuxt/config'
import storybookDevtoolsNuxt, {
  getNuxtDevToolsHookScript,
  getNuxtViteDevToolsInjectionScript,
  viteDevToolsBridgeModule,
} from '@storybook/experimental-devtools-nuxt'

export default defineNuxtConfig({
  ssr: true,
  modules: [viteDevToolsBridgeModule],
  app: {
    head: {
      script: [
        {
          innerHTML: getNuxtDevToolsHookScript(),
          tagPosition: 'head',
        },
        {
          type: 'module',
          innerHTML: getNuxtViteDevToolsInjectionScript(),
          tagPosition: 'bodyClose',
        },
      ],
    },
  },
  vite: {
    server: {
      host: '127.0.0.1',
    },
    devtools: {
      enabled: true,
      clientAuth: false,
    },
    plugins: [storybookDevtoolsNuxt()],
  },
})
```

Nuxt SSR uses the Vue component runtime. Register `viteDevToolsBridgeModule` so
the DevTools dock and its assets are reachable through Nuxt's dev server, and
add both head scripts so the highlighter is wired up before and after
hydration. Pin `vite.server.host` if the page and the DevTools websocket need
to agree on a host (for example `127.0.0.1`). When running Storybook for Nuxt
components, disable `vite.devtools.enabled` and omit the module, the
`storybookDevtoolsNuxt()` plugin, and the head scripts from the Storybook process.

Older Nuxt builders may require `DevTools()` instead of `vite.devtools.enabled`.
Do not use both options together.

### Rsbuild (rspack)

`/rsbuild` mounts the same instrumentation and dock on an Rsbuild project.
No `@vitejs/devtools` plugin is needed here.

```typescript
// rsbuild.config.ts
import { defineConfig } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { storybookDevtoolsRsbuild } from '@storybook/experimental-devtools/rsbuild'
import { react } from '@storybook/experimental-devtools-react'

export default defineConfig({
  plugins: [
    pluginReact(),
    storybookDevtoolsRsbuild({ framework: react() }),
  ],
})
```

Options:

- **`clientAuth`** *(default `true`)* — set `clientAuth: false` to skip the interactive auth gate for single-user localhost or E2E setups.
- **`framework: vue()`** is accepted but not yet verified on Rsbuild.

### Next.js (webpack)

`@storybook/experimental-devtools-next` mounts the same instrumentation on
Next's App Router dev server (`next dev`, webpack). Turbopack is unsupported —
see below.

```typescript
// next.config.ts
import type { NextConfig } from 'next'
import { withStorybookDevtools } from '@storybook/experimental-devtools-next'

const nextConfig: NextConfig = {
  // Next's App Router treats a leading-underscore path segment as private
  // and unroutable, so the routes below are rewritten from public paths.
  async rewrites() {
    return [
      { source: '/__devframes/:path*', destination: '/internal-devframes-hub/:path*' },
      {
        source: '/__storybook-devtools-client/:path*',
        destination: '/internal-devframes-client/:path*',
      },
    ]
  },
}

export default withStorybookDevtools()(nextConfig)
```

```typescript
// app/internal-devframes-hub/[[...path]]/route.ts
import { createStorybookDevtoolsRoute } from '@storybook/experimental-devtools-next'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const { GET, POST, DELETE } = createStorybookDevtoolsRoute()
```

```typescript
// app/internal-devframes-client/[[...path]]/route.ts
import { createStorybookDevtoolsClientBundleRoute } from '@storybook/experimental-devtools-next'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const { GET } = createStorybookDevtoolsClientBundleRoute()
```

Options and caveats:

- **`auth`** *(default `true`)* — `createStorybookDevtoolsRoute({ auth: false })` disables the interactive auth gate for single-user localhost or E2E setups.
- **`host`** — pin the sidecar server's bind address (e.g. `host: '127.0.0.1'`) to match `next dev -H 127.0.0.1`; the default (`'localhost'`) can resolve to an address the browser's websocket can't reach.
- **Turbopack is unsupported.** Running `next dev` under Turbopack prints a warning and the app runs normally, without instrumentation. Run `next dev` without `--turbopack` on Next 15, or pass `--webpack` explicitly on majors where Turbopack is the default (Next 16+).
- **`rsc`** *(default `true`)* — only modules with their own `"use client"` directive are instrumented, including when imported by another client component. Server components are not highlighted.
- **Story generation** imports from the framework package read out of your `.storybook/main` config (e.g. `@storybook/nextjs-vite`); falls back to `@storybook/nextjs` when no Storybook config is found.
- **Manual hook fallback** — if entry injection isn't viable in your setup, `getNextDevToolsHookScript()` returns the same hook script for manual delivery, e.g. via `<Script strategy="beforeInteractive">` in the root layout.

### Open the inspector

Start your app with `npm run dev`, click **Storybook** in the DevTools
dock, and choose **Component Inspector**. The same menu holds **Storybook UI**,
**Coverage** and **About**. Complete the authorization prompt if shown.

## Usage

### Highlight Modes

| Mode | Trigger | Description |
|------|---------|-------------|
| **Hover** | Mouse over | Highlights the component under the cursor |
| **Click-through** | Press `Alt/Option` | Toggles click-through mode so you can interact with the app underneath highlights |
| **Clear Selection** | `Escape` | Clears the current component selection |
| **Exit Highlighting** | `Escape` x2 (within 600ms) | Turns off highlight mode entirely |

### Highlight Colors

- **Blue solid border** - hovered component without stories
- **Pink solid border** - hovered component with stories
- **Dashed border** - other instances of the same component type
- **Tinted background** - selected component

### Inspect Components and Create Stories

With the inspector on, click a highlighted component to open its floating menu:

- **Open Code** / **Open Story** - open the source or story file in your editor (Open Story is omitted if no story exists yet)
- **Copy Prompt** - copies an LLM-friendly prompt with component name, path, props, and story status
- **View Story** - navigates to the story in the embedded Storybook panel
- **Story previews** - the component's stories, rendered by your running Storybook; if it isn't running, start it from the menu
- **Properties** - all current props with type-colored badges, expandable objects, and copy buttons

To create a story: enter a name (auto-suggested from meaningful props like
variant, size, type), then click **Create** for a story with the current
props, or **Create with Interactions** to record clicks, typing, and selections
first and generate a story with a play function.

Select a component in **Coverage** to open its details. Use the **Stories** tab for previews and **Docs** for available
component documentation. The story name and **Create story** button stay visible
in a shared footer across all details tabs, so you can edit live props in
**Properties** and save them without switching tabs. Your draft name is preserved
while switching tabs or refreshing the same component instance.

Stories are saved alongside the component as `<ComponentName>.stories.ts`
for Vue or `<ComponentName>.stories.tsx` for React. New files use CSF3, or
[CSF factories](https://storybook.js.org/docs/api/csf/csf-next) when your
`.storybook/preview` uses `definePreview`. Existing files receive a new story
in their current format. Your project's Prettier formats the file when
installed, which may also reformat existing stories.

### Find missing stories

The **Coverage** tab groups rendered components under **Needs stories** and
**Has stories**. Search by name or path, inspect a component, or open its
stories. **Highlight missing** highlights uncovered components;
**Generate all** creates a story for each unique set of component props.

Coverage uses your Storybook index, including custom titles and stories outside
the component's directory. If the index is unavailable, it looks for
`<ComponentName>.stories.*` files.

### Chat with an agent

Ask a coding agent to change a component you clicked. Agents connect through the
[Agent Client Protocol](https://agentclientprotocol.com) (ACP). It is off by
default; turn it on with the `agents` option of your builder plugin:

```typescript
storybookDevtools({
  framework: reactFramework(),
  // Every built-in agent: Claude, Codex, Gemini and GitHub Copilot
  agents: true,
})
```

Pass a list to choose agents or add any other ACP agent:

```typescript
agents: [
  'claude',
  { id: 'opencode', name: 'OpenCode', command: 'opencode', args: ['acp'], env: {} },
]
```

Turn on **Component Inspector**, click a component in your app, and choose
**Ask an agent** in its menu. Then describe the change in the box that opens
beside the component. Your message carries the component's source file, story
file and current props. The box shows the agent's latest reply and anything that
needs your approval. A new box continues the latest chat; use + to start
another one.

Two screenshots are attached as well: the visible page with the component
outlined, and a close-up. The browser asks you to share the tab the first time,
and sharing stops when you close the box. Remove either picture with its ×
before sending. If you decline, you are not asked again in that tab; the camera
button takes screenshots whenever you want them. It is hidden for agents that
cannot see images.

**Agent Chats** in the Storybook menu lists your chats, with the ones that are
working or need approval marked. Open one to read the whole conversation, reply,
or close it. **Open full chat** in the box goes straight there.

#### Choose your agents

**Agent Settings** in the Storybook menu is where each person picks the agents
they want to chat with. Turn the project's agents on or off, or add others from
the [ACP registry](https://agentclientprotocol.com). Choices are saved in the
browser's local storage, so each dev server address has its own.

- An added agent keeps the version it had when you added it, until you update it.
- The registry lists agents that start through `npx` or `uvx`. Agents that need a
  download can be set up in the `agents` option, as can your own commands.

Settings are on with `agents: true`. A list offers exactly those agents, unless
you also set `agentSettings: true`. To use another registry, such as a company
mirror, set `agentSettings: { registry: 'https://…/registry.json' }`.

#### Let agents look at the page

With `agentPageTools: true`, agents can read the page you have open, so they can
check how their own edits render:

- `list_components`: the rendered components, with source file, position and size
- `inspect_component`: a component's HTML, computed styles, size and props
- `get_page_errors`: console errors and warnings, uncaught exceptions, and the build error overlay

The tools are read-only. They are served over MCP, to agents started from the
panel only, and registered as [WebMCP](https://github.com/webmachinelearning/webmcp)
tools for browsers that support it.

Edits the agent makes reach your app through hot reload. When the agent asks
for permission, the chat shows the command or diff with the agent's own choices.

With Storybook 11, every chat also tells the agent to follow your Storybook's
own skills (`storybook skills`): look up existing components, write stories for
what it changes, test them when the Vitest addon is installed, and offer a
review. The skills do not have to be installed in your repository.

- Built-in agents run through `npx` at a pinned version, downloaded the first time you start one. They use your existing login or offer their own sign-in.
- Each chat has its own agent process, working from the app's root directory. Closing the chat or the dev server stops it. Reloading the page keeps the chat; restarting the dev server does not.
- Which actions need permission is up to the agent and its mode. Model and mode selectors appear when the agent provides them.

> **Security:** agents run on your machine with your permissions. Anyone who can
> reach the DevTools can drive them, so keep DevTools authorization on
> (`clientAuth` / `auth`) when you enable `agents`. Only agent names are sent to
> the browser; commands and environment variables stay on the server. With Agent
> Settings on, anyone who can reach the DevTools can start any agent the registry
> lists; set `agentSettings: false` to allow only yours.
> Screenshots, and whatever agents read through `agentPageTools`, go to the
> agent's model provider.

## Configuration

Builder options (`storybookDevtools()`, `storybookDevtoolsRsbuild()`, and the
Nuxt and Next integrations):

| Option | Default | Purpose |
|--------|---------|---------|
| `framework` | Required on Vite and Rsbuild | The framework integration, e.g. `react()` or `vue()` |
| `include` | React: `**/*.{tsx,jsx}`; Vue/Nuxt: `**/*.vue` | File patterns to instrument |
| `exclude` | Dependencies, build output, declarations, and story files | File patterns to skip |
| `agents` | `false` | Coding agents to chat with; see [Chat with an agent](#chat-with-an-agent) |
| `agentSettings` | `true` when `agents` is `true` | Let each person choose their agents; see [Choose your agents](#choose-your-agents) |
| `agentPageTools` | `false` | Let those agents read the open page; see [Let agents look at the page](#let-agents-look-at-the-page) |
| `storiesDir` | Alongside the component | Subdirectory for generated stories |
| `debugMode` | `false` | Enable debug logging |
| `force` | `false` | Enable instrumentation in production builds |
| `hookInjection` | `'html'` on Vite | Use `'entry'` for setups without an HTML transform |
| `entry` | Unset | Entry-module patterns; required with `hookInjection: 'entry'` |
| `mcp` | Enabled, no token | [Runtime MCP](./docs/RUNTIME_MCP.md) endpoint for local agents; `false` disables it, `{ token }` requires a bearer token. On Next it is a `createStorybookDevtoolsRoute()` option and requires a token |

React options, passed to `react()`:

| Option | Default | Purpose |
|--------|---------|---------|
| `dedupe` | `'auto'` | Prevent conflicting React versions; `true` always deduplicates, `false` disables it |
| `rsc` | `false` (`true` on Next.js) | Instrument only modules with their own `"use client"` directive |

React 18 and 19 are supported. See [React patterns](./docs/REACT_PATTERNS.md)
for supported component patterns and detection limitations.

## Keyboard Shortcuts Reference

| Shortcut | Action |
|----------|--------|
| `Mod+Shift+H` | Toggle the component inspector |
| `Alt/Option` (press) | Toggle click-through mode (interact with app underneath highlights) |
| `Escape` | Clear selection / close context menu |
| `Escape` x2 (within 600ms) | Exit highlight mode entirely |
| `Enter` (in story name input) | Create story |

## Limitations

- **Framework scope** - Currently supports React, Vue, and Nuxt SSR through the Vue integration
- **Bundler hosts** - Vite, Rsbuild, and Next.js (webpack) are supported. Vue support on Rsbuild is not yet verified. Next.js only instruments modules with their own `"use client"` directive.
- **Development only** - Disabled in production builds by default
- **DevTools required** - Vite hosts need `@vitejs/devtools` for the dock panel and RPC; Rsbuild and Next.js hosts get the dock through a bundled devframe hub instead
- **Provider dependencies** - Components requiring context providers may need Storybook decorators

## Troubleshooting

### Stories aren't being created

1. Open **Component Inspector** from the Storybook menu in the DevTools dock
2. Check the browser console for errors
3. Verify the output path is writable

### Components not being highlighted

1. Open **Component Inspector** from the Storybook menu in the dock and complete the host's authorization prompt if shown
2. Ensure the file matches `include` and does not match `exclude`
3. For React, use exported, named PascalCase components; in RSC mode the file must have its own `"use client"` directive
4. For Vue, ensure the component has a `<script setup>` or `<script>` block

### Story generation produces wrong imports

1. Check that component references are in the live registry (rendered on screen)
2. Vue components need the `.vue` extension in the import path

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for how the tool works, local
development, and testing.

## License

MIT
