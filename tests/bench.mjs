import { writeFile } from 'node:fs/promises';
import os from 'node:os';
import { open, start } from './browser.mjs';
/** Times synthetic graphs. Usage: npm run bench [-- 100 500 1000 5000] */
const sizes = process.argv.slice(2).map(Number).filter(Boolean);
const { url, browser, stop } = await start();
const rows = [];
for (const virtual of [false, true]) for (const size of sizes.length ? sizes : [100, 500, 1000, 5000]) {
  const { page } = await open(browser, `${url}?bench=${size}${virtual ? '&virtual=1' : ''}`);
  // Drag one visible node with the real mouse at 100% zoom; the figure is the average per pointer move.
  const p = await page.evaluate(async () => {
    const d = window.studio.diagram; d.zoomTo({ type: 'ZoomIn', zoomFactor: 1 / d.scrollSettings.currentZoom - 1 }); await new Promise(r => setTimeout(r, 500));
    const e = [...document.querySelectorAll('#studio-canvas path[id^="n"][id$="_content"]')].map(x => x.getBoundingClientRect()).find(b => b.x > 450 && b.y > 200 && b.right < 1050 && b.bottom < 750);
    return { x: e.x + 15, y: e.y + 15 };
  });
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  const t0 = performance.now(); for (let i = 1; i <= 10; i++) await page.mouse.move(p.x + i * 4, p.y + i * 2);
  const move = (performance.now() - t0) / 10; await page.mouse.up(); await page.waitForTimeout(300);
  const r = await page.evaluate(async () => {
    const { diagram: d, readyAt, getDocument, open } = window.studio;
    const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r)));
    const time = async fn => { const t = performance.now(); fn(); await frame(); return performance.now() - t; };
    const median = async (n, fn) => { const v = []; for (let i = 0; i < n; i++) v.push(await time(() => fn(i))); return v.sort((a, b) => a - b)[n >> 1]; };
    const wires = d.connectors.length;
    // Work at 100% zoom, as an editor would.
    d.zoomTo({ type: 'ZoomIn', zoomFactor: 1 / d.scrollSettings.currentZoom - 1 }); await frame();
    const pan = await median(15, i => d.pan(i % 2 ? 60 : -60, 0));
    const zoom = await median(9, i => d.zoomTo({ type: i % 2 ? 'ZoomOut' : 'ZoomIn', zoomFactor: .1 }));
    let text = ''; const save = await time(() => { text = JSON.stringify(getDocument()); });
    const t = performance.now(); const before = window.studio; open(text); while (window.studio === before) await frame();
    return { wires, ready: readyAt, pan, zoom, save, load: performance.now() - t, kb: text.length / 1024 };
  });
  rows.push({ size, virtual, move, ...r }); console.log(size, virtual ? 'virtual' : 'full', JSON.stringify({ move, ...r }, (_, v) => (typeof v === 'number' ? Math.round(v) : v)));
  await page.close();
}
const ms = v => (v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`);
const out = `| Nodes | Wires | Virtualization | Page open to ready | Pan | Zoom | Drag one node, per move | Save JSON | Reload | File size |
|--:|--:|:--|--:|--:|--:|--:|--:|--:|--:|
${rows.map(r => `| ${r.size} | ${r.wires} | ${r.virtual ? 'on' : 'off'} | ${ms(r.ready)} | ${ms(r.pan)} | ${ms(r.zoom)} | ${ms(r.move)} | ${ms(r.save)} | ${ms(r.load)} | ${Math.round(r.kb)} KB |`).join('\n')}

${os.cpus()[0].model}, ${os.cpus().length} vCPU, ${Math.round(os.totalmem() / 2 ** 30)} GB, headless Chromium ${browser.version()}, software rendering.
`;
await writeFile('BENCHMARK.md', `# Benchmark\n\n${out}`); console.log(out); await stop(); process.exit(0);
