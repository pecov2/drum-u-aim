// U-AIM DRUM — drum sounds made entirely in the browser (no samples).
// Every voice is rendered once into an AudioBuffer with an OfflineAudioContext,
// so a hit is just one BufferSource: the fastest path Web Audio has.

export const VOICES = ['kick', 'snare', 'rim', 'hhc', 'hho', 'hhp', 'tom1', 'tom2', 'tom3', 'crash', 'ride', 'bell'];

export const KITS = {
  studio: { name: 'スタジオ', desc: '素直で締まった生ドラム風', reverb: 0.16, room: 1.1 },
  rock:   { name: 'ロック',   desc: '太いタムと広い響き',     reverb: 0.26, room: 2.2 },
  electro:{ name: 'エレクトロ', desc: 'アナログ・リズムマシン風', reverb: 0.10, room: 1.4 },
  lofi:   { name: 'ローファイ', desc: 'ざらっと丸いテープ質感',  reverb: 0.12, room: 0.9 },
};

const LEN = { kick: 1.1, snare: 0.7, rim: 0.25, hhc: 0.25, hho: 1.3, hhp: 0.2, tom1: 1.0, tom2: 1.1, tom3: 1.3, crash: 3.2, ride: 2.6, bell: 2.2 };

function noise(ctx, seconds) {
  const b = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
  const d = b.getChannelData(0);
  let s = 1234567;
  for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x3fffffff) - 1; }
  const n = ctx.createBufferSource(); n.buffer = b; return n;
}

function env(ctx, peak, attack, decay, t0 = 0, curve = 'exp') {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + attack);
  if (curve === 'exp') g.gain.setTargetAtTime(0.0001, t0 + attack, decay / 4.6);
  else g.gain.linearRampToValueAtTime(0.0001, t0 + attack + decay);
  return g;
}

function filt(ctx, type, f, q = 0.7) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }

function osc(ctx, type, f) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }

function shaper(ctx, amount) {
  const ws = ctx.createWaveShaper(); const n = 1024; const c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * amount) / Math.tanh(amount); }
  ws.curve = c; return ws;
}

// Six square waves at inharmonic ratios: the classic metallic cluster.
function metal(ctx, base, dest, ratios = [2, 3, 4.16, 5.43, 6.79, 8.21]) {
  const out = ctx.createGain(); out.gain.value = 0.18; out.connect(dest);
  for (const r of ratios) { const o = osc(ctx, 'square', base * r); o.connect(out); o.start(0); }
  return out;
}

function voiceKick(ctx, out, k) {
  if (k === 'electro') {
    const o = osc(ctx, 'sine', 58); o.frequency.setValueAtTime(140, 0); o.frequency.exponentialRampToValueAtTime(46, 0.07);
    const g = env(ctx, 1.0, 0.002, 0.95); const ws = shaper(ctx, 1.6);
    o.connect(g); g.connect(ws); ws.connect(out); o.start(0);
    const c = osc(ctx, 'square', 1800); const cg = env(ctx, 0.12, 0.0005, 0.006); c.connect(cg); cg.connect(out); c.start(0);
    return;
  }
  const big = k === 'rock';
  const o = osc(ctx, 'sine', 50);
  o.frequency.setValueAtTime(big ? 170 : 160, 0);
  o.frequency.exponentialRampToValueAtTime(big ? 52 : 56, 0.06);
  o.frequency.exponentialRampToValueAtTime(big ? 44 : 48, 0.4);
  const g = env(ctx, 1.0, 0.0015, big ? 0.55 : 0.42); const ws = shaper(ctx, big ? 2.2 : 1.4);
  o.connect(g); g.connect(ws); ws.connect(out); o.start(0);
  // beater click
  const n = noise(ctx, 0.05); const hp = filt(ctx, 'bandpass', big ? 3200 : 4200, 0.9);
  const ng = env(ctx, big ? 0.5 : 0.42, 0.0005, 0.012); n.connect(hp); hp.connect(ng); ng.connect(out); n.start(0);
  // body thump
  const b = osc(ctx, 'triangle', 95); b.frequency.setValueAtTime(110, 0); b.frequency.exponentialRampToValueAtTime(70, 0.05);
  const bg = env(ctx, 0.35, 0.001, 0.09); b.connect(bg); bg.connect(out); b.start(0);
}

