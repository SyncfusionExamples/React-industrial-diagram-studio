import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DiagramConstraints, DiagramTools, SelectorConstraints, OverviewComponent, type Connector, type Diagram, type HistoryEntry, type Node } from '@syncfusion/ej2-react-diagrams';
import { buildNode, buildWire, nodeInfo, readDoc, wireEnds, wireInfo } from './adapter';
import { Canvas, canvasConstraints, EDIT_HANDLES, EDIT_TOOLS, LARGE, type CanvasHandlers } from './Canvas';
import { symbolName, translator, type Key, type Lang } from './i18n';
import { Inspector, Swatch, type NodePatch } from './Inspector';
import { parseDoc, type Category, type DiagramDoc, type WireEnd } from './model';
import { Palette } from './Palette';
import type { Issue } from './rules';
import { CATEGORIES } from './symbols';
import type { StudioTemplate } from './templates';

export interface DiagramStudioProps {
  template: StudioTemplate;
  /** Starting document. Defaults to the template's sample. */
  initialDocument?: DiagramDoc;
  initialLang?: Lang;
  /** Render only the visible part of large drawings. */
  virtualization?: boolean;
  onChange?(doc: DiagramDoc): void;
  /** Test and automation hook. */
  onReady?(api: StudioApi): void;
}
export interface StudioApi { diagram: Diagram; getDocument(): DiagramDoc; open(text: string): void }

