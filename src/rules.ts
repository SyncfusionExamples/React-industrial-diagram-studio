import type { DiagramDoc, PortDef, SymbolDef, WireEnd } from './model';

export type RuleCode = 'open-end' | 'same-component' | 'category' | 'direction' | 'occupied' | 'duplicate' | 'open-port' | 'isolated' | 'duplicate-id' | 'no-label';
export interface Issue { code: RuleCode; severity: 'error' | 'warning'; target: string; args: Record<string, string> }
type Ctx = Pick<DiagramDoc, 'nodes' | 'wires'>;

/** Template-specific application rules. They describe drawing consistency, not electrical correctness. */
export function createRules(symbols: Map<string, SymbolDef>) {
  const port = (doc: Ctx, e: WireEnd): PortDef | undefined => {
    const n = doc.nodes.find(x => x.id === e.node);
    return n && symbols.get(n.type)?.ports.find(q => q.id === e.port);
  };
  const name = (doc: Ctx, e: WireEnd, q: PortDef) => `${doc.nodes.find(n => n.id === e.node)!.tag}${q.label ? '.' + q.label : ''}`;

  /** Returns the first broken rule for a wire, or null. `ignore` is the wire being re-attached. */
  function checkWire(doc: Ctx, a: WireEnd, b: WireEnd, ignore = ''): Issue | null {
    const pa = port(doc, a), pb = port(doc, b);
    const fail = (code: RuleCode, args: Record<string, string> = {}): Issue => ({ code, severity: 'error', target: ignore, args });
    if (!pa || !pb) return fail('open-end');
    const args = { a: name(doc, a, pa), b: name(doc, b, pb), ca: pa.cat, cb: pb.cat };
    if (a.node === b.node) return fail('same-component', args);
    if (pa.cat !== pb.cat) return fail('category', args);
    if (pa.dir !== 'io' && pa.dir === pb.dir) return fail('direction', args);
    for (const w of doc.wires) {
      if (w.id === ignore) continue;
      const hits = (e: WireEnd) => [w.from, w.to].some(x => x.node === e.node && x.port === e.port);
      if (hits(a) && hits(b)) return fail('duplicate', args);
      // Several returns may share a ground point; every other input takes one wire.
      for (const [e, q] of [[a, pa], [b, pb]] as const) {
        if (q.dir === 'in' && q.cat !== 'ground' && hits(e)) return fail('occupied', { ...args, p: name(doc, e, q) });
      }
    }
    return null;
  }

  function checkDoc(doc: DiagramDoc): Issue[] {
    const out: Issue[] = [];
    const used = new Set<string>(), wired = new Set<string>();
    const nodes = new Map(doc.nodes.map(n => [n.id, n]));
    const portOf = (e: WireEnd) => { const n = e.node && nodes.get(e.node); return n ? symbols.get(n.type)?.ports.find(q => q.id === e.port) : undefined; };
    const pairs = new Set<string>();
    for (const w of doc.wires) {
      const pa = portOf(w.from), pb = portOf(w.to);
      if (!pa || !pb) out.push({ code: 'open-end', severity: 'error', target: w.id, args: { w: w.tag } });
      else {
        const args = { w: w.tag, a: `${nodes.get(w.from.node!)!.tag}.${pa.label}`, b: `${nodes.get(w.to.node!)!.tag}.${pb.label}`, ca: pa.cat, cb: pb.cat };
        const ka = `${w.from.node}/${w.from.port}`, kb = `${w.to.node}/${w.to.port}`, pair = [ka, kb].sort().join('|');
        const push = (code: RuleCode, more = {}) => out.push({ code, severity: 'error', target: w.id, args: { ...args, ...more } });
        if (w.from.node === w.to.node) push('same-component');
        else if (pa.cat !== pb.cat) push('category');
        else if (pa.dir !== 'io' && pa.dir === pb.dir) push('direction');
        else if (pairs.has(pair)) push('duplicate');
        else for (const [k, q, l] of [[ka, pa, args.a], [kb, pb, args.b]] as const) if (q.dir === 'in' && q.cat !== 'ground' && used.has(k)) push('occupied', { p: l });
        pairs.add(pair); used.add(ka); used.add(kb);
        wired.add(w.from.node!); wired.add(w.to.node!);
      }
    }
    const tags = new Map<string, number>();
    doc.nodes.forEach(n => tags.set(n.tag, (tags.get(n.tag) ?? 0) + 1));
    for (const n of doc.nodes) {
      if (!n.tag || tags.get(n.tag)! > 1) out.push({ code: 'duplicate-id', severity: 'error', target: n.id, args: { n: n.tag } });
      if (!n.label.trim()) out.push({ code: 'no-label', severity: 'warning', target: n.id, args: { n: n.tag } });
      if (!wired.has(n.id)) { out.push({ code: 'isolated', severity: 'warning', target: n.id, args: { n: n.tag } }); continue; }
      const open = symbols.get(n.type)!.ports.filter(q => q.required && !used.has(`${n.id}/${q.id}`));
      if (open.length) out.push({ code: 'open-port', severity: 'warning', target: n.id, args: { n: n.tag, p: open.map(q => q.label || q.cat).join(', ') } });
    }
    return out.sort((x, y) => x.severity.localeCompare(y.severity));
  }
  return { checkWire, checkDoc };
}
export type Rules = ReturnType<typeof createRules>;
