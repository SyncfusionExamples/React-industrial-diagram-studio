import { readFile, writeFile } from 'node:fs/promises';
import { open, start } from './browser.mjs';

const { url, browser, stop } = await start();
const { page, log } = await open(browser, url);
page.setDefaultTimeout(4000);
const results = [];
const check = async (name, fn) => {
  try { const r = await fn(); if (r === false) throw new Error('condition was false'); results.push([name, 'pass', '']); }
  catch (e) { results.push([name, 'FAIL', String(e.message).slice(0, 600)]); }
  const [n, r, why] = results.at(-1); console.log(`${r}  ${n}${why ? `\n      ${why}` : ''}`);
};
const is = (a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${x} != ${y}`); };
const doc = async () => { await page.waitForTimeout(120); return page.evaluate(() => window.studio.getDocument()); };
/** Screen position of a port, or of a clear spot inside the component, measured from the rendered SVG. */
const at = (id, port) => page.evaluate(([id, port]) => {
  const r = document.querySelector(`#studio-canvas [id="${port ? `${id}_${port}` : `${id}_content`}"]`).getBoundingClientRect();
  return port ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : { x: r.x + r.width * .14, y: r.y + r.height * .22 };
}, [id, port]);
const drag = async (a, b) => { await page.mouse.move(a.x, a.y); await page.mouse.down(); for (let i = 1; i <= 12; i++) await page.mouse.move(a.x + (b.x - a.x) * i / 12, a.y + (b.y - a.y) * i / 12); await page.waitForTimeout(80); await page.mouse.up(); await page.waitForTimeout(200); };
const ends = id => page.evaluate(id => { const c = window.studio.diagram.getObject(id); return [c.intermediatePoints[0], c.intermediatePoints.at(-1)].map(p => [p.x, p.y].map(Math.round)); }, id);
const portPos = (id, port) => page.evaluate(([id, port]) => { const n = window.studio.diagram.getObject(id), p = n.ports.find(q => q.id === port); return [n.offsetX + (p.offset.x - .5) * n.width, n.offsetY + (p.offset.y - .5) * n.height].map(Math.round); }, [id, port]);
const notice = () => page.locator('.notice').innerText().catch(() => '');
const click = async p => { await page.mouse.click(p.x, p.y); await page.waitForTimeout(150); };
const button = name => page.getByRole('button', { name, exact: true });
const blank = () => page.evaluate(() => window.studio.diagram.clearSelection());

const first = await doc();
await check('Sample loads with 17 components and 21 wires, no check problems', async () => { is([first.nodes.length, first.wires.length], [17, 21]); is(await page.locator('.checks h2 .count').innerText(), '0'); });

let added;
await check('Drag a pressure sensor from the palette; it gets an ID, label and metadata', async () => {
  const s = await page.locator('#sym_sensor_pressure_container').first().boundingBox();
  const g = await at('gndEcu');
  await drag({ x: s.x + s.width / 2, y: s.y + s.height / 3 }, { x: g.x - 200, y: g.y + 10 });
  const d = await doc(); is(d.nodes.length, 18); added = d.nodes.at(-1);
  is([added.tag, added.label, added.type], ['S-05', 'Pressure sensor', 'sensor.pressure']);
});
await check('Undo and redo the drop', async () => { await button('Undo').click(); is((await doc()).nodes.length, 17); await button('Redo').click(); is((await doc()).nodes.length, 18); });

