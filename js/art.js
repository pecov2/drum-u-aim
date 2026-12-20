// Little tile pictures for the song and lesson cards. All drawn here, in a 64×64 box.
import { LANES, KICK } from './chart.js?v=15';

const W = '#fff';
const Y = '#ffd23f';
const ink = 'rgba(36,34,44,.22)';

const star = (cx, cy, r, f = W) => {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.45 : r;
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}`;
  }
  return `<path d="${d}Z" fill="${f}" stroke-linejoin="round"/>`;
};

const MOTIF = {
  twinkle: () => star(32, 33, 20) + star(50, 14, 6, Y) + star(13, 50, 4.5, Y),
  largo: () => `<circle cx="34" cy="30" r="17" fill="${Y}"/><path d="M6 50h52v8H6z" fill="${W}" opacity=".95"/><path d="M14 50V38l9-7 9 7v12z" fill="${W}"/><rect x="20" y="42" width="6" height="8" rx="1.5" fill="${ink}"/>`,
  camptown: () => `<path d="M18 14c0 22 6 36 14 36s14-14 14-36" fill="none" stroke="${W}" stroke-width="9" stroke-linecap="round"/><circle cx="18" cy="24" r="2.2" fill="${ink}"/><circle cx="46" cy="24" r="2.2" fill="${ink}"/><circle cx="21" cy="36" r="2.2" fill="${ink}"/><circle cx="43" cy="36" r="2.2" fill="${ink}"/>`,
  'ode-to-joy': () => `<g stroke="${Y}" stroke-width="5" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return `<path d="M${(32 + Math.cos(r) * 19).toFixed(1)} ${(32 + Math.sin(r) * 19).toFixed(1)}L${(32 + Math.cos(r) * 26).toFixed(1)} ${(32 + Math.sin(r) * 26).toFixed(1)}"/>`; }).join('')}</g><circle cx="32" cy="32" r="13" fill="${W}"/>`,
  'jingle-bells': () => `<path d="M32 12c-10 0-15 8-15 18v8l-5 8h40l-5-8v-8c0-10-5-18-15-18z" fill="${Y}"/><circle cx="32" cy="50" r="5" fill="${W}"/><circle cx="32" cy="11" r="3.5" fill="${W}"/><path d="M20 32h24" stroke="${W}" stroke-width="3" stroke-linecap="round"/>`,
  saints: () => `<path d="M24 46V18l22-6v28" fill="none" stroke="${W}" stroke-width="5" stroke-linejoin="round"/><ellipse cx="18" cy="46" rx="8" ry="6" fill="${W}"/><ellipse cx="40" cy="40" rx="8" ry="6" fill="${Y}"/>`,
  canon: () => `<path d="M32 32m0-3a3 3 0 1 1-3 3a7 7 0 0 1 7-7a11 11 0 0 1 11 11a15 15 0 0 1-15 15a19 19 0 0 1-19-19" fill="none" stroke="${W}" stroke-width="5" stroke-linecap="round"/><circle cx="13" cy="32" r="4" fill="${Y}"/>`,
  entertainer: () => `<rect x="8" y="16" width="48" height="32" rx="5" fill="${W}"/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${16 + i * 8} 16v32" stroke="${ink}" stroke-width="1.5"/>`).join('')}${[0, 1, 3, 4].map((i) => `<rect x="${17 + i * 8}" y="16" width="5" height="18" rx="1.5" fill="#2a2733"/>`).join('')}`,
  cancan: () => `<path d="M6 40l9-10 8 10 9-10 9 10 8-10 9 10v10H6z" fill="${W}"/><circle cx="18" cy="16" r="4" fill="${Y}"/><circle cx="46" cy="14" r="3" fill="${W}"/><circle cx="33" cy="20" r="2.5" fill="${Y}"/>`,
  'neon-run': () => `<path d="M36 6L14 36h14l-4 22 24-32H34z" fill="${Y}" stroke="${W}" stroke-width="3" stroke-linejoin="round"/>`,
  'city-lights': () => `<rect x="8" y="26" width="14" height="30" rx="2" fill="${W}"/><rect x="25" y="14" width="14" height="42" rx="2" fill="${W}"/><rect x="42" y="32" width="14" height="24" rx="2" fill="${W}"/>${[[12, 31], [16, 38], [29, 19], [33, 26], [29, 33], [46, 37], [50, 44]].map(([x, y]) => `<rect x="${x}" y="${y}" width="3.5" height="3.5" rx="1" fill="${Y}"/>`).join('')}`,
  'sunday-drive': () => `<circle cx="32" cy="32" r="20" fill="none" stroke="${W}" stroke-width="7"/><circle cx="32" cy="32" r="6" fill="${Y}"/><g stroke="${W}" stroke-width="4" stroke-linecap="round"><path d="M32 26V14"/><path d="M37 35l10 6"/><path d="M27 35l-10 6"/></g>`,
  'midnight-shuffle': () => `<path d="M40 10a22 22 0 1 0 14 34a18 18 0 1 1-14-34z" fill="${W}"/>${star(46, 20, 5, Y)}${star(52, 34, 3.5, Y)}`,
  'ghost-funk': () => `<path d="M14 52V30a18 18 0 0 1 36 0v22l-6-5-6 5-6-5-6 5-6-5z" fill="${W}"/><circle cx="26" cy="30" r="3.2" fill="#2a2733"/><circle cx="38" cy="30" r="3.2" fill="#2a2733"/><ellipse cx="32" cy="39" rx="3" ry="2.2" fill="${Y}"/>`,
  overdrive: () => `<path d="M32 6c4 10 16 14 16 30a16 16 0 0 1-32 0c0-8 4-12 6-16 2 6 4 8 6 8 0-8 0-14 4-22z" fill="${Y}" stroke="${W}" stroke-width="3" stroke-linejoin="round"/><path d="M32 30c3 5 8 7 8 13a8 8 0 0 1-16 0c0-4 2-6 4-9 1 3 2 4 3 4 0-3 0-5 1-8z" fill="${W}"/>`,
  hanabi: () => `<g stroke-linecap="round" stroke-width="3.5">${Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; const c = i % 2 ? Y : W; return `<path d="M${(32 + Math.cos(a) * 8).toFixed(1)} ${(30 + Math.sin(a) * 8).toFixed(1)}L${(32 + Math.cos(a) * 22).toFixed(1)} ${(30 + Math.sin(a) * 22).toFixed(1)}" stroke="${c}"/>`; }).join('')}</g><circle cx="32" cy="30" r="4" fill="${W}"/>`,
};

