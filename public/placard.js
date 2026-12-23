// Diamond hazard placards, drawn from the class number. The class is also written in text beside each one.
const NS = 'http://www.w3.org/2000/svg';
const FLAME = 'M51 15c3 9 14 14 14 26a15 15 0 0 1-30 0c0-6 3-10 6-14 1 4 3 6 5 6 2-6 1-12 5-18z';
const RED = '#d2232a';
const STYLE = {
  1: ['#f58220', '#000'], 2.1: [RED, '#fff', 'flame'], 2.2: ['#1c8a4b', '#fff', 'tank'], 3: [RED, '#fff', 'flame'], 4.1: ['#fff', '#000', 'flame', 'bars'], 4.2: ['#fff', '#000', 'flame', 'red-half'],
  5.1: ['#ffd21f', '#000', 'ring'], 6.1: ['#fff', '#000', 'cross'], 8: ['#fff', '#fff', 'drops', 'black-half'], 9: ['#fff', '#000', '', 'top-bars'],
};
export function placard(cls) {
  const make = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  const svg = make('svg', { viewBox: '0 0 100 100', class: 'placard', 'aria-hidden': 'true' });
  const [fill, ink, sign = '', back = ''] = STYLE[cls] ?? ['#fff', '#000'];
  svg.append(make('path', { d: 'M50 2 98 50 50 98 2 50z', fill, stroke: '#000', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
  if (back === 'bars') for (const x of [15, 29, 43, 57, 71, 85]) { const h = 43 - Math.abs(x - 50); svg.append(make('path', { d: `M${x} ${50 - h}V${50 + h}`, stroke: RED, 'stroke-width': 6 })); }
  if (back === 'top-bars') for (const x of [20, 32, 44, 56, 68, 80]) svg.append(make('path', { d: `M${x} ${8 + Math.abs(x - 50)}V48`, stroke: '#000', 'stroke-width': 5.5 }));
  if (back === 'red-half') svg.append(make('path', { d: 'M2 50h96L50 98z', fill: RED }));
  if (back === 'black-half') svg.append(make('path', { d: 'M2 50h96L50 98z', fill: '#000' }));
  svg.append(make('path', { d: 'M50 8 92 50 50 92 8 50z', fill: 'none', stroke: back === 'black-half' ? '#888' : ink, 'stroke-width': 1.5 }));
  if (sign === 'flame') svg.append(make('path', { d: FLAME, fill: ink }));
  if (sign === 'ring') svg.append(make('circle', { cx: 50, cy: 46, r: 9, fill: 'none', stroke: ink, 'stroke-width': 4 }), make('path', { d: 'M51 15c2 6 8 9 8 17a9 9 0 0 1-18 0c0-6 6-8 10-17z', fill: ink }));
  if (sign === 'tank') svg.append(make('path', { d: 'M30 34h34a6 6 0 0 1 0 12H30a4 4 0 0 1-4-4v-4a4 4 0 0 1 4-4zM70 37h6v6h-6z', fill: ink }));
  if (sign === 'cross') svg.append(make('path', { d: 'M36 26 64 50M64 26 36 50', stroke: ink, 'stroke-width': 7, 'stroke-linecap': 'round' }));
  if (sign === 'drops') svg.append(make('path', { d: 'M32 44h36M42 20v14M58 20v14', stroke: '#000', 'stroke-width': 5, 'stroke-linecap': 'round' }));
  const t = make('text', { x: 50, y: sign || back ? (String(cls).length > 1 ? 76 : 80) : 62, 'text-anchor': 'middle', 'font-size': sign || back ? (String(cls).length > 1 ? 17 : 22) : 36, 'font-weight': 800, fill: back === 'red-half' ? '#fff' : ink });
  if (back === 'bars') svg.append(make('rect', { x: 36, y: 61, width: 28, height: 23, fill: '#fff' }));
  t.textContent = cls ?? '?';
  svg.append(t);
  return svg;
}
