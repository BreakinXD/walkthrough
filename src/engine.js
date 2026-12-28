// The 3D part. It knows nothing about buttons or text.
//
// How it looks real: every scene is a photograph or a high-quality render, not live lighting. With
// "geometry" in the JSON the picture is projected onto a simple 3D model of the building, so the
// camera can travel between rooms with true depth. Without it the picture sits on a sphere.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/meshopt_decoder.js'; // plain JavaScript, so strict sites need not allow WebAssembly
import { RAD, clamp, wrap, direction } from './config.js';

THREE.ColorManagement.enabled = false; // pictures are shown exactly as they were made

const V3 = THREE.Vector3, UP = new V3(0, 1, 0);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = t => (t < .5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2);
// The next picture joins early at low strength, because it can already fill in what the first one could not see.
const cross = x => .06 * smooth(0, .1, x) + .88 * smooth(.16, .84, x) + .06 * smooth(.9, 1, x);
const turn = (a, b, t) => a + wrap(b - a) * t;
const yawOf = v => Math.atan2(v.x, -v.z) / RAD;
const pitchOf = v => Math.asin(clamp(v.y / (v.length() || 1), -1, 1)) / RAD;

const VERT = `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

const PANO = `precision highp float; varying vec3 vW;
uniform sampler2D a,b; uniform float m,fade,heading,test; uniform vec3 eye; uniform samplerCube z;
float far(vec3 d){ vec4 c=textureCube(z,d); return (c.r+c.g/255.)*90.; }
// 1 where the picture really saw this spot, 0 where something stood in front of it
float seen(){ vec3 q=vW-eye; float l=length(q); if(l>85.) return 1.; vec3 g=normalize(cross(dFdx(vW),dFdy(vW))), n=q/l, u=normalize(cross(n,vec3(.31,.93,.2))), v=cross(n,u);
  float lim=l-.05-min(l*.006/max(abs(dot(g,n)),.02),.5), k=.009; return (step(lim,far(n))+step(lim,far(n+u*k))+step(lim,far(n-u*k))+step(lim,far(n+v*k))+step(lim,far(n-v*k)))*.2; }
vec3 look(vec3 d){ vec2 uv=vec2(fract((atan(d.x,-d.z)-heading)*.15915494+.5), acos(clamp(d.y,-1.,1.))*.31830989);
  vec3 c=texture2D(a,uv).rgb; return m>0.?mix(c,texture2D(b,uv).rgb,m):c; }
void main(){ vec3 q=vW-eye, d=normalize(q); float k=test>.5?seen():1.;
  if(k<.7&&length(q)<14.){ // something stood in front: borrow the colour from the nearest visible part of the same wall or floor
    vec3 g=normalize(cross(dFdx(vW),dFdy(vW))), u=normalize(cross(d,vec3(.31,.93,.2))), v=cross(d,u); float h=dot(g,q), r=.02;
    for(int i=0;i<5;i++){ vec3 sum=vec3(0.); float n=0.;
      for(int j=0;j<6;j++){ float t=float(j)*1.0472; vec3 e=normalize(d+(u*cos(t)+v*sin(t))*r); float l=h/dot(g,e); if(l>0.&&abs(far(e)-l)<.04+l*.02){ sum+=look(e); n+=1.; } }
      if(n>1.5){ gl_FragColor=vec4(sum/n*fade,.2); return; } r*=1.9; } }
  gl_FragColor=vec4(look(d)*fade,k); }`;
// Writes the distance to the nearest surface, for the test above.
const DIST = `precision highp float; varying vec3 vW; uniform vec3 eye; void main(){ float d=min(distance(vW,eye)/90.,.996)*255.; gl_FragColor=vec4(floor(d)/255.,fract(d),0.,1.); }`;

// The exterior blends the two pictures either side of the camera. Each one only paints
// the parts of the building that it could really see.
const RING = `precision highp float; varying vec3 vW;
uniform sampler2D a0,a1,b0,b1,ta,tb; uniform highp sampler2D z0,z1,tz; uniform mat4 p0,p1,pt[COUNT]; uniform vec3 et[COUNT]; uniform vec3 cam,e0,e1; uniform float m,w; uniform vec2 px; uniform sampler2D ba,bb; uniform vec4 bp; uniform float wide,have;
const float N=1., F=700.;
float lin(float z){ return 2.*N*F/(F+N-(2.*z-1.)*(F-N)); }
float tap(sampler2D z, vec2 uv, float lim){ return step(lim,lin(texture2D(z,uv).r)); }
// Trees and hills beyond the garden: only the house and garden can hide them. Leaves in front of leaves mix softly instead.
bool distant(){ return distance(vW.xz,bp.xz)>wide; }
float hides(float z, float d, vec3 e){ return distance((e+(vW-e)*z/d).xz,bp.xz)<wide?1.:.88; }
// surfaces seen edge-on change depth quickly from one pixel to the next, so they get more slack
float seen(sampler2D z, vec2 uv, float d, vec3 e){
  if(distant()){ float s=0.; for(int j=0;j<5;j++){ vec2 o=j==0?vec2(0.):j==1?px:j==2?-px:j==3?px*vec2(1.,-1.):px*vec2(-1.,1.); float t=lin(texture2D(z,uv+o).r); if(t<d-1.-d*.08) s=max(s,hides(t,d,e)); } return 1.-s; }
  vec3 g=normalize(cross(dFdx(vW),dFdy(vW))); float l=d-.08-min(d*.0032/max(abs(dot(g,normalize(e-vW))),.004),2.5); vec2 q=px*.5;
  return step(8.5, tap(z,uv,l)+tap(z,uv+px,l)+tap(z,uv-px,l)+tap(z,uv+px*vec2(1.,-1.),l)+tap(z,uv+px*vec2(-1.,1.),l)+tap(z,uv+vec2(q.x,0.),l)+tap(z,uv-vec2(q.x,0.),l)+tap(z,uv+vec2(0.,q.y),l)+tap(z,uv-vec2(0.,q.y),l)); }
vec4 view(sampler2D a, sampler2D b, sampler2D z, mat4 p, vec3 e, out float soft){
  vec4 c=p*vec4(vW,1.); vec2 uv=c.xy/c.w*.5+.5; vec2 k=min(uv,1.-uv); soft=c.w>0.?clamp(min(k.x,k.y)*14.+.02,0.,1.):0.;
  vec2 q=clamp(uv,.002,.998); vec3 t=texture2D(a,vec2(q.x,1.-q.y)).rgb; if(m>0.) t=mix(t,texture2D(b,vec2(q.x,1.-q.y)).rgb,m);
  return vec4(t, seen(z,q,c.w,e)); }
