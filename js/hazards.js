"use strict";
// ---------- the goo monsters you get sent ----------
// machine: where it has to go. heavy: slows you down. fragile: blows up if you drop it hard or run with it.
// Out of its crate, a goo crawls around the lab. Escaped goo costs the lab money every second.
const HAZ = {
  toxic: { name: 'Toxic Goo', machine: 'incinerator', pay: 130, day: 1, color: 0x6adf2a, labels: ['TOXIC', 'DO NOT SNIFF', 'SMELLY'], tip: 'gives off gas: wear a suit', sign: 'green gas around it', fail: 0.15 },
  crystal: { name: 'Crystal Goo', machine: 'crusher', pay: 170, day: 1, color: 0xb05aff, fragile: true, labels: ['FRAGILE', 'DO NOT SHAKE', 'DO NOT RUN'], tip: 'walk, never drop it', sign: 'sharp spikes, hums', fail: 0.08 },
  phantom: { name: 'Phantom Goo', machine: 'incinerator', pay: 150, day: 1, color: 0xdfe8ff, labels: ['BOO', 'FREE HUGS', 'LIGHT AS AIR'], tip: 'teleports if left alone', sign: 'flickers, vanishes', fail: 0.1 },
  zap: { name: 'Zap Goo', machine: 'acid', pay: 160, day: 2, color: 0x3ac8ff, fragile: true, labels: ['LIVE WIRE', 'THIS SIDE UP', 'DO NOT SHAKE'], tip: 'zaps: suit up to touch it', sign: 'sparks', fail: 0.2 },
  magma: { name: 'Magma Goo', machine: 'cryo', pay: 200, day: 2, color: 0xff6a1a, heavy: true, labels: ['KEEP COLD', 'HOT', 'DO NOT MICROWAVE'], tip: 'pops when it gets too hot', sign: 'steams, crate gets hot', fail: 0.15 },
  glow: { name: 'Glow Goo', machine: 'vault', pay: 220, day: 3, color: 0xc8ff3a, heavy: true, labels: ['☢ RADIOACTIVE', 'GLOWS', 'NIGHT LIGHT'], tip: 'radiation: suit up', sign: 'geiger counter clicks', fail: 0.1 },
  hungry: { name: 'Hungry Goo', machine: 'cryo', pay: 250, day: 3, color: 0xff5aa8, heavy: true, labels: ['LIVE SPECIMEN', 'FEED ME', 'AIR HOLES'], tip: 'fastest, bursts out most', sign: 'crate shakes a lot', fail: 0.3 },
};
const FAKE_LABELS = ['BIRTHDAY PRESENT', 'SOCKS', '100% SAFE', 'NOTHING INSIDE', 'SNACKS', 'NOT A MONSTER', "GRANDMA'S JELLO"];
for (const [k, h] of Object.entries(HAZ)) HAZ_GUIDE.push([h.name, MACH[h.machine].name, h.tip]);
drawGuide();

// a goo creature: a black, faceless, glossy mass with lumps and tendrils (they all look alike: use a microscope)
function buildGoo(t) {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhongMaterial({ color: 0x050506, specular: 0x556070, shininess: 140, emissive: 0x000000 });
  const geo = new THREE.SphereGeometry(0.4, 24, 16), pos = geo.attributes.position;
  for (let k = 0; k < pos.count; k++) { const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k), n = 1 + 0.12 * Math.sin(x * 9 + z * 7) * Math.cos(y * 8); pos.setXYZ(k, x * n, y * n, z * n); }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, mat); body.scale.y = 0.75; body.position.y = 0.3; g.add(body);
  const drips = [];
  for (let i = 0; i < 7; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(rand(0.07, 0.14), 10, 8), mat); const a = i * 0.9; d.position.set(Math.cos(a) * 0.38, 0.06, Math.sin(a) * 0.38); d.scale.y = 0.5; g.add(d); drips.push(d); }
  for (let i = 0; i < 5; i++) { const tn = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.5, 6), mat); const a = i * 1.25; tn.position.set(Math.cos(a) * 0.3, 0.45, Math.sin(a) * 0.3); tn.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); g.add(tn); drips.push(tn); }
  if (t === 'glow') { const l = new THREE.PointLight(0xc8ff3a, 0.35, 3); l.position.y = 0.4; g.add(l); }
  g.userData = { body, drips, eyes: new THREE.Group(), mat };
  return g;
}