const svg = (body) => `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;

// A song gets its own picture; anything without one gets a note.
export function songArt(song) {
  const m = MOTIF[song.id];
  return svg(m ? m() : `<path d="M26 46V18l20-6v28" fill="none" stroke="${W}" stroke-width="5"/><ellipse cx="20" cy="46" rx="8" ry="6" fill="${W}"/><ellipse cx="40" cy="40" rx="8" ry="6" fill="${Y}"/>`);
}

// A lesson shows its own first bar as three rows of dots: cymbals, snare and toms, kick.
export function lessonArt(chart) {
  const b0 = chart.bars[0]?.t ?? 0; const b1 = chart.bars[1]?.t ?? (b0 + chart.beat * 4); const len = b1 - b0;
  const rowOf = (lane) => (lane === 'kick' ? 2 : ['cr', 'hh', 'rd'].includes(lane) ? 0 : 1);
  const colorOf = (lane) => (lane === 'kick' ? KICK.color : (LANES.find((l) => l.id === lane) || {}).color || W);
  let dots = '';
  const seen = new Set();
  for (const n of chart.notes) {
    if (!n.lane || n.t < b0 - 1e-4) continue; if (n.t >= b1 - 1e-4) break;
    const row = rowOf(n.lane); const x = 9 + ((n.t - b0) / len) * 50; const key = `${row}:${x.toFixed(1)}`;
    if (seen.has(key)) continue; seen.add(key);
    const y = 17 + row * 15; const r = n.vel < 0.5 ? 2.6 : 4;
    dots += `<circle cx="${x.toFixed(1)}" cy="${y}" r="${r}" fill="${W}"/><circle cx="${x.toFixed(1)}" cy="${y}" r="${(r - 1.3).toFixed(1)}" fill="${colorOf(n.lane)}"/>`;
  }
  const grid = [0, 1, 2].map((r) => `<path d="M7 ${17 + r * 15}H59" stroke="rgba(255,255,255,.45)" stroke-width="1.5" stroke-dasharray="1 5" stroke-linecap="round"/>`).join('')
    + [0, 1, 2, 3].map((i) => `<path d="M${(9 + i * 12.5).toFixed(1)} 9V55" stroke="rgba(255,255,255,.22)" stroke-width="1"/>`).join('');
  return svg(grid + dots);
}
