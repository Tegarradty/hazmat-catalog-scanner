// Turns a store export into products. Anything that is not read is reported in "notes".
const fail = (m) => { throw Object.assign(new Error(m), { forUser: true }); };
export const MAX_BYTES = 60 * 1024 * 1024;
export const MAX_PRODUCTS = 20000;

export function parseCsv(input) {
  // Excel for Mac can end lines with CR only. Some tools add a "sep=;" line for Excel.
  const text = (input.includes('\n') ? input : input.replace(/\r/g, '\n')).replace(/^"?sep=."?\r?\n/i, '');
  const first = text.slice(0, 20000).replace(/"[^"]*"/g, '').split(/\r?\n/)[0] ?? '';
  const sep = [',', ';', '\t'].map((s) => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') { const j = text.indexOf('"', i); if (j < 0) { cell += text.slice(i); break; } cell += text.slice(i, j); i = j - 1; }
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (quoted) fail('This CSV has a quotation mark that never closes, so rows could be mixed up. Export it again and retry.');
  row.push(cell); rows.push(row);
  return rows.filter((r) => r.some((x) => x.trim()));
}

// Shopify (old and new), WooCommerce, Etsy, Amazon style names.
const COLUMNS = {
  title: ['title', 'name', 'product name', 'product title', 'item name', 'product'],
  id: ['url handle', 'handle', 'handleid', 'id', 'listing id', 'product id', 'product id non editable', 'asin'],
  sku: ['sku', 'variant sku', 'seller sku', 'product code sku'],
  description: ['description', 'body html', 'body', 'product description', 'long description'],
  short: ['short description'],
  type: ['type', 'product type', 'custom product type'],
  category: ['product category', 'categories', 'category', 'standard product type', 'google shopping google product category', 'collection', 'collections'],
  tags: ['tags'],
  vendor: ['vendor', 'brands', 'brand', 'manufacturer', 'brand name'],
  parent: ['parent'],
};
const clean = (h) => h.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const COMMON = /(?:^|[^\p{L}])(the|and|with|for|your|this|of|is|from|are|in|to|a)(?![\p{L}])/giu;
function looksEnglish(products) {
  const long = products.map((p) => p.description.replace(/<[^>]*>/g, ' ')).filter((d) => d.split(/\s+/).length >= 8).slice(0, 300);
  const other = products.filter((p) => /[\u0400-\u04FF\u0590-\u06FF\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(p.title)).length;
  if (other > products.length / 3) return false;
  const good = long.filter((d) => new Set((d.toLowerCase().match(COMMON) ?? []).map((x) => x.replace(/[^\p{L}]/gu, '')).filter((x) => x !== 'a')).size >= 1).length;
  return long.length < 5 || good >= long.length * 0.6;
}

export function productsFromRows(rows) {
  if (!rows.length) fail('This file is empty.');
  const head = rows[0].map(clean);
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([k, names]) => [k, names.map((n) => head.indexOf(n)).find((i) => i >= 0) ?? -1]));
  if (head.includes('lineitem name') || (head.includes('financial status') && head.includes('email'))) fail('This is an orders export. Export your products instead: Shopify admin, Products, Export.');
  if (at.title < 0) fail(`No product title column was found. The columns are: ${rows[0].slice(0, 8).join(', ')}. Rename the product column to "Title" and retry, or paste your titles instead.`);
  // WooCommerce's "Type" says simple/variable, which tells nothing about the product.
  const options = head.flatMap((h, i) => (/^option\d value$|^attribute \d value s$/.test(h) ? [[i, head.indexOf(h.replace(/value( s)?$/, 'name'))]] : []));
  // Colour and scent names such as "Cognac" say nothing about the contents.
  const NAMES = /colou?r|shade|scent|flavou?r|aroma|finish|pattern|print|design|hue|material/i;
  const extra = head.flatMap((h, i) => (/ingredient/.test(h) && i !== at.description ? [i] : []));
  const status = head.indexOf('status');
  let hidden = 0;
  const get = (r, k) => (at[k] >= 0 ? (r[at[k]] ?? '').trim() : '');
  const products = new Map();
  const bySku = new Map();
  let orphan = 0;
  let last = null;
  for (const r of rows.slice(1)) {
    const title = get(r, 'title');
    const id = get(r, 'id');
    // Extra Shopify rows (variants, images) repeat the handle and leave the title blank.
    let p = id && at.id >= 0 ? products.get(id) : null;
    // WooCommerce lists each variation as its own row that names its parent.
    const parent = get(r, 'parent').replace(/^id:/i, '');
    if (!p && parent && /^variation/i.test(get(r, 'type'))) p = products.get(parent) ?? bySku.get(parent) ?? null;
    if (!p && !title) { if (last && !id) p = last; else { orphan++; continue; } }
    if (!p) {
      p = { id, sku: '', vendor: get(r, 'vendor'), title, description: [get(r, 'description'), get(r, 'short'), ...extra.map((i) => r[i]?.trim() && `Ingredients: ${r[i].trim()}`)].filter(Boolean).join(' '), named: new Map(), type: [get(r, 'type'), get(r, 'category')].filter((x) => x && !/^(simple|variable|variation|grouped|external)(,|$)/i.test(x)).join(', '), tags: get(r, 'tags'), opts: new Set() };
      products.set(id || `row-${products.size}`, p);
    } else if (title && title !== p.title) p.opts.add(title);
    if (!p.sku) p.sku = get(r, 'sku');
    if (p.sku) bySku.set(p.sku, p);
    if (status >= 0 && title && /^(draft|archived)$/i.test(r[status]?.trim() ?? '')) hidden++;
    for (const [i, n] of options) {
      if (r[n]?.trim()) p.named.set(i, r[n].trim());
      if (r[i]?.trim() && r[i].trim() !== 'Default Title' && !NAMES.test(p.named.get(i) ?? '')) p.opts.add(r[i].trim());
    }
    last = p;
  }
  if (!products.size) fail('No products were found under the title column.');
  if (products.size > MAX_PRODUCTS) fail(`This file has ${products.size} products. The limit is ${MAX_PRODUCTS}. Split it so nothing gets skipped.`);
  const used = Object.entries(at).filter(([k, i]) => i >= 0 && k !== 'parent').map(([, i]) => rows[0][i]);
  const notes = [`Read ${products.size} products from ${rows.length - 1} rows, using: ${used.join(', ')}.`];
  if (at.description < 0) notes.push('There is no description column, so fewer products can be judged.');
  if (hidden) notes.push(`${hidden} of them are drafts or archived in Shopify. They are included.`);
  if (!looksEnglish([...products.values()])) notes.push('Much of this catalog does not look like English. The scanner reads English only, so regulated products can be missed.');
  if (orphan) notes.push(`${orphan} rows had no title and no matching product, so they were not checked.`);
  return { products: [...products.values()].map(({ opts, named, ...p }) => ({ ...p, options: [...opts].join(', ') })), notes };
}