await check('Moving a component keeps its wires on their ports', async () => {
  await blank(); const a = await at('sTemp'); await drag(a, { x: a.x - 30, y: a.y - 25 });
  const n = (await doc()).nodes.find(n => n.id === 'sTemp'); if (n.x === 190 && n.y === 195) throw new Error('did not move');
  const w = (await doc()).wires.find(w => w.to.node === 'sTemp'); is((await ends(w.id))[1], await portPos('sTemp', 'sup')); is((await ends(w.id))[0], await portPos('ecu', 'sup1'));
});
await check('Resizing with a corner handle keeps wires on their ports, and undo restores the size', async () => {
  await blank(); await click(await at('lamp')); const before = (await doc()).nodes.find(n => n.id === 'lamp');
  const h = await page.locator('#resizeSouthWest').boundingBox(), c = { x: h.x + h.width / 2, y: h.y + h.height / 2 }; await drag(c, { x: c.x - 30, y: c.y + 22 });
  const n = (await doc()).nodes.find(n => n.id === 'lamp'); if (n.w <= before.w) throw new Error('did not resize');
  const w = (await doc()).wires.find(w => w.to.node === 'lamp'); is((await ends(w.id))[1], await portPos('lamp', 'drv'));
  await button('Undo').click(); is((await doc()).nodes.find(n => n.id === 'lamp'), before);
});
await check('Drawing between incompatible ports is refused with a reason', async () => {
  await blank(); const n = (await doc()).wires.length;
  await drag(await at(added.id, 'sig'), await at('gndEcu', 'gnd')); is((await doc()).wires.length, n);
  const t = await notice(); if (!/Sensor signal.*Ground/.test(t)) throw new Error(t || 'no message');
});
await check('A wire dropped on empty canvas is refused', async () => {
  await blank(); const n = (await doc()).wires.length, a = await at(added.id, 'sig'); await drag(a, { x: a.x + 60, y: a.y + 20 });
  is((await doc()).wires.length, n); if (!/Both ends/.test(await notice())) throw new Error(await notice());
});
await check('An occupied input refuses a second wire', async () => {
  await blank(); const n = (await doc()).wires.length; await drag(await at(added.id, 'sig'), await at('ecu', 'sig4')); is((await doc()).wires.length, n); if (!/already has a wire/.test(await notice())) throw new Error(await notice());
});
await check('Delete a sensor, then draw a valid wire into the freed port', async () => {
  await blank(); await click(await at('sPos')); await page.locator('.props .danger').click(); let d = await doc();
  if (d.nodes.some(n => n.id === 'sPos')) throw new Error('not deleted');
  if (d.wires.some(w => w.to.node === 'sPos' || w.from.node === 'sPos')) throw new Error('wires left behind');
  const n = d.wires.length; await blank(); await drag(await at(added.id, 'sig'), await at('ecu', 'sig4')); d = await doc(); is(d.wires.length, n + 1);
  const w = d.wires.at(-1); is([w.category, w.from, w.to], ['signal', { node: added.id, port: 'sig' }, { node: 'ecu', port: 'sig4' }]);
});
await check('Checks report the open supply port on the new sensor', async () => { const t = await page.locator('.checks').innerText(); if (!/S-05 has open ports: 5V/.test(t)) throw new Error(t); });
await check('Re-attaching a wire end to an incompatible port is refused', async () => {
  await blank(); const w = (await doc()).wires.find(w => w.to.node === 'valve');
  await page.evaluate(id => { const d = window.studio.diagram; d.select([d.getObject(id)]); }, w.id);
  await drag(await at('valve', 'drv'), await at('gateway', 'a'));
  const after = (await doc()).wires.find(x => x.id === w.id); if (after.to.node === 'gateway') throw new Error('attached');
  for (let i = 0; i < 4 && JSON.stringify((await doc()).wires.find(x => x.id === w.id)) !== JSON.stringify(w); i++) await button('Undo').click();
  is((await doc()).wires.find(x => x.id === w.id), w);
});
await check('Keyboard route: connect ports from the properties panel', async () => {
  await blank(); await page.evaluate(id => { const d = window.studio.diagram; d.select([d.getObject(id)]); }, added.id); await page.waitForTimeout(150);
  const s = page.locator('.connect select'); await s.nth(0).selectOption('sup'); await s.nth(1).selectOption('ecu/sup4'); await button('Connect').click();
  const w = (await doc()).wires.at(-1); is([w.category, w.to], ['ref', { node: 'ecu', port: 'sup4' }]);
});
await check('Edit ID, label and metadata; duplicate ID is refused; undo restores', async () => {
  const f = page.locator('.props .field input'); await f.nth(0).fill('S-01'); await f.nth(0).press('Enter'); if (!/already used/.test(await page.locator('.props').innerText())) throw new Error('duplicate accepted');
  await f.nth(0).fill('S-77'); await f.nth(0).press('Enter'); await page.waitForTimeout(150);
  await f.nth(1).fill('Fuel pressure'); await f.nth(1).press('Enter'); await page.waitForTimeout(150);
  await f.nth(3).fill('0 to 6 bar'); await f.nth(3).press('Enter');
  let n = (await doc()).nodes.find(n => n.id === added.id); is([n.tag, n.label, n.meta.Range], ['S-77', 'Fuel pressure', '0 to 6 bar']);
  await button('Undo').click(); n = (await doc()).nodes.find(n => n.id === added.id); is(n.meta.Range, '0 to 10 bar');
  await button('Undo').click(); n = (await doc()).nodes.find(n => n.id === added.id); is(n.label, 'Pressure sensor');
  await button('Undo').click(); n = (await doc()).nodes.find(n => n.id === added.id); is(n.tag, 'S-05');
  for (let i = 0; i < 3; i++) { await button('Redo').click(); await page.waitForTimeout(120); } n = (await doc()).nodes.find(n => n.id === added.id); is([n.tag, n.label, n.meta.Range], ['S-77', 'Fuel pressure', '0 to 6 bar']);
});
await check('Search by ID selects the component and dims unrelated ones', async () => {
  await page.locator('.search input').fill('K-01'); await page.locator('.search input').press('Enter'); await page.waitForTimeout(300);
  is(await page.locator('.props .field input').first().inputValue(), 'K-01');
  const o = await page.evaluate(() => ['sPress', 'motor'].map(i => getComputedStyle(document.querySelector(`#studio-canvas [id="${i}_groupElement"]`)).opacity)); is(o, ['0.28', '1']);
  await page.locator('.search input').fill('');
});
await check('Hand-edited wire route survives save and reload', async () => {
  await page.evaluate(() => { const d = window.studio.diagram, c = d.getObject('w114') ?? d.connectors[4]; d.select([c]); });
  const w = (await doc()).wires.find(w => w.from.node === 'splice' && w.to.node === 'relay');
  await page.evaluate(id => { const d = window.studio.diagram, c = d.getObject(id); c.segments = [{ type: 'Orthogonal', length: 60, direction: 'Right' }, { type: 'Orthogonal', length: 40, direction: 'Bottom' }]; d.dataBind(); }, w.id);
  if (!(await doc()).wires.find(x => x.id === w.id).segments) throw new Error('segments not saved');
});
let saved;
await check('Save JSON, reopen the file: IDs, ports, labels, metadata, positions and routes match exactly', async () => {
  await blank(); const [dl] = await Promise.all([page.waitForEvent('download'), button('Save JSON').click()]); saved = await readFile(await dl.path(), 'utf8');
  const route = () => page.evaluate(() => Object.fromEntries(window.studio.diagram.connectors.map(c => [c.id, c.intermediatePoints.map(p => [p.x, p.y].map(v => Math.round(v * 10) / 10))])));
  const before = await route(); await button('Reset sample').click(); await page.waitForTimeout(500); is((await doc()).nodes.length, 17);
  await page.locator('input[type=file]').setInputFiles({ name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(saved) }); await page.waitForTimeout(700);
  is(await doc(), JSON.parse(saved)); is(await route(), before);
});
await check('Broken files are refused with a reason and leave the drawing alone', async () => {
  const before = await doc(); const bad = JSON.parse(saved); bad.wires[0].to = { node: 'ecu', port: 'nope' };
  for (const [text, re] of [['{', /not valid JSON/], ['{}', /not saved by/], [JSON.stringify({ ...bad, schemaVersion: 9 }), /version 9/], [JSON.stringify(bad), /missing port/]]) {
    await page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await page.waitForTimeout(150); if (!re.test(await notice())) throw new Error(await notice());
  } is(await doc(), before);
});
await check('Incompatible wire in an opened file is flagged by Checks', async () => {
  const d = JSON.parse(saved); d.wires.find(w => w.to.node === 'valve').to = { node: 'gateway', port: 'b' };
  await page.evaluate(t => window.studio.open(t), JSON.stringify(d)); await page.waitForTimeout(600); const t = await page.locator('.checks').innerText(); if (!/Actuator drive.*Data network/.test(t)) throw new Error(t);
  await page.evaluate(t => window.studio.open(t), saved); await page.waitForTimeout(600);
});
for (const f of ['SVG', 'PNG']) await check(`Export ${f}`, async () => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), button(f).click()]); const b = await readFile(await dl.path()); if (b.length < 5000) throw new Error(`only ${b.length} bytes`);
  if (process.env.OUT) await writeFile(`${process.env.OUT}/export.${f.toLowerCase()}`, b);
});
await check('Fit returns to the same view after zooming out, zooming in and panning', async () => {
  const zoom = async () => parseInt(await page.locator('.view output').innerText()), fit = async () => { await button('Fit').click(); await page.waitForTimeout(150); };
  const inView = async () => { const c = await page.locator('.canvas').boundingBox(); for (const id of ['gndBattery', 'diag']) { const p = await at(id); if (p.x < c.x || p.x > c.x + c.width || p.y < c.y || p.y > c.y + c.height) throw new Error(`${id} is out of view`); } };
  await fit(); const z = await zoom(); await inView();
  for (const [name, n] of [['Zoom out', 5], ['Zoom in', 6]]) { for (let i = 0; i < n; i++) await button(name).click(); await page.waitForTimeout(150); if (await zoom() === z) throw new Error('zoom did not change'); await fit(); is(await zoom(), z); await inView(); }
  await page.evaluate(() => window.studio.diagram.pan(900, 700)); await fit(); is(await zoom(), z); await inView();
});
await check('Fit handles an empty drawing and a single component', async () => {
  const keep = JSON.stringify(await doc()), d = JSON.parse(keep);
  for (const nodes of [[], d.nodes.slice(0, 1)]) { await page.evaluate(t => window.studio.open(t), JSON.stringify({ ...d, nodes, wires: [] })); await page.waitForTimeout(500); await button('Zoom out').click(); await button('Fit').click(); await page.waitForTimeout(150); const z = parseInt(await page.locator('.view output').innerText()); if (!(z > 0 && z <= 150)) throw new Error(`${z}%`); }
  await page.evaluate(t => window.studio.open(t), keep); await page.waitForTimeout(600);
});
await check('Dropping a component switches the properties panel once, with no empty state between', async () => {
  await blank(); await click(await at('relay'));
  await page.evaluate(() => { const p = document.querySelector('.props'); window.seen = []; const id = () => p.querySelector('.field input')?.value ?? 'EMPTY'; new MutationObserver(() => { const v = id(); if (window.seen.at(-1) !== v) window.seen.push(v); }).observe(p, { subtree: true, childList: true }); });
  const s = await page.locator('#sym_sensor_speed_container').first().boundingBox(), g = await at('gndEcu');
  await drag({ x: s.x + s.width / 2, y: s.y + s.height / 3 }, { x: g.x + 180, y: g.y + 10 }); await page.waitForTimeout(150);
  const tag = (await doc()).nodes.at(-1).tag; is(await page.evaluate(() => window.seen), [tag]); await button('Undo').click();
});
await check('View only: select and pan work, move, delete, draw and edit do not', async () => {
  await button('View only').click(); await page.waitForTimeout(200); const before = await doc(); const a = await at('valve'); await click(a); is(await page.locator('.props .field input').first().inputValue(), 'V-01');
  await page.keyboard.press('Delete'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Control+x'); await page.keyboard.press('Control+v'); await page.keyboard.press('Control+z');
  await drag(a, { x: a.x + 50, y: a.y + 40 }); await drag(await at('ecu', 'drv3'), await at('gateway', 'b')); is(await doc(), before);
  await click(await at('valve')); is(await page.locator('.props .danger').count(), 0); is(await page.locator('.props .field input').first().evaluate(e => e.readOnly), true); await button('View only').click();
});
await check('Copy and paste flags the duplicated ID', async () => {
  await click(await at('valve')); await page.keyboard.press('Control+c'); await page.keyboard.press('Control+v'); const d = await doc(); is(d.nodes.filter(n => n.type === 'actuator.valve').length, 2);
  const t = await page.locator('.checks').innerText(); if (!/used more than once/.test(t)) throw new Error(t); await button('Undo').click();
});
await check('Double-click on empty canvas adds nothing; Ctrl+G does not group', async () => {
  const n = (await doc()).nodes.length, g = await at('gndEcu'); await page.mouse.dblclick(g.x + 300, g.y + 30); await page.waitForTimeout(200); await page.keyboard.press('Escape');
  await page.evaluate(() => window.studio.diagram.selectAll()); await page.keyboard.press('Control+g'); is([(await doc()).nodes.length, await page.evaluate(() => window.studio.diagram.nodes.length)], [n, n]); await blank();
});
await check('Place selected adds a component without dragging', async () => {
  const n = (await doc()).nodes.length; await page.locator('#sym_sensor_speed_container').first().click(); await button('Place selected').click(); is((await doc()).nodes.length, n + 1); await button('Undo').click();
});
await check('Simplified Chinese interface renders', async () => { await button('中文').click(); await page.waitForTimeout(400); if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/zh.png` }); const t = await page.locator('.studio').innerText(); for (const w of ['元件库', '未发现问题', '执行器']) if (!t.includes(w)) throw new Error(`no ${w}`); if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/zh.png` }); await button('English').click(); });
await check('No console errors or warnings', async () => is(log, []));

const failed = results.filter(r => r[1] !== 'pass').length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await stop(); process.exit(failed ? 1 : 0);
