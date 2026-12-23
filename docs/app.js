import { scanAll } from './lib/scan.js?v=605f6627f4';
import { readFile, fromTitles, MAX_BYTES } from './lib/read-csv.js?v=605f6627f4';
import { toCsv, supplierEmail, className, LABEL, DISCLAIMER } from './lib/report.js?v=605f6627f4';
import { placard } from './placard.js?v=605f6627f4';
import { DICTIONARY_VERSION } from './lib/dictionary.js?v=605f6627f4';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const PAGE = 50;
const NOTE = {
  likely: 'Usually regulated when shipped. Get the SDS before you ship these again.',
  check: 'Depends on the formula, the container or the battery type.',
  unknown: 'There was too little text to judge. A name like "Midnight Spark" could be a nail polish. Check these by hand.',
  none: 'Nothing in the text matched. This does not mean the product is safe to ship.',
};
let scan = null;
let tab = 'likely';
let shown = PAGE;
let run = 0;

function message(lines, bad = false) {
  $('message').replaceChildren(...[].concat(lines).map((t) => el('p', { textContent: t })));
  $('message').classList.toggle('bad', bad);
  $('message').hidden = !$('message').childNodes.length;
}
const flagged = () => scan.count.likely + scan.count.check;
const s = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

// Shows the sentence with the matched words highlighted.
function quote(h) {
  const at = h.quote.toLowerCase().indexOf(h.term.toLowerCase());
  const p = el('p', { className: 'quote' }, `In the ${h.where}: `);
  if (at < 0) p.append(h.quote); else p.append(h.quote.slice(0, at), el('mark', { textContent: h.quote.slice(at, at + h.term.length) }), h.quote.slice(at + h.term.length));
  return p;
}

function item(r) {
  const body = el('div', {}, el('p', { className: 'name', textContent: r.title }));
  const meta = [r.vendor, r.sku && `SKU ${r.sku}`].filter(Boolean).join(', ');
  if (meta) body.append(el('p', { className: 'meta', textContent: meta }));
  for (const h of r.hits) {
    const facts = [className(h), h.un && !h.name.startsWith('UN') ? `UN${h.un}` : ''].filter(Boolean).join(', ');
    body.append(el('div', { className: 'hit' }, el('p', {}, el('strong', { textContent: h.name }), facts ? `. ${facts}` : ''), el('p', { textContent: h.why }), quote(h)));
  }
  if (r.level === 'none' && r.ignored.length) body.append(el('p', { className: 'meta', textContent: `Ignored: ${r.ignored.slice(0, 3).join('; ')}` }));
  if (!r.hits.length) return el('li', { className: 'plain' }, body);
  return el('li', {}, placard(r.hits.find((h) => h.cls)?.cls), body);
}

function drawList(from = 0) {
  const rows = scan.results.filter((r) => r.level === tab);
  if (!from) $('list').replaceChildren();
  $('list').append(...rows.slice(from, shown).map(item));
  $('tab-note').textContent = rows.length ? NOTE[tab] : 'No products here.';
  $('more').hidden = rows.length <= shown;
  $('more').textContent = `Show ${Math.min(PAGE, rows.length - shown)} more of ${rows.length - shown}`;
}

function drawTabs() {
  document.querySelector('.tabs').replaceChildren(...Object.keys(LABEL).filter((l) => scan.count[l]).map((l) => {
    const b = el('button', { type: 'button' }, el('b', { textContent: scan.count[l].toLocaleString('en-US') }), LABEL[l]);
    b.setAttribute('aria-pressed', String(l === tab));
    b.onclick = () => { tab = l; shown = PAGE; drawTabs(); drawList(); };
    return b;
  }));
}

