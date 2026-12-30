import { memo, useMemo } from 'react';
import {
  ConnectorBridging, ConnectorEditing, DataBinding, Diagram, DiagramComponent, DiagramConstraints, DiagramTools, Inject, KeyModifiers, Keys, PrintAndExport, SelectorConstraints, Snapping, UndoRedo,
  type ConnectorModel, type ICollectionChangeEventArgs, type IConnectionChangeEventArgs, type IDropEventArgs, type ISelectionChangeEventArgs, type NodeModel,
} from '@syncfusion/ej2-react-diagrams';
import { buildNode, buildWire } from './adapter';
import type { DiagramDoc, SymbolDef } from './model';

export interface CanvasHandlers {
  ready(d: Diagram): void; changed(): void; selected(a: ISelectionChangeEventArgs): void; dropped(a: IDropEventArgs): void;
  collection(a: ICollectionChangeEventArgs): void; connection(a: IConnectionChangeEventArgs): void; zoomed(): void;
  /** Cancels geometry changes in view-only mode. */
  guard(a: { cancel: boolean }): void;
}
interface Props { doc: DiagramDoc; symbols: Map<string, SymbolDef>; virtual: boolean; handlers: CanvasHandlers }

/** Line bridging and the overview redraw everything on each drag step, so large drawings start without them. */
export const LARGE = 200;
export const canvasConstraints = (doc: DiagramDoc, virtual: boolean) =>
  DiagramConstraints.Default | (doc.wires.length <= LARGE ? DiagramConstraints.Bridging : 0) | (virtual ? DiagramConstraints.Virtualization : 0);
export const EDIT_TOOLS = DiagramTools.Default;
export const EDIT_HANDLES = SelectorConstraints.All & ~SelectorConstraints.Rotate;
const off = (name: string, key: Keys) => ({ name, canExecute: () => false, execute: () => undefined, gesture: { key, keyModifiers: KeyModifiers.Control } });

/** Mounted once per document. The SDK owns the graph after that; React never re-renders it. */
export const Canvas = memo(function Canvas({ doc, symbols, virtual, handlers: h }: Props) {
  const init = useMemo(() => ({
    nodes: doc.nodes.map(n => buildNode(n, symbols.get(n.type)!)) as NodeModel[],
    connectors: doc.wires.map(buildWire) as ConnectorModel[],
  }), [doc, symbols]);
  return (
    <DiagramComponent
      id="studio-canvas" width="100%" height="100%" nodes={init.nodes} connectors={init.connectors}
      constraints={canvasConstraints(doc, virtual)} tool={EDIT_TOOLS} backgroundColor="#f4f7f8"
      snapSettings={{ horizontalGridlines: { lineColor: '#dfe7ea', lineIntervals: [1, 19], snapIntervals: [5] }, verticalGridlines: { lineColor: '#dfe7ea', lineIntervals: [1, 19], snapIntervals: [5] } }}
      scrollSettings={{ scrollLimit: 'Infinity', minZoom: .05, maxZoom: 4 }}
      selectedItems={{ constraints: EDIT_HANDLES, handleSize: 9 }}
      commandManager={{ commands: [off('group', Keys.G), off('ungroup', Keys.U)] }}
      created={() => { const el = document.getElementById('studio-canvas') as unknown as { ej2_instances: Diagram[] }; h.ready(el.ej2_instances[0]); }}
      historyChange={h.changed} selectionChange={h.selected} drop={h.dropped} collectionChange={h.collection} connectionChange={h.connection}
      positionChange={h.guard} sizeChange={h.guard} rotateChange={h.guard} sourcePointChange={h.guard} targetPointChange={h.guard} segmentChange={h.guard}
      scrollChange={h.zoomed}
    >
      <Inject services={[UndoRedo, Snapping, ConnectorBridging, ConnectorEditing, PrintAndExport, DataBinding]} />
    </DiagramComponent>
  );
});
