// Little tile pictures for the song and lesson cards. All drawn here, in a 64×64 box.
import { LANES, KICK } from './chart.js?v=17';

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
  'london-bridge': () => `<path d="M4 44h56" stroke="${W}" stroke-width="5" stroke-linecap="round"/><path d="M8 44V30h48v14" fill="none" stroke="${W}" stroke-width="5"/><path d="M14 44a18 14 0 0 1 36 0" fill="none" stroke="${Y}" stroke-width="5"/><rect x="12" y="14" width="10" height="16" rx="2" fill="${W}"/><rect x="42" y="14" width="10" height="16" rx="2" fill="${W}"/><path d="M12 14l5-6 5 6M42 14l5-6 5 6" fill="${Y}"/>`,
  mary: () => `<ellipse cx="32" cy="36" rx="18" ry="13" fill="${W}"/>${[[18, 28], [28, 24], [40, 25], [47, 32], [44, 44], [30, 47], [18, 42]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="${W}"/>`).join('')}<ellipse cx="14" cy="34" rx="6" ry="7" fill="#2a2733"/><circle cx="12" cy="33" r="1.4" fill="${W}"/><path d="M24 49v7M40 49v7" stroke="#2a2733" stroke-width="3.5" stroke-linecap="round"/>`,
  'old-macdonald': () => `<path d="M10 30l22-16 22 16v24H10z" fill="${W}"/><path d="M6 32l26-20 26 20" fill="none" stroke="${Y}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><rect x="25" y="36" width="14" height="18" fill="${ink}"/><path d="M25 36l14 18M39 36L25 54" stroke="${W}" stroke-width="2"/>`,
  'grandfather-clock': () => `<rect x="20" y="6" width="24" height="52" rx="6" fill="${W}"/><circle cx="32" cy="20" r="9" fill="${Y}"/><path d="M32 20v-6M32 20l4 3" stroke="#2a2733" stroke-width="2" stroke-linecap="round"/><path d="M32 32v14" stroke="${ink}" stroke-width="2"/><circle cx="32" cy="47" r="4" fill="${Y}"/>`,
  sakura: () => `<g transform="translate(32 32)">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-13" rx="8" ry="12" fill="${W}" transform="rotate(${a})"/>`).join('')}<circle r="5" fill="${Y}"/></g>`,
  'yankee-doodle': () => `<path d="M10 14l18 8v34" fill="none" stroke="${W}" stroke-width="3"/><path d="M28 22h26l-6 9 6 9H28z" fill="${W}"/><path d="M28 22h26l-6 9 6 9H28z" fill="none"/><circle cx="16" cy="46" r="8" fill="${Y}"/><path d="M8 56h48" stroke="${W}" stroke-width="4" stroke-linecap="round"/>`,
  'oh-susanna': () => `<circle cx="22" cy="40" r="14" fill="${W}"/><circle cx="22" cy="40" r="7" fill="${Y}"/><path d="M30 30L52 8" stroke="${W}" stroke-width="6" stroke-linecap="round"/><path d="M48 8h8v8" fill="none" stroke="${W}" stroke-width="4"/><path d="M26 36l20-20" stroke="${ink}" stroke-width="1.5"/>`,
  cucaracha: () => `<path d="M12 40c0-14 9-24 20-24s20 10 20 24z" fill="${Y}"/><ellipse cx="32" cy="42" rx="26" ry="7" fill="${W}"/><path d="M20 30h24" stroke="${W}" stroke-width="3" stroke-dasharray="3 4" stroke-linecap="round"/>`,
  'eine-kleine': () => `<path d="M40 8a20 20 0 1 0 16 30a16 16 0 1 1-16-30z" fill="${Y}"/><path d="M14 50V26l16-4v24" fill="none" stroke="${W}" stroke-width="4"/><ellipse cx="10" cy="50" rx="5.5" ry="4.5" fill="${W}"/><ellipse cx="26" cy="46" rx="5.5" ry="4.5" fill="${W}"/>`,
  spring: () => `<path d="M32 58V30" stroke="${W}" stroke-width="4" stroke-linecap="round"/><path d="M32 40c-10 0-16-6-16-14 10 0 16 6 16 14zM32 34c8 0 14-5 14-12-8 0-14 5-14 12z" fill="${W}"/><circle cx="46" cy="14" r="7" fill="${Y}"/><circle cx="16" cy="12" r="3" fill="${Y}"/>`,
  habanera: () => `<path d="M32 54c-4-10-20-12-20-26a10 10 0 0 1 20-4 10 10 0 0 1 20 4c0 14-16 16-20 26z" fill="${W}"/><path d="M32 24c6-8 14-14 22-14-4 6-10 10-16 12" fill="${Y}"/>`,
  fate: () => `<g fill="${W}">${[0, 1, 2].map((i) => `<rect x="${8 + i * 11}" y="20" width="7" height="24" rx="3"/>`).join('')}<rect x="42" y="10" width="12" height="44" rx="4" fill="${Y}"/></g>`,
  'mountain-king': () => `<path d="M4 54l18-30 10 14 10-22 18 38z" fill="${W}"/><path d="M42 16l5 10h-10z" fill="${Y}"/><path d="M18 54l4-8 4 8z" fill="${ink}"/><circle cx="14" cy="14" r="5" fill="${Y}"/>`,
  'william-tell': () => `<circle cx="32" cy="36" r="17" fill="${W}"/><path d="M32 19c0-6 4-10 9-11" stroke="${W}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M34 14c6-4 12-2 14 2-6 2-10 1-14-2z" fill="${Y}"/><path d="M4 34h22" stroke="${Y}" stroke-width="3" stroke-linecap="round"/><path d="M26 34l-6-4M26 34l-6 4" stroke="${Y}" stroke-width="3" stroke-linecap="round"/>`,
  'sunrise-steps': () => `<path d="M8 46a24 24 0 0 1 48 0z" fill="${Y}"/><path d="M4 50h56" stroke="${W}" stroke-width="5" stroke-linecap="round"/><g stroke="${W}" stroke-width="4" stroke-linecap="round"><path d="M32 8v8"/><path d="M12 18l5 5"/><path d="M52 18l-5 5"/></g>`,
  'island-breeze': () => `<path d="M30 58c0-14 2-26 8-36" stroke="${W}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M38 22c-6-8-18-8-24-2 8-2 16 0 24 2zM38 22c2-9 12-14 20-12-7 3-14 7-20 12zM38 22c8-2 16 4 18 12-6-5-12-9-18-12z" fill="${W}"/><circle cx="40" cy="26" r="3.5" fill="${Y}"/><path d="M4 56c8-4 16-4 24 0s16 4 24 0" stroke="${Y}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
  'night-cypher': () => `<rect x="18" y="8" width="16" height="26" rx="8" fill="${W}"/><path d="M14 28a12 12 0 0 0 24 0" fill="none" stroke="${W}" stroke-width="4" stroke-linecap="round"/><path d="M26 40v14M18 56h16" stroke="${W}" stroke-width="4" stroke-linecap="round"/><path d="M44 18c4 4 4 12 0 16M50 12c7 7 7 21 0 28" stroke="${Y}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
  'starlight-drop': () => `${star(32, 28, 18, Y)}<path d="M32 46v12" stroke="${W}" stroke-width="4" stroke-linecap="round"/><path d="M24 52l8 8 8-8" fill="none" stroke="${W}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${star(12, 14, 4)}${star(52, 48, 4)}`,
  'swing-cafe': () => `<path d="M12 26h32v10a16 16 0 0 1-32 0z" fill="${W}"/><path d="M44 30h4a6 6 0 0 1 0 12h-6" fill="none" stroke="${W}" stroke-width="4"/><path d="M20 20c0-4 4-4 4-8M30 20c0-4 4-4 4-8" stroke="${Y}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M8 56h40" stroke="${W}" stroke-width="4" stroke-linecap="round"/>`,
  'bossa-luz': () => `<path d="M22 52c10-12 6-30 14-40 4 8 0 14 6 20 4-4 8-4 12-2-8 6-10 14-16 22z" fill="${W}"/><circle cx="20" cy="18" r="9" fill="${Y}"/><path d="M8 56h48" stroke="${W}" stroke-width="3" stroke-linecap="round" stroke-dasharray="6 5"/>`,
  'rail-runner': () => `<rect x="10" y="18" width="34" height="24" rx="5" fill="${W}"/><rect x="44" y="26" width="12" height="16" rx="3" fill="${W}"/><rect x="16" y="23" width="8" height="8" rx="2" fill="${Y}"/><rect x="28" y="23" width="8" height="8" rx="2" fill="${Y}"/><circle cx="20" cy="46" r="5" fill="#2a2733"/><circle cx="40" cy="46" r="5" fill="#2a2733"/><path d="M4 54h56" stroke="${W}" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="14" r="5" fill="${W}" opacity=".7"/>`,
  'iron-storm': () => `<path d="M14 30a14 12 0 0 1 26-6 10 10 0 0 1 12 14H14a8 8 0 0 1 0-8z" fill="${W}"/><path d="M30 40l-8 12h8l-4 10 12-16h-8l4-6z" fill="${Y}" stroke="${W}" stroke-width="1.5" stroke-linejoin="round"/>`,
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
