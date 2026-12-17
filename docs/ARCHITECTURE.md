# Architecture

Reference for contributors and coding agents.

## What this plugin does

`@storybook/experimental-devtools` tracks rendered components in
dev, overlays highlights in the browser, and generates Storybook stories from
runtime props. It supports React, Vue, and Nuxt SSR (via the Vue
integration), on three bundler hosts: Vite (`./vite`; Nuxt rides this),
Rsbuild/rspack (`./rsbuild`), and Next.js/webpack (React only).

See `docs/SUPPORTED_FRAMEWORKS.md` for the current framework list.

## Repository layout

A pnpm workspace. Each framework is its own package; core holds everything
framework-neutral.

Use `pathe` for filesystem path operations so paths used in story imports and
index matching use forward slashes across platforms.

| Package | Contents |
| --- | --- |
| `packages/core` (`@storybook/experimental-devtools`) | Kernel, instrumentation, builders, features, panel, in-page client |
| `packages/ui` (`@storybook/experimental-devtools-ui`) | Private workspace package with shared design tokens, icons and DOM primitives |
| `packages/react` | `react()`: transform, runtime module, devtools hook, story generator, dedupe check |
| `packages/vue` | `vue()`: SFC transform, runtime module, devtools hook, story generator |
| `packages/nuxt` | Vite plugin on `vue()`, SSR head scripts, dev-server bridge module |
| `packages/next` | Next config composer and route handlers on `react()` and the webpack builder |

Inside `packages/core/src`:

| Directory | Responsibility |
| --- | --- |
| `kernel/` | Framework contract (`defineFramework`), module API (`defineDevtoolsModule`), hooks, host context, options, devframe and hub assembly |
| `instrumentation/` | Portable unplugin transform core, runtime helpers, diagnostics, Storybook peer check |
| `builders/vite`, `builders/rsbuild`, `builders/webpack` | One adapter per bundler; `builders/shared` holds the client-bundle route, sidecar port and framework bundler config |
| `features/<name>/` | One directory per feature: its module (`index.ts`), RPC functions (`rpc/`), services, in-page code (`client/`) and panel tab (`panel/`) |
| `panel/` | Panel shell: bootstrap, tabs, RPC client, shared panel state and styles |
| `client/` | In-page shell: the `listeners` and `vite-devtools` entries, registry sync and client RPC handlers |
| `shared/` | Code used by both server and browser: registry types, story matching, story-file patterns |

`./internal` exports what the framework packages and custom hosts need. It is
not a stable public API.

## Modules

Every feature is a `DevtoolsModule` (`kernel/module.ts`), registered in order by
`features/index.ts` (`builtinModules`), followed by any passed through the
internal `modules` builder option. A module can declare:

- `rpc` and `sharedState`, registered under the `component-highlighter` scope
  in every devframe context (`kernel/devframe.ts`);
- `setup(ctx, host)`, run in every devframe context after registration;
- `setupHub({ ctx, host })`, run once per hub for commands, terminals and
  messages (`kernel/hub.ts`);
- `hooks`, registered once per host on a `hookable` registry
  (`kernel/hooks.ts`). `story:written` fires after a story file is written;
  the story-index module invalidates the index from it. `host:close` fires when
  the Vite or Rsbuild dev server closes; Next has no such event;
- `ui.panelTabs`, with stable IDs, titles, icons, order and lazy `load` functions.
  Each one becomes an entry in the Storybook dock group (`kernel/dock-group.ts`).
  Each entry mounts into a pane with `PanelContext` and returns a cleanup that
  runs on switch. The context provides RPC, shared state, selection, panel
  navigation, URLs and notifications. Use `ui.setup` for subscriptions that
  need to stay active when the module's tab is closed.

`features/builtin-modules.ts` defines the ordered built-in entries used to
assemble server `builtinModules` and the panel's browser registry. Keep the
UI descriptors free of server imports. Only these built-in contributions are
bundled into the panel. Feature state such as coverage search, inspector
render versions and the story index cache lives with the feature.

Each feature also augments devframe's RPC registries for the client functions
and shared states it owns; `features/index.ts` builds the server-function
types from the built-in modules' `rpc` tuples.

A framework is a `FrameworkConfig` (`kernel/framework.ts`): detection and
transform, the runtime module's virtual id and source/built paths, the
Storybook framework package, the story file extension, a lazy
`loadStoryGenerator`, the inline devtools hook, and `bundlerConfig` for the
aliases, pre-bundling and dedupe its runtime needs. The Vite and Rsbuild
builders apply that config without knowing which framework it is; the webpack
builder (Next) does not apply it yet.

## Runtime flow

The plugin has seven stages: bundler setup, a build-time transform, a
browser runtime, an overlay + listeners layer, a DevTools panel, server-side
story generation, and server-side story indexing for coverage.

### 1. Plugin setup

`packages/core/src/instrumentation/unplugin.ts` is the portable instrumentation core, built on `unplugin`.
It owns the transform pipeline (filter → `framework.detect` →
`framework.transform`), coverage tracking, diagnostics dedupe, and virtual
module resolution. Each bundler host (below) wraps it with its own adapter.

`packages/core/src/kernel/hub.ts` registers instrumentation diagnostics and the
Storybook dock group, then runs each module's `setupHub`: notifications, the
terminals reference, and the Mod+K commands.

`packages/react/src/dedupe.ts` detects a React-major mismatch between the app and
this plugin's own `react-element-to-jsx-string` dependency, and decides
whether to add `react`/`react-dom` to the bundler's dedupe list.

`packages/core/src/kernel/devframe.ts` defines the `storybook-devtools` devframe: it registers
the RPC surface and shared state, and serves the panel as `clientAssets`.

`packages/core/src/features/story-index/storybook-project.ts` reads the user's real Storybook config —
framework package, renderer, builder, stories globs, addons — via
`getStorybookInfo` from `storybook/internal/common`, and the repository root
via `getProjectRoot` from the same module. `createStoryIndexService({ cwd,
logDebug })` calls `resolveStorybookProject(cwd)` itself and exposes the
promise as `.project`, so each host (`builders/vite/plugin.ts`,
`builders/rsbuild/index.ts`, and the Next package) constructs one object at setup and awaits nothing on
the startup path. It resolves to `null` when no `.storybook/main` config is
found (or `getStorybookInfo` throws for any other reason). The one derived
value handlers need — the framework package for generated stories and the
docs URL — is resolved once per host as `CreateStorybookDevframeDeps.storybookFramework`
(`resolveStorybookFramework` in `packages/core/src/kernel/context.ts`), which falls back to the
framework's static `storybookFramework` default (e.g. `@storybook/react-vite`).
`getProjectRoot` has no `cwd` parameter of its own (always resolves against
the real `process.cwd()`); `resolveProjectRootSync` wraps it behind a lazy
`require()` and exists only for `createStorybookDevframe`'s repository-root
lookup, which has to run synchronously because a Next.js `route.ts`
re-exports `GET`/`POST`/`DELETE` directly from
`createStorybookDevtoolsRoute()`'s return value.

Hub resources and Storybook process state are scoped to each RPC context.
Nuxt installs the same definition in client and SSR hubs; sharing their
terminal reference starts a PTY in the other hub, where the visible
Terminals dock cannot find or stop it. Context state inherits shared
transform state, while hub setup assigns its own terminals, notifications,
messages, and docks.

### 2. Framework transform

`packages/*/src/<fw>/transform.ts` runs at build time. Neither transform
wraps components.

- **React**: parses the module with Storybook's parser (not a direct
  dependency) and appends the runtime import plus one idempotent call per
  exported component, `__chRegisterMeta(Component, { componentName,
  filePath, relativeFilePath, sourceId, isDefaultExport })`, after the
  module body. The module's own text and line numbers are untouched, and
  so is the fiber tree. `module-facts.ts` parses with `parseModule` from
  `storybook/internal/csf-tools` (OXC, ESTree nodes) and reads the facts
  the transform works on: the `"use client"` directive, whether there is
  JSX, and the exported component bindings.
