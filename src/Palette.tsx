import { memo, useMemo } from 'react';
import { BpmnDiagrams, Inject, SymbolPaletteComponent, type NodeModel, type SymbolInfo } from '@syncfusion/ej2-react-diagrams';
import { buildPorts } from './adapter';
import { symbolName, translator, type Key, type Lang } from './i18n';
import type { SymbolDef } from './model';

interface Props { symbols: SymbolDef[]; groups: string[]; lang: Lang; onPick(type: string): void }

export const paletteId = (type: string) => `sym_${type.replace('.', '_')}`;

export const Palette = memo(function Palette({ symbols, groups, lang, onPick }: Props) {
  const palettes = useMemo(() => {
    const t = translator(lang);
    return groups.map(g => ({
      id: g, title: t(g as Key), expanded: true,
      symbols: symbols.filter(s => s.group === g).map((s): NodeModel => ({
        id: paletteId(s.type), width: s.w, height: s.h, shape: { type: 'Path', data: s.path }, ports: buildPorts(s),
        style: { fill: '#fdfefe', strokeColor: '#16202b', strokeWidth: 1.2 }, addInfo: { type: s.type },
        tooltip: { content: symbolName(lang, s) },
      })),
    }));
  }, [symbols, groups, lang]);
  const info = (n: NodeModel): SymbolInfo => {
    const s = symbols.find(x => x.type === (n.addInfo as { type?: string })?.type);
    return { fit: true, width: s && s.h > 200 ? 26 : 74, height: 54, description: { text: s ? (lang === 'en' && s.short) || symbolName(lang, s) : '', overflow: 'Wrap', wrap: 'WrapWithOverflow' } as SymbolInfo['description'] };
  };
  return (
    <SymbolPaletteComponent id="studio-palette" width="100%" height="100%" expandMode="Multiple" palettes={palettes}
      symbolWidth={100} symbolHeight={96} symbolMargin={{ left: 8, right: 8, top: 6, bottom: 6 }} getSymbolInfo={info}
      symbolPreview={{ width: 116, height: 84 }} enableAnimation={false}
      paletteSelectionChange={a => { const s = symbols.find(x => paletteId(x.type) === a.newValue); if (s) onPick(s.type); }}>
      {/* The palette logs a warning without this module, even when no BPMN symbols are used. */}
      <Inject services={[BpmnDiagrams]} />
    </SymbolPaletteComponent>
  );
});
