// Turns the property JSON into what the engine and the controls use.
// Everything a new listing needs is in that JSON. Nothing in the code is specific to one home.

export const RAD = Math.PI / 180;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const wrap = d => ((d + 180) % 360 + 360) % 360 - 180;
const num = (v, d = 0) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);

/** Text can be "Kitchen" or { "en": "Kitchen", "ka": "სამზარეულო" }. */
export const text = (v, lang) => (v && typeof v === 'object' ? v[lang] ?? v.en ?? Object.values(v)[0] ?? '' : v ?? '') + '';

/** Unit vector for a direction. Yaw 0 looks along -Z (up on the floor plan), and grows clockwise. */
export const direction = (yaw, pitch) => {
  const y = yaw * RAD, p = pitch * RAD;
  return [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)];
};

/** Tours saved by the earlier editor use "rooms", "media" and "notes". */
function upgrade(c) {
  if (c.scenes || !c.rooms) return c;
  return {
    property: { title: c.title, cta: c.cta }, start: c.start,
    floors: (c.floors || []).map(f => ({ id: f.id, name: f.name, plan: f.image })),
    scenes: c.rooms.map(r => ({
      id: r.id, name: r.name, floor: r.plan?.floor, plan: r.plan, heading: r.plan?.heading, oriented: Number.isFinite(r.plan?.heading), view: { yaw: num(r.view?.yaw) + num(r.plan?.heading), pitch: r.view?.pitch },
      panorama: r.media.src, preview: r.media.preview,
      links: (r.links || []).map(l => ({ to: l.to, yaw: l.yaw + num(r.plan?.heading), pitch: l.pitch })),
      hotspots: (r.notes || []).map(n => ({ yaw: n.yaw + num(r.plan?.heading), pitch: n.pitch, title: n.text })),
    })),
  };
}

export function normalise(raw, base) {
  const c = upgrade(raw), at = u => (u ? new URL(u, base).href : null);
  if (!Array.isArray(c.scenes) || !c.scenes.length) throw new Error('The configuration has no scenes');
  const moods = c.moods?.length ? c.moods : null;
  // A picture is one address, or one per mood: { "day": "...", "twilight": "..." }
  const names = moods || [...new Set(c.scenes.flatMap(s => (s.panorama && typeof s.panorama === 'object' ? Object.keys(s.panorama) : [])))];
  const list = names.length ? names : ['day'];
  const perMood = (v, vars = {}) => Object.fromEntries(list.map(m => {
    const u = v && typeof v === 'object' ? v[m] ?? Object.values(v)[0] : v;
    return [m, u ? at(u.replace(/\{(\w+)\}/g, (_, k) => (k === 'mood' ? m : vars[k]))) : null];
  }));

  const floors = (c.floors || []).map(f => ({ ...f, plan: at(f.plan) }));
  const ids = new Set(c.scenes.map(s => s.id));
  const scenes = c.scenes.map(s => {
    const f = floors.find(x => x.id === s.floor), pos = s.position?.map(Number) || null;
    let plan = null;
    if (s.plan) plan = { x: num(s.plan.x), y: num(s.plan.y) };
    else if (pos && f?.bounds) plan = { x: (pos[0] - f.bounds[0]) / (f.bounds[2] - f.bounds[0]), y: (pos[2] - f.bounds[1]) / (f.bounds[3] - f.bounds[1]) };
    return {
      ...s, position: pos, plan, heading: num(s.heading), oriented: s.oriented ?? true,
      area: s.area || 'interior', view: { yaw: num(s.view?.yaw), pitch: num(s.view?.pitch) },
      panorama: perMood(s.panorama), preview: perMood(s.preview || s.panorama),
      links: (s.links || []).map(l => (typeof l === 'string' ? { to: l } : { ...l, via: l.via?.map(p => (p.panorama ? { ...p, panorama: perMood(p.panorama), preview: perMood(p.preview || p.panorama) } : p)) })).filter(l => ids.has(l.to)),
      hotspots: s.hotspots || [],
    };
  });

  let exterior = null;
  const e = c.exterior;
  if (e && (e.views || e.model)) {
    const v = e.views;
    exterior = {
      name: e.name, target: (e.target || [0, 2, 0]).map(Number), radius: num(e.radius, 20), elevation: num(e.elevation, 14), azimuth: num(e.start, 0),
      entry: ids.has(e.entry) ? e.entry : scenes[0].id, hotspots: e.hotspots || [], model: at(e.model), size: e.size,
      views: v && c.geometry ? Array.from({ length: v.count }, (_, i) => ({ azimuth: i * 360 / v.count, image: perMood(v.image, { i }), preview: perMood(v.preview || v.image, { i }) })) : null,
      backdrop: e.backdrop ? { panorama: perMood(e.backdrop.panorama), position: e.backdrop.position.map(Number), beyond: num(e.backdrop.beyond, 10) } : null,
      hfov: num(v?.hfov, 80), aspect: num(v?.aspect, 1.5),
    };
    if (!exterior.views && !exterior.model) exterior = null;
  }
  const mood = list.includes(c.mood) ? c.mood : list[0];
  return { property: c.property || {}, theme: c.theme || {}, labels: c.labels || {}, id: c.id, moods: list, mood, geometry: at(c.geometry), poster: at(c.poster), start: c.start, floors, scenes, exterior };
}
