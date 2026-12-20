// Turns songs (built-in or imported) into a flat, time-sorted chart.
import { PATTERNS } from './songs.js?v=17';

export const ROW_INST = { hh: 'hhc', ho: 'hho', hp: 'hhp', sn: 'snare', rm: 'rim', t1: 'tom1', t2: 'tom2', t3: 'tom3', cr: 'crash', rd: 'ride', rb: 'bell', bd: 'kick' };

// Lanes on the highway, drummer's view left to right. Kick is the bar across all lanes.
export const LANES = [
  { id: 'cr', name: 'クラッシュ', short: 'CR', inst: ['crash'], color: '#ffb81c' },
  { id: 'hh', name: 'ハイハット', short: 'HH', inst: ['hhc', 'hho'], color: '#14bfae' },
  { id: 'sn', name: 'スネア', short: 'SN', inst: ['snare', 'rim'], color: '#ff4f5e' },
  { id: 't1', name: 'ハイタム', short: 'T1', inst: ['tom1'], color: '#3d8bff' },
  { id: 't2', name: 'ロータム', short: 'T2', inst: ['tom2'], color: '#7b61ff' },
  { id: 't3', name: 'フロアタム', short: 'FT', inst: ['tom3'], color: '#c04dff' },
  { id: 'rd', name: 'ライド', short: 'RD', inst: ['ride', 'bell'], color: '#ff8a1f' },
];
export const KICK = { id: 'kick', name: 'キック', short: 'BD', inst: ['kick'], color: '#ff6a2b' };
export const LANE_OF = {};
for (const l of [...LANES, KICK]) for (const i of l.inst) LANE_OF[i] = l.id;
// "Easy judging": any cymbal counts for any cymbal lane, any tom for any tom lane.
export const GROUP = { cr: 'cym', hh: 'cym', rd: 'cym', t1: 'tom', t2: 'tom', t3: 'tom', sn: 'sn', kick: 'kick' };

const VEL = { x: 0.8, X: 1.0, o: 0.32 };

