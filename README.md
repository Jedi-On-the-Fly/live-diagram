# live-diagram

Live state, click events and replay for Mermaid diagrams.

[![npm](https://img.shields.io/npm/v/live-diagram)](https://www.npmjs.com/package/live-diagram)
[![MIT licensed](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![no runtime dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
![no build step required](https://img.shields.io/badge/build%20step-optional-brightgreen)

![A CI pipeline running live inside a Mermaid diagram](docs/media/pipeline.gif)

live-diagram connects Mermaid diagrams to your application's state. Nodes update
as work runs, display badges and data, and send click events back to your app.
You can stream updates live or replay recorded runs.

[Try the demos](https://jedi-on-the-fly.github.io/live-diagram/demo/). Start with the
[playground](https://jedi-on-the-fly.github.io/live-diagram/demo/playground.html) (paste your own Mermaid,
add state, share the URL), then a
[CI pipeline](https://jedi-on-the-fly.github.io/live-diagram/demo/pipeline.html) running live, a
[GitHub Actions run](https://jedi-on-the-fly.github.io/live-diagram/demo/github-actions.html) drawn from the
API, a [state machine](https://jedi-on-the-fly.github.io/live-diagram/demo/state-machine.html) you drive by
clicking, a [run replay](https://jedi-on-the-fly.github.io/live-diagram/demo/replay.html) you can scrub, a
[health map](https://jedi-on-the-fly.github.io/live-diagram/demo/infra.html) fed by a poller.
Or open [`starter.html`](starter.html) from a clone. It runs from a single file without a build step.

## Why

A diagram in a README can show how a system fits together, but it doesn't show
what's happening in that system now.

Adding live updates means handling a lot of small details: preserving zoom and
pan across renders, keeping click handlers attached, mapping SVG elements to
node IDs, and updating colours without parsing the whole diagram again.
live-diagram handles these, along with theme switching and a replay timeline.
It grew out of a production application that needed this behaviour.

```js
diagram.patch({ build: 'success', test: { state: 'running', badge: '4.2s' } });
```

You can use an existing Mermaid flowchart directly:

```js
new LiveDiagram({ mount: '#diagram', graph: `flowchart LR
  ingest[Ingest] --> validate{Valid?}
  validate -- yes --> load[(Warehouse)]
  validate -- no  --> quarantine[[Quarantine]]` });
```

## Install

```bash
npm install live-diagram
```

You can also load the UMD build from a `<script>` tag. The build declares no
dependencies of its own:

```html
<div id="diagram" style="height: 420px"></div>

<script src="https://cdnjs.cloudflare.com/ajax/libs/mermaid/10.9.1/mermaid.min.js"></script>
<script src="https://unpkg.com/live-diagram/dist/live-diagram.umd.min.js"></script>
<script>
  const diagram = new LiveDiagram({
    mount: '#diagram',
    graph: {
      direction: 'LR',
      nodes: {
        build: { label: 'Build' },
        test:  { label: 'Test' },
        ship:  { label: 'Ship', shape: 'stadium' }
      },
      edges: [{ from: 'build', to: 'test' }, { from: 'test', to: 'ship' }]
    }
  });

  diagram.patch({ build: 'success', test: { state: 'running', badge: '4.2s' } });
  diagram.on('nodeClick', ({ id, state }) => console.log(id, 'is', state));
</script>
```

Mermaid is a peer dependency: supply version 10 or later. ESM
users import from source (`import { LiveDiagram } from 'live-diagram'`) and get
tree-shakeable modules and TypeScript declarations. React users can skip the
effect setup with the React component:

```jsx
import { LiveDiagramView } from 'live-diagram/react';

<LiveDiagramView graph={graph} patch={{ build: 'success' }} onNodeClick={({ id }) => select(id)} />
```

## Three ways to embed it

The `LiveDiagram` class provides the API documented below. The custom element
and documentation hydration both use it.

The custom element works without a framework. You can use it in React, Vue,
Svelte, Astro, Rails, Django and documentation sites:

```html
<live-diagram height="380px" controls
  graph='{"nodes":{"a":"Alpha","b":"Beta"},"edges":[{"from":"a","to":"b"}]}'></live-diagram>
```

It also takes `src="/runs/latest.json"` and `fit="observe"`. The latter refits the diagram
whenever its container resizes, until the user zooms manually. Clicks emit a `nodeclick` DOM event.

For documentation, hydration turns code blocks into diagrams without requiring
authors to write JavaScript. Add `data-auto` to the script tag to convert every
recognised block on the page:

```html
<script src="https://unpkg.com/live-diagram/dist/live-diagram.umd.min.js" data-auto></script>
```

~~~markdown
```live-diagram
{ "graph": { "nodes": { "a": "Alpha", "b": "Beta" }, "edges": [{ "from": "a", "to": "b" }] },
  "events": [{ "t": 0, "node": "a", "state": "running" }, { "t": 800, "node": "a", "state": "success" }] }
```
~~~

The fence is recognised whether your site puts the language class on the `<code>`, the `<pre>`
or a wrapping `<div>`. A `<script type="application/live-diagram+json">` block also works on
sites that strip it. A spec carrying `events` is replayable, and shows the recorded end state at
rest. See [integrations/](integrations/) for Docusaurus, VitePress, MkDocs and Astro, including
the one-line fix each single-page docs site needs.

## The idea

The API follows two rules:

1. `patch()` is the only way state changes.
2. The library never mutates the graph you gave it.

Replay, live streaming, run comparisons and click interactions all use this
same state model.

### Bring your own Mermaid

`graph` accepts a Mermaid flowchart definition or a graph object. The parser preserves
shapes, every edge form, inline and pipe labels, chains, `&` groups and subgraphs. IDs
that Mermaid allows but this library does not are rewritten consistently (`my-node` becomes
`my_node`), including references at both ends of each edge. Unsupported diagram types,
such as `sequenceDiagram`, are rejected with an error naming the type.

The same is true wherever a graph is accepted: `setGraph()`, the `<live-diagram graph="…">`
attribute, and a fenced `live-diagram` block in your docs may all hold source instead of JSON.
`parseMermaid(source)` is exported if you want the graph object itself.

### State diagrams too

You can also use `stateDiagram-v2` source to display a state machine:

```js
new LiveDiagram({ mount: '#diagram', graph: `stateDiagram-v2
  [*] --> Idle
  Idle --> Running : start
  state Running {
    [*] --> working
    working --> [*]
  }
  Running --> [*]` });
```

`[*]` becomes a start or stop node per scope, composite states become groups, and a transition
naming a composite is redirected to its start or stop. Notes are read and discarded.

### Structure is not state

A graph defines labels, shapes, edges and groups. The library freezes this
structure so state updates cannot change it.

A state vocabulary maps each status name to its appearance:

```js
const states = {
  running: { icon: '▶', style: 'fill:#fef9c3,stroke:#ca8a04', darkStyle: 'fill:#854d0e,stroke:#facc15' },
  success: { icon: '✓', style: 'fill:#dcfce7,stroke:#16a34a', darkStyle: 'fill:#14532d,stroke:#4ade80' }
};
```

You can change a state's appearance or add a status by editing the vocabulary,
without changing the renderer. Colours may also be written as `rgb()` / `rgba()` / `hsl()`.
These are converted to hex when the vocabulary is built because Mermaid's style
grammar cannot parse a comma inside a declaration. The default vocabulary includes
`idle`, `queued`, `running`, `waiting`, `success`, `error` and `skipped`, with light
and dark styles for each. You can use these defaults without configuring a vocabulary.

Vocabularies can describe other kinds of state. The
[state machine demo](demo/state-machine.html) uses `current` / `visited` /
`available` / `unreachable`.

### Updating state

```js
diagram.patch({ build: 'running' });                          // shorthand
diagram.patch({ build: { state: 'success', badge: '4.2s' } }); // with a badge
diagram.patch({ build: { data: { exitCode: 0 } } });           // payload, no visual change
diagram.patch({ build: { badge: null } });                     // clear
```

A patch reports whether it was structural (a node changed state) or decorative
(a badge changed). State changes repaint the existing SVG in place, avoiding
the flashing caused by parsing and rendering it again. Updating a duration
badge does not trigger graph layout.

### Edges have state too

Edge states can show which path traffic took, which dependency is failing or which branch ran.
Address an edge as `from->to`, or give it an explicit `id` when you have parallel edges,
and update it with a patch:

```js
diagram.patch({ api: 'degraded', 'api->db': 'error', 'edge->gateway': { state: 'up', data: { rps: 412 } } });
diagram.on('edgeClick', ({ from, to, state, data }) => { … });
```

A state's edge treatment comes from `edgeStyle` / `darkEdgeStyle`, which default to the state's own
stroke colour, so a vocabulary that only describes nodes still colours edges sensibly. Edges repaint
in place like nodes, and a `running` edge animates its dash.

### Adding overlays to nodes

Alongside badges, `overlay()` lets you attach HTML to a node. This can be a progress bar,
sparkline, avatar, retry button or a line of streaming output:

```js
const bar = diagram.overlay('build', '<progress max="100" value="0"></progress>', { position: 'bottom' });
bar.querySelector('progress').value = 60;      // it returns the element, because you keep using it

const retry = document.createElement('button');
retry.onclick = () => rerun('build');
diagram.overlay('build', retry, { position: 'top-right', offset: [0, -4] });
```

Overlays support nine anchor points (`top-left` through `bottom-right`, plus `center`).
They survive re-renders, follow zoom and pan, and hide when their node is absent from
the current graph. The library positions the element; your code controls its contents.

### Handling events

```js
diagram.on('nodeClick', ({ id, node, state, badge, data, element }) => { … });
diagram.on('nodeHover', (payload) => { … });   // null on leave
diagram.on('change', ({ changed, structural, snapshot }) => { … });
diagram.on('select', ({ id, previous }) => { … });   // id is null when cleared
diagram.on('render', ({ nodes, definition }) => { … });
diagram.on('error',  ({ source, error }) => { … });
```

Clicks are delegated from the container rather than wired through Mermaid's
`click` directives: they survive re-renders, need no global callback name, and
are unaffected by `securityLevel`. Nodes also support keyboard interaction through
`tabindex`, `role="button"`, Enter/Space, and an `aria-label` carrying the
current state.

### Selection is not state

An editor, or a page that shows details beside the diagram, needs to say which node the reader is
looking at. That is not how the node is *doing*, so it does not go through `patch()`:

```js
const diagram = new LiveDiagram({ mount: '#diagram', graph, selectable: true });
diagram.on('select', ({ id }) => showDetails(id));   // a click selects; so does diagram.select('build')
diagram.select('build->test');                        // edges too
diagram.select(null);
```

The selected element carries `data-ld-selected` and is outlined in `--ld-selected`. The selection
survives re-renders, theme changes and `setGraph()` for as long as its id exists, is never part of a
snapshot, and a timeline never touches it.

### The timeline

Because state only ever arrives as an ordered stream of patches, the component
that renders *now* can render any earlier moment:

```js
const tl = diagram.timeline(events);   // [{ t, node, state, badge? }] or [{ t, patch }]

tl.seek(4200);                 // fold everything up to t = 4.2s
tl.step();                     // exactly one event
tl.play({ speed: 2, loop: true });
tl.pause(); tl.reset();
```

Seeking backwards rebuilds state from the beginning of the event stream, so
scrubbing works in both directions. See the
[replay demo](demo/replay.html).

### Sources

A source implements `start(emit)` and `stop()`. The library includes three sources,
and you can implement this interface to connect your own.

```js
import { webSocketSource, eventSourceSource, pollSource } from 'live-diagram';

// Translate your protocol into patches. Return null to ignore a message.
diagram.connect(webSocketSource('wss://ci.example.com/events', {
  parse: (msg) => (msg.type === 'node_status' ? { [msg.nodeId]: msg.status } : null)
}));

diagram.connect(pollSource(() => fetch('/health').then((r) => r.json()), { interval: 1500 }));
```

`connect()` returns a detach function. `webSocketSource` reconnects; `pollSource`
chains its timer so a slow poll never stacks.

## Exporting and sharing

```js
import { toSVG, toPNG, download, shareUrl, applyShared } from 'live-diagram';

const svg = toSVG(diagram, { background: '#fff' });   // standalone, badges redrawn into the SVG
await download(diagram, { format: 'png', filename: 'run.png', scale: 2 });

location.hash = shareUrl(diagram, { graph: source }).split('#')[1];
applyShared(diagram);                                  // on the other end
```

SVG exports redraw badges but cannot include arbitrary HTML overlays. PNG export
does not support Mermaid's default HTML labels: `toPNG` rejects these diagrams.
Use `mermaidRenderer({ svgLabels: true })` when you need PNG output.
Sandboxed pages, such as Claude artifacts and some embeds, block downloads they
did not initiate. In those environments, provide the output of `toSVG()` instead.

## The kit

The optional legend, inspector and playback controls use data the diagram already holds:

```js
import { legend, inspector, transport } from 'live-diagram';

legend(diagram, { mount: '#legend', hideUnused: true });     // swatches + live counts
inspector(diagram, { mode: 'tooltip' });                      // hover card; 'panel' for a sidebar
transport(diagram, diagram.timeline(events), { mount: '#transport', speed: 2 });
```

Each returns `{el, destroy()}`, styles itself from the same tokens as the diagram, and unsubscribes
cleanly. `inspector` takes a `template(payload)` if the default list of fields is not what you want.
The core has no dependency on these components.

## API

### `new LiveDiagram(options)`

| Option | Type | Default | What it does |
|---|---|---|---|
| `mount` | `Element \| string` | N/A | Where to render. Required. |
| `graph` | `object \| string` | N/A | `{direction, nodes, edges, groups}` or Mermaid source. Required. |
| `states` | `object` | defaults | State vocabulary, merged over the built-in one |
| `extendStates` | `boolean` | `true` | `false` starts from an empty vocabulary |
| `initial` | `object` | N/A | A patch applied before the first render |
| `defaultState` | `string` | `'idle'` | State for nodes that have not received an update |
| `renderer` | `object` | `mermaidRenderer()` | Renderer adapter |
| `theme` | `'light' \| 'dark' \| 'auto'` | `'auto'` | `auto` follows `data-theme` then `prefers-color-scheme` |
| `showIcons` | `boolean` | `false` | Prefix labels with the state icon (requires re-rendering on state changes) |
| `controls` | `boolean` | `false` | Built-in zoom / fit buttons |
| `autoFit` | `boolean \| 'observe'` | `true` | Fit once after the first render; `'observe'` keeps refitting as the container resizes, until the user zooms by hand (ignored in bare mode); `false` never fits |
| `strict` | `boolean` | `false` | Throw on patches naming unknown nodes instead of reporting them |
| `selectable` | `boolean` | `false` | A click (or Enter/Space) on a node or edge selects it before `nodeClick` / `edgeClick` fires |
| `badgePosition` | `string` | `'top-right'` | Where a badge sits on its node: any overlay anchor (`top-left` … `bottom-right`, `center`) |
| `badgeOffset` | `[x, y]` | — | Extra pixels for badges. Unset, the default corner is drawn six pixels in, a named position not at all |
| `viewport` | `object \| false` | N/A | `{min, max, step, pan, wheelZoom, maxFitScale}`; `false` enables bare mode, disabling the scroller, pan and wheel zoom for hosts that handle scrolling |

### Methods

| Method | Returns | Notes |
|---|---|---|
| `patch(patch)` | `this` | The one way state changes |
| `setState(id, state)` | `this` | Shorthand for one node |
| `badge(id, text)` | `this` | `null` clears |
| `data(id, payload, merge)` | `this` | Arbitrary payload per node |
| `get(id)` | `{state, badge, data}` | |
| `select(id)` / `selected` | `this` / `?string` | A node or edge id; `null` clears. View state: never in `snapshot()`, never replayed |
| `getEdge(id)` | `{state, data}` | Edges are addressed `from->to` |
| `overlay(id, content, opts)` | `Element` | Anchors HTML to a node; `null` removes |
| `clearOverlays()` | `this` | Removes overlays; preserves badges |
| `connection` / `lastUpdate` | `string` / `number` | `'live' \| 'stale' \| 'none'` |
| `snapshot()` | `{states, badges, data}` | Returns a copy of the current state |
| `restore(snapshot)` | `this` | Replaces the current state |
| `clear()` | `this` | Back to the default state |
| `setGraph(graph)` | `this` | Keeps the state of nodes that still exist |
| `setStates(states)` | `this` | Swap the vocabulary |
| `setTheme(theme)` | `this` | |
| `timeline(events)` | `Timeline` | |
| `connect(source)` | `function` | Returns a function that detaches the source |
| `fit()` / `zoom(n)` / `zoomIn()` / `zoomOut()` / `resetView()` | `this` | |
| `definition()` | `string` | The current Mermaid source, for export and debugging |
| `svg()` | `string` | The current SVG markup |
| `render()` | `Promise` | Force a full re-render |
| `destroy()` | N/A | Detaches sources, timers, listeners and DOM |

Also exported: `Timeline`, `StateStore`, `Viewport`, `Emitter`, `parseMermaid`, `parseStateDiagram`,
`toSVG`, `toPNG`, `download`, `shareUrl`, `applyShared`, `encodeState`, `decodeState`,
`buildDefinition` (graph + state → Mermaid source, a pure function),
`normalizeGraph`, `normalizeStates`, `diffSnapshots`, `tagNodes`, `tagEdges`,
`toTimelineEvents`, `graphFromEvents`, `legend`, `inspector`, `transport`,
`DEFAULT_STATES`.

## Adapters

Adapters turn run data from other systems into diagrams.

```js
import { fromGitHubActions } from 'live-diagram';

const payload = await fetch(`https://api.github.com/repos/${repo}/actions/runs/${id}/jobs`,
  { headers: { accept: 'application/vnd.github+json' } }).then((r) => r.json());

const { graph, states, initial, events, meta } = fromGitHubActions(payload);
const diagram = new LiveDiagram({ mount: '#run', graph, states, initial });
diagram.timeline(events).play({ speed: 12 });    // watch last night's run again
```

GitHub does not return the `needs:` graph, so stages are inferred from start times and rendered as
subgraphs; pass `{ needs }` from your workflow YAML for exact edges, or
`{ mode: 'steps', job }` to draw one job's steps.

For sources that write a row per state change, such as a JSONL run log, a `status_history`
table or an in-house scheduler, `toTimelineEvents(rows, mapping)` maps your field names to
timeline events. If the log has no declared graph structure, `graphFromEvents(events)`
creates a chain in the order nodes first appear:

```js
import { toTimelineEvents, graphFromEvents } from 'live-diagram';

const events = toTimelineEvents(rows, { time: 'ts', node: 'step', state: 'phase' });
const diagram = new LiveDiagram({ mount: '#run', graph: graphFromEvents(events) });
diagram.timeline(events).play({ speed: 4 });
```

## Recipes

### Compare two runs

Snapshots are plain data that you can compare with `diffSnapshots`:

```js
import { diffSnapshots } from 'live-diagram';

const tl = diagram.timeline(yesterdaysEvents);
tl.seek(tl.duration);
const yesterday = diagram.snapshot();

diagram.restore(todaysSnapshot);
diffSnapshots(yesterday, diagram.snapshot());
// [{ node: 'e2e', from: 'success', to: 'error' }]
```

### Replay a JSONL run log

Map your rows to events, then pass them to the timeline:

```js
import { toTimelineEvents } from 'live-diagram';

const events = toTimelineEvents(rows, {
  time: 'ts', node: 'nodeId', state: 'status',
  badge: (row) => (row.durationMs ? `${(row.durationMs / 1000).toFixed(1)}s` : undefined)
});
diagram.timeline(events).play({ speed: 4 });
```

### Use it from a framework

You can use the class and its event emitter directly in a framework:

```jsx
useEffect(() => {
  const diagram = new LiveDiagram({ mount: ref.current, graph });
  const off = diagram.on('nodeClick', ({ id }) => setSelected(id));
  return () => { off(); diagram.destroy(); };
}, []);
```

### Use a custom renderer

A renderer is an object with `render({container, graph,
snapshot, states, theme})` returning `{nodes: Map<id, Element>}`, and an optional
pure `definition()`. You can supply your own renderer in place of Mermaid.

## Performance

- A state change repaints the existing SVG; only a structural change (new graph,
  new vocabulary, theme swap, or `showIcons` with a state change) re-parses.
- Renders are coalesced to one per animation frame, so a burst of patches costs
  one paint.
- Badges are HTML chips positioned over the SVG. A counter that ticks ten times
  a second does not trigger graph layout.
- `dist/live-diagram.umd.min.js`, loaded by a `<script>` tag, is ~22 KB gzipped
  (69 KB raw), including both parsers, the adapters, the kit and the exporters.
  A source map lets you trace errors back to the source code.
- The package also includes unminified `.umd.js`, `.cjs` and `.esm.js` files for
  bundlers and Node. With tree shaking and minification, the class and renderer
  alone are ~15 KB gzipped.
- `npm run size` checks each artifact against the limit in
  `package.json#sizeLimits`. CI fails if an artifact exceeds its limit.

## Agent skills

[`skills/`](skills/) contains four skills (embed, from-data, troubleshoot and release) for
Claude Code, Cowork, or any tooling that reads `SKILL.md` folders. Copy them into
`~/.claude/skills/` (or a project's `.claude/skills/`) to give your assistant instructions
for using the library. The test suite checks API claims in both the skills and this README
against the implementation.

## The DOM contract

The library creates this stable DOM structure inside `mount`. You can style it,
subject to the sizing and theming rules below:

```text
.ld                the component root; paints var(--ld-bg, transparent)
  .ld-viewport     the scroller: overflow auto, grid centering, 12px padding
    .ld-canvas     an inline-block that shrink-wraps the svg
      svg          Mermaid's output; the library owns its inline width,
                   and that width IS the zoom (viewBox size × scale)
    .ld-overlay    badges and overlay() content, absolutely positioned
  .ld-controls     the optional zoom buttons
```

In bare mode (`viewport: false`), there is no `.ld-viewport`. The root holds the
canvas and overlay, and the host handles scrolling.

Do not size the `svg` inside `.ld` with your own CSS: the library uses its inline
width to control zoom. Also, never assume a transform: zoom does not use one, so
the layout box, scrollbars and centering match the displayed size.

`setTheme()` changes the diagram's theme without changing the surrounding page.
It sets `data-theme` on `.ld`, switches the control and badge palettes, and
re-renders with the vocabulary's `darkStyle`s. Set `--ld-bg` on an ancestor to
control the diagram's background, which is transparent by default. Placing it
alongside your page's dark-mode class lets the backgrounds change together.
Other custom properties are `--ld-badge-bg`, `--ld-badge-fg`, `--ld-control-bg`, `--ld-control-fg`,
`--ld-control-border`, `--ld-focus`, `--ld-selected` (the outline of the selected node or edge; the focus
colour unless set) and `--ld-stale-opacity`. To change node and
edge colours, edit the vocabulary's `style`/`darkStyle` strings. Mermaid compiles
these into SVG presentation attributes; they are not controlled through CSS.

## Scope

live-diagram displays state supplied by your application. Your application decides
when work runs and how state changes. Mermaid handles layout; there is no diagram
editor or drag-to-create interface.

The library uses Mermaid without forking it. It is a plain class with events,
with optional custom element and React wrappers. It emits flowchart syntax;
sequence and class diagrams are outside its scope.

## Development

```bash
npm run build          # dist/: ESM + UMD + types, from a dependency-free script plus tsc
npm test               # Node suites: the DOM-free core and the adapters
npm run test:browser   # Playwright: real Mermaid, real SVG, real clicks, the element, hydration
npm run demo           # http://localhost:8080/demo/index.html
node scripts/record-demo.mjs   # regenerates the GIF above
node scripts/set-repo.js <owner>/<repo>   # stamps the repository URLs once
```

[`AGENTS.md`](AGENTS.md) covers the codebase's invariants, and
[`llms.txt`](llms.txt) is a compressed integration guide for whatever assistant your users bring.
[`RELEASING.md`](RELEASING.md) covers publishing: the tag-driven npm workflow, the Pages deploy,
and what CI checks before either.

The graph model, state store, patch diffing, timeline and Mermaid definition
builder are pure, DOM-free modules tested in Node. Only
the renderer, viewport and overlay touch a document, and those are covered by
the browser suite.

## Where this came from

live-diagram was extracted from a production workflow tool that uses a Mermaid
flowchart as its main interface. Clicking a node runs it. The library's components
were used in that tool first, which shaped the API around streaming state updates
to a diagram.

## Licence

MIT.