// ---------- crates ----------
const woodTex = canvasTex(128, 128, (c, w, h) => {
  c.fillStyle = '#b08a58'; c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 32) { c.fillStyle = '#9a7646'; c.fillRect(0, y, w, 3); for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(90,60,30,0.25)'; c.fillRect(rand(0, w), y + rand(5, 28), rand(10, 40), 1); } }
  c.strokeStyle = '#7a5a30'; c.lineWidth = 8; c.strokeRect(0, 0, w, h); c.beginPath(); c.moveTo(0, 0); c.lineTo(w, h); c.stroke();
});
function crateLabelTex(it) {
  return canvasTex(256, 256, (c) => {
    c.fillStyle = '#f4ecd8'; c.fillRect(20, 40, 216, 176); c.strokeStyle = '#111'; c.lineWidth = 4; c.strokeRect(20, 40, 216, 176);
    c.fillStyle = '#111'; c.font = 'bold 18px Arial'; c.textAlign = 'center'; c.fillText('HANDLE WITH CARE', 128, 70);
    c.fillStyle = '#b71c1c'; c.font = 'bold ' + (it.lab.length > 12 ? 24 : 32) + 'px Arial'; c.fillText(it.lab, 128, 125);
    c.fillStyle = '#111'; c.font = 'bold 26px monospace'; c.fillText('SAMPLE #' + it.id, 128, 168);
    if (it.rv) { c.fillStyle = '#2a8a3a'; c.fillRect(30, 180, 196, 30); c.fillStyle = '#fff'; c.font = 'bold 16px Arial'; c.fillText('ANALYZED · CALL CONTROL', 128, 201); }
  });
}
function buildItemMesh(it) {
  const H = HAZ[it.t], s = H.heavy ? 1.0 : 0.75, g = new THREE.Group();
  const crate = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshLambertMaterial({ map: woodTex })); box.position.y = s / 2; crate.add(box);
  it.labelMat = new THREE.MeshBasicMaterial({ map: crateLabelTex(it), transparent: true });
  for (const [x, y, z, rx, ry] of [[0, s + 0.003, 0, -Math.PI / 2, 0], [0, s / 2, s / 2 + 0.003, 0, 0], [0, s / 2, -s / 2 - 0.003, 0, Math.PI], [s / 2 + 0.003, s / 2, 0, 0, Math.PI / 2], [-s / 2 - 0.003, s / 2, 0, 0, -Math.PI / 2]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.9, s * 0.9), it.labelMat); p.position.set(x, y, z); p.rotation.set(rx, ry, 0); crate.add(p);
  }
  const content = buildGoo(it.t); content.scale.multiplyScalar(s / 0.85);
  g.add(crate, content); scene.add(g);
  it.mesh = g; it.crateMesh = crate; it.content = content; it.s = s; it.r = s * 0.5; it._rv = it.rv;
}
function refreshItemMesh(it) {
  if (it._rv !== it.rv) { it._rv = it.rv; it.labelMat.map = crateLabelTex(it); it.labelMat.needsUpdate = true; }
  it.crateMesh.visible = it.cr; it.content.visible = !it.cr;
}

// ---------- the items in the building ----------
// Every computer keeps the same list. The host moves them and decides what happens; the others copy.
const items = new Map();
let nextItemId = 1;
const puddles = [], gasZones = [];
function isHost() { return !net.on || net.host; }
const isLoose = it => !it.cr && !it.h && !it.bin && !it.locked;

