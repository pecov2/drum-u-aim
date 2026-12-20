import { audio, ensure, loadKit, hit, click, setVolume, setReverb, audibleAt, audibleNow } from './audio.js?v=17';
import { KITS } from './kits.js?v=17';
import { onHit, emit, midi, connectMidi, resetMap, saveMap, KEY_LABEL } from './input.js?v=17';
import { KitView, PADS } from './kitview.js?v=17';
import { songArt, lessonArt } from './art.js?v=17';
import { SONGS, LEVELS, PACKS } from './songs.js?v=17';
import { buildSong, chartFromMidi, chartFromDotChart, writeMidi, LANES, KICK, GM, DIFFS, withDifficulty } from './chart.js?v=17';
import { Game, JUDGE_LABEL } from './game.js?v=17';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ------------------------------------------------ settings & records
const SKEY = 'uaim.drum.settings.v1', BKEY = 'uaim.drum.best.v1';
const DEFAULTS = { kit: 'studio', volMaster: 0.8, volDrums: 0.9, volMusic: 0.75, volClick: 0.6, guide: 0, reverb: 1, inputOffset: 0, visualOffset: 0, noteSpeed: 1, easy: false, hitSound: true, metronome: false, countIn: true, reduceFx: false, showTiming: true, autoTempo: true, trackOffset: 0, bpm: 100 };
const settings = { ...DEFAULTS, ...safeJSON(localStorage.getItem(SKEY)) };
const best = safeJSON(localStorage.getItem(BKEY)) || {};
function safeJSON(s) { try { return JSON.parse(s) || {}; } catch (e) { return {}; } }
function save() { localStorage.setItem(SKEY, JSON.stringify(settings)); }
function saveBest() { localStorage.setItem(BKEY, JSON.stringify(best)); }
document.documentElement.classList.toggle('reduce-fx', !!settings.reduceFx);

// ------------------------------------------------ audio unlock
let unlocked = false;
async function unlock() {
  if (unlocked) { ensure(); return; }
  unlocked = true;
  ensure();
  applyVolumes();
  document.body.classList.add('loading-kit');
  await loadKit(settings.kit);
  document.body.classList.remove('loading-kit');
  $('#tapToStart')?.classList.add('gone');
}
function applyVolumes() {
  if (!audio.ctx) return;
  setVolume('master', settings.volMaster); setVolume('drums', settings.volDrums); setVolume('music', settings.volMusic); setVolume('click', settings.volClick); setVolume('guide', settings.guide);
  setReverb(settings.reverb);
}
// The first touch anywhere wakes audio (browsers require a gesture).
['pointerdown', 'keydown', 'touchend', 'click'].forEach((t) => window.addEventListener(t, () => { unlock(); }, { capture: true, passive: true }));
// After a control is used with the mouse or a finger, give the keyboard back to the drums.
document.addEventListener('change', (e) => { if (e.target.closest('.g-ctrl, .toolbar') && e.target.tagName !== 'INPUT') e.target.blur(); });
document.addEventListener('click', (e) => { const c = e.target.closest('.g-ctrl button, .g-ctrl input, .toolbar button, .toolbar input[type=checkbox], .veil button, .chip'); if (c && e.detail > 0) setTimeout(() => c.blur(), 0); });
document.addEventListener('pointerup', (e) => { const r = e.target.closest('.toolbar input[type=range]'); if (r) setTimeout(() => r.blur(), 0); });

// ------------------------------------------------ views
const views = ['play', 'songs', 'lessons', 'settings', 'game'];
let view = 'play';
function show(v) {
  if (!views.includes(v)) v = 'play';
  if (view === 'game' && v !== 'game') leaveGame();
  view = v;
  for (const x of views) $(`#view-${x}`).hidden = x !== v;
  $$('.tabs a').forEach((a) => a.setAttribute('aria-current', a.dataset.view === v || (v === 'game' && a.dataset.view === (current?.kind === 'lesson' ? 'lessons' : 'songs')) ? 'page' : 'false'));
  document.body.dataset.view = v;
  moveTabInd();
  if (v === 'play') requestAnimationFrame(() => kit.intro());
  if (v === 'songs' || v === 'lessons') renderLists();
  if (v === 'settings') renderSettings();
  window.scrollTo(0, 0);
}
// the blue pill under the tabs slides to the current one
function moveTabInd() {
  const nav = $('.tabs'); const ind = $('.tab-ind'); const a = $('.tabs a[aria-current="page"]');
  if (!nav || !ind || !a) return;
  ind.style.width = a.offsetWidth + 'px'; ind.style.transform = `translateX(${a.offsetLeft}px)`;
  if (!nav.classList.contains('ready')) requestAnimationFrame(() => nav.classList.add('ready'));
}
window.addEventListener('resize', moveTabInd);
document.fonts?.ready.then(moveTabInd);
function route() {
  const h = location.hash.slice(1);
  if (h.startsWith('game/')) { const s = SONGS.find((x) => x.id === h.slice(5)); if (s) { openSong(s); return; } location.hash = 'songs'; return; }
  if (h === 'game') { show(current ? 'game' : 'songs'); return; }
  show(h || 'play');
}
window.addEventListener('hashchange', route);

// ------------------------------------------------ hits from any source
const kit = new KitView($('#kit'), (inst, vel, ts) => { unlock(); emit(inst, vel, ts, 'pointer'); });
onHit((inst, vel, ts, source) => {
  if (!audio.ctx) return;
  if (source !== 'midi' || settings.hitSound) hit(inst, vel);
  if (view === 'play') { kit.flash(inst, vel); if (source !== 'demo') kit.woke(); }
  if (view === 'game') game.input(inst, vel, ts);
  if (calib.active) calib.tap(ts);
  if (rec.state === 'rec') rec.add(inst, vel, ts);
  if (view === 'settings') { const row = $(`#maprow-${inst}`); if (row) { row.classList.remove('lit'); void row.offsetWidth; row.classList.add('lit'); } }
});

const JSHORT = { cr: 'クラ', hh: 'ハット', sn: 'スネア', t1: 'タム1', t2: 'タム2', t3: 'フロア', rd: 'ライド' };

