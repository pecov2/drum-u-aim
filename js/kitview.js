// The playable drum kit on screen.
import { KEY_LABEL } from './input.js';

export const PADS = [
  { id: 'crash', label: 'クラッシュ', type: 'cym', color: '#ffb81c' },
  { id: 'ride', label: 'ライド', type: 'cym', color: '#ff8a1f' },
  { id: 'bell', label: 'ベル', type: 'bell', color: '#ffb81c' },
  { id: 'hhc', label: 'ハイハット', type: 'cym hat', color: '#14bfae' },
  { id: 'hho', label: 'オープン', type: 'cym mini', color: '#14bfae' },
  { id: 'hhp', label: 'ペダル', type: 'pedal', color: '#14bfae' },
  { id: 'tom1', label: 'ハイタム', type: 'drum', color: '#3d8bff' },
  { id: 'tom2', label: 'ロータム', type: 'drum', color: '#7b61ff' },
  { id: 'tom3', label: 'フロア', type: 'drum', color: '#c04dff' },
  { id: 'snare', label: 'スネア', type: 'drum snare', color: '#ff4f5e' },
  { id: 'rim', label: 'リム', type: 'mini', color: '#ff7a86' },
  { id: 'kick', label: 'キック', type: 'kick', color: '#ff6a2b' },
];

// virtual coordinates: [x, y, r]
const WIDE = { w: 1600, h: 900, crash: [330, 210, 150], hho: [128, 318, 55], hhc: [300, 480, 125], hhp: [235, 790, 70], snare: [560, 600, 135], rim: [430, 772, 45], tom1: [640, 290, 110], tom2: [900, 290, 115], tom3: [1080, 625, 145], ride: [1320, 300, 170], bell: [1320, 300, 58], kick: [810, 752, 140] };
const TALL = { w: 900, h: 1380, crash: [225, 190, 150], ride: [680, 210, 170], bell: [680, 210, 58], hho: [92, 470, 55], tom1: [330, 455, 110], tom2: [565, 500, 115], hhc: [170, 705, 130], snare: [445, 825, 140], tom3: [735, 770, 145], rim: [250, 1000, 50], hhp: [125, 1195, 80], kick: [560, 1170, 175] };

export class KitView {
  constructor(el, onPad) {
    this.el = el; this.onPad = onPad; this.nodes = {};
    for (const p of PADS) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = `pad ${p.type}`; b.dataset.inst = p.id;
      b.style.setProperty('--c', p.color);
      b.setAttribute('aria-label', `${p.label}(${KEY_LABEL[p.id] || ''})`);
      b.innerHTML = `<span class="pad-face"></span><span class="pad-label"><b>${p.label}</b><kbd>${KEY_LABEL[p.id] || ''}</kbd></span>`;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (e.button && e.button !== 0) return;
        // softer toward the edge, like a real head; pen pressure when there is one
        const r = b.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        const dist = Math.min(1, Math.hypot(dx, dy));
        let vel = 0.98 - dist * 0.28;
        if (e.pointerType === 'pen' && e.pressure > 0) vel = 0.25 + e.pressure * 0.75;
        onPad(p.id, vel, e.timeStamp);
      });
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      el.appendChild(b); this.nodes[p.id] = b;
    }
    new ResizeObserver(() => this.layout()).observe(el);
    this.layout();
  }

  layout() {
    const r = this.el.getBoundingClientRect(); if (!r.width) return;
    const L = r.width / r.height > 1.05 ? WIDE : TALL;
    const k = Math.min(r.width / L.w, r.height / L.h);
    const ox = (r.width - L.w * k) / 2, oy = (r.height - L.h * k) / 2;
    this.el.classList.toggle('tall', L === TALL);
    for (const p of PADS) {
      const [x, y, rr] = L[p.id]; const n = this.nodes[p.id]; const d = rr * 2 * k;
      n.style.width = n.style.height = d + 'px';
      n.style.transform = `translate(${ox + x * k - d / 2}px, ${oy + y * k - d / 2}px)`;
      n.style.setProperty('--d', d + 'px');
    }
  }

  flash(id, vel = 0.9) {
    const n = this.nodes[id]; if (!n) return;
    const face = n.firstChild;
    // springy squash: press in, overshoot, settle
    face.animate([
      { transform: `scale(${0.9 - vel * 0.04})` },
      { transform: `scale(${1.04 + vel * 0.03})`, offset: 0.45 },
      { transform: 'scale(0.99)', offset: 0.75 },
      { transform: 'scale(1)' },
    ], { duration: 340, easing: 'ease-out' });
    if (document.documentElement.classList.contains('reduce-fx')) return;
    const ring = document.createElement('span'); ring.className = 'ripple';
    n.appendChild(ring);
    ring.animate([{ transform: 'scale(.7)', opacity: 0.55 * vel + 0.2 }, { transform: 'scale(1.45)', opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.1,.7,.2,1)' }).onfinish = () => ring.remove();
  }
}