- **Vue**: prepends a runtime import and `registerComponentSource(filePath)`
  call to the `<script setup>`/`<script>` block. Everything else is preserved
  byte-for-byte. The runtime accepts only these source paths, respecting the
  transform's include/exclude filter. Source identity is read from Vue's own
  `instance.type.__file`/`__name`.

Both report non-fatal detection gaps through `TransformOptions.onIssue`,
surfaced as DevTools diagnostics.

### 3. Browser runtime

`packages/*/src/<fw>/runtime-module.ts` and `packages/core/src/instrumentation/runtime-helpers.ts` run in
the browser. The devtools hook script must reach the page before the
framework's renderer registers, via one of two `hookInjection` modes:
`'html'` (default, Vite only — `transformIndexHtml` head-prepends it) or
`'entry'` (prepended to the app's entry module, matched by the `entry`
option).

- **React**: `packages/react/src/devtools-hook.ts` installs a minimal
  `__REACT_DEVTOOLS_GLOBAL_HOOK__` before react-dom registers. The runtime
  module subscribes via `window.__chInstallCommitHandler` and walks the
  live fiber tree on every commit, reading the `__chRegisterMeta` tag off
  `fiber.type`/`elementType`.
- **Vue**: `packages/vue/src/devtools-hook.ts` installs a minimal
  `__VUE_DEVTOOLS_GLOBAL_HOOK__` before `createApp` runs. The runtime
  module subscribes via `window.__chInstallVueHandler` to Vue's
  `component:added`/`updated`/`removed` events, keyed per instance in a
  `WeakMap`. The hook must expose `cleanupBuffer()` (returning `false`), or
  `@vue/runtime-core` never emits `component:removed`.
- **Nuxt SSR**: `packages/nuxt/src/index.ts` reuses the Vue Vite plugin,
  exposing `getNuxtDevToolsHookScript()` for `nuxt.config.ts` to inject
  before hydration, plus a `viteDevToolsBridgeModule` Nuxt module that
  makes the DevTools HTTP surface reachable through Nuxt's dev server.

The runtime registers instances in a `Map` on `window`, tracks props and DOM
anchors, and emits `component-highlighter:register`/`unregister`/
`update-props` events. Because the listeners module can load after the
first commit, the runtime replays its full registry when
`component-highlighter:listeners-ready` fires.

### 4. Overlay + listeners

`packages/core/src/features/highlighter/client/overlay/index.ts`, `packages/core/src/client/listeners.ts`, and
`packages/core/src/features/highlighter/client/context-menu/index.ts` run in the browser page, connecting to the
host-published client context via `getHostClientContext()` — separate from
the panel, which connects as its own devframe SPA. `listeners.ts` dispatches
`component-highlighter:listeners-ready` once attached, triggering the
runtime replay above. It renders highlight rectangles in
`#component-highlighter-container`, handles hover/click/keyboard shortcuts,
and drives the Shadow DOM context menu. `packages/core/src/features/story-generation/client/interaction-recorder.ts`
captures user actions as play-function steps for "Create with Interactions".

`vite-devtools.ts` is the client script of every Storybook dock, so opening any
of them loads the in-page client. It records which surface is driving, relays
story creation and navigation, and calls `connectPanelDocks` (`panel-docks.ts`),
which keeps the selected dock in step with the view in the shared iframe. It
also clears `highlighter-tab-active` when the last view closes, because hosts can
remove the iframe before the panel could report it. For the inspector, an action
dock, it also turns highlight mode on and off. The hub selects an action before
importing its script, so setup checks `current.isActive` to recover the first
activation and binds events once per dock state.

The portable devframe declares `@devframes/service-open`, including the
repository root for symlinked source trees. The Vite adapter omits that
declaration and reuses the service supplied by the host's Messages plugin
(whose workspace root covers workspace packages), falling back to Vite's
editor endpoint when unavailable. Devframe 1.1.0 can race late service
installations after `services.ready()`, producing duplicate RPCs (`DF0021`).
Rsbuild/Next collect their service declarations before the shared barrier.
Navigation and story-created client RPC handlers are registered once per RPC
client, so repeated action execution does not emit duplicate-registration
warnings and a replacement connection gets its own handlers.

When serving runtime source through a virtual module, `transformRequest`
has already rewritten its imports. `normalizeRuntimeImports` restores helper
virtual IDs and removes the public base from `/@fs/` imports before Vite's
second import-analysis pass. This matters for Nuxt's `/_nuxt/` base; leaving
that browser URL prefix in the module specifier prevents source resolution.
The Nuxt 4.5 playground uses Vite's native `devtools.enabled` option rather
than adding another explicit `DevTools()` plugin.
Vue prop serialization uses `packages/vue/src/serialize-value.ts` to bound
object/array traversal at six levels and replace circular references with
`[Circular]`, matching React's bounded-serialization approach. Shared objects
in separate branches remain serializable. SSR tests reject highlighter
console errors as well as hydration mismatches.
The Vue hook only accepts SFCs registered by the transform. This also keeps
Nuxt DevTools' precompiled internal components out of the registry, even when
their embedded `__file` paths do not contain `node_modules`, and prevents
them from postponing app sync.

### 5. DevTools panel

`packages/core/src/panel/panel.ts` is served as the devframe's `clientAssets` SPA at
`/__storybook-devtools/`. Views: Storybook UI (embedded iframe), Component Details, Coverage
(dashboard, bulk "Generate all"), Agent Chats and Agent Settings (only when the
host offers them, through `PanelTab.available`), and About (documentation and GitHub links).
The panel has no navigation of its own. Each view is an entry in the `storybook`
dock group, and all entries share one iframe through `frameId`. The dock and the
panel exchange `open` and `ready` messages (`shared/panel-docks.ts`), so links
between views also move the dock selection. Clicking the group always shows its
menu first.

The group also holds the Component Inspector, an action dock that works on the
page without opening the panel: hovering outlines components, and a click opens
the floating context menu. For a component with stories, that menu previews one
story at a time and offers to start Storybook (`context-menu/stories-section.ts`). `devtoolsDockId` sets its ID. Component Details is
registered with `visibility: 'false'`, so it has no menu entry; Coverage links
to it for properties, story previews and docs.
With `agents` enabled, the context menu also offers "Ask an agent", which turns the
inspector off and opens the chat box beside the component.
The details header labels its editor action "Open component in editor";
its menu only includes the separate story-editor action when available. Story
navigation uses the Storybook channel API
(`__STORYBOOK_ADDONS_CHANNEL__.emit('setCurrentStory')`).

Coverage renders a searchable list of currently connected components, grouped
by story existence. A row's name opens Properties; its primary action creates
stories or opens Stories. Secondary actions are in the row menu. Search state
survives coverage refreshes. Generate all has a panel-wide in-flight guard.

