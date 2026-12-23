// npm start -> http://localhost:3002 (serves docs/, receives nothing)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from './build.js';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.csv': 'text/csv', '.woff2': 'font/woff2' };
export const createSite = (root = new URL('../docs/', import.meta.url)) => createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://x');
    const file = new URL(`.${pathname === '/' ? '/index.html' : pathname}`, root);
    if (!file.href.startsWith(root.href) || /%2f|%5c/i.test(pathname)) throw new Error('outside');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': `${TYPES[extname(file.pathname)] ?? 'text/plain'}; charset=utf-8`, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
});
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await build();
  const port = Number(process.env.PORT ?? 3002);
  const s = createSite().listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port} (Ctrl+C to stop)`));
  s.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Stop the other program and retry.` : e.message); process.exitCode = 1; });
}
