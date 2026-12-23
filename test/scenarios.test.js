import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scanProduct, scanAll } from '../src/scan.js';
import { readFile } from '../src/read-csv.js';
import { supplierEmail, toCsv } from '../src/report.js';
import { build } from '../src/build.js';
import { mkdtemp, readFile as rf, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const S = JSON.parse(readFileSync(new URL('../samples/scenarios.json', import.meta.url), 'utf8'));
const level = (p) => scanProduct(p).level;
const csv = (t) => readFile(new TextEncoder().encode(t), 'a.csv');

test('tricky hazard titles are all flagged', () => assert.deepEqual(S.hazard.filter((t) => !scanProduct({ title: t }).hits.length), []));
test('tricky ordinary titles are not flagged', () => assert.deepEqual(S.ordinary.filter((t) => scanProduct({ title: t }).hits.length), []));
test('broad categories and tags alone are too little to judge', () => {
  assert.equal(level({ title: 'Midnight Spark', type: 'Beauty' }), 'unknown');
  assert.equal(level({ title: 'Midnight Spark', tags: 'new, gift' }), 'unknown');
});
test('only the last step of a category path describes the product', () => {
  assert.equal(level({ title: 'Tan Strap', type: 'Cameras & Optics > Straps', description: 'A soft strap for you.' }), 'none');
  assert.equal(level({ title: 'Rose No. 5', type: 'Health & Beauty > Cosmetics > Perfumes & Colognes', description: 'Notes of rose.' }), 'likely');
});
test('ordinary sentences in descriptions do not raise flags', () => {
  for (const d of ['Looks flawless on camera. Fits a laptop bag.', 'Supports the UN 2030 Agenda.', 'Finished with lacquer.', 'Wipe with isopropyl alcohol.', 'Free from parabens, ethanol and dyes.', 'Do not bleach. Tumble dry low.', 'Contains 0% alcohol.', 'Unlike traditional aerosol cans, this is a pump.']) assert.equal(level({ title: 'Item', type: 'Goods', description: d }), 'none', d);
});
test('clear statements in descriptions do raise flags', () => {
  for (const d of ['Contains 27% grape alcohol.', 'Kit includes nail glue.', 'Powered by a rechargeable lithium battery.', 'Contains a 100Wh battery.', 'Extremely flammable; contents under pressure.']) assert.ok(['likely', 'check'].includes(level({ title: 'Item', type: 'Goods', description: d })), d);
});
test('NiMH and alkaline batteries are not called lithium', () => assert.equal(level({ title: 'Eneloop AA 2000mAh NiMH', type: 'Batteries' }), 'check'));
test('one broken product does not stop the scan', async () => {
  const r = await scanAll([null, { title: 'Perfume' }, { title: Object.create(null) }]);
  assert.equal(r.results.length, 3); assert.equal(r.failed, 2); assert.equal(r.results[1].level, 'likely');
});
test('random word orders never crash the scanner', () => {
  const w = [...new Set([...S.hazard, ...S.ordinary].join(' ').split(' ')), 'for', 'compatible', 'with', 'no', 'free', '-', '&', ',', '.', '%', '27%', 'alcohol', 'not', 'empty'];
  let seed = 7; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 20000; i++) { const t = Array.from({ length: 1 + rnd(12) }, () => w[rnd(w.length)]).join(' '); scanProduct({ title: t, description: t, type: t, tags: t, options: t }); }
});
test('exports from other tools and programs', () => {
  assert.equal(csv('Title,Type\rPerfume,x\rMug,y\r').products.length, 2);
  assert.equal(csv('sep=;\nTitle;Type\nPerfume;x\n').products.length, 1);
  assert.equal(csv('ID,Type,SKU,Name,Description,Parent\n5,variable,P,Rose,"Eau de parfum",\n6,variation,P-1,Rose - 50ml,,P\n7,variation,P-2,Rose - 100ml,,id:5\n').products.length, 1);
  assert.equal(csv('handleId,fieldType,name,description,collection,sku\np1,Product,Perfume,d,Scents,s\np1,Variant,,,,s2\n').products[0].type, 'Scents');
  const b = csv('Item Type,Product ID,Product Name,Product Code/SKU,Product Description,Category\nProduct,1,Perfume,S1,d,Scents\n').products[0];
  assert.deepEqual([b.id, b.sku], ['1', 'S1']);
  assert.equal(csv('Handle,Title,Variant SKU\na,Mug,\na,,S9\n').products[0].sku, 'S9');
});
test('an orders export is refused instead of scanned', () => assert.throws(() => csv('Name,Email,Financial Status,Lineitem name\n#1001,a@b.c,paid,Perfume\n'), /orders export/));
test('colour names in options are not read as contents', () => assert.equal(csv('Handle,Title,Option1 Name,Option1 Value\na,Bag,Color,Cognac\na,,,Whiskey\n').products[0].options, ''));
test('a catalog that is not in English gets a warning, English does not', () => {
  assert.match(csv('Title,Description\n' + 'Perfume rosa,"Este producto es muy bueno para la piel y tiene un olor de flores frescas"\n'.repeat(6)).notes.join(), /English/);
  assert.doesNotMatch(csv('Title,Description\n' + 'Rose soap,"This soap is good for the skin and has a smell of fresh flowers"\n'.repeat(6)).notes.join(), /English/);
});
test('drafts are counted and ingredients columns are read', () => {
  assert.match(csv('Handle,Title,Status\na,Mug,draft\nb,Cup,active\n').notes.join(), /1 of them are drafts/);
  assert.equal(level(csv('Handle,Title,Type,Ingredients (product.metafields.custom.ingredients)\na,Glow,Skin,"Alcohol Denat., Water"\n').products[0]), 'check');
});
test('supplier email groups products by vendor', async () => {
  const { results } = await scanAll([{ title: 'Perfume', vendor: 'B Co' }, { title: 'Nail Polish', vendor: 'A Co' }]);
  assert.match(supplierEmail(results), /A Co:\n- Nail Polish\n\nB Co:\n- Perfume/);
  assert.match(toCsv(results), /Vendor/);
});
test('build versions every file and works in a folder with spaces', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'a b '));
  await build(pathToFileURL(`${dir}/docs/`));
  const app = await rf(`${dir}/docs/app.js`, 'utf8');
  const v = /\?v=([0-9a-f]{10})/.exec(app)[1];
  for (const f of ['app.js', 'lib/scan.js', 'lib/report.js']) for (const m of (await rf(`${dir}/docs/${f}`, 'utf8')).matchAll(/from '([^']+)'/g)) assert.ok(m[1].endsWith(`?v=${v}`), `${f}: ${m[1]}`);
  assert.match(await rf(`${dir}/docs/index.html`, 'utf8'), new RegExp(`app\\.js\\?v=${v}`));
  await rm(dir, { recursive: true });
});
test('an accessory category outweighs a device or perfume name in the title', () => {
  assert.equal(level({ title: 'Stylus 2 in 1 iPad iPhone Android', type: 'Stylus Pens', description: 'Writes on any touch screen.' }), 'none');
  assert.equal(level({ title: 'Bathroom Tray, Perfume Counter Decor', type: 'Vanity Trays', description: 'A tray for your bathroom.' }), 'none');
  assert.equal(level({ title: 'MagSafe Battery Case for iPhone 5000mAh', type: 'Phone Cases', description: 'Charges on the go.' }), 'likely');
});