// keep the kit and its toolbar on one screen, whatever the toolbar's height
(function fitToolbar() {
  const tb = $('#view-play .toolbar'); if (!tb) return;
  const set = () => { if (tb.offsetHeight) document.documentElement.style.setProperty('--tb', tb.offsetHeight + 'px'); };
  new ResizeObserver(set).observe(tb); set();
  const edge = () => tb.classList.toggle('end', tb.scrollLeft + tb.clientWidth >= tb.scrollWidth - 4);
  tb.addEventListener('scroll', edge, { passive: true }); new ResizeObserver(edge).observe(tb); edge();
}());

// ------------------------------------------------ demo groove on the stage
const demo = {
  on: false, timers: [], bus: null,
  // [eighth index, voice, velocity] for 4 bars of 8ths at 112 BPM, then a closing crash
  notes() {
    const ev = [];
    for (let bar = 0; bar < 4; bar++) {
      const b = bar * 8;
      for (let e = 0; e < 8; e++) {
        if (bar === 3 && e >= 4) continue;
        ev.push([b + e, bar === 0 && e === 0 ? 'crash' : 'hhc', e % 2 ? 0.55 : 0.8]);
      }
      [0, 4, 5].forEach((e) => { if (!(bar === 3 && e >= 4)) ev.push([b + e, 'kick', 0.9]); });
      if (bar === 1) ev.push([b + 7, 'kick', 0.7]);
      [2, 6].forEach((e) => { if (!(bar === 3 && e >= 4)) ev.push([b + e, 'snare', 0.92]); });
      if (bar === 2) ev.push([b + 5.5, 'snare', 0.35]);
    }
    [['snare', 0.8], ['snare', 0.7], ['tom1', 0.85], ['tom1', 0.75], ['tom2', 0.85], ['tom2', 0.75], ['tom3', 0.9], ['tom3', 0.85]]
      .forEach(([v, g], i) => ev.push([28 + i * 0.5, v, g]));
    ev.push([32, 'crash', 1], [32, 'kick', 1]);
    return ev;
  },
  async start() {
    await unlock(); await loadKit(settings.kit);
    this.on = true; this.ui();
    const ctx = audio.ctx; this.bus = ctx.createGain(); this.bus.connect(audio.drums);
    const step = 60 / 112 / 2; const t0 = ctx.currentTime + 0.12; const lat = (ctx.outputLatency || 0) * 1000;
    let last = 0;
    for (const [e, v, g] of this.notes()) {
      const at = e * step; last = Math.max(last, at);
      hit(v, g, t0 + at, this.bus);
      this.timers.push(setTimeout(() => { if (view === 'play') kit.flash(v, g); }, (0.12 + at) * 1000 + lat));
    }
    this.timers.push(setTimeout(() => this.stop(), (last + 1.4) * 1000));
  },
  stop() {
    this.timers.forEach(clearTimeout); this.timers = [];
    if (this.bus) { const b = this.bus; this.bus = null; try { b.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.03); setTimeout(() => b.disconnect(), 400); } catch { /* gone */ } }
    this.on = false; this.ui();
  },
  ui() {
    const b = $('#demoBtn'); if (!b) return;
    b.classList.toggle('on', this.on); b.setAttribute('aria-pressed', String(this.on));
    b.querySelector('span').textContent = this.on ? 'ストップ' : 'デモを聴く';
  },
};
$('#demoBtn')?.addEventListener('click', () => { if (demo.on) demo.stop(); else demo.start(); });
window.addEventListener('hashchange', () => { if (demo.on) demo.stop(); });

// ------------------------------------------------ gentle reveal of the page below the kit
(function reveal() {
  const els = $$('.about .kicker, .about h1, .about .lead, .about .cta, .features section, .keys-help, .faq');
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  els.forEach((el, i) => { el.classList.add('reveal'); el.style.setProperty('--rd', `${(i % 3) * 70}ms`); });
  const io = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }, { rootMargin: '0px 0px -8% 0px' });
  els.forEach((el) => io.observe(el));
}());

// ------------------------------------------------ header: kit + MIDI
function renderKitPicker() {
  const html = Object.entries(KITS).map(([id, k]) => `<button type="button" class="chip${id === settings.kit ? ' on' : ''}" data-kit="${id}" title="${esc(k.desc)}">${esc(k.name)}</button>`).join('');
  $$('.kit-picker').forEach((el) => { el.innerHTML = html; });
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-kit]'); if (!b) return;
  settings.kit = b.dataset.kit; save(); renderKitPicker();
  await unlock(); await loadKit(settings.kit); applyVolumes();
  hit('snare', 0.9); setTimeout(() => hit('kick', 0.9), 140); setTimeout(() => hit('crash', 0.8), 280);
});
renderKitPicker();

function midiPill() {
  const el = $('#midiPill'); const n = midi.inputs.length;
  el.classList.toggle('on', n > 0);
  el.innerHTML = n ? `<i></i>${esc(midi.inputs[0].name || '電子ドラム')}${n > 1 ? ` ほか${n - 1}` : ''}` : '<i></i>電子ドラムをつなぐ';
}
$('#midiPill').addEventListener('click', async () => {
  if (midi.inputs.length) { location.hash = 'settings'; return; }
  try { await connectMidi(); midiPill(); toast(midi.inputs.length ? `${midi.inputs[0].name} をつなぎました` : 'MIDI機器が見つかりません。USBでつないでからもう一度押してください'); }
  catch (err) { toast(err.message || 'MIDIを使えませんでした'); }
});
midi.listeners.add((type) => { midiPill(); if (view === 'settings') updateMidiPanel(type); });
midiPill();