const NOTE_NAMES = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
export function chordInfo(name) {
  const m = /^([A-G][#b]?)(.*)$/.exec(name.trim());
  const pc = NOTE_NAMES[m[1]]; const q = m[2];
  let iv = [0, 4, 7];
  if (/^m(?!aj)/.test(q)) iv = [0, 3, 7];
  if (/sus4/.test(q)) iv = [0, 5, 7];
  if (/dim/.test(q)) iv = [0, 3, 6];
  if (/maj7/.test(q)) iv = iv.concat(11); else if (/7|9/.test(q)) iv = iv.concat(10);
  if (/9/.test(q)) iv = iv.concat(14);
  const tones = iv.map((i) => { let n = 60 + pc + i; while (n > 72) n -= 12; while (n < 57) n += 12; return n; }).sort((a, b) => a - b);
  let root = 36 + pc; if (root > 43) root -= 12;
  return { root, tones, third: iv[1], fifth: 7 };
}

export function buildSong(song) {
  const beat = 60 / song.bpm, bar = beat * 4;
  const notes = [], backing = [], bars = [];
  let t = 0, barIdx = 0;
  for (const sec of song.arr) {
    const chords = sec.ch.split(/\s+/);
    const mel = sec.mel ? sec.mel.split('|') : null;
    for (let i = 0; i < sec.n; i++) {
      const isFill = sec.fill && i === sec.n - 1 && sec.n > 1;
      const pat = PATTERNS[isFill ? sec.fill : sec.p];
      const rows = Object.entries(pat);
      const steps = rows[0][1].length;
      for (const [row, cells] of rows) if (cells.length !== steps) throw new Error(`pattern ${isFill ? sec.fill : sec.p}.${row} length ${cells.length} != ${steps}`);
      const stepDur = bar / steps;
      const crashHere = sec.crash && i === 0 && (barIdx > 0 || sec.crash === 'loop'); // 'loop': the lesson's own first bar, which follows the fill each time round
      for (const [row, cells] of rows) {
        for (let s = 0; s < steps; s++) {
          const c = cells[s]; if (!VEL[c]) continue;
          if (crashHere && s === 0 && (row === 'hh' || row === 'ho' || row === 'rd' || row === 'rb')) continue;
          const inst = ROW_INST[row];
          notes.push({ t: t + s * stepDur, inst, lane: LANE_OF[inst] || null, vel: VEL[c], bar: barIdx });
        }
      }
      if (crashHere && !rows.some(([r, c]) => r === 'cr' && VEL[c[0]])) notes.push({ t, inst: 'crash', lane: 'cr', vel: 0.95, bar: barIdx });
      bars.push({ t, idx: barIdx, label: sec.label || '' });
      // backing
      const parts = chords[i % chords.length].split(',').map(chordInfo);
      const chAt = (beatPos) => parts[Math.min(parts.length - 1, Math.floor(beatPos / (4 / parts.length)))];
      const ch = parts[0];
      if (mel) {
        let st = 0;
        for (const tok of mel[i % mel.length].trim().split(/\s+/)) {
          const [nm, len] = tok.split(':'); const n = +len;
          if (nm !== 'R') backing.push({ t: t + st * bar / 16, type: 'lead', midi: noteNum(nm), dur: n * bar / 16 * 0.92, vel: st % 4 === 0 ? 0.9 : 0.78 });
          st += n;
        }
        if (st !== 16) throw new Error(`${song.id} melody bar ${i + 1} of ${sec.p} has ${st} steps`);
      }
      const bassStyle = sec.bass || song.bass, keysStyle = sec.keys || song.keys;
      void ch;
      const kicks = (pat.bd || '').split('').map((c, s) => (VEL[c] ? s : -1)).filter((s) => s >= 0);
      const isEnd = /End$/.test(sec.p);
      if (isEnd) { backing.push({ t, type: 'bass', midi: ch.root, dur: bar * 0.9, vel: 0.9 }); backing.push({ t, type: 'keys', tones: ch.tones, dur: bar, vel: 0.8 }); }
      else {
        if (bassStyle === 'kick' && kicks.length) {
          kicks.forEach((s, k) => { const next = k + 1 < kicks.length ? kicks[k + 1] : steps; backing.push({ t: t + s * stepDur, type: 'bass', midi: chAt(s * 4 / steps).root + (k % 4 === 3 && steps === 16 ? 12 : 0), dur: Math.min(beat, (next - s) * stepDur) * 0.92, vel: s === 0 ? 0.95 : 0.8 }); });
        } else if (bassStyle === 'eighth') {
          for (let e = 0; e < 8; e++) backing.push({ t: t + e * beat / 2, type: 'bass', midi: chAt(e / 2).root, dur: beat / 2 * 0.85, vel: e % 2 ? 0.72 : 0.9 });
        } else if (bassStyle === 'octave') {
          for (let e = 0; e < 8; e++) backing.push({ t: t + e * beat / 2, type: 'bass', midi: chAt(e / 2).root + (e % 2 ? 12 : 0), dur: beat / 2 * 0.7, vel: e % 2 ? 0.8 : 0.9 });
        } else if (bassStyle === 'walk') {
          const line = [0, ch.third, 7, 9];
          for (let q = 0; q < 4; q++) {
            backing.push({ t: t + q * beat, type: 'bass', midi: ch.root + line[q], dur: beat * 2 / 3 * 0.95, vel: 0.9 });
            backing.push({ t: t + q * beat + beat * 2 / 3, type: 'bass', midi: ch.root + line[q], dur: beat / 3 * 0.8, vel: 0.6 });
          }
        } else if (bassStyle === 'quarter') {
          for (let q = 0; q < 4; q++) backing.push({ t: t + q * beat, type: 'bass', midi: chAt(q).root + (q === 2 && parts.length === 1 ? 7 : 0), dur: beat * 0.85, vel: q === 0 ? 0.9 : 0.75 });
        }
        if (keysStyle === 'whole') parts.forEach((c, k) => backing.push({ t: t + k * bar / parts.length, type: 'keys', tones: c.tones, dur: bar / parts.length * 0.98, vel: 0.75 }));
        else if (keysStyle === 'half') { backing.push({ t, type: 'keys', tones: chAt(0).tones, dur: beat * 2, vel: 0.75 }); backing.push({ t: t + beat * 2, type: 'keys', tones: chAt(2).tones, dur: beat * 2, vel: 0.6 }); }
        else if (keysStyle === 'off') { for (let q = 0; q < 4; q++) backing.push({ t: t + q * beat + beat / 2, type: 'keys', tones: chAt(q).tones, dur: beat * 0.35, vel: 0.8 }); }
        else if (keysStyle === 'stab') { const st = steps === 12 ? [2, 5, 8, 11] : [3, 6, 10, 14]; st.forEach((s, k) => backing.push({ t: t + s * stepDur, type: 'keys', tones: chAt(s * 4 / steps).tones, dur: stepDur * (k === 1 ? 3 : 1.6), vel: k === 1 ? 0.85 : 0.65 })); }
        else if (keysStyle === 'pad') parts.forEach((c, k) => backing.push({ t: t + k * bar / parts.length, type: 'pad', tones: c.tones, dur: bar / parts.length, vel: 0.8 }));
      }
      t += bar; barIdx++;
    }
  }
  notes.sort((a, b) => a.t - b.t || laneOrder(a) - laneOrder(b));
  return finalize({ id: song.id, title: song.title, bpm: song.bpm, beat, barDur: bar, notes, backing, bars, duration: t, builtin: true });
}

function noteNum(nm) {
  const m = /^([A-G])([#b]?)(\d)$/.exec(nm); if (!m) throw new Error('bad note ' + nm);
  return (+m[3] + 1) * 12 + NOTE_NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

function laneOrder(n) { return n.lane === 'kick' ? -1 : LANES.findIndex((l) => l.id === n.lane); }

export function finalize(chart) {
  chart.notes.forEach((n, i) => { n.i = i; });
  chart.judged = chart.notes.filter((n) => n.lane);
  if (!chart.bars.length) {
    for (let t = 0, i = 0; t < chart.duration; t += chart.barDur, i++) chart.bars.push({ t, idx: i });
  }
  for (const n of chart.notes) if (n.bar == null) n.bar = barAt(chart, n.t);
  return chart;
}

export function barAt(chart, t) {
  const b = chart.bars; let lo = 0, hi = b.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (b[m].t <= t + 1e-6) lo = m; else hi = m - 1; }
  return lo;
}

// ---------------- Standard MIDI files ----------------

function readSMF(buf) {
  const v = new DataView(buf); let p = 0;
  const str = (n) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(v.getUint8(p + i)); p += n; return s; };
  if (str(4) !== 'MThd') throw new Error('MIDIファイルではありません');
  const hl = v.getUint32(p); p += 4; const format = v.getUint16(p); const ntr = v.getUint16(p + 2); const div = v.getUint16(p + 4); p += hl;
  if (div & 0x8000) throw new Error('SMPTE形式のMIDIには対応していません');
  const tracks = [];
  for (let tr = 0; tr < ntr && p < v.byteLength; tr++) {
    const id = str(4); const len = v.getUint32(p); p += 4; const end = p + len;
    if (id !== 'MTrk') { p = end; continue; }
    const ev = []; let tick = 0, status = 0, name = '';
    const vlq = () => { let x = 0, b; do { b = v.getUint8(p++); x = (x << 7) | (b & 0x7f); } while (b & 0x80); return x; };
    while (p < end) {
      tick += vlq();
      let b = v.getUint8(p);
      if (b & 0x80) { status = b; p++; } else if (!status) { p++; continue; }
      const type = status & 0xf0;
      if (status === 0xff) {
        const mt = v.getUint8(p++); const ml = vlq();
        if (mt === 0x51) ev.push({ tick, tempo: (v.getUint8(p) << 16) | (v.getUint8(p + 1) << 8) | v.getUint8(p + 2) });
        if (mt === 0x03) { let s = ''; for (let i = 0; i < ml; i++) s += String.fromCharCode(v.getUint8(p + i)); name = s; }
        p += ml; status = 0;
      } else if (status === 0xf0 || status === 0xf7) { const l = vlq(); p += l; status = 0; }
      else if (type === 0xc0 || type === 0xd0) { p += 1; }
      else {
        const d1 = v.getUint8(p), d2 = v.getUint8(p + 1); p += 2;
        if (type === 0x90 && d2 > 0) ev.push({ tick, on: true, ch: status & 15, note: d1, vel: d2 });
        else if (type === 0x80 || (type === 0x90 && d2 === 0)) ev.push({ tick, off: true, ch: status & 15, note: d1 });
      }
    }
    p = end; tracks.push({ name, ev });
  }
  return { format, div, tracks };
}

function tempoMap(smf) {
  const tempos = [];
  for (const tr of smf.tracks) for (const e of tr.ev) if (e.tempo) tempos.push(e);
  tempos.sort((a, b) => a.tick - b.tick);
  if (!tempos.length || tempos[0].tick > 0) tempos.unshift({ tick: 0, tempo: 500000 });
  const segs = []; let sec = 0;
  for (let i = 0; i < tempos.length; i++) {
    segs.push({ tick: tempos[i].tick, sec, spt: tempos[i].tempo / 1e6 / smf.div });
    if (i + 1 < tempos.length) sec += (tempos[i + 1].tick - tempos[i].tick) * tempos[i].tempo / 1e6 / smf.div;
  }
  const toSec = (tick) => { let s = segs[0]; for (const x of segs) { if (x.tick <= tick) s = x; else break; } return s.sec + (tick - s.tick) * s.spt; };
  return { toSec, firstTempo: tempos[0].tempo, ticksPerBar: smf.div * 4 };
}

// General MIDI drum notes (channel 10) -> our voices
export const GM = {
  35: 'kick', 36: 'kick', 37: 'rim', 38: 'snare', 39: 'snare', 40: 'snare', 41: 'tom3', 43: 'tom3', 42: 'hhc', 44: 'hhp', 46: 'hho',
  45: 'tom2', 47: 'tom2', 48: 'tom1', 50: 'tom1', 49: 'crash', 52: 'crash', 55: 'crash', 57: 'crash', 51: 'ride', 59: 'ride', 53: 'bell',
  // common e-kit extras
  22: 'hhc', 26: 'hho', 58: 'tom3', 54: 'crash', 56: 'bell',
};

export function chartFromMidi(buf, title = 'MIDI') {
  const smf = readSMF(buf); const tm = tempoMap(smf);
  const notes = [];
  // Clone Hero / Rock Band style: a track named PART DRUMS with gems on 96..100 (Expert)
  const part = smf.tracks.find((t) => /PART DRUMS$/i.test(t.name) || /^PART DRUMS/i.test(t.name));
  if (part) {
    const tomOn = { 110: [], 111: [], 112: [] };
    for (const e of part.ev) if (e.on && tomOn[e.note]) tomOn[e.note].push([e.tick, Infinity]);
    for (const e of part.ev) if (e.off && tomOn[e.note]) { const r = tomOn[e.note].find((x) => x[1] === Infinity); if (r) r[1] = e.tick; }
    const isTom = (n, tick) => (tomOn[n] || []).some(([a, b]) => tick >= a && tick < b);
    for (const e of part.ev) {
      if (!e.on) continue;
      let inst = null;
      if (e.note === 96 || e.note === 95) inst = 'kick';
      else if (e.note === 97) inst = 'snare';
      else if (e.note === 98) inst = isTom(110, e.tick) ? 'tom1' : 'hhc';
      else if (e.note === 99) inst = isTom(111, e.tick) ? 'tom2' : 'ride';
      else if (e.note === 100) inst = isTom(112, e.tick) ? 'tom3' : 'crash';
      if (inst) notes.push({ t: tm.toSec(e.tick), inst, lane: LANE_OF[inst], vel: Math.max(0.3, e.vel / 127) });
    }
  } else {
    let drums = [];
    for (const tr of smf.tracks) for (const e of tr.ev) if (e.on && e.ch === 9) drums.push(e);
    if (!drums.length) { // no channel 10: take a track whose name looks like drums
      const tr = smf.tracks.find((x) => /drum|ドラム|perc/i.test(x.name));
      if (tr) drums = tr.ev.filter((e) => e.on);
    }
    for (const e of drums) { const inst = GM[e.note]; if (inst) notes.push({ t: tm.toSec(e.tick), inst, lane: LANE_OF[inst] || null, vel: Math.max(0.25, e.vel / 127) }); }
  }
  if (!notes.length) throw new Error('ドラムのノートが見つかりませんでした(10chのドラム、またはPART DRUMSトラックが必要です)');
  notes.sort((a, b) => a.t - b.t);
  const bpm = Math.round(60e6 / tm.firstTempo);
  const bars = []; const last = notes[notes.length - 1].t;
  for (let tick = 0, i = 0; tm.toSec(tick) <= last + 0.01; tick += tm.ticksPerBar, i++) bars.push({ t: tm.toSec(tick), idx: i });
  return finalize({ id: 'import', title, bpm, beat: 60 / bpm, barDur: 240 / bpm, notes, backing: [], bars, duration: last + 1.5, builtin: false });
}

// ---------------- Clone Hero .chart (text) ----------------
export function chartFromDotChart(text, title = 'Chart') {
  const sections = {}; let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const m = /^\[(.+)\]$/.exec(line);
    if (m) { cur = m[1]; sections[cur] = []; continue; }
    if (cur && line.includes('=')) sections[cur].push(line);
  }
  const song = {}; for (const l of sections.Song || []) { const [k, ...r] = l.split('='); song[k.trim()] = r.join('=').trim().replace(/^"|"$/g, ''); }
  const res = Number(song.Resolution || 192); const offset = Number(song.Offset || 0);
  const tempos = [];
  for (const l of sections.SyncTrack || []) { const mm = /^(\d+)\s*=\s*B\s+(\d+)/.exec(l); if (mm) tempos.push({ tick: +mm[1], bpm: +mm[2] / 1000 }); }
  if (!tempos.length) tempos.push({ tick: 0, bpm: 120 });
  tempos.sort((a, b) => a.tick - b.tick);
  const segs = []; let sec = 0;
  for (let i = 0; i < tempos.length; i++) { segs.push({ tick: tempos[i].tick, sec, spt: 60 / tempos[i].bpm / res }); if (i + 1 < tempos.length) sec += (tempos[i + 1].tick - tempos[i].tick) * 60 / tempos[i].bpm / res; }
  const toSec = (tick) => { let s = segs[0]; for (const x of segs) { if (x.tick <= tick) s = x; else break; } return s.sec + (tick - s.tick) * s.spt + offset; };
  const key = ['ExpertDrums', 'HardDrums', 'MediumDrums', 'EasyDrums'].find((k) => sections[k] && sections[k].length);
  if (!key) throw new Error('ドラム譜面([ExpertDrums]など)が見つかりませんでした');
  const byTick = new Map();
  for (const l of sections[key]) {
    const mm = /^(\d+)\s*=\s*N\s+(\d+)/.exec(l); if (!mm) continue;
    const tick = +mm[1], n = +mm[2];
    if (!byTick.has(tick)) byTick.set(tick, new Set());
    byTick.get(tick).add(n);
  }
  const notes = [];
  for (const [tick, set] of byTick) {
    const t = toSec(tick);
    for (const n of set) {
      let inst = null;
      if (n === 0 || n === 32) inst = 'kick';
      else if (n === 1) inst = 'snare';
      else if (n === 2) inst = set.has(66) ? 'hhc' : 'tom1';
      else if (n === 3) inst = set.has(67) ? 'ride' : 'tom2';
      else if (n === 4) inst = set.has(68) ? 'crash' : 'tom3';
      else if (n === 5) inst = 'crash';
      if (inst) notes.push({ t, inst, lane: LANE_OF[inst], vel: 0.85 });
    }
  }
  if (!notes.length) throw new Error('ノートが見つかりませんでした');
  notes.sort((a, b) => a.t - b.t);
  const bpm = tempos[0].bpm; const bars = []; const last = notes[notes.length - 1].t;
  for (let tick = 0, i = 0; toSec(tick) <= last + 0.01; tick += res * 4, i++) bars.push({ t: toSec(tick), idx: i });
  return finalize({ id: 'import', title: song.Name || title, artist: song.Artist || '', bpm, beat: 60 / bpm, barDur: 240 / bpm, notes, backing: [], bars, duration: last + 1.5, builtin: false });
}

// ---------------- write a MIDI file (for recordings) ----------------
const GM_OUT = { kick: 36, snare: 38, rim: 37, hhc: 42, hho: 46, hhp: 44, tom1: 48, tom2: 45, tom3: 43, crash: 49, ride: 51, bell: 53 };
export function writeMidi(hits, bpm = 120) {
  const div = 480; const spt = 60 / bpm / div;
  const evs = [];
  for (const h of hits) { const tk = Math.round(h.t / spt); const n = GM_OUT[h.inst]; const v = Math.max(1, Math.min(127, Math.round(h.vel * 127))); evs.push([tk, 0x99, n, v]); evs.push([tk + 60, 0x89, n, 0]); }
  evs.sort((a, b) => a[0] - b[0] || (a[1] === 0x89 ? -1 : 1));
  const bytes = []; const vlq = (x) => { const s = [x & 0x7f]; while ((x >>= 7)) s.unshift((x & 0x7f) | 0x80); bytes.push(...s); };
  const tempo = Math.round(60e6 / bpm);
  vlq(0); bytes.push(0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255);
  const name = 'U-AIM DRUM'; vlq(0); bytes.push(0xff, 0x03, name.length, ...[...name].map((c) => c.charCodeAt(0)));
  let last = 0; for (const e of evs) { vlq(e[0] - last); last = e[0]; bytes.push(e[1], e[2], e[3]); }
  vlq(0); bytes.push(0xff, 0x2f, 0);
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (div >> 8) & 255, div & 255];
  const len = bytes.length; const trk = [0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 255, (len >> 16) & 255, (len >> 8) & 255, len & 255];
  return new Uint8Array([...head, ...trk, ...bytes]);
}

// ---------------- difficulty ----------------
// "hard" is the full chart. "normal" drops sixteenths and ghost notes; when that changes little
// (or the result is still very busy) it goes down to the beat. "easy" stays on the beat and, where the
// kick or snare plays, leaves out the hi-hat/ride so each beat is one or two hits.
export const DIFFS = [{ id: 'easy', name: 'かんたん' }, { id: 'normal', name: 'ふつう' }, { id: 'hard', name: 'むずかしい' }];
function gridPos(chart, n) {
  const b = chart.bars[n.bar] || chart.bars[0]; const nb = chart.bars[n.bar + 1];
  const len = (nb ? nb.t : b.t + chart.barDur) - b.t;
  return Math.round(((n.t - b.t) / len) * 48); // 12 units per beat
}
function pick(chart, keep) {
  const notes = chart.notes.filter((n) => !n.lane || keep(n)).map((n) => ({ ...n }));
  return notes;
}
export function withDifficulty(chart, diff) {
  if (diff === 'hard') return chart;
  const onBeat = (n) => n.vel >= 0.5 && (gridPos(chart, n) % 12 === 0 || (n.lane === 'cr' && gridPos(chart, n) % 6 === 0));
  const onEighth = (n) => { const q = gridPos(chart, n); return n.vel >= 0.5 && (q % 6 === 0 || q % 12 === 8); };
  const judged = (arr) => arr.filter((n) => n.lane).length;
  const full = judged(chart.notes);
  const key = (n) => Math.round(n.t * 1000);
  const thin = (arr) => { // drop hi-hat/ride where kick, snare or crash already plays
    const strong = new Set(arr.filter((n) => n.lane === 'kick' || n.lane === 'sn' || n.lane === 'cr').map(key));
    return arr.filter((n) => !n.lane || !(n.lane === 'hh' || n.lane === 'rd') || !strong.has(key(n)));
  };
  let notes;
  if (diff === 'normal') {
    notes = pick(chart, onEighth);
    if (judged(notes) > full * 0.9) notes = thin(notes);
    // still almost the full chart (e.g. off-beat hi-hats): keep the off-beat cymbals of beats 1 and 3 only
    if (judged(notes) > full * 0.9) {
      const cym = (n) => n.lane === 'hh' || n.lane === 'rd' || n.lane === 'cr';
      notes = notes.filter((n) => { if (!n.lane || !cym(n)) return true; const q = gridPos(chart, n) % 48; return q % 12 === 0 || q === 6 || q === 30 || q === 8 || q === 32; });
    }
    if (judged(notes) > full * 0.9 || judged(notes) / chart.duration > 7) notes = pick(chart, onBeat);
  } else notes = thin(pick(chart, onBeat));
  return finalize({ ...chart, notes, judged: null, diff });
}