function voiceSnare(ctx, out, k) {
  const e = k === 'electro';
  const tones = e ? [[205, 0.5]] : [[180, 0.55], [330, 0.32], [520, 0.12]];
  for (const [f, a] of tones) {
    const o = osc(ctx, e ? 'triangle' : 'sine', f); o.frequency.setValueAtTime(f * 1.25, 0); o.frequency.exponentialRampToValueAtTime(f, 0.02);
    const g = env(ctx, a, 0.001, e ? 0.12 : 0.16); o.connect(g); g.connect(out); o.start(0);
  }
  const n = noise(ctx, 0.7);
  const bp = filt(ctx, 'highpass', e ? 1200 : 1500, 0.5);
  const pk = filt(ctx, 'peaking', e ? 5000 : 3800, 1.0); pk.gain.value = 6;
  const lp = filt(ctx, 'lowpass', e ? 9000 : 12000, 0.5);
  const g = env(ctx, e ? 0.8 : 0.7, 0.0015, k === 'rock' ? 0.36 : e ? 0.22 : 0.28);
  n.connect(bp); bp.connect(pk); pk.connect(lp); lp.connect(g); g.connect(out); n.start(0);
  // crack
  const c = noise(ctx, 0.03); const cf = filt(ctx, 'bandpass', 2200, 1.2); const cg = env(ctx, 0.5, 0.0005, 0.01);
  c.connect(cf); cf.connect(cg); cg.connect(out); c.start(0);
}

function voiceRim(ctx, out, k) {
  const a = osc(ctx, 'triangle', 1750); const b = osc(ctx, 'square', 820);
  const bp = filt(ctx, 'bandpass', 1600, 2.5); const g = env(ctx, 0.9, 0.0005, 0.05);
  a.connect(bp); b.connect(bp); bp.connect(g); g.connect(out); a.start(0); b.start(0);
  const w = osc(ctx, 'sine', k === 'electro' ? 520 : 440); const wg = env(ctx, 0.5, 0.0005, 0.06); w.connect(wg); wg.connect(out); w.start(0);
  const n = noise(ctx, 0.05); const nf = filt(ctx, 'highpass', 3000); const ng = env(ctx, 0.25, 0.0005, 0.015); n.connect(nf); nf.connect(ng); ng.connect(out); n.start(0);
}

function voiceTom(ctx, out, k, which) {
  const base = { tom1: 196, tom2: 147, tom3: 98 }[which] * (k === 'rock' ? 0.88 : k === 'electro' ? 1.05 : 1);
  const dec = { tom1: 0.38, tom2: 0.46, tom3: 0.62 }[which] * (k === 'rock' ? 1.35 : 1);
  const o = osc(ctx, k === 'electro' ? 'sine' : 'sine', base);
  o.frequency.setValueAtTime(base * 1.45, 0); o.frequency.exponentialRampToValueAtTime(base, 0.05); o.frequency.exponentialRampToValueAtTime(base * 0.9, dec);
  const g = env(ctx, 0.9, 0.0015, dec); const ws = shaper(ctx, 1.3);
  o.connect(g); g.connect(ws); ws.connect(out); o.start(0);
  if (k !== 'electro') {
    const o2 = osc(ctx, 'sine', base * 1.59); const g2 = env(ctx, 0.2, 0.001, dec * 0.4); o2.connect(g2); g2.connect(out); o2.start(0);
    const n = noise(ctx, 0.2); const lp = filt(ctx, 'bandpass', base * 6, 0.8); const ng = env(ctx, 0.35, 0.0008, 0.05);
    n.connect(lp); lp.connect(ng); ng.connect(out); n.start(0);
  }
}

function voiceHat(ctx, out, k, which) {
  const dec = { hhc: 0.07, hho: 0.75, hhp: 0.045 }[which];
  const bus = ctx.createGain();
  const bp = filt(ctx, 'bandpass', k === 'electro' ? 10000 : 9000, 0.6);
  const hp = filt(ctx, 'highpass', which === 'hhp' ? 5500 : 7000, 0.7);
  const g = env(ctx, which === 'hhp' ? 0.55 : 0.75, which === 'hho' ? 0.004 : 0.0008, dec);
  bus.connect(bp); bp.connect(hp); hp.connect(g); g.connect(out);
  metal(ctx, k === 'electro' ? 40 : 44, bus);
  if (k !== 'electro') { const n = noise(ctx, 1.4); const ng = ctx.createGain(); ng.gain.value = 0.55; n.connect(ng); ng.connect(bus); n.start(0); }
  if (which === 'hhp') { // closing "chick"
    const c = noise(ctx, 0.04); const cf = filt(ctx, 'bandpass', 1200, 1.5); const cg = env(ctx, 0.25, 0.0005, 0.02); c.connect(cf); cf.connect(cg); cg.connect(out); c.start(0);
  }
}

function voiceCrash(ctx, out, k) {
  const bus = ctx.createGain();
  const hp = filt(ctx, 'highpass', k === 'electro' ? 4500 : 3800, 0.5);
  const lp = filt(ctx, 'lowpass', 15000, 0.5); lp.frequency.setValueAtTime(16000, 0); lp.frequency.exponentialRampToValueAtTime(6000, 2.5);
  const g = env(ctx, 0.85, 0.002, k === 'rock' ? 2.9 : 2.3);
  bus.connect(hp); hp.connect(lp); lp.connect(g); g.connect(out);
  metal(ctx, 52, bus, [2, 3, 4.16, 5.43, 6.79, 8.21, 9.4, 11.3]);
  const n = noise(ctx, 3.2); const ng = ctx.createGain(); ng.gain.value = 0.9; n.connect(ng); ng.connect(bus); n.start(0);
  // wash swell
  const w = noise(ctx, 3.2); const wf = filt(ctx, 'bandpass', 5200, 0.6); const wg = env(ctx, 0.18, 0.08, 2.4);
  w.connect(wf); wf.connect(wg); wg.connect(out); w.start(0);
}