// ------------------------------------------------ volume sliders anywhere (data-vol)
function syncVolUI() {
  for (const el of $$('[data-vol]')) { const k = el.dataset.vol; if (document.activeElement !== el) el.value = settings[k]; }
  for (const el of $$('[data-volout]')) el.textContent = Math.round(settings[el.dataset.volout] * 100) + '%';
}
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-vol]'); if (!el) return;
  settings[el.dataset.vol] = +el.value; save(); ensure(); applyVolumes(); syncVolUI();
});
document.addEventListener('pointerup', (e) => { const r = e.target.closest('[data-vol]'); if (r) setTimeout(() => r.blur(), 0); });
$('#volBtn').addEventListener('click', (e) => { e.stopPropagation(); const p = $('#volPop'); p.hidden = !p.hidden; $('#volBtn').setAttribute('aria-expanded', String(!p.hidden)); syncVolUI(); });
document.addEventListener('pointerdown', (e) => { const p = $('#volPop'); if (!p.hidden && !e.target.closest('#volPop, #volBtn')) { p.hidden = true; $('#volBtn').setAttribute('aria-expanded', 'false'); } });
syncVolUI();

// ------------------------------------------------ free play: metronome
const metro = {
  on: false, next: 0, beat: 0, timer: 0,
  start() { ensure(); this.on = true; this.beat = 0; this.next = audio.ctx.currentTime + 0.08; clearInterval(this.timer); this.timer = setInterval(() => this.tick(), 25); this.tick(); this.ui(); },
  stop() { this.on = false; clearInterval(this.timer); this.ui(); },
  tick() {
    const spb = 60 / settings.bpm;
    while (this.next < audio.ctx.currentTime + 0.12) {
      click(this.beat % 4 === 0 ? 'hi' : 'lo', this.next);
      const b = this.beat % 4, at = this.next;
      setTimeout(() => { const d = $$('#metroDots i'); d.forEach((x, i) => x.classList.toggle('on', i === b)); }, Math.max(0, (at - audio.ctx.currentTime) * 1000));
      this.next += spb; this.beat++;
    }
  },
  ui() { $('#metroBtn').classList.toggle('on', this.on); $('#metroBtn').setAttribute('aria-pressed', this.on); if (!this.on) $$('#metroDots i').forEach((x) => x.classList.remove('on')); },
};
const bpmIn = $('#bpm'), bpmOut = $('#bpmOut');
bpmIn.value = settings.bpm; bpmOut.textContent = settings.bpm;
bpmIn.addEventListener('input', () => { settings.bpm = +bpmIn.value; bpmOut.textContent = settings.bpm; save(); });
$('#metroBtn').addEventListener('click', async () => { await unlock(); metro.on ? metro.stop() : metro.start(); });
let taps = [];
$('#tapTempo').addEventListener('click', () => {
  const now = performance.now(); taps = taps.filter((t) => now - t < 2500); taps.push(now);
  if (taps.length >= 3) { const iv = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); settings.bpm = Math.max(40, Math.min(240, Math.round(60000 / iv))); bpmIn.value = settings.bpm; bpmOut.textContent = settings.bpm; save(); }
});

// ------------------------------------------------ free play: recorder
const rec = {
  state: 'idle', hits: [], t0: 0, timers: [],
  start() {
    ensure(); this.hits = []; this.t0 = performance.now(); this.state = 'rec'; this.ui();
    if (!metro.on && $('#recWithClick').checked) metro.start();
  },
  add(inst, vel, ts) { this.hits.push({ t: (ts - this.t0) / 1000, inst, vel }); $('#recInfo').textContent = `${this.hits.length}打`; },
  stop() {
    if (this.state === 'rec') { const first = this.hits.length ? this.hits[0].t : 0; const lead = Math.max(0, first - 0.05); this.hits.forEach((h) => { h.t -= lead; }); }
    this.state = 'idle'; this.timers.forEach(clearTimeout); this.timers = []; this.ui();
  },
  play() {
    if (!this.hits.length) return; ensure(); this.state = 'play'; this.ui();
    const t0 = audio.ctx.currentTime + 0.1;
    for (const h of this.hits) {
      hit(h.inst, h.vel, t0 + h.t);
      this.timers.push(setTimeout(() => kit.flash(h.inst, h.vel), (h.t + 0.1) * 1000 + (audio.ctx.outputLatency || 0) * 1000));
    }
    const end = this.hits[this.hits.length - 1].t; this.timers.push(setTimeout(() => this.stop(), (end + 0.6) * 1000));
  },
  ui() {
    $('#recBtn').classList.toggle('on', this.state === 'rec');
    $('#recBtn span').textContent = this.state === 'rec' ? '止める' : '録音';
    $('#recPlay').disabled = !this.hits.length || this.state === 'rec';
    $('#recPlay span').textContent = this.state === 'play' ? '止める' : '再生';
    $('#recSave').disabled = !this.hits.length || this.state === 'rec';
    if (this.state !== 'rec') $('#recInfo').textContent = this.hits.length ? `${this.hits.length}打・${(this.hits[this.hits.length - 1].t).toFixed(1)}秒` : '';
  },
};
$('#recBtn').addEventListener('click', async () => { await unlock(); rec.state === 'rec' ? rec.stop() : rec.start(); });
$('#recPlay').addEventListener('click', () => { rec.state === 'play' ? rec.stop() : rec.play(); });
$('#recSave').addEventListener('click', () => {
  const bytes = writeMidi(rec.hits, metro.on || $('#recWithClick').checked ? settings.bpm : 120);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'audio/midi' }));
  a.download = `u-aim-drum-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.mid`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
});
rec.ui();