async function start(read) {
  const mine = ++run;
  $('results').hidden = true;
  try {
    const { products, notes } = await read();
    const done = await scanAll(products, (n) => { if (mine === run) message(`Scanned ${n} of ${products.length} products...`); });
    if (mine !== run) return;
    scan = done;
    const lines = (done.failed ? [...notes, `${s(done.failed, 'product')} could not be scanned and ${done.failed === 1 ? 'is' : 'are'} listed under "Not enough text".`] : notes);
    message([]);
    // The first note only says what was read. Any other note is a warning.
    $('notes').replaceChildren(...lines.map((t, i) => el('p', { className: i ? 'note' : '', textContent: t })));
    tab = ['likely', 'check', 'unknown', 'none'].find((l) => scan.count[l]);
    shown = PAGE;
    const total = scan.results.length;
    $('headline').textContent = flagged() ? `${flagged().toLocaleString('en-US')} of ${s(total, 'product')} ${flagged() === 1 ? 'needs' : 'need'} a closer look` : `No matches in ${s(total, 'product')}`;
    $('summary').textContent = flagged()
      ? `${scan.count.likely.toLocaleString('en-US')} are likely regulated and ${scan.count.check.toLocaleString('en-US')} depend on the details.${scan.count.unknown ? ` ${s(scan.count.unknown, 'more product')} had too little text, so check by hand.` : ''}`
      : `This does not mean everything is safe to ship.${scan.count.unknown ? ` ${s(scan.count.unknown, 'product')} had too little text to judge.` : ''}`;
    $('email').hidden = !flagged();
    $('copied').textContent = '';
    $('email-text').hidden = true;
    drawTabs();
    drawList();
    $('results').hidden = false;
    $('headline').focus({ preventScroll: true });
    $('results').scrollIntoView({ block: 'start' });
  } catch (e) {
    if (mine !== run) return;
    if (!e.forUser) console.error(e);
    message(e.forUser ? e.message : 'This file could not be read. Export it again as CSV and retry.', true);
  }
}

const useFile = (f) => f && start(async () => {
  message(`Reading ${f.name}...`);
  if (f.size > MAX_BYTES) throw Object.assign(new Error('This file is larger than 60 MB. Split the export and retry.'), { forUser: true });
  return readFile(await f.arrayBuffer(), f.name);
});
$('file').onchange = (e) => { useFile(e.target.files[0]); e.target.value = ''; };
for (const t of ['dragover', 'dragleave', 'drop']) $('drop').addEventListener(t, (e) => { e.preventDefault(); $('drop').classList.toggle('over', t === 'dragover'); if (t === 'drop') useFile(e.dataTransfer.files[0]); });
// A file dropped beside the box must not open in the tab and wipe the page.
for (const t of ['dragover', 'drop']) addEventListener(t, (e) => e.preventDefault());
$('scan-titles').onclick = () => start(() => fromTitles($('titles').value));
$('sample').onclick = () => start(async () => { const r = await fetch('sample-store.csv?v=605f6627f4'); if (!r.ok) throw Object.assign(new Error('The sample could not be loaded. Check your connection and retry.'), { forUser: true }); return readFile(await r.arrayBuffer(), 'sample-store.csv'); });
$('more').onclick = () => { const from = shown; shown += PAGE; drawList(from); };
$('download').onclick = () => {
  const url = URL.createObjectURL(new Blob([toCsv(scan.results)], { type: 'text/csv;charset=utf-8' }));
  const a = el('a', { href: url, download: 'hazmat-report.csv' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};
$('email').onclick = async () => {
  const text = supplierEmail(scan.results);
  try { await navigator.clipboard.writeText(text); $('copied').textContent = 'Supplier email copied.'; } catch {
    $('email-text').value = text; $('email-text').hidden = false; $('email-text').select();
    $('copied').textContent = 'Your browser blocked copying. Copy the text below.';
  }
};
$('print').onclick = () => { const was = shown; shown = Infinity; drawList(); print(); shown = was; drawList(); };
for (const e of document.querySelectorAll('[data-class]')) e.append(placard(e.dataset.class));
$('disclaimer').textContent = DISCLAIMER;
$('version').textContent = DICTIONARY_VERSION;
$('engine').remove();