vec3 back(){ vec3 d=normalize(vW-bp.xyz); vec2 q=vec2(fract(atan(d.x,-d.z)*.15915494+.5),acos(clamp(d.y,-1.,1.))*.31830989); vec3 c=texture2D(ba,q).rgb; return m>0.?mix(c,texture2D(bb,q).rgb,m):c; }
void main(){ float s0,s1; vec4 c0=view(a0,b0,z0,p0,e0,s0), c1=view(a1,b1,z1,p1,e1,s1);
  float w0=(1.-w)*max(s0,.002)*max(c0.a,.0002), w1=w*max(s1,.002)*max(c1.a,.0002);
  // where only one of the two could see a spot, let it paint alone
  w0+=.03*c0.a*s0; w1+=.03*c1.a*s1;
  vec3 c=c0.rgb*w0+c1.rgb*w1; float n=w0+w1;
  if(n<.02&&have>.5){ c*=1e-5; n*=1e-5; // hidden from both: look the spot up in small copies of all the pictures
    for(int i=0;i<COUNT;i++){ vec4 q=pt[i]*vec4(vW,1.); if(q.w<=0.) continue; vec2 uv=q.xy/q.w*.5+.5; if(min(uv.x,uv.y)<.01||max(uv.x,uv.y)>.99) continue;
      vec2 t=(vec2(mod(float(i),4.),floor(float(i)/4.))+uv)/vec2(4.,ROWS); if(lin(texture2D(tz,t).r)<q.w-.25-q.w*q.w*.0012) continue;
      float k=pow(max(dot(et[i],cam),0.)+.2,6.); vec3 g=texture2D(ta,t).rgb; if(m>0.) g=mix(g,texture2D(tb,t).rgb,m); c+=g*k; n+=k; }
    if(n<5e-6&&bp.w>0.&&distance(vW.xz,bp.xz)>bp.w){ // nobody saw it: the view with the house taken away
      c=back(); n=1.; } }
  c/=max(n,1e-12); float edge=max(s0,s1);
  // tall screens look past the top and bottom of the pictures: more sky and lawn from the view all around
  if(edge<.6&&bp.w>0.&&distance(vW.xz,bp.xz)>bp.w) c=mix(back(),c,smoothstep(.03,.6,edge));
  gl_FragColor=vec4(c,1.); }`;

const MIX = `precision highp float; varying vec2 u; uniform sampler2D a,b; uniform float m;
// each side paints mostly what it could see; the other side fills in the rest
void main(){ vec4 p=texture2D(a,u), q=texture2D(b,u); float s=(1.-m)*(p.a*p.a+.015), t=m*(q.a*q.a+.015); gl_FragColor=vec4((p.rgb*s+q.rgb*t)/(s+t),1.); }`;

/** Loads pictures, keeps the recent ones, and frees graphics memory for the rest. */
class Pictures {
  constructor(max, keep) { this.max = max; this.keep = keep; this.map = new Map(); }
  get(url, size = this.max) {
    const hit = this.map.get(url);
    if (hit) { this.map.delete(url); this.map.set(url, hit); return hit.promise; }
    const e = { tex: null };
    e.promise = (async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status + ' ' + url);
      let img = await createImageBitmap(await res.blob());
      if (img.width > size) {
        const s = await createImageBitmap(img, { resizeWidth: size, resizeHeight: Math.round(img.height * size / img.width), resizeQuality: 'high' });
        img.close(); img = s;
      }
      const t = new THREE.Texture(img);
      t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace;
      t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
      e.tex = t; e.big = img.width > 3000 ? 'room' : img.width > 1000 ? 'view' : null;
      return t;
    })();
    e.promise.catch(() => this.map.delete(url));
    this.map.set(url, e);
    return e.promise;
  }
  ready(url) { return this.map.get(url)?.tex || null; }
  /** Drop the oldest large pictures that are not on screen. */
  trim(inUse) {
    for (const kind of ['room', 'view']) {
      const big = [...this.map].filter(([, e]) => e.big === kind);
      for (const [url, e] of big.slice(0, Math.max(0, big.length - this.keep[kind]))) {
        if (inUse.has(e.tex)) continue;
        e.tex.image.close?.(); e.tex.dispose(); this.map.delete(url);
      }
    }
  }
  dispose() { for (const e of this.map.values()) if (e.tex) { e.tex.image.close?.(); e.tex.dispose(); } this.map.clear(); }
}

export class Engine {
  /** `on` receives: frame(view), scene(id), busy(bool), motion(bool), vr(bool) */
  constructor(canvas, cfg, on) {
    this.cfg = cfg; this.on = on; this.canvas = canvas;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const small = matchMedia('(pointer:coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.smooth = !(small && devicePixelRatio > 1.9), alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.pics = new Pictures(Math.min(this.renderer.capabilities.maxTextureSize, small ? 4096 : 8192), small ? { room: 3, view: 10 } : { room: 6, view: 28 });
    this.small = small;
    this.scene = new THREE.Scene(); this.rig = new THREE.Group(); this.scene.add(this.rig);
    this.camera = new THREE.PerspectiveCamera(60, 1, .05, 1500); this.rig.add(this.camera);
    this.size = [1, 1]; this.mood = cfg.mood; this.next = null; this.moodMix = 0;
    this.view = { yaw: 0, pitch: 0, roll: 0, fov: 78 }; this.aim = { yaw: 0, pitch: 0, fov: 78 }; this.spin = [0, 0];
    this.pos = new V3(); this.mode = 'scene'; this.at = null; this.token = 0; this.zoom = 1;
    this.orbit = { az: 0, el: 0 };
    this.nodes = new Map(cfg.scenes.map((s, i) => [s.id, { s, pos: new V3(...(s.position || [i * 1000, 0, 0])) }]));
    // pictures taken on the way, such as halfway up the stairs
    for (const s of cfg.scenes) for (const l of s.links) for (const p of l.via || []) if (p.panorama) this.nodes.set('via ' + p.position, { s: { ...p, heading: p.heading || 0, links: [], hotspots: [] }, pos: new V3(...p.position), pass: true });
    this.cubes = new Map(); this.geo = null; this.ball = new THREE.SphereGeometry(1, 64, 40);
    this.mixer = { a: null, b: null };
    this.renderer.setAnimationLoop(null);
    this.lost = e => e.preventDefault();
    canvas.addEventListener('webglcontextlost', this.lost);
    canvas.addEventListener('webglcontextrestored', this.back = () => { this.depthDone = new WeakSet(); this.cubes.clear(); this.touch(); });
  }

  /* ---------- loading ---------- */

  async load(progress = () => {}, outside = true, from = this.cfg.exterior?.azimuth ?? 0) {
    const c = this.cfg, jobs = [], ready = new Promise(r => { this.begun = r; });
    let done = 0;
    const add = p => { jobs.push(p.then(x => { progress(++done / jobs.length); return x; })); return p; };
    const gltf = async url => {
      const res = await fetch(url); if (!res.ok) throw new Error(res.status + ' ' + url);
      let data = await res.arrayBuffer();
      // For hosts that refuse .glb files: the same file as text, { "glb": "<base64>" }
      if (/\.json$/i.test(new URL(url).pathname)) data = Uint8Array.from(atob(JSON.parse(new TextDecoder().decode(data)).glb), x => x.charCodeAt(0)).buffer;
      return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, new URL('.', url).href);
    };
    if (c.geometry) add(gltf(c.geometry).then(g => {
      const parts = [];
      g.scene.updateMatrixWorld(true);
      g.scene.traverse(o => { if (o.isMesh) parts.push(o); });
      this.geo = new THREE.Group();
      for (const o of parts) { const m = new THREE.Mesh(o.geometry); m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); m.matrixWorld.copy(o.matrixWorld); this.geo.add(m); }
      const sky = new THREE.Mesh(this.ball); sky.scale.setScalar(600); sky.userData.sky = true; this.geo.add(sky);
      this.geo.visible = false; this.scene.add(this.geo);
    }));
    if (c.exterior?.views) {
      // Four pictures are enough to begin. The rest follow while the visitor looks at the first view.
      const near = [...c.exterior.views].sort((a, b) => Math.abs(wrap(a.azimuth - from)) - Math.abs(wrap(b.azimuth - from)));
      const b = c.exterior.backdrop, far = () => this.pics.get(b.panorama[this.mood], 2048).then(() => this.touch()).catch(() => {});
      if (b) outside ? add(far()) : ready.then(far);
      const first = Promise.all((outside ? near.slice(0, 4) : near.slice(0, 1)).map(v => add(this.pics.get(v.preview[this.mood]))));
      this.around = first.then(() => ready).then(() => this.#aroundAll(near, this.mood)); this.around.catch(() => {});
      this.around.then(() => { if (!navigator.connection?.saveData) for (const m of c.moods) if (m !== this.mood) this.#aroundAll(near, m).catch(() => {}); }, () => {});
    }
    if (c.exterior?.model && !c.exterior.views) add(gltf(c.exterior.model).then(g => this.#daylight(g.scene)));
    await Promise.all(jobs); this.begun();
    if (c.exterior?.views && this.geo) this.#ring();
    this.#pins();
  }

  async #aroundAll(views, mood) {
    for (let i = 0; i < views.length; i += 5) await Promise.all(views.slice(i, i + 5).map(v => this.pics.get(v.preview[mood])));
    this.touch();
  }
  /** The picture for a place on the circle, or the closest one that has arrived. */
  #ringView(i, mood) {
    const n = this.ring.length, ok = v => this.pics.ready(v.image[mood]) || this.pics.ready(v.preview[mood]);
    for (let k = 0; k <= n / 2; k++) for (const j of k ? [i - k, i + k] : [i]) { const v = this.ring[((j % n) + n) % n]; if (ok(v)) return v; }
    return this.ring[i];
  }
  #ring() {
    const e = this.cfg.exterior, cam = new THREE.PerspectiveCamera(2 * Math.atan(Math.tan(e.hfov * RAD / 2) / e.aspect) / RAD, e.aspect, 1, 700);
    this.ring = e.views.map(v => {
      cam.position.copy(this.#orbitPos(v.azimuth, e.elevation)); cam.lookAt(...e.target); cam.updateMatrixWorld(true);
      return { ...v, cam: cam.clone(), matrix: new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), depth: null };
    });
    this.depthMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
    this.depthDone = new WeakSet();
    const n = this.ring.length, rows = Math.ceil(n / 4), t = new V3(...e.target);
    const u = Object.fromEntries('a0 a1 b0 b1 z0 z1 p0 p1 e0 e1 ta tb tz ba bb'.split(' ').map(k => [k, { value: null }]));
    this.ringMat = new THREE.ShaderMaterial({ vertexShader: VERT, side: THREE.DoubleSide, fragmentShader: RING.replace(/COUNT/g, n).replace('ROWS', rows + '.'), uniforms: { ...u, m: { value: 0 }, w: { value: 0 }, cam: { value: new V3() }, bp: { value: new THREE.Vector4(...(e.backdrop?.position || [0, 0, 0]), 0) }, have: { value: 0 }, wide: { value: e.backdrop?.beyond ? e.backdrop.beyond * 1.45 : 1e9 }, px: { value: new THREE.Vector2(2.2 / 1200, 2.2 / 800) }, pt: { value: this.ring.map(v => v.matrix) }, et: { value: this.ring.map(v => v.cam.position.clone().sub(t).normalize()) } } });
    this.sheets = {};
  }
  #depth(v) {
    if (v.depth && this.depthDone.has(v.depth)) return v.depth.depthTexture;
    v.depth ??= new THREE.WebGLRenderTarget(1200, 800, { depthTexture: new THREE.DepthTexture(1200, 800, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.#dress(this.geo, this.depthMat);
    this.renderer.setRenderTarget(v.depth); this.renderer.clear(); this.renderer.render(this.scene, v.cam); this.renderer.setRenderTarget(null);
    this.geo.visible = false; this.depthDone.add(v.depth);
    return v.depth.depthTexture;
  }

  /** Small copies of all exterior pictures (or their depth) on one sheet. */
  #sheet(key) {
    if (this.sheets[key] && this.depthDone.has(this.sheets[key])) return this.sheets[key];
    const n = this.ring.length, W = 480, H = Math.round(W / this.cfg.exterior.aspect), rows = Math.ceil(n / 4), r = this.renderer, depth = key === 'depth';
    if (!depth && !this.ring.every(v => this.pics.ready(v.preview[key]))) return null;
    const rt = this.sheets[key] ??= new THREE.WebGLRenderTarget(W * 4, H * rows, depth ? { depthTexture: new THREE.DepthTexture(W * 4, H * rows, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } : { depthBuffer: false });
    this.flat ??= { cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene: new THREE.Scene().add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, uniforms: { a: { value: null } }, vertexShader: 'varying vec2 u; void main(){u=vec2(uv.x,1.-uv.y); gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u; uniform sampler2D a; void main(){gl_FragColor=texture2D(a,u);}' }))) };
    r.autoClear = false; r.setRenderTarget(rt); r.clear(); if (depth) this.#dress(this.geo, this.depthMat);
    this.ring.forEach((v, i) => {
      rt.viewport.set(i % 4 * W, Math.floor(i / 4) * H, W, H); r.setRenderTarget(rt);
      if (depth) r.render(this.scene, v.cam); else { this.flat.scene.children[0].material.uniforms.a.value = this.pics.ready(v.preview[key]); r.render(this.flat.scene, this.flat.cam); }
    });
    r.autoClear = true; r.setRenderTarget(null); this.geo.visible = false; this.depthDone.add(rt);
    return rt;
  }

  /** An ordinary 3D model of the outside, lit live. Used when there are no exterior pictures. */
  #daylight(model) {
    const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), box = new THREE.Box3().setFromObject(model), r = box.getSize(new V3()).length() / 2;
    sun.position.set(-r, r * 1.4, r); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .04;
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, far: r * 5 });
    model.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.live = new THREE.Group(); this.live.add(model, hemi, sun, sun.target); this.live.visible = false; this.scene.add(this.live);
    const look = { day: ['#bcd6ea', '#dfeaf2', '#7c7a68', 2.2, '#fff1dc', 3], twilight: ['#4a4a78', '#8f83b5', '#4a3a34', 1.1, '#ff9a62', 1.3] };
    this.lightUp = () => {
      const p = look[this.mood] || look.day, q = look[this.next] || p, t = this.moodMix, mix = i => new THREE.Color(p[i]).lerp(new THREE.Color(q[i]), t);
      this.sky = mix(0); hemi.color = mix(1); hemi.groundColor = mix(2); hemi.intensity = p[3] + (q[3] - p[3]) * t; sun.color = mix(4); sun.intensity = p[5] + (q[5] - p[5]) * t;
    };
  }

  /* ---------- layers: one way of painting the building ---------- */

  #layer(id) {
    if (id === 'exterior') return { id, outside: true };
    const node = this.nodes.get(id), { s, pos } = node;
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: PANO, side: THREE.DoubleSide, uniforms: { a: { value: null }, b: { value: null }, m: { value: 0 }, fade: { value: 1 }, heading: { value: s.heading * RAD }, eye: { value: pos }, z: { value: null }, test: { value: 0 } } });
    return { id: node.pass ? null : id, s, pos, mat, shift: new V3() };
  }
  /** Distances around a viewpoint, drawn once from the 3D model. */
  #around(pos) {
    const key = pos.toArray().map(x => x.toFixed(2)).join(); let c = this.cubes.get(key);
    if (!c) {
      const r = this.renderer, rt = new THREE.WebGLCubeRenderTarget(this.small ? 384 : 512, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
      this.distMat ??= new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: DIST, side: THREE.DoubleSide, uniforms: { eye: { value: new V3() } } }); this.distMat.uniforms.eye.value.copy(pos);
      const cam = new THREE.CubeCamera(.03, 700, rt), shown = this.sphere?.visible; if (this.sphere) this.sphere.visible = false;
      cam.position.copy(pos); this.#dress(this.geo, this.distMat); cam.updateMatrixWorld(true); cam.update(r, this.scene); this.geo.visible = false; if (this.sphere) this.sphere.visible = shown;
      this.cubes.set(key, c = rt);
    }
    return c.texture;
  }
  #best(s, mood) { return this.pics.ready(s.panorama[mood]) || this.pics.ready(s.preview[mood]); }

  #dress(group, mat) { group.visible = true; for (const m of group.children) m.material = mat; }

  /** Draw one layer. `target` null is the screen. */
  #draw(layer, target) {
    const r = this.renderer, cam = this.camera;
    if (this.geo) this.geo.visible = false; if (this.live) this.live.visible = false; if (this.sphere) this.sphere.visible = false;
    r.setClearColor('#000');
    this.rig.position.copy(this.pos);
    if (layer.outside && this.ring) {
      const e = this.cfg.exterior, n = this.ring.length, d = this.pos.clone().sub(new V3(...e.target)), az = (((Math.atan2(-d.x, d.z) / RAD) % 360) + 360) % 360, k = az / 360 * n, i = Math.floor(k) % n;
      const u = this.ringMat.uniforms, pic = (v, m) => this.pics.ready(v.image[m]) || this.pics.ready(v.preview[m]);
      [this.#ringView(i, this.mood), this.#ringView((i + 1) % n, this.mood)].forEach((v, j) => { u['z' + j].value = this.#depth(v); u['p' + j].value = v.matrix; u['e' + j].value = v.cam.position; u['a' + j].value = pic(v, this.mood); u['b' + j].value = (this.next && pic(v, this.next)) || u['a' + j].value; });
      u.tz.value = this.#sheet('depth').depthTexture; u.ta.value = this.#sheet(this.mood)?.texture; u.tb.value = (this.next && this.#sheet(this.next)?.texture) || u.ta.value; u.cam.value.copy(d).normalize(); u.have.value = u.ta.value ? 1 : 0;
      if (e.backdrop) { const b = m => m && this.pics.ready(e.backdrop.panorama[m]); u.ba.value = b(this.mood); u.bb.value = b(this.next) || u.ba.value; u.bp.value.w = u.ba.value ? e.backdrop.beyond : 0; }
      u.m.value = this.moodMix; u.w.value = smooth(.18, .82, k - Math.floor(k)); this.pair = [i, (i + 1) % n];
      this.#dress(this.geo, this.ringMat);
    } else if (layer.outside) {
      this.lightUp(); r.setClearColor(this.sky); this.live.visible = true;
    } else {
      const u = layer.mat.uniforms;
      u.a.value = this.#best(layer.s, this.mood) || this.#best(layer.s, this.next); u.b.value = this.next ? this.#best(layer.s, this.next) || u.a.value : u.a.value; u.m.value = this.moodMix; u.fade.value = this.fade ?? 1;
      u.test.value = target && this.geo && !this.flight?.flat ? 1 : 0; if (u.test.value) u.z.value = this.#around(layer.pos);
      if (this.geo && !layer.flat) this.#dress(this.geo, layer.mat);
      else {
        if (!this.sphere) { this.sphere = new THREE.Mesh(this.ball); this.scene.add(this.sphere); }
        this.sphere.visible = true; this.sphere.material = layer.mat; this.sphere.position.copy(layer.pos); this.sphere.scale.setScalar(5);
        this.rig.position.copy(layer.pos).add(layer.shift);
      }
    }
    this.rig.updateMatrixWorld(true);
    r.setRenderTarget(target); r.render(this.scene, cam); r.setRenderTarget(null);
  }

  #blend(a, b, m) {
    if (!b || m <= 0) return this.#draw(a, null);
    if (m >= 1) return this.#draw(b, null);
    const [w, h] = this.renderer.getDrawingBufferSize(new THREE.Vector2()).toArray();
    if (!this.fx) {
      const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene();
      const mat = new THREE.ShaderMaterial({ depthTest: false, vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: MIX, uniforms: { a: { value: null }, b: { value: null }, m: { value: 0 } } });
      scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)); this.fx = { cam, scene, mat, t: [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, { samples: this.smooth ? 4 : 0 })) };
    }
    for (const t of this.fx.t) if (t.width !== w || t.height !== h) t.setSize(w, h);
    this.#draw(a, this.fx.t[0]); this.#draw(b, this.fx.t[1]);
    const u = this.fx.mat.uniforms; u.a.value = this.fx.t[0].texture; u.b.value = this.fx.t[1].texture; u.m.value = m;
    this.renderer.render(this.fx.scene, this.fx.cam);
  }

  /* ---------- getting around ---------- */

  #orbitPos(az, el) {
    const e = this.cfg.exterior, r = e.radius, c = Math.cos(el * RAD);
    return new V3(-Math.sin(az * RAD) * c, Math.sin(el * RAD), Math.cos(az * RAD) * c).multiplyScalar(r).add(new V3(...e.target));
  }
  #orbitLook(p) { const d = new V3(...this.cfg.exterior.target).sub(p); return { yaw: yawOf(d), pitch: pitchOf(d) }; }

  /** Rooms to pass through, using the links between scenes. */
  #route(from, to) {
    const prev = new Map([[from, null]]), q = [from];
    while (q.length && !prev.has(to)) { const id = q.shift(); for (const l of this.nodes.get(id).s.links) if (!prev.has(l.to)) { prev.set(l.to, id); q.push(l.to); } }
    if (!prev.has(to)) return [from, to];
    const out = []; for (let id = to; id; id = prev.get(id)) out.unshift(id);
    return out;
  }
  #via(a, b) {
    const f = this.nodes.get(a).s.links.find(l => l.to === b)?.via, r = this.nodes.get(b).s.links.find(l => l.to === a)?.via;
    return (f || (r && [...r].reverse()) || []).map(p => Object.assign(new V3(...(p.position || p)), { stop: p.panorama ? 'via ' + p.position : null }));
  }

  async #fetchFor(ids, mood = this.mood) {
    await Promise.all(ids.filter(id => id !== 'exterior').map(id => { const s = this.nodes.get(id).s; return this.pics.ready(s.panorama[mood]) ? null : this.pics.get(s.preview[mood]); }));
  }

  /** Show a place at once, for the first picture. */
  async jump(id, view, mood = this.mood) {
    const token = ++this.token; this.mood = mood;
    if (id === 'exterior') { this.orbit = { az: view?.yaw ?? this.cfg.exterior.azimuth, el: this.cfg.exterior.elevation }; this.aimOrbit = { ...this.orbit }; }
    else await this.#fetchFor([id]);
    if (token !== this.token) return;
    this.#arrive(id, view);
  }
  #arrive(id, view) {
    this.at = id; this.mode = id === 'exterior' ? 'orbit' : 'scene'; this.layer = this.#layer(id); this.flight = null; this.spin = [0, 0]; this.zoom = 1;
    if (id !== 'exterior') {
      const n = this.nodes.get(id), v = view || n.s.view;
      this.pos.copy(n.pos); Object.assign(this.view, { yaw: v.yaw, pitch: v.pitch }); this.aim = { yaw: v.yaw, pitch: v.pitch };
    }
    if (this.gyro) this.gyro.fresh = true; // the phone's direction now means the view we arrive with
    this.view.fov = this.#fov(); this.on.scene(id); this.on.busy(false); this.#sharpen(); this.touch();
  }

  /** Travel to a scene or to 'exterior'. `walk` keeps the direction of travel on arrival. */
  async go(to, { walk } = {}) {
    if (to === this.at && !this.flight) return this.reset();
    if (this.flight) { if (this.flight.to === to) return; this.#arrive(this.flight.to); }
    const token = ++this.token, from = this.at, ext = this.cfg.exterior;
    this.idle = false; this.on.busy(true);
    if (this.renderer.xr.isPresenting) return this.#teleport(to, token);
    const entry = ext?.entry;
    let ids = from === 'exterior' ? ['exterior', ...(to === entry ? [entry] : this.#route(entry, to))] : to === 'exterior' ? [...(from === entry ? [entry] : this.#route(from, entry)), 'exterior'] : this.#route(from, to);
    const extra = ids.flatMap((id, i) => (i && id !== 'exterior' && ids[i - 1] !== 'exterior' ? this.#via(ids[i - 1], id).map(p => p.stop).filter(Boolean) : []));
    try { await Promise.all([this.#fetchFor([...ids, ...extra]), to === 'exterior' ? this.around : null]); } catch (e) { if (token === this.token) this.on.busy(false); throw e; }
    if (token !== this.token) return;
    const solid = this.geo && ids.every(id => id === 'exterior' || this.nodes.get(id).s.position);
    if (this.calm || !solid) {
      // Without 3D geometry: step towards the door while the pictures cross.
      const l = from !== 'exterior' && this.nodes.get(from).s.links.find(x => x.to === to), y = l && Number.isFinite(l.yaw) ? l.yaw : this.view.yaw;
      const a = this.layer, b = this.#layer(to), out = to === 'exterior', keep = walk && l && this.nodes.get(from).s.oriented && b.s?.oriented;
      if (out) { this.orbit = { az: ext.azimuth, el: ext.elevation }; this.aimOrbit = { ...this.orbit }; }
      return this.#run({ to, flat: true, a, b, face: this.calm || !l ? null : y, end: out ? null : { yaw: keep ? y : b.s.view.yaw, pitch: keep ? 0 : b.s.view.pitch }, ms: this.calm ? 260 : 1100 }, token);
    }
    // Before going in, swing round to the side of the house with the way in.
    const front = ext && this.nodes.get(entry).s.position ? (() => { const p = this.nodes.get(entry).pos, t = ext.target; return Math.atan2(-(p.x - t[0]), p.z - t[2]) / RAD; })() : 0;
    if (from === 'exterior') {
      const d = wrap(front - this.orbit.az);
      if (Math.abs(d) > 28) {
        const a = { ...this.orbit }, end = front - Math.sign(d) * 12;
        if (!await this.#run({ to: 'exterior', swing: t => { this.orbit.az = a.az + wrap(end - a.az) * ease(t); this.orbit.el = a.el + (ext.elevation - a.el) * ease(t); }, ms: 700 + Math.abs(d) * 9 }, token)) return;
      }
    }
    const pts = [this.pos.clone()], marks = [0], names = [from];
    for (let i = 1; i < ids.length; i++) {
      if (ids[i] === 'exterior') pts.push(this.#orbitPos(front, ext.elevation));
      else {
        if (ids[i - 1] !== 'exterior') for (const p of this.#via(ids[i - 1], ids[i])) { pts.push(p); if (p.stop) { marks.push(pts.length - 1); names.push(p.stop); } }
        pts.push(this.nodes.get(ids[i]).pos.clone());
      }
      marks.push(pts.length - 1); names.push(ids[i]);
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); curve.arcLengthDivisions = 400;
    const total = curve.getLength(), lens = curve.getLengths(400), stops = marks.map(m => lens[Math.round(m / (pts.length - 1) * 400)] / total);
    const last = curve.getTangentAt(1), end = to === 'exterior' ? this.#orbitLook(pts.at(-1)) : walk ? { yaw: yawOf(last), pitch: 0 } : this.nodes.get(to).s.view;
    if (to === 'exterior') { this.orbit = { az: front, el: ext.elevation }; this.aimOrbit = { ...this.orbit }; }
    const layers = names.map((id, i) => (i ? this.#layer(id) : this.layer));
    // Leaving a house is a pull back, not a turn: keep looking at it.
    await this.#run({ to, curve, stops, layers, start: { ...this.view }, end, backwards: to === 'exterior', ms: clamp(900 + total * 230, 1600, 6200) }, token);
  }

  #run(f, token) {
    f.t0 = null; f.token = token; f.fov0 = this.view.fov; this.flight = f; this.zoom = 1; this.spin = [0, 0]; this.touch();
    return new Promise(r => { f.done = r; });
  }

  #fly(now) {
    const f = this.flight; f.t0 ??= now;
    const t = clamp((now - f.t0) / f.ms, 0, 1), v = this.view;
    if (f.swing) {
      f.swing(t); this.aimOrbit = { ...this.orbit }; this.#place(); this.#draw(this.layer, null);
      if (t === 1) { this.flight = null; f.done(true); }
      return;
    }
    const fov = this.#fov(f.to === 'exterior' ? 'orbit' : 'scene');
    v.fov = f.fov0 + (fov - f.fov0) * ease(t); v.roll *= .9;
    if (f.flat) {
      const s = ease(t);
      if (f.face !== null) { v.yaw = turn(f.y0 ??= v.yaw, f.face, smooth(0, .45, t)); const d = new V3(...direction(f.face, 0)); if (f.a.shift) f.a.shift.copy(d).multiplyScalar(1.6 * s); if (f.b.shift) f.b.shift.copy(d).multiplyScalar(-1.6 * (1 - s)); }
      const side = b => { const y = { yaw: v.yaw, pitch: v.pitch }; if (b && f.end && !(f.face !== null && f.end.yaw === f.face)) Object.assign(v, f.end); this.#aimCamera(); Object.assign(v, y); };
      const m = smooth(.3, .95, t);
      if (f.a.outside !== f.b.outside || (f.end && f.face === null)) { if (m > .5) side(true); else this.#aimCamera(); if (f.b.outside && m > .5) { this.mode = 'orbit'; this.#place(); } this.fade = f.a.outside === f.b.outside ? Math.abs(1 - 2 * m) : 1; this.#draw(m > .5 ? f.b : f.a, null); this.fade = 1; }
      else { this.#aimCamera(); this.#blend(f.a, f.b, m); }
    } else {
      const s = ease(t), k = clamp(f.stops.findIndex(x => x > s) - 1, 0, f.stops.length - 2), kk = s >= 1 ? f.stops.length - 2 : k;
      f.curve.getPointAt(s, this.pos);
      const ahead = f.curve.getPointAt(clamp(s + .06, 0, 1)).sub(f.curve.getPointAt(clamp(s - .02, 0, 1)));
      if (f.backwards) ahead.negate();
      const py = ahead.lengthSq() > 1e-6 ? yawOf(ahead) : v.yaw, pp = clamp(pitchOf(ahead) * .45, -16, 16);
      f.py = f.py === undefined ? py : turn(f.py, py, 1 - Math.exp(-Math.min(now - (f.seen ?? now), 60) * .0105)); f.seen = now;
      const i = smooth(0, .34, t), o = smooth(.52, 1, t);
      v.yaw = turn(turn(f.start.yaw, f.py, i), f.end.yaw, o); v.pitch = (f.start.pitch * (1 - i) + pp * i) * (1 - o) + f.end.pitch * o;
      this.#aimCamera();
      this.#blend(f.layers[kk], f.layers[kk + 1], cross((s - f.stops[kk]) / Math.max(1e-6, f.stops[kk + 1] - f.stops[kk])));
      this.where = f.layers[(s - f.stops[kk]) / (f.stops[kk + 1] - f.stops[kk]) > .5 ? kk + 1 : kk].id || this.where;
    }
    if (t === 1) {
      const end = f.to === 'exterior' ? null : f.flat ? f.end : { yaw: v.yaw, pitch: v.pitch };
      const old = f.layers || [f.a]; this.#arrive(f.to, end); for (const l of old) if (l !== this.layer) l.mat?.dispose(); f.done(true);
    }
  }

  async #teleport(to, token) {
    if (to === 'exterior') to = this.cfg.exterior.entry;
    await this.#fetchFor([to]); if (token !== this.token) return;
    const t0 = performance.now(), step = up => new Promise(r => { this.fader = now => { const t = clamp((now - t0 - (up ? 220 : 0)) / 220, 0, 1); this.fade = up ? t : 1 - t; if (t === 1) { this.fader = null; r(); } }; });
    await step(false); this.#arrive(to); this.#markers(); await step(true);
  }

  reset() {
    this.zoom = 1; this.spin = [0, 0];
    if (this.mode === 'orbit') this.aimOrbit = { az: this.orbit.az + wrap(this.cfg.exterior.azimuth - this.orbit.az), el: this.cfg.exterior.elevation };
    else { const v = this.nodes.get(this.at).s.view; this.aim = { yaw: this.view.yaw + wrap(v.yaw - this.view.yaw), pitch: v.pitch }; if (this.gyro) this.gyro.offset += wrap(v.yaw - this.view.yaw); }
    this.slow = performance.now() + 900; this.touch();
  }

  async setMood(mood) {
    if (mood === (this.next || this.mood)) return;
    const want = this.wantMood = mood;
    const e = this.cfg.exterior, s = this.at === 'exterior' ? null : this.nodes.get(this.at).s;
    if (this.ring) {
      const near = this.mode === 'orbit' ? this.ring : [];
      await Promise.all(near.map(v => this.pics.get(v.preview[mood])));
      if (e.backdrop) this.pics.get(e.backdrop.panorama[mood], 2048).then(() => this.touch()).catch(() => {});
      if (this.mode !== 'orbit') Promise.all(e.views.map(v => this.pics.get(v.preview[mood]))).catch(() => {});
    }
    if (s) await this.pics.get(s.preview[mood]);
    if (want !== this.wantMood) return;
    if (this.next) { if (this.moodMix > .5) this.mood = this.next; this.moodMix = 0; }
    this.next = mood; this.moodT0 = null; this.#sharpen(mood); this.touch();
  }

  /** Swap in full-size pictures for what is on screen. */
  #sharpen(mood = this.next || this.mood) {
    const urls = this.mode === 'orbit' ? (this.ring && this.pair ? [0, 1, 2, -1, 3, -2].map(k => (this.pair[0] + k + this.ring.length) % this.ring.length).map(i => this.ring[i].image[mood]) : this.ring ? [0].map(i => this.ring[i].image[mood]) : []) : [this.nodes.get(this.at).s.panorama[mood]];
    for (const u of urls) if (!this.pics.map.has(u)) this.pics.get(u).then(() => { this.touch(); this.pics.trim(this.#inUse()); }).catch(e => console.warn('[walkthrough] Keeping the small picture:', e.message));
    if (this.mode === 'scene' && !navigator.connection?.saveData) for (const l of this.nodes.get(this.at).s.links) for (const s of [this.nodes.get(l.to).s, ...(l.via || []).filter(p => p.panorama)]) this.pics.get(s.preview[mood]).catch(() => {});
  }
  #inUse() {
    const set = new Set(), add = u => { const t = u && this.pics.ready(u); if (t) set.add(t); };
    for (const m of [this.mood, this.next]) if (m) {
      for (const id of [this.at, this.flight?.to]) if (id && id !== 'exterior') add(this.nodes.get(id).s.panorama[m]);
      if (this.mode === 'orbit' && this.pair) for (const i of this.pair) add(this.ring[i].image[m]);
      add(this.cfg.exterior?.backdrop?.panorama[m]);
    }
    return set;
  }

  /* ---------- looking around ---------- */

  #fov(mode = this.mode) {
    const [w, h] = this.size, tall = h > w;
    return (mode === 'orbit' ? (tall ? 78 : (w / h > 2 ? 72 : 66)) : 80) * this.zoom;
  }
  drag(dx, dy) { // pixels
    if (this.flight) return;
    const k = this.view.fov / Math.max(...this.size); this.idle = false;
    if (this.mode === 'orbit') { this.aimOrbit.az += dx * k * 1.9; this.aimOrbit.el = clamp(this.aimOrbit.el + dy * k * .6, this.cfg.exterior.elevation - (this.ring ? 6 : 10), this.cfg.exterior.elevation + (this.ring ? 9 : 50)); }
    else { this.aim.yaw -= dx * k; this.aim.pitch = clamp(this.aim.pitch + dy * k, -85, 85); if (this.gyro) { this.gyro.offset -= dx * k; this.view.yaw -= dx * k; } }
    this.slow = 0; this.touch();
  }
  fling(vx, vy) { this.spin = this.calm ? [0, 0] : [vx, vy]; this.touch(); }
  zoomBy(f) { this.zoom = clamp(this.zoom * f, .42, 1.12); this.idle = false; this.touch(); }
  lookAt(yaw, pitch) { this.aim = { yaw: this.view.yaw + wrap(yaw - this.view.yaw), pitch }; if (this.gyro) this.gyro.offset += wrap(yaw - this.view.yaw); this.slow = performance.now() + 900; this.touch(); }

  #place() {
    this.pos.copy(this.#orbitPos(this.orbit.az, this.orbit.el));
    const l = this.#orbitLook(this.pos); this.view.yaw = l.yaw; this.view.pitch = l.pitch; this.#aimCamera();
  }
  #aimCamera() {
    const v = this.view, [w, h] = this.size, L = Math.max(w, h), c = this.camera;
    c.aspect = w / h; c.fov = 2 * Math.atan(Math.tan(v.fov * RAD / 2) * h / L) / RAD; c.updateProjectionMatrix();
    c.position.set(0, 0, 0); c.rotation.set(v.pitch * RAD, -v.yaw * RAD, (v.roll || 0) * RAD, 'YXZ');
  }

  resize(w, h) {
    if (!w || !h) return;
    this.size = [w, h];
    if (this.renderer.xr.isPresenting) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.small ? 2 : 2)); this.renderer.setSize(w, h, false);
    if (this.layer) { this.view.fov = this.#fov(); cancelAnimationFrame(this.raf); this.raf = 0; this.#frame(performance.now()); }
  }
  touch() { if (!this.gone && !this.renderer.xr.isPresenting) this.raf ||= requestAnimationFrame(t => { this.raf = 0; this.#frame(t); }); }

  #frame(now) {
    if (!this.layer || this.gone) return;
    const dt = clamp((now - (this.last || now)) / 1000, .001, .05); this.last = now;
    let busy = false;
    if (this.next) {
      this.moodT0 ??= now; this.moodMix = ease(clamp((now - this.moodT0) / (this.calm ? 200 : 1300), 0, 1)); busy = true;
      if (this.moodMix === 1) { this.mood = this.next; this.next = null; this.moodMix = 0; }
    }
    if (this.flight) { this.#fly(now); busy = true; }
    else {
      const k = 1 - Math.exp(-dt * (now < this.slow ? 5 : 13)), v = this.view;
      if (Math.hypot(...this.spin) > .15) { this.drag(...this.spin); this.spin = this.spin.map(s => s * Math.exp(-dt * 4.2)); busy = true; }
      if (this.mode === 'orbit') {
        if (this.idle) { this.aimOrbit.az += dt * 3; busy = true; }
        const da = this.aimOrbit.az - this.orbit.az, de = this.aimOrbit.el - this.orbit.el;
        this.orbit.az += da * k; this.orbit.el += de * k; if (Math.abs(da) + Math.abs(de) > .01) busy = true;
      } else if (!this.gyro) {
        const dy = this.aim.yaw - v.yaw, dp = this.aim.pitch - v.pitch; v.yaw += dy * k; v.pitch += dp * k; if (Math.abs(dy) + Math.abs(dp) > .01) busy = true;
      }
      const f = this.#fov(), df = f - v.fov; v.fov += df * k; if (Math.abs(df) > .01) busy = true;
      if (this.mode === 'orbit') { const p = this.pair?.[0]; this.#place(); this.#draw(this.layer, null); if (this.pair && this.pair[0] !== p) this.#sharpen(); } else { this.#aimCamera(); this.#draw(this.layer, null); }
      this.where = this.at;
    }
    this.camera.updateMatrixWorld(true);
    this.on.frame(this);
    if (busy) this.touch();
  }

  /* ---------- pins ---------- */

  pointOf(id, h) { // where a hotspot or door is, in the 3D world
    if (h.position) return new V3(...h.position);
    const n = id === 'exterior' ? null : this.nodes.get(id);
    return n && Number.isFinite(h.yaw) ? n.pos.clone().add(new V3(...direction(h.yaw, h.pitch || 0)).multiplyScalar(4)) : null;
  }
  /** Screen position, or null when it is behind the camera. x and y run from -1 to 1. */
  project(p) {
    const q = p.clone().sub(this.rig.position), f = new V3(...direction(this.view.yaw, this.view.pitch)), front = q.normalize().dot(f);
    const s = p.clone().project(this.camera); return { x: s.x, y: s.y, front: front > .12, yaw: yawOf(q), pitch: pitchOf(q) };
  }
  /** Work out once, from 12 directions, when the building hides an exterior pin. */
  #pins() {
    this.hidden = new Map();
    const e = this.cfg.exterior, model = this.geo || this.live; if (!e || !model || !e.hotspots.length) return;
    const jobs = e.hotspots.flatMap((h, i) => Array.from({ length: 12 }, (_, k) => [h, i, k])).sort((a, b) => Math.abs(wrap(a[2] * 30 - e.azimuth)) - Math.abs(wrap(b[2] * 30 - e.azimuth))), ray = new THREE.Raycaster();
    const work = () => {
      if (this.gone) return;
      const t = performance.now();
      while (jobs.length && performance.now() - t < 10) {
        const [h, i, k] = jobs.shift(), a = this.#orbitPos(k * 30, e.elevation), b = new V3(...h.position), d = b.clone().sub(a), L = d.length();
        ray.set(a, d.normalize()); ray.far = L - .35;
        const hits = ray.intersectObjects(model.children.filter(m => !m.userData.sky), true);
        if (!this.hidden.has(i)) this.hidden.set(i, []); this.hidden.get(i)[k] = hits.length > 0;
      }
      if (jobs.length) setTimeout(work, 30); else this.touch();
    };
    setTimeout(work, 600);
  }
  pinHidden(i) { return this.hidden.get(i)?.[((Math.round(this.orbit.az / 30) % 12) + 12) % 12] ?? true; }

  /* ---------- moving the phone, and headsets ---------- */

  async startGyro() {
    if (!window.DeviceOrientationEvent) return false;
    try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() === 'denied') return false; } catch { return false; }
    const g = this.gyro = { offset: null }, R = RAD;
    return new Promise(ok => {
      const giveUp = setTimeout(() => { this.stopGyro(); ok(false); }, 1200);
      g.fn = e => {
        if (e.alpha === null || e.beta === null) return;
        if (g.offset === null) { clearTimeout(giveUp); ok(true); }
        const [ca, sa, cb, sb, cg, sg] = [Math.cos(e.alpha * R), Math.sin(e.alpha * R), Math.cos(e.beta * R), Math.sin(e.beta * R), Math.cos(e.gamma * R), Math.sin(e.gamma * R)];
        const s = (screen.orientation?.angle ?? window.orientation ?? 0) * R, cs = Math.cos(s), ss = Math.sin(s);
        const X = [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg], Y = [-sa * cb, ca * cb, sb], f = [-(ca * sg + sa * sb * cg), -(sa * sg - ca * sb * cg), -(cb * cg)];
        const yaw = Math.atan2(f[0], f[1]), r = X.map((x, i) => x * cs - Y[i] * ss), u = X.map((x, i) => x * ss + Y[i] * cs), flat = [Math.cos(yaw), -Math.sin(yaw), 0], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        if (g.offset === null || g.fresh) { g.offset = this.view.yaw - yaw / R; g.fresh = false; }
        if (this.flight || this.mode === 'orbit') { g.offset = this.view.yaw - yaw / R; return; }
        Object.assign(this.view, { yaw: yaw / R + g.offset, pitch: clamp(Math.asin(clamp(f[2], -1, 1)) / R, -89, 89), roll: Math.atan2(-dot(u, flat), dot(r, flat)) / R });
        this.aim = { yaw: this.view.yaw, pitch: this.view.pitch }; this.touch();
      };
      addEventListener('deviceorientation', g.fn);
    });
  }
  stopGyro() { if (!this.gyro) return; removeEventListener('deviceorientation', this.gyro.fn); this.gyro = null; this.view.roll = 0; this.aim = { yaw: this.view.yaw, pitch: this.view.pitch }; this.touch(); }

  static async vrReady() { try { return !!await navigator.xr?.isSessionSupported('immersive-vr'); } catch { return false; } }
  async startVR() {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] }), xr = this.renderer.xr;
    if (this.mode === 'orbit') { const id = this.cfg.exterior.entry; await this.#fetchFor([id]); this.#arrive(id); }
    this.flight = null; cancelAnimationFrame(this.raf); this.raf = 0;
    xr.enabled = true; xr.setReferenceSpaceType('local'); // the photo already has the height of a person's eyes
    await xr.setSession(session);
    this.rig.position.copy(this.pos); this.rig.rotation.set(0, -this.view.yaw * RAD, 0); this.camera.rotation.set(0, 0, 0);
    this.hands = [0, 1].map(i => {
      const c = xr.getController(i), line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(), new V3(0, 0, -3)]), new THREE.LineBasicMaterial({ color: '#fff', transparent: true, opacity: .6 }));
      c.add(line); this.rig.add(c); c.addEventListener('select', this.pick = () => this.#point(c)); return c;
    });
    this.#markers(); this.on.vr(true);
    this.renderer.setAnimationLoop(now => {
      this.fader?.(now);
      const l = this.layer, u = l.mat.uniforms; u.a.value = this.#best(l.s, this.mood); u.b.value = u.a.value; u.m.value = 0; u.fade.value = this.fade ?? 1;
      if (this.geo) this.#dress(this.geo, l.mat); else { this.sphere ??= this.scene.add(new THREE.Mesh(this.ball)).children.at(-1); this.sphere.visible = true; this.sphere.material = l.mat; this.sphere.position.copy(l.pos); this.sphere.scale.setScalar(5); }
      this.rig.position.copy(l.pos); this.renderer.render(this.scene, this.camera);
    });
    session.addEventListener('end', () => {
      this.renderer.setAnimationLoop(null); xr.enabled = false; this.marks?.removeFromParent(); this.marks = null; this.hands.forEach(c => c.removeFromParent()); this.fader = null; this.fade = 1;
      this.rig.rotation.set(0, 0, 0); this.on.vr(false); this.resize(...this.size); this.touch();
    }, { once: true });
    this.session = session;
  }
  #markers() {
    this.marks?.removeFromParent(); this.marks = new THREE.Group();
    const ring = new THREE.RingGeometry(.17, .25, 40), mat = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: .9 });
    for (const l of this.nodes.get(this.at).s.links) {
      const p = this.doorPoint(this.at, l); if (!p) continue;
      const m = new THREE.Mesh(ring, mat); m.position.copy(p); m.rotation.x = -Math.PI / 2; m.renderOrder = 9; m.userData.to = l.to; this.marks.add(m);
    }
    this.scene.add(this.marks);
  }
  #point(c) {
    const o = new V3().setFromMatrixPosition(c.matrixWorld), d = new V3(0, 0, -1).transformDirection(c.matrixWorld);
    const best = this.marks.children.map(m => [m.position.clone().sub(o).normalize().angleTo(d), m.userData.to]).sort((a, b) => a[0] - b[0])[0];
    if (best && best[0] < 22 * RAD) this.go(best[1], { walk: true });
  }
  /** The spot on the floor that leads to another scene. */
  doorPoint(id, l) {
    if (l.at) return new V3(...l.at);
    const a = this.nodes.get(id), b = this.nodes.get(l.to);
    if (Number.isFinite(l.yaw)) return this.pointOf(id, { yaw: l.yaw, pitch: Math.min(l.pitch ?? -18, -4) });
    if (!a.s.position || !b.s.position) return null;
    const first = this.#via(id, l.to)[0] || b.pos, d = first.clone().sub(a.pos); d.y = 0; const L = d.length();
    return a.pos.clone().add(d.multiplyScalar(Math.min(1, 3.4 / L))).setY(a.pos.y - 1.55);
  }

  dispose() {
    this.gone = true; this.token++; cancelAnimationFrame(this.raf); this.session?.end().catch(() => {}); this.stopGyro(); this.pics.dispose();
    this.canvas.removeEventListener('webglcontextlost', this.lost); this.canvas.removeEventListener('webglcontextrestored', this.back);
    for (const c of this.cubes.values()) c.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss();
  }
}
