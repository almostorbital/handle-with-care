"use strict";
// ---------- Handle With Care: shared helpers (rendering, sound, input, collision) ----------
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const $ = id => document.getElementById(id);

// PIXEL: the game draws at 1/PIXEL of the screen resolution and is blown up with hard edges, for a chunky pixelated look (1 = sharp)
const PIXEL = 4;
const renderer = new THREE.WebGLRenderer({ antialias: PIXEL <= 1 });
renderer.setPixelRatio(PIXEL > 1 ? 1 / PIXEL : Math.min(window.devicePixelRatio || 1, 2));
renderer.domElement.style.imageRendering = 'pixelated';
renderer.setSize(innerWidth, innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e1116);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 200);
camera.rotation.order = 'YXZ';
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const M = c => new THREE.MeshLambertMaterial({ color: c });
const glow = (c, k = 1) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k, roughness: 0.4 });
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}
function labelTex(text, bg, fg, w = 512, h = 96, font = 'bold 56px Arial') {
  return canvasTex(w, h, c => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 2); });
}
function sign(text, bg, fg, x, y, z, ry, w = 2.4, h = 0.5) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: labelTex(text, bg, fg, 512, Math.round(512 * h / w), 'bold ' + Math.round(300 * h / w) + 'px Arial') }));
  m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
}

// ---------- sound (all made up on the spot, no files) ----------
let actx = null;
function audio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) {} return actx; }
function tone(type, f0, f1, dur, vol, delay = 0) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, vol, freq = 1000, delay = 0) {
  const a = audio(); if (!a) return;
  const n = Math.floor(a.sampleRate * dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime + delay;
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination); s.start(t);
}
const sfx = {
  boom() { noise(1.2, 0.9, 500); tone('sine', 110, 30, 1.0, 0.8); },
  zap() { for (let i = 0; i < 4; i++) tone('square', rand(600, 1500), rand(100, 400), 0.12, 0.15, i * 0.07); },
  ding() { tone('sine', 880, 880, 0.15, 0.25); tone('sine', 1320, 1320, 0.3, 0.25, 0.12); },
  buzz() { tone('sawtooth', 160, 120, 0.5, 0.3); },
  pick() { tone('triangle', 300, 500, 0.08, 0.15); },
  thud() { noise(0.15, 0.4, 300); },
  whoosh() { noise(1.2, 0.35, 2500); },
  fizz() { noise(1.6, 0.3, 4000); },
  crunch() { for (let i = 0; i < 5; i++) noise(0.08, 0.5, 900, i * 0.09); tone('sawtooth', 80, 40, 0.6, 0.3); },
  freeze() { noise(1.0, 0.25, 6000); tone('sine', 2000, 3000, 0.6, 0.06); },
  giggle() { for (let i = 0; i < 5; i++) tone('sine', 900 + (i % 2) * 300, 1000, 0.08, 0.12, i * 0.1); },
  slurp() { tone('sine', 200, 700, 0.35, 0.3); },
  tick() { noise(0.02, 0.35, 5000); },
  slip() { tone('sine', 700, 120, 0.45, 0.25); },
  hiss() { noise(0.6, 0.12, 6000); },
  click() { tone('square', 1200, 1200, 0.03, 0.08); },
};

// ---------- toasts and floating words ----------
let toastT = 0;
function toast(msg, secs = 2.5) { $('toast').textContent = msg; $('toast').style.opacity = 1; toastT = secs; }
const pops = [];
function popup(text, pos, color = '#ffd23f') {
  const el = document.createElement('div'); el.className = 'pop'; el.textContent = text; el.style.color = color; $('labels').appendChild(el);
  pops.push({ el, pos: pos.clone(), t: 0 });
}
function placeLabel(el, pos) {
  const v = pos.clone().project(camera);
  if (v.z > 1 || v.z < -1) { el.style.display = 'none'; return false; }
  el.style.display = ''; el.style.left = ((v.x + 1) / 2 * innerWidth) + 'px'; el.style.top = ((1 - v.y) / 2 * innerHeight) + 'px'; return true;
}
function updatePops(dt) {
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i]; p.t += dt; p.pos.y += dt * 0.8;
    placeLabel(p.el, p.pos); p.el.style.opacity = 1 - p.t / 1.6;
    if (p.t > 1.6) { p.el.remove(); pops.splice(i, 1); }
  }
}

