/** SDK-independent document model. This is what gets saved; no Syncfusion types leak in here. */
export const SCHEMA = 'industrial-diagram-studio';
export const SCHEMA_VERSION = 1;

export type Category = 'power' | 'ref' | 'ground' | 'signal' | 'drive' | 'data';
export type PortDir = 'in' | 'out' | 'io';

export interface PortDef {
  id: string; label: string; cat: Category; dir: PortDir;
  /** Position as a fraction of the symbol's width and height. */
  x: number; y: number;
  /** An open required port is reported by the checks. */
  required?: boolean;
}
export interface SymbolDef {
  type: string; group: string; prefix: string; name: string; short?: string;
  w: number; h: number; path: string; ports: PortDef[];
  tagAt: [number, number]; labelInside?: boolean; keepAspect?: boolean;
  meta: Record<string, string>;
}
export interface DocNode {
  id: string; type: string; tag: string; label: string;
  x: number; y: number; w: number; h: number; rotate: number;
  meta: Record<string, string>;
}
export interface WireEnd { node?: string; port?: string; x?: number; y?: number }
export interface DocWire {
  id: string; tag: string; category: Category; from: WireEnd; to: WireEnd;
  segments?: { length: number | null; direction: string | null }[];
}
export interface DiagramDoc {
  schema: typeof SCHEMA; schemaVersion: number; template: string; title: string;
  nodes: DocNode[]; wires: DocWire[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

/** Parse a saved file. Throws an Error with a readable message if it cannot be loaded faithfully. */
export function parseDoc(text: string, symbols: Map<string, SymbolDef>): DiagramDoc {
  let d: unknown;
  try { d = JSON.parse(text); } catch { throw new Error('The file is not valid JSON.'); }
  if (!isObj(d) || d.schema !== SCHEMA) throw new Error('This file was not saved by the diagram studio.');
  if (d.schemaVersion !== SCHEMA_VERSION) throw new Error(`Schema version ${String(d.schemaVersion)} is not supported (expected ${SCHEMA_VERSION}).`);
  if (!Array.isArray(d.nodes) || !Array.isArray(d.wires)) throw new Error('The file has no nodes or wires list.');
  const ids = new Set<string>();
  const types = new Map<string, SymbolDef>();
  const claim = (id: unknown) => {
    // IDs become DOM ids and CSS selectors, so restrict the alphabet.
    if (typeof id !== 'string' || !/^[A-Za-z][\w-]*$/.test(id)) throw new Error(`Invalid ID "${String(id)}".`);
    if (ids.has(id)) throw new Error(`ID "${id}" is used twice.`);
    ids.add(id);
  };
  for (const n of d.nodes) {
    if (!isObj(n)) throw new Error('The nodes list has an invalid entry.');
    claim(n.id);
    const s = symbols.get(String(n.type));
    if (!s) throw new Error(`Unknown component type "${String(n.type)}".`);
    if (![n.x, n.y, n.w, n.h, n.rotate].every(num) || typeof n.tag !== 'string' || typeof n.label !== 'string' || !isObj(n.meta)) {
      throw new Error(`Component "${String(n.id)}" is incomplete.`);
    }
    types.set(n.id as string, s);
  }
  for (const w of d.wires) {
    if (!isObj(w) || !isObj(w.from) || !isObj(w.to) || typeof w.tag !== 'string') throw new Error('The wires list has an invalid entry.');
    claim(w.id);
    if (!['power', 'ref', 'ground', 'signal', 'drive', 'data'].includes(String(w.category))) throw new Error(`Wire "${w.tag}" has an unknown category.`);
    for (const e of [w.from, w.to]) {
      if (e.node === undefined) { if (!num(e.x) || !num(e.y)) throw new Error(`Wire "${w.tag}" has an end with no position.`); continue; }
      if (!types.get(String(e.node))?.ports.some(p => p.id === e.port)) throw new Error(`Wire "${w.tag}" points to a missing port.`);
    }
  }
  return d as unknown as DiagramDoc;
}
