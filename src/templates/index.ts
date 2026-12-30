import type { DiagramDoc, SymbolDef } from '../model';
import type { Rules } from '../rules';

/** A template is a symbol library, a rule set and a sample. Topology, manufacturing and decision trees plug in here. */
export interface StudioTemplate {
  id: string; symbols: SymbolDef[]; groups: string[]; rules: Rules; sample: DiagramDoc;
}
