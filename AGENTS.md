# AGENTS.md

Guidance for AI coding agents working in this repository.

Read `docs/ARCHITECTURE.md` early for implementation/refactor tasks.

## Repository layout

This is a pnpm workspace: `packages/core` (`@storybook/experimental-devtools`),
`packages/ui` for shared browser UI, and one package per framework (`packages/react`, `vue`, `nuxt`, `next`);
`playground/*` are the host apps and `e2e/` holds the browser suites. Root
scripts (`pnpm build`, `pnpm test`, `pnpm typecheck`) run across the packages
in dependency order; Playwright runs from the root. Framework packages import
core through `@storybook/experimental-devtools/internal`, which resolves to
core's `dist`, so build before typechecking them.

- New functionality goes in a feature module (`packages/core/src/features/<name>/`)
  registered in `features/index.ts`, with its RPC functions and client code
  inside that directory. Contribute panel tabs through the feature's `ui.ts`
  and the browser-safe entries in `features/builtin-modules.ts`. Put DOM
  primitives shared by the panel and context menu in `packages/ui`. Don't add framework checks to core.
  Extend `FrameworkConfig` instead.
- Keep files reviewable. When a file grows past a few hundred lines, split it
  along its sections rather than appending to it.

`playground/next` installs the Next package as an injected copy (see
`dependenciesMeta` in its `package.json`) so Next externalizes it like a
published dependency. pnpm refreshes that copy after `pnpm build`; watch mode
(`pnpm dev`) does not, so rebuild before checking a change in the Next playground.

## Goals

- Ship minimal, correct changes.
- Preserve cross-framework parity across all supported integrations.
- Prove behavior with tests before claiming completion.

## Working Rules

1. **Start with tests, not assumptions**
   - If behavior changes, add/update tests first.
   - Prefer extending shared e2e helpers/suites over duplicating spec logic.
   - Sequence: add/adjust tests describing the expected behavior, confirm
     they fail against the old behavior, implement the change, then re-run
     the tests and capture the output.

2. **Keep framework playgrounds aligned**
   - Component naming and app structure should stay equivalent across supported frameworks when possible.
   - If one framework playground changes, review whether the others should match.
   - `playground/react` (React 19) is the canonical source tree.
     `playground/react18/src` and `playground/rsbuild/src` are symlinks to
     `playground/react/src`. Edit components once there; all three
     playgrounds and their shared E2E suites pick it up. Do not replace the
     symlinks with copies.
   - `playground/rsbuild` and `playground/next` alias the shared entry's
     `client/listeners` + `client/overlay` imports to shims
     (`playground/<host>/shims/`) instead of importing the package directly.
   - `playground/next` has its own source tree, not a symlink, because its
     RSC gate (`rsc: true`) needs a real server component in the render
     tree, which the `rsc: false` SPA playgrounds don't have. The `"use
     client"` transform gate itself is covered by unit tests
     (`packages/react/src/transform.test.ts` → "RSC mode");
     `e2e/playground-next-detection.spec.ts` covers the runtime registry.
   - React 18 and 19 are both required and both E2E-gated.
   - `playground/vue` is the CSF-factories project (`definePreview` in
     `.storybook/preview.ts`); the other Storybook playgrounds (react,
     rsbuild, next, nuxt) stay on CSF3 so both generated formats keep E2E
     coverage. The React playgrounds share one `src` tree but each has its
     own `.storybook`, so they must all use the same story format.
   - Keep `docs/SUPPORTED_FRAMEWORKS.md` current.

3. **Use shared test primitives**
   - Reuse:
     - `e2e/highlighter-helpers.ts`
     - `e2e/dock-helpers.ts` (opens, switches and closes entries of the Storybook dock group)
     - `e2e/common-highlighter-suite.ts`
     - `e2e/common-listeners-replay-suite.ts` (late-loading listeners recovery)
     - `e2e/common-mcp-suite.ts` (runtime MCP; `callMcp` is also the client for Storybook MCP checks)
     - `e2e/common-agent-chat-suite.ts` (Agent Chats tab and chat box, driven by the scripted ACP
       agent in `packages/core/tests/fixtures/scripted-agent.mjs`; extend that
       script rather than calling a real model)
     - `e2e/common-ssr-suite.ts` (SSR hosts only — raw-payload markup,
       hydration-mismatch-free boot, registry pickup of the `HydrationInfo`
       SSR-data component; registered by the Next and Nuxt specs)
   - Keep framework-specific specs focused on true framework differences only.

