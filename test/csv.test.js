import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile as fsRead } from 'node:fs/promises';
import { readFile, parseCsv, productsFromRows, fromTitles } from '../src/read-csv.js';
import { scanAll } from '../src/scan.js';
import { toCsv, supplierEmail, DISCLAIMER } from '../src/report.js';
const enc = (t) => new TextEncoder().encode(t);
const read = (t) => readFile(enc(t), 'a.csv');

test('sample store gives the expected result for every product', async () => {
  const { products, notes } = readFile(await fsRead(new URL('../public/sample-store.csv', import.meta.url)));
  assert.equal(products.length, 9); assert.match(notes[0], /9 products from 10 rows/);
  const r = Object.fromEntries((await scanAll(products)).results.map((x) => [x.id, x.level]));
  assert.deepEqual(r, { 'midnight-rose': 'likely', 'red-licorice': 'likely', 'trail-lamp': 'likely', 'sea-salt-spray': 'check', 'phone-case': 'none', 'lavender-oil': 'check', 'hand-cream': 'none', tote: 'none', torch: 'likely' });
});
test('new Shopify headers, variants and image rows', () => {
  const { products } = read('Title,URL handle,Description,Type,Tags,SKU,Option1 value,Product image URL\nCologne,col,"<p>x, ""y""</p>",Scent,a,S1,50ml,u\n,col,,,,S2,With lighter,u\n,col,,,,,,u2\nMug,mug,,,,,,\n');
  assert.equal(products.length, 2);
  assert.equal(products[0].description, '<p>x, "y"</p>');
  assert.match(products[0].options, /With lighter/);
});
test('WooCommerce headers, semicolons and tabs', () => {
  const { products } = read('ID;Type;SKU;Name;Short description;Description;Categories;Tags\n5;simple;W1;Candle;short;long;Home;t\n');
  assert.deepEqual([products[0].title, products[0].type, products[0].description], ['Candle', 'Home', 'long short']);
  assert.equal(read('Title\tTags\nA\tb').products[0].tags, 'b');
});
test('products with the same title but different handles are both kept', () => assert.equal(read('Title,Handle\nA,1\nA,2').products.length, 2));
test('rows that cannot be read are reported', () => assert.match(read('Title,Handle\n,x\nA,1').notes.join(' '), /1 rows had no title/));
test('problem files get a clear message', () => {
  const cases = [['', /empty/], ['Foo,Bar\n1,2', /No product title column.*Foo, Bar/], ['Title,B\n"A,2', /never closes/], ['Title\n', /No products/], ['PK\u0003\u0004', /spreadsheet file/]];
  for (const [t, re] of cases) assert.throws(() => read(t), (e) => { assert.ok(e.forUser, e.message); assert.match(e.message, re); return true; });
  assert.throws(() => readFile(new Uint8Array([0xd0, 0xcf, 0x11])), /old Excel/);
  assert.throws(() => readFile(new Uint8Array(200)), /not a CSV/);
  assert.throws(() => fromTitles(' \n'), /at least one/);
});
test('old Windows text and a BOM are read', () => {
  assert.equal(readFile(new Uint8Array([...enc('Title\nCaf'), 0xe9])).products[0].title, 'Café');
  assert.equal(read('\uFEFFTitle\nA').products[0].title, 'A');
});
test('CSV parser keeps line breaks and commas inside quotes', () => assert.deepEqual(parseCsv('a,b\r\n"1\n2","x,y"\r\n'), [['a', 'b'], ['1\n2', 'x,y']]));
test('report lists every product, blocks formulas and carries the disclaimer', async () => {
  const { results } = await scanAll([{ title: '=HYPERLINK("http://x")', type: 'a' }, { title: 'Perfume, "Rose"', sku: '-1' }, { title: 'Mystery' }]);
  const rows = parseCsv(toCsv(results).slice(1));
  assert.equal(rows.length, 1 + 3 + 1);
  assert.equal(rows[1][1], `'=HYPERLINK("http://x")`); assert.equal(rows[2][1], 'Perfume, "Rose"'); assert.equal(rows[2][4], "'-1");
  assert.equal(rows[3][0], 'Not enough text'); assert.equal(rows.at(-1)[0], DISCLAIMER);
  assert.match(supplierEmail(results), /- Perfume, "Rose" \(SKU -1\)/); assert.doesNotMatch(supplierEmail(results), /Mystery/);
});
test('page never uploads, stores or injects catalog text', async () => {
  const app = await fsRead(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /innerHTML|insertAdjacentHTML|localStorage|sessionStorage|sendBeacon|XMLHttpRequest/);
  assert.match(await fsRead(new URL('../public/index.html', import.meta.url), 'utf8'), /connect-src 'self'/);
});