The Component Details pane uses peer Properties, Stories, and Docs
tabs (`buildDetailTabs`) with ARIA tab/panel relationships and roving keyboard
focus. Properties is the default for a new component instance; Stories contains
live previews. A shared `.hl-create-story` footer keeps the story name and creation
action visible across all three tabs, outside their scrolling panes. The same
form is retained across index rebuilds for the same instance to preserve drafts
and in-flight saves. Creation reads the latest props from the registry.
Docs is omitted unless the index has a matching
entry. Selecting Docs lazily creates one iframe
(`<storybookUrl>/iframe.html?viewMode=docs&id=<docsEntryId>`). Tabs hide/show their
panes without recreating them. Refreshing props for the same instance preserves
the active tab, draft name, and loaded docs/story frames; a changed story index
or Storybook running state rebuilds the panes. A build version discards stale
async renders after a newer selection. `findDocsEntry`
(`packages/core/src/shared/story-matching.ts`) decides which entry belongs to the component:
an `autodocs`-tagged entry (Storybook synthesises it from the stories file,
so it shares that file's `importPath`/`title`) or an `attached-mdx` entry
(an `.mdx` file using `<Meta of={ComponentStories} />`, matched through its
`storiesImports`); `unattached-mdx` entries never match. When both exist,
the attached MDX entry wins. This runs against the full `storybook-index`
RPC payload (`packages/core/src/features/story-index/rpc/storybook-index.ts`, a raw proxy of
Storybook's own `/index.json`, docs entries included) — unlike
`packages/core/src/features/story-index/service.ts`'s server-side generator, which coverage and
`check-story` read and which only ever produces/consumes `type: 'story'`
entries, so docs entries never reach coverage's `hasStory` decision, the
story-creation/append path, or "visit story" navigation.

`packages/core/src/features/notifications/client/styles.ts` adapts the existing hub toasts inside the
embedded/standalone dock shadow root to Storybook’s inverse notification
surface, typography, spacing and dismiss button. The hub still owns message
history, dismissal, timing and actions. This adapter targets hub-ui 1.x
`.z-dock-toast` / `.bg-toast-glass` markup; the shared panel browser suite
checks real light/dark toasts to detect upstream changes. Rsbuild and Next
explicitly mount `@devframes/plugin-messages` to expose the message-feed
RPCs consumed by the hub toast overlay; Vite mounts it automatically.

Interactive overlay colors reflect story existence: blue without stories,
pink with stories, dashed for siblings. The name pill aligns with the
component’s left edge, with the Storybook badge outside it where space
permits; near the viewport edge the badge stays inside the row.

### 6. Story generation (server)

The `create-stories` RPC handles bulk requests from Coverage and the command
palette. It calls `create-story` sequentially with `skipNavigation` and
`suppressNotification`, then emits one summary including failed writes.
`create-story` returns `{ success: boolean }`; disabled writes and missing
serialized props count as failures, not successful creations. Single saves
retain their individual notifications. File invalidation and story-created
broadcasts still happen for each write.

`packages/*/src/<fw>/story-generator.ts` receives a payload over RPC,
generates framework-specific story source (React `.stories.tsx`, Vue
`.stories.ts`), writes or appends the file, and broadcasts
`component-highlighter:story-created` back to the client.

The work splits in two. **Serialisation** — live props to story source —
stays hand-rolled in `packages/core/src/features/story-generation/story-generator.ts` (`generateArgsContent`,
`formatPropValue`, JSX/Vue-slot handling, `toValidStoryName`); Storybook has
no equivalent, since its own `save-story` flow re-serialises args that were
already typed rather than arbitrary runtime values. **File mutation** —
appending the rendered export to a file that already exists — runs through
`packages/core/src/features/story-generation/csf-writer.ts`.
`loadCsf().parse()` validates the file. The
export name is deduped against every top-level name the file declares or
exports, its stories included. Import merging matches exported symbols,
reuses aliases, promotes type-only bindings when a value is needed, and
allocates free names for collisions. Only references in the appended
snippet are rewritten, skipping names a local shadows.

Those rules are written in `csf-writer.ts`. The reads and edits of the
file's syntax sit next to it in `story-file-editor.ts` (`openStoryFile`),
which makes text edits through the `CsfFile`'s own `editor`, so code the
writer does not touch stays as written. `CsfFile.setImport` adds a value
import, into an existing import of the module when one can take it;
`setImportSpecifiers` and `insertAfterImports` add a type-only one, and
`removeStatement` drops an emptied one. Top-level names come from the
editor's scope analysis (`scopes.program.bindings` and
`scopes.tsDeclarationNames`), plus the names of `export { … }`
specifiers. Every commit parses and indexes the file again, so an edit
that leaves invalid CSF throws and the writer falls back to the text
splice. Promoting a type-only import waits for the value import that
replaces it, and both go in one commit: a file that re-exports the type
(`export type { fn }`) is not valid CSF with neither import. The snippet is
parsed in its own `SourceEditor`, whose scope analysis finds the
references to rename. The story goes after everything else in the file,
a blank line apart.

Generators are `async` because `storybook/internal/csf-tools` is imported
lazily — same `webpackIgnore` reasoning as `packages/core/src/features/story-index/service.ts`.

Concurrent saves to the same output file are queued around the complete
read/generate/format/write operation, preventing lost exports.

Each generator computes the story's required imports
(`collectRequiredImports`) and the story's object literal once, then either
hands both to `writeStoryIntoCsf` (the file exists) or prints them into the
new-file template (it doesn't). `renderStoryExport` in
`packages/core/src/features/story-generation/story-generator.ts` is the one definition of the export around
the object, for both paths.

**Story format.** Two formats are written: CSF3 (`export const X: Story =
{…}`) and CSF factories (`export const X = meta.story({…})`, no
`Meta`/`StoryObj` imports). A new file follows the project:
`packages/core/src/features/story-generation/csf-format.ts` (`resolveStoryFormat`) reports a factory project
when `.storybook/preview` imports `definePreview` from a storybook package —
Storybook's own `isCsfFactoryPreview(loadConfig(...))`, loaded lazily —
and the renderer is React or Vue; a missing config directory, missing
preview file, unparseable preview or other renderer means CSF3, never an
error. The preview import specifier follows Storybook's new-story flow:
`#.storybook/preview` when a `package.json` from the config directory up to
the project root declares `imports`, else the relative path without
extension (always `./`- or `../`-prefixed, unlike Storybook's own, which
yields a bare `.storybook/preview` for a story next to the config dir). It
must end in `/preview`, which `CsfFile` requires to accept
`preview.meta(...)`. An *append* ignores the project's preview and follows
the file (`exportStyle` of the `StoryFileEditor`): a factory file gets
`<metaVar>.story({…})`. csf-tools have no public name for the meta
variable, so the editor reads it from the variable the `.meta()` call
around the meta's object initializes, else from the first
`metaVar.story()` story. It checks that the appended export was indexed
as a story and falls back to the text splice otherwise. A CSF3 file reuses its
first story's `: Type` annotation or `satisfies` clause, else the `Story`
alias if the file declares one, else no annotation. Mixing formats makes
`CsfFile` throw `MixedFactoryError`, so the text fallback also detects a
factory file (`const x = preview.meta(`) and never emits CSF3 into it.

**Line endings.** The writer detects the existing file's line ending (CRLF
when most breaks are CRLF, else LF) and normalises the result to it.
csf-tools' `SourceEditor` does not keep it on its own: it ends every line
like the file's first one, which differs for a file with mixed endings.

**Fallback rule.** `writeStoryIntoCsf` returns `{ code, exportName,
fallbackReason? }`. When `loadCsf` throws — a story file with
no default export, or one that does not parse — the writer falls back to a
regex splice rather than failing story creation, and reports why via
`fallbackReason`, which the generator passes back on `GeneratedStory` and
`create-story.ts` logs through `logDebug`. The splice refuses, and nothing
is written, when the story needs a value import of a name the file imports
as a type only: adding it would declare the name twice.

Before writing, `create-story.ts` runs the content through
`formatStoryFile`, a wrapper over `formatFileContent` from
`storybook/internal/common`. That applies the user project's prettier when it
has one and returns the content untouched when prettier or a
prettier/editorconfig config is missing.

### 7. Story index and coverage (server)

`packages/core/src/features/story-index/service.ts` serves the index everything server-side matches
against. `createStoryIndexService({ cwd, logDebug })` returns `{ cwd,
project, getIndex(), invalidate(filePath?, { removed? }) }` and picks between two
strategies behind that one `getIndex()`:

1. a real Storybook index built from the user's `stories` globs
   (`storybook/internal/core-server`'s `StoryIndexGenerator`, fed by an
   equivalent of Storybook's own unexported CSF indexer), built lazily on
   the first `getIndex()` call and memoised;
2. a scan for story files under `cwd`, synthesised into entries carrying
   only `id`, `type` and `importPath`, used when there is no generator to
   build (no Storybook config, or a build that threw). A synthesised
   `componentPath` is deliberately absent: it would decide membership
   outright in `findStoryCandidates`, so a same-named file beside the story
   could hide a real match, while `importPath` alone matches by path base
   and by file name.

The build result is memoised, a missing generator included, so a broken or
absent Storybook project costs one build attempt rather than one per
`getIndex()` call; `invalidate()` (with no `filePath`, or when the last build
produced no generator) drops that memo and re-resolves the Storybook project
(`storybook-project.ts`'s `invalidateStorybookProject` plus a fresh
`resolveStorybookProject` call), which is how a project that gains a
`.storybook` config (or fixes its config) picks up the real index.
`getIndex()` always resolves to an index, so callers carry no "no index"
branch.

On each index request, the service uses Storybook's
`findMatchingFilesForSpecifiers` and file timestamps to detect additions,
edits, and deletions. It invalidates only changed entries; concurrent
requests share one refresh. This also works in Next's route process and
for stories outside webpack/rspack's app dependency graph. The static
Storybook glob cache is cleared before each scan. No timer or additional
watcher needs disposal. The fallback scan follows source-directory symlinks
with realpath cycle detection (required by React 18's shared `src`).

`storybook-project.ts`'s `resolveStorybookProject(cwd, logDebug)` only caches
a `null` result when Storybook itself reports no main config found
(`MainFileMissingError` from `storybook/internal/server-errors`); any other
failure (a `.storybook/main` that momentarily fails to parse or evaluate) is
logged but not cached, so the next call re-reads the config from disk instead
of repeating the same failure forever. `resolveProjectRootSync` (used for the
`@devframes/service-open` extra root, not the story index) memoises per
`process.cwd()` rather than once per process, since a process can call it
from more than one cwd.

Consumers match through `findStoryCandidates`
(`packages/core/src/shared/story-matching.ts`) on `componentPath`/`importPath`/title rather
than a naming convention of their own: `collectCoverage` in
`packages/core/src/features/coverage/dashboard.ts` (used by the `get-coverage` RPC and
the coverage module's "Write Stories for Missing Components" command) and the
`check-story` RPC behind the overlay's create/open affordance. The panel's
`storybook-index` RPC is not one of them: it navigates by story id, which
only Storybook's own `index.json` can supply. The one definition of "this
file is a story file" lives in `packages/core/src/shared/story-files.ts` and is shared with
`packages/core/src/instrumentation/unplugin.ts`'s instrumentation `exclude` globs and `watchChange`
filter.

Index entries with `subtype: 'test'` (component tests) are not stories: Storybook nests them under their `parent`
story in the sidebar and leaves them out of component entry selection, so
`findStoryCandidates` skips them. That keeps them out of `hasStory`, story
counts, story cards and "visit story"; entries without a `subtype` (older
indexes, the file-scan fallback) count as stories. The local CSF indexer
returns no entries for an empty or whitespace-only story file, as
Storybook's own indexer does, instead of letting `loadCsf` reject it and
fail the whole index.

`StoryIndexGenerator.getIndex()` throws a `MultipleIndexingError` covering
every file that failed to parse, not a partial index with those entries
dropped, so one bad CSF file takes down the whole generated index for that
cycle. The service then serves the last successful index, which may be
stale, and logs the failure once per
distinct message rather than once per watch event. A fixed file recovers on
the next invalidate+getIndex cycle.

**Invalidation.** `create-story.ts` explicitly invalidates after a write;
`unplugin.ts` forwards story watch events when the bundler supplies them.
Request-time file checks provide correctness when those events are absent.
A full `invalidate()` discards the generator and reloads config through
`getStorybookInfo(..., { skipCache: true })`, bypassing Storybook's own cache
as well as ours. Config changes still require full invalidation or a host
restart. Each host constructs one `storyIndexService` instance at setup (`packages/core/src/kernel/context.ts`
carries it on the devframe deps). On Vite, that construction happens in
`configResolved`, not in the plugin factory: the factory runs before Vite
resolves `root`, so building the service there would anchor `.storybook`
lookup and every importPath-relative path to `process.cwd()` instead of the
app root — wrong for a monorepo with `root` set, or for Nuxt's own Vite
context. `builders/vite/plugin.ts` exposes
`storyIndexService`/`storybookFramework` on `CreateStorybookDevframeDeps` as
getters over module-scoped variables assigned in `configResolved`, so the
devframe/RPC setup that runs after it (and reads `deps` by reference) sees
the resolved-root service. Next's is memoised on the `globalThis`
singleton that also carries `state`, which shares it between
`withStorybookDevtools` and `createStorybookDevtoolsRoute` as separate
module instances — but only within one process. Next may run the webpack
compiler and the route handler in separate processes, and a `globalThis`
singleton does not cross that boundary: `watchChange` then invalidates the
compiler process's instance while the route handler serves coverage from its
own, so on Next only `create-story`'s explicit `invalidate(outputPath)` —
which runs in the route-handler process — is reliable.

**Note on Next/webpack.** `storybook/internal/csf-tools` (and, transitively,
`storybook/internal/common`) pull in `oxc-resolver`'s native `.node` binding
for tsconfig-paths resolution. A string-literal dynamic `import()` is still
*statically bundled* by webpack even though it only *runs* lazily, so
without care Next's server build fails trying to parse that binary as a
module. `packages/core/src/features/story-index/service.ts`, `packages/core/src/features/story-index/storybook-project.ts`,
`packages/core/src/features/storybook-process/launch.ts` and `packages/core/src/features/story-generation/csf-writer.ts` mark every such
import with a `/* webpackIgnore: true */` magic comment — inert on
Vite/Rollup, which don't recognize it — so webpack leaves them as real
runtime `import()`s instead of bundling them.

**Peer dependency loading.** `storybook` is a required peer. Node-side
code reaches `storybook/internal/*` through `packages/core/src/instrumentation/storybook-peer.ts`
(`loadStorybookInternal`, a memoised `createRequire` load behind a version
check against the `peerDependencies` floor, `^11.0.0`; the
check compares prereleases per semver) or through a lazy `import()`,
never through a static import in a host entry: ES module linking resolves
every static import before any body runs, so a missing or too-old
`storybook` would otherwise surface as a bare resolution error naming an
internal subpath. `createComponentHighlighterUnplugin` calls
`assertStorybookPeer()` so every host reports the requirement once at
config load. Modules shared with the browser bundles
(`packages/core/src/shared/story-matching.ts`) keep a static import of the browser-safe
`storybook/internal/csf/csf-utils` chunk, which `createRequire` cannot
replace there.

### 8. Agent chat

`packages/core/src/features/agents/` is an Agent Client Protocol (ACP) client,
off unless the `agents` option is set. `definitions.ts` resolves that option
into the agents the host may launch. `service.ts` owns the chats of one devframe
context, `session.ts` drives one chat's ACP session, `agent-process.ts` spawns
the process over stdio, and `transcript.ts` folds streamed updates into entries.

- The server owns every chat. It publishes copies to the `agent-chats` shared
  state and never reads them back, so a browser cannot forge an approval.
- The browser names an agent by ID. `get-config` returns only IDs and names;
  commands and environment never leave the server.
- Agent Settings (`panel/settings-tab.ts`) exists when `agentSettings` resolves to a
  registry URL (`registry.ts`). Choices live in local storage (`view/choices.ts`),
  which the page and the panel share. The browser still sends only an ID and a
  version: the server looks up the launch recipe, accepts only pinned `npx` and
  `uvx` packages, and rejects anything a Windows shell could interpret.
- Each chat has its own process. Closing the chat, `host:close` or process exit
  kills it. On Next, only closing the chat or process exit does.
- Shared state is re-sent in full on each change, so publishing is throttled and
  tool output and diffs are truncated. Commands awaiting approval never are.
- No `fs` or `terminal` client capability is advertised: agents use their own
  tools and ask through `session/request_permission`. The chat forwards the
  agent's own options and grants nothing itself.
- `agent-send-message` takes a component's instance ID, name and source. The
  server adds its story file and serialized props to the prompt. A remount after
  an edit changes the ID; the message then goes without props.
- The first message may be sent while the agent starts; the session holds it.
  It also carries the Storybook workflow (`storybook-skills.ts`), which points at
  the skills served by `storybook skills` through the project's package manager.
  It is left out without a Storybook config or before Storybook 11.0.0.
- Chats start on the page: "Ask an agent" in the component menu opens
  `client/agent-box.ts` beside that component, in a shadow root. Its crosshair
  button moves it to another component: `client/pick.ts` takes the next highlight
  click before it selects anything. `client/inspecting.ts` keeps the overlay on
  while either a pick or Component Details needs it.
- The Agent Chats tab lists existing chats and opens one to read, reply with text,
  approve or close. It starts none and attaches nothing.
- The box and the tab share `view/` (chat controller, composer, transcript, banner
  and their CSS). The box follows the latest chat and shows only its last turn.
  "Open full chat" calls `open-agent-chat`, which stores the chat in
  `agent-chat-request` and opens the tab. The panel consumes it.
- Agent text is rendered as DOM nodes (`view/markdown.ts`), never as HTML.
- The server questions the page through `page/query.ts`: it broadcasts
  `do-query-page`, and the first page to call `page-reply` answers. Hidden tabs
  wait, so the visible one wins. The question repeats until then, because a page
  reloading after an edit misses broadcasts.
- `agentPageTools` starts `page/mcp-server.ts`, an MCP server for the read-only
  tools in `page/tools.ts`, and hands it to each session. It is separate from
  the runtime MCP (`features/mcp/`), which serves any local agent and does not
  read HTML, styles or errors.
  It listens on loopback behind a random token and refuses browser origins.
- The page registers the same tools through WebMCP (`client/page-tools.ts`).
  `client/page-errors.ts` wraps `console` only while the option is on.
- `client/screenshot.ts` captures its own tab and waits for a marker in the video
  before cropping the page and the close-up from it. The browser needs a recent
  click. The box keeps the tab shared until it closes; a declined share is
  remembered in session storage. Chats never store the images, as they are
  re-broadcast on every change.

## Bundler hosts

| Host | Entry file | Instrumentation mount | Hook delivery | Dock/panel serving |
|------|-----------|------------------------|---------------|---------------------|
| Vite | `packages/core/src/builders/vite/plugin.ts` | `unplugin.vite()`, plus Vite-only hooks (`config`, `configResolved`, `configureServer`, `transformIndexHtml`, `handleHotUpdate`) | `'html'` via `transformIndexHtml`, or `'entry'` | devframe mounted through Vite's own dev server; dock client resolved via Vite's `/@id/{specifier}` |
| Rsbuild | `packages/core/src/builders/rsbuild/index.ts` (`storybookDevtoolsRsbuild`) | `unplugin.rspack()` in `modifyRspackConfig` | Devtools-hook script and dock bootstrap injected via `modifyHTMLTags` | `@devframes/hub` mounted on the dev server's Connect middlewares in `onBeforeStartDevServer`, over a sidecar WebSocket; dock client bundle served from `dist/client-bundled/` at `/__storybook-devtools-client/vite-devtools.mjs` |
| Next.js | `packages/next/src/config.ts` (`withStorybookDevtools`) | `createWebpackInstrumentation()` (`builders/webpack`) in `next.config.ts`'s `webpack()`, restricted to the dev client compilation | `'entry'` only, targeting Next's client bootstrap modules | Two route handlers a consuming app mounts: `createStorybookDevtoolsRoute()` (hub over a sidecar WebSocket) and `createStorybookDevtoolsClientBundleRoute()` (same client-bundle URL convention as Rsbuild); both exposed via `next.config.ts` `rewrites()` since App Router treats leading-underscore paths as private |

Notes:

- Rsbuild has no equivalent of Vite's `server.transformRequest`, so its
  runtime-helpers and framework virtual modules always read from built
  `dist/` — run `pnpm build` before using it.
- Next has no unplugin adapter for Turbopack: `withStorybookDevtools` warns
  and no-ops under `process.env.TURBOPACK` instead of crashing.
- Next's RSC gate (see Invariants) defaults to `true`; it targets
  `@storybook/nextjs` only.

## Runtime MCP

`packages/core/src/features/mcp/` serves a read-only MCP endpoint that answers
questions about the app currently open in a browser. See
[RUNTIME_MCP.md](./RUNTIME_MCP.md) for client setup, the tool contract and its
limits.

Everything that runs in the dev server's Node process lives in `node/`, the
browser side in `client/`; `index.ts` and `types.ts` are shared by both.

| File | Responsibility |
| --- | --- |
| `node/tools.ts` | The four tools: `get-app-context`, `inspect-component`, `get-component-tree`, `get-story-gaps` |
| `node/runtime-pages.ts` | Queries each trusted browser peer for a fresh snapshot, with a two-second bound per peer |
| `node/server.ts` | `createRuntimeMcp(ctx, options)`: Devframe's MCP adapter on an isolated agent context |
| `node/middleware.ts` | Connect middleware for Node dev servers: loopback socket check, 16 KiB body limit |
| `client/runtime-snapshot.ts` | The `component-highlighter:runtime-snapshot` client query |
| `types.ts` | Snapshot, tree and option types |

The tools are registered on a separate agent context whose handlers close over
the host's devframe context, so hub commands, write RPCs, terminals and
shared-state resources are not reachable through the endpoint. The hub's own
aggregate MCP stays disabled on Rsbuild and Next for the same reason. The
adapter is imported lazily from `devframe/adapters/mcp`, which delegates to
`@devframes/agentic`; core declares it as a runtime dependency so non-Vite
consumers can load it.

MCP is HTTP, not RPC, so the builders mount it:

| Host | Mount | Path | Access |
| --- | --- | --- | --- |
| Vite, Nuxt | `builders/vite/devframe-mount.ts`, on the Vite dev server | `/__storybook-devtools/mcp` | Loopback socket and Origin; optional token |
| Rsbuild | `builders/rsbuild/hub.ts`, before the hub middleware | `/__storybook-devtools/mcp` | Loopback socket and Origin; optional token |
| Next | `packages/next/src/route.ts`, inside the hub route handler | `<base>storybook-devtools/mcp` | Origin and a required token |

The `mcp` builder option (`kernel/options.ts`) defaults to enabled without a
token; `false` disables the endpoint and `{ token }` requires a bearer token.
A Next route handler has no socket to inspect, so it cannot tell a local
caller from a remote one: `createStorybookDevtoolsRoute` serves the endpoint
only when `mcp.token` is a non-empty string and answers 404 otherwise. It
waits for the hub to start before creating the agent context. In production
the route factory returns 404 handlers without allocating a sidecar.

The client query returns a random per-page ID, the URL without query or
fragment, the capture time, the selected instance ID and the mounted
instances. The shared `registry` state holds one page at a time, so the
server enumerates peers through the RPC broadcast filter and calls each one
instead of reading it. Props are returned only for an exact instance, with a
size limit. `StoryIndex.source` reports `storybook`, `scan` or `stale`; a
stale index cannot establish story gaps.

A framework runtime opts into the tree tool by installing
`window.__componentHighlighterGetComponentTree(maxNodes = 500)`; pages without
it get an explicit unsupported status. React implements it in
`packages/react/src/component-tree.ts`: the runtime keeps the roots that have
instrumented instances and walks their current fibers, taking identities from
the same `fibersById` map as the registry (so memo/forwardRef deduplication
and instance IDs match). Connected element or text output marks a component
and its ancestors as rendered; there are no layout or viewport checks.
Output is parent-first and capped without orphaning descendants. Exact
inspection also consults the tree, so transparent wrappers and text-only
components can be inspected although they have no highlighter anchor.

## Server RPC surface

Panel operations use RPC rather than individual HTTP endpoints (the only
HTTP endpoint is [runtime MCP](#runtime-mcp)). Every server routine is a `devframe` RPC
function, one file per function under `packages/core/src/features/*/rpc/`, listed in
its feature module's `rpc` array. Functions declare bare names; the
`component-highlighter` scope namespaces them on the wire (e.g. `create-story`
→ `component-highlighter:create-story`).

| RPC function | Type | Purpose |
|---------------|------|---------|
| `get-config` | query | Panel bootstrap: `{ storybookUrl, cwd, storybookDocsUrl, agents, agentSettings, agentPageTools }` |
| `storybook-status` | query | Whether the Storybook dev server is responding; carries `startFailure` if the last start died |
| `storybook-index` | query | Proxy of Storybook's `index.json`; returns an empty index when Storybook isn't reachable, since the panel navigates by story id and only Storybook's own index supplies those |
| `start-storybook` | action | Start Storybook as an interactive PTY session via `ctx.terminals` |
| `check-story` | query | Whether a story file exists for a given component path |
| `create-story` | action | Generate and write a story file; broadcasts `story-created` |
| `get-coverage` | query | Compute and return coverage data from the story index (see Story index and coverage above) |
| `push-registry-diff` | action | Client syncs registry changes to shared state |
| `scroll-to-component` | action | Panel asks the client to scroll to a component instance (by `id`, else first by name) and pulse it |
| `toggle-highlight-visibility` | action | Panel shows/hides the selected component's persistent highlight; hover and select keep working |
| `highlight-coverage-instances` | action | Panel asks the client to show/clear coverage highlights |
| `highlight-coverage-batch` | action | Panel asks the client to batch-highlight coverage instances |
| `set-highlight-mode` | action | Toggle highlight mode on the client |
| `set-prop` | action | Panel live-edits a prop on the client |
| `reset-prop` | action | Panel resets a prop to its original value |
| `select-component` | action | Client/overlay selects a component in the panel |
| `visit-story` | action | Tell the panel to navigate to a story |
| `create-stories` | action | Bulk creation with one summary notification and a `story-created` broadcast per write |
| `agent-create-chat` | action | Launch an agent by ID, at `version` for registry agents; returns `{ chatId }` |
| `agent-registry` | query | Agents people can add from the registry |
| `agent-close-chat` | action | Stop a chat's agent and remove the chat |
| `agent-send-message` | action | Start a turn; resolves before the agent replies |
| `agent-cancel` | action | Stop the running turn |
| `agent-respond-permission` | action | Answer an open permission request with one of its options |
| `agent-authenticate` | action | Start one of the agent's sign-in methods |
| `open-agent-chat` | action | Open the Agent Chats tab on a chat |
| `agent-set-option` | action | Change a session option such as the model |
| `page-reply` | action | A page's answer to `do-query-page` |
| `notify` | action | Show a toast notification via DevTools logs |
| `highlight-target` | action | Debug-log the current highlight target |
| `toggle-overlay` | action | Debug-log an overlay toggle |

`start-storybook` spawns Storybook as an interactive PTY session
(`storybook-dev`) in devframe's Terminals dock, so prompts like a
port-conflict question can be answered. That dock is a separate devframe,
`@devframes/plugin-terminals`: `@vitejs/devtools` mounts it on the Vite
host, and `packages/next/src/route.ts` / `packages/core/src/builders/rsbuild/hub.ts` mount it on their hubs so every
host has the same dock. `storybook-status` reports
`terminalDockAvailable` from the hub's registered docks, and the panel's
"Open Terminal" buttons and the failure toast's action are omitted when it
is false (a custom hub without the dock). The launch command is built by
`storybook-launch.ts`, which detects the project's package manager via
`storybook/internal/common`'s `JsPackageManagerFactory` and falls back to
`npx` when detection fails; the command is `storybook dev -p <port>` with no
browser flag. Whether a browser opens by default, and whether `--no-open`
is a known option, changed across Storybook 11 builds, so the child's env
sets `BROWSER=none` instead — the
launcher honours it in every version (`openBrowser` returns without opening) — and
`--ci` is avoided because it also disables the prompts below. The child
inherits the host dev server's env
with `STORYBOOK=true` set and `PORT` pinned to Storybook's port: Storybook's
CLI lets `PORT` override `-p`, and Next's dev server exports its own port
under that name, so an inherited value would bind Storybook to the app's
port while the panel polls `storybookUrl` forever. The panel's "Open Terminal" buttons
and the failure toast deep-link to it via `hub:docks:activate`. A dead
session stays registered for its scrollback; the next start respawns it.

Open-in-editor goes through the `@devframes/service-open` wire service,
registered on every host as `devframes:service:open:open-in-editor`. The
panel and overlay feature-detect it (`hasOpenService()` in
`packages/core/src/features/highlighter/client/overlay/index.ts`, checking the synced `devframes:services` shared
state) and fall back to Vite's `/__open-in-editor` endpoint only when no
install of the service has advertised itself at all.

On the Vite host, `@vitejs/devtools` mounts `@devframes/plugin-messages`,
which declares the same wire service and installs it before this plugin's
devframe mounts. The two mounts do not share a service registry, so this
plugin's install registers the same RPC function a second time; devframe
rejects it with a non-fatal `DF0021` diagnostic and keeps the first
registration. On that host the service therefore runs with
`plugin-messages`' options, not this plugin's `roots`. Rsbuild and Next own
their hub, so this plugin's installation is the only one there.

## Key modules (where to edit)

| Module | Responsibility |
|--------|---------------|
| `packages/core/src/kernel/framework.ts` | `FrameworkConfig` contract and `defineFramework` |
| `packages/core/src/kernel/module.ts` | `DevtoolsModule` contract and `defineDevtoolsModule` |
| `packages/core/src/kernel/hooks.ts` | Host hook registry (`hookable`) |
| `packages/core/src/kernel/context.ts` | Host deps and state; maps a devframe context to its deps |
| `packages/core/src/kernel/devframe.ts` | The `storybook-devtools` devframe: module RPC and shared state, panel assets |
| `packages/core/src/kernel/hub.ts` | Diagnostics and each module's `setupHub` |
| `packages/core/src/kernel/options.ts` | Builder options shared by every host |
| `packages/core/src/features/builtin-modules.ts` | Shared module order and browser-safe UI registry |
| `packages/core/src/features/index.ts` | Server module assembly and RPC type augmentation |
| `packages/core/src/instrumentation/unplugin.ts` | Portable instrumentation core: transform pipeline, coverage tracking, virtual-module resolution |
| `packages/core/src/instrumentation/diagnostics.ts` | `CH_*` diagnostics catalog |
| `packages/core/src/instrumentation/runtime-helpers.ts` | Shared runtime tracking: DOM anchoring, serialization coalescer, live prop-edit machinery |
| `packages/core/src/builders/vite/` | Vite builder: transform plugin, Vite config, devframe mount |
| `packages/core/src/builders/rsbuild/` | Rsbuild builder: rspack instrumentation, HTML tags, hub and client-bundle middleware |
| `packages/core/src/builders/webpack/` | webpack instrumentation and the `virtual:` scheme relay |
| `packages/core/src/builders/shared/` | Client-bundle serving, sidecar port, framework bundler config |
| `packages/core/src/features/highlighter/` | Registry, selection, live props; overlay and context menu (`client/`); inspector tab (`panel/`) |
| `packages/core/src/features/coverage/` | Coverage computation, coverage commands, coverage tab |
| `packages/core/src/features/story-generation/` | Story RPCs, CSF writer (`csf-writer.ts`, with its csf-tools reads and edits in `story-file-editor.ts`) and format, story-file helpers (`story-file/`), interaction recording and codegen |
| `packages/core/src/features/story-index/` | Story index service and Storybook project resolution |
| `packages/core/src/features/storybook-process/` | Storybook launch, process lifecycle, Storybook tab |
| `packages/core/src/features/notifications/` | Notification abstraction (DevTools Logs API + console fallback) |
| `packages/core/src/features/agents/` | ACP client, agent processes, Agent Chats and Agent Settings tabs |
| `packages/core/src/features/navigation/` | Panel config, tab navigation, docs URL and command |
| `packages/core/src/features/mcp/` | Runtime MCP: read-only tools, fetch handler, Connect middleware, client snapshot query |
| `packages/core/src/panel/` | Panel shell: tab lifecycle in `tabs.ts`, shared services in `context.ts`, `state.ts` and `rpc.ts` |
| `packages/ui/src/` | Shared light and dark tokens, icons and prop editor for the panel and context menu |
| `packages/core/src/client/listeners.ts` | In-page entry: event wiring, highlight mode state, keyboard shortcuts |
| `packages/core/src/client/vite-devtools.ts` | Client script of every Storybook dock |
| `packages/core/src/client/panel-docks.ts` | Syncs the selected dock with the panel iframe and the overlay |
| `packages/core/src/shared/` | Registry types, story matching, instance selection, story-file patterns |
| `packages/react/src/` | React transform (module parsing in `module-facts.ts`), runtime module, component tree capture, devtools hook, story generator, dedupe check |
| `packages/vue/src/` | Vue transform, runtime module, devtools hook, prop serialization, story generator |
| `packages/nuxt/src/index.ts` | Nuxt Vite plugin, SSR head-script helpers, dev-server bridge module |
| `packages/next/src/` | `config.ts` (webpack composition), `route.ts` (hub and token-gated runtime MCP) and `client-bundle-route.ts`, cross-module `global-state.ts` |

## Window globals (automation / testing hooks)

| Global | Purpose |
|--------|---------|
| `__componentHighlighterRegistry` | Live component instance `Map` |
| `__componentHighlighterEnable()` | Enable highlight mode (bypass dock) |
| `__componentHighlighterDisable()` | Disable highlight mode |
| `__componentHighlighterIsActive()` | Check if highlight mode is on |
| `__componentHighlighterDeactivateDock()` | Turn the inspector off, with its dock |
| `__componentHighlighterSelectById(id)` | Select a component instance by registry ID |
| `__componentHighlighterGetRegistry()` | Return the live name→filePath registry Map |
| `__componentHighlighterDebug` | Set `true` for verbose debug logging |
| `__componentHighlighterActivateTracking()` | Turn on prop serialization (called automatically when a DevTools client connects) |
| `__componentHighlighterCanEditProps()` | True when live prop editing is available |
| `__componentHighlighterSetProp(id, path, {kind,text})` | Live-edit a prop; returns `{ok, error?}` |
| `__componentHighlighterResetProp(id, path)` | Revert a previously-edited prop; returns `{ok, error?}` |
| `__componentHighlighterGetEditedProps(id)` | Top-level prop keys currently edited, for the reset affordance |
| `__componentHighlighterGetComponentTree(maxNodes?)` | Rendered component forest for runtime MCP; installed by runtimes that support it (React) |

## Panel-client communication (RPC-based)

The panel is a standalone HTML app that can pop out into its own window.
Panel-to-client communication is a server relay: panel calls a server RPC
function, the server broadcasts, a client-registered handler acts on the DOM.

| Server RPC (panel calls) | Client broadcast handler | Purpose |
|--------------------------|-------------------------|---------|
| `push-registry-diff` | — (client pushes to server) | Client syncs registry changes to shared state |
| `scroll-to-component` | `do-scroll-to-component` | Scroll the app page to a component instance and pulse it |
| `toggle-highlight-visibility` | `do-toggle-highlight-visibility` | Show/hide the selected component's persistent highlight |
| `highlight-coverage-instances` | `do-highlight-coverage` | Show/clear coverage highlights |
| `highlight-coverage-batch` | `do-highlight-coverage-batch` | Batch-highlight coverage instances (Highlight missing button) |
| `set-highlight-mode` | `do-set-highlight-mode` | Toggle highlight mode |
| `set-prop` | `do-set-prop` | Panel live-edits a prop via `__componentHighlighterSetProp` |
| `reset-prop` | `do-reset-prop` | Panel resets a prop via `__componentHighlighterResetProp` |
| `select-component` | `do-select-component` | Client/overlay selects a component in the panel |
| `visit-story` | `do-visit-story` | Tell the panel to navigate to a story |
| `create-stories` | `story-created` (per write) | Bulk creation with one summary notification |
| `notify` | — (server-side only) | Show a toast notification |
| — (create-story handler) | `story-created` | Server broadcasts the story creation result; client relays it to `visit-story` when Storybook is running |
| — (command handler) | `do-open-url` | Open a URL in a new tab (e.g. Storybook docs) |
| — (command handler) | `do-open-panel-tab` | Switch the dock to the entry of a panel tab |
| — (command handler) | `do-switch-tab` | Switch to a specific panel tab |

## Shared state (auto-synced between server and clients)

| Key | Type | Purpose |
|-----|------|---------|
| `registry` | `SerializedRegistryInstance[]` | Component instances synced from client to panel |
| `pending-visit` | `{ relativeFilePath, preferredStoryName } \| null` | Story navigation request, consumed by the panel |
| `pending-tab` | `string \| null` | Tab switch request, consumed by the panel |
| `highlight-active` | `boolean` | Whether highlight mode is on |
| `highlights-visible` | `boolean` | Whether the selected component's persistent highlight is shown; the client owns it, the panel mirrors it for the Show/Hide highlights label |
| `selected-component` | `SerializedRegistryInstance \| null` | Currently selected component |
| `agent-chats` | `{ chats: AgentChat[] }` | Agent conversations, written only by the server |
| `agent-chat-request` | `{ chatId: string \| null }` | Chat the page asked to open, consumed by the Agent Chats tab |
| `highlighter-tab-active` | `boolean` | Whether Component Details is open; written by the panel, cleared by the dock script on close; drives whether client clicks open the panel or the context menu |

## DevTools commands (Mod+K palette)

| Command ID | Title | Shortcut | Description |
|------------|-------|----------|-------------|
| `storybook:toggle-highlight-mode` | Toggle Component Inspector | `Mod+Shift+H` | Start/stop inspecting components |
| `storybook:create-missing-stories` | Write Stories for Missing Components | — | Generate stories for all visible uncovered components |
| `storybook:see-coverage` | See Component Coverage | — | Open the coverage dashboard |
| `storybook:open-docs` | Open Storybook Docs | — | Open the Storybook documentation site |

## Keyboard shortcuts

| Key | Action | Context |
|-----|--------|---------|
| `Mod+K` | Open command palette | Any time DevTools is active |
| `Mod+Shift+H` | Toggle highlight mode | Any time DevTools is active |
| `Alt` (press) | Toggle click-through mode | While highlight mode is on |
| `Escape` | Clear selection | While a component is selected |
| `Escape` x2 | Exit highlight mode | While highlight mode is on |

## Invariants

1. **Cross-framework parity.** User-visible behavior stays aligned across
   supported frameworks unless intentionally documented otherwise.

2. **Stable metadata pathing.** Story save actions depend on correct
   component path/name metadata. Regressions here surface as unknown paths
   or wrong story targets.

3. **CI-safe automation path.** E2E must not require manual Vite DevTools
   authorization. Activation hooks/config must stay deterministic.

4. **Shared e2e reuse first.** Common behavior belongs in shared e2e
   helpers/suites. Framework-specific specs cover true deltas only.

5. **Lazy prop serialization.** Components register cheaply (id/meta/element)
   at all times; prop serialization is gated by `isTrackingActive()` and
   only turns on once a DevTools RPC client connects. Per-render updates are
   coalesced to one serialization per animation frame. Always route
   serialization through `scheduleSerialization`, never call `serializeProps`
   directly on the hot path.

6. **Only `serializedProps` crosses RPC.** Raw live props hold unclonable
   values (functions, DOM nodes, circular structures). Every server/panel
   consumer reads `serializedProps`, never raw props. The serializer reduces
   non-story-safe values to a marker (`__isJSX`, `__isFunction`, `__isDate`,
   `__isObject`) so the wire payload is always structured-clone-safe.

7. **React detection is non-intrusive.** No HOC/boundary wrapper. Detection
   runs off the React DevTools fiber tree; the build-time transform only
   appends the `__chRegisterMeta` tag.

8. **RSC gate is opt-in.** The `rsc` option is off by default — every
   component is treated as a client component. When `rsc: true`, the
   transform tags only modules with a leading `"use client"` directive,
   leaving server-component modules untouched so the client runtime never
   enters the server graph. Owned by
   `packages/react/src/transform.ts` (the gate) and
   `hasUseClientDirective` in `module-facts.ts`, covered by the "RSC mode"
   unit tests.

9. **Hook script loads before module scripts.** The inline DevTools hook
   must be injected into `<head>` before any module script, so it exists
   before react-dom (or Vue) registers its renderer.

10. **React 18 and 19 fiber-field constraints.** Both versions are required
    and both are E2E-gated (`playground/react` + `playground/react18`). The
    runtime must not depend on `_debugSource` (removed in 19) or
    React-internal tag-number constants — only the typeof-guarded reconciler
    hook contract and fiber fields stable since React 16. Source identity
    comes from the `__chRegisterMeta` tag, not React internals.

11. **React dedupe only on a detected mismatch.** `react({ dedupe })` (default
    `'auto'`) adds `react`/`react-dom` to the bundler's dedupe list only when
    `resolveReactDedupe` detects a React-major mismatch between the app and
    this plugin's own `react-element-to-jsx-string` dependency. Single-
    version React 19 apps get no config mutation. `false` opts out but logs
    a warning on a detected mismatch.

12. **Fiber walk is synchronous on commit.** React batches a render pass
    into one commit, so the walk runs once per render pass, not per
    `setState`. This keeps register/update event ordering deterministic for
    the overlay/panel state machine. Do not move it to
    `requestAnimationFrame` (throttled in background tabs) or a microtask
    (reorders events relative to the commit).

13. **Multi-renderer `overrideProps` capture.** More than one renderer can
    register on the devtools hook — for example Next's App Router registers
    a react-dom instance without `overrideProps` alongside the real client
    renderer, plus the RSC flight renderer. `handleCommit`
    (`runtime-module.ts`) re-checks each commit's renderer until one exposes
    `overrideProps`, rather than latching onto whichever renderer committed
    first.

14. **Shadow DOM context menu.** Rendered inside Shadow DOM to isolate
    styles. Key interactive elements have stable IDs for E2E:
    `#open-component-btn`, `#story-name-input`, `#save-story-btn`,
    `#save-story-with-interactions-btn`.

## Tests that protect this architecture

Baseline commands:

```bash
pnpm build
pnpm test --run
pnpm typecheck
pnpm exec playwright test
pnpm exec playwright test --config=playwright.storybook.config.ts
```

Focused e2e entrypoints:

```bash
# Framework-specific detection
pnpm exec playwright test e2e/playground-react-detection.spec.ts     # React 19
pnpm exec playwright test e2e/playground-react18-detection.spec.ts    # React 18 + serialization fidelity
pnpm exec playwright test e2e/playground-vue-detection.spec.ts
pnpm exec playwright test e2e/playground-nuxt-detection.spec.ts       # Nuxt SSR

# Rsbuild host detection (React 19, playground/react/src via symlink) + shared suites
pnpm exec playwright test e2e/playground-rsbuild-detection.spec.ts   # port 5177 — run `pnpm build` first

# Next.js host detection (React 19, App Router, RSC boundary) + shared suites
pnpm exec playwright test e2e/playground-next-detection.spec.ts      # port 5178

# Shared suites are registered by each playground spec; filter by suite name
pnpm exec playwright test -g "common highlighter features"

# Storybook dock group, inspector activation and panel rendering (all six hosts)
pnpm exec playwright test -g "storybook panel render"

# Runtime MCP (all six hosts)
pnpm exec playwright test -g "Runtime MCP"

# Agent Chats tab against a scripted ACP process (all six hosts)
pnpm exec playwright test -g "agent chat"

# Listeners-ready registry replay (late-loading listeners recovery, all playgrounds)
pnpm exec playwright test -g "listeners-ready registry replay"
```

Playwright runs tests within each playground sequentially because panel RPC
and shared state are server-global. CI uses two workers to run independent
playground projects concurrently. The disk-writing Storybook integration
suite explicitly retains one worker because hosts share story files and a
Storybook port. Close active inspector previews on test ports, or use
isolated playground ports, to prevent manual sessions from changing test state.

CI builds first, then runs unit tests, typechecking, the regular browser suite,
and the serial Storybook integration suite against the workspace's locked
Storybook 11 version. Their HTML reports use separate
subdirectories so the second run does not overwrite the first.
`PLAYWRIGHT_PORT_OFFSET` offsets all playground ports and disables reuse of
existing servers; `STORYBOOK_E2E_URL` changes the playgrounds' Storybook URL and
the integration suite's target together. The serial suite must also run
separately from unit tests, because it mutates fixtures used by indexing tests.

`packages/core/tests/package-dependencies.test.ts` parses built ESM imports and checks that
external packages are declared as dependencies or peers, rather than relying
on workspace hoisting. `@vue/compiler-sfc` and `@vitejs/devtools-kit` are runtime
dependencies; `react-is` is resolved directly by the React adapters and is also
a runtime dependency. The same file checks that `@devframes/agentic` is
declared at the version `devframe` expects. React is an optional peer for the React runtime.

The playgrounds import `client/listeners` eagerly for deterministic E2E
activation; real consuming apps don't, so their listeners module loads late
(via the async DevTools client) and misses the initial register events.
`e2e/common-listeners-replay-suite.ts` covers the recovery path: it clears
the client registry, re-dispatches `component-highlighter:listeners-ready`,
and asserts the runtime replays the full registry with working highlighting.

## Design follow-ups

Coverage-list and highlighter-tab design decisions are documented in
[DESIGN_FOLLOW_UPS.md](./DESIGN_FOLLOW_UPS.md).

## Known caveats

- **Intermittent E2E flake**: `e2e/common-highlight-panel-state-suite.ts` →
  "panel close then dock activate clears stale selection and shows context
  menu" can intermittently show the context menu when it expects it
  suppressed. It is a race between `PANEL_HIGHLIGHTER_ACTIVATE` propagation
  and `SELECT_COMPONENT` in the highlight state machine.
- **RSC**: server components never run the devtools hook, so they are
  invisible to detection. This is by design.
- **Detection scope**: only exported, statically-named, PascalCase
  components are tagged, since only exported components can have stories.

## Maintenance rule

When you change any of the following, update this file in the same PR:

- module responsibilities
- story creation flow
- server RPC surface
- runtime registration model
- context menu structure or IDs
- panel tabs or features
- keyboard shortcuts
- window globals
- test architecture assumptions
- runtime MCP tools, endpoint paths or access rules
- framework parity expectations