4. **Verify both save flows**
   - `Create` (story with current props)
   - `Create with Interactions` (story with recorded play function)
   - Ensure interaction recording is exercised with real form input/select actions.

5. **Make CI reliable**
   - Avoid relying on manual DevTools authorization in CI (Vite's trust
     prompt, or devframe's OTP gate on Rsbuild/Next — disable it with
     `clientAuth: false` on Rsbuild or `auth: false` on Next).
   - Keep E2E activation deterministic (automation hooks + config).

6. **Keep documentation up to date**
   - If you change architecture, features, testing strategy, workflow, or framework behavior, update the relevant documentation **in the same change**. Do not defer doc updates.
   - Required docs to review and update when applicable:
     - `README.md` - User-facing feature descriptions, configuration, usage guides
     - `AGENTS.md` - Agent working rules and validation steps
     - `docs/ARCHITECTURE.md` - Module responsibilities, endpoints, window globals, key IDs
     - `docs/SUPPORTED_FRAMEWORKS.md` - If framework list changed
     - `.github/pull_request_template.md` - If PR process changed
   - When in doubt, update the docs. Stale documentation causes compounding errors for future agents and contributors.

## Verifying DevTools Panel Behavior

When changes affect the panel, coverage dashboard, or panel↔client communication,
verify interactively using preview tools against a playground dev server.

### Setup

Use `.claude/launch.json` to start a playground (E2E env var is removed so DevTools
authorization works). The DevTools dock lives inside
`<devframes-dock-embedded>` — a custom element with a **shadow DOM**.

### Navigating the DevTools UI via preview tools

```js
// Access the shadow root
const dock = document.querySelector('devframes-dock-embedded');
const shadow = dock?.shadowRoot;

// The Storybook button shows a menu: Storybook UI, Component Inspector, Coverage, Agent Chats, Agent Settings, About.
// The inspector works on the page and opens no panel. While an entry is active, the same button closes it.
shadow?.querySelector('button[aria-label="Storybook"]');
const buttons = shadow?.querySelectorAll('button'); // menu entries: match by text

// Access the panel iframe shared by every entry; it has no navigation of its own
const iframe = shadow?.querySelector('iframe');
const iframeDoc = iframe?.contentDocument;

// Panel-specific elements
iframeDoc?.querySelector('.tab-pane.active');   // the visible view
iframeDoc?.querySelectorAll('.cov-item');        // coverage list rows
iframeDoc?.querySelector('.cov-search');       // component name/path search
iframeDoc?.querySelector('.cov-primary-action'); // Create story / View stories

// Component detail tabs: Properties and Stories always; Docs only with an index entry
iframeDoc?.querySelector('#hl-properties-tab');       // Properties tab
iframeDoc?.querySelector('#hl-stories-tab-stories');  // Stories tab
iframeDoc?.querySelector('#hl-stories-tab-docs');     // Docs tab
iframeDoc?.querySelector('#hl-stories-panel-docs iframe.hl-docs-iframe');  // embedded docs page
```

### Authorization

If the DevTools shows "Unauthorized", auto-authorize with the snippet below.
The host publishes the client context on `window.__DEVFRAME_HUB_CLIENT_CONTEXT__`
(standalone viewer: `__VITE_DEVTOOLS_CLIENT_CONTEXT__`); the token lives in
localStorage under `__DEVFRAME_CONNECTION_AUTH_TOKEN__`.
```js
const ctx =
  window.__VITE_DEVTOOLS_CLIENT_CONTEXT__ ||
  window.__DEVFRAME_HUB_CLIENT_CONTEXT__;
const token =
  localStorage.getItem('__DEVFRAME_CONNECTION_AUTH_TOKEN__') ||
  window.__DEVFRAME_CONNECTION_AUTH_TOKEN__;
ctx.rpc.requestTrustWithToken(token);
```

### What to verify