function spawnItem(type, x, y, z) {
  const H = HAZ[type];
  const it = { id: nextItemId++, t: type, cr: true, rv: false, size: 1, x, y, z, ry: 0, h: '', heat: 0, bin: '',
    lab: Math.random() < 0.25 ? pick(FAKE_LABELS) : pick(H.labels), vx: 0, vy: 0, vz: 0, idle: 0, age: 0, shake: 0, leakT: rand(2, 5), cool: 0, wrig: 0, looseT: 0, wander: null };
  buildItemMesh(it); items.set(it.id, it); return it;
}
function removeItem(it) { scene.remove(it.mesh); items.delete(it.id); if (local.hold === it.id) local.hold = 0; }
function letLoose(it, why) { if (!it.cr) return; it.cr = false; it.looseT = 0; sendEv({ k: 'escape', x: it.x, y: it.y, z: it.z, t: it.t, why }); }

function itemFloor(it) {
  if (it.bin) return MACH[it.bin].y + BIN_FLOOR;
  let f = floorAt(it.x, it.z, it.y + 0.3);
  if (it.x > BELT.x0 && it.x < BELT.x1 + 0.2 && Math.abs(it.z - BELT.z) < BELT.w / 2 + 0.1 && it.y >= BELT.top - 0.2) f = BELT.top;
  for (const w of WALLS) if (w.top && it.x > w.x0 && it.x < w.x1 && it.z > w.z0 && it.z < w.z1 && it.y >= w.y1 - 0.2) f = Math.max(f, w.y1);
  return f;
}