// ------------------------------------------------ song & lesson lists
function stars(n) { return '<span class="lv" aria-label="難しさ' + n + '">' + '●'.repeat(n) + '<i>' + '●'.repeat(5 - n) + '</i></span>'; }
function fmtTime(s) { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
const chartCache = {};
function chartOf(song, diff = 'hard') {
  const base = chartCache[song.id] || (chartCache[song.id] = buildSong(song));
  if (diff === 'hard') return base;
  const k = song.id + '@' + diff; return chartCache[k] || (chartCache[k] = withDifficulty(base, diff));
}
const DIFF_NAME = Object.fromEntries(DIFFS.map((d) => [d.id, d.name]));
const bestKey = (id, diff) => (diff === 'hard' ? id : `${id}@${diff}`);
function defaultDiff(song) { return (settings.diffs && settings.diffs[song.id]) || (song.kind === 'lesson' ? 'hard' : 'normal'); }
function bestBadge(id) {
  // the best score over all difficulties, labelled with its difficulty
  let b = null, dn = '';
  for (const d of DIFFS) { const x = best[bestKey(id, d.id)]; if (x && x.score != null && (!b || b.score == null || x.score > b.score)) { b = x; dn = d.name; } else if (x && !b) { b = x; dn = d.name; } }
  if (!b) return '';
  if (b.score == null) return `<span class="best">練習ベスト ${Math.round((b.loopBest || 0) * 100)}%</span>`;
  return `<span class="best rank-${b.rank}"><small>${dn}</small>${b.rank}<small>${b.score.toLocaleString()}</small></span>`;
}
function songCard(s) {
  const c = chartOf(s); const ce = chartOf(s, 'easy');
  return `<a class="song-card" href="#game/${s.id}" style="--hue:${s.hue ?? lessonHue(s)}">
    <span class="sc-art" aria-hidden="true">${s.kind === 'lesson' ? lessonArt(chartOf(s, 'hard')) : songArt(s)}</span>
    <span class="sc-body">
      <span class="sc-top">${s.genre ? `<em>${esc(s.genre)}</em>` : `<em>Lv.${s.level} ${LEVELS[s.level]}</em>`}${stars(s.level)}</span>
      <strong>${esc(s.title)}</strong>
      <span class="sc-desc">${esc(s.desc)}</span>
      <span class="sc-meta"><span>BPM ${s.bpm}</span><span>${fmtTime(c.duration)}</span><span title="かんたん〜むずかしい">${ce.judged.length}〜${c.judged.length}ノーツ</span>${bestBadge(s.id)}</span>
    </span>
  </a>`;
}
function lessonHue(s) { const base = [0, 172, 38, 330, 262, 12][s.level] || 200; const n = +(s.id.split('-')[1] || 1); return (base + (n - 1) * 18) % 360; }
let songLevel = 0; // 0 = every level
function renderSongFilter() {
  const all = SONGS.filter((s) => s.kind === 'song');
  const chips = [[0, `すべて <small>${all.length}</small>`], ...[1, 2, 3, 4, 5].map((l) => [l, `${'★'.repeat(l)} <small>${all.filter((s) => s.level === l).length}</small>`])];
  $('#songFilter').innerHTML = chips.map(([l, t]) => `<button type="button" class="chip${l === songLevel ? ' on' : ''}" data-level="${l}" aria-pressed="${l === songLevel}"${l ? ` aria-label="難しさ${l}"` : ''}>${t}</button>`).join('');
}
document.addEventListener('click', (e) => { const b = e.target.closest('#songFilter [data-level]'); if (!b) return; songLevel = +b.dataset.level; renderLists(); });
function renderLists() {
  renderSongFilter();
  $('#songList').innerHTML = PACKS.map((p) => {
    const list = SONGS.filter((s) => s.kind === 'song' && s.pack === p.id && (!songLevel || s.level === songLevel)).sort((a, b) => a.level - b.level);
    if (!list.length) return '';
    return `<section class="pack"><div class="pack-head"><h3>${esc(p.name)}</h3><span>${list.length}曲</span></div><p>${esc(p.desc)}</p><div class="cards">${list.map(songCard).join('')}</div></section>`;
  }).join('');
  const lv = {}; SONGS.filter((s) => s.kind === 'lesson').forEach((s) => (lv[s.level] = lv[s.level] || []).push(s));
  $('#lessonList').innerHTML = Object.entries(lv).map(([l, arr]) => `<section class="lesson-level"><h3><span>Lv.${l}</span>${LEVELS[l]}</h3><div class="cards">${arr.map(songCard).join('')}</div></section>`).join('');
}

// ------------------------------------------------ game
let current = null; // song object (or imported pseudo-song)
let wakeLock = null;
const game = new Game($('#highway'), {
  settings,
  onLayout: placeLanePads,
  onState: (st) => { $('#playBtn').classList.toggle('playing', st === 'play'); $('#playBtn').setAttribute('aria-label', st === 'play' ? '一時停止' : '再開'); $('#pauseVeil').hidden = st !== 'pause'; },
  onJudge: (res, s) => hud(s),
  onPass: (idx, acc) => {
    const id = bestKey(current.id, curDiff); const pct = Math.round(acc * 100);
    $('#passInfo').innerHTML = `${idx}周目 <b>${pct}%</b>`;
    if (!game.usedAuto) { const b = best[id] || (best[id] = {}); if (b.loopBest == null || acc > b.loopBest) { b.loopBest = acc; saveBest(); } }
    if (settings.autoTempo && acc >= 0.9 && game.speed < 1 - 1e-6) {
      const ns = Math.min(1, Math.round((game.speed + 0.05) * 100) / 100); game.setSpeed(ns); setSpeedUI(ns);
      toast(`${pct}%でクリア。テンポを${Math.round(ns * 100)}%に上げます`);
    } else toast(`${idx}周目 ${pct}%`);
  },
  onEnd: (r) => showResults(r),
});

function placeLanePads(rect) {
  const box = $('#lanePads'); if (!box) return;
  if (!box.childElementCount) {
    box.innerHTML = LANES.map((L) => `<button type="button" class="lane-pad" data-inst="${L.inst[0]}" style="--c:${L.color}"><b><span class="l">${L.name}</span><span class="s">${JSHORT[L.id]}</span></b><kbd>${KEY_LABEL[L.inst[0]]}</kbd></button>`).join('')
      + `<button type="button" class="lane-pad kick" data-inst="kick" style="--c:${KICK.color}"><b>キック</b><kbd>Space</kbd></button>`;
    box.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.lane-pad'); if (!b) return; e.preventDefault(); unlock();
      emit(b.dataset.inst, 0.9, e.timeStamp, 'pointer');
      b.animate([{ background: 'color-mix(in srgb, var(--c) 55%, transparent)' }, { background: 'color-mix(in srgb, var(--c) 12%, transparent)' }], { duration: 220 });
    });
  }
  box.style.setProperty('--left', rect.left + 'px'); box.style.setProperty('--w', rect.width + 'px');
  box.style.setProperty('--top', String(Math.max(0, rect.hitY - 46)));
}

