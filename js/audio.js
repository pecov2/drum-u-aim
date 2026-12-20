// Audio engine: one AudioContext, pre-rendered kits, hit playback, clocks.
import { KITS, renderKit, makeImpulse } from './kits.js?v=15';

const AC = window.AudioContext || window.webkitAudioContext;
const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;

export const audio = {
  ctx: null, master: null, drums: null, music: null, verb: null, verbSend: null,
  kits: {}, kitId: 'studio', openHat: null, ready: null, listeners: new Set(),
  volume: { drums: 0.9, music: 0.7, click: 0.6, guide: 0.0 },
};

export function ensure() {
  if (audio.ctx) { if (audio.ctx.state !== 'running') audio.ctx.resume(); return audio.ctx; }
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older browsers */ }
  const ctx = new AC({ latencyHint: 'interactive' });
  audio.ctx = ctx;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -6; comp.knee.value = 6; comp.ratio.value = 4; comp.attack.value = 0.002; comp.release.value = 0.12;
  audio.master = ctx.createGain(); audio.master.gain.value = 0.9;
  audio.master.connect(comp); comp.connect(ctx.destination);
  audio.drums = ctx.createGain(); audio.drums.gain.value = audio.volume.drums; audio.drums.connect(audio.master);
  audio.music = ctx.createGain(); audio.music.gain.value = audio.volume.music; audio.music.connect(audio.master);
  audio.clickBus = ctx.createGain(); audio.clickBus.gain.value = audio.volume.click; audio.clickBus.connect(audio.master);
  audio.guideBus = ctx.createGain(); audio.guideBus.gain.value = audio.volume.guide; audio.guideBus.connect(audio.master);
  audio.verb = ctx.createConvolver(); audio.verbSend = ctx.createGain();
  audio.verbSend.connect(audio.verb); audio.verb.connect(audio.master);
  audio.guideVerb = ctx.createGain(); audio.guideVerb.gain.value = 0; audio.guideVerb.connect(audio.verbSend);
  audio.clicks = makeClicks(ctx);
  ctx.resume();
  return ctx;
}

export async function loadKit(id) {
  ensure();
  audio.kitId = id;
  if (!audio.kits[id]) audio.kits[id] = renderKit(OAC, id, audio.ctx.sampleRate);
  const p = audio.kits[id];
  const k = KITS[id];
  audio.verb.buffer = makeImpulse(audio.ctx, k.room);
  audio.verbSend.gain.value = k.reverb * (audio.reverbAmt ?? 1);
  audio.kits[id] = await p;
  audio.listeners.forEach((f) => f('kit', id));
  return audio.kits[id];
}

export function setReverb(amount) {
  audio.reverbAmt = amount;
  if (audio.verbSend) audio.verbSend.gain.value = KITS[audio.kitId].reverb * amount;
}

// Sliders are 0..1; the square makes the quiet end finer, and 0 is silent.
export function setVolume(which, v) {
  audio.volume[which] = v;
  const bus = { master: audio.master, drums: audio.drums, music: audio.music, click: audio.clickBus, guide: audio.guideBus }[which];
  if (bus && audio.ctx) bus.gain.setTargetAtTime(which === 'guide' ? v : v * v, audio.ctx.currentTime, 0.02);
}

const PAN = { kick: 0, snare: -0.06, rim: -0.06, hhc: -0.38, hho: -0.38, hhp: -0.38, tom1: -0.12, tom2: 0.14, tom3: 0.36, crash: -0.5, ride: 0.48, bell: 0.48 };

