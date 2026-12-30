/** Converts between the saved document and Syncfusion Diagram objects. The only file that knows both shapes. */
import {
  AnnotationConstraints, ConnectorConstraints, NodeConstraints, PortConstraints, PortVisibility,
  type Connector, type ConnectorModel, type Diagram, type Node, type NodeModel, type PointPortModel, type ShapeAnnotationModel,
} from '@syncfusion/ej2-react-diagrams';
import { SCHEMA, SCHEMA_VERSION, type Category, type DiagramDoc, type DocNode, type DocWire, type SymbolDef, type WireEnd } from './model';
import { CATEGORIES } from './symbols';

const FONT = 'Bahnschrift, "DIN Alternate", "Segoe UI", "Microsoft YaHei", "PingFang SC", Arial, sans-serif';
const INK = '#16202b';
interface NodeInfo { type: string; tag: string; meta: Record<string, string> }
interface WireInfo { tag: string; category: Category }
export const nodeInfo = (n: NodeModel) => n.addInfo as NodeInfo;
export const wireInfo = (c: ConnectorModel) => c.addInfo as WireInfo;

export function buildPorts(s: SymbolDef): PointPortModel[] {
  return s.ports.map(q => ({
    id: q.id, offset: { x: q.x, y: q.y }, shape: q.dir === 'io' ? 'Square' : 'Circle', width: 10, height: 10,
    visibility: PortVisibility.Visible, style: { fill: '#fff', strokeColor: CATEGORIES[q.cat].color, strokeWidth: 2 },
    constraints: PortConstraints.Default | PortConstraints.Draw,
    connectionDirection: q.x === 0 ? 'Left' : q.x === 1 ? 'Right' : q.y === 0 ? 'Top' : 'Bottom',
  }));
}

export function buildNode(d: DocNode, s: SymbolDef): NodeModel {
  const text = (id: string, content: string, x: number, y: number, extra: ShapeAnnotationModel = {}): ShapeAnnotationModel => ({
    id, content, offset: { x, y }, constraints: AnnotationConstraints.ReadOnly, ...extra,
    style: { color: INK, fontSize: 12, fontFamily: FONT, fill: 'transparent', ...extra.style },
  });
  return {
    id: d.id, offsetX: d.x, offsetY: d.y, width: d.w, height: d.h, rotateAngle: d.rotate,
    shape: { type: 'Path', data: s.path }, style: { fill: '#fdfefe', strokeColor: INK, strokeWidth: 1.4 },
    constraints: (NodeConstraints.Default & ~(NodeConstraints.InConnect | NodeConstraints.OutConnect)) | (s.keepAspect ? NodeConstraints.AspectRatio : 0),
    ports: buildPorts(s),
    annotations: [
      s.labelInside
        ? text('label', d.label, .5, .48, { width: 90, style: { fontSize: 14, bold: true } })
        : s.ports.some(q => q.y === 1) // keep the label clear of a wire leaving the bottom edge
          ? text('label', d.label, .5, 0, { verticalAlignment: 'Bottom', margin: { bottom: 5 }, width: 170 })
          : text('label', d.label, .5, 1, { verticalAlignment: 'Top', margin: { top: 5 }, width: 170 }),
      text('tag', d.tag, s.tagAt[0], s.tagAt[1], { style: { fontSize: 12, bold: true, color: '#0b5c6b' } }),
      ...s.ports.filter(q => q.label).map(q => text(`p_${q.id}`, q.label, q.x, q.y, {
        horizontalAlignment: q.x === 0 ? 'Left' : q.x === 1 ? 'Right' : 'Center',
        verticalAlignment: q.y === 0 ? 'Top' : q.y === 1 ? 'Bottom' : 'Center',
        margin: { left: q.x === 0 ? 9 : 0, right: q.x === 1 ? 9 : 0, top: q.y === 0 ? 7 : 0, bottom: q.y === 1 ? 7 : 0 },
        style: { fontSize: 10, color: CATEGORIES[q.cat].color },
      })),
    ],
    addInfo: { type: d.type, tag: d.tag, meta: { ...d.meta } },
  };
}

export function wireLook(category: Category, tag: string): ConnectorModel {
  const c = CATEGORIES[category];
  return {
    type: 'Orthogonal', cornerRadius: 4, hitPadding: 10,
    constraints: ConnectorConstraints.Default | ConnectorConstraints.DragSegmentThumb,
    style: { strokeColor: c.color, strokeWidth: c.width, strokeDashArray: c.dash },
    sourceDecorator: { shape: 'None' }, targetDecorator: { shape: 'None' },
    annotations: [{ id: 'tag', content: tag, offset: .5, constraints: AnnotationConstraints.ReadOnly, style: { fontSize: 10.5, fontFamily: FONT, color: c.color, fill: '#f4f7f8' } }],
    addInfo: { tag, category },
  };
}

export function buildWire(w: DocWire): ConnectorModel {
  const m: ConnectorModel = { id: w.id, ...wireLook(w.category, w.tag) };
  if (w.from.node) { m.sourceID = w.from.node; m.sourcePortID = w.from.port; } else m.sourcePoint = { x: w.from.x!, y: w.from.y! };
  if (w.to.node) { m.targetID = w.to.node; m.targetPortID = w.to.port; } else m.targetPoint = { x: w.to.x!, y: w.to.y! };
  if (w.segments) m.segments = w.segments.map(s => ({ type: 'Orthogonal', length: s.length ?? undefined, direction: (s.direction ?? undefined) as never }));
  return m;
}

export const wireEnds = (c: ConnectorModel): [WireEnd, WireEnd] => [
  c.sourceID && c.sourcePortID ? { node: c.sourceID, port: c.sourcePortID } : { x: c.sourcePoint!.x, y: c.sourcePoint!.y },
  c.targetID && c.targetPortID ? { node: c.targetID, port: c.targetPortID } : { x: c.targetPoint!.x, y: c.targetPoint!.y },
];

/** Drop floating-point noise such as 116.00000000000001. */
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function readDoc(d: Diagram, template: string, title: string): DiagramDoc {
  const nodes = (d.nodes as Node[]).filter(n => nodeInfo(n)?.type).map((n): DocNode => {
    const i = nodeInfo(n);
    return {
      id: n.id, type: i.type, tag: i.tag, label: n.annotations.find(a => a.id === 'label')?.content ?? '',
      x: r3(n.offsetX), y: r3(n.offsetY), w: r3(n.width ?? n.actualSize.width!), h: r3(n.height ?? n.actualSize.height!), rotate: n.rotateAngle, meta: { ...i.meta },
    };
  });
  const wires = (d.connectors as Connector[]).filter(c => wireInfo(c)?.category).map((c): DocWire => {
    const [from, to] = wireEnds(c), i = wireInfo(c);
    const segs = (c.segments as { length?: number | null; direction?: string | null }[]).map(s => ({ length: s.length ?? null, direction: s.direction ?? null }));
    const w: DocWire = { id: c.id, tag: i.tag, category: i.category, from, to };
    // Only hand-edited routes carry fixed segments; automatic routes are recomputed on load.
    if (segs.some(s => s.length !== null && s.direction !== null)) w.segments = segs;
    return w;
  });
  return { schema: SCHEMA, schemaVersion: SCHEMA_VERSION, template, title, nodes, wires };
}
