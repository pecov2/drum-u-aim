// Every way to hit a drum ends up here: keyboard, pointer (mouse / touch / pen) and Web MIDI.
import { GM } from './chart.js?v=12';

const subs = new Set();
export function onHit(fn) { subs.add(fn); return () => subs.delete(fn); }
export function emit(inst, vel, ts, source) { for (const f of subs) f(inst, vel, ts ?? performance.now(), source); }

export const KEYMAP = {
  KeyW: 'crash', KeyU: 'crash', KeyE: 'hho', KeyD: 'hhc', KeyA: 'hhc', KeyS: 'hhp',
  KeyF: 'snare', KeyH: 'snare', KeyG: 'rim', KeyJ: 'tom1', KeyK: 'tom2', KeyL: 'tom3', KeyI: 'ride', KeyO: 'bell',
  Space: 'kick', KeyV: 'kick', KeyB: 'kick', KeyN: 'kick',
};
export const KEY_LABEL = {}; // inst -> main key label
for (const [code, inst] of Object.entries(KEYMAP)) if (!KEY_LABEL[inst]) KEY_LABEL[inst] = code === 'Space' ? 'Space' : code.replace('Key', '');

let keyEnabled = true;
export function setKeyboard(on) { keyEnabled = on; }

window.addEventListener('keydown', (e) => {
  if (!keyEnabled || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = (e.target && e.target.tagName) || '';
  if (/INPUT|SELECT|TEXTAREA/.test(tag) && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
  const inst = KEYMAP[e.code];
  if (!inst) return;
  e.preventDefault();
  emit(inst, e.shiftKey ? 0.4 : 0.9, e.timeStamp, 'key');
}, { capture: true });

// ---------------- MIDI ----------------
const MAP_KEY = 'uaim.drum.midimap.v1';
export const midi = { access: null, inputs: [], map: loadMap(), learn: null, last: null, listeners: new Set() };

function loadMap() {
  try { const m = JSON.parse(localStorage.getItem(MAP_KEY) || 'null'); if (m && typeof m === 'object') return m; } catch (e) { /* default */ }
  return { ...GM };
}
export function saveMap() { localStorage.setItem(MAP_KEY, JSON.stringify(midi.map)); }
export function resetMap() { midi.map = { ...GM }; saveMap(); }
function notify(type) { midi.listeners.forEach((f) => f(type)); }

export async function connectMidi() {
  if (!navigator.requestMIDIAccess) throw new Error('このブラウザはWeb MIDIに対応していません。ChromeかEdgeで開いてください。');
  if (!midi.access) {
    midi.access = await navigator.requestMIDIAccess({ sysex: false });
    midi.access.onstatechange = () => { bindInputs(); notify('devices'); };
  }
  bindInputs(); notify('devices');
  return midi.inputs;
}

function bindInputs() {
  midi.inputs = [];
  for (const input of midi.access.inputs.values()) {
    midi.inputs.push(input);
    input.onmidimessage = onMessage;
  }
}

function onMessage(ev) {
  const [st, d1, d2] = ev.data; const type = st & 0xf0;
  if (type !== 0x90 || !d2) return;
  midi.last = { note: d1, vel: d2, ch: (st & 15) + 1 };
  if (midi.learn) {
    for (const k of Object.keys(midi.map)) if (+k === d1) delete midi.map[k];
    midi.map[d1] = midi.learn; midi.learn = null; saveMap(); notify('learned');
  }
  const inst = midi.map[d1];
  notify('note');
  if (inst) emit(inst, Math.max(0.08, d2 / 127), ev.timeStamp || performance.now(), 'midi');
}