// ---------- host: physics and behavior ----------
let breachAcc = 0;
function hostItems(dt) {
  for (const it of items.values()) {
    it.age += dt; if (it.cool > 0) it.cool -= dt;
    const H = HAZ[it.t];
    if (it.h) { it.bin = ''; it.vx = it.vy = it.vz = 0; it.idle = 0; hostHeld(it, dt); }
    else if (!it.locked) {
      it.vy -= 18 * dt;
      const p = { x: it.x + it.vx * dt, z: it.z + it.vz * dt }; it.y += it.vy * dt;
      for (const m of MACHINES) {
        const inside = Math.abs(p.x - m.x) < BIN - it.r * 0.5 && Math.abs(p.z - m.z) < BIN - it.r * 0.5;
        if (inside && it.y > m.y + RIM - 0.1 && it.vy <= 0) it.over = m.id;
        if (inside && it.over === m.id && it.y <= m.y + RIM) it.bin = m.id;
      }
      const m = it.bin && MACH[it.bin];
      pushOut(p, it.r, it.y + 0.2, m && m.block);
      if (m) { p.x = clamp(p.x, m.x - BIN + it.r, m.x + BIN - it.r); p.z = clamp(p.z, m.z - BIN + it.r, m.z + BIN - it.r); }
      p.x = clamp(p.x, LAB.x0 + it.r, LAB.x1 - it.r); p.z = clamp(p.z, LAB.z0 + it.r, LAB.z1 - it.r);
      if (Math.abs(p.x - (it.x + it.vx * dt)) > 1e-4) it.vx *= -0.3;
      if (Math.abs(p.z - (it.z + it.vz * dt)) > 1e-4) it.vz *= -0.3;
      it.x = p.x; it.z = p.z;
      const fl = itemFloor(it);
      if (it.y <= fl) {
        const impact = -it.vy; it.y = fl;
        if (impact > (up.pads ? 10 : 6.5) && H.fragile) jostle(it, 'dropped');
        else if (impact > 3) sendEv({ k: 'thud', x: it.x, y: it.y, z: it.z });
        if (!items.has(it.id)) continue;
        it.vy = impact > 3 ? impact * 0.2 : 0;
        const onBelt = fl === BELT.top && it.x < BELT.x1;
        if (onBelt) { it.vx = BELT.speed; it.vz += (BELT.z - it.z) * dt * 4; }
        else { it.vx *= Math.pow(0.02, dt); it.vz *= Math.pow(0.02, dt); }
      }
      it.idle += dt;
    }
    if (!items.has(it.id)) continue;
    // what each goo does by itself
    if (it.t === 'toxic' && isLoose(it)) { it.leakT -= dt; if (it.leakT <= 0) { it.leakT = 5; if (it.y - floorAt(it.x, it.z, it.y + 0.3) < 0.4) sendEv({ k: 'puddle', y: floorAt(it.x, it.z, it.y + 0.3), x: it.x + rand(-0.3, 0.3), z: it.z + rand(-0.3, 0.3), s: rand(0.5, 0.8) }); } }
    if (it.t === 'magma' && !it.locked) {
      it.heat += dt / Math.max(80, 160 - shift.day * 10);
      if (it.heat > 0.8 && Math.random() < dt * 1.5) sendEv({ k: 'hiss', x: it.x, y: it.y + 1, z: it.z });
      if (it.heat >= 1) { incident('The Magma Goo popped!'); sendEv({ k: 'boom', x: it.x, y: it.y + 0.5, z: it.z, r: 5 }); removeItem(it); continue; }
    }
    if (it.t === 'phantom' && !it.h && !it.bin && !it.locked && it.idle > 25) {
      const spot = pick(HALL_SPOTS);
      sendEv({ k: 'tele', x: it.x, y: it.y, z: it.z, x2: spot[0], z2: spot[1] });
      it.x = spot[0]; it.z = spot[1]; it.y = (spot[2] || 0) + 0.5; it.vx = it.vz = it.vy = 0; it.idle = 0;
    }
    if (isLoose(it) && it.y - floorAt(it.x, it.z, it.y + 0.3) < 0.35) crawl(it, dt);
    if (H.fragile && it.h) {
      const P = PLAYERS.get(it.h);
      if (P && P.speed > 4.2 && !up.pads) { it.shake += dt; if (it.shake > 0.5) jostle(it, 'shaken'); } else it.shake = Math.max(0, it.shake - dt);
    }
    if (!items.has(it.id)) continue;
    // escaped goo costs money
    if (!it.cr && !it.bin && !it.locked && !it.h) it.looseT += dt; else it.looseT = 0;
    if (it.looseT > 15) breachAcc += 3 * dt;
  }
  if (breachAcc >= 10) { const d = Math.floor(breachAcc); breachAcc -= d; addEarn(-d, null); }
  hostChambers(dt);
  hostMachines(dt);
}
const ESCAPE_RATE = { hungry: 1 / 40, zap: 1 / 70, toxic: 1 / 80, magma: 1 / 80, glow: 1 / 90, crystal: 1 / 120, phantom: 1 / 120 };
function hostHeld(it, dt) {
  if (it.cr && Math.random() < dt * (ESCAPE_RATE[it.t] || 1 / 90)) {
    sendEv({ k: 'wriggle', who: it.h, x: it.x, y: it.y, z: it.z }); it.h = ''; it.vy = 2;
    letLoose(it, 'The crate burst open in your hands!'); return;
  }
  if (!it.cr) {
    it.wrig += dt;
    if (it.wrig > (it.t === 'hungry' ? 4 : 7)) { sendEv({ k: 'wriggle', who: it.h, x: it.x, y: it.y, z: it.z }); it.h = ''; it.wrig = 0; it.vy = 2; }
  } else it.wrig = 0;
}
// loose goo grows, hunts the nearest person, and kills on touch. Doors stop it.
function crawl(it, dt) {
  it.size = Math.min(2.4, (it.size || 1) + dt / 45);
  let best = null, bd = 1e9;
  for (const P of PLAYERS.values()) { if (P.ko > 0 || Math.abs((P.y || 0) - it.y) > 1.5) continue; const d = Math.hypot(P.x - it.x, P.z - it.z); if (d < bd) { bd = d; best = P; } }
  let tx, tz, sp = (0.45 + 0.35 * it.size) * (it.t === 'hungry' ? 1.6 : it.t === 'crystal' ? 0.6 : 1);
  if (best && bd < 16 && it.cool <= 0) {
    tx = best.x; tz = best.z;
    if (bd < 0.55 + 0.35 * it.size) { it.cool = 4; it.size = Math.min(2.4, it.size + 0.3); sendEv({ k: 'gobble', who: best.id, x: it.x, y: it.y + 0.5, z: it.z }); }
  } else {
    if (!it.wander || Math.hypot(it.wander[0] - it.x, it.wander[1] - it.z) < 0.5 || Math.random() < dt * 0.15) { const a = rand(0, Math.PI * 2), d = rand(2, 6); it.wander = [it.x + Math.cos(a) * d, it.z + Math.sin(a) * d]; }
    [tx, tz] = it.wander; sp *= 0.5;
  }
  const dx = tx - it.x, dz = tz - it.z, d = Math.hypot(dx, dz) || 1, wx = it.x + dx / d * sp * dt, wz = it.z + dz / d * sp * dt;
  const p = { x: wx, z: wz }; pushOut(p, it.r * it.size, it.y + 0.1);
  const nf = floorAt(p.x, p.z, it.y + 0.4); if (Math.abs(nf - it.y) > 0.5) { it.wander = null; return; }   // don't crawl off a ledge
  it.y = nf;
  if (Math.abs(p.x - wx) + Math.abs(p.z - wz) > 1e-3) it.wander = null;
  it.x = p.x; it.z = p.z; it.ry = Math.atan2(dx, dz);
}
function jostle(it, how) {
  if (it.cool > 0) return;
  if (it.t === 'crystal') { incident('The Crystal Goo was ' + how + '!'); sendEv({ k: 'boom', x: it.x, y: it.y + 0.4, z: it.z, r: 4.5 }); removeItem(it); return; }
  if (it.t === 'zap') { it.cool = 2; it.shake = 0; sendEv({ k: 'zap', x: it.x, y: it.y + 0.4, z: it.z, r: 3.5 }); shift.incidents++; }
}
function incident(why) { shift.incidents++; addEarn(-100, why + ' (-$100 damage)'); }