// Play one drum voice. `vel` 0..1. `when` is an AudioContext time (default: now).
// `bus` lets the game route guide notes quieter than the player's own hits.
export function hit(id, vel = 0.85, when = 0, bus = null) {
  const ctx = audio.ctx; if (!ctx) return;
  const kit = audio.kits[audio.kitId];
  if (!kit || typeof kit.then === 'function') {
    // kit is still rendering: wait for it rather than stay silent
    Promise.resolve(kit).then((k) => { audio.kits[audio.kitId] = k; if (!when) hit(id, vel, 0, bus); });
    return;
  }
  const buf = kit[id]; if (!buf) return;
  const t = Math.max(when || 0, ctx.currentTime);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const g = ctx.createGain();
  const v = Math.max(0.05, Math.min(1, vel));
  g.gain.value = Math.pow(v, 1.6) * 1.05;
  let node = src;
  if (v < 0.92) { // softer hits are also darker, like a real head
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800 + Math.pow(v, 2) * 17000; lp.Q.value = 0.4;
    node.connect(lp); node = lp;
  }
  node.connect(g);
  let out = g;
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = PAN[id] || 0; g.connect(p); out = p; }
  const target = bus || audio.drums;
  out.connect(target);
  if (target === audio.drums) out.connect(audio.verbSend); else out.connect(audio.guideVerb);
  // hi-hat choke: a closed or pedal hit stops a ringing open hat
  if (id === 'hhc' || id === 'hhp') {
    if (audio.openHat && audio.openHat.t <= t) { try { audio.openHat.g.gain.setTargetAtTime(0, t, 0.012); } catch (e) { /* stopped */ } audio.openHat = null; }
  }
  if (id === 'hho') audio.openHat = { g, t };
  src.start(t);
  src.onended = () => { try { out.disconnect(); } catch (e) { /* already */ } };
  if (!when) audio.listeners.forEach((f) => f('hit', id, v));
}

function makeClicks(ctx) {
  const mk = (f, dur, amp) => {
    const len = Math.ceil(dur * ctx.sampleRate); const b = ctx.createBuffer(1, len, ctx.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) { const t = i / ctx.sampleRate; d[i] = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 60) * amp * (i < 20 ? i / 20 : 1); }
    return b;
  };
  const stick = (() => {
    const len = Math.ceil(0.06 * ctx.sampleRate); const b = ctx.createBuffer(1, len, ctx.sampleRate); const d = b.getChannelData(0); let s = 7;
    for (let i = 0; i < len; i++) { const t = i / ctx.sampleRate; s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (Math.sin(2 * Math.PI * 2500 * t) * 0.6 + ((s / 0x3fffffff) - 1) * 0.4) * Math.exp(-t * 110) * 0.8; }
    return b;
  })();
  return { hi: mk(1760, 0.08, 0.7), lo: mk(1175, 0.08, 0.55), stick };
}

export function click(kind, when, dest = null) {
  const ctx = audio.ctx; if (!ctx) return;
  const s = ctx.createBufferSource(); s.buffer = audio.clicks[kind] || audio.clicks.lo;
  s.connect(dest || audio.clickBus); s.start(Math.max(when, ctx.currentTime));
}

let tsBroken = false;
function outTs(ctx) {
  if (tsBroken || !ctx.getOutputTimestamp) return null;
  try {
    const ts = ctx.getOutputTimestamp();
    // ignore obviously stale stamps (some browsers report 0 until audio flows)
    if (ts && ts.contextTime > 0 && ts.performanceTime > 0 && performance.now() - ts.performanceTime < 500) return ts;
  } catch (e) { tsBroken = true; }
  return null;
}

// The AudioContext time that is reaching the speakers right now (best estimate).
export function audibleNow() {
  const ctx = audio.ctx; if (!ctx) return 0;
  const ts = outTs(ctx);
  if (ts) return ts.contextTime + (performance.now() - ts.performanceTime) / 1000;
  return ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0.02);
}

// Convert an event timestamp (performance clock) into audible context time.
export function audibleAt(perfMs) {
  const ctx = audio.ctx; if (!ctx) return 0;
  const ts = outTs(ctx);
  if (ts) return ts.contextTime + (perfMs - ts.performanceTime) / 1000;
  return ctx.currentTime - (performance.now() - perfMs) / 1000 - (ctx.outputLatency || ctx.baseLatency || 0.02);
}

// Output latency: how far ahead of the speakers currentTime runs.
export function outputDelay() {
  const ctx = audio.ctx; if (!ctx) return 0;
  return Math.max(0, ctx.currentTime - audibleNow());
}
