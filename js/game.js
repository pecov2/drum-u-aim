// The note highway: scheduling, drawing and judging.
import { audio, ensure, hit, click, audibleNow, audibleAt } from './audio.js?v=16';
import { bass, keys, pad, lead } from './music.js?v=16';
import { LANES, KICK, LANE_OF, GROUP, barAt } from './chart.js?v=16';

export const WIN = { perfect: 0.042, great: 0.085, good: 0.13 };
const VALUE = { perfect: 1, great: 0.7, good: 0.4, miss: 0 };
export const JUDGE_LABEL = { perfect: 'PERFECT', great: 'GREAT', good: 'GOOD', miss: 'MISS' };

export class Game {
  constructor(canvas, opts) {
    this.cv = canvas; this.g = canvas.getContext('2d');
    this.o = opts; // { settings, onState, onPass, onEnd, onJudge }
    this.chart = null; this.running = false; this.paused = true;
    this.fx = []; this.flash = {}; this.popup = null;
    this.raf = 0; this.timer = 0;
    this.resize = this.resize.bind(this); this.frame = this.frame.bind(this);
    new ResizeObserver(this.resize).observe(canvas.parentElement);
    this.resize();
  }

  resize() {
    const r = this.cv.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = r.width; this.H = r.height; this.dpr = dpr;
    this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr);
    this.cv.style.width = r.width + 'px'; this.cv.style.height = r.height + 'px';
    this.layout();
    if (!this.running) this.draw(this.chart ? this.songAt(audibleNow()) : 0);
  }

  layout() {
    const W = this.W, H = this.H;
    const compact = W < 640;
    this.hitY = H * (compact ? 0.78 : 0.8);
    this.topY = H * 0.06;
    this.Wb = Math.min(W * (compact ? 0.98 : 0.86), 900);
    this.s1 = 0.4; this.K = 1 / this.s1 - 1;
    this.cx = W / 2;
    this.o.onLayout && this.o.onLayout(this.laneRects());
  }

  // x-span of each lane at the hit line, for the tap pads
  laneRects() {
    const n = LANES.length, w = this.Wb / n;
    return { left: this.cx - this.Wb / 2, width: this.Wb, lane: w, hitY: this.hitY, H: this.H, W: this.W };
  }

  // depth helpers: d = 0 at the hit line, 1 at the horizon
  proj(d) { const s = 1 / (1 + this.K * d); const u = (1 - s) / (1 - this.s1); return { s, y: this.hitY - u * (this.hitY - this.topY) }; }

  load(chart, opts = {}) {
    this.stop();
    this.chart = chart;
    this.speed = opts.speed || 1;
    this.loop = opts.loop || null; // { a: barIndex, b: barIndexExclusive }
    this.audioBuf = opts.audioBuf || null;
    this.resetStats();
    this.draw(0);
  }

  resetStats() {
    const c = this.chart; if (!c) return;
    for (const n of c.notes) { n.res = null; n.dt = 0; n.seg = -1; }
    this.stats = { perfect: 0, great: 0, good: 0, miss: 0, combo: 0, maxCombo: 0, sum: 0, n: 0, early: 0, late: 0, bars: {} };
    this.pass = { sum: 0, n: 0, idx: 1 };
    this.usedAuto = !!this.o.settings.autoplay;
    this.fx = []; this.popup = null;
  }

  loopRange() {
    const c = this.chart; if (!this.loop) return null;
    const a = c.bars[this.loop.a] ? c.bars[this.loop.a].t : 0;
    const b = this.loop.b < c.bars.length ? c.bars[this.loop.b].t : c.duration;
    return { a, b };
  }

  // ------------------------------------------------ time
  songAt(ctxT) {
    const segs = this.segs; if (!segs || !segs.length) return this.pauseSong || 0;
    let s = segs[0];
    for (const x of segs) { if (x.ctx0 <= ctxT) s = x; else break; }
    return s.song0 + (ctxT - s.ctx0) * s.speed;
  }
  segAt(ctxT) { let s = this.segs[0]; for (const x of this.segs) { if (x.ctx0 <= ctxT) s = x; else break; } return s; }

  start(fromSong = null) {
    const ctx = ensure(); const c = this.chart; if (!c) return;
    this.stopSources();
    const lr = this.loopRange();
    let song0 = fromSong ?? (lr ? lr.a : 0);
    if (!lr && song0 <= 0.001) this.resetStats();
    this.newBus();
    const countIn = (this.o.settings.countIn !== false);
    const beatReal = c.beat / this.speed;
    const lead = countIn ? beatReal * 4 : 0.25;
    const ctx0 = ctx.currentTime + 0.12 + lead;
    if (countIn) for (let k = 0; k < 4; k++) click(k === 0 ? 'hi' : 'stick', ctx0 - (4 - k) * beatReal, this.bus.click);
    this.segId = (this.segId || 0) + 1;
    if (this.o.settings.autoplay) this.usedAuto = true;
    this.segs = [{ ctx0, song0, speed: this.speed, id: this.segId }];
    this._auto = [];
    this.schedCtx = ctx.currentTime;
    this.endSong = lr ? lr.b : c.duration;
    this.cursor = this.firstIndexAt(song0);
    this.bcursor = this.firstBackingAt(song0);
    this.mcursor = song0;
    this.running = true; this.paused = false;
    this.sources = [];
    if (this.audioBuf) this.startTrack(ctx0, song0);
    clearInterval(this.timer); this.timer = setInterval(() => this.schedule(), 25);
    this.schedule();
    cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.frame);
    this.o.onState && this.o.onState('play');
  }

  startTrack(ctx0, song0, stopAt = null) {
    const ctx = audio.ctx; const src = ctx.createBufferSource();
    src.buffer = this.audioBuf; src.playbackRate.value = this.speed;
    src.connect(this.bus.music);
    const off = song0 + (this.o.settings.trackOffset || 0);
    if (off >= 0) src.start(ctx0, off); else src.start(ctx0 - off / this.speed, 0);
    if (stopAt) src.stop(stopAt);
    this.sources.push(src);
  }

  firstIndexAt(t) { const n = this.chart.notes; let i = 0; while (i < n.length && n[i].t < t - 1e-6) i++; return i; }
  firstBackingAt(t) { const b = this.chart.backing; let i = 0; while (i < b.length && b[i].t < t - 1e-6) i++; return i; }

  schedule() {
    if (!this.running || this.paused) return;
    const ctx = audio.ctx; const c = this.chart;
    const target = ctx.currentTime + 0.15;
    let guard = 0;
    while (this.schedCtx < target && guard++ < 8) {
      const seg = this.segs[this.segs.length - 1];
      const segEnd = seg.ctx0 + (this.endSong - seg.song0) / seg.speed;
      const ctxA = Math.max(this.schedCtx, seg.ctx0 - 10);
      const ctxB = Math.min(target, segEnd);
      const songB = seg.song0 + (ctxB - seg.ctx0) * seg.speed;
      const toCtx = (t) => seg.ctx0 + (t - seg.song0) / seg.speed;
      // drums (guide)
      const notes = c.notes;
      while (this.cursor < notes.length && notes[this.cursor].t < songB - 1e-6) {
        const n = notes[this.cursor++];
        if (audio.volume.guide > 0.001) hit(n.inst, n.vel, toCtx(n.t), this.bus.guide);
        if (this.o.settings.autoplay && n.lane) this._auto.push({ n, at: toCtx(n.t), seg });
      }
      // backing band
      const bk = c.backing;
      while (this.bcursor < bk.length && bk[this.bcursor].t < songB - 1e-6) {
        const e = bk[this.bcursor++]; const at = toCtx(e.t); const dur = e.dur / seg.speed;
        if (at < ctx.currentTime - 0.01) continue;
        const d = this.bus.music;
        if (e.type === 'bass') bass(e.midi, at, dur, e.vel, d); else if (e.type === 'keys') keys(e.tones, at, dur, e.vel, d); else if (e.type === 'lead') lead(e.midi, at, dur, e.vel, d); else pad(e.tones, at, dur, e.vel, d);
      }
      // metronome
      if (this.o.settings.metronome) {
        const beat = c.beat; let t = Math.ceil((this.mcursor - 1e-6) / beat) * beat;
        for (; t < songB - 1e-6; t += beat) {
          const bi = barAt(c, t); const onBar = Math.abs(c.bars[bi].t - t) < 0.002;
          click(onBar ? 'hi' : 'lo', toCtx(t), this.bus.click);
        }
        this.mcursor = t;
      } else this.mcursor = songB;
      this.schedCtx = ctxB;
      if (ctxB >= segEnd - 1e-6) {
        const lr = this.loopRange();
        if (lr) {
          // next pass of the loop
          const speed = this.nextSpeed ?? seg.speed; this.nextSpeed = null; this.speed = speed;
          this.segId++;
          this.segs.push({ ctx0: segEnd, song0: lr.a, speed, pass: true, id: this.segId });
          if (this.segs.length > 6) this.segs.splice(0, this.segs.length - 6);
          this.cursor = this.firstIndexAt(lr.a); this.bcursor = this.firstBackingAt(lr.a); this.mcursor = lr.a;
          if (this.audioBuf) this.startTrack(segEnd, lr.a);
        } else { this.schedCtx = Infinity; break; }
      }
    }
  }

  pause() {
    if (!this.running || this.paused) return;
    this.pauseSong = this.songAt(audibleNow());
    this.paused = true; clearInterval(this.timer); this.stopSources(); this.killBus();
    this.o.onState && this.o.onState('pause');
    this.draw(this.pauseSong);
  }

  resume() {
    if (!this.running || !this.paused) return;
    // back up one bar so there is time to come in
    const c = this.chart; const bi = Math.max(0, barAt(c, this.pauseSong));
    const lr = this.loopRange();
    let from = c.bars[bi].t; if (lr && from < lr.a) from = lr.a;
    for (const n of c.notes) if (n.t >= from - 1e-6 && n.res && (!lr || n.t < lr.b)) this.unjudge(n);
    this.start(from);
  }

  unjudge(n) {
    const s = this.stats; if (!n.res || !n.lane) { n.res = null; return; }
    s[n.res]--; s.sum -= VALUE[n.res]; s.n--;
    const b = s.bars[n.bar]; if (b) { b.sum -= VALUE[n.res]; b.n--; }
    n.res = null;
  }

  stopSources() { for (const s of this.sources || []) { try { s.stop(); } catch (e) { /* not started */ } } this.sources = []; }

  stop() {
    this.running = false; this.paused = true; clearInterval(this.timer); cancelAnimationFrame(this.raf); this.stopSources(); this.killBus();
    this.segs = null; this._auto = [];
  }

  // Each run gets its own output gains, so stopping can silence notes that were already queued.
  newBus() {
    this.killBus(); const ctx = audio.ctx;
    const mk = (to) => { const g = ctx.createGain(); g.connect(to); return g; };
    this.bus = { music: mk(audio.music), guide: mk(audio.guideBus), click: mk(audio.clickBus) };
  }
  killBus() {
    const b = this.bus; if (!b || !audio.ctx) return; const t = audio.ctx.currentTime;
    for (const g of Object.values(b)) { g.gain.cancelScheduledValues(0); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.03); setTimeout(() => { try { g.disconnect(); } catch (e) { /* gone */ } }, 3000); }
    this.bus = null;
  }

  setSpeed(s) { this.nextSpeed = s; if (!this.loop) this.speed = s; }

  // ------------------------------------------------ judging
  input(inst, vel, ts) {
    if (!this.running || this.paused || !this.segs) return;
    const off = (this.o.settings.inputOffset || 0) / 1000;
    const ctxT = audibleAt(ts) - off;
    const lane = LANE_OF[inst]; if (!lane) return;
    const easy = this.o.settings.easy;
    const c = this.chart;
    // the segment we are in, plus the next one if a loop is about to wrap
    const segs = [];
    const cur = this.segAt(ctxT); segs.push(cur);
    const nxt = this.segs[this.segs.indexOf(cur) + 1];
    if (nxt && ctxT >= nxt.ctx0 - WIN.good) segs.push(nxt);
    let best = null, bestAbs = Infinity, bestSeg = null, bestSongT = 0;
    for (const seg of segs) {
      const songT = seg.song0 + (ctxT - seg.ctx0) * seg.speed; const win = WIN.good * seg.speed;
      for (let i = this.searchFrom(songT - win - 0.01); i < c.notes.length; i++) {
        const n = c.notes[i]; if (n.t > songT + win) break;
        if (!n.lane || (n.res && n.seg === seg.id)) continue;
        if (seg.pass && n.t < seg.song0 - 1e-6) continue;
        if (n.lane !== lane && !(easy && GROUP[n.lane] === GROUP[lane])) continue;
        const a = Math.abs(n.t - songT) / seg.speed; if (a < bestAbs) { best = n; bestAbs = a; bestSeg = seg; bestSongT = songT; }
      }
    }
    this.flash[best ? best.lane : lane] = performance.now();
    if (!best) return;
    const realDt = (bestSongT - best.t) / bestSeg.speed;
    const res = bestAbs <= WIN.perfect ? 'perfect' : bestAbs <= WIN.great ? 'great' : 'good';
    this.judge(best, res, realDt, bestSeg);
  }

  searchFrom(t) { const n = this.chart.notes; let lo = 0, hi = n.length; while (lo < hi) { const m = (lo + hi) >> 1; if (n[m].t < t) lo = m + 1; else hi = m; } return lo; }

  judge(n, res, dt = 0, seg = null) {
    const s = this.stats; n.res = res; n.dt = dt; n.seg = seg ? seg.id : (this.segs ? this.segs[this.segs.length - 1].id : -1);
    s[res]++; s.n++; s.sum += VALUE[res];
    this.pass.n++; this.pass.sum += VALUE[res];
    const b = s.bars[n.bar] || (s.bars[n.bar] = { sum: 0, n: 0 }); b.sum += VALUE[res]; b.n++;
    if (res === 'miss') { s.combo = 0; }
    else {
      s.combo++; s.maxCombo = Math.max(s.maxCombo, s.combo);
      if (res !== 'perfect') { if (dt < 0) s.early++; else s.late++; }
      this.burst(n);
    }
    this.popup = { res, at: performance.now(), dt, lane: n.lane };
    this.o.onJudge && this.o.onJudge(res, s);
  }

  burst(n) {
    if (this.o.settings.reduceFx) return;
    const L = n.lane === 'kick' ? KICK : LANES.find((l) => l.id === n.lane);
    this.fx.push({ lane: n.lane, color: L.color, at: performance.now(), big: n.res === 'perfect' });
    if (this.fx.length > 40) this.fx.shift();
  }

  score() {
    const c = this.chart, s = this.stats; const N = c.judged.length || 1;
    if (this.loop) return 0;
    return Math.round(900000 * s.sum / N + 100000 * s.maxCombo / N);
  }

  // ------------------------------------------------ frame
  frame() {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    if (this.paused) return;
    const now = audibleNow();
    const vis = (this.o.settings.visualOffset || 0) / 1000;
    const songNow = this.songAt(now - vis);
    const c = this.chart;
    const seg = this.segAt(now);
    // autoplay
    if (this._auto && this._auto.length) {
      const ctxNow = audio.ctx.currentTime;
      while (this._auto.length && this._auto[0].at <= now + 0.004) {
        const { n, seg: sg } = this._auto.shift(); if (!(n.res && n.seg === sg.id)) { this.flash[n.lane] = performance.now(); this.judge(n, 'perfect', 0, sg); }
      }
      void ctxNow;
    }
    // misses
    const songJudge = this.songAt(now - (this.o.settings.inputOffset || 0) / 1000);
    const lim = songJudge - WIN.good * seg.speed;
    for (let i = this.searchFrom(seg.song0 - 0.01); i < c.notes.length; i++) {
      const n = c.notes[i]; if (n.t >= lim) break;
      if (n.lane && !(n.res && n.seg === seg.id) && n.t >= seg.song0 - 0.001) this.judge(n, 'miss', 0, seg);
    }
    // loop pass bookkeeping
    if (this.loop && seg.pass && !seg.counted && now >= seg.ctx0 + 0.15) {
      seg.counted = true;
      const acc = this.pass.n ? this.pass.sum / this.pass.n : 0;
      this.o.onPass && this.o.onPass(this.pass.idx, acc);
      this.pass = { sum: 0, n: 0, idx: this.pass.idx + 1 };
    }
    if (!this.loop && songNow > c.duration + 0.4) { this.finish(); return; }
    this.draw(songNow, seg);
  }

  finish() {
    this.running = false; clearInterval(this.timer); cancelAnimationFrame(this.raf);
    this.stopSources(); setTimeout(() => this.killBus(), 1500);
    this.o.onState && this.o.onState('end');
    this.o.onEnd && this.o.onEnd(this.results());
  }

  results() {
    const c = this.chart, s = this.stats; const N = c.judged.length || 1;
    const acc = s.sum / N;
    const score = this.score();
    const rank = score >= 980000 ? 'SS' : score >= 950000 ? 'S' : score >= 900000 ? 'A' : score >= 800000 ? 'B' : score >= 650000 ? 'C' : 'D';
    const stars = acc >= 0.97 ? 5 : acc >= 0.9 ? 4 : acc >= 0.8 ? 3 : acc >= 0.65 ? 2 : acc >= 0.5 ? 1 : 0;
    const bars = c.bars.map((b, i) => { const x = s.bars[i]; return x && x.n ? x.sum / x.n : null; });
    return { score, rank, stars, acc, ...s, N, bars, full: s.miss === 0 && s.n >= N };
  }

  // ------------------------------------------------ drawing
  draw(songNow, curSeg = null) {
    const segId = curSeg ? curSeg.id : (this.segs && this.segs.length ? this.segs[this.segs.length - 1].id : -2);
    const g = this.g, W = this.W, H = this.H, dpr = this.dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const c = this.chart;
    const look = 1.7 / (this.o.settings.noteSpeed || 1);
    const sp = (this.segs && this.segs.length) ? this.segs[this.segs.length - 1].speed : this.speed || 1;
    const lookSong = look * sp;
    const n = LANES.length; const cx = this.cx; const Wb = this.Wb;
    const xAt = (lane, d, edge = 0) => { const { s } = this.proj(d); return cx + ((lane + edge) / n - 0.5) * Wb * s; };
    const now = performance.now();

    // highway floor
    const top = this.proj(1);
    g.beginPath();
    g.moveTo(cx - Wb * top.s / 2, top.y); g.lineTo(cx + Wb * top.s / 2, top.y);
    g.lineTo(cx + Wb / 2, this.hitY); g.lineTo(cx + Wb / 2, H); g.lineTo(cx - Wb / 2, H); g.lineTo(cx - Wb / 2, this.hitY); g.closePath();
    const floor = g.createLinearGradient(0, top.y, 0, H);
    floor.addColorStop(0, 'rgba(255,255,255,0)'); floor.addColorStop(0.3, 'rgba(255,255,255,0.9)'); floor.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = floor; g.fill();

    // lane tints + flashes
    LANES.forEach((L, i) => {
      const fl = this.flash[L.id] ? Math.max(0, 1 - (now - this.flash[L.id]) / 180) : 0;
      g.beginPath();
      g.moveTo(xAt(i, 1), top.y); g.lineTo(xAt(i, 1, 1), top.y); g.lineTo(xAt(i, 0, 1), this.hitY); g.lineTo(xAt(i, 0, 1), H); g.lineTo(xAt(i, 0), H); g.lineTo(xAt(i, 0), this.hitY); g.closePath();
      const gr = g.createLinearGradient(0, top.y, 0, this.hitY);
      gr.addColorStop(0, hexA(L.color, 0)); gr.addColorStop(1, hexA(L.color, 0.1 + fl * 0.35));
      g.fillStyle = gr; g.fill();
    });
    // lane dividers
    g.lineWidth = 1;
    for (let i = 0; i <= n; i++) {
      g.beginPath(); g.moveTo(xAt(0, 1, i), top.y); g.lineTo(xAt(0, 0, i), this.hitY); g.lineTo(xAt(0, 0, i), H);
      g.strokeStyle = i === 0 || i === n ? 'rgba(36,34,44,0.22)' : 'rgba(36,34,44,0.07)'; g.lineWidth = i === 0 || i === n ? 3 : 1; g.stroke();
    }

    if (c) {
      const lr = this.loopRange();
      // beat & bar lines
      const firstBeat = Math.floor((songNow - 0.2) / c.beat) * c.beat;
      for (let t = firstBeat; t < songNow + lookSong; t += c.beat) {
        let tt = t; if (lr && tt >= lr.b - 1e-6) tt = lr.a + (tt - lr.b);
        const d = (t - songNow) / lookSong; if (d < -0.05 || d > 1) continue;
        const { s, y } = this.proj(d);
        const bi = barAt(c, tt); const onBar = c.bars[bi] && Math.abs(c.bars[bi].t - tt) < 0.003;
        g.beginPath(); g.moveTo(cx - Wb * s / 2, y); g.lineTo(cx + Wb * s / 2, y);
        g.strokeStyle = onBar ? 'rgba(36,34,44,0.2)' : 'rgba(36,34,44,0.07)'; g.lineWidth = onBar ? 2 * s : 1; g.stroke();
        if (onBar && s > 0.55) { g.fillStyle = 'rgba(36,34,44,0.35)'; g.font = `${Math.round(11 * s)}px ui-monospace, SFMono-Regular, Menlo, monospace`; g.textAlign = 'right'; g.fillText(String(bi + 1), cx - Wb * s / 2 - 8, y + 4); }
      }
      // notes (furthest first). If looping, also show the start of the next pass.
      const list = [];
      const from = this.searchFrom(songNow - 0.25);
      for (let i = from; i < c.notes.length; i++) {
        const nn = c.notes[i]; if (nn.t > songNow + lookSong) break;
        if (lr && nn.t >= lr.b - 1e-6) break;
        if (!nn.lane) continue;
        if (nn.res && nn.seg === segId && nn.res !== 'miss') continue;
        list.push([nn, nn.t]);
      }
      if (lr && songNow + lookSong > lr.b) {
        const extra = songNow + lookSong - lr.b;
        for (let i = this.searchFrom(lr.a); i < c.notes.length; i++) {
          const nn = c.notes[i]; if (nn.t > lr.a + extra) break; if (nn.lane) list.push([nn, lr.b + (nn.t - lr.a), true]);
        }
      }
      list.sort((a, b) => b[1] - a[1]);
      for (const [nn, t, fresh] of list) {
        const d = (t - songNow) / lookSong; if (d < -0.1 || d > 1.02) continue;
        const { s, y } = this.proj(d);
        const fade = d > 0.85 ? (1.02 - d) / 0.17 : 1;
        const missed = !fresh && nn.res === 'miss' && nn.seg === segId;
        g.globalAlpha = Math.max(0, Math.min(1, fade)) * (missed ? 0.28 : 1);
        if (nn.lane === 'kick') this.drawKick(y, s, nn.vel);
        else {
          const li = LANES.findIndex((L) => L.id === nn.lane);
          const x0 = xAt(li, d), x1 = xAt(li, d, 1);
          this.drawGem(LANES[li], nn.inst, (x0 + x1) / 2, y, (x1 - x0) * 0.84, s, nn.vel);
        }
        g.globalAlpha = 1;
      }
    }

    // song progress, a slim bar just above the far end of the highway
    if (c && c.duration > 0 && !this.loop) {
      const w = Wb * top.s; const x = cx - w / 2; const y = Math.max(6, top.y - 16); const f = Math.max(0, Math.min(1, songNow / c.duration));
      g.fillStyle = 'rgba(36,34,44,0.08)'; roundRect(g, x, y, w, 6, 3); g.fill();
      if (f > 0) { const pg = g.createLinearGradient(x, 0, x + w, 0); pg.addColorStop(0, '#2f7bff'); pg.addColorStop(0.5, '#8a63ff'); pg.addColorStop(1, '#ff5d55'); g.fillStyle = pg; roundRect(g, x, y, Math.max(6, w * f), 6, 3); g.fill(); }
    }

    // count-in: 4, 3, 2, 1 popping in the middle of the highway
    if (c && songNow < 0 && songNow > -c.beat * 4 - 0.05) {
      const k = Math.ceil(-songNow / c.beat - 1e-6); const fr = 1 - ((-songNow / c.beat) - (k - 1));
      const pop = fr < 0.18 ? 0.6 + (fr / 0.18) * 0.55 : 1.15 - Math.min(1, (fr - 0.18) / 0.3) * 0.15;
      const size = Math.min(this.W, this.H) * 0.16 * pop;
      g.save(); g.globalAlpha = Math.max(0, 1 - Math.max(0, fr - 0.6) / 0.4);
      g.font = `900 ${Math.round(size)}px Nunito, "M PLUS Rounded 1c", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const cols = ['#2f7bff', '#1fcf9c', '#ffb81c', '#ff5d55']; const y = this.hitY * 0.46;
      g.lineWidth = size * 0.12; g.strokeStyle = '#ffffff'; g.lineJoin = 'round'; g.strokeText(String(k), cx, y);
      g.fillStyle = cols[(4 - k) % 4]; g.fillText(String(k), cx, y);
      g.restore();
    }

    // hit line and targets
    const hy = this.hitY;
    g.lineWidth = 4; g.strokeStyle = 'rgba(36,34,44,0.75)'; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - Wb / 2, hy); g.lineTo(cx + Wb / 2, hy); g.stroke();
    const kf = this.flash.kick ? Math.max(0, 1 - (now - this.flash.kick) / 160) : 0;
    if (kf > 0) { g.fillStyle = hexA(KICK.color, 0.35 * kf); g.fillRect(cx - Wb / 2, hy - 7, Wb, 14); }
    LANES.forEach((L, i) => {
      const x = cx + ((i + 0.5) / n - 0.5) * Wb; const r = Math.min(Wb / n * 0.36, 30);
      const fl = this.flash[L.id] ? Math.max(0, 1 - (now - this.flash[L.id]) / 160) : 0;
      g.beginPath(); g.arc(x, hy, r, 0, Math.PI * 2);
      g.fillStyle = fl > 0 ? hexA(L.color, 0.35 + fl * 0.5) : '#ffffff'; g.fill();
      g.lineWidth = 4; g.strokeStyle = L.color; g.stroke();
    });

    // bursts
    this.fx = this.fx.filter((f) => now - f.at < 420);
    for (const f of this.fx) {
      const k = (now - f.at) / 420;
      if (f.lane === 'kick') { g.fillStyle = hexA(f.color, 0.28 * (1 - k)); g.fillRect(cx - Wb / 2, hy - 30 * k - 4, Wb, 8 + 60 * k); continue; }
      const i = LANES.findIndex((L) => L.id === f.lane); const x = cx + ((i + 0.5) / n - 0.5) * Wb;
      g.beginPath(); g.arc(x, hy, 18 + k * (f.big ? 52 : 36), 0, Math.PI * 2);
      g.strokeStyle = hexA(f.color, 0.8 * (1 - k)); g.lineWidth = 3 * (1 - k) + 1; g.stroke();
      if (f.big) { g.beginPath(); g.arc(x, hy, 8 + k * 20, 0, Math.PI * 2); g.fillStyle = hexA(f.color, 0.3 * (1 - k)); g.fill(); }
    }

  }

  drawKick(y, s, vel) {
    const g = this.g; const w = this.Wb * s; const h = Math.max(5, 12 * s);
    const x = this.cx - w / 2;
    g.fillStyle = hexA(KICK.color, 0.18); g.fillRect(x, y - h * 1.2, w, h * 2.4);
    g.fillStyle = KICK.color; roundRect(g, x + 2, y - h / 2, w - 4, h, h / 2); g.fill();
    g.lineWidth = Math.max(1.5, 2 * s); g.strokeStyle = '#ffffff'; g.stroke();
    void vel;
  }

  drawGem(L, inst, x, y, w, s, vel) {
    const g = this.g; const ghost = vel < 0.5; const accent = vel >= 0.95;
    const h = Math.max(7, (ghost ? 13 : 20) * s); const ww = w * (ghost ? 0.62 : 1);
    const cym = L.id === 'cr' || L.id === 'hh' || L.id === 'rd';
    if (!this.o.settings.reduceFx) { g.shadowColor = 'rgba(60,40,20,0.25)'; g.shadowBlur = 0; g.shadowOffsetY = 3 * s; }
    if (cym) {
      // cymbals: a flat diamond-ended capsule
      g.beginPath();
      g.moveTo(x - ww / 2, y); g.lineTo(x - ww / 2 + h, y - h / 2); g.lineTo(x + ww / 2 - h, y - h / 2); g.lineTo(x + ww / 2, y);
      g.lineTo(x + ww / 2 - h, y + h / 2); g.lineTo(x - ww / 2 + h, y + h / 2); g.closePath();
    } else { roundRect(g, x - ww / 2, y - h / 2, ww, h, h / 2.2); }
    const gr = g.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    gr.addColorStop(0, mix(L.color, '#ffffff', 0.2)); gr.addColorStop(1, L.color);
    g.fillStyle = gr; g.fill();
    g.shadowOffsetY = 0;
    g.lineWidth = Math.max(1.5, 2.5 * s); g.strokeStyle = '#ffffff'; g.stroke();
    // inner mark: open hat = ring, ride bell = dot, rim = line
    g.fillStyle = '#ffffff'; g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(1, 2 * s);
    if (inst === 'hho') { g.beginPath(); g.arc(x, y, h * 0.28, 0, Math.PI * 2); g.stroke(); }
    else if (inst === 'bell') { g.beginPath(); g.arc(x, y, h * 0.2, 0, Math.PI * 2); g.fill(); }
    else if (inst === 'rim') { g.fillRect(x - ww * 0.3, y - 1, ww * 0.6, 2); }
    if (accent) { g.beginPath(); g.arc(x - ww / 2 + h * 0.7, y, h * 0.16, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill(); }
  }
}

function roundRect(g, x, y, w, h, r) {
  w = Math.max(0, w); h = Math.max(0, h);
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function mix(a, b, k) {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((A >> s) & 255) * (1 - k) + ((B >> s) & 255) * k);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