// ---------- host: the microscopes, the contamination room, the room incinerator ----------
function hostChambers(dt) {
  for (const C of CHAMBERS) {
    if (C.an <= 0) continue;
    const it = items.get(C.item);
    C.an -= dt;
    if (!it) { C.an = 0; continue; }
    if (it.t === 'toxic') CONTAM.gas = Math.min(1, CONTAM.gas + dt * 0.25);
    if (C.fail && C.an < C.anLen * 0.45) { chamberFail(C, it); continue; }
    if (C.an <= 0) { C.an = 0; it.rv = true; it.locked = false; shift.scans = (shift.scans || []).concat([{ n: it.id, t: it.t }]); sendEv({ k: 'scan', i: C.i, n: it.id, t: it.t }); pushShift(); }
  }
  CONTAM.gas = Math.max(0, CONTAM.gas - dt * (DOOR.contam.open > 0.3 ? 0.05 : 0.02));
  if (DOOR.contam.open > 0.3 && CONTAM.gas > 0.35 && Math.random() < dt * 2) sendEv({ k: 'gas', x: 8.4, z: 0, r: 2.5, life: 4 });
  // the room incinerator: a countdown, then fire
  if (CONTAM.cool > 0) CONTAM.cool -= dt;
  if (CONTAM.burn > 0) {
    CONTAM.burn -= dt; DOOR.contam.want = 0; DOOR.contam.locked = true;
    if (CONTAM.burn <= 0) {
      CONTAM.burn = -3; let n = 0;
      for (const it of [...items.values()]) if (inRoom('CONTAMINATION', it.x, it.z, it.y) && !it.h) { removeItem(it); n++; }
      for (const C of CHAMBERS) { C.an = 0; C.item = 0; }
      CONTAM.gas = 0;
      sendEv({ k: 'burned', n });
    }
  } else if (CONTAM.burn < 0) { CONTAM.burn = Math.min(0, CONTAM.burn + dt); if (CONTAM.burn === 0) { DOOR.contam.locked = false; sendEv({ k: 'burnout' }); } }
}
function chamberAnalyze(C) {
  if (C.an > 0 || CONTAM.burn) return;
  const t = C.table;
  let it = null; for (const o of items.values()) if (!o.h && o.x > t.x0 - 0.2 && o.x < t.x1 + 0.2 && o.z > t.z0 - 0.2 && o.z < t.z1 + 0.2 && Math.abs(o.y - t.top) < 0.1) it = o;
  if (!it) { sendEv({ k: 'say', i: C.i, a: 'NO SAMPLE', b: 'put a crate on the table', col: '#ffd23f' }); return; }
  if (it.rv) { sendEv({ k: 'say', i: C.i, a: 'SAMPLE #' + it.id, b: 'already done: call the control room', col: '#5fd85a' }); return; }
  C.item = it.id; C.anLen = C.an = up.scanner ? 2 : 5; it.locked = true;
  C.fail = Math.random() < HAZ[it.t].fail;
  sendEv({ k: 'analyze', i: C.i, toxic: it.t === 'toxic', n: it.id });
}
function chamberFail(C, it) {
  C.an = 0; C.fail = false; shift.incidents++;
  it.locked = false; it.rv = true; letLoose(it, null); it.y = 1.2; it.vy = 4; it.vx = 3; it.vz = rand(-1, 1);
  if (it.t === 'toxic') CONTAM.gas = 1;
  sendEv({ k: 'breach', i: C.i, x: C.cx, z: C.cz, gas: CONTAM.gas > 0.2 });
  addEarn(-100, C.name + ': THE SAMPLE BROKE OUT! (-$100)');
}
function chamberDoor() {}
// the heavy contamination door: outside panel opens/closes it or (lock) locks it; the inside panel only opens it if unlocked
function contamDoor(from, lock) {
  const D = DOOR.contam;
  if (CONTAM.burn) return;
  if (lock) { D.locked = !D.locked; if (D.locked) D.want = 0; sendEv({ k: 'lock', id: 'contam', on: D.locked }); return; }
  if (D.locked) { sendEv({ k: 'denied' }); return; }
  D.want = D.want ? 0 : 1; sendEv({ k: 'heavy', open: D.want });
}
function lockDoor(id) { const D = DOOR[id]; if (!D || CONTAM.burn && id === 'contam') return; D.locked = !D.locked; if (D.locked && D.heavy) D.want = 0; sendEv({ k: 'lock', id, on: D.locked }); }
function burnRoom() {
  if (CONTAM.burn || CONTAM.cool > 0) { sendEv({ k: 'say0', text: CONTAM.cool > 0 ? 'Incinerator recharging (' + Math.ceil(CONTAM.cool) + 's)' : 'Already burning!' }); return; }
  CONTAM.burn = 6; CONTAM.cool = 60; DOOR.contam.want = 0; DOOR.contam.locked = true;
  addEarn(-50, 'Room incinerator fired (-$50 fuel)');
  sendEv({ k: 'burnstart' });
}