- Coverage tab: lists currently connected components in Needs stories / Has stories;
  search filters name/path, row names open Properties, View stories opens Stories
- Coverage `hasStory` decision: matches a real Storybook story index
  (custom titles, stories outside the component's directory) rather than
  only a sibling `Name.stories.*` file; falls back to the sibling-file
  scan when there's no Storybook project or indexing fails
  (`packages/core/src/features/story-index/service.ts`, `packages/core/src/features/coverage/dashboard.ts`)
- Hover on coverage rows: highlight overlays appear on app page (`[data-coverage-highlight]`)
- Highlight toggle: `window.__componentHighlighterIsActive()` reflects state, cursor changes
- First dock activation: choose Component Inspector in the Storybook menu on a fresh
  page, verify hover outlines, then close and reopen it. Automation enable hooks
  bypass the lazy dock-script lifecycle and cannot prove this behavior.
- Scroll-to-component: locate button triggers scroll via RPC
- Create story / Generate all: stories created without errors; bulk creation
  emits one summary notification, including the failure count
- Notifications: compact Storybook styling in light and dark mode, with
  working dismissal; Next/Rsbuild must mount the Messages plugin
- Agents: "Ask an agent" in the component menu and the Agent Chats view exist only
  with the `agents` option. The menu entry turns the inspector off and opens a chat
  box beside the component, with a page screenshot (component outlined) and a
  close-up, neither showing the devtools; the browser asks to share once per box.
  An approval shows its full command or diff. "Open full chat" opens the thread in
  Agent Chats, which otherwise lists the existing threads and starts none; closing
  a chat stops the agent process. "Scripted agent" answers
  `look at inspect_component {"name":"Button"}` with what the page returned
- Agent Settings: turning an agent off or adding one from the registry changes the
  agents the chat box offers, also after a reload; no project file changes. The E2E
  suites use `packages/core/tests/fixtures/agent-registry.mjs`
- About: documentation link is here, not in the dock menu
- Hover outlines: blue without stories, pink with stories, dashed for siblings;
  the name aligns with the component and the badge stays within the viewport
- Live prop editing (React AND Vue): the pencil on a prop row edits the live app; reset restores the original
- Registry sync: `(await ctx.rpc.sharedState.get('component-highlighter:registry')).value()` returns the synced instances
- Story format: `playground/vue` (factory preview) gets
  `preview.meta(...)` / `meta.story(...)` files for Create and Create with
  Interactions, and appends to an existing CSF3 file stay CSF3; every other
  playground writes CSF3 (`e2e/story-format-helpers.ts`, asserted in
  `e2e/storybook-integration.spec.ts`)
- Launch: "Start Storybook" never opens a browser tab (`BROWSER=none` in the
  child env; Storybook 11 builds that dropped `--no-open` reject that flag)
- Inspector menu: a component with stories shows a live preview, with a button per
  story; without a running Storybook it offers to start it
- Component Details tabs (opened from Coverage): Properties is the default for a new component instance;
  Stories owns previews. A shared footer keeps story creation available while
  editing Properties or browsing Stories/Docs. Verify saving edited props from
  Properties and footer visibility while scrolling. Docs appears only for a matching autodocs
  or attached MDX entry. Verify arrows/Home/End, one lazy docs iframe retained
  across tab switches and prop refreshes, and draft name preservation for the
  same selection (`buildDetailTabs` in `packages/core/src/features/highlighter/panel/detail-tabs.ts`).

### Communication architecture

All panel↔client communication uses Vite DevTools RPC (no `window.parent`).
Client broadcast handlers are registered in `client/rpc-handlers.ts` via `autoInitRpc()` —
they work before dock activation. See `docs/ARCHITECTURE.md` for the full RPC table.

## Required Validation Before Handoff

Run at minimum:

```bash
pnpm build
pnpm test --run
pnpm typecheck
pnpm exec playwright test
```

Build before tests: runtime-helper tests and Next/Rsbuild load `dist`.
Do not build concurrently with tests; the build clears that directory.

Runtime MCP changes (`packages/core/src/features/mcp/`, the builder mounts,
`packages/react/src/component-tree.ts`) must keep `e2e/common-mcp-suite.ts`
passing on all six hosts: page-scoped identity, fresh snapshots, closed pages,
read-only tool discovery with no `mcp` option or bearer header, and Origin
rejection. Next always requires its configured token and must reject requests
without it. The component tree is React-only for now: the suite checks
ancestry, offscreen membership, stable IDs and modal mount/unmount, and an
explicit unsupported status on Vue and Nuxt. Unit tests cover the tool
contract, token enforcement, and portals, fragments, text output, transparent
ancestors and truncation in the tree. Runtime MCP complements Storybook MCP,
which the serial suite below validates.

For Storybook peer, indexing, generation, or launcher changes, also run:

```bash
pnpm exec playwright test --config=playwright.storybook.config.ts
```

This serial suite uses port 6006, starts Storybook through the panel,
backs up a component's story file, creates and appends stories through RPC,
runs the generated play function in a preview, and checks external deletion.
It also checks Storybook MCP discovery and executes the generated story through
`test-run` on React, Vue and Nuxt, asserting a passing-story report.
It restores the exact original file and stops its own PTY. Keep port 6006
free before running it. React 18 has no
`.storybook` config: it checks fallback coverage and the launch failure UI.
The other five playgrounds must launch and render successfully.

To isolate QA from running developer servers, set `PLAYWRIGHT_PORT_OFFSET`
(for example `20`) and `STORYBOOK_E2E_URL` (for example
`http://localhost:6007`). The former offsets all six playground ports and
disables server reuse; the latter configures both playgrounds and integration
assertions. Do not run this serial suite concurrently with unit tests or other
browser suites: they read the same story fixtures that it temporarily mutates.

The regular save-flow E2Es inspect emitted payloads; they do **not** prove
that disk writes, Storybook indexing, or the generated preview work.
When reviewing these paths, also cover concurrent saves, existing import
aliases/type imports, `.mjs` stories, source-directory symlinks, and separate
Nuxt client/SSR terminal hosts.
Webpack/rspack do not watch stories outside the app import graph; tests
must edit files without manually calling `invalidate()` to verify refresh.

Run the broader test set too when the change touches more than one area.

### Storybook version

Run validation against the Storybook 11 version pinned in the workspace
(currently `11.0.6`), using `pnpm install --frozen-lockfile`.
CI runs this same version without a version matrix or dependency re-pinning.

React, Vue and Nuxt have dedicated `vitest.config.ts` files with a top-level
`storybookTest` plugin so Storybook MCP can execute browser story tests.
Storybook 11 supplies preview annotations through that plugin, so they need no
setup file.

CI runs the build, unit tests, typecheck, and both browser suites on Node 24.
The regular browser suite uses two CI workers across independent hosts;
tests within a host stay sequential. Keep the disk-writing Storybook suite
at one worker because hosts share story files and the Storybook port.
Shared E2E suites are registered by playground specs; select them with `-g`
or a playground spec path, not the shared suite's `.ts` filename.

## PR Hygiene

- Keep tests and implementation in the same PR, tests first.
- PR description includes: what changed, why, exact commands run, and any caveats or follow-ups.

---

## UI Styling — Storybook Design System

The DevTools panel UI uses vanilla JS + Shadow DOM. Do **not** introduce React or Emotion just for styling. Instead, use Storybook's design tokens as CSS custom properties injected at the Shadow DOM root.

### In-repo skill
See `.agents/skills/storybook-ui/SKILL.md` for implementation guidance. Import
`@storybook/experimental-devtools-ui/tokens.css` for a panel document and use
`getSbTokenStyles()` from the same package inside a shadow root.

### Token injection pattern

```js
const style = document.createElement('style');
style.textContent = getSbTokenStyles(); // see skill for full block
shadowRoot.prepend(style);
```

### Key rules
- Use `--sb-*` CSS custom properties for all colors, typography, and spacing
- Always include both light (`:host {}`) and dark (`@media (prefers-color-scheme: dark)`) blocks
- Never hardcode hex colors — use the `--sb-*` variables
- The Shadow DOM root is `<devframes-dock-embedded>`'s `shadowRoot`
- **Unavailable actions**: omit them from the DOM entirely — do not render them as `disabled`. This applies to popover menus, context menu action buttons, and any other affordance that depends on optional state (e.g. story existence, editor availability).