// ---------- particles: little glowing bits for fire, frost, sparks, goo ----------
const parts = [];
const partGeo = new THREE.SphereGeometry(1, 6, 4);
function burst(pos, color, n = 20, speed = 4, size = 0.12, life = 1, up = 2, grav = 6) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true });
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(partGeo, mat); m.scale.setScalar(size * rand(0.6, 1.4)); m.position.copy(pos); scene.add(m);
    const a = rand(0, Math.PI * 2), s = rand(0.3, 1) * speed;
    parts.push({ m, v: V3(Math.cos(a) * s, rand(0.5, 1) * up + rand(0, speed * 0.5), Math.sin(a) * s), life: life * rand(0.6, 1.2), t: 0, grav });
  }
}
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.t += dt;
    p.v.y -= p.grav * dt; p.m.position.addScaledVector(p.v, dt);
    if (p.m.position.y < 0.03) { p.m.position.y = 0.03; p.v.multiplyScalar(0.5); p.v.y = 0; }
    p.m.material.opacity = Math.max(0, 1 - p.t / p.life);
    if (p.t > p.life) { scene.remove(p.m); parts.splice(i, 1); }
  }
}

// ---------- collision: boxes nobody walks through ----------
// {x0,x1,z0,z1, y1 (top), bin? (a machine's intake), top? (items can rest on it)}
const WALLS = [];
const SURFACES = [];   // things you stand on above the floor (stairs, the control room floor): {x0,x1,z0,z1,h(x,z)}
function floorAt(x, z, y) { let best = 0; for (const s of SURFACES) { if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue; const h = s.h(x, z); if (h <= y + 0.6 && h > best) best = h; } return best; }
function block(x0, x1, z0, z1, y1 = 4.5, extra) { const w = Object.assign({ x0, x1, z0, z1, y1 }, extra || {}); WALLS.push(w); return w; }
function pushOut(p, r, y, skip) {
  for (const w of WALLS) {
    if (w === skip || y > w.y1 - (w.step ? 0.55 : 0.02) || (w.y0 !== undefined && y + 1.7 < w.y0) || (w.door && !w.door.locked)) continue;   // an unlocked door doesn't block: you push its leaves open (js/lab.js animDoors)
    const cx = clamp(p.x, w.x0, w.x1), cz = clamp(p.z, w.z0, w.z1);
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d < r) {
      if (d > 1e-6) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
      else {
        const o = [[p.x - w.x0 + r, -1, 0], [w.x1 - p.x + r, 1, 0], [p.z - w.z0 + r, 0, -1], [w.z1 - p.z + r, 0, 1]].sort((a, b) => a[0] - b[0])[0];
        p.x += o[1] * o[0]; p.z += o[2] * o[0];
      }
    }
  }
}

// ---------- your downloaded models (packed as base64 in models/*.js) ----------
const PREFAB = {};
function glbFromBase64(name) {
  if (!window.GLB || !window.GLB[name]) return Promise.resolve(null);
  const s = atob(window.GLB[name]), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return new Promise(res => new THREE.GLTFLoader().parse(u.buffer, '', res, () => res(null)));
}
function fit(obj, height, turn = 0) {
  const inner = new THREE.Group(); inner.add(obj); inner.rotation.y = turn;
  const outer = new THREE.Group(); outer.add(inner); outer.updateMatrixWorld(true);
  let b = new THREE.Box3().setFromObject(outer);
  inner.scale.setScalar(height / (b.max.y - b.min.y)); outer.updateMatrixWorld(true);
  b = new THREE.Box3().setFromObject(outer);
  const c = b.getCenter(V3());
  inner.position.set(-c.x, -b.min.y, -c.z);
  return outer;
}

// ---------- pixel-art textures: every texture in the scene is shrunk to a few pixels and drawn with hard square texels,
// so walls, floors, signs and models all look like chunky pixel art (the screen itself stays sharp). PIXEL_ART false = off ----------
const PIXEL_ART = false, PIXEL_DIV = 8, PIXEL_MAX = 64, PIXEL_MIN = 8;
function pixelArt(root = scene) {
  if (!PIXEL_ART) return;
  const done = new Map(), slots = ['map', 'emissiveMap', 'specularMap', 'alphaMap', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'];
  const shrink = t => {
    if (done.has(t)) return; done.set(t, 1);
    const img = t.image, ok = img && img.width && (img instanceof HTMLCanvasElement || img instanceof HTMLImageElement || (window.ImageBitmap && img instanceof ImageBitmap));
    if (ok) {
      const k = clamp(Math.max(img.width, img.height) / PIXEL_DIV, PIXEL_MIN, PIXEL_MAX) / Math.max(img.width, img.height);
      if (k < 1) { const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k)); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); t.image = cv; }
    }
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapNearestFilter; t.anisotropy = 1; t.needsUpdate = true;
  };
  root.traverse(o => { if (!o.material) return; for (const m of [].concat(o.material)) for (const k of slots) if (m[k] && m[k].isTexture && !m[k].isRenderTargetTexture && !(m[k].image && m[k].image.data)) shrink(m[k]); });
}