function hud(s) {
  const c = game.chart; if (!c) return;
  const N = c.judged.length || 1;
  const cb = $('#combo'); const prev = +cb.dataset.n || 0;
  cb.textContent = s.combo >= 4 ? s.combo : ''; cb.dataset.n = s.combo;
  if (s.combo > prev && s.combo >= 4 && !settings.reduceFx && cb.animate) {
    const ms = s.combo % 50 === 0;
    cb.animate([{ transform: `translate(-50%, -50%) scale(${ms ? 1.6 : 1.14})` }, { transform: 'translate(-50%, -50%) scale(1)' }], { duration: ms ? 420 : 140, easing: 'cubic-bezier(.2,.9,.3,1.3)' });
  }
  $('#combo').classList.toggle('big', s.combo >= 50);
  $('#score').textContent = game.loop ? '練習' : game.score().toLocaleString();
  $('#acc').textContent = s.n ? `${(s.sum / s.n * 100).toFixed(1)}%` : '—';
  void N;
}

function setSpeedUI(v) { $('#speed').value = String(Math.round(v * 100)); }

let curDiff = 'normal', baseChart = null, curAudio = null;
async function openSong(song, extra = {}) {
  current = song; baseChart = extra.chart || null; curAudio = extra.audioBuf || null;
  curDiff = defaultDiff(song);
  const chart = chartForDiff();
  show('game');
  renderDiffUI();
  $('#gameTitle').textContent = song.title;
  const art = $('#gameArt'); art.style.setProperty('--hue', song.hue ?? (song.kind === 'lesson' ? lessonHue(song) : 210));
  art.innerHTML = song.builtin === false ? songArt({ id: '' }) : song.kind === 'lesson' ? lessonArt(chartOf(song, 'hard')) : songArt(song);
  $('#gameSub').textContent = song.kind === 'lesson' ? `レッスン Lv.${song.level} ・ ${song.desc}` : `${song.genre || song.artist || ''} ・ BPM ${Math.round(chart.bpm)}`;
  // loop: lessons loop the whole thing by default
  const lsel = [$('#loopA'), $('#loopB')];
  lsel[0].innerHTML = chart.bars.map((b, i) => `<option value="${i}">${i + 1}</option>`).join('');
  lsel[1].innerHTML = chart.bars.map((b, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
  lsel[0].value = '0'; lsel[1].value = String(chart.bars.length);
  $('#loopOn').checked = song.kind === 'lesson';
  setSpeedUI(song.kind === 'lesson' && song.level >= 3 ? 0.8 : 1);
  $('#metroOn').checked = !!settings.metronome;
  $('#guideSel').value = String(settings.guide);
  $('#autoOn').checked = false; settings.autoplay = false;
  $('#autoTempo').checked = !!settings.autoTempo;
  $('#passInfo').textContent = '';
  game.load(chart, { speed: +$('#speed').value / 100, loop: loopFromUI(), audioBuf: curAudio });
  syncLoopUI();
  hud(game.stats);
  $('#results').hidden = true; $('#startVeil').hidden = false; $('#pauseVeil').hidden = true;
  $('#startHint').textContent = song.kind === 'lesson' ? '最初に4拍カウントが入ります。ループして何周でも練習できます。' : '最初に4拍カウントが入ります。最後まで叩くと結果が出ます。';
  requestAnimationFrame(() => game.resize());
}
function chartForDiff() {
  if (!baseChart) return chartOf(current, curDiff);
  if (curDiff === 'hard') return baseChart;
  return withDifficulty(baseChart, curDiff);
}
function renderDiffUI() {
  const counts = Object.fromEntries(DIFFS.map((d) => [d.id, (baseChart ? (d.id === 'hard' ? baseChart : withDifficulty(baseChart, d.id)) : chartOf(current, d.id)).judged.length]));
  $('#diffSeg').innerHTML = DIFFS.map((d) => `<button type="button" class="diff-btn${d.id === curDiff ? ' on' : ''}" data-diff="${d.id}" aria-pressed="${d.id === curDiff}"><b>${d.name}</b><small>${counts[d.id]}ノーツ</small></button>`).join('');
  $('#diffCtl').value = curDiff;
}
function setDiff(d) {
  if (d === curDiff) return;
  curDiff = d; settings.diffs = { ...(settings.diffs || {}), [current.id]: d }; save();
  const wasRunning = game.running;
  game.load(chartForDiff(), { speed: +$('#speed').value / 100, loop: loopFromUI(), audioBuf: curAudio });
  renderDiffUI(); hud(game.stats); $('#passInfo').textContent = '';
  $('#results').hidden = true; $('#pauseVeil').hidden = true; $('#startVeil').hidden = false;
  $('#playBtn').classList.remove('playing');
  if (wasRunning) toast(`${DIFF_NAME[d]}に変えました。スタートで始まります`);
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-diff]'); if (b) setDiff(b.dataset.diff); });
$('#diffCtl').addEventListener('change', (e) => setDiff(e.target.value));
function loopFromUI() {
  if (!$('#loopOn').checked) return null;
  let a = +$('#loopA').value, b = +$('#loopB').value; if (b <= a) b = a + 1;
  return { a, b };
}
function syncLoopUI() { $('#loopBox').classList.toggle('on', $('#loopOn').checked); }

async function startGame() {
  await unlock();
  $('#startVeil').hidden = true; $('#results').hidden = true;
  game.loop = loopFromUI(); game.speed = +$('#speed').value / 100;
  game.resetStats(); hud(game.stats); $('#passInfo').textContent = game.loop ? '1周目' : '';
  game.start();
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) { /* not allowed */ }
}
function leaveGame() { game.stop(); try { wakeLock?.release(); } catch (e) { /* */ } wakeLock = null; }

$('#startBtn').addEventListener('click', startGame);
$('#playBtn').addEventListener('click', () => {
  if (!game.running) { startGame(); return; }
  game.paused ? game.resume() : game.pause();
});
$('#restartBtn').addEventListener('click', () => { startGame(); });
$('#resumeBtn').addEventListener('click', () => game.resume());
$('#closeGame').addEventListener('click', () => { location.hash = current?.kind === 'lesson' ? 'lessons' : 'songs'; });
$('#speed').addEventListener('change', () => {
  const v = +$('#speed').value / 100;
  if (game.running && !game.paused) { game.pause(); game.speed = v; game.resume(); } else game.speed = v;
});
for (const id of ['loopOn', 'loopA', 'loopB']) $('#' + id).addEventListener('change', () => {
  syncLoopUI(); const wasRunning = game.running && !game.paused;
  if (wasRunning) game.pause();
  game.loop = loopFromUI();
  if (wasRunning) { game.pauseSong = game.loop ? game.chart.bars[game.loop.a].t : game.pauseSong; game.resume(); }
});
$('#metroOn').addEventListener('change', (e) => { settings.metronome = e.target.checked; save(); });
$('#guideSel').addEventListener('change', (e) => { settings.guide = +e.target.value; save(); ensure(); setVolume('guide', settings.guide); });
$('#autoOn').addEventListener('change', (e) => { settings.autoplay = e.target.checked; if (game.running && !game.paused) { game.pause(); game.resume(); } });
$('#autoTempo').addEventListener('change', (e) => { settings.autoTempo = e.target.checked; save(); });
window.addEventListener('keydown', (e) => {
  if (view !== 'game') return;
  if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); if (!game.running) startGame(); else if (game.paused) game.resume(); }
  if (e.code === 'Escape' || e.code === 'KeyP') { if (game.running) { game.paused ? game.resume() : game.pause(); } }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (view === 'game') game.pause(); if (metro.on) metro.stop(); } });

