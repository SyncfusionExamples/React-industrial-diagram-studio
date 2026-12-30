import { createRoot } from 'react-dom/client';
import { registerLicense, Telemetry } from '@syncfusion/ej2-base';
import '@syncfusion/ej2-fluent2-theme/styles/base/base.css';
import '@syncfusion/ej2-fluent2-theme/styles/accordion/accordion.css';
import '@syncfusion/ej2-fluent2-theme/styles/diagram/diagram.css';
import './styles.css';
import { DiagramStudio, type StudioApi } from './DiagramStudio';
import { benchDoc, electricalTemplate } from './templates/electrical';

// The SDK reports usage from development builds on localhost. Off here so trials work offline and send nothing.
Telemetry.disable();

const key = import.meta.env.VITE_SYNCFUSION_LICENSE_KEY as string | undefined;
if (key) registerLicense(key);

// ?bench=1000 opens a synthetic graph for timing; add &virtual=1 to turn on virtualization.
const q = new URLSearchParams(location.search);
const bench = Math.min(10000, Math.max(0, Number(q.get('bench')) || 0));
const expose = (api: StudioApi) => { (window as unknown as { studio: StudioApi & { readyAt: number } }).studio = { ...api, readyAt: performance.now() }; };

createRoot(document.getElementById('root')!).render(
  <DiagramStudio template={electricalTemplate} initialDocument={bench ? benchDoc(bench) : undefined} virtualization={q.has('virtual')} initialLang={q.get('lang') === 'zh' ? 'zh' : 'en'} onReady={expose} />,
);
