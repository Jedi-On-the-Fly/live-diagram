/**
 * Selection, badge position, and what a failed render leaves behind.
 *
 * These came from a page that shows a step's details beside the diagram: it marked the step
 * with a class of its own (lost on every re-render), its badges covered the group titles, an
 * edge label with brackets broke the drawing, and Mermaid's error picture stayed on the page.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };

let server, browser, page;

before(async () => {
  server = http.createServer((req, res) => {
    const file = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0])));
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  browser = await chromium.launch(process.env.LD_CHROMIUM ? { executablePath: process.env.LD_CHROMIUM } : {});
  page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  await page.goto(`http://127.0.0.1:${server.address().port}/test/fixtures/harness.html`);
  await page.evaluate(() => window.__ready);
  await page.evaluate(async () => {
    document.getElementById('host2').innerHTML = '';
    window.events = [];
    window.d = new LiveDiagram({
      mount: '#host2', theme: 'light', selectable: true,
      graph: { direction: 'LR', nodes: { build: 'Build', test: 'Test', ship: { label: 'Ship', shape: 'stadium' } },
        edges: [{ from: 'build', to: 'test', label: 'Create (paused)' }, { from: 'test', to: 'ship' }] }
    });
    window.d.on('select', (e) => window.events.push(e));
    await window.d.render();
  });
});

after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
});

const marked = () => page.evaluate(() => [...document.querySelectorAll('#host2 [data-ld-selected]')].map((el) => el.getAttribute('data-ld-node') || el.getAttribute('data-ld-edge')));

test('an edge label with brackets draws: it is quoted like a node label', async () => {
  const r = await page.evaluate(() => ({ nodes: document.querySelectorAll('#host2 [data-ld-node]').length, label: document.querySelector('#host2 .edgeLabel').textContent.trim() }));
  assert.equal(r.nodes, 3);
  assert.equal(r.label, 'Create (paused)');
});

test('select() marks one element, says so once, and null clears it', async () => {
  const r = await page.evaluate(() => {
    window.events.length = 0;
    window.d.select('test'); window.d.select('test');
    return { selected: window.d.selected, events: window.events.slice() };
  });
  assert.equal(r.selected, 'test');
  assert.deepEqual(r.events, [{ id: 'test', previous: null }], 'selecting the same id again is not an event');
  assert.deepEqual(await marked(), ['test']);
  await page.evaluate(() => window.d.select(null));
  assert.deepEqual(await marked(), []);
  assert.equal(await page.evaluate(() => window.d.selected), null);
});

test('an edge can be selected, and an unknown id is ignored (thrown under strict)', async () => {
  await page.evaluate(() => window.d.select('build->test'));
  assert.deepEqual(await marked(), ['build->test']);
  assert.equal(await page.evaluate(() => { window.d.select('nowhere'); return window.d.selected; }), 'build->test', 'an unknown id changes nothing');
});

test('the selection is not state: a snapshot does not carry it, a patch and a re-render keep it', async () => {
  const r = await page.evaluate(async () => {
    window.d.select('build');
    const snap = JSON.stringify(window.d.snapshot());
    window.d.patch({ build: 'success', test: { state: 'running', badge: '2s' } });
    await new Promise((res) => setTimeout(res, 120));
    const afterPatch = document.querySelector('#host2 [data-ld-node="build"]').hasAttribute('data-ld-selected');
    window.d.setTheme('dark'); await window.d.render();
    const afterRender = document.querySelector('#host2 [data-ld-node="build"]').hasAttribute('data-ld-selected');
    const stroke = getComputedStyle(document.querySelector('#host2 [data-ld-node="build"] > :first-child')).strokeWidth;
    window.d.setTheme('light'); await window.d.render();
    return { snap, afterPatch, afterRender, stroke, state: window.d.get('build').state };
  });
  assert.ok(!r.snap.includes('selected'), 'a snapshot is state only');
  assert.equal(r.afterPatch, true); assert.equal(r.afterRender, true, 'the new elements of a re-render are marked again');
  assert.equal(r.stroke, '3px', 'the outline wins over the state\'s own inline stroke');
  assert.equal(r.state, 'success', 'selecting never touched the node\'s state');
});

test('selectable: a click selects before nodeClick fires, and so does the keyboard', async () => {
  const r = await page.evaluate(async () => {
    window.d.select(null); let atClick = 'unset';
    const off = window.d.on('nodeClick', () => { atClick = window.d.selected; });
    document.querySelector('#host2 [data-ld-node="ship"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    off();
    const byClick = window.d.selected;
    const el = document.querySelector('#host2 [data-ld-node="test"]'); el.focus();
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return { atClick, byClick, byKey: window.d.selected };
  });
  assert.equal(r.atClick, 'ship'); assert.equal(r.byClick, 'ship'); assert.equal(r.byKey, 'test');
});

test('setGraph() keeps the selection while its id exists, and clears it when it is gone', async () => {
  const r = await page.evaluate(async () => {
    window.d.select('test'); window.events.length = 0;
    window.d.setGraph({ direction: 'LR', nodes: { build: 'Build', test: 'Test' }, edges: [{ from: 'build', to: 'test' }] });
    await window.d.render();
    const kept = window.d.selected, keptMark = document.querySelector('#host2 [data-ld-node="test"]').hasAttribute('data-ld-selected');
    window.d.setGraph({ direction: 'LR', nodes: { build: 'Build' } });
    await window.d.render();
    return { kept, keptMark, gone: window.d.selected, events: window.events.slice() };
  });
  assert.equal(r.kept, 'test'); assert.equal(r.keptMark, true);
  assert.equal(r.gone, null); assert.deepEqual(r.events, [{ id: null, previous: 'test' }]);
});

test('badgePosition puts a badge on another anchor of its node; the default corner is unchanged', async () => {
  const r = await page.evaluate(async () => {
    const make = async (extra) => {
      document.getElementById('host').innerHTML = '';
      const d = new LiveDiagram({ mount: '#host', theme: 'light', viewport: false, graph: { nodes: { a: 'Alpha' } }, initial: { a: { badge: 'x' } }, ...extra });
      await d.render(); await new Promise((res) => setTimeout(res, 60));
      const n = document.querySelector('#host [data-ld-node="a"]').getBoundingClientRect(), b = document.querySelector('#host .ld-badge').getBoundingClientRect();
      const out = { dx: Math.round(b.left + b.width / 2 - n.left), dy: Math.round(b.top + b.height / 2 - n.top), w: Math.round(n.width), h: Math.round(n.height) };
      d.destroy(); return out;
    };
    return { corner: await make({}), right: await make({ badgePosition: 'right' }), below: await make({ badgePosition: 'bottom', badgeOffset: [0, 10] }) };
  });
  const near = (a, b) => Math.abs(a - b) <= 2;
  assert.ok(near(r.corner.dx, r.corner.w - 6) && near(r.corner.dy, -6), `the default: top right, six pixels in (${JSON.stringify(r.corner)})`);
  assert.ok(near(r.right.dx, r.right.w) && near(r.right.dy, r.right.h / 2), `right: the middle of the right edge (${JSON.stringify(r.right)})`);
  assert.ok(near(r.below.dx, r.below.w / 2) && near(r.below.dy, r.below.h + 10), `bottom, ten pixels lower (${JSON.stringify(r.below)})`);
});

test('a definition Mermaid cannot read is an error event, and nothing of it stays in the page', async () => {
  const r = await page.evaluate(async () => {
    document.getElementById('host').innerHTML = '';
    const before = document.body.children.length;
    // a renderer whose definition is broken on purpose: what a future grammar change, or a caller's own renderer, can do
    const broken = LiveDiagram.mermaidRenderer();
    const real = broken.definition.bind(broken);
    broken.definition = (args) => `${real(args)}\n  a -->|(| b`;
    const d = new LiveDiagram({ mount: '#host', theme: 'light', renderer: broken, graph: { nodes: { a: 'A', b: 'B' } } });
    let error = null; d.on('error', (e) => { error = String(e.error && e.error.message || e.error).slice(0, 40); });
    await d.render(); await new Promise((res) => setTimeout(res, 100));
    const left = document.body.children.length - before, bomb = !!document.querySelector('body > svg, body > div[id^="dld-"], .error-icon');
    d.destroy();
    return { error, left, bomb };
  });
  assert.ok(r.error, 'the failure is reported');
  assert.equal(r.bomb, false, 'Mermaid\'s error drawing is gone');
  assert.equal(r.left, 0, 'the page has the elements it had');
});
