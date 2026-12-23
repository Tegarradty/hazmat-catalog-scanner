import test from 'node:test';
import assert from 'node:assert/strict';
import { DICTIONARY, CLASSES } from '../src/dictionary.js';
import { scanProduct, scanAll, plainText } from '../src/scan.js';
import { measure } from '../src/measure.js';
const lvl = (p) => scanProduct(typeof p === 'string' ? { title: p } : p).level;
const d = (description, title = 'Item') => scanProduct({ title, description, type: 'Goods' });

// Matched by hand against the 49 CFR 172.101 table.
const UN = { 3480: '9', 3090: '9', 3481: '9', 2794: '8', 1266: '3', 1263: '3', 1090: '3', 1950: '2.1', 1987: '3', 1133: '3', 1993: '3', 2037: '2.1', 1057: '2.1', 1944: '4.1', 1044: '2.2', 1760: '8', 2902: '6.1', 1197: '3', 3065: '3', 1361: '4.2', 2809: '8', 1845: '9' };

test('every dictionary entry has a valid class, UN number and question', () => {
  const seen = new Map();
  for (const e of DICTIONARY) {
    assert.ok(e.why && ['likely', 'check'].includes(e.level), e.name);
    if (e.cls) assert.ok(CLASSES[e.cls], e.name);
    if (e.un) assert.equal(UN[e.un], e.cls, `${e.name} UN${e.un}`);
    for (const t of e.terms) { assert.equal(t, t.trim().toLowerCase()); assert.ok(!seen.has(t), `${t}: ${seen.get(t)} and ${e.name}`); seen.set(t, e.name); }
  }
});
test('evaluation titles: nothing hazardous missed, no false alarms', async () => { for (const m of await measure()) { assert.deepEqual(m.missed, [], m.file); assert.deepEqual(m.falseAlarm, [], m.file); } });
test('ordinary uses of hazard words are not flagged', () => {
  for (const t of ['Lighter Blue Jeans', 'Acid Wash Tee', 'Phone Case for iPhone 15', 'Replacement Filter for Robot Vacuum', 'Whiskey Glass', 'Gunpowder Green Tea', 'Paint Brush', 'Glue Stick Holder']) assert.ok(!['likely', 'check'].includes(lvl(t)), t);
});
test('real products that contain an accessory word are still flagged', () => {
  for (const t of ['Cologne Gift Box', 'Perfume Box Set', 'Power Bank Charger', 'Pepper Spray Keychain', 'Vape Pen Kit', 'Lighter Case with Butane Lighter']) assert.ok(['likely', 'check'].includes(lvl(t)), t);
});
test('descriptions reveal what a title hides', () => {
  assert.equal(scanProduct({ title: 'Red Licorice', type: 'Nail Polish' }).level, 'likely');
  assert.equal(d('Built-in 1200mAh battery').level, 'likely');
  assert.equal(d('Ingredients: Alcohol Denat., Water').level, 'check');
  assert.equal(d('Propellant: butane, isobutane').level, 'check');
  assert.equal(d('Ships as UN1950, limited quantity').level, 'likely');
});
test('words that only sound dangerous in a description are ignored', () => {
  for (const t of ['Matches any outfit', 'Contains cetearyl alcohol', 'A lighter feel', 'No acetone needed', 'Batteries not included', 'Does not contain ethanol', 'Acetone-free', 'butane not included', 'without lithium battery']) assert.equal(d(t).level, 'none', t);
});
test('a negation about one thing does not hide another', () => {
  assert.equal(d('Acetone-free. Contains ethyl alcohol.').level, 'check');
  assert.equal(d('No parabens or sulfates and more. Pressurized with propane.').level, 'check');
});
test('rules do not reach across a sentence', () => {
  for (const t of ['Contains acetone. Free shipping!', '<p>Contains acetone</p><p>Free shipping</p>', 'Contains acetone, not included in gift wrap', 'No refunds. Contains acetone']) assert.equal(d(t).level, 'check', t);
});
test('too little text is reported, never counted as a clean result', () => {
  assert.equal(lvl('Midnight Spark'), 'unknown');
  assert.equal(scanProduct({ title: 'Midnight Spark', type: 'Lipstick' }).level, 'none');
});
test('HTML, entities and hidden characters do not hide words', () => {
  assert.equal(plainText('<p>Nail&nbsp;<b>polish</b></p><script>x</script>'), 'Nail polish');
  assert.equal(lvl({ title: 'Per\u200Bfume', type: 'x' }), 'likely');
  assert.equal(lvl({ title: 'ＰＥＲＦＵＭＥ', type: 'x' }), 'likely');
});
test('tags are read one by one, not as one sentence', () => {
  assert.notEqual(scanProduct({ title: 'Mug', type: 'Kitchen', tags: 'nail, polish cloth' }).level, 'likely');
  assert.equal(scanProduct({ title: 'Charge Mate', type: 'Kitchen', tags: 'gift, power bank' }).level, 'check');
});
test('large and strange catalogs finish quickly', async () => {
  const t0 = performance.now();
  const text = 'Soft cotton with a lighter feel and a battery of tests, matches any outfit. '.repeat(40);
  const r = await scanAll(Array.from({ length: 3000 }, (_, i) => ({ title: `Item ${i}`, description: text, type: 'Goods' })));
  scanProduct({ title: 'no '.repeat(30000), description: 'case for '.repeat(30000) + '<'.repeat(20000) });
  assert.equal(r.results.length, 3000);
  assert.ok(performance.now() - t0 < 15000, `${performance.now() - t0} ms`);
});
test('no result ever says safe or approved', () => { for (const e of DICTIONARY) assert.doesNotMatch(e.why, /\b(is|are) (safe|approved|legal|exempt)\b/i); });
