import { SCHEMA, SCHEMA_VERSION, type DiagramDoc, type DocNode, type DocWire } from '../model';
import { createRules } from '../rules';
import { GROUPS, SYMBOLS, symbolMap } from '../symbols';
import type { StudioTemplate } from './index';

const node = (id: string, type: string, tag: string, label: string, x: number, y: number): DocNode => {
  const s = symbolMap.get(type)!;
  return { id, type, tag, label, x, y, w: s.w, h: s.h, rotate: 0, meta: { ...s.meta } };
};
const nodes: DocNode[] = [
  node('battery', 'supply.battery', 'B-01', 'Battery', 190, 20),
  node('fuse', 'supply.fuse', 'F-01', 'Main fuse', 390, 20),
  node('splice', 'supply.splice', 'J-01', 'Power splice', 560, 20),
  node('gndBattery', 'supply.ground', 'E-01', '', 56, 100),
  node('sTemp', 'sensor.temperature', 'S-01', 'Coolant temperature', 190, 195),
  node('sPress', 'sensor.pressure', 'S-02', 'Oil pressure', 190, 305),
  node('sSpeed', 'sensor.speed', 'S-03', 'Shaft speed', 190, 415),
  node('sPos', 'sensor.position', 'S-04', 'Throttle position', 190, 525),
  node('ecu', 'module.controller', 'M-01', 'Control module', 560, 360),
  node('gndEcu', 'supply.ground', 'E-02', '', 560, 680),
  node('relay', 'actuator.relay', 'K-01', 'Pump relay', 900, 195),
  node('motor', 'actuator.motor', 'A-01', 'Coolant pump', 1110, 195),
  node('gndMotor', 'supply.ground', 'E-03', '', 1110, 322),
  node('valve', 'actuator.valve', 'V-01', 'Fuel valve', 900, 305),
  node('lamp', 'actuator.lamp', 'H-01', 'Warning lamp', 900, 415),
  node('gateway', 'module.gateway', 'G-01', 'Network gateway', 900, 525),
  node('diag', 'interface.diagnostic', 'X-01', 'Service connector', 1110, 525),
];
nodes.forEach(n => { if (n.type === 'supply.ground') n.label = 'Ground'; });

let n = 100;
const wire = (from: string, to: string): DocWire => {
  const end = (s: string) => { const [node, port] = s.split('.'); return { node, port }; };
  const f = end(from), id = `w${++n}`;
  const type = nodes.find(x => x.id === f.node)!.type;
  return { id, tag: `W-${n}`, category: symbolMap.get(type)!.ports.find(q => q.id === f.port)!.cat, from: f, to: end(to) };
};
const wires = [
  wire('battery.neg', 'gndBattery.gnd'), wire('battery.pos', 'fuse.in'), wire('fuse.out', 'splice.in'), wire('splice.b', 'ecu.pwr'), wire('splice.a', 'relay.in'),
  ...['sTemp', 'sPress', 'sSpeed', 'sPos'].flatMap((s, i) => [wire(`ecu.sup${i + 1}`, `${s}.sup`), wire(`${s}.sig`, `ecu.sig${i + 1}`)]),
  wire('ecu.gnd', 'gndEcu.gnd'), wire('ecu.drv1', 'relay.drv'), wire('ecu.drv2', 'valve.drv'), wire('ecu.drv3', 'lamp.drv'),
  wire('relay.out', 'motor.pwr'), wire('motor.gnd', 'gndMotor.gnd'), wire('ecu.net', 'gateway.a'), wire('gateway.b', 'diag.net'),
];

export const electricalTemplate: StudioTemplate = {
  id: 'electrical', symbols: SYMBOLS, groups: GROUPS, rules: createRules(symbolMap),
  sample: { schema: SCHEMA, schemaVersion: SCHEMA_VERSION, template: 'electrical', title: 'Pump control schematic', nodes, wires },
};

/** Synthetic graph for timing runs: a grid of gateways, about 1.4 wires per node. */
export function benchDoc(count: number): DiagramDoc {
  const cols = Math.ceil(Math.sqrt(count));
  const ns = Array.from({ length: count }, (_, i) => node(`n${i}`, 'module.gateway', `G-${i}`, `Node ${i}`, 100 + (i % cols) * 200, 80 + Math.floor(i / cols) * 150));
  const ws: DocWire[] = [];
  const add = (a: number, b: number) => ws.push({ id: `b${ws.length}`, tag: `W-${ws.length}`, category: 'data', from: { node: `n${a}`, port: 'b' }, to: { node: `n${b}`, port: 'a' } });
  for (let i = 0; i < count; i++) {
    if (i % cols < cols - 1 && i + 1 < count) add(i, i + 1);
    if (i % 5 < 2 && i + cols < count) add(i, i + cols);
  }
  return { schema: SCHEMA, schemaVersion: SCHEMA_VERSION, template: 'electrical', title: `Benchmark ${count}`, nodes: ns, wires: ws };
}