function showResults(r) {
  try { wakeLock?.release(); } catch (e) { /* */ }
  const id = bestKey(current.id, curDiff); const prev = best[id] || {};
  const counts = current.builtin !== false && !game.usedAuto;
  const isNew = counts && (!prev.score || r.score > prev.score);
  if (counts) {
    best[id] = { ...prev, plays: (prev.plays || 0) + 1 };
    if (isNew) Object.assign(best[id], { score: r.score, rank: r.rank, acc: r.acc, stars: r.stars, date: Date.now() });
    // remember weak bars for the heat map
    best[id].heat = r.bars.map((v, i) => { const o = prev.heat && prev.heat[i]; return v == null ? (o ?? null) : o == null ? v : +(o * 0.5 + v * 0.5).toFixed(3); });
    saveBest();
  }
  const el = $('#results');
  el.innerHTML = `<div class="res-card">
    <p class="res-kicker">${esc(current.title)} ・ ${DIFF_NAME[curDiff]}${game.speed !== 1 ? ` ・ テンポ${Math.round(game.speed * 100)}%` : ''}</p>
    <div class="res-rank rank-${r.rank}">${r.rank}</div>
    <p class="res-score"><span id="resNum">${r.score.toLocaleString()}</span>${isNew ? '<span class="newrec">自己ベスト</span>' : ''}${game.usedAuto ? '<span class="newrec auto">自動演奏(記録なし)</span>' : ''}</p>
    <p class="res-stars" aria-label="星${r.stars}">${Array.from({ length: 5 }, (_, i) => (i < r.stars ? `<b style="--d:${i}">★</b>` : '<i>★</i>')).join('')}</p>
    <dl class="res-grid">
      <div><dt>正確さ</dt><dd>${(r.acc * 100).toFixed(1)}%</dd></div>
      <div><dt>最大コンボ</dt><dd>${r.maxCombo}${r.full ? ' <small>フルコンボ</small>' : ''}</dd></div>
      <div class="j-perfect"><dt>PERFECT</dt><dd>${r.perfect}</dd></div>
      <div class="j-great"><dt>GREAT</dt><dd>${r.great}</dd></div>
      <div class="j-good"><dt>GOOD</dt><dd>${r.good}</dd></div>
      <div class="j-miss"><dt>MISS</dt><dd>${r.miss}</dd></div>
    </dl>
    <p class="res-tend">${tendency(r)}</p>
    <div class="heat" aria-label="小節ごとの出来">${r.bars.map((v, i) => `<i title="${i + 1}小節 ${v == null ? '—' : Math.round(v * 100) + '%'}" style="--v:${v == null ? 1 : v}" class="${v == null ? 'na' : ''}"></i>`).join('')}</div>
    <p class="heat-cap">小節ごとの出来(赤いほど苦手)</p>
    <div class="res-actions">
      <button type="button" class="btn primary" id="again">もう一度</button>
      ${weakSpan(r) ? '<button type="button" class="btn" id="practiceWeak">苦手な所を練習</button>' : ''}
      <button type="button" class="btn ghost" id="toList">曲を選ぶ</button>
    </div>
  </div>`;
  el.hidden = false;
  celebrate(r, isNew);
  $('#again').onclick = startGame;
  $('#toList').onclick = () => { location.hash = current.kind === 'lesson' ? 'lessons' : 'songs'; };
  const ws = weakSpan(r);
  if (ws) $('#practiceWeak').onclick = () => { $('#loopOn').checked = true; $('#loopA').value = ws.a; $('#loopB').value = ws.b; syncLoopUI(); setSpeedUI(0.8); startGame(); };
}
// score counts up, and a good run gets a little confetti
function celebrate(r, isNew) {
  const calm = settings.reduceFx || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm) return;
  const num = $('#resNum'); const t0 = performance.now(); const dur = 900;
  const tick = (now) => { const k = Math.min(1, (now - t0) / dur); const e = 1 - Math.pow(1 - k, 3); num.textContent = Math.round(r.score * e).toLocaleString(); if (k < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  if (!(r.rank === 'S' || r.rank === 'SS' || r.full || isNew)) return;
  const cols = ['#ff5d55', '#2f7bff', '#ffc531', '#1fcf9c', '#8a63ff', '#ff8a3d'];
  for (let i = 0; i < 46; i++) {
    const c = document.createElement('i'); c.className = 'confetti';
    c.style.background = cols[i % cols.length]; c.style.left = (40 + Math.random() * 20) + 'vw';
    if (i % 3 === 0) c.style.borderRadius = '50%';
    document.body.appendChild(c);
    const x = (Math.random() - 0.5) * 520, y = 160 + Math.random() * 360, rot = (Math.random() - 0.5) * 900;
    c.animate([
      { transform: 'translate(0,0) rotate(0)', opacity: 1 },
      { transform: `translate(${x * 0.6}px, ${-120 - Math.random() * 120}px) rotate(${rot / 2}deg)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${x}px, ${y}px) rotate(${rot}deg)`, opacity: 0 },
    ], { duration: 1500 + Math.random() * 900, delay: 250 + Math.random() * 200, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'backwards' }).onfinish = () => c.remove();
  }
}
function tendency(r) {
  const off = r.early + r.late; if (off < 6) return r.miss ? '' : 'タイミングはぴったり。';
  const k = r.early / off;
  if (k > 0.65) return 'ずれた音は「はやい」が多め。少し待ってから叩くイメージで。';
  if (k < 0.35) return 'ずれた音は「おそい」が多め。音を聞いてからではなく、少し先読みして。毎回ずれるなら設定のタイミング調整を。';
  return 'はやい・おそいは半々。テンポを落として練習すると安定します。';
}
function weakSpan(r) {
  const v = r.bars; if (v.length < 6) return null;
  let bestI = -1, bestV = 2;
  for (let i = 0; i + 4 <= v.length; i++) { const w = v.slice(i, i + 4).filter((x) => x != null); if (w.length < 2) continue; const m = w.reduce((a, b) => a + b, 0) / w.length; if (m < bestV) { bestV = m; bestI = i; } }
  return bestI >= 0 && bestV < 0.9 ? { a: bestI, b: bestI + 4 } : null;
}

// ------------------------------------------------ import your own chart
$('#importFiles').addEventListener('change', (e) => importFiles([...e.target.files]));
$('#importFolder').addEventListener('change', (e) => importFiles([...e.target.files]));
async function importFiles(files) {
  if (!files.length) return;
  await unlock();
  const out = $('#importMsg'); out.textContent = '読み込み中…';
  try {
    const chartFile = files.find((f) => /notes\.chart$/i.test(f.name)) || files.find((f) => /\.chart$/i.test(f.name)) || files.find((f) => /notes\.midi?$/i.test(f.name)) || files.find((f) => /\.midi?$/i.test(f.name));
    if (!chartFile) throw new Error('.chart か .mid のファイルを選んでください');
    const ini = files.find((f) => /song\.ini$/i.test(f.name));
    let title = chartFile.name.replace(/\.(chart|midi?)$/i, ''); let delay = 0;
    if (ini) { const t = await ini.text(); const nm = /^\s*name\s*=\s*(.+)$/im.exec(t); if (nm) title = nm[1].trim(); const dl = /^\s*delay\s*=\s*(-?\d+)/im.exec(t); if (dl) delay = +dl[1] / 1000; const ar = /^\s*artist\s*=\s*(.+)$/im.exec(t); if (ar) title += ` / ${ar[1].trim()}`; }
    let chart = /\.chart$/i.test(chartFile.name) ? chartFromDotChart(await chartFile.text(), title) : chartFromMidi(await chartFile.arrayBuffer(), title);
    if (delay) { chart.notes.forEach((n) => { n.t += delay; }); chart.bars.forEach((b) => { b.t += delay; }); chart.duration += delay; }
    // audio: mix every stem, optionally leaving the drums out
    const muteDrums = $('#muteDrumStems').checked;
    const stems = files.filter((f) => /\.(ogg|opus|mp3|wav|m4a|flac)$/i.test(f.name) && !/preview/i.test(f.name) && !(muteDrums && /^drums?(_\d)?\./i.test(f.name)));
    let audioBuf = null;
    if (stems.length) {
      out.textContent = `音源を準備中…(${stems.length}ファイル)`;
      const bufs = [];
      for (const f of stems) { try { bufs.push(await audio.ctx.decodeAudioData(await f.arrayBuffer())); } catch (err) { /* skip unreadable */ } }
      if (bufs.length === 1) audioBuf = bufs[0];
      else if (bufs.length) {
        const len = Math.max(...bufs.map((b) => b.length)); const sr = bufs[0].sampleRate;
        const oc = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, Math.ceil(len * audio.ctx.sampleRate / sr), audio.ctx.sampleRate);
        for (const b of bufs) { const s = oc.createBufferSource(); s.buffer = b; s.connect(oc.destination); s.start(0); }
        audioBuf = await oc.startRendering();
      }
      if (audioBuf) chart.duration = Math.max(chart.duration, audioBuf.duration);
    }
    const song = { id: 'import', kind: 'song', title: chart.title || title, genre: 'インポート', level: 0, desc: '', builtin: false };
    out.textContent = `${chart.judged.length}ノーツを読み込みました${audioBuf ? '(音源あり)' : '(音源なし・お手本の音で練習できます)'}`;
    location.hash = 'game';
    openSong(song, { chart, audioBuf });
    if (!audioBuf) { $('#guideSel').value = '0.35'; settings.guide = 0.35; setVolume('guide', 0.35); }
  } catch (err) { out.textContent = err.message || '読み込めませんでした'; }
  $('#importFiles').value = ''; $('#importFolder').value = '';
}

