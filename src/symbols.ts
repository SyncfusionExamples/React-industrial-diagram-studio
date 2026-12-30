import type { Category, PortDef, SymbolDef } from './model';

/** Original line symbols. Each path is an outline plus a glyph, so PNG export works (native SVG nodes would not). */
export const CATEGORIES: Record<Category, { color: string; width: number; dash: string }> = {
  power:  { color: '#b3261e', width: 2.6, dash: '' },
  ref:    { color: '#b45f06', width: 1.6, dash: '' },
  ground: { color: '#27313b', width: 2.6, dash: '' },
  signal: { color: '#1f5fbf', width: 1.6, dash: '7 3' },
  drive:  { color: '#0f7a4d', width: 2, dash: '11 3 2 3' },
  data:   { color: '#7a3ea8', width: 2, dash: '2 3' },
};

const box = (w: number, h: number) => `M0 0 H${w} V${h} H0 Z`;
const circle = (x: number, y: number, r: number) => `M${x - r} ${y} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;
const W = 116, H = 84;
const p = (id: string, label: string, cat: Category, dir: PortDef['dir'], x: number, y: number, required = false): PortDef => ({ id, label, cat, dir, x, y, required });

const sensor = (type: string, name: string, glyph: string, meta: Record<string, string>): SymbolDef => ({
  type, group: 'sensors', prefix: 'S', name, short: name.replace(' sensor', ''), w: W, h: H, path: `${box(W, H)} ${glyph}`, tagAt: [.36, .8], keepAspect: true,
  ports: [p('sup', '5V', 'ref', 'in', 1, .3, true), p('sig', 'SIG', 'signal', 'out', 1, .7, true)],
  meta: { Output: '0.5 to 4.5 V', ...meta, Location: 'Zone A' },
});

const EH = 480;
const rows = [-165, -55, 55, 165];
const at = (px: number) => .5 + px / EH;

export const SYMBOLS: SymbolDef[] = [
  sensor('sensor.temperature', 'Temperature sensor', `M38 14 a5 5 0 0 1 10 0 V34 a9 9 0 1 1 -10 0 Z M43 20 V38 M54 16 h6 M54 23 h6 M54 30 h6`, { Range: '-40 to 150 °C' }),
  sensor('sensor.pressure', 'Pressure sensor', `${circle(43, 30, 17)} M43 30 L53 20 M31 36 h4 M51 36 h4 M43 13 v4`, { Range: '0 to 10 bar' }),
  sensor('sensor.speed', 'Speed sensor', `M22 44 V34 h7 V20 h9 V34 h8 V20 h9 V34 h8 V44 Z`, { Range: '0 to 4000 rpm', Output: 'Pulse' }),
  sensor('sensor.position', 'Position sensor', `M20 34 H64 V42 H20 Z M42 30 L37 18 H47 Z M20 26 v4 M64 26 v4`, { Range: '0 to 100 %' }),
  {
    type: 'module.controller', group: 'modules', prefix: 'M', name: 'Control module', w: 190, h: EH, labelInside: true, tagAt: [.5, .55],
    path: `${box(190, EH)} M62 150 H128 V200 H62 Z M74 162 H116 V188 H74 Z ${[74, 88, 102, 116].map(x => `M${x} 150 v-9 M${x} 200 v9`).join(' ')}`,
    ports: [
      p('pwr', 'PWR', 'power', 'in', .5, 0, true), p('gnd', 'GND', 'ground', 'out', .5, 1, true),
      ...rows.flatMap((r, i) => [p(`sup${i + 1}`, `5V-${i + 1}`, 'ref', 'out', 0, at(r - 16.8)), p(`sig${i + 1}`, `SIG-${i + 1}`, 'signal', 'in', 0, at(r + 16.8))]),
      ...rows.slice(0, 3).map((r, i) => p(`drv${i + 1}`, `DRV-${i + 1}`, 'drive', 'out', 1, at(r))),
      p('net', 'NET', 'data', 'io', 1, at(rows[3])),
    ],
    meta: { Supply: '24 V', Channels: '4 in, 3 out', Firmware: 'sample-1.0' },
  },
  {
    type: 'module.gateway', group: 'modules', prefix: 'G', name: 'Network gateway', short: 'Gateway', w: W, h: H, tagAt: [.5, .82], keepAspect: true,
    path: `${box(W, H)} ${circle(58, 16, 6)} ${circle(40, 42, 6)} ${circle(76, 42, 6)} M55 21 L43 37 M61 21 L73 37 M46 42 H70`,
    ports: [p('a', 'NET', 'data', 'io', 0, .5, true), p('b', 'NET', 'data', 'io', 1, .5)], meta: { Protocol: 'Sample bus', Rate: '250 kbit/s' },
  },
  {
    type: 'actuator.valve', group: 'actuators', prefix: 'V', name: 'Solenoid valve', w: W, h: H, tagAt: [.55, .82], keepAspect: true,
    path: `${box(W, H)} M46 28 L82 48 V28 L46 48 Z M64 38 V24 M54 10 H74 V24 H54 Z M54 24 L74 10`,
    ports: [p('drv', 'DRV', 'drive', 'in', 0, .5, true)], meta: { Coil: '24 V, 1.2 A', State: 'Normally closed' },
  },
  {
    type: 'actuator.relay', group: 'actuators', prefix: 'K', name: 'Relay', w: W, h: H, tagAt: [.5, .84], keepAspect: true,
    path: `${box(W, H)} M34 26 H52 V50 H34 Z M34 50 L52 26 M66 52 V46 L78 30 M78 28 V22 M56 38 h12`,
    ports: [p('drv', 'DRV', 'drive', 'in', 0, .5, true), p('in', '24V', 'power', 'in', .5, 0, true), p('out', 'OUT', 'power', 'out', 1, .5)], meta: { Contact: '40 A', Coil: '24 V' },
  },
  {
    type: 'actuator.motor', group: 'actuators', prefix: 'A', name: 'Motor', w: W, h: H, tagAt: [.82, .18], keepAspect: true,
    path: `${box(W, H)} ${circle(58, 38, 19)} M50 46 V30 L58 40 L66 30 V46`,
    ports: [p('pwr', '24V', 'power', 'in', 0, .5, true), p('gnd', 'GND', 'ground', 'out', .5, 1, true)], meta: { Rating: '0.5 kW', Speed: '1500 rpm' },
  },
  {
    type: 'actuator.lamp', group: 'actuators', prefix: 'H', name: 'Indicator lamp', w: W, h: H, tagAt: [.55, .82], keepAspect: true,
    path: `${box(W, H)} ${circle(64, 30, 16)} M53 19 L75 41 M75 19 L53 41`,
    ports: [p('drv', 'DRV', 'drive', 'in', 0, .5, true)], meta: { Colour: 'Amber', Rating: '24 V, 2 W' },
  },
  {
    type: 'supply.battery', group: 'supply', prefix: 'B', name: 'Battery', w: W, h: H, tagAt: [.5, .82], keepAspect: true,
    path: `${box(W, H)} M36 30 H49 M49 14 V46 M55 22 V38 M61 14 V46 M67 22 V38 M67 30 H80`,
    ports: [p('neg', 'NEG', 'ground', 'out', 0, .5, true), p('pos', '24V', 'power', 'out', 1, .5, true)], meta: { Voltage: '24 V', Capacity: '100 Ah' },
  },
  {
    type: 'supply.fuse', group: 'supply', prefix: 'F', name: 'Fuse', w: W, h: H, tagAt: [.5, .82], keepAspect: true,
    path: `${box(W, H)} M30 22 H38 M38 14 H78 V30 H38 Z M38 22 H78 M78 22 H86`,
    ports: [p('in', 'IN', 'power', 'in', 0, .5, true), p('out', 'OUT', 'power', 'out', 1, .5, true)], meta: { Rating: '30 A' },
  },
  {
    type: 'supply.splice', group: 'supply', prefix: 'J', name: 'Splice', w: 52, h: 36, tagAt: [.5, .42], keepAspect: true,
    path: `${box(52, 36)} M20 27 H32`,
    ports: [p('in', '', 'power', 'in', 0, .5, true), p('a', '', 'power', 'out', 1, .5), p('b', '', 'power', 'out', .5, 1)], meta: { Rating: '30 A' },
  },
  {
    type: 'supply.ground', group: 'supply', prefix: 'E', name: 'Ground point', w: 64, h: 48, tagAt: [.5, .82], keepAspect: true,
    path: `${box(64, 48)} M32 0 V12 M18 12 H46 M23 18 H41 M28 24 H36`,
    ports: [p('gnd', '', 'ground', 'in', .5, 0, true)], meta: { Type: 'Chassis' },
  },
  {
    type: 'interface.diagnostic', group: 'interfaces', prefix: 'X', name: 'Diagnostic connector', short: 'Diagnostic', w: W, h: H, tagAt: [.55, .82], keepAspect: true,
    path: `${box(W, H)} M40 12 H88 L80 44 H48 Z ${circle(54, 22, 2.5)} ${circle(64, 22, 2.5)} ${circle(74, 22, 2.5)} ${circle(59, 34, 2.5)} ${circle(69, 34, 2.5)}`,
    ports: [p('net', 'NET', 'data', 'io', 0, .5, true)], meta: { Pins: '9', Mating: 'Sample type' },
  },
];
export const symbolMap = new Map(SYMBOLS.map(s => [s.type, s]));
export const GROUPS = ['sensors', 'modules', 'actuators', 'supply', 'interfaces'];