// ---------- host: the machines ----------
function hostMachines(dt) {
  for (const m of MACHINES) {
    if (m.busy > 0) {
      m.busy -= dt;
      if (m.busy <= 0) { m.busy = 0; const it = items.get(m.item); m.item = 0; if (it) resolve(m, it); }
      continue;
    }
    let ready = null;
    for (const it of items.values()) if (it.bin === m.id && !it.h && Math.abs(it.y - m.y - BIN_FLOOR) < 0.05) ready = it;
    if (ready) { m.settle += dt; if (m.settle > 0.8) { m.busy = 2.5; m.item = ready.id; ready.locked = true; m.settle = 0; sendEv({ k: 'mstart', m: m.id }); } }
    else m.settle = 0;
  }
}
function resolve(m, it) {
  const H = HAZ[it.t], ok = H.machine === m.id;
  if (ok) { removeItem(it); shift.done++; addEarn(H.pay, null); sendEv({ k: 'done', m: m.id, name: H.name, pay: H.pay }); return; }
  shift.incidents++;
  const at = { x: m.x, y: m.y + 1.2, z: m.z };
  const spit = () => { it.locked = false; it.bin = ''; it.over = ''; it.cr = false; it.y = m.y + 1.6; it.vy = 7; it.vx = -m.bx * 4 + rand(-1, 1) * Math.abs(m.bz); it.vz = -m.bz * 4 + rand(-1, 1) * Math.abs(m.bx); sendEv(Object.assign({ k: 'spit', t: it.t }, at)); };
  if (it.t === 'crystal' || it.t === 'magma') { removeItem(it); sendEv(Object.assign({ k: 'boom', r: 5.5 }, at)); }
  else if (it.t === 'hungry' || it.t === 'phantom') spit();
  else if (it.t === 'glow') { removeItem(it); sendEv(Object.assign({ k: 'rad', r: 7 }, at)); }
  else if (it.t === 'zap') { removeItem(it); sendEv(Object.assign({ k: 'zap', r: 5 }, at)); }
  else if (m.id === 'acid') { removeItem(it); sendEv(Object.assign({ k: 'foam', r: 4 }, at)); }
  else if (m.id === 'cryo') { removeItem(it); sendEv(Object.assign({ k: 'freeze', r: 4 }, at)); }
  else if (m.id === 'crusher') { removeItem(it); sendEv(Object.assign({ k: 'splat', r: 4 }, at)); }
  else if (m.id === 'vault') spit();
  else { removeItem(it); sendEv(Object.assign({ k: 'boom', r: 3 }, at)); }
  addEarn(-150, 'Wrong machine! ' + H.name + ' does not go in the ' + m.name + ' (-$150)');
}

