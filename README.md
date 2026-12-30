# Industrial Diagram Studio

A reusable React diagram studio built on Syncfusion Diagram, with an electrical and sensor schematic as its first template. Every component and value is fictional. The checks cover drawing consistency, not electrical correctness, and nothing here is a wiring specification.

## Run it

Needs Node 20.19 or later.

    npm install
    npm run dev            # development server
    npm run build          # static site in dist/, for any web server
    npm run build:single   # one HTML file in dist-single/ that opens without a server

Without a licence key the SDK shows its trial banner. Put a key in `.env.local`:

    VITE_SYNCFUSION_LICENSE_KEY=your-key

`main.tsx` calls `Telemetry.disable()`, so the SDK's development telemetry is off. The built app makes no network requests.

## Demonstration script

1. Dismiss the trial banner. The sample pump control schematic is open with 0 checks.
2. Click **K-01**. Its neighbours stay bright, the rest dims, and the panel lists its metadata and wires.
3. Drag **S-01**. Its wires stay on their ports.
4. Select **S-04** and press Delete. Drag a pressure sensor from the palette into the gap. Checks reports that it is not connected.
5. Drag from its **SIG** port to a **GND** port. The wire is refused and the reason is shown.
6. Drag **SIG** to **SIG-4** and **5V** to **5V-4**. Checks returns to 0.
7. **Save JSON**, **Reset sample**, then **Open** the saved file. The drawing comes back unchanged.
8. Turn on **View only**, then switch the interface to **中文**.

Wires can also be added without a mouse drag: select a component and use **From port**, **To port** and **Connect**.

## Structure

| File | Role |
|---|---|
| `src/DiagramStudio.tsx` | The reusable component: `<DiagramStudio template initialDocument initialLang virtualization onChange onReady />` |
| `src/model.ts` | Saved JSON format (version 1) and strict file validation. No SDK types |
| `src/adapter.ts` | Converts between that format and Syncfusion objects |
| `src/symbols.ts` | 15 original line symbols with typed ports |
| `src/rules.ts` | Connection rules and whole-drawing checks |
| `src/templates/` | A template is symbols, rules and a sample. Topology, manufacturing and decision trees would be added here |

## Test

    npm run build
    npm test               # 29 browser checks
    npm run bench          # timings, written to BENCHMARK.md

Both use installed Chrome. Set `CHROME=/path/to/chrome` to use another Chromium build.

## Known limitations

- **Large drawings.** Line bridging and the overview made dragging about six times slower at 500 nodes (649 ms against 111 ms per move). Above 200 wires bridging is off, and above 200 nodes the overview is hidden until requested. At 5,000 nodes a drag step still takes about 2 s on the test machine, with or without virtualization. See `BENCHMARK.md`.
- **Overlapping routes.** Two wires between the same pair of components can share a vertical run when the components are not aligned. Drag a segment to separate them; the edited route is saved. The SDK's line routing and overlap avoidance were not evaluated.
- **PNG export.** Text loses its bold weight and shifts by a few pixels. SVG was checked only for a complete download.
- **Undo.** The SDK does not restore `addInfo` on undo, so ID and metadata edits use custom history entries (`DiagramStudio.tsx`, `ready`).
- **View only** is enforced by cancelling edit events. Removing `PageEditable` from the diagram constraints did not stop dragging or deleting while selection stayed on.
- **Copy and paste** keeps the original component ID. Checks flags the duplicate so it can be renamed.
- **Accessibility.** Status uses text as well as colour, and the panels work from the keyboard. Screen reader use of the canvas was not tested.
- **Chinese labels** are a draft and need a native technical reviewer.
- **Not tested:** Firefox, Safari, touch input, Visio import and export.

## Versions

React 19.3, Syncfusion React Diagram 36.1.32, Vite 8.4, TypeScript 7.1. `package-lock.json` has the exact set.
