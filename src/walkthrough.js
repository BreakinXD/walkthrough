import { Engine } from './engine.js';
import { normalise, text, clamp, wrap } from './config.js';
import LABELS from './labels.js';
import CSS from 'tailwind:css';

const ICON = {
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', shrink: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/>', share: '<path d="M12 15V4M8 7.5 12 3.5l4 4M5 12v7h14v-7"/>',
  vr: '<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h13A2.5 2.5 0 0 1 21 8.5v7a2.5 2.5 0 0 1-2.5 2.5h-2.7a2 2 0 0 1-1.6-.8l-.9-1.2a1.6 1.6 0 0 0-2.6 0l-.9 1.2a2 2 0 0 1-1.6.8H5.5A2.5 2.5 0 0 1 3 15.5z"/><circle cx="8" cy="11.5" r="1.3"/><circle cx="16" cy="11.5" r="1.3"/>',
  day: '<circle cx="12" cy="12" r="4"/><path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1"/>', twilight: '<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z"/>',
  plan: '<path d="M4 4h16v16H4zM4 12h6M14 12h6M12 4v4M12 16v4"/>',
};
const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

const HTML = `
<dialog open class="absolute inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden border-0 bg-[#14181c] p-0 text-white">
  <canvas class="absolute inset-0 block h-full w-full" tabindex="-1"></canvas>
  <div class="pins pointer-events-none absolute inset-0 overflow-hidden"></div>
  <div class="edges pointer-events-none absolute inset-x-3 top-[36%] flex -translate-y-1/2 justify-between"><div class="edge-l flex flex-col items-start gap-1.5"></div><div class="edge-r flex flex-col items-end gap-1.5"></div></div>

  <div class="ui pointer-events-none absolute inset-0 hidden flex-col justify-between p-[max(12px,env(safe-area-inset-top))_max(12px,env(safe-area-inset-right))_max(12px,env(safe-area-inset-bottom))_max(12px,env(safe-area-inset-left))]">
    <div class="flex items-start justify-between gap-2">
      <div class="areas glass fadeable pointer-events-auto flex rounded-full p-1" role="group"></div>
      <div class="actions ml-auto glass fadeable pointer-events-auto flex rounded-full" role="toolbar"></div>
    </div>
    <div class="flex flex-col gap-3">
      <div class="flex items-end justify-between gap-3">
        <div class="radar glass fadeable pointer-events-auto rounded-2xl p-2.5">
          <div class="floors mb-2 flex gap-1" hidden></div>
          <div class="map relative w-[190px]"></div>
          <div class="here mt-2 flex items-baseline justify-between gap-3 px-1 text-[14px]"><b class="font-semibold"></b><span class="whitespace-nowrap text-[13px]" style="color:var(--soft)"></span></div>
        </div>
        <button class="planb glass fadeable pointer-events-auto icon" hidden>${svg('plan')}</button>
        <a class="cta pointer-events-auto flex min-h-[48px] items-center rounded-full px-6 text-[15px] font-semibold shadow-lg transition-[filter] duration-200 hover:brightness-110" style="background:var(--accent);color:var(--on-accent)" hidden></a>
      </div>
      <nav class="rooms glass scroll fadeable pointer-events-auto mx-auto flex max-w-full gap-0.5 overflow-x-auto rounded-full p-1"></nav>
    </div>
  </div>

  <div class="card glass absolute left-0 top-0 z-10 w-[270px] rounded-2xl p-4 text-[14px]" hidden><b class="block text-[17px] font-semibold leading-snug"></b><p class="mt-1.5" style="color:var(--soft)"></p><dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5"></dl></div>
  <div class="toast glass absolute left-1/2 top-20 z-20 w-max max-w-[86%] -translate-x-1/2 select-text break-words rounded-2xl px-5 py-3 text-center text-[14px]" role="status" hidden></div>

  <div class="cover absolute inset-0 z-20 transition-opacity duration-700">
    <img class="absolute inset-0 h-full w-full object-cover" alt="" hidden>
    <div class="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent"></div>
    <div class="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-5 p-[clamp(18px,4%,44px)]">
      <div class="intro max-w-[560px]"><div class="name text-[clamp(24px,4.2vw,44px)] font-semibold leading-[1.08] tracking-[-.01em]"></div><div class="sub mt-2 text-[16px] text-white/85"></div></div>
      <button class="start min-h-[54px] rounded-full px-7 text-[16px] font-semibold shadow-xl transition-[filter] duration-200 hover:brightness-110 disabled:cursor-default" style="background:var(--accent);color:var(--on-accent)"></button>
    </div>
    <div class="bar absolute inset-x-0 bottom-0 h-[3px] origin-left scale-x-0 transition-transform duration-300" style="background:var(--accent)"></div>
  </div>
  <div class="fail absolute inset-0 z-30 grid place-content-center justify-items-center gap-4 bg-[#14181c]/90 p-6 text-center" role="alert" hidden><p class="max-w-[46ch] text-[16px]"></p><button class="min-h-[46px] rounded-full bg-white px-6 font-semibold text-black"></button></div>
  <div class="sr-only" aria-live="polite"></div>
</dialog>`;