// ---------- host: what players ask for ----------
function hostGrab(pid, id) {
  const it = items.get(id);
  if (!it || it.h || it.locked) return;
  for (const o of items.values()) if (o.h === pid) return;
  const P = PLAYERS.get(pid);
  if (it.t === 'zap' && !it.cr && !(P && P.suit)) { sendEv({ k: 'zap', x: it.x, y: it.y + 0.4, z: it.z, r: 1.6 }); return; }   // bare hands on Zap Goo: ow
  it.h = pid; it.bin = ''; it.over = ''; it.idle = 0; it.shake = 0;
  pushItems();
}
function hostRelease(pid, m) {
  const it = items.get(m.id); if (!it || it.h !== pid) return;
  it.h = ''; it.x = m.x; it.y = m.y; it.z = m.z; it.vx = m.vx; it.vy = m.vy; it.vz = m.vz; it.over = '';
  pushItems();
}
function hostHold(pid, m) { const it = items.get(m.id); if (it && it.h === pid) { it.x = m.x; it.y = m.y; it.z = m.z; it.ry = m.ry; } }
function hostOpen(pid, id) {
  const it = items.get(id); if (!it || !it.cr || it.locked) return;
  it.rv = true; letLoose(it, null);
  if (it.t === 'crystal' && Math.random() < 0.3) jostle(it, 'opened clumsily');
  pushItems();
}

