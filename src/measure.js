// npm run measure -> checks the scanner against samples/eval-*.json
import { readFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { scanProduct } from './scan.js';

const FLAGGED = new Set(['likely', 'check']);

export async function measure(folder = new URL('../samples/', import.meta.url)) {
  const out = [];
  for (const f of (await readdir(folder)).filter((n) => /^eval-.*\.json$/.test(n)).sort()) {
    const s = JSON.parse(await readFile(new URL(f, folder)));
    const level = (title) => scanProduct({ title }).level;
    out.push({ file: f, hazard: s.hazard.length, missed: s.hazard.filter((t) => !FLAGGED.has(level(t))), ordinary: s.ordinary.length, falseAlarm: s.ordinary.filter((t) => FLAGGED.has(level(t))) });
  }
  return out;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) for (const m of await measure()) console.log(`${m.file}\n  missed ${m.missed.length} of ${m.hazard}: ${m.missed.join(' | ')}\n  false alarms ${m.falseAlarm.length} of ${m.ordinary}: ${m.falseAlarm.join(' | ')}`);