export function readFile(bytes, name = '') {
  const b = new Uint8Array(bytes);
  if (!b.length) fail('This file is empty.');
  if (b.length > MAX_BYTES) fail('This file is larger than 60 MB. Split the export and retry.');
  if (b[0] === 0x50 && b[1] === 0x4b) fail(/\.zip$/i.test(name) ? 'Unzip this file first, then choose the CSV inside.' : 'This is a spreadsheet file, such as Excel. Save it as CSV, then choose that file.');
  if (b[0] === 0xd0 && b[1] === 0xcf) fail('This is an old Excel file. Save it as CSV, then choose that file.');
  let text;
  if (b[0] === 0xff && b[1] === 0xfe) text = new TextDecoder('utf-16le').decode(b);
  else { try { text = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { text = new TextDecoder('windows-1252').decode(b); } }
  if (/[\u0000-\u0008]/.test(text.slice(0, 5000))) fail('This is not a CSV file. Export your products as CSV and retry.');
  return productsFromRows(parseCsv(text.replace(/^\uFEFF/, '')));
}

export function fromTitles(text) {
  const products = text.split(/\r?\n/).map((t) => t.trim()).filter(Boolean).map((title) => ({ title }));
  if (!products.length) fail('Paste at least one product title.');
  if (products.length > MAX_PRODUCTS) fail(`That is ${products.length} titles. The limit is ${MAX_PRODUCTS}.`);
  return { products, notes: ['Only titles were checked. A CSV export with descriptions finds more.'] };
}
