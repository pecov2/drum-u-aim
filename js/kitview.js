// The playable drum kit on screen.
import { KEY_LABEL } from './input.js?v=14';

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
const WIDE = { w: 1580, h: 900, crash: [385, 200, 142], hho: [100, 270, 54], hhc: [235, 480, 122], hhp: [185, 785, 72], snare: [565, 600, 135], rim: [440, 800, 46], tom1: [645, 295, 108], tom2: [900, 300, 114], tom3: [1195, 650, 150], ride: [1365, 315, 170], bell: [1365, 315, 58], kick: [865, 750, 145] };
const TALL = { w: 900, h: 1380, crash: [225, 190, 150], ride: [680, 210, 170], bell: [680, 210, 58], hho: [95, 470, 64], tom1: [330, 455, 110], tom2: [565, 500, 115], hhc: [170, 705, 130], snare: [445, 825, 140], tom3: [735, 770, 145], rim: [250, 1000, 50], hhp: [125, 1195, 80], kick: [560, 1170, 175] };

export class KitView {
  constructor(el, onPad) {
    this.el = el; this.onPad = onPad; this.nodes = {};
    for (const p of PADS) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = `pad ${p.type}`; b.dataset.inst = p.id;
      b.style.setProperty('--c', p.color); b.style.setProperty('--i', PADS.indexOf(p));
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
    this.live = 0;
    el.classList.add('idle');
  }

  calm() { return document.documentElement.classList.contains('reduce-fx') || matchMedia('(prefers-reduced-motion: reduce)').matches; }

  // pads drop in one after another the first time the kit is shown
  intro() {
    if (this.introDone) return; this.introDone = true;
    if (this.calm()) return;
    const order = ['kick', 'snare', 'hhc', 'tom1', 'tom2', 'tom3', 'crash', 'ride', 'bell', 'hho', 'rim', 'hhp'];
    order.forEach((id, i) => {
      const n = this.nodes[id]; if (!n) return;
      n.animate([
        { opacity: 0, scale: '0.3', translate: '0 30px' },
        { opacity: 1, scale: '1.08', translate: '0 -4px', offset: 0.6 },
        { opacity: 1, scale: '1', translate: '0 0' },
      ], { duration: 560, delay: 120 + i * 55, easing: 'cubic-bezier(.2,.9,.3,1.2)', fill: 'backwards' });
    });
  }

  // the first real hit ends the "tap me" breathing
  woke() { if (this.el.classList.contains('idle')) this.el.classList.remove('idle'); }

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
    if (this.calm()) return;
    // decorations wait for the next frame so they never delay the sound
    requestAnimationFrame(() => this.burst(n, id, vel));
  }

  burst(n, id, vel) {
    const ring = document.createElement('span'); ring.className = 'ripple';
    n.appendChild(ring);
    ring.animate([{ transform: 'scale(.7)', opacity: 0.55 * vel + 0.2 }, { transform: 'scale(1.45)', opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.1,.7,.2,1)' }).onfinish = () => ring.remove();
    if (id === 'kick') this.thump(vel);
    if (this.live > 36) return;
    const cym = /crash|ride|bell|hh/.test(id);
    const count = Math.round(3 + vel * (cym ? 5 : 4));
    const d = parseFloat(n.style.width) || 100;
    for (let i = 0; i < count; i++) {
      const sp = document.createElement('i');
      sp.className = 'spark' + (cym ? ' star' : (i % 3 === 0 ? ' dot2' : ''));
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const dist = d * (0.55 + Math.random() * 0.25) * (0.7 + vel * 0.4);
      const size = (cym ? 10 : 8) + Math.random() * 6;
      sp.style.width = sp.style.height = size + 'px';
      n.appendChild(sp); this.live++;
      const x = Math.cos(a) * dist, y = Math.sin(a) * dist;
      sp.animate([
        { transform: 'translate(-50%,-50%) scale(.4) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${x * 0.8}px), calc(-50% + ${y * 0.8}px)) scale(1) rotate(${cym ? 90 : 0}deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y + 10}px)) scale(.2) rotate(${cym ? 160 : 0}deg)`, opacity: 0 },
      ], { duration: 520 + Math.random() * 180, easing: 'cubic-bezier(.15,.8,.3,1)' }).onfinish = () => { sp.remove(); this.live--; };
    }
  }

  thump(vel) {
    const st = this.el.parentElement; if (!st) return;
    st.animate([{ '--thump': 0.55 * vel }, { '--thump': 0 }], { duration: 380, easing: 'ease-out' });
  }
}
