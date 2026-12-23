// Scans products and explains every flag. It never says a product is safe or approved.
import { DICTIONARY, ACCESSORY as ACC, SOFT_ACCESSORY as SOFT, SAFE_PHRASES, HOST, HOST_PARTS, COMPATIBLE, PEOPLE, SELF, TRUE_ACCESSORY, GOODS, BORROWED, NOT_IN_DESCRIPTION } from './dictionary.js?v=605f6627f4';

// unknown = no match, and too little text to judge
export const LEVELS = ['likely', 'check', 'unknown', 'none'];
export const stem = (w) => (w.length > 4 && w.endsWith('ies') ? `${w.slice(0, -3)}y` : /(ch|sh|x|ss)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
// seg = which phrase a word belongs to. Rules never reach across punctuation, so "acetone. Free shipping" is not "acetone-free".
function words(t) {
  let seg = 0;
  let sen = 0;
  let last = 0;
  return [...t.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => {
    const gap = t.slice(last, m.index);
    if (/[.!?;,:|•()[\]/\n>]|\s[-–—]+\s|—/.test(gap)) seg++;
    if (/[.!?;|•\n]/.test(gap)) sen++;
    last = m.index + m[0].length;
    return { seg, sen, w: stem(m[0].normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()), raw: m[0].toLowerCase(), from: m.index, to: last };
  });
}
const ACCESSORY = new Set([...ACC].map(stem));
const SOFT_ACCESSORY = new Set([...SOFT].map(stem));
const key = (t) => words(t).map((x) => x.w).join(' ');

const TERMS = new Map();
for (const e of DICTIONARY) for (const t of e.terms) {
  const k = key(t);
  const old = TERMS.get(k);
  if (!old || (old.e.level === 'check' && e.level === 'likely')) TERMS.set(k, { e, t });
}
for (const p of SAFE_PHRASES) TERMS.set(key(p), { e: null });
const LONGEST = Math.max(...[...TERMS.keys()].map((k) => k.split(' ').length));
const FIRST = new Set([...TERMS.keys()].map((k) => k.split(' ')[0]));
const NOT = new Map(DICTIONARY.map((e) => [e, new Set((e.not ?? []).map(stem))]));

export function plainText(html) {
  return String(html ?? '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/?(p|br|li|ul|ol|div|h\d|tr|td|table|section)\b[^>]*>/gi, ' | ').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&').replace(/&#39;|&rsquo;|&apos;/gi, "'").replace(/&quot;/gi, '"').replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .normalize('NFKC').replace(/[\u200B-\u200F\u2060\uFEFF\u00AD]/g, '').replace(/\s+/g, ' ').replace(/(\| ?)+/g, '| ').replace(/^[| ]+|[| ]+$/g, '');
}

const NEGATE = /^(no|non|without|zero|0|nor)$/;
const HOLDS = /^(contain|include|require|need|use|have)$/;
const JOIN = /^(with|and|plus|include|including|w|for|of|to|in)$/;
// "No Chip Nail Polish" is still nail polish, so "no" counts only right before the term.
function negated(ws, i, end, inTitle, text) {
  const at = (j) => (j >= 0 && ws[j].sen === ws[i].sen ? ws[j].raw : '');
  const prev = /^(added|harsh|any|lithium|drying|more|loose|internal)$/.test(at(i - 1)) ? i - 2 : i - 1;
  if (ws[prev]?.seg === ws[i].seg && NEGATE.test(at(prev))) return true;
  for (let j = Math.max(0, i - 4); j < i; j++) if (ws[j].seg === ws[i].seg && /^(not|t|never|cannot)$/.test(ws[j].raw) && ws.slice(j + 1, i).some((x) => HOLDS.test(x.w))) return true;
  if (!inTitle) {
    // "remove with acetone", "wipe with isopropyl alcohol", "avoid ethanol"
    for (let j = Math.max(0, i - 5); j < i; j++) if (ws[j].seg === ws[i].seg && /^(remove|removed|wipe|wiped|clean|cleaned|soak|avoid|avoiding|unlike|replace|replaces|against)$/.test(ws[j].raw)) return true;
    // "free from parabens, ethanol and dyes"
    for (let j = i - 1; j >= Math.max(0, i - 14) && ws[j].sen === ws[i].sen; j--) {
      if (/^(contain|include|with|has|made|feature|pressurized|but|propellant)$/.test(ws[j].w)) break;
      if ((ws[j].raw === 'free' && /^(of|from)$/.test(ws[j + 1].raw)) || ws[j].raw === 'without') return true;
    }
  }
  const after = ws.slice(end, end + 4).filter((x) => x.seg === ws[end - 1].seg).map((x) => x.raw).join(' ');
  // "Chlorine bleach & ammonia free"
  if (ws[end + 1] && /^[\s-]*free\b(?! (shipping|delivery|gift|sample))/i.test(text.slice(ws[end].to)) && /(&|\band\b|\bor\b)\s*$/i.test(text.slice(ws[end - 1].to, ws[end].from))) return true;
  if (/^(and|or)$/.test(ws[end]?.raw) && ws[end + 2]?.raw === 'free' && !/^(shipping|delivery|gift)$/.test(ws[end + 3]?.raw ?? '')) return true;
  return /^(free\b(?! (shipping|delivery|from|of|gift|sample|return|refill|case|bag|with|us|worldwide|uk))|resistant|resist|proof|(is |are )?not (included|required|needed)|sold separately|not incl)/.test(after);
}

const stated = (ws, i) => ws.slice(Math.max(0, i - 5), i).some((x) => x.sen === ws[i].sen && /^(contain|include|ingredient|propellant|pressurized|containing|including)$/.test(x.w));

// 'hard' = an accessory, ignore it. 'soft' = maybe an accessory, lower the flag.
function accessory(ws, i, end, term) {
  const seg = ws[i].seg;
  if (HOST.test(term) || COMPATIBLE.test(term)) {
    let people = false;
    for (let j = i - 1; j >= 0 && ws[j].seg === seg; j--) {
      if (ws[j].w === 'compatible') return 'hard';
      if (j < i - 7) continue;
      if (PEOPLE.test(ws[j].w)) people = true;
      if (!people && /^(for|fit|universal)$/.test(ws[j].w)) return 'hard';
    }
  }
  if (HOST.test(term)) {
    // "128GB", "unlocked" and "refurbished" describe a real device, so only words like "case" count then.
    const real = ws.some((x) => /^(\d+(gb|tb)|unlocked|refurbished|renewed|ssd|console)$/.test(x.raw));
    for (const [from, step] of [[end, 1], [i - 1, -1]]) for (let j = from; ws[j] && !(JOIN.test(ws[j].w) && !(step < 0 && ws[j].w === 'for')); j += step) {
      const near = Math.abs(j - i) <= 6 && ws[j].seg === seg;
      if (TRUE_ACCESSORY.has(ws[j].w) || (!real && near && (HOST_PARTS.test(ws[j].w) || GOODS.has(ws[j].w)))) return 'hard';
    }
  }
  const own = SELF.test(term);
  if (ws[end]?.seg === seg && ACCESSORY.has(ws[end].w)) return SOFT_ACCESSORY.has(ws[end].w) || (own && !TRUE_ACCESSORY.has(ws[end].w)) ? 'soft' : 'hard';
  for (let j = end; ws[j]?.seg === seg && !JOIN.test(ws[j].w); j++) if (GOODS.has(ws[j].w)) return own ? 'soft' : 'hard';
  // "Case for iPhone 15", "Replacement filter for robot vacuum"
  for (let j = i - 1; j >= Math.max(0, i - 4) && ws[j].seg === seg; j--) if (/^(for|fit)$/.test(ws[j].w)) return ws.slice(Math.max(0, j - 4), j).some((x) => ACCESSORY.has(x.w)) ? 'hard' : '';
  return '';
}

function scanField(text, where, hits, ignored, about) {
  const ws = words(text);
  const used = new Uint8Array(ws.length);
  const inTitle = where !== 'description';
  const quote = (a, b) => { const x = Math.max(0, ws[a].from - 35); const y = Math.min(text.length, ws[b].to + 35); return `${x ? '…' : ''}${text.slice(x, y)}${y < text.length ? '…' : ''}`; };
  const add = (e, term, a, b, level) => {
    const old = hits.find((h) => h.name === e.name);
    if (!old) hits.push({ name: e.name, cls: e.cls ?? null, un: e.un ?? null, why: e.why, level, where, term, quote: quote(a, b) });
    else if (level === 'likely') old.level = 'likely';
  };
  for (const m of text.matchAll(/\bUN[\s-]?(\d{4})\b(?!\s*(agenda|sustainab|sdg|goal|climate|global))/gi)) if (/^UN/.test(m[0]) && !hits.some((h) => h.un === m[1] && h.name.startsWith('UN'))) hits.push({ name: `UN${m[1]} written in the ${where}`, cls: null, un: m[1], why: 'A UN number means the product is already classified. Follow the SDS.', level: 'likely', where, term: m[0], quote: text.slice(Math.max(0, m.index - 35), m.index + 42) });
  for (const m of text.matchAll(/\b\d{2,6}\s?mAh\b|\b\d[\d.]{0,6}\s?Wh\b|\b\d[\d.]{0,6}\s?watt[- ]hours?\b/gi)) {
    const level = about.nimh ? 'check' : 'likely';
    const known = hits.find((h) => h.cls === '9');
    if (known) { if (!about.nimh) known.level = 'likely'; } else hits.push({ name: 'Battery capacity stated', cls: about.nimh ? null : '9', un: null, why: 'What battery is inside, and what is its watt-hour rating?', level, where, term: m[0], quote: text.slice(Math.max(0, m.index - 35), m.index + 42) });
  }
  if (!inTitle && !about.noAlcohol) {
    const m = /\b([1-9]\d?(?:\.\d+)?) ?% (?:\w+ ){0,2}alcohol\b|\balcohol (?:content|by volume)\b[^.]{0,20}?\d+ ?%/i.exec(text);
    if (m) hits.push({ name: 'Alcohol percentage stated', cls: '3', un: null, why: 'Over 24% alcohol is usually regulated. Get the SDS.', level: 'check', where, term: m[0], quote: text.slice(Math.max(0, m.index - 35), m.index + m[0].length + 35) });
  }
  for (let i = 0; i < ws.length; i++) {
    if (!FIRST.has(ws[i].w) || used[i]) continue;
    for (let n = Math.min(LONGEST, ws.length - i); n > 0; n--) {
      if (ws[i + n - 1].seg !== ws[i].seg) continue;
      const k = ws.slice(i, i + n).map((x) => x.w).join(' ');
      const f = TERMS.get(k);
      if (!f) continue;
      const end = i + n;
      if (!f.e) { used.fill(1, i, end); break; }
      // "match" is not "matches"
      if (f.t.split(' ').length === 1 && f.t === 'matches' && ws[i].raw !== 'matches') break;
      if (!inTitle && (f.e.titleOnly || (NOT_IN_DESCRIPTION.has(f.t) && !(stated(ws, i) && !(f.e.cls === '8' && about.words.includes('soap')))))) break;
      used.fill(1, i, end);
      if (ws[end]?.seg === ws[i].seg && NOT.get(f.e).has(ws[end].w)) { ignored.push(`"${text.slice(ws[i].from, ws[end].to)}"`); break; }
      if (negated(ws, i, end, inTitle, text)) { ignored.push(`"${quote(i, end - 1)}"`); break; }
      const spirits = f.e.un === '3065';
      if (spirits && (where === 'tags' || about.words.some((w) => BORROWED.has(w)) || ws[i - 1]?.raw === 'in' || about.noAlcohol)) { ignored.push(`"${text.slice(ws[i].from, ws[end - 1].to)}" looks like a color, scent or flavor name`); break; }
      if (about.noAlcohol && f.e.name === 'Contains alcohol') { ignored.push(`"${text.slice(ws[i].from, ws[end - 1].to)}", described as alcohol-free`); break; }
      const context = f.e.un === '2037' && about.appliance ? 'a gas appliance' : f.e.un === '1057' && about.carPlug ? 'a car power plug' : /1266/.test(f.e.un) && about.emptyBottle || f.e.name === 'Essential oil' && about.emptyBottle ? 'an empty bottle' : f.e.name === 'Fireworks' && /\b(for|from|against|during)\b/i.test(text.slice(Math.max(0, ws[i].from - 60), ws[i].from)) ? 'something else' : '';
      if (inTitle && context) { ignored.push(`"${text.slice(ws[i].from, ws[end - 1].to)}" looks like part of the name of ${context}`); break; }
      const extra = !inTitle || f.e.always ? '' : where === 'title' && ((about.typeAccessory && (HOST.test(f.t) || COMPATIBLE.test(f.t) || f.e.un === '1266')) || (about.typeBox && f.e.cls === '1')) ? (SELF.test(f.t) ? 'soft' : 'hard') : where !== 'title' && (HOST.test(f.t) || about.goods) && about.accessory ? 'hard' : accessory(ws, i, end, f.t);
      if (extra === 'hard') { ignored.push(`"${text.slice(ws[i].from, (ws[end] ?? ws[end - 1]).to)}" looks like an accessory`); break; }
      const empty = inTitle && ws.some((x) => x.raw === 'empty');
      add(f.e, text.slice(ws[i].from, ws[end - 1].to), i, end - 1, !inTitle || where === 'tags' || empty || extra === 'soft' || (about.noAlcohol && /1266|1987/.test(f.e.un)) || (about.waterBased && f.e.un === '1263') ? 'check' : f.e.level);
      break;
    }
    // Skip the words already covered.
    while (used[i + 1]) i++;
  }
}

// Broad categories say little about the item, so a title alone is still too little to judge.
const BROAD = /beaut|cosmetic|make ?up|health|personal care|skin|hair|nail|wellness|household|clean|auto|garden|hardware|tool|electronic|gadget|hobb|craft|outdoor|camp|smok|general|misc|uncategori|default|^new|gift|home|other/i;

export function scanProduct(p) {
  const hits = [];
  const ignored = [];
  const title = plainText(p.title);
  // "Cameras & Optics > Camera Straps": only the last step describes the item.
  const type = String(p.type ?? '').split(',').map((t) => plainText(t.split(/>|&gt;/).pop())).filter(Boolean);
  const description = plainText(p.description);
  const all = `${title} ${p.tags ?? ''} ${description}`;
  const about = { words: words(`${title} | ${type.join(' | ')}`).map((x) => x.w), nimh: /\bni-?mh\b|\balkaline\b/i.test(all), noAlcohol: /\balcohol[- ]free\b(?! (shipping|gift))|\bnon[- ]?alcoholic\b|\bzero[- ]proof\b/i.test(all), waterBased: /\bwater[- ]based\b/i.test(all) };
  about.appliance = about.words.some((w) => /^(grill|stove|heater|griddle|coffeemaker|smoker|burner|fryer|lantern|adapter|hose|regulator|firepit|oven)$/.test(w)) && !/\b(cylinder|canister|tank|cartridge|refill|fuel)s?\b/i.test(title);
  about.carPlug = /\b(plug|socket|adapter|splitter|12 ?v|24 ?v|usb car)\b/i.test(title);
  about.emptyBottle = /\bempty\b/i.test(title) && /\b(bottle|vial|atomizer|jar)s?\b/i.test(title);
  about.accessory = about.words.some((w) => ACCESSORY.has(w) || GOODS.has(w));
  about.goods = about.words.some((w) => GOODS.has(w));
  // A category such as "Phone Cases" or "Vanity Trays" says the item is an accessory.
  const kinds = type.map((t) => words(t).pop()?.w).filter(Boolean);
  about.typeAccessory = kinds.length > 0 && kinds.every((w) => (ACCESSORY.has(w) && !SOFT_ACCESSORY.has(w)) || HOST_PARTS.test(w) || w === 'station');
  about.typeBox = kinds.some((w) => /^(box|case|crate|can)$/.test(w));
  scanField(title, 'title', hits, ignored, about);
  for (const t of type) scanField(t, 'type', hits, ignored, about);
  for (const [name, v] of [['options', p.options], ['tags', p.tags]]) if (v) for (const part of plainText(v).split(',')) scanField(part, name, hits, ignored, about);
  if (description) scanField(description, 'description', hits, ignored, about);
  const thin = words(description).length < 4 && (!type.length || type.every((t) => BROAD.test(t)));
  const level = hits.some((h) => h.level === 'likely') ? 'likely' : hits.length ? 'check' : thin ? 'unknown' : 'none';
  // "Type not stated" adds nothing once the type is known.
  for (let i = hits.length - 1; i >= 0; i--) if (/type not stated/.test(hits[i].name) && hits.some((h) => h !== hits[i] && h.cls === hits[i].cls && !/not stated|capacity/.test(h.name))) hits.splice(i, 1);
  hits.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
  return { id: p.id ?? '', sku: p.sku ?? '', title: title || '(no title)', vendor: p.vendor ?? '', level, hits, ignored: [...new Set(ignored)] };
}

export async function scanAll(products, onProgress) {
  const results = [];
  let failed = 0;
  for (let i = 0; i < products.length; i++) {
    // One strange product must not stop the whole catalog.
    try { results.push(scanProduct(products[i])); } catch (e) {
      failed++;
      results.push({ id: products[i]?.id ?? '', sku: products[i]?.sku ?? '', vendor: products[i]?.vendor ?? '', title: typeof products[i]?.title === 'string' ? products[i].title : '(no title)', level: 'unknown', hits: [], ignored: [] });
    }
    if (i % 200 === 199) { onProgress?.(i + 1); await new Promise((r) => setTimeout(r)); }
  }
  const count = Object.fromEntries(LEVELS.map((l) => [l, results.filter((r) => r.level === l).length]));
  return { results, count, failed };
}