// ------------------------------------------------ settings
function renderSettings() {
  const f = $('#settingsForm');
  for (const el of $$('[data-set]', f)) {
    const k = el.dataset.set; if (el.type === 'checkbox') el.checked = !!settings[k]; else el.value = settings[k];
    const out = $(`[data-out="${k}"]`); if (out) out.textContent = fmtSetting(k, settings[k]);
  }
  renderMapTable(); updateMidiPanel();
}
function fmtSetting(k, v) {
  if (k === 'inputOffset' || k === 'visualOffset' || k === 'trackOffset') return `${v > 0 ? '+' : ''}${Math.round(k === 'trackOffset' ? v * 1000 : v)}ms`;
  if (k === 'noteSpeed') return `${(+v).toFixed(1)}×`;
  if (/^vol|reverb/.test(k)) return `${Math.round(v * 100)}%`;
  return v;
}
$('#settingsForm').addEventListener('input', (e) => {
  const el = e.target; const k = el.dataset.set; if (!k) return;
  settings[k] = el.type === 'checkbox' ? el.checked : +el.value; save();
  const out = $(`[data-out="${k}"]`); if (out) out.textContent = fmtSetting(k, settings[k]);
  if (k === 'reduceFx') document.documentElement.classList.toggle('reduce-fx', settings.reduceFx);
  applyVolumes(); syncVolUI();
});
$('#resetSettings').addEventListener('click', () => { if (!confirm('設定を最初の状態に戻しますか?(記録は消えません)')) return; Object.assign(settings, DEFAULTS); save(); applyVolumes(); renderSettings(); renderKitPicker(); });
$('#clearRecords').addEventListener('click', () => { if (!confirm('すべての曲の記録を消しますか?')) return; for (const k of Object.keys(best)) delete best[k]; saveBest(); toast('記録を消しました'); });