function voiceRide(ctx, out, k, bell) {
  const parts = bell ? [[760, 0.35], [1185, 0.3], [2280, 0.22], [3420, 0.12]] : [[3260, 0.12], [4790, 0.1], [6130, 0.07]];
  for (const [f, a] of parts) {
    const o = osc(ctx, 'sine', f); const g = env(ctx, a, 0.0008, bell ? 1.8 : 1.4); o.connect(g); g.connect(out); o.start(0);
  }
  const bus = ctx.createGain(); const hp = filt(ctx, 'highpass', bell ? 3000 : 5000, 0.5);
  const g = env(ctx, bell ? 0.25 : 0.38, 0.001, bell ? 1.2 : 2.0);
  bus.connect(hp); hp.connect(g); g.connect(out);
  metal(ctx, 60, bus, [2, 3.01, 4.17, 5.43, 6.8, 8.2]);
  const n = noise(ctx, 2.6); const ng = ctx.createGain(); ng.gain.value = 0.35; n.connect(ng); ng.connect(bus); n.start(0);
  // stick ping
  const p = noise(ctx, 0.02); const pf = filt(ctx, 'bandpass', 6000, 2); const pg = env(ctx, 0.35, 0.0005, 0.01); p.connect(pf); pf.connect(pg); pg.connect(out); p.start(0);
}

function build(ctx, id, kit) {
  const out = ctx.createGain(); out.connect(ctx.destination);
  switch (id) {
    case 'kick': voiceKick(ctx, out, kit); break;
    case 'snare': voiceSnare(ctx, out, kit); break;
    case 'rim': voiceRim(ctx, out, kit); break;
    case 'tom1': case 'tom2': case 'tom3': voiceTom(ctx, out, kit, id); break;
    case 'hhc': case 'hho': case 'hhp': voiceHat(ctx, out, kit, id); break;
    case 'crash': voiceCrash(ctx, out, kit); break;
    case 'ride': voiceRide(ctx, out, kit, false); break;
    case 'bell': voiceRide(ctx, out, kit, true); break;
  }
}

const LEVEL = { kick: 0.95, snare: 0.8, rim: 0.6, hhc: 0.5, hho: 0.5, hhp: 0.42, tom1: 0.78, tom2: 0.8, tom3: 0.85, crash: 0.55, ride: 0.42, bell: 0.48 };

// Post-processing in JS: peak-normalise, tape-style colour for the lo-fi kit, tiny fade-out.
function finish(buf, id, kit) {
  const d = buf.getChannelData(0);
  if (kit === 'lofi') {
    const hold = 3; let held = 0; const steps = 64; let lp = 0;
    for (let i = 0; i < d.length; i++) {
      if (i % hold === 0) held = Math.round(d[i] * steps) / steps;
      lp += (held - lp) * 0.38; d[i] = Math.tanh(lp * 1.6);
    }
  }
  let peak = 0; for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  const gain = peak > 0 ? LEVEL[id] / peak : 1;
  const fade = Math.min(d.length, Math.round(buf.sampleRate * 0.03));
  for (let i = 0; i < d.length; i++) {
    let v = d[i] * gain;
    const tail = d.length - i; if (tail < fade) v *= tail / fade;
    d[i] = v;
  }
  return buf;
}

export async function renderVoice(OfflineCtx, id, kit, sampleRate = 44100) {
  const len = Math.ceil(LEN[id] * (kit === 'rock' && /tom|crash/.test(id) ? 1.25 : 1) * sampleRate);
  const ctx = new OfflineCtx(1, len, sampleRate);
  build(ctx, id, kit);
  const buf = await ctx.startRendering();
  return finish(buf, id, kit);
}

export async function renderKit(OfflineCtx, kit, sampleRate) {
  const entries = await Promise.all(VOICES.map(async (v) => [v, await renderVoice(OfflineCtx, v, kit, sampleRate)]));
  return Object.fromEntries(entries);
}

// A short synthetic room: decaying stereo noise.
export function makeImpulse(ctx, seconds) {
  const len = Math.ceil(seconds * ctx.sampleRate); const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let s = 98765 + c * 7;
    for (let i = 0; i < len; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const t = i / len; d[i] = ((s / 0x3fffffff) - 1) * Math.pow(1 - t, 3.2) * (i < 80 ? i / 80 : 1);
    }
  }
  return b;
}