// ---------- every computer: show the items ----------
function snapItems() { return [...items.values()].map(it => [it.id, it.t, it.cr ? 1 : 0, it.rv ? 1 : 0, +it.x.toFixed(2), +it.y.toFixed(2), +it.z.toFixed(2), +it.ry.toFixed(2), it.h, +it.heat.toFixed(2), it.bin, it.lab, it.locked ? 1 : 0, +(it.size || 1).toFixed(2)]); }
function applyItems(arr) {
  const seen = new Set();
  for (const a of arr) {
    const [id, t, cr, rv, x, y, z, ry, h, heat, bin, lab, locked, size] = a; seen.add(id);
    let it = items.get(id);
    if (!it) { it = { id, t, lab, rv: !!rv, cr: !!cr, x, y, z, ry, h, heat, bin }; buildItemMesh(it); items.set(id, it); }
    Object.assign(it, { cr: !!cr, rv: !!rv, h, heat, bin, locked: !!locked, size: size || 1 });
    if (h !== local.id) { it.tx = x; it.ty = y; it.tz = z; it.try = ry; }
    if (local.hold === id && h !== local.id && game.time - (local.grabT || 0) > 0.6) local.hold = 0;
  }
  for (const it of [...items.values()]) if (!seen.has(it.id)) removeItem(it);
}
function renderItems(dt, t) {
  for (const it of items.values()) {
    if (!isHost() && it.tx !== undefined && it.h !== local.id) {
      const k = Math.min(1, dt * 12); it.x += (it.tx - it.x) * k; it.y += (it.ty - it.y) * k; it.z += (it.tz - it.z) * k; it.ry = it.try;
    }
    refreshItemMesh(it);
    it.mesh.position.set(it.x, it.y, it.z); it.mesh.rotation.y = it.ry;
    const u = it.content.userData;
    if (!it.cr) {
      const loose = !it.h && !it.bin, w = Math.sin(t * (loose ? 9 : 5) + it.id) * (loose ? 0.12 : 0.06);
      u.body.scale.set(1 + w, 0.75 - w, 1 + w);
      u.drips.forEach((d, i) => { d.position.y = 0.06 + Math.max(0, Math.sin(t * 4 + i)) * 0.03; });
      it.content.scale.setScalar(it.s / 0.85 * (it.size || 1));
      if (it.t === 'phantom') it.content.visible = Math.sin(t * 7 + it.id) > -0.7;
      if (it.t === 'magma' && Math.random() < dt * 3) burst(V3(it.x, it.y + 0.6, it.z), 0xdddddd, 1, 0.4, 0.1, 1, 1, -1);
      if (it.t === 'toxic' && Math.random() < dt * 4) burst(V3(it.x, it.y + 0.6, it.z), 0x9fff5a, 1, 0.4, 0.12, 1.4, 0.4, -0.3);
      if (it.t === 'zap' && Math.random() < dt * 3) burst(V3(it.x, it.y + 0.5, it.z), 0xbff4ff, 3, 2, 0.03, 0.2);
    } else if (it.t === 'hungry' || it.t === 'zap' || it.t === 'phantom') it.crateMesh.rotation.z = Math.sin(t * 9 + it.id) * (it.t === 'hungry' ? 0.04 : 0.015);
    if (it.t === 'magma' && it.heat > 0.7 && Math.random() < dt * 6) burst(V3(it.x, it.y + it.s + 0.2, it.z), 0xeeeeee, 2, 0.4, 0.08, 0.8, 1.5, -1);
  }
  for (let i = puddles.length - 1; i >= 0; i--) { const p = puddles[i]; p.t += dt; if (p.t > 50) { scene.remove(p.m); puddles.splice(i, 1); } else if (p.t > 45) p.m.material.opacity = (50 - p.t) / 5 * 0.8; }
  for (let i = gasZones.length - 1; i >= 0; i--) { const g = gasZones[i]; g.t += dt; if (Math.random() < dt * 8) burst(V3(g.x + rand(-g.r, g.r) * 0.7, 0.4, g.z + rand(-g.r, g.r) * 0.7), 0x9fff5a, 1, 0.3, 0.3, 2, 0.4, -0.2); if (g.t > g.life) gasZones.splice(i, 1); }
}