const MAP_ROWS = ['kick', 'snare', 'rim', 'hhc', 'hho', 'hhp', 'tom1', 'tom2', 'tom3', 'crash', 'ride', 'bell'];
function renderMapTable() {
  const notesFor = (inst) => Object.entries(midi.map).filter(([, v]) => v === inst).map(([n]) => +n).sort((a, b) => a - b);
  $('#mapTable').innerHTML = MAP_ROWS.map((inst) => {
    const p = PADS.find((x) => x.id === inst);
    return `<div class="maprow" id="maprow-${inst}" style="--c:${p.color}">
      <span class="mr-name">${p.label}</span><kbd>${KEY_LABEL[inst]}</kbd>
      <span class="mr-notes">${notesFor(inst).map((n) => `<code>${n}</code>`).join('') || '<em>なし</em>'}</span>
      <button type="button" class="btn small${midi.learn === inst ? ' learning' : ''}" data-learn="${inst}">${midi.learn === inst ? 'パッドを叩いて…' : '割り当て'}</button>
    </div>`;
  }).join('');
}
$('#mapTable').addEventListener('click', (e) => {
  const b = e.target.closest('[data-learn]'); if (!b) return;
  midi.learn = midi.learn === b.dataset.learn ? null : b.dataset.learn; renderMapTable();
  if (midi.learn && !midi.inputs.length) toast('先に「電子ドラムをつなぐ」を押してください');
});
$('#resetMap').addEventListener('click', () => { resetMap(); renderMapTable(); toast('標準(General MIDI)の割り当てに戻しました'); });
$('#connectMidi').addEventListener('click', async () => { try { await connectMidi(); updateMidiPanel(); midiPill(); } catch (err) { toast(err.message); } });
function updateMidiPanel(type) {
  const list = $('#midiDevices');
  list.innerHTML = midi.inputs.length ? midi.inputs.map((i) => `<li><i></i>${esc(i.name || 'MIDI入力')}<small>${esc(i.manufacturer || '')}</small></li>`).join('') : `<li class="none">${navigator.requestMIDIAccess ? (midi.access ? 'つながっている機器はありません' : 'まだ接続していません') : 'このブラウザはWeb MIDI非対応です(Chrome・Edge推奨)'}</li>`;
  if (midi.last) { const inst = midi.map[midi.last.note]; $('#midiLast').innerHTML = `最後に受けた信号: ノート <code>${midi.last.note}</code> ・ 強さ ${midi.last.vel} → ${inst ? PADS.find((p) => p.id === inst).label : '<em>未割り当て</em>'}`; }
  if (type === 'learned') { renderMapTable(); toast('割り当てました'); }
}
void GM; void saveMap;

// ------------------------------------------------ timing calibration
const calib = {
  active: false, clicks: [], taps: [],
  async start() {
    await unlock(); this.active = true; this.taps = []; this.clicks = [];
    const ctx = audio.ctx; const spb = 0.6; const t0 = ctx.currentTime + 0.4;
    for (let i = 0; i < 20; i++) { const t = t0 + i * spb; click(i % 4 === 0 ? 'hi' : 'lo', t); this.clicks.push(t); }
    $('#calibBtn').disabled = true; $('#calibMsg').textContent = 'クリックに合わせて、何かのキーかパッド(または下のボタン)を叩いてください…';
    $('#calibTap').hidden = false;
    setTimeout(() => this.finish(), (0.4 + 20 * spb + 0.5) * 1000);
  },
  tap(ts) {
    const at = audibleAt(ts); let near = this.clicks[0];
    for (const c of this.clicks) if (Math.abs(c - at) < Math.abs(near - at)) near = c;
    const d = at - near; if (Math.abs(d) < 0.25) this.taps.push(d);
    $('#calibMsg').textContent = `${this.taps.length}回`;
  },
  finish() {
    this.active = false; $('#calibBtn').disabled = false; $('#calibTap').hidden = true;
    const t = this.taps.slice(2).sort((a, b) => a - b);
    if (t.length < 6) { $('#calibMsg').textContent = '叩いた回数が足りませんでした。もう一度どうぞ。'; return; }
    const med = t[Math.floor(t.length / 2)]; const ms = Math.round(med * 1000);
    const spread = Math.round((t[Math.floor(t.length * 0.8)] - t[Math.floor(t.length * 0.2)]) * 1000);
    settings.inputOffset = Math.max(-200, Math.min(300, ms)); save(); renderSettings();
    $('#calibMsg').textContent = `入力のずれを ${ms > 0 ? '+' : ''}${ms}ms に設定しました(ばらつき ±${Math.round(spread / 2)}ms)。`;
  },
};
$('#calibBtn').addEventListener('click', () => calib.start());
$('#calibTap').addEventListener('pointerdown', (e) => { e.preventDefault(); emit('snare', 0.6, e.timeStamp, 'pointer'); });
void audibleNow; void JUDGE_LABEL;

// ------------------------------------------------ toast
let toastT = 0;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2600);
}

// ------------------------------------------------ boot
route();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