const download = (name: string, type: string, text: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const nextNumber = (tags: string[], prefix: string) => {
  const used = tags.filter(x => x.startsWith(`${prefix}-`)).map(x => Number(x.slice(prefix.length + 1))).filter(Number.isFinite);
  return Math.max(0, ...used) + 1;
};
/** Fits the drawing to the view from any zoom level, without blowing up a very small drawing. */
const MAX_FIT = 1.5;
const fit = (d: Diagram) => {
  d.fitToPage({ mode: 'Page', region: 'Content', canZoomIn: true, margin: { left: 30, right: 30, top: 30, bottom: 30 } });
  const z = d.scrollSettings.currentZoom ?? 1;
  if (z > MAX_FIT) d.zoomTo({ type: 'ZoomIn', zoomFactor: MAX_FIT / z - 1 });
};
let seq = 0;
const freshId = (d: Diagram, prefix: string) => { let id; do id = `${prefix}${Date.now().toString(36)}${++seq}`; while (d.getObject(id)); return id; };

export function DiagramStudio({ template, initialDocument, initialLang = 'en', virtualization = false, onChange, onReady }: DiagramStudioProps) {
  const symbols = useMemo(() => new Map(template.symbols.map(s => [s.type, s])), [template]);
  const [source, setSource] = useState(() => ({ doc: initialDocument ?? template.sample, key: 0 }));
  const [doc, setDoc] = useState(source.doc);
  const [title, setTitle] = useState(source.doc.title);
  const [selected, setSelected] = useState<string | null>(null);
  const [lang, setLang] = useState<Lang>(initialLang);
  const [readOnly, setReadOnly] = useState(false);
  const [panning, setPanning] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [zoom, setZoom] = useState(100);
  const [history, setHistory] = useState({ undo: false, redo: false });
  const [live, setLive] = useState(false);
  const [overview, setOverview] = useState(source.doc.nodes.length <= LARGE);
  const t = useMemo(() => translator(lang), [lang]);
  const diagram = useRef<Diagram | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const timer = useRef(0);
  const refused = useRef<Issue | null>(null);
  // Canvas handlers are created once, so they read current values through this ref.
  const now = useRef({ t, lang, title, readOnly, onChange, onReady });
  now.current = { t, lang, title, readOnly, onChange, onReady };

  const explain = useCallback((i: Issue) => {
    const { t } = now.current;
    const a = { ...i.args };
    if (a.ca) a.ca = t(a.ca as Key);
    if (a.cb) a.cb = t(a.cb as Key);
    return t((i.code === 'category' ? 'category_rule' : i.code === 'open-end' && !a.w ? 'open-end-new' : i.code) as Key, a);
  }, []);
  const read = useCallback(() => readDoc(diagram.current!, template.id, now.current.title), [template]);
  const refresh = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const d = diagram.current;
      if (!d || d.isDestroyed) return;
      const next = read();
      setDoc(next);
      setHistory({ undo: !!d.historyManager.canUndo, redo: !!d.historyManager.canRedo });
      now.current.onChange?.(next);
    }, 30);
  }, [read]);

  const addNode = useCallback((type: string, x: number, y: number) => {
    const d = diagram.current!, s = symbols.get(type)!;
    const n = nextNumber((d.nodes as Node[]).map(k => nodeInfo(k)?.tag ?? ''), s.prefix);
    const id = freshId(d, 'n');
    d.add(buildNode({ id, type, tag: `${s.prefix}-${String(n).padStart(2, '0')}`, label: symbolName(now.current.lang, s), x, y, w: s.w, h: s.h, rotate: 0, meta: s.meta }, s));
    d.select([d.getObject(id) as Node]);
  }, [symbols]);

  const handlers = useMemo<CanvasHandlers>(() => ({
    ready(d) {
      diagram.current = d;
      // The SDK does not restore addInfo on undo, so ID and metadata edits are recorded as our own history entries.
      const restore = (e: HistoryEntry, info: unknown) => { const { id } = e.redoObject as { id: string }; (d.getObject(id) as Node).addInfo = info as object; };
      d.historyManager.undo = (e: HistoryEntry) => restore(e, (e.undoObject as { info?: unknown }).info);
      d.historyManager.redo = (e: HistoryEntry) => restore(e, (e.redoObject as { info?: unknown }).info);
      fit(d);
      setLive(true);
      refresh();
      now.current.onReady?.({ diagram: d, getDocument: read, open: openText });
    },
    changed: refresh,
    zoomed() { const d = diagram.current; if (d) setZoom(Math.round((d.scrollSettings.currentZoom ?? 1) * 100)); },
    selected(a) {
      if (a.state !== 'Changed') return;
      const v = a.newValue as { id: string }[];
      setSelected(v.length === 1 ? v[0].id : null);
      // Update the document in the same render, or a just-dropped component leaves the panel empty until the delayed refresh.
      setDoc(read());
    },
    dropped(a) {
      const type = (a.element as Node).addInfo && nodeInfo(a.element as Node).type;
      if (!type || (a.element as Node).annotations?.length) return;
      // Replace the bare palette symbol with a full component that has an ID, label and metadata.
      a.cancel = true;
      const { x, y } = a.position;
      setTimeout(() => addNode(type, Math.round(x! / 5) * 5, Math.round(y! / 5) * 5));
    },
    guard(a) { if (now.current.readOnly) a.cancel = true; },
    connection(a) {
      if (now.current.readOnly) { a.cancel = true; return; }
      if (a.state !== 'Changing' || !(a.newValue as { nodeId?: string }).nodeId) return;
      const nv = a.newValue as { nodeId: string; portId: string };
      const [f, e] = wireEnds(a.connector);
      const end: WireEnd = { node: nv.nodeId, port: nv.portId };
      const atSource = a.connectorEnd.includes('Source');
      const fixed = atSource ? e : f;
      if (!fixed.node) return;
      const problem = template.rules.checkWire(read(), atSource ? end : fixed, atSource ? fixed : end, a.connector.id);
      if (problem) { a.cancel = true; refused.current = problem; } else refused.current = null;
    },
    collection(a) {
      const d = diagram.current;
      if (a.state === 'Changed') { refresh(); return; }
      if (now.current.readOnly) { a.cancel = true; return; }
      if (a.type !== 'Addition' || !d || a.diagramAction === 'Undo' || a.diagramAction === 'Redo') return;
      const isWire = 'sourceID' in a.element || 'sourcePoint' in a.element;
      if (!isWire) { if (!nodeInfo(a.element as Node)?.type) a.cancel = true; return; }
      const c = a.element as Connector;
      if (wireInfo(c)?.category) return;
      // Freshly drawn wire: accept it only if both ends pass the template rules.
      const [f, e] = wireEnds(c);
      const problem = template.rules.checkWire(read(), f, e, c.id);
      a.cancel = true;
      if (problem) {
        const why = problem.code === 'open-end' && refused.current ? refused.current : problem;
        setNotice({ kind: 'error', text: `${now.current.t('rejected')} ${explain(why)}` });
      } else setTimeout(() => connect(f, e));
      refused.current = null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  function connect(a: WireEnd, b: WireEnd) {
    const d = diagram.current!, cur = read();
    const problem = template.rules.checkWire(cur, a, b);
    if (problem) { setNotice({ kind: 'error', text: `${now.current.t('rejected')} ${explain(problem)}` }); return; }
    const cat = symbols.get(cur.nodes.find(n => n.id === a.node)!.type)!.ports.find(q => q.id === a.port)!.cat;
    const id = freshId(d, 'w');
    d.add(buildWire({ id, tag: `W-${nextNumber(cur.wires.map(w => w.tag), 'W')}`, category: cat, from: a, to: b }));
    setNotice(null);
  }
  function openDoc(next: DiagramDoc) {
    diagram.current = null;
    setLive(false); setSelected(null); setOverview(next.nodes.length <= LARGE); setTitle(next.title); setDoc(next);
    setSource(s => ({ doc: next, key: s.key + 1 }));
  }
  function openText(text: string) {
    try {
      const next = parseDoc(text, symbols);
      if (next.template !== template.id) throw new Error(`This drawing uses the "${next.template}" template.`);
      openDoc(next);
      setNotice({ kind: 'ok', text: now.current.t('loaded') });
    } catch (e) { setNotice({ kind: 'error', text: `${now.current.t('loadFail')} ${(e as Error).message}` }); }
  }

  function patchNode(id: string, p: NodePatch) {
    const d = diagram.current!, n = d.getObject(id) as Node;
    d.startGroupAction();
    for (const k of ['tag', 'label'] as const) if (p[k] !== undefined) n.annotations.find(a => a.id === k)!.content = p[k]!;
    d.dataBind();
    if (p.tag !== undefined || p.meta) {
      const old = nodeInfo(n), info = { ...old, ...(p.tag !== undefined && { tag: p.tag }), ...(p.meta && { meta: p.meta }) };
      d.protectPropertyChange(true);
      n.addInfo = info;
      d.protectPropertyChange(false);
      d.historyManager.push!({ type: 'ExternalEntry', category: 'External', undoObject: { id, info: old }, redoObject: { id, info } } as unknown as HistoryEntry);
    }
    d.endGroupAction();
    refresh();
  }
  const focus = useCallback((id: string) => {
    const d = diagram.current!, o = d.getObject(id) as Node | Connector | undefined;
    if (!o) return;
    d.select([o]);
    d.bringIntoView(o.wrapper.bounds);
  }, []);

  useEffect(() => {
    const d = diagram.current;
    if (!d || !live) return;
    const base = canvasConstraints(source.doc, virtualization);
    d.constraints = readOnly ? base & ~DiagramConstraints.UndoRedo : base;
    d.selectedItems.constraints = readOnly ? SelectorConstraints.None : EDIT_HANDLES;
    d.tool = panning ? DiagramTools.ZoomPan : readOnly ? DiagramTools.SingleSelect | DiagramTools.ZoomPan : EDIT_TOOLS;
    d.dataBind();
  }, [readOnly, panning, live, virtualization, source]);

  const issues = useMemo(() => template.rules.checkDoc(doc), [doc, template]);
  // Problem and neighbour highlights are CSS only: they never enter the undo stack, the saved file or an export.
  const marks = useMemo(() => {
    const css: string[] = [];
    const rule = (id: string, body: string) => css.push(`#studio-canvas [id="${id}"]{${body}}`);
    for (const i of issues) {
      const color = i.severity === 'error' ? '#c62828' : '#c77700';
      if (doc.wires.some(w => w.id === i.target)) rule(`${i.target}_path_groupElement`, `filter:drop-shadow(0 0 3px ${color})`);
      else rule(`${i.target}_content`, `stroke:${color};stroke-dasharray:5 3`);
    }
    if (selected && doc.nodes.some(n => n.id === selected)) {
      const wires = doc.wires.filter(w => w.from.node === selected || w.to.node === selected);
      const near = new Set([selected, ...wires.flatMap(w => [w.from.node, w.to.node])]);
      if (wires.length) {
        css.push(`#studio-canvas g[id$="_content_groupElement"],#studio-canvas g[id$="_groupElement"]{transition:opacity .12s}`);
        doc.nodes.filter(n => !near.has(n.id)).forEach(n => rule(`${n.id}_groupElement`, 'opacity:.28'));
        doc.wires.filter(w => !wires.includes(w)).forEach(w => rule(`${w.id}_groupElement`, 'opacity:.2'));
        near.forEach(id => id && rule(`${id}_content`, 'fill:#dff1f2;stroke-width:2.2'));
      }
    }
    return css.join('\n');
  }, [issues, selected, doc]);

  const exportAs = (format: 'SVG' | 'PNG') => {
    try { diagram.current!.exportDiagram({ format, mode: 'Download', region: 'Content', fileName: 'schematic', margin: { left: 24, right: 24, top: 24, bottom: 24 } }); }
    catch (e) { setNotice({ kind: 'error', text: `${t('exportFail')} ${(e as Error).message}` }); }
  };
  const save = () => { download(`${title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'schematic'}.json`, 'application/json', JSON.stringify(read(), null, 2)); setNotice({ kind: 'ok', text: t('saved') }); };
  const place = () => {
    const d = diagram.current!, z = d.scrollSettings.currentZoom ?? 1, s = d.scrollSettings;
    const jitter = (doc.nodes.length % 6) * 20;
    addNode(picked!, Math.round((s.viewPortWidth! / 2 - s.horizontalOffset! ) / z / 5) * 5 + jitter, Math.round((s.viewPortHeight! / 2 - s.verticalOffset!) / z / 5) * 5 + jitter);
  };
  const zoomBy = (f: number) => diagram.current!.zoomTo({ type: 'ZoomIn', zoomFactor: f });
  const q = query.trim().toLowerCase();
  const found = q ? doc.nodes.filter(n => `${n.tag} ${n.label}`.toLowerCase().includes(q)).slice(0, 8) : [];
  const errors = issues.filter(i => i.severity === 'error').length;

  return (
    <div className="studio" lang={lang === 'zh' ? 'zh-CN' : 'en'}>
      <style>{marks}</style>
      <header>
        <div className="brand"><strong>{t('app')}</strong><span>{t('concept')}</span></div>
        <input className="title" aria-label={t('titleField')} value={title} readOnly={readOnly} onChange={e => setTitle(e.target.value)} onBlur={refresh} />
        <div className="tools" role="toolbar" aria-label={t('app')}>
          <button onClick={() => diagram.current!.undo()} disabled={readOnly || !history.undo}>{t('undo')}</button>
          <button onClick={() => diagram.current!.redo()} disabled={readOnly || !history.redo}>{t('redo')}</button>
          <i />
          <button onClick={() => file.current!.click()} disabled={readOnly}>{t('open')}</button>
          <button className="primary" onClick={save}>{t('save')}</button>
          <button onClick={() => exportAs('SVG')}>{t('svg')}</button>
          <button onClick={() => exportAs('PNG')}>{t('png')}</button>
          <button onClick={() => openDoc(template.sample)} disabled={readOnly}>{t('sample')}</button>
          <i />
          <button aria-pressed={readOnly} onClick={() => { setReadOnly(r => !r); }}>{t('viewOnly')}</button>
          <button onClick={() => setLang(l => (l === 'en' ? 'zh' : 'en'))} lang={lang === 'en' ? 'zh-CN' : 'en'}>{lang === 'en' ? '中文' : 'English'}</button>
        </div>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) openText(await f.text()); }} />
      </header>

      <aside className="left" aria-label={t('components')} inert={readOnly}>
        <h2>{t('components')}</h2>
        <div className="palette"><Palette key={lang} symbols={template.symbols} groups={template.groups} lang={lang} onPick={setPicked} /></div>
        <div className="place"><button onClick={place} disabled={!picked}>{t('place')}</button><p className="quiet">{picked ? symbolName(lang, symbols.get(picked)!) : t('pickFirst')}</p></div>
      </aside>

      <main>
        <div className="canvas"><Canvas key={source.key} doc={source.doc} symbols={symbols} virtual={virtualization} handlers={handlers} /></div>
        {notice && <div className={`notice ${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}><span>{notice.text}</span><button onClick={() => setNotice(null)}>{t('close')}</button></div>}
        <div className="view">
          <button onClick={() => zoomBy(-.2)} aria-label={t('zoomOut')}>−</button><output>{zoom}%</output><button onClick={() => zoomBy(.25)} aria-label={t('zoomIn')}>+</button>
          <button onClick={() => fit(diagram.current!)}>{t('fit')}</button>
          <button aria-pressed={panning} onClick={() => setPanning(v => !v)}>{t('pan')}</button>
        </div>
        <footer>
          <ul className="legend" aria-label={t('wires')}>{(Object.keys(CATEGORIES) as Category[]).map(c => <li key={c}><Swatch cat={c} />{t(c as Key)}</li>)}</ul>
        </footer>
      </main>

      <aside className="right">
        <section className="overview">{live && !overview ? <button onClick={() => setOverview(true)}>{t('overview')}</button> : live && <OverviewComponent key={source.key} id="studio-overview" sourceID="studio-canvas" width="100%" height="130px" />}</section>
        <section className="search">
          <input type="search" placeholder={t('find')} aria-label={t('find')} value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && found[0]) focus(found[0].id); }} />
          {q && (found.length ? <ul className="links">{found.map(n => <li key={n.id}><button onClick={() => focus(n.id)}><span className="mono">{n.tag}</span><span>{n.label}</span></button></li>)}</ul> : <p className="quiet">{t('noMatch')}</p>)}
        </section>
        <section className="props"><h2>{t('properties')}</h2>
          <Inspector doc={doc} symbols={symbols} selected={selected} readOnly={readOnly} lang={lang} t={t} onNode={patchNode} onSelect={focus} onConnect={connect} onDelete={() => { diagram.current!.remove(); setSelected(null); }} />
        </section>
        <section className="checks"><h2>{t('checks')} <span className={errors ? 'count bad' : 'count'}>{issues.length}</span></h2>
          {issues.length === 0 ? <p className="quiet">{t('clean')}</p> : (
            <ul>{issues.map((i, k) => <li key={k}><button className={i.severity} onClick={() => focus(i.target)}><b>{i.severity === 'error' ? '✕' : '!'} {t(i.severity)}</b><span>{explain(i)}</span></button></li>)}</ul>
          )}
          <p className="quiet">{t('checkNote')}</p>
        </section>
      </aside>
    </div>
  );
}
