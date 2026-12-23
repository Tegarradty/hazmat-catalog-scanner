import { CLASSES } from './dictionary.js?v=605f6627f4';

export const LABEL = { likely: 'Likely regulated', check: 'Needs a check', unknown: 'Not enough text', none: 'No match' };
export const DISCLAIMER = 'This is a screening aid, not a hazmat classification. "No match" does not mean a product is safe to ship. The supplier\'s Safety Data Sheet (Section 14) and your carrier decide.';

// A leading = + - @ would run as a formula in Excel, so it gets a quote in front.
const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
export const className = (h) => (h.cls ? `Class ${h.cls} (${CLASSES[h.cls]})` : '');

export function toCsv(results) {
  const rows = [['Result', 'Title', 'Vendor', 'Handle', 'SKU', 'Why it was flagged', 'Possible class', 'Possible UN number', 'Found in', 'Text found', 'What to check']];
  for (const r of results) {
    const h = r.hits;
    const join = (f) => [...new Set(h.map(f).filter(Boolean))].join(' | ');
    rows.push([LABEL[r.level], r.title, r.vendor, r.id, r.sku, join((x) => x.name), join(className), join((x) => x.un && `UN${x.un}`), join((x) => x.where), join((x) => x.term),
      h.length ? join((x) => x.why) : r.level === 'unknown' ? 'There was too little text to judge. Check it by hand.' : '']);
  }
  rows.push([], [DISCLAIMER]);
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export function supplierEmail(results) {
  const list = results.filter((r) => r.level === 'likely' || r.level === 'check');
  // Grouped by vendor, so the part for each supplier can be copied on its own.
  const vendors = [...new Set(list.map((r) => r.vendor))].sort();
  const line = (r) => `- ${r.title}${r.sku ? ` (SKU ${r.sku})` : ''}`;
  return `Subject: Safety Data Sheets needed for shipping

Hello,

We are reviewing which of our products are regulated for transport. Please send the current Safety Data Sheet (SDS) for the items below, including Section 14 (Transport information).

${vendors.length > 1 ? vendors.map((v) => `${v || 'Vendor not stated'}:\n${list.filter((r) => r.vendor === v).map(line).join('\n')}`).join('\n\n') : list.map(line).join('\n')}

For anything with a battery, please also send the battery type, the watt-hour rating and the UN 38.3 test summary.

If an item is not regulated, a short written confirmation is enough.

Thank you`;
}
