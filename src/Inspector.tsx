import { useEffect, useState } from 'react';
import { symbolName, type Key, type Lang, type T } from './i18n';
import type { DiagramDoc, DocNode, DocWire, SymbolDef, WireEnd } from './model';
import { CATEGORIES } from './symbols';

export type NodePatch = Partial<Pick<DocNode, 'tag' | 'label' | 'meta'>>;
interface Props {
  doc: DiagramDoc; symbols: Map<string, SymbolDef>; selected: string | null; readOnly: boolean; lang: Lang; t: T;
  onNode(id: string, p: NodePatch): void; onSelect(id: string): void; onConnect(a: WireEnd, b: WireEnd): void; onDelete(): void;
}

/** Text field that commits on Enter or blur, so one edit is one undo step. */
function Field({ label, value, readOnly, validate, onCommit }: { label: string; value: string; readOnly: boolean; validate?: (v: string) => string | null; onCommit(v: string): void }) {
  const [v, setV] = useState(value);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setV(value); setErr(null); }, [value]);
  const commit = () => {
    const next = v.trim();
    const e = validate?.(next) ?? null;
    setErr(e);
    if (!e && next !== value) onCommit(next);
  };
  return (
    <label className="field"><span>{label}</span>
      <input value={v} readOnly={readOnly} aria-invalid={!!err} onChange={e => setV(e.target.value)} onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setV(value); setErr(null); } }} />
      {err && <em role="alert">{err}</em>}
    </label>
  );
}

export function Inspector(p: Props) {
  const { doc, selected, t } = p;
  const node = doc.nodes.find(n => n.id === selected);
  const wire = doc.wires.find(w => w.id === selected);
  const tagOf = (e: WireEnd) => {
    const n = doc.nodes.find(x => x.id === e.node);
    if (!n) return t('open_end');
    const port = p.symbols.get(n.type)!.ports.find(q => q.id === e.port);
    return port?.label ? `${n.tag} ${port.label}` : n.tag;
  };
  if (wire) return (
    <div className="stack">
      <dl className="facts">
        <dt>{t('wire')}</dt><dd className="mono">{wire.tag}</dd>
        <dt>{t('category')}</dt><dd><Swatch cat={wire.category} /> {t(wire.category as Key)}</dd>
        <dt>{t('from')}</dt><dd className="mono">{tagOf(wire.from)}</dd><dt>{t('to')}</dt><dd className="mono">{tagOf(wire.to)}</dd>
      </dl>
      {!p.readOnly && <button className="danger" onClick={p.onDelete}>{t('remove')}</button>}
    </div>
  );
  if (!node) return <p className="quiet">{t('nothing')}</p>;
  return <NodePanel key={node.id} {...p} node={node} tagOf={tagOf} />;
}

function NodePanel({ node, doc, symbols, readOnly, lang, t, onNode, onSelect, onConnect, onDelete, tagOf }: Props & { node: DocNode; tagOf(e: WireEnd): string }) {
  const s = symbols.get(node.type)!;
  const [from, setFrom] = useState(s.ports[0].id);
  const [to, setTo] = useState('');
  const links = doc.wires.filter(w => w.from.node === node.id || w.to.node === node.id);
  const targets = doc.nodes.filter(n => n.id !== node.id).flatMap(n => symbols.get(n.type)!.ports.map(q => ({ v: `${n.id}/${q.id}`, l: `${n.tag} ${q.label || t(q.cat as Key)}` })));
  const other = (w: DocWire) => (w.from.node === node.id ? w.to : w.from);
  return (
    <div className="stack">
      <Field label={t('id')} value={node.tag} readOnly={readOnly} onCommit={tag => onNode(node.id, { tag })}
        validate={v => (!v ? t('idEmpty') : doc.nodes.some(n => n.id !== node.id && n.tag === v) ? t('idTaken') : null)} />
      <Field label={t('label')} value={node.label} readOnly={readOnly} onCommit={label => onNode(node.id, { label })} />
      <dl className="facts"><dt>{t('type')}</dt><dd>{symbolName(lang, s)}</dd></dl>
      <h3>{t('metadata')}</h3>
      {Object.entries(node.meta).map(([k, v]) => <Field key={k} label={k} value={v} readOnly={readOnly} onCommit={x => onNode(node.id, { meta: { ...node.meta, [k]: x } })} />)}
      <h3>{t('connections')}</h3>
      {links.length === 0 ? <p className="quiet">{t('none')}</p> : (
        <ul className="links">{links.map(w => (
          <li key={w.id}><button onClick={() => { const o = other(w).node; if (o) onSelect(o); }} disabled={!other(w).node}><Swatch cat={w.category} /><span className="mono">{w.tag}</span><span>{tagOf(other(w))}</span></button></li>
        ))}</ul>
      )}
      {!readOnly && <>
        <div className="connect">
          <label className="field"><span>{t('fromPort')}</span><select value={from} onChange={e => setFrom(e.target.value)}>{s.ports.map(q => <option key={q.id} value={q.id}>{q.label || t(q.cat as Key)}</option>)}</select></label>
          <label className="field"><span>{t('toPort')}</span><select value={to} onChange={e => setTo(e.target.value)}><option value="" />{targets.map(x => <option key={x.v} value={x.v}>{x.l}</option>)}</select></label>
          <button disabled={!to} onClick={() => { const [n, q] = to.split('/'); onConnect({ node: node.id, port: from }, { node: n, port: q }); }}>{t('connect')}</button>
        </div>
        <button className="danger" onClick={onDelete}>{t('remove')}</button>
      </>}
    </div>
  );
}

export function Swatch({ cat }: { cat: keyof typeof CATEGORIES }) {
  const c = CATEGORIES[cat];
  return <svg className="swatch" width="28" height="8" aria-hidden="true"><path d="M0 4H28" stroke={c.color} strokeWidth={c.width} strokeDasharray={c.dash} /></svg>;
}
