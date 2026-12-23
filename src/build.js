// npm run build -> copies the site into docs/ for GitHub Pages.
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export async function build(to = new URL('../docs/', import.meta.url)) {
  const from = (p) => new URL(`../${p}`, import.meta.url);
  await rm(to, { recursive: true, force: true });
  await mkdir(to, { recursive: true });
  await cp(from('public/'), to, { recursive: true });
  for (const f of ['scan.js', 'dictionary.js', 'read-csv.js', 'report.js']) await cp(from(`src/${f}`), new URL(`lib/${f}`, to));
  // Every file name gets the same version, so a browser never mixes old and new files after an update.
  const files = [...(await readdir(to)).filter((f) => /\.(js|css|html|csv)$/.test(f)), ...(await readdir(new URL('lib/', to))).map((f) => `lib/${f}`)].sort();
  const text = new Map();
  for (const f of files) text.set(f, (await readFile(new URL(f, to), 'utf8')).replaceAll('\r\n', '\n'));
  const v = createHash('sha256').update([...text.values()].join('\0')).digest('hex').slice(0, 10);
  for (const [f, t] of text) await writeFile(new URL(f, to), t.replace(/(from '\.[^']+\.js)'/g, `$1?v=${v}'`).replace(/(src="app\.js|href="style\.css)"/g, `$1?v=${v}"`).replace(/fetch\('sample-store\.csv'\)/, `fetch('sample-store.csv?v=${v}')`));
  await writeFile(new URL('.nojekyll', to), '');
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) { await build(); console.log('docs/ is ready. Commit and push to update the live site.'); }
