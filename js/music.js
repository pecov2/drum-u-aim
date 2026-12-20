// Backing band for the built-in songs: a synth bass and an electric-piano style chord voice.
import { audio } from './audio.js?v=11';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function bass(midi, when, dur, vel = 0.8, dest = audio.music) {
  const ctx = audio.ctx; const f = mtof(midi);
  const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = f;
  const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = f / 2;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 4;
  lp.frequency.setValueAtTime(220 + vel * 1300, when); lp.frequency.exponentialRampToValueAtTime(180, when + Math.min(dur, 0.35));
  const g = ctx.createGain(); const a = 0.32 * vel;
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(a, when + 0.006);
  g.gain.setTargetAtTime(a * 0.6, when + 0.02, 0.12);
  g.gain.setTargetAtTime(0, when + dur * 0.92, 0.02);
  const g2 = ctx.createGain(); g2.gain.value = 0.5;
  o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(dest);
  o1.start(when); o2.start(when); o1.stop(when + dur + 0.15); o2.stop(when + dur + 0.15);
}

export function keys(tones, when, dur, vel = 0.6, dest = audio.music) {
  const ctx = audio.ctx;
  const g = ctx.createGain(); const a = 0.07 * vel;
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(a, when + 0.004);
  g.gain.setTargetAtTime(a * 0.35, when + 0.01, 0.25); g.gain.setTargetAtTime(0, when + dur * 0.95, 0.05);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.3;
  lp.connect(g); g.connect(dest);
  if (audio.verbSend) { const s = ctx.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(audio.verbSend); }
  for (const n of tones) {
    const f = mtof(n);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const t = ctx.createOscillator(); t.type = 'triangle'; t.frequency.value = f * 2.001;
    const tg = ctx.createGain(); tg.gain.setValueAtTime(0.5, when); tg.gain.setTargetAtTime(0.05, when, 0.08);
    o.connect(lp); t.connect(tg); tg.connect(lp);
    o.start(when); t.start(when); o.stop(when + dur + 0.4); t.stop(when + dur + 0.4);
  }
}

export function pad(tones, when, dur, vel = 0.5, dest = audio.music) {
  const ctx = audio.ctx;
  const g = ctx.createGain(); const a = 0.035 * vel;
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(a, when + Math.min(0.4, dur / 3));
  g.gain.setValueAtTime(a, when + dur * 0.8); g.gain.linearRampToValueAtTime(0, when + dur + 0.2);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
  lp.connect(g); g.connect(dest);
  if (audio.verbSend) { const s = ctx.createGain(); s.gain.value = 0.9; g.connect(s); s.connect(audio.verbSend); }
  for (const n of tones) for (const det of [-7, 7]) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = det;
    o.connect(lp); o.start(when); o.stop(when + dur + 0.3);
  }
}

// A soft, bell-ish lead for melodies: sine + quiet octave, gentle vibrato after the attack.
export function lead(midi, when, dur, vel = 0.8, dest = audio.music) {
  const ctx = audio.ctx; const f = mtof(midi);
  const g = ctx.createGain(); const a = 0.11 * vel;
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(a, when + 0.012);
  g.gain.setTargetAtTime(a * 0.62, when + 0.03, 0.18);
  g.gain.setTargetAtTime(0, when + Math.max(0.05, dur), 0.05);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600; lp.Q.value = 0.5;
  lp.connect(g); g.connect(dest);
  if (audio.verbSend) { const s = ctx.createGain(); s.gain.value = 0.6; g.connect(s); s.connect(audio.verbSend); }
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2;
  const g2 = ctx.createGain(); g2.gain.value = 0.22;
  if (dur > 0.35) { // vibrato only on long notes
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2; const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, when); lg.gain.linearRampToValueAtTime(f * 0.006, when + 0.4);
    lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    lfo.start(when); lfo.stop(when + dur + 0.4);
  }
  o.connect(lp); o2.connect(g2); g2.connect(lp);
  o.start(when); o2.start(when); o.stop(when + dur + 0.4); o2.stop(when + dur + 0.4);
}