class PropertyWalkthrough extends HTMLElement {
  static observedAttributes = ['config', 'lang', 'mood'];
  static labels = {};
  #raw = null; #base = document.baseURI; #cfg; #e; #t = LABELS.en; #open; #lang = 'en'; #started = false; #marks = []; #floor; #planOpen = null; #ctl; #job = 0; #edge = new Map(); #mine = new Set(); #warm;

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS}</style>${HTML}`;
    this.$ = s => root.querySelector(s); this.box = this.$('dialog'); this.cv = this.$('canvas');
  }

  /* ---------- the public side ---------- */
  /** The property as an object, when the page has the JSON already. */
  get config() { return this.#raw; }
  set config(v) { this.#raw = v; this.#base = document.baseURI; if (this.isConnected) this.#prepare(); }
  /** The 3D engine, for your own additions. */
  get engine() { return this.#e; }
  get sceneId() { return this.#e?.at ?? null; }
  goTo(id) { return this.#go(id, false); }
  setMood(m) { return this.#mood(m); }
  reset() { this.#e?.reset(); }

  connectedCallback() {
    this.#ctl = new AbortController();
    this.#wire((el, ev, fn, o) => el.addEventListener(ev, fn, { signal: this.#ctl.signal, ...o }));
    const ro = new ResizeObserver(() => this.#resize()); ro.observe(this.box);
    this.#ctl.signal.addEventListener('abort', () => ro.disconnect());
    if (this.hasAttribute('popup')) this.#enlarge();
    this.#prepare();
  }
  disconnectedCallback() { this.#ctl.abort(); this.#job++; this.#stop(); }
  attributeChangedCallback(k, a, b) { if (!this.isConnected || a === b) return; if (k === 'config') { this.#raw = null; this.#prepare(); } else if (k === 'mood') { if (this.#started) this.#mood(b); else if (this.#raw) this.#prepare(); } else if (this.#cfg) { this.#words(); this.#layout(); this.#scene(this.sceneId); } }

  #emit(name, detail = {}) { this.dispatchEvent(new CustomEvent('walkthrough-' + name, { bubbles: true, composed: true, detail: { property: this.#cfg?.id ?? null, ...detail } })); }
  #say(k, v = {}) { return String(this.#t[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? ''); }
  #tx(v) { return text(v, this.#lang); }

  #stop() {
    this.#e?.dispose(); this.#e = null; this.#started = false; this.#marks = []; this.#open = null;
    const f = this.cv.cloneNode(); this.cv.replaceWith(f); f.tabIndex = -1; this.cv = f;
    this.$('.pins').replaceChildren(); this.$('.edge-l').replaceChildren(); this.$('.edge-r').replaceChildren(); this.#edge.clear();
    this.$('.card').hidden = true; this.$('.ui').classList.replace('flex', 'hidden'); this.box.classList.remove('live', 'moving', 'look');
  }

  /* ---------- the cover: only the JSON and one picture until someone starts ---------- */
  async #prepare() {
    const job = ++this.#job; this.#stop(); this.#fail(null);
    const cover = this.$('.cover'); cover.hidden = false; cover.style.opacity = 1; this.$('.bar').style.transform = '';
    this.$('.start').disabled = true; this.$('.intro').hidden = true;
    try {
      if (!this.#raw) {
        const src = this.getAttribute('config'); if (!src) return;
        this.#base = new URL(src, document.baseURI).href;
        const r = await fetch(this.#base); if (!r.ok) throw new Error(r.status + ' ' + this.#base);
        const j = await r.json(); if (job !== this.#job) return; this.#raw = j;
      }
      this.#cfg = normalise(this.#raw, this.#base);
    } catch (e) { if (job === this.#job) this.#fail(location.protocol === 'file:' ? 'errorFile' : 'error', e); return; }
    const c = this.#cfg; this.#words();
    for (const [k, v] of [['accent', '--walkthrough-accent'], ['onAccent', '--walkthrough-on-accent'], ['font', '--walkthrough-font']]) { if (this.#mine.delete(v)) this.style.removeProperty(v); if (c.theme[k] && !getComputedStyle(this).getPropertyValue(v)) { this.style.setProperty(v, c.theme[k]); this.#mine.add(v); } }
    const shared = /^#walk-(.+)-(\d+)-(\d+)-([a-z0-9]+)$/i.exec(location.hash);
    this.shared = shared && !this.hasAttribute('popup') && (shared[1] === 'exterior' ? c.exterior : c.scenes.some(s => s.id === shared[1])) ? { id: shared[1], yaw: +shared[2], pitch: shared[3] - 90, mood: shared[4] } : null;
    const want = this.shared?.mood || this.getAttribute('mood'); if (c.moods.includes(want)) c.mood = want;
    this.#tone(c.mood);
    const img = this.$('.cover img'), first = c.scenes.find(s => s.id === c.start) || c.scenes[0], poster = this.getAttribute('poster') || c.poster || first.preview[c.mood];
    img.hidden = !poster; if (poster) img.src = poster;
    this.$('.start').disabled = false; this.$('.intro').hidden = this.hasAttribute('plain-cover');
    if (this.hasAttribute('autostart') || this.hasAttribute('popup') || this.shared) this.start();
  }

  /** A phone, held upright or sideways. */
  get #phone() { return this.clientWidth < 640 || (matchMedia('(pointer:coarse)').matches && Math.min(innerWidth, innerHeight) < 500); }

  async start() {
    if (this.#started || !this.#cfg) return;
    this.#started = true;
    const job = this.#job, c = this.#cfg, btn = this.$('.start'), bar = this.$('.bar'), auto = this.hasAttribute('autostart');
    btn.disabled = true; btn.textContent = this.#say('loading');
    // A phone gets the whole screen, so that dragging never fights with scrolling the page.
    if (!this.hasAttribute('embed') && !this.hasAttribute('stay-inline') && !auto && !this.shared && this.#phone && !this.box.matches(':modal')) this.#enlarge();
    try {
      this.#e = new Engine(this.cv, c, { frame: () => this.#frame(), scene: id => this.#scene(id), busy: b => { this.box.classList.toggle('moving', b); if (b) this.#card(null); }, vr: on => this.$('[data-do=vr]')?.setAttribute('aria-pressed', on) });
    } catch (e) { this.#started = false; return this.#fail('errorGl', e); }
    const e = this.#e; Engine.vrReady().then(v => { e.headset = v; }); // asked early, so that the button can act at once
    try {
      this.#layout(); this.#resize();
      const s = this.shared, ids = new Set(c.scenes.map(x => x.id)), a = this.getAttribute('scene');
      const first = s?.id || (a === 'exterior' && c.exterior ? a : ids.has(a) ? a : c.start === 'exterior' && c.exterior ? 'exterior' : ids.has(c.start) ? c.start : c.exterior ? 'exterior' : c.scenes[0].id);
      if (first !== 'exterior') e.pics.get(c.scenes.find(x => x.id === first).preview[c.mood]).catch(() => {});
      let most = 0;
      await e.load(p => { most = Math.max(most, p); bar.style.transform = `scaleX(${most})`; }, first === 'exterior', first === 'exterior' && s ? s.yaw : undefined);
      if (job !== this.#job) return;
      await e.jump(first, s && { yaw: s.yaw, pitch: s.pitch }, c.mood);
    } catch (err) { if (job !== this.#job) return; this.#stop(); return this.#fail(location.protocol === 'file:' ? 'errorFile' : 'error', err, () => this.start()); }
    if (job !== this.#job) return;
    e.idle = e.mode === 'orbit' && !e.calm && !this.shared;
    this.$('.ui').classList.replace('hidden', 'flex'); this.box.classList.add('live');
    const cover = this.$('.cover'); cover.style.opacity = 0; setTimeout(() => { if (job === this.#job && this.#started) cover.hidden = true; }, e.calm ? 0 : 700);
    this.cv.tabIndex = 0; if (!auto && !this.shared) this.cv.focus({ preventScroll: true });
    this.#emit('start');
  }

  #fail(key, err, again) {
    const f = this.$('.fail'); f.hidden = !key; if (!key) return;
    console.error('[walkthrough]', err); this.$('.fail p').textContent = this.#say(key);
    const b = this.$('.fail button'); b.textContent = this.#say('retry'); b.hidden = key === 'errorGl' || key === 'errorFile';
    b.onclick = () => { this.#fail(null); this.#words(); this.$('.start').disabled = false; (again || (() => this.#prepare()))(); };
    this.#emit('error', { reason: key, message: String(err?.message || err) });
  }

  /* ---------- text and controls ---------- */
  #words() {
    const c = this.#cfg, p = c.property;
    this.#lang = (this.getAttribute('lang') || this.closest('[lang]')?.lang || document.documentElement.lang || 'en').slice(0, 2);
    this.#t = { ...LABELS.en, ...LABELS[this.#lang], ...PropertyWalkthrough.labels, ...(c.labels[this.#lang] || (Object.values(c.labels).some(x => typeof x === 'object') ? {} : c.labels)) };
    this.$('.name').textContent = this.#tx(p.title); this.$('.sub').textContent = [p.price, p.address, p.summary].map(x => this.#tx(x)).filter(Boolean).join(', ');
    this.$('.start').textContent = this.#say('start'); this.box.setAttribute('aria-label', this.#tx(p.title) || this.#say('start'));
    const a = this.$('.cta'); a.hidden = true;
    if (p.cta?.href) { const u = new URL(p.cta.href, p.cta.href[0] === '#' ? location.href : this.#base); if (/^(https?|mailto|tel):$/.test(u.protocol)) { a.href = u.href; a.textContent = this.#tx(p.cta.label); a.target = u.protocol.startsWith('http') && p.cta.href[0] !== '#' ? '_blank' : ''; a.rel = 'noopener'; a.hidden = false; } }
  }

  #layout() {
    const c = this.#cfg, make = (cls, txt, fn) => { const b = document.createElement('button'); b.className = cls; b.textContent = txt; b.onclick = fn; return b; };
    const outside = c.exterior || c.scenes.some(s => s.area === 'exterior'), inside = c.scenes.find(s => s.area !== 'exterior');
    this.$('.areas').hidden = !(outside && inside); this.$('.areas').setAttribute('aria-label', `${this.#say('exterior')}, ${this.#say('interior')}`);
    this.$('.areas').replaceChildren(...['exterior', 'interior'].map(k => { const b = make('seg', this.#say(k), () => this.#area(k)); b.dataset.k = k; return b; }));
    const icon = (k, ic, label) => { const b = make('icon', '', () => this.#do(k, b)); b.dataset.do = k; b.innerHTML = svg(ic); b.title = label; b.setAttribute('aria-label', label); return b; };
    const acts = [];
    if (c.moods.length > 1) { const m = icon('mood', 'day', ''); acts.push(m); }
    acts.push(icon('reset', 'reset', this.#say('reset')), icon('share', 'share', this.#say('share')), icon('vr', 'vr', this.#say('vr')), icon('full', 'full', this.#say('fullscreen')));
    this.$('.actions').replaceChildren(...acts);
    this.$('.rooms').setAttribute('aria-label', this.#say('rooms')); this.$('.rooms').hidden = c.scenes.length < 2;
    this.$('.rooms').replaceChildren(...c.scenes.map(s => { const b = make('seg', this.#tx(s.name), () => this.#go(s.id, false)); b.dataset.id = s.id; return b; }));
    this.$('.planb').title = this.#say('plan'); this.$('.planb').setAttribute('aria-label', this.#say('plan'));
    this.#tone(this.#e?.next || this.#e?.mood || c.mood); this.#fullIcon(); this.#plan();
  }

  #plan() {
    const c = this.#cfg, small = this.box.clientWidth < 640 || this.box.clientHeight < 430, floors = c.floors.filter(f => f.plan), has = floors.length > 0, open = this.#planOpen ?? !small;
    this.$('.radar').hidden = !has || !open; this.$('.planb').hidden = !has || (open && !small); this.$('.planb').setAttribute('aria-pressed', open);
    this.$('.cta').classList.toggle('!hidden', small && has && open); this.$('.edges').classList.toggle('!hidden', small && has && open);
    if (!has) return;
    const f = floors.find(x => x.id === this.#floor) || floors[0]; this.#floor = f.id;
    this.$('.floors').hidden = floors.length < 2;
    this.$('.floors').replaceChildren(...floors.map(x => { const b = document.createElement('button'); b.className = 'seg !h-8 !px-3 !text-[13px]'; b.textContent = this.#tx(x.name); b.setAttribute('aria-pressed', x.id === f.id); b.onclick = () => { this.#floor = x.id; this.#plan(); }; return b; }));
    const map = this.$('.map');
    if (map.dataset.src !== f.plan) {
      map.dataset.src = f.plan;
      const img = Object.assign(new Image(), { src: f.plan, alt: this.#say('plan'), className: 'block h-auto w-full max-h-[34vh]' });
      const cone = document.createElement('div'); cone.className = 'cone pointer-events-none absolute -m-[46px] h-[92px] w-[92px] rounded-full'; cone.style.cssText = '-webkit-mask:radial-gradient(#000 12%,transparent 70%);mask:radial-gradient(#000 12%,transparent 70%)';
      const me = document.createElement('div'); me.className = 'me pointer-events-none absolute -m-[6px] h-3 w-3 rounded-full shadow'; me.style.cssText = 'background:var(--accent);box-shadow:0 0 0 2px var(--ink)';
      map.replaceChildren(img, cone, ...c.scenes.filter(s => s.floor === f.id && s.plan).map(s => {
        const b = document.createElement('button'); b.className = 'group absolute -m-[15px] grid h-[30px] w-[30px] place-items-center rounded-full'; b.dataset.id = s.id; b.title = this.#tx(s.name); b.setAttribute('aria-label', this.#say('goTo', { room: b.title }));
        b.innerHTML = '<i class="h-2 w-2 rounded-full transition-transform group-hover:scale-150" style="background:var(--ink)"></i>'; b.style.left = s.plan.x * 100 + '%'; b.style.top = s.plan.y * 100 + '%'; b.onclick = () => this.#go(s.id, false); return b;
      }), me);
    }
    this.#radar();
  }
  /** The dot and the beam follow the camera, also while it travels. */
  #radar() {
    const e = this.#e, me = this.$('.me'), cone = this.$('.cone'); if (!e || !me) return;
    const c = this.#cfg, s = c.scenes.find(x => x.id === (e.where || e.at)), f = c.floors.find(x => x.id === this.#floor);
    let p = null;
    if (s && s.floor === f.id) p = e.flight && f.bounds && s.position ? { x: (e.pos.x - f.bounds[0]) / (f.bounds[2] - f.bounds[0]), y: (e.pos.z - f.bounds[1]) / (f.bounds[3] - f.bounds[1]) } : s.plan;
    const on = !!p && e.where !== 'exterior'; me.hidden = !on; cone.hidden = !on || !s.oriented; if (!on) return;
    for (const n of [me, cone]) { n.style.left = p.x * 100 + '%'; n.style.top = p.y * 100 + '%'; }
    const [w, h] = e.size, half = Math.atan(Math.tan(e.view.fov * Math.PI / 360) * w / Math.max(w, h)) * 180 / Math.PI;
    cone.style.background = `conic-gradient(from ${e.view.yaw - half}deg,var(--accent) ${half * 2}deg,transparent 0)`;
  }

  #tone(m) {
    const day = m === 'day'; this.box.toggleAttribute('data-light', day);
    const b = this.$('[data-do=mood]'); if (!b) return;
    const list = this.#cfg.moods, next = list[(list.indexOf(m) + 1) % list.length]; b.innerHTML = svg(ICON[next] ? next : 'day'); const l = `${this.#say('light')}: ${this.#say(next)}`; b.title = l; b.setAttribute('aria-label', l);
  }

  /** Called when the visitor has arrived somewhere. */
  #scene(id) {
    const c = this.#cfg, s = c.scenes.find(x => x.id === id), list = [];
    for (const b of this.$('.rooms').children) { const on = b.dataset.id === id; b.toggleAttribute('aria-current', on); if (on) b.parentNode.scrollTo({ left: b.offsetLeft - b.parentNode.clientWidth / 2 + b.clientWidth / 2, behavior: 'smooth' }); }
    if (!s) this.$('.rooms').scrollTo({ left: 0, behavior: 'smooth' });
    const area = !s || s.area === 'exterior' ? 'exterior' : 'interior'; for (const b of this.$('.areas').children) b.setAttribute('aria-pressed', b.dataset.k === area);
    this.#here(s);
    if (s?.floor && s.floor !== this.#floor) { this.#floor = s.floor; this.#plan(); }
    this.cv.setAttribute('role', 'application'); this.cv.setAttribute('aria-label', this.#say('view', { room: this.$('.here b').textContent })); this.$('[aria-live=polite]').textContent = this.$('.here b').textContent;
    this.#card(null);
    const e = this.#e; if (!e) return;
    const hot = s ? s.hotspots : c.exterior?.hotspots || [];
    hot.forEach((h, i) => {
      const p = e.pointOf(id, h); if (!p) return;
      const b = document.createElement('button'); b.className = 'pin'; b.innerHTML = '<i></i>'; b.setAttribute('aria-label', this.#tx(h.title)); b.setAttribute('aria-expanded', 'false');
      const m = { el: b, p, pin: true, i, h };
      b.onpointerenter = ev => { if (ev.pointerType === 'mouse' && !this.#open?.held) this.#card(m); };
      b.onpointerleave = ev => { if (ev.pointerType === 'mouse' && !this.#open?.held) this.#card(null); };
      b.onclick = () => { if (this.#open?.m === m && this.#open.held) this.#card(null); else { this.#card(m, true); this.#emit('hotspot', { scene: id, title: this.#tx(h.title) }); } };
      list.push(m);
    });
    for (const l of s?.links || []) {
      const p = e.doorPoint(id, l), to = c.scenes.find(x => x.id === l.to); if (!p) continue;
      const b = document.createElement('button'), name = this.#tx(to.name); b.className = 'door'; b.innerHTML = '<i></i><span class="glass rounded-full px-3 py-0.5 text-[13px] font-medium whitespace-nowrap"></span>'; b.lastChild.textContent = name; b.setAttribute('aria-label', this.#say('goTo', { room: name })); b.onclick = () => this.#go(l.to, true);
      const h = document.createElement('button'); h.className = 'glass pointer-events-auto flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-medium'; h.append(name); h.setAttribute('aria-label', this.#say('turnTo', { room: name })); h.onclick = () => { const q = e.project(p); e.lookAt(q.yaw, clamp(q.pitch * .5, -18, 10)); };
      list.push({ el: b, p, hint: h });
    }
    this.$('.edge-l').replaceChildren(); this.$('.edge-r').replaceChildren();
    this.#marks = list; this.$('.pins').replaceChildren(...list.map(m => m.el));
    this.#emit('scene', { scene: id, name: this.$('.here b').textContent });
  }

  #here(s) { const x = this.#cfg.exterior; this.$('.here b').textContent = s ? this.#tx(s.name) : this.#tx(x?.name) || this.#say('exterior'); this.$('.here span').textContent = this.#tx(s ? s.size : x?.size); this.shown = s?.id; }

  #frame() {
    const e = this.#e; if (!e) return; const [w, h] = e.size;
    if (!e.flight) for (const m of this.#marks) {
      const q = e.project(m.p), tall = m.hint && q.front ? Math.max(q.y, 350 / h - 1) : q.y;
      const seen = q.front && Math.abs(q.x) < (m.hint ? .94 : 1) && Math.abs(tall) < 1.02 && !(m.pin && e.mode === 'orbit' && e.pinHidden(m.i));
      m.el.style.opacity = seen ? 1 : 0; m.el.style.visibility = seen ? '' : 'hidden'; m.xy = [(q.x + 1) / 2 * w, (1 - tall) / 2 * h];
      if (seen) { m.el.style.transform = `translate(${m.xy[0].toFixed(1)}px,${m.xy[1].toFixed(1)}px)`; if (m.hint) m.el.style.setProperty('--tilt', clamp(Math.sin(Math.abs(q.pitch) * Math.PI / 180) * 1.3, .3, 1).toFixed(2)); }
      else if (this.#open?.m === m) this.#card(null);
      if (m.hint) { const home = seen ? null : wrap(q.yaw - e.view.yaw) < 0 ? this.$('.edge-l') : this.$('.edge-r'); if (m.hint.parentNode !== home) home ? home.append(m.hint) : m.hint.remove(); }
    }
    if (this.#open) this.#dock();
    this.#radar();
    const s = this.#cfg.scenes.find(x => x.id === e.where); if (e.flight && s && s.id !== this.shown) this.#here(s); if (e.flight && s?.floor && s.floor !== this.#floor && !this.$('.radar').hidden) { this.#floor = s.floor; this.#plan(); }
  }

  #card(m, held = false) {
    if (this.#open) this.#open.m.el.setAttribute('aria-expanded', 'false');
    this.#open = m ? { m, held } : null; const c = this.$('.card'); c.hidden = !m; if (!m) return;
    m.el.setAttribute('aria-expanded', 'true'); this.$('.card b').textContent = this.#tx(m.h.title); const t = this.#tx(m.h.text); this.$('.card p').textContent = t; this.$('.card p').hidden = !t;
    const facts = Array.isArray(m.h.facts) ? m.h.facts : Object.entries(m.h.facts || {}); this.$('.card dl').hidden = !facts.length;
    this.$('.card dl').replaceChildren(...facts.flatMap(([k, v]) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = this.#tx(k); a.style.color = 'var(--soft)'; b.textContent = this.#tx(v); b.className = 'text-right font-medium'; return [a, b]; }));
    this.#dock();
  }
  #dock() {
    const c = this.$('.card'), [w, h] = this.#e.size, [x, y] = this.#open.m.xy, cw = c.offsetWidth, ch = c.offsetHeight;
    const left = x + 26 + cw < w - 12 ? x + 26 : x - 26 - cw > 12 ? x - 26 - cw : clamp(x - cw / 2, 12, w - cw - 12);
    const top = left === x + 26 || left === x - 26 - cw ? clamp(y - ch / 2, 72, Math.max(72, h - ch - 76)) : y - ch - 26 > 72 ? y - ch - 26 : Math.min(y + 26, h - ch - 12);
    c.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
  }

  /* ---------- actions ---------- */
  async #go(id, walk) {
    const e = this.#e; if (!e || !this.#started) return;
    this.#card(null);
    try { await e.go(id, { walk }); } catch (err) { console.warn('[walkthrough]', err); this.#toast(this.#say('errorPhoto')); }
  }
  #area(k) {
    const c = this.#cfg, now = c.scenes.find(s => s.id === this.#e.at);
    if (k === 'exterior') return this.#go(c.exterior ? 'exterior' : c.scenes.find(s => s.area === 'exterior').id, false);
    if (now && now.area !== 'exterior') return;
    this.#go((c.scenes.find(s => s.id === this.lastInside) || c.scenes.find(s => s.area !== 'exterior')).id, false);
  }
  async #mood(m) {
    if (!this.#e || !this.#cfg.moods.includes(m)) return;
    this.#tone(m); try { await this.#e.setMood(m); this.#emit('mood', { mood: m }); } catch (err) { console.warn('[walkthrough]', err); this.#tone(this.#e.mood); this.#toast(this.#say('errorPhoto')); }
  }
  #do(k, b) {
    const e = this.#e;
    if (k === 'mood') { const l = this.#cfg.moods, now = e.wantMood || e.mood; this.#mood(l[(l.indexOf(now) + 1) % l.length]); }
    if (k === 'reset') e.reset();
    if (k === 'share') this.#share();
    if (k === 'vr') this.#vr(b);
    if (k === 'full') this.#full();
  }
  async #vr(b) {
    const e = this.#e;
    if (e.gyro) { e.stopGyro(); b.setAttribute('aria-pressed', 'false'); return; }
    if (e.headset) { try { await e.startVR(); return; } catch (x) { console.warn('[walkthrough] VR did not start', x); } }
    if (await e.startGyro()) { b.setAttribute('aria-pressed', 'true'); return; }
    this.#toast(this.#say('vrNone'));
  }
  link() {
    const e = this.#e, v = e.mode === 'orbit' ? { yaw: e.orbit.az, pitch: 0 } : e.view, page = this.getAttribute('share-url') || (this.hasAttribute('embed') && document.referrer) || location.href;
    const u = new URL(page, document.baseURI); u.hash = `walk-${e.at}-${((Math.round(v.yaw) % 360) + 360) % 360}-${Math.round(v.pitch) + 90}-${e.wantMood || e.mood}`; return u.href;
  }
  async #share() {
    const url = this.link(); this.#emit('share', { url });
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: this.#tx(this.#cfg.property.title), url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); this.#toast(this.#say('copied')); } catch { this.#toast(this.#say('copyFail', { url }), 12000); }
  }
  #toast(t, ms = 3800) { const n = this.$('.toast'); n.textContent = t; n.hidden = false; clearTimeout(this.toastT); this.toastT = setTimeout(() => { n.hidden = true; }, ms); }

  /** Real full screen where the browser allows it, otherwise a layer over the whole page (iPhone). */
  async #full() {
    if (this.box.matches(':modal')) return this.box.close();
    if (document.fullscreenElement) return document.exitFullscreen();
    if (document.fullscreenEnabled && this.requestFullscreen) { try { await this.requestFullscreen(); return; } catch { /* fall through */ } }
    this.#enlarge();
  }
  #enlarge() { this.box.removeAttribute('open'); this.box.showModal(); this.box.classList.replace('absolute', 'fixed'); this.#fullIcon(); }
  #fullIcon() { const b = this.$('[data-do=full]'); if (!b) return; const modal = this.box.matches(':modal'), on = modal || !!document.fullscreenElement; b.innerHTML = svg(modal ? 'close' : on ? 'shrink' : 'full'); b.title = this.#say(modal ? 'close' : on ? 'exit' : 'fullscreen'); b.setAttribute('aria-label', b.title); }

  #resize() { const w = this.box.clientWidth, h = this.box.clientHeight, small = w < 640, low = !small && h < 430; if (!w || !h) return; this.#e?.resize(w, h); this.box.classList.toggle('small', small); this.box.classList.toggle('low', low); const kind = small + '' + low; if (kind !== this.wasSmall && this.#cfg) { this.wasSmall = kind; if (this.#e) this.#plan(); } }

  #wire(on) {
    const c = this.box, pts = new Map(); let last, pinch, vel = [0, 0], stamp = 0, travel = 0;
    const mine = e => e.composedPath()[0] === this.cv;
    on(this.$('.start'), 'click', () => this.start());
    // Reaching for the start button is a good moment to fetch the 3D file.
    on(this.$('.cover'), 'pointerenter', () => { const g = this.#cfg?.geometry; if (g && !this.#started && this.#warm !== g) { this.#warm = g; fetch(g).then(r => r.arrayBuffer()).catch(() => {}); } });
    on(this.$('.planb'), 'click', () => { this.#card(null); this.#planOpen = this.$('.radar').hidden; this.#plan(); });
    on(this.$('.cta'), 'click', () => { this.#emit('cta', { scene: this.sceneId }); if (this.#cfg.property.cta.href[0] === '#' && this.box.matches(':modal')) this.box.close(); });
    on(this, 'walkthrough-scene', e => { if (e.target === this && this.#cfg.scenes.find(s => s.id === e.detail.scene)?.area === 'interior') this.lastInside = e.detail.scene; });
    on(c, 'close', () => {
      c.classList.replace('fixed', 'absolute'); this.#emit('close');
      if (this.hasAttribute('popup')) return this.remove();
      c.setAttribute('open', ''); this.#fullIcon();
      if (this.#phone && !this.hasAttribute('stay-inline') && !this.hasAttribute('embed')) this.#prepare(); // back to the cover, so the page scrolls again
    });
    on(document, 'fullscreenchange', () => this.#fullIcon());
    on(c, 'pointerdown', e => {
      if (!mine(e) || !this.#started || e.button) return;
      this.cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = [e.clientX, e.clientY]; pinch = null; vel = [0, 0]; if (pts.size === 1) travel = 0; this.#e?.fling(0, 0);
    });
    on(c, 'pointermove', e => {
      if (!pts.has(e.pointerId) || !this.#e) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size > 1) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.#e.zoomBy(pinch / d); pinch = d; travel = 99; return; }
      const dx = e.clientX - last[0], dy = e.clientY - last[1], dt = Math.max(6, e.timeStamp - stamp); last = [e.clientX, e.clientY]; stamp = e.timeStamp; travel += Math.abs(dx) + Math.abs(dy);
      if (travel > 6) this.box.classList.add('look');
      this.#e.drag(dx, dy); vel = [vel[0] * .6 + dx / dt * 16 * .4, vel[1] * .6 + dy / dt * 16 * .4];
    });
    const up = e => {
      if (!pts.delete(e.pointerId)) return; if (pts.size) { last = [...pts.values()][0]; pinch = null; vel = [0, 0]; return; }
      this.box.classList.remove('look'); if (e.type === 'pointerup' && travel > 6 && e.timeStamp - stamp < 60) this.#e?.fling(...vel.map(v => clamp(v, -34, 34)));
      if (travel < 6) this.#card(null);
    };
    on(c, 'pointerup', up); on(c, 'pointercancel', up);
    on(c, 'wheel', e => { // the page keeps scrolling unless the walkthrough fills the screen or Ctrl is held
      if (!mine(e) || !this.#started || !(e.ctrlKey || c.matches(':modal') || document.fullscreenElement || this.hasAttribute('embed'))) return; e.preventDefault(); this.#e?.zoomBy(Math.exp(clamp(e.deltaY, -80, 80) * .003));
    }, { passive: false });
    on(c, 'keydown', e => {
      if (e.key === 'Escape' && this.#open) { this.#card(null); e.preventDefault(); e.stopPropagation(); return; }
      if (!mine(e) || !this.#e) return; const k = { ArrowLeft: [70, 0], ArrowRight: [-70, 0], ArrowUp: [0, 50], ArrowDown: [0, -50] }[e.key];
      if (k) this.#e.drag(...k); else if (e.key === '+' || e.key === '=') this.#e.zoomBy(.88); else if (e.key === '-') this.#e.zoomBy(1.14); else return; e.preventDefault();
    });
  }
}

if (!customElements.get('property-walkthrough')) {
  /** Open a property over the page: PropertyWalkthrough.open('/homes/villa/property.json') */
  PropertyWalkthrough.open = (config, attrs = {}) => {
    const el = document.createElement('property-walkthrough');
    if (typeof config === 'string') el.setAttribute('config', config); else el.config = config;
    for (const [k, v] of Object.entries({ ...attrs, popup: '' })) el.setAttribute(k, v);
    document.body.append(el); return el;
  };
  window.PropertyWalkthrough = PropertyWalkthrough;
  customElements.define('property-walkthrough', PropertyWalkthrough);
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-walkthrough]'); if (!b || e.defaultPrevented) return; e.preventDefault();
    PropertyWalkthrough.open(b.dataset.walkthrough, { ...(b.dataset.scene && { scene: b.dataset.scene }), ...(b.dataset.mood && { mood: b.dataset.mood }), lang: b.closest('[lang]')?.lang || 'en' }).addEventListener('walkthrough-close', () => b.focus(), { once: true });
  });
}
