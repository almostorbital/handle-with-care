"use strict";
// ---------- your downloaded models, placed round the plant ----------
// Ceiling lights (your fluorescent diffuser panels in every ceiling), bunker lamps that
// glow red in a lockdown, factory doors on every doorway, the wire-glass control room window, the big refuelling console in the
// reactor hall, control systems in the pump room and switchgear, a field phone on the control room desk, PA speakers.
const PROPS = { lampMats: [], bunkerMats: [], ready: false };

// scale a model so its box is exactly w x h x d, centred on the origin. rot turns it first (Euler, order 'ZYX': Y then Z).
function fitBox(obj, w, h, d, rot) {
  const inner = new THREE.Group(); inner.add(obj); if (rot) inner.rotation.set(rot[0], rot[1], rot[2], 'ZYX');
  const mid = new THREE.Group(); mid.add(inner); const outer = new THREE.Group(); outer.add(mid); outer.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(outer), s = b.getSize(V3()), c = b.getCenter(V3());
  inner.position.sub(c); mid.scale.set(w / s.x, h / s.y, d / s.z);
  return outer;
}
// a copy of one named part of a model, keeping where it sat in the model
function partOf(root, name) {
  root.updateMatrixWorld(true);
  const n = root.getObjectByName(name); if (!n) return null;
  const g = new THREE.Group(), c = n.clone(true); n.matrixWorld.decompose(c.position, c.quaternion, c.scale); g.add(c); return g;
}
function keepAll(n0, w0) {
  for (let i = n0; i < scene.children.length; i++) scene.children[i].userData.keep = true;
  for (let i = w0; i < WALLS.length; i++) WALLS[i].keep = true;
}
const roomAt = (x, z, y) => { for (const [name, x0, x1, z0, z1, fl] of REG) { const f = fl === 'ramp' ? 0 : fl; if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && (fl === 'ramp' || Math.abs(y - f) < 4.5)) return name; } return ''; };

const LOCKER_BLUE = [120, 165, 225], LOCKER_TRIM = [185, 190, 196];   // the lockers' paint (RGB): doors, and the frame and trim
const BALL_SHOT = [4, 11, 0.9, 0.42], BALL_HOLD = [0.22, -0.5, -0.5];   // a shot: slowest and fastest speed (m/s), seconds to full power, and how far above your look it leaves (radians: the arc)
// where you hold the ball: right, down from your eyes, forward (it turns with you, not with your look)
const MARKER_LEN = 0.17, ERASER_LEN = 0.2, ERASER_FLIP = false;   // the whiteboard marker's length; the eraser's length, and ERASER_FLIP true if its felt faces away from the board
const IDCARD_H = 0.13, IDCARD_TURN = 0;   // turns the ID card in your hand so its front faces you (try Math.PI if you see its back)
const PHONE2_LEN = 1.6;   // how long the wall phones are, cord and all (metres)
const LOCKER2_TURN = Math.PI, LOCKER3_TURN = Math.PI / 2, LOCKER3_H = 2.7;   // LOCKER3: your newest locker ('Locker' by neverfollow81, CC-BY-4.0)
// ---------- the wall phones: one per room, just props ----------
const PHONES2 = [];
// the spawn room furniture (models/<model>.js): [model, height (m), x, z, turn, sits on (a model below it, or a height off the floor), solid (you bump into it)]
const OFFICE = [   // the snack station: in the middle of the east wall, the vending machine on its back-wall side, the water cooler on the other
  ['office_table', 0.95, -10.2, -21.2, Math.PI / 2, 0, 1],
  ['office_coffeemaker', 0.55, -10.2, -21.95, -Math.PI / 2, 'office_table'],
  ['office_mug', 0.14, -10.25, -21.2, 0, 'office_table'], ['office_mug', 0.14, -10.05, -20.95, 1.2, 'office_table'], ['office_mug', 0.14, -10.3, -20.7, 2.5, 'office_table'], ['office_mug', 0.14, -10.1, -20.45, 4, 'office_table'],
  ['office_watercooler', 1.75, -10.06, -19.55, -Math.PI / 2, 0, 1],
  ['vending', 2.3, -10.31, -23.25, -Math.PI / 2, 0, 1]];   // 'Vending machine - Blue cow' by tboiston, CC-BY-4.0

// ---------- a basketball: lies in the spawn room. E picks it up (held in front of you), click throws it, Q / E drops it.
// It bounces off floors, walls and ceilings and rolls to a stop. (Only you see where it is: it isn't sent to other players yet) ----------
const SHOTS = { shots: 0, made: 0, streak: 0, best: 0, dist: 0, speed: 0, last: '', t: -1, seen: -99 };   // your real shooting stats: on the TV and next to the power bar
const BALL = { m: null, v: V3(), held: false, R: 0.2, dt: 0, charge: -1, hit: false, ce: 0 };   // BALL: the one in your hand (or the last one you had)
const BALLS = [BALL];   // every basketball. Picking one up swaps it into BALL, so BALL is always the one you hold
// pick up the ball whose mesh this is: if it isn't BALL, it and BALL swap places (meshes and motion), then BALL is grabbed
function grabBall(mesh) {
  if (BALL.held) return; if (mesh.userData.rh && mesh.userData.own !== local.id) { toast('🏀 Someone else has that ball', 1.5); return; }
  const X = BALLS.find(b => b.m === mesh);
  if (X && X !== BALL) for (const k of ['m', 'v', 'ce', 'lastY', 'rest']) [X[k], BALL[k]] = [BALL[k], X[k]];
  ballGrab();
}
function makeBall() {
  const tex = canvasTex(512, 256, (c, W, H) => {
    c.fillStyle = '#d9661f'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 9000; i++) { c.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,200,150,0.08)'; c.fillRect(Math.random() * W, Math.random() * H, 2, 2); }   // pebbly
    c.strokeStyle = '#1b1210'; c.lineWidth = 7;
    c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke();   // the seams: round the middle, two great circles, two curved ones
    for (const x of [W / 4, W * 3 / 4]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (const x0 of [0, W / 2]) { c.beginPath(); for (let y = 0; y <= H; y += 4) { const x = x0 + W / 4 + Math.sin(y / H * Math.PI) * W * 0.17; y ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(BALL.R, 24, 16), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }));
  const Sp = R['SPAWN']; m.position.set(-13.2, Sp.y + BALL.R, -20.2); scene.add(m); BALL.m = m; m.userData.bid = 0;
  addControl(m.position, () => BALL.held ? '' : '🏀 BASKETBALL<br><span class="k">E</span> pick it up', () => grabBall(m), 2.4, true);
}
// ---------- a ball rack in the room at the top of the stairs (EAST HALL): a steel cart, three rows of four balls, every one real ----------
const RACK = { x: 5.7, z: -11.45, rows: 3, per: 4 };   // where it stands (the south-west corner, against the west wall), and how many balls
function makeBallRack() {
  const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.6, roughness: 0.4 }), black = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.8 });
  const r = BALL.R, L = RACK.per * 2 * r + 0.1, dy = 0.42, y0 = 0.3, hw = 0.13;   // L: length, dy: between rows, y0: bottom row's ball centres, hw: rail spread
  const bar = (x, y, z, sx, sy, sz, mat = steel) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y, z); g.add(m); };
  const top = y0 + (RACK.rows - 1) * dy + 0.05;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { bar(sx * (hw + 0.06), top / 2 + 0.06, sz * L / 2, 0.035, top, 0.035); const w = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 12), black); w.rotation.x = Math.PI / 2; w.position.set(sx * (hw + 0.06), 0.04, sz * L / 2); g.add(w); }   // legs on wheels
  for (let k = 0; k < RACK.rows; k++) { const ry = y0 + k * dy - Math.sqrt(r * r - hw * hw);   // each row: two rails the balls sit in, and end bars
    for (const sx of [-1, 1]) bar(sx * hw, ry, 0, 0.025, 0.025, L); for (const sz of [-1, 1]) bar(0, ry, sz * L / 2, 2 * hw + 0.14, 0.025, 0.025); }
  g.position.set(RACK.x, UP, RACK.z); scene.add(g);
  block(R['EAST HALL'].x0 + 0.12, RACK.x + hw + 0.1, RACK.z - L / 2 - 0.03, RACK.z + L / 2 + 0.03, UP + top + 0.08, { y0: UP });
  for (let k = 0; k < RACK.rows; k++) for (let i = 0; i < RACK.per; i++) {
    const m = BALL.m.clone(); m.position.set(RACK.x, UP + y0 + k * dy, RACK.z - L / 2 + 0.05 + r + i * 2 * r); m.rotation.set(rand(0, 6), rand(0, 6), 0); scene.add(m);
    m.userData = { bid: BALLS.length }; BALLS.push({ m, v: V3(), held: false, rest: true, ce: 0 });
    addControl(m.position, () => BALL.held ? '' : '🏀 BASKETBALL<br><span class="k">E</span> take one', () => grabBall(m), 2.4, true);
  }
}
function shotMissed() { if (SHOTS.t >= 0) { SHOTS.t = -1; SHOTS.streak = 0; SHOTS.last = 'MISS'; } }
function ballGrab() { shotMissed(); BALL.m.userData.own = local.id; BALL.held = true; BALL.rest = false; BALL.v.set(0, 0, 0); BALL.amp = 0; BALL.ph = 0; sfx.pick(); }
function ballLetGo(speed, lift) {
  const f = camera.getWorldDirection(V3()); BALL.held = false; BALL.rest = false; ballCharge(-1);
  BALL.v.copy(f).multiplyScalar(speed); BALL.v.y += lift; if (speed > 3) sfx.whoosh();
}
// a shot: hold the mouse to power up (the bar fills), let go to shoot. It leaves from just above your eyes, a little above where you look, so it arcs
function ballCharge(c) {
  BALL.charge = c; let bar = document.getElementById('shotbar');   // the power meter: 12 chunky green bars, taller to the right, that light up as you power up
  if (!bar) { bar = document.createElement('div'); bar.id = 'shotbar'; bar.style.cssText = 'position:fixed;left:50%;bottom:16%;transform:translateX(-50%);display:none;z-index:20;pointer-events:none;align-items:flex-end;gap:4px;height:34px'; for (let k = 0; k < 12; k++) { const s = document.createElement('i'); s.style.cssText = 'display:block;width:9px;height:' + (10 + k * 2) + 'px;background:#1d3b1f;border:2px solid #0b160c'; bar.appendChild(s); } document.body.appendChild(bar); }
  bar.style.display = c >= 0 || BALL.held ? 'flex' : 'none';
  [...bar.children].forEach((s, k) => { if (s.tagName === 'I') s.style.background = c >= 0 && k < Math.round(c * 12) ? (k > 9 ? '#b8ff5c' : '#3fd94a') : '#1d3b1f'; });
  let n = document.getElementById('shotnum'); if (!n) { n = document.createElement('div'); n.id = 'shotnum'; n.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);top:40px;color:#fff;font:bold 15px monospace;text-shadow:0 1px 3px #000;white-space:nowrap'; bar.appendChild(n); }
  n.textContent = '🏀 ' + SHOTS.made + '/' + SHOTS.shots + (SHOTS.shots ? '  ' + Math.round(SHOTS.made / SHOTS.shots * 100) + '%' : '') + (SHOTS.streak > 1 ? '  🔥' + SHOTS.streak : '');
}
function ballShoot() {
  if (!BALL.held || BALL.charge < 0) return;
  const [s0, s1, , arc] = BALL_SHOT, c = BALL.charge, speed = s0 + (s1 - s0) * c;
  const f = camera.getWorldDirection(V3()), eye = camera.getWorldPosition(V3());
  const pitch = Math.min(Math.asin(clamp(f.y, -1, 1)) + arc, 1.4), h = Math.hypot(f.x, f.z) || 1;
  const dir = V3(f.x / h * Math.cos(pitch), Math.sin(pitch), f.z / h * Math.cos(pitch));
  BALL.held = false; BALL.rest = false; BALL.drib = false; ballCharge(-1);
  BALL.m.position.copy(eye).addScaledVector(V3(f.x / h, 0, f.z / h), 0.3).add(V3(0, 0.12, 0));
  BALL.v.copy(dir).multiplyScalar(speed); BALL.lastY = undefined; sfx.whoosh();
  shotMissed(); SHOTS.shots++; SHOTS.t = 0; SHOTS.seen = performance.now(); SHOTS.speed = speed; SHOTS.dist = HOOP.c ? Math.hypot(eye.x - HOOP.c.x, eye.z - HOOP.c.z) : 0;
}
addEventListener('mouseup', e => { if (e.button === 0) ballShoot(); });
// the ball while you hold it: it stays at a spot in front of your body (it turns with you, but looking up or down doesn't move it).
// Walking eases a dribble in (down to the floor and back up to that spot); stopping eases it out
function animHeldBall(dt) {
  const m = BALL.m; if (!m || !BALL.held) return;
  ballCharge(BALL.charge >= 0 ? Math.min(1, BALL.charge + dt / BALL_SHOT[2]) : -1);   // powering up a shot (and the counter while you hold the ball)
  const walking = local.speed > 0.6 && Math.abs(local.vy) < 0.1;
  if (walking) BALL.drib = true;
  if (BALL.drib) { const was = BALL.ph || 0; BALL.ph = was + dt * 2.2; if (!walking && Math.floor(BALL.ph) > Math.floor(was)) { BALL.drib = false; BALL.ph = 0; } }   // stopping: finish this bounce, then just hold it
  const eye = camera.getWorldPosition(V3()), yw = local.yaw, f = V3(-Math.sin(yw), 0, -Math.cos(yw)), rt = V3(Math.cos(yw), 0, -Math.sin(yw));
  const [hx, hy, hz] = BALL_HOLD, hold = eye.clone().addScaledVector(rt, hx).addScaledVector(f, -hz).add(V3(0, hy, 0));
  const fl = floorAt(hold.x, hold.z, eye.y) + BALL.R;
  const u = Math.abs(1 - 2 * ((BALL.ph || 0) % 1)), s = BALL.drib ? 1 - (2 * u - u * u) : 0;   // 0 at the hold spot, 1 on the floor: fast at the floor, slow at the top
  if (s > 0.9 && !BALL.hit) { BALL.hit = true; sfx.thud(); } if (s < 0.5) BALL.hit = false;
  m.position.copy(hold); m.position.y = hold.y + (fl - hold.y) * s;
  BALL.spin = BALL.drib ? (BALL.spin || 0) - dt * 9 : 0; m.rotation.set(BALL.spin, yw, 0, 'YXZ');   // the same side always faces you
}
// a ball flying fast into another player knocks them flat (a ragdoll on everyone's screen: see ragStart / ragAngle in player.js)
function ballBonk(b, p, v, r) {
  if (!net.on) return; const sp = Math.hypot(v.x, v.y, v.z); if (sp < 4) return;
  for (const P of PLAYERS.values()) {
    if (P.id === local.id || P.ko > 0 || (P.rag > 0)) continue;
    const py = P.y || 0; if (p.y < py - r || p.y > py + 1.9 + r) continue;
    let nx = p.x - P.x, nz = p.z - P.z; const d = Math.hypot(nx, nz); if (d > 0.38 + r) continue;
    b.bonk = b.bonk || {}; if (b.bonk[P.id] && performance.now() - b.bonk[P.id] < 1500) continue; b.bonk[P.id] = performance.now();
    netSend({ type: 'bonk', who: P.id, v: [+v.x.toFixed(2), +v.z.toFixed(2)], s: +sp.toFixed(1), by: local.name });
    if (d > 1e-4) { nx /= d; nz /= d; const vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= 1.6 * vn * nx; v.z -= 1.6 * vn * nz; } }   // it bounces off them
    v.multiplyScalar(0.6); sfx.thud(); popup('BONK!', p.clone());
  }
}
// co-op: whoever last touched a ball runs it and sends where it is, 15 times a second (and once more when it stops)
function ballPunch(b, f) {   // punched: it flies off the way you punched (and it's yours now, so everyone sees it go)
  b.rest = false; b.m.userData.own = local.id; b.m.userData.sentRest = false; b.v.set(f.x * 9, 3.2, f.z * 9); sfx.whoosh();
}
function ballNetSend(dt) {
  if (!net.on || (ballNetSend.t = (ballNetSend.t || 0) - dt) > 0) return; ballNetSend.t = 1 / 15;
  for (const b of BALLS) {
    const U = b.m && b.m.userData; if (!U || U.own !== local.id) continue;
    const held = b === BALL && BALL.held, rest = !held && b.rest; if (rest && U.sentRest) continue; U.sentRest = rest;
    const p = b.m.position; netSend({ type: 'ball', id: U.bid, p: [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)], v: [+b.v.x.toFixed(2), +b.v.y.toFixed(2), +b.v.z.toFixed(2)], h: held ? 1 : 0, r: rest ? 1 : 0 });
  }
}
function ballNetGet(m) {
  const b = BALLS.find(b => b.m && b.m.userData.bid === m.id); if (!b) return;
  if (b === BALL && BALL.held) return;   // it's in your hands
  const U = b.m.userData; U.own = m.from; U.tp = V3(m.p[0], m.p[1], m.p[2]); U.fy = m.p[1] - BALL.R + 0.05;
  U.tv = V3(m.v[0], m.v[1], m.v[2]); U.rh = m.h; U.rr = m.r; U.sentRest = false;   // fy: the floor it's over (as the sender has it)
  b.v.copy(U.tv); b.rest = !!m.r;
}
// ---------- the basketball hoop on the spawn room's north wall: backboard, rim and net. The ball bounces off the rim and board; a basket says so ----------
const HOOP = { c: null, rr: 0.38, tube: 0.013 };
const HOOP_RR = 0.38, HOOP_Y = 2.8;   // bigger than real but in real proportion (a rim is 1.9 times as wide as the ball); rim height lowered so the board fits under the ceiling and how high the rim is off the spawn room floor
function makeHoop(model) {
  if (model) {   // your hoop ('Basketball Hoop' by Alec Huxley, CC-BY-4.0): sized so its rim is HOOP_RR across (radius), back on the north wall, rim HOOP_Y up
    const drop = []; model.traverse(o => { if (o.isMesh && /^ball/.test(o.name)) drop.push(o); }); drop.forEach(o => o.parent.remove(o));   // it came with a ball: yours is used instead
    const Sp = R['SPAWN'], x = (Sp.x0 + Sp.x1) / 2, wz = Sp.z0 + 0.12;
    const part = (g, re) => { const b = new THREE.Box3(); g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh && re.test(o.name)) b.expandByObject(o); }); return b; };
    let g = fit(model, 1); const n1 = part(g, /^net/); g = fit(model, HOOP_RR / ((n1.max.x - n1.min.x) / 2));
    const all = new THREE.Box3().setFromObject(g), net = part(g, /^net/);
    g.position.set(x, Sp.y + HOOP_Y - net.max.y, wz - all.min.z); scene.add(g); g.updateMatrixWorld(true);
    const N = part(g, /^net/), B = part(g, /^board/);
    HOOP.rr = HOOP_RR; HOOP.c = V3((N.min.x + N.max.x) / 2, N.max.y, (N.min.z + N.max.z) / 2); HOOP.net = g;
    // the backboard: the board part above the rim. Its front face is what the ball hits
    const top = new THREE.Box3(); g.traverse(o => { if (!o.isMesh || !/^board/.test(o.name)) return; const a = o.geometry.attributes.position; for (let k = 0; k < a.count; k++) { const q = V3(a.getX(k), a.getY(k), a.getZ(k)).applyMatrix4(o.matrixWorld); if (q.y > HOOP.c.y + 0.12) top.expandByPoint(q); } });
    block(top.min.x, top.max.x, top.max.z - 0.06, top.max.z, top.max.y, { y0: HOOP.c.y - 0.25 });
    HOOP.netSpin = true; return;
  }
  const Sp = R['SPAWN'], x = (Sp.x0 + Sp.x1) / 2, wz = Sp.z0 + 0.12, by = Sp.y + 2.35, bw = 1.35, bh = 0.9, bz = wz + 0.45;   // board: 0.45 off the wall
  const board = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.04), [M(0xdddddd), M(0xdddddd), M(0xdddddd), M(0xdddddd), new THREE.MeshLambertMaterial({ map: canvasTex(270, 180, (c, W, H) => {
    c.fillStyle = '#f4f4f2'; c.fillRect(0, 0, W, H); c.strokeStyle = '#c62828'; c.lineWidth = 8; c.strokeRect(4, 4, W - 8, H - 8); c.lineWidth = 6; c.strokeRect(W / 2 - 40, H - 78, 80, 60); }) }), M(0xdddddd)]);
  board.position.set(x, by + bh / 2, bz); scene.add(board);
  for (const dx of [-0.35, 0.35]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.45), M(0x3a3f45)); arm.position.set(x + dx, by + bh / 2, wz + 0.22); scene.add(arm); }
  block(x - bw / 2, x + bw / 2, bz - 0.02, bz + 0.02, by + bh, { y0: by });
  const c = V3(x, by + 0.18, bz + 0.03 + HOOP.rr); HOOP.c = c;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(HOOP.rr, HOOP.tube, 8, 32), new THREE.MeshStandardMaterial({ color: 0xe8551e, roughness: 0.5, metalness: 0.4 }));
  rim.rotation.x = Math.PI / 2; rim.position.copy(c); scene.add(rim);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.06), M(0xe8551e)); plate.position.set(x, c.y - 0.04, bz + 0.05); scene.add(plate);
  const pts = [], N = 16, r2 = HOOP.rr * 0.62, drop = 0.48;   // the net: strings from the rim down to a smaller ring, crossed
  for (let k = 0; k < N; k++) {
    const a = k / N * Math.PI * 2, a2 = (k + 0.5) / N * Math.PI * 2, top = V3(Math.cos(a) * HOOP.rr, 0, Math.sin(a) * HOOP.rr);
    for (const b of [a2, a2 - Math.PI * 2 / N]) pts.push(top, V3(Math.cos(b) * r2, -drop, Math.sin(b) * r2));
    pts.push(V3(Math.cos(a) * r2, -drop, Math.sin(a) * r2), V3(Math.cos(a + Math.PI * 2 / N) * r2, -drop, Math.sin(a + Math.PI * 2 / N) * r2));
  }
  const net = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xf2f2f2 })); net.position.copy(c); scene.add(net); HOOP.net = net;
}
// the ball against the rim (a ring of points), and a basket when it drops down through it
function ballHoop(p, v, r, h, b) {   // the spawn room hoop, and the factory's test hoop when one is up (js/factory.js)
  if (HOOP.c) rimTouch(HOOP, p, v, r, b);
  for (const H of window.FAC_RIMS || []) rimTouch(H, p, v, r, b);
  b.lastY = p.y;
}
function rimTouch(H, p, v, r, b) {
  const c = H.c, d = Math.hypot(p.x - c.x, p.z - c.z);
  if (Math.abs(p.y - c.y) < r + H.tube && Math.abs(d - H.rr) < r + H.tube) {
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2, q = V3(c.x + Math.cos(a) * H.rr, c.y, c.z + Math.sin(a) * H.rr), n = p.clone().sub(q), L = n.length();
      if (L < r + H.tube && L > 1e-6) { n.multiplyScalar(1 / L); p.copy(q).addScaledVector(n, r + H.tube); const vn = v.dot(n); if (vn < 0) { v.addScaledVector(n, -1.55 * vn); if (vn < -1.5) tone('square', 300, 200, 0.06, 0.08); if (vn < -1 && H.hit) H.hit(); } }
    }
  }
  if (b.lastY !== undefined && b.lastY > c.y && p.y <= c.y && d < H.rr - r * 0.3 && v.y < 0) {
    if (SHOTS.t >= 0) { SHOTS.t = -1; SHOTS.made++; SHOTS.streak++; SHOTS.best = Math.max(SHOTS.best, SHOTS.streak); SHOTS.last = 'MADE'; SHOTS.seen = performance.now(); }
    toast('🏀 SWISH! Nice shot!', 2); tone('sine', 660, 990, 0.25, 0.12); tone('sine', 990, 1320, 0.3, 0.1, 0.12); H.swish = 0.6;
    if (H.make) H.make();
  }
}
// the ceiling over the ball: the room it's in (a ramp's ceiling rises with it). In a doorway (no room) use the last one it was in
function ballCeil(x, z, y, b) {
  let c = null;
  for (const [, x0, x1, z0, z1, fl, ce] of REG) {
    if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    const f = fl === 'ramp' ? rampH(z) : fl, top = fl === 'ramp' ? rampH(z) + ce : ce;
    if (y > f - 0.4 && y < top + 0.6) c = c === null ? top : Math.min(c, top);
  }
  if (c !== null) b.ce = c; return b.ce || ROOF;
}
function animBall(dt) {
  if (SHOTS.t >= 0 && (SHOTS.t += dt) > 5) shotMissed();   // no basket within 5 s: a miss
  // people walking into a ball knock it along: it's pushed out of their way and takes their speed (a bit more: a kick)
  const PV = animBall.pv || (animBall.pv = new Map());
  for (const P of PLAYERS.values()) {
    const o = PV.get(P.id), vx = o && dt ? (P.x - o.x) / dt : 0, vz = o && dt ? (P.z - o.z) / dt : 0; PV.set(P.id, { x: P.x, z: P.z });
    if (P.ko > 0 || P.id !== local.id) continue;   // in co-op each player's own screen does their pushing, and sends the ball on
    for (const b of BALLS) {
      if (!b.m || b.held) continue; const p = b.m.position, py = P.y || 0;
      if (p.y < py - 0.1 || p.y > py + 1.0) continue;   // over your head (or under your feet): no touch
      let nx = p.x - P.x, nz = p.z - P.z; const d = Math.hypot(nx, nz), R = 0.32 + BALL.R;
      if (d >= R || d < 1e-4) continue; nx /= d; nz /= d;
      const q = { x: P.x + nx * R, z: P.z + nz * R }; pushOut(q, BALL.R, p.y); p.x = q.x; p.z = q.z;
      const into = vx * nx + vz * nz, vn = b.v.x * nx + b.v.z * nz;
      if (into > 0.2 && vn < into * 1.3) { b.v.x += (into * 1.3 - vn) * nx; b.v.z += (into * 1.3 - vn) * nz; b.v.y = Math.max(b.v.y, into * 0.15); if (into > 2.5) sfx.thud(); }
      if (b.m.userData.rh && b.m.userData.own !== local.id) continue;   // someone's holding it
      b.rest = false; b.m.userData.own = local.id;
    }
  }
  for (const b of BALLS) {
    const U = b.m && b.m.userData; if (!U) continue;
    if (net.on && U.own && U.own !== local.id && U.tp) {   // someone else has this ball moving: follow what they send
      if (!U.rh && !U.rr) {   // between messages: guess where it's got to (falling, and never through the floor it's on)
        U.tv.y -= 9.81 * dt; U.tp.addScaledVector(U.tv, dt);
        const fl = floorAt(U.tp.x, U.tp.z, U.fy !== undefined ? U.fy : U.tp.y) + BALL.R; if (U.tp.y < fl) { U.tp.y = fl; U.tv.y = 0; }
      }
      const H = U.rh && remotes.get(U.own);
      if (H && U.tp) {   // held: where they hold it, pulled in to where their arms can reach (their arms reach for it: holdGrips / charReach)
        const f = V3(-Math.sin(H.yaw), 0, -Math.cos(H.yaw)), rt = V3(Math.cos(H.yaw), 0, -Math.sin(H.yaw)), o = U.tp.clone().sub(V3(H.x, H.y || 0, H.z));
        const want = V3(H.x, H.y || 0, H.z).addScaledVector(f, clamp(o.dot(f), 0.24, 0.33)).addScaledVector(rt, clamp(o.dot(rt), -0.08, 0.08));
        want.y = (H.y || 0) + clamp(o.y, BALL.R + 0.05, 1.25);
        b.m.position.lerp(want, Math.min(1, dt * 20)); continue;
      }
      b.m.position.lerp(U.tp, Math.min(1, dt * 14));
      const fl = floorAt(b.m.position.x, b.m.position.z, U.fy !== undefined ? U.fy : b.m.position.y) + BALL.R; if (b.m.position.y < fl) b.m.position.y = fl;
      continue;
    }
    if (!b.held && !b.rest) stepBall(b, dt);   // balls lying still (on the rack, or stopped) sleep
  }
  ballNetSend(dt);
}
function stepBall(b, dt) {
  const m = b.m, r = BALL.R, v = b.v, p = m.position;
  for (let s = 0; s < 4; s++) {   // small steps so a fast ball can't pass through a wall
    const h = dt / 4; v.y -= 9.81 * h; v.multiplyScalar(1 - 0.012 * v.length() * h); p.addScaledVector(v, h);   // gravity and a little air drag (a real ball: 0.6 kg)
    const fl = floorAt(p.x, p.z, p.y);
    if (p.y - r < fl) { p.y = fl + r; if (v.y < 0) { if (v.y < -1.2) sfx.thud(); v.y = -v.y * 0.86; if (v.y < 0.35) v.y = 0; } v.x *= 1 - 1.2 * h; v.z *= 1 - 1.2 * h; }   // bounce, and roll to a stop
    for (const w of WALLS) {
      if (p.y + r < (w.y0 || 0) || p.y - r > w.y1 || (w.door && !w.door.locked)) continue;   // unlocked doors: the ball pushes the leaves instead
      const cx = clamp(p.x, w.x0, w.x1), cz = clamp(p.z, w.z0, w.z1), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 < 1e-8 && p.y - r > w.y1 - 0.25 && v.y <= 0) { p.y = w.y1 + r; v.y = -v.y * 0.5; v.x *= 0.97; v.z *= 0.97; continue; }   // came down onto something low (a table, the rack): sit on top
      if (d2 > 1e-8) { const d = Math.sqrt(d2), nx = dx / d, nz = dz / d; p.x = cx + nx * r; p.z = cz + nz * r; const vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= 1.75 * vn * nx; v.z -= 1.75 * vn * nz; if (vn < -2) sfx.thud(); } }
      else {   // the centre got inside: push out the short way
        const ex = Math.min(p.x - w.x0, w.x1 - p.x), ez = Math.min(p.z - w.z0, w.z1 - p.z);
        if (ex < ez) { p.x = p.x - w.x0 < w.x1 - p.x ? w.x0 - r : w.x1 + r; v.x = -v.x * 0.75; } else { p.z = p.z - w.z0 < w.z1 - p.z ? w.z0 - r : w.z1 + r; v.z = -v.z * 0.75; }
      }
    }
    const ce = ballCeil(p.x, p.z, p.y, b);
    if (p.y + r > ce) { p.y = ce - r; if (v.y > 0) v.y = -v.y * 0.6; }   // the ceiling
    ballHoop(p, v, r, h, b);
    ballBonk(b, p, v, r);
    doorPushBall(p, v, r);
  }
  const sp = Math.hypot(v.x, v.z); if (sp > 0.01) m.rotateOnWorldAxis(V3(v.z, 0, -v.x).normalize(), sp * dt / r);   // spin as it rolls
  if (v.lengthSq() < 0.0004 && p.y - r <= floorAt(p.x, p.z, p.y) + 0.01) { v.set(0, 0, 0); b.rest = true; }   // stopped on the floor: let it sleep
}

// ---------- your access card: a little plastic card in your hand, held up while you look at a card reader ----------
function makeCard() {
  const tex = canvasTex(256, 160, (c, W, H) => {
    c.fillStyle = '#e9eef2'; c.fillRect(0, 0, W, H); c.fillStyle = '#2f5f8a'; c.fillRect(0, 0, W, 40);
    c.fillStyle = '#fff'; c.font = 'bold 24px monospace'; c.textAlign = 'left'; c.fillText('SECTOR 7', 14, 29);
    c.fillStyle = '#b9c4cc'; c.fillRect(16, 56, 70, 84); c.fillStyle = '#7d8a94'; c.beginPath(); c.arc(51, 88, 18, 0, 7); c.fill(); c.fillRect(27, 112, 48, 28);
    c.fillStyle = '#1b2a3a'; c.font = 'bold 22px monospace'; c.fillText('ACCESS', 104, 82); c.font = 'bold 16px monospace'; c.fillText('STAFF', 104, 108);
    c.fillStyle = '#d4a72c'; c.fillRect(200, 112, 40, 30); c.fillStyle = '#1b1d20'; c.fillRect(0, H - 10, W, 10);
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.054, 0.002), [M(0xe9eef2), M(0xe9eef2), M(0xe9eef2), M(0xe9eef2), new THREE.MeshBasicMaterial({ map: tex }), M(0xe9eef2)]);
  m.position.set(0.13, -0.11, -0.25); m.rotation.set(-0.15, -0.35, 0.12); m.visible = false;
  if (!camera.parent) scene.add(camera); camera.add(m); PROPS.card = m;
}
async function placeProps() {
  makeCard(); makeBall();
  const names = ['fluolight', 'ctrlpanel', 'ctrlsystem', 'officewin', 'phone', 'intercom', 'oldmonitor', 'locker', 'locker2', 'whiteboard', 'tvscreen', 'locker3', 'phone2', 'idcard', 'marker', 'eraser', 'basketball', 'hoop', ...OFFICE.map(o => o[0]).filter((n, i, A) => A.indexOf(n) === i)];
  const G = {}; (await Promise.all(names.map(glbFromBase64))).forEach((g, i) => { G[names[i]] = g ? g.scene : null; });
  PROPS.markerModel = G.marker; PROPS.eraserModel = G.eraser;
  if (BARE_MAP) makeHoop(G.hoop);
  if (G.basketball && BALL.m) {   // your basketball ('Basketball' by afurokn, CC-BY-4.0) in place of the drawn one: same size, same bounce
    G.basketball.traverse(o => { if (o.isMesh) o.material.side = THREE.FrontSide; });
    const b = fit(G.basketball, BALL.R * 2); b.position.y -= BALL.R; BALL.m.add(b); BALL.m.material.visible = false;
  }
  if (BARE_MAP) makeBallRack();   // your marker ('Dry Erase Whiteboard Marker' by maqfab) and eraser ('Whiteboard Eraser' by yuta), both CC-BY-4.0: used at the whiteboard
  if (G.idcard && PROPS.card) {   // your ID card model ('Umbrella Level 1 ID Card' by Yogensia, CC-BY-4.0) in place of the drawn card
    const old = PROPS.card, c = fit(G.idcard, IDCARD_H, IDCARD_TURN), g = new THREE.Group(); g.add(c); c.position.y -= IDCARD_H / 2;   // centred on its middle
    g.position.copy(old.position); g.rotation.copy(old.rotation); g.visible = false; camera.remove(old); camera.add(g); PROPS.card = g;
  }
  const n0 = scene.children.length, w0 = WALLS.length;
  const put = (obj, x, y, z, ry = 0) => { obj.position.set(x, y, z); obj.rotation.y = ry; scene.add(obj); return obj; };
  const glowOf = (root, list, col) => root.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); if (col !== undefined) o.material.emissive = new THREE.Color(col); list.push(o.material); } });

  // --- ceiling lights: your fluorescent diffuser panels everywhere, set flat into every ceiling (tilted on the stairs) ---
  if (G.fluolight) {   // the model holds an OFF and an ON panel side by side: use the ON one, turned lens-down
    const on = partOf(G.fluolight, 'Fluorescent_Diffuser_ON_1') || G.fluolight;
    const panel = fitBox(on, 0.8, 0.095, 0.8, [Math.PI, 0, 0]); glowOf(panel, PROPS.lampMats);
    for (const F of FIXTURES) {
      F.parts.forEach(p => { p.visible = false; });
      const own = panel.clone(); F.mats = []; own.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); F.mats.push(o.material); } });   // its own glow, so it can flicker alone
      const long = F.pw >= F.pd, len = long ? F.pw : F.pd, n = len >= 1.3 ? 2 : 1;   // two panels side by side along a long spot
      for (let k = 0; k < n; k++) {
        const o = (k - (n - 1) / 2) * 0.82, m = own.clone();
        if (F.stair) { m.position.set(0, -0.05, o); F.stair.add(m); continue; }   // in the stairwell's tilted holder
        put(m, F.x + (long ? o : 0), F.y - 0.05, F.z + (long ? 0 : o));
      }
    }
  }

  // a bare map: none of the downloaded props (control panels, systems, phone, monitor, shelves, hanging lamps, cameras, breaker...)
  if (BARE_MAP) G.ctrlpanel = G.ctrlsystem = G.phone = G.oldmonitor = null;

  // --- the spawn room furniture: your 60's office props ('60's Office Props' by SeanNicolas, CC-BY-NC-4.0), one row of OFFICE each ---
  if (BARE_MAP) {
    const Sp = R['SPAWN'], Y = Sp.y, tops = {};
    for (const [name, h, x, z, turn, on, solid] of OFFICE) {
      const src = G[name]; if (!src) continue;
      if (name === 'vending') src.traverse(o => { if (!o.isMesh) return; const glass = /Cover/.test(o.parent && o.parent.name);   // it came all see-through: solid, but its glass front
        o.material = o.material.clone(); o.material.transparent = glass; o.material.depthWrite = !glass; o.material.opacity = 1; if (glass) o.renderOrder = 1; });
      const m = fit(src.clone(), h, turn), b = new THREE.Box3().setFromObject(m), S = b.getSize(V3());
      put(m, x, Y + (typeof on === 'number' ? on : on ? tops[on] : 0), z);
      if (!on) tops[name] = h;
      if (solid) block(x - S.x / 2, x + S.x / 2, z - S.z / 2, z + S.z / 2, Y + h, { y0: Y });
    }
  }

  // --- the spawn room: a row of your downloaded locker ("Dirty Locker (256x256 Retro)" by xylvnking, CC-BY-4.0) down the west wall ---
  // --- the spawn room: rows of your "Locker (Low Poly)" (SrMsantG, CC-BY-4.0) down the west wall, and your "White Board | Quadro Branco"
  // (Tomás Bravo, CC-BY-4.0) on the east wall. The dirty retro locker below is only used if the low-poly one is missing ---
  // the new locker file has a 3-door bank, a single locker and a loose door side by side. cutX keeps only the triangles left of
  // maxX (model units): 0.75 keeps the 3-door bank, 0.23 keeps its first two doors
  const cutX = (root, maxX) => { const r = root.clone(true); r.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), keep = [], at = g.attributes;
    for (let t = 0; t < at.position.count; t += 3) if (Math.max(at.position.getX(t), at.position.getX(t + 1), at.position.getX(t + 2)) < maxX) keep.push(t);
    const out = new THREE.BufferGeometry();
    for (const k in at) { const A = at[k], arr = new A.array.constructor(keep.length * 3 * A.itemSize); keep.forEach((t, j) => { for (let v = 0; v < 3; v++) for (let c = 0; c < A.itemSize; c++) arr[(j * 3 + v) * A.itemSize + c] = A.array[(t + v) * A.itemSize + c]; }); out.setAttribute(k, new THREE.BufferAttribute(arr, A.itemSize, A.normalized)); }
    out.computeBoundingBox(); out.computeBoundingSphere(); o.geometry = out;
  }); return r; };
  if (G.locker3) G.locker3.traverse(o => {   // repaint: doors a lighter blue, the frame and trim a light grey (keeps the texture's scratches and shading)
    const m = o.isMesh && o.material, img = m && m.map && m.map.image; if (!img || m.userData.repainted) return; m.userData.repainted = true;
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const c = cv.getContext('2d'); c.drawImage(img, 0, 0);
    const D = c.getImageData(0, 0, cv.width, cv.height), d = D.data, isBlue = k => d[k + 2] > d[k] + 25;
    let sb = 0, nb = 0, sg = 0, ng = 0;
    for (let k = 0; k < d.length; k += 4) { const L = d[k] + d[k + 1] + d[k + 2]; if (isBlue(k)) { sb += L; nb++; } else { sg += L; ng++; } }
    const mb = sb / Math.max(1, nb), mg = sg / Math.max(1, ng), BLUE = LOCKER_BLUE, GREY = LOCKER_TRIM;
    for (let k = 0; k < d.length; k += 4) { const L = d[k] + d[k + 1] + d[k + 2], blue = isBlue(k), T = blue ? BLUE : GREY, f = Math.min(1.4, L / (blue ? mb : mg));
      for (let q = 0; q < 3; q++) d[k + q] = Math.min(255, T[q] * f); }
    c.putImageData(D, 0, 0); m.map.image = cv; m.map.needsUpdate = true;
  });
  if (BARE_MAP && G.locker3) {   // six big lockers on the west wall, at the back: two 3-door banks side by side
    const Sp = R['SPAWN'], H = LOCKER3_H, z0 = Sp.z0 + 1.2;
    let z = z0, xMax = Sp.x0;
    for (const cut of [0.75, 0.75]) {
      const L = fit(cutX(G.locker3, cut), H, LOCKER3_TURN), S = new THREE.Box3().setFromObject(L).getSize(V3()), x = Sp.x0 + 0.12 + S.x / 2;
      put(L, x, Sp.y, z + S.z / 2, 0); z += S.z; xMax = Math.max(xMax, x + S.x / 2);
    }
    block(Sp.x0, xMax, z0, z, Sp.y + H, { y0: Sp.y });
    G.locker = G.locker2 = null;
    // your access card waits in your locker: E takes it. You need it to use any card reader
    addControl(V3(xMax, Sp.y + 1.4, (z0 + z) / 2), () => local.card ? 'LOCKER<br>your access card is in your pocket' : 'LOCKER<br><span class="k">E</span> take your access card',
      () => { if (local.card) return; local.card = true; sfx.pick(); toast('🪪 Got your access card · swipe it on a card reader to lock or unlock a door', 3); }, 2.4, true);
  }
  if (BARE_MAP && G.locker2) {   // the low-poly one, only if the newest is missing
    const Sp = R['SPAWN'], L = fit(G.locker2, 2.1, LOCKER2_TURN), S = new THREE.Box3().setFromObject(L).getSize(V3());
    const n = Math.min(3, Math.floor(10.8 / S.z)), z0 = Sp.z0 + 1.2, x = Sp.x0 + 0.12 + S.x / 2;
    L.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.setHex(0x9cc0ff); o.material.emissive = new THREE.Color(0x0c1a33); } });   // painted blue
    for (let k = 0; k < n; k++) put(L.clone(), x, Sp.y, z0 + S.z * (k + 0.5), 0);
    block(Sp.x0, x + S.x / 2, z0, z0 + n * S.z, Sp.y + 2.1, { y0: Sp.y });
    G.locker = null;
  }
  if (BARE_MAP && G.whiteboard) {
    const Sp = R['SPAWN'], B = fit(G.whiteboard, 1.7), D = new THREE.Box3().setFromObject(B).getSize(V3()).z; put(B, (Sp.x0 + Sp.x1) / 2, Sp.y + 0.75, Sp.z1 - 0.12 - D / 2, Math.PI);   // the front (south) wall, in the middle
    B.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(B), w = 2.78, h = 1.63;   // the writing surface, a hair in front of the board
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 600; const tex = new THREE.CanvasTexture(cv);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    pl.position.set((bb.min.x + bb.max.x) / 2, Sp.y + 0.75 + 0.85, bb.min.z - 0.004); pl.rotation.y = Math.PI; scene.add(pl);
    Object.assign(BOARD, { pl, cv, tex, n: V3(0, 0, -1), t: V3(-1, 0, 0) });   // n: out of the board, t: along it
    addControl(pl.position.clone(), () => 'WHITEBOARD<br><span class="k">Hold click</span> write · <span class="k">Right click</span> rub out · <span class="k">E</span> wipe it clean',
      () => wbDo({ k: 'clear' }), 3.2, true);
  }
  // --- a poster on the spawn room wall ---
  if (BARE_MAP) {
    const Sp = R['SPAWN'], WT = 0.125;
    for (const [x, y, z, ry, size, tilt, kind] of [[Sp.x1 - WT, 2.4, -21.95, -Math.PI / 2, 0.85, 0.05, 'practice']]) {   // one poster, over the coffee maker, a bit crooked
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 1.4), new THREE.MeshLambertMaterial({ map: hoopPoster(kind), alphaTest: 0.5 }));
      m.position.set(x + Math.sin(ry) * 0.006, Sp.y + y, z + Math.cos(ry) * 0.006); m.rotation.set(0, ry, tilt); scene.add(m);
    }
  }
  // --- posters on the spawn room walls: old safety posters (switched off) ---
  if (BARE_MAP && false) {
    const Sp = R['SPAWN'], WT = 0.12;
    const P = [   // [x, y, z, facing, poster]
      [Sp.x0 + WT + 0.005, Sp.y + 1.6, -18.2, Math.PI / 2, 'badge'], [Sp.x0 + WT + 0.005, Sp.y + 1.6, -16.3, Math.PI / 2, 'care'],
      [-15.6, Sp.y + 1.65, Sp.z0 + WT + 0.005, 0, 'atom'], [-12.4, Sp.y + 1.65, Sp.z0 + WT + 0.005, 0, 'spill'],
      [Sp.x1 - WT - 0.005, Sp.y + 1.65, -24.2, -Math.PI / 2, 'think'], [-11.3, Sp.y + 1.5, Sp.z1 - WT - 0.005, Math.PI, 'days']];
    for (const [x, y, z, ry, kind] of P) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.0), new THREE.MeshLambertMaterial({ map: posterTex(kind) })); m.position.set(x, y, z); m.rotation.set(0, ry, rand(-0.025, 0.025)); scene.add(m); }
  }
  // (spawnStuff() would add the hand-built furniture: switched off)
  // --- the spawn room TV (your own model): on the front wall, showing the job and the money ---
  if (BARE_MAP && G.tvscreen) {
    const Sp = R['SPAWN'], sc = 4.2 / 4.1, T = G.tvscreen; T.scale.setScalar(sc);
    let scr = null; T.traverse(o => { if (o.isMesh && o.material.name === 'screen') scr = o; });
    const xf = Sp.x0 + 0.12 + 0.345 * sc / 2, tz = -17.0;   // on the locker wall, past the end of the lockers, its back flat on the wall
    put(T, xf, Sp.y + 2.1, tz, -Math.PI / 2);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 540; const tex = new THREE.CanvasTexture(cv);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(3.7 * sc, 1.95 * sc), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    pl.position.set(xf + 0.075 * sc, Sp.y + 2.1, tz); pl.rotation.y = Math.PI / 2; scene.add(pl);   // just in front of the screen, facing into the room
    if (scr) scr.material = new THREE.MeshBasicMaterial({ color: 0x000000 });
    PROPS.tv = { cv, tex, k: 0, start: FAC.money, shift: FAC.shift };
  }
  if (BARE_MAP && G.phone2) {   // your wall phone ('VN4's Black Wall Mounted Phone' by Joemama5000, CC-BY-4.0): one in every room, on a wall
    G.phone2.traverse(o => { if (!o.isMesh) return; const n = (o.parent && o.parent.name) || '';   // painted grey: keys and cord darker
      o.material = new THREE.MeshStandardMaterial({ color: /^N[0-9SH]_/.test(n) ? 0x3a3d40 : /^Wire/.test(n) ? 0x2b2d2f : 0x70767c, roughness: 0.55, metalness: 0.1 }); });
    const up = new THREE.Group(); up.add(G.phone2);   // the model lies on its back: stand it up like a real wall phone, back flat on the wall (+x), handset up the front, cord hanging down
    G.phone2.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 0, 1), V3(-1, 0, 0), V3(0, -1, 0)));   // handset side facing the room
    const P = fit(up, PHONE2_LEN, 0);   // PHONE2_LEN tall, cord and all
    const S = new THREE.Box3().setFromObject(P).getSize(V3());
    // a phone with its back on a wall (n = the way into the room), only where there's real wall behind it (no doorways)
    const wallAt = (x, y, z) => WALLS.some(w => !w.door && x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1 && y < w.y1 && y > (w.y0 || 0));
    const fits = (x, y, z, nx, nz) => { for (const du of [-0.5, -0.25, 0, 0.25, 0.5]) for (const dy of [-0.3, 0.3]) { const qx = x + (nz ? du : 0), qz = z + (nx ? du : 0); if (!wallAt(qx - nx * 0.18, y + dy, qz - nz * 0.18) || wallAt(qx + nx * 0.2, y + dy, qz + nz * 0.2)) return false; } return true; };
    const hang = (x, y, z, nx, nz, room) => { const o = put(P.clone(), x + nx * S.x / 2, y + 0.4 - S.y, z + nz * S.x / 2, Math.atan2(nz, -nx));   // its top 0.4 above y
      PHONES2.push({ room, o, x, y, z, nx, nz, ring: 0, home: o.position.clone() }); };
    for (const [name, x0, x1, z0, z1, fl] of REG) {
      if (fl === 'ramp' || /HALL|RAMP/.test(name) || Math.min(x1 - x0, z1 - z0) < 2) continue;
      if (name === 'SPAWN') { hang(x1 - 0.12, fl + 1.5, -17.6, -1, 0, name); continue; }   // by the way out of spawn
      const y = fl + 1.5; let done = false;
      for (const [sd, L] of [[2, z1 - z0], [3, z1 - z0], [0, x1 - x0], [1, x1 - x0]]) { if (done) break;
        for (const f of [0.5, 0.3, 0.7, 0.15, 0.85]) {
          const nx = sd === 2 ? 1 : sd === 3 ? -1 : 0, nz = sd === 0 ? 1 : sd === 1 ? -1 : 0;
          const x = sd === 2 ? x0 + 0.12 : sd === 3 ? x1 - 0.12 : x0 + L * f, z = sd === 0 ? z0 + 0.12 : sd === 1 ? z1 - 0.12 : z0 + L * f;
          if (fits(x, y, z, nx, nz)) { hang(x, y, z, nx, nz, name); done = true; break; }
        }
      }
    }
  }
  if (BARE_MAP && G.locker) {   // the model holds two lockers side by side: one shut (Locker003) and one with its door hanging open (Locker)
    G.locker.updateMatrixWorld(true);
    const unit = (name) => {   // one locker on its own: bottom at 0, its body centred, its front facing +z
      let src = null; G.locker.traverse(o => { if (o.isMesh && o.name.startsWith(name + '_')) src = o; }); if (!src) return null;
      const m = new THREE.Mesh(src.geometry, src.material); m.applyMatrix4(src.matrixWorld);
      const b = new THREE.Box3().setFromObject(m), g = new THREE.Group(); m.position.x -= (b.min.x + b.max.x) / 2; m.position.y -= b.min.y; m.position.z -= b.min.z + 0.24; g.add(m); return g;
    };
    const shut = unit('Locker003'), H = 2.1, sc = H / 1.27, W = 0.45 * sc, Dp = 0.48 * sc, Sp = R['SPAWN'];
    const n = Math.floor(10.8 / W), z0 = (Sp.z0 + Sp.z1) / 2 - n * W / 2, x = Sp.x0 + 0.12 + Dp / 2;
    for (let k = 0; k < n; k++) {
      const g = shut.clone(); g.scale.setScalar(sc);   // only the shut ones
      put(g, x, Sp.y, z0 + W * (k + 0.5), Math.PI / 2);
    }
    block(Sp.x0, x + Dp / 2, z0, z0 + n * W, Sp.y + H, { y0: Sp.y });
  }

  // --- emergency lights: your bunker light replaces the red dome of every alarm beacon, mounted sideways on the wall (the sweeping red beams stay) ---
  if (G.bunkerlight) {
    const B = fit(G.bunkerlight, 0.32); glowOf(B, PROPS.bunkerMats, 0x000000);
    for (const R of RED_BEACONS) {
      R.g.children.forEach(c => { if (c !== R.spin && c.isMesh) c.visible = false; });
      // on its side, flat on the wall: its base against the wall, the lamp facing out into the room
      const b = B.clone(); b.rotation.x = Math.PI / 2; b.position.set(0, 0, -0.005); R.g.add(b);
      R.spin.position.set(0, 0, 0.16); R.g.updateMatrixWorld(true); R.c = R.spin.getWorldPosition(V3());   // the sweeping beams come from the lamp
    }
  }

  // --- the PA speakers: one high on a wall in each main room, its back flat on the wall face (walls are 0.12 m either side of their line) ---
  if (G.intercom) {
    const S = fitBox(G.intercom, 0.32, 0.32, 0.12);
    for (const [x, y, z, ry] of [[-4.4, UP + 3.2, CTRL_N + 0.18, 0], [-6.82, 6.2, 0, Math.PI / 2], [16.97, UP + 3.0, -25.4, -Math.PI / 2], [-9.805, UP + 3.0, -11, -Math.PI / 2], [11.02, 2.8, 0.5, -Math.PI / 2]]) put(S.clone(), x, y, z, ry);
  }

  // --- the big U console (your design: sloped desktops, inset panels, screens on risers) filling the front of the control room.
  // The old desks' working panels (REACTOR CONTROL, SYSTEMS, DOOR CONTROL, FACILITY) are lifted onto it, switches and all.
  if (!BARE_MAP) buildUConsole(G.oldmonitor);

  // the Sketchfab Control Panel: against the north wall, under the plant board (where the old camera desk was)
  if (G.ctrlpanel) { put(fit(G.ctrlpanel, 1.3), -2.6, UP, CTRL_N + 0.47, Math.PI); block(-4.35, -0.85, CTRL_N, CTRL_N + 0.95, UP + 1.3, { y0: UP }); }

  // --- control systems: in the pump room between the pumps, and in the switchgear by the breaker ---
  if (G.ctrlsystem) {
    const C = fit(G.ctrlsystem, 1.6);
    put(C.clone(), 11.4, UP, -35.1); block(10.6, 12.2, -35.7, -34.6, UP + 1.6, { y0: UP });
    put(C.clone(), -11.0, UP, -21.65); block(-11.8, -10.2, -22.225, -21.1, UP + 1.6, { y0: UP });
  }

  // --- the field phone on the west desk in the control room (no 11 m cable) ---
  if (G.phone) {
    const cable = G.phone.getObjectByName('cable_low__0'); if (cable) cable.visible = false;
    const ph = fit(G.phone, 0.2, Math.PI / 2); put(ph, -4.65, UP + 0.76, -19.75, 0);
  }

  // --- the control room window: two wire-glass panes in place of the plain glass ---
  if (G.officewin) {
    for (const W of WINDOWS) {
      W.parts.forEach(p => { p.visible = false; });
      const n = W.gb - W.ga > 3.5 ? 2 : 1, half = (W.gb - W.ga) / n, h = W.wy1 - W.wy0;   // one whole window model per window (two on a very wide one), so it keeps its shape
      for (let k = 0; k < n; k++) {
        const m = fitBox(G.officewin.clone(), half, h, W.depth + 0.08, [0, Math.PI / 2, Math.PI / 2]), cx = W.ga + half * (k + 0.5);
        if (W.axis === 'z') { m.rotation.y = Math.PI / 2; put(m, W.c, (W.wy0 + W.wy1) / 2, cx, Math.PI / 2); } else put(m, cx, (W.wy0 + W.wy1) / 2, W.c);
      }
    }
  }

  // --- the door windows: the wire glass cut out of your control room window (just its glass, none of its frame) ---
  { let glass = null;
    if (G.officewin) G.officewin.traverse(o => { if (o.isMesh && /Saf/i.test(o.material.name)) glass = o.material; });
    if (glass && glass.map) for (const D of DOORS) for (const P of D.ports || []) {
      const m = glass.clone(), t = glass.map.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(P.ww / 2.4, P.wh / 2.4);   // the same wire size as on the big window
      m.map = t; m.side = THREE.DoubleSide; m.transparent = true; m.depthWrite = false; P.gl.material = m;
    }
  }

  // --- doors: my own, built to fit each doorway exactly (a steel frame, leaves that fill it) ---
  // (my fitted doors are switched off: the old doors are back, sized to their openings in js/lab.js)
  keepAll(n0, w0);
  PROPS.ready = true;
}

function animProps(dt) {
  animBall(dt); animHeldBall(dt);
  if (HOOP.net && !HOOP.netSpin && HOOP.swish > 0) { HOOP.swish -= dt; HOOP.net.scale.set(1, 1 + Math.sin(HOOP.swish * 30) * 0.12 * HOOP.swish, 1); }   // the net shakes after a basket
  if (PROPS.card) {   // your card comes up into view while you look at a card reader, and dips when you swipe it
    const C = PROPS.card, want = !!(local.card && focus && focus.reader && !local.hold);
    C.userData.k = clamp((C.userData.k || 0) + (want ? dt : -dt) * 6, 0, 1); C.userData.sw = Math.max(0, (C.userData.sw || 0) - dt * 3);
    C.visible = C.userData.k > 0.01; C.position.set(0.12, -0.17 + 0.1 * C.userData.k - 0.05 * Math.sin(C.userData.sw * Math.PI), -0.25);
  }
  animBoard();
  if (PROPS.tv && (PROPS.tv.k += dt) > 0.5) { PROPS.tv.k = 0; drawTV(); }
  if (!PROPS.ready) return;
  animStats(dt);
  const red = ALARM.on ? 0.6 + 0.6 * Math.sin(performance.now() / 160) : 0;
  for (const m of PROPS.bunkerMats) { m.emissive.setRGB(red, red * 0.08, 0); }
}

// ---------- the U console ----------
// One desk run: L long, 0.9 deep, the operator on its +z side. A 25 degree sloped top (0.76 m at the front, 1.13 m at the back),
// a light trim, dark inset panels, cabinet doors, and (riser = true) a back board up to 1.75 m that holds the monitors.
const U_SLOPE = 0.436, U_FRONT = 0.76;
const slopeAt = t => ({ z: 0.45 - 0.8 * t, y: U_FRONT + 0.8 * t * Math.tan(U_SLOPE) });   // t: 0 front edge, 1 back of the slope
function deskRun(L, riser) {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x46505b, metalness: 0.3, roughness: 0.6 }), top = new THREE.MeshStandardMaterial({ color: 0x2b3138, metalness: 0.2, roughness: 0.7 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xaab3bb, metalness: 0.7, roughness: 0.3 }), inset = new THREE.MeshStandardMaterial({ color: 0x1c2126, roughness: 0.8 });
  const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  box(L, 0.1, 0.8, 0, 0.05, -0.06, M(0x1a1d21));                     // kick plinth
  box(L, 0.62, 0.86, 0, 0.41, -0.02, body);                         // cabinet
  const nd = Math.max(1, Math.round(L / 0.9));
  for (let i = 0; i < nd; i++) { const x = -L / 2 + (i + 0.5) * L / nd; box(L / nd - 0.06, 0.5, 0.012, x, 0.42, 0.416, inset); box(0.22, 0.02, 0.03, x, 0.6, 0.43, trim); }
  const sh = new THREE.Shape(); [[0.45, 0.70], [0.45, U_FRONT], [-0.35, slopeAt(1).y], [-0.45, slopeAt(1).y], [-0.45, 0.70]].forEach(([z, y], i) => i ? sh.lineTo(-z, y) : sh.moveTo(-z, y));
  const tg = new THREE.ExtrudeGeometry(sh, { depth: L, bevelEnabled: false }); tg.rotateY(Math.PI / 2); tg.translate(-L / 2, 0, 0);
  g.add(new THREE.Mesh(tg, top));
  box(L, 0.035, 0.05, 0, U_FRONT + 0.005, 0.46, trim);               // the rounded-looking front edge
  box(L, 0.03, 0.12, 0, slopeAt(1).y + 0.015, -0.4, trim);
  if (riser) {
    const r = box(L, 0.62, 0.07, 0, slopeAt(1).y + 0.31, -0.42, body); r.rotation.x = -0.12;
    box(L, 0.03, 0.1, 0, slopeAt(1).y + 0.63, -0.45, trim);
  }
  return g;
}
// something flat lying on the sloped top: a plane at x, centred t along the slope (0 front .. 1 back)
function onSlope(g, obj, x, t, lift = 0.008) { const p = slopeAt(t); obj.position.set(x, p.y + lift * Math.cos(U_SLOPE), p.z + lift * Math.sin(U_SLOPE)); obj.rotation.x = -Math.PI / 2 + U_SLOPE; g.add(obj); return obj; }
function monitor(g, tex, w, h, x, y, z, tilt = -0.12) {   // a screen with a dark bezel, standing on the riser
  const m = new THREE.Group(); m.position.set(x, y, z); m.rotation.x = tilt; g.add(m);
  const bez = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.04), M(0x15181b)); m.add(bez);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), tex ? new THREE.MeshBasicMaterial({ map: tex }) : new THREE.MeshBasicMaterial({ color: 0x0a1a24 })); scr.position.z = 0.021; m.add(scr);
  return m;
}
function insetPanel(g, x, w, t0 = 0.12, t1 = 0.88) {   // a dark recessed rectangle on the slope, like the panels in your design
  const len = (t1 - t0) * 0.8 / Math.cos(U_SLOPE);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, len), new THREE.MeshStandardMaterial({ color: 0x20262c, roughness: 0.9 })); onSlope(g, p, x, (t0 + t1) / 2, 0.004);
  const fr = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.04, len + 0.04), new THREE.MeshStandardMaterial({ color: 0x5d6873, roughness: 0.6 })); onSlope(g, fr, x, (t0 + t1) / 2, 0.002);
}
function buildUConsole(oldMon) {
  const n0 = scene.children.length;
  // the old security desk on the north wall goes: the cameras now live on ONE old computer on the console
  for (const o of CONSOLE.secDesk || []) o.visible = false;
  if (CONSOLE.secWall) { const wi = WALLS.indexOf(CONSOLE.secWall); if (wi >= 0) WALLS.splice(wi, 1); }
  if (CONSOLE.secCtl) { const ci = CONTROLS.indexOf(CONSOLE.secCtl); if (ci >= 0) CONSOLE.secCtl.p = V3(0, -99, 0); }
  // one joined U: a back desk along the window, two arms, and a corner piece at 45 degrees joining each arm to the back
  const AX = 4.2, ZB = -7.85, Z1 = ZB - 0.9, Z2 = -13.4;   // arm centre line x, back desk centre line z, where the arms start and end
  const BACK = { x: 0, z: ZB, L: 2 * (AX - 0.9), ry: Math.PI }, WEST = { x: -AX, z: (Z1 + Z2) / 2, L: Z1 - Z2, ry: Math.PI / 2 }, EAST = { x: AX, z: (Z1 + Z2) / 2, L: Z1 - Z2, ry: -Math.PI / 2 };
  const runs = {};
  for (const [k, R, riser] of [['back', BACK, false], ['west', WEST, true], ['east', EAST, true],
    ['cw', { x: -(AX - 0.45), z: ZB - 0.45, L: 1.62, ry: 3 * Math.PI / 4 }, false], ['ce', { x: AX - 0.45, z: ZB - 0.45, L: 1.62, ry: 5 * Math.PI / 4 }, false]]) {
    const g = deskRun(R.L, riser); g.position.set(R.x, UP, R.z); g.rotation.y = R.ry; scene.add(g); runs[k] = g;
  }
  block(-(AX - 0.9), AX - 0.9, ZB - 0.45, ZB + 0.45, UP + 1.13, { y0: UP });
  for (const sx of [-1, 1]) { block(Math.min(sx * (AX - 0.45), sx * (AX + 0.45)), Math.max(sx * (AX - 0.45), sx * (AX + 0.45)), Z2, Z1, UP + 1.13, { y0: UP }); block(Math.min(sx * (AX - 0.9), sx * (AX + 0.45)), Math.max(sx * (AX - 0.9), sx * (AX + 0.45)), Z1, ZB + 0.45, UP + 1.13, { y0: UP }); }
  // move the four working panels onto the desks: first note which controls belong to which panel, then move them together
  const byW = w => CONSOLE.desks.find(D => Math.abs(D.userData.W - w) < 0.01);
  // [desk, run, x along the run]. West run: +x goes north. East run: +x goes south (toward the window).
  const plan = [[byW(3.8), 'back', 0], [byW(2.6), 'west', -0.95], [byW(2.4), 'east', 1.07], [byW(2.1), 'east', -1.2]].filter(q => q[0]);
  const owned = plan.map(([D]) => {
    const S = D.userData.S; D.updateMatrixWorld(true);
    const inv = S.matrixWorld.clone().invert(), W = D.userData.W, near = l => Math.abs(l.x) < W / 2 + 0.1 && Math.abs(l.y) < 0.4 && Math.abs(l.z) < 0.6;
    return { ctl: CONTROLS.map(C => [C, C.p.clone().applyMatrix4(inv)]).filter(([C, l]) => near(l)),
      btn: [ALARM_BTN, LOCKALL_BTN].filter(b => b.lengthSq() > 0).map(b => [b, b.clone().applyMatrix4(inv)]).filter(([b, l]) => near(l)) };
  });
  plan.forEach(([D, run, x], k) => {
    const S = D.userData.S, g = runs[run], p = slopeAt(0.5);
    g.add(S); S.position.set(x, p.y + 0.012, p.z + 0.005); S.rotation.set(U_SLOPE, 0, 0); S.scale.set(1, 1, 0.9); g.updateMatrixWorld(true);
    for (const [C, l] of owned[k].ctl) { C.p = l.applyMatrix4(S.matrixWorld); C.range = Math.max(C.range, 1.4); }
    for (const [b, l] of owned[k].btn) b.copy(l.applyMatrix4(S.matrixWorld));
    D.visible = false; const wi = WALLS.indexOf(D.userData.wall); if (wi >= 0) WALLS.splice(wi, 1);
  });
  insetPanel(runs.cw, 0, 1.0); insetPanel(runs.ce, 0, 1.0);
  // stats screens (no cameras): low ones on the back desk so you still see out of the window, monitors on the side risers
  const low = (g, scr, x, w) => { const h = w / 2.1, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: scr.t })); onSlope(g, m, x, 0.52, 0.03); const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.03), M(0x15181b)); onSlope(g, b, x, 0.52, 0.012); };
  low(runs.back, statScreen('core'), -2.45, 1.15); low(runs.back, statScreen('systems'), 2.45, 1.15);
  const ry = slopeAt(1).y + 0.36, rz = -0.36;
  monitor(runs.west, statScreen('temp').t, 1.0, 0.5, -1.55, ry, rz); monitor(runs.west, statScreen('power').t, 1.0, 0.5, -0.4, ry, rz);
  if (CONSOLE.board) monitor(runs.east, CONSOLE.board.t, 2.1, 0.53, 1.07, ry, rz);
  monitor(runs.east, statScreen('fuel').t, 1.0, 0.5, -1.2, ry, rz);
  // THE camera computer: one big old monitor on the north end of the west desk, with buttons in front to change the camera
  if (SEC_FEEDS.length) {
    PROPS.cam = 0; const g = runs.west, cx = 1.25, F0 = SEC_FEEDS[0];
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.04, 0.55), M(0x2b3138)); shelf.position.set(cx, slopeAt(1).y + 0.02, -0.25); g.add(shelf);
    // the old CRT: the camera picture goes straight onto its glass (the 'monitr.001' part); a plain screen if the model is missing
    let scr = null, tagAt = { y: slopeAt(1).y + 0.25, z: 0.0, w: 0.5 };
    if (oldMon) {
      const mon = fit(oldMon, 0.95, -Math.PI / 2); mon.position.set(cx, slopeAt(1).y + 0.04, -0.2); g.add(mon); g.updateMatrixWorld(true);
      mon.traverse(o => { if (o.isMesh && o.material.name === 'monitr.001') { o.material = new THREE.MeshBasicMaterial({ map: F0.rt.texture }); scr = o; } });
      const bb = new THREE.Box3().setFromObject(mon), inv = g.matrixWorld.clone().invert(), lo = bb.min.clone().applyMatrix4(inv), hi = bb.max.clone().applyMatrix4(inv);
      tagAt = { y: Math.min(lo.y, hi.y) - 0.0, z: Math.max(lo.z, hi.z) + 0.01, w: 0.5 };
    }
    if (!scr) { scr = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.45), new THREE.MeshBasicMaterial({ map: F0.rt.texture })); scr.position.set(cx, slopeAt(1).y + 0.42, -0.05); g.add(scr); }
    PROPS.camScreen = scr;
    const lbl = document.createElement('canvas'); lbl.width = 512; lbl.height = 64; const lt = new THREE.CanvasTexture(lbl); PROPS.camLbl = { c: lbl, t: lt };
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.075), new THREE.MeshBasicMaterial({ map: lt, transparent: true })); tag.position.set(cx, slopeAt(1).y + 0.06, tagAt.z); g.add(tag);   // the camera name on the shelf edge
    drawCamLabel();
    // the buttons: PREV, NEXT, and VIEW (full screen, A / D to switch)
    const bplate = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.3), new THREE.MeshBasicMaterial({ map: canvasTex(512, 170, (c, W, H) => { c.fillStyle = '#23272c'; c.fillRect(0, 0, W, H); c.fillStyle = '#5fd8ff'; c.font = 'bold 30px monospace'; c.textAlign = 'center'; c.fillText('CAMERAS', W / 2, 36); c.fillStyle = '#c9d1d9'; c.font = 'bold 26px monospace'; c.fillText('◀ PREV', W * 0.2, 150); c.fillText('VIEW', W * 0.5, 150); c.fillText('NEXT ▶', W * 0.8, 150); }) }));
    onSlope(g, bplate, cx, 0.3, 0.006);
    [[-0.3, 0x3a8ad0, -1], [0, 0xd0a030, 0], [0.3, 0x3a8ad0, 1]].forEach(([dx, col, d]) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.035, 18), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.3 }));
      const p = slopeAt(0.33); b.position.set(cx + dx, p.y + 0.02, p.z); b.rotation.x = U_SLOPE; g.add(b); g.updateMatrixWorld(true);
      const wp = b.getWorldPosition(V3());
      addControl(wp, () => d ? '📹 ' + (d < 0 ? '◀ previous' : 'next ▶') + ' camera<br><span class="k">E</span> CAM ' + (PROPS.cam + 1) + ' · ' + SEC_FEEDS[PROPS.cam].name : '📹 CAM ' + (PROPS.cam + 1) + ' · ' + SEC_FEEDS[PROPS.cam].name + '<br><span class="k">E</span> look through it full screen (A / D to switch)',
        () => { if (d) { PROPS.cam = (PROPS.cam + d + SEC_FEEDS.length) % SEC_FEEDS.length; PROPS.camScreen.material.map = SEC_FEEDS[PROPS.cam].rt.texture; drawCamLabel(); noise(0.08, 0.1, 3000); tone('square', 1200, 1200, 0.03, 0.04); } else { CAMVIEW.on = true; CAMVIEW.i = PROPS.cam; toast('📹 A / D: switch camera · E: leave', 2.5); } }, 1.4, true);
    });
  }
  for (const [x, z, r] of [[0, ZB - 1.15, Math.PI], [-(AX - 1.15), (Z1 + Z2) / 2 + 0.6, -Math.PI / 2], [AX - 1.15, (Z1 + Z2) / 2, Math.PI / 2]]) { const ch = makeChair(0, 0); ch.position.set(x, UP, z); ch.rotation.y = r; scene.add(ch); }
  sign('REACTOR CONTROL ROOM', '#1f3462', '#fff', 0, UP + 3.35, CTRL_N + 0.15, 0, 3.0, 0.4);
  for (let i = n0; i < scene.children.length; i++) scene.children[i].userData.keep = true;
}
function drawCamLabel() {
  const L = PROPS.camLbl; if (!L) return; const c = L.c.getContext('2d');
  c.clearRect(0, 0, 512, 64); c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(0, 0, 512, 64);
  c.fillStyle = '#e8f0e0'; c.font = 'bold 34px monospace'; c.fillText('CAM ' + (PROPS.cam + 1) + ' ' + SEC_FEEDS[PROPS.cam].name, 14, 44);
  c.fillStyle = Math.floor(performance.now() / 600) % 2 ? '#ff3a30' : '#601010'; c.beginPath(); c.arc(480, 32, 12, 0, 7); c.fill();
  L.t.needsUpdate = true;
}

// ---------- stats screens: little canvases redrawn a few times a second ----------
const STATS = { list: [], hist: { temp: [], power: [], demand: [] }, t: 0, sample: 0 };
function statScreen(kind) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  const S = { kind, c, t }; STATS.list.push(S); drawStat(S); return S;
}
function graph(c, arr, max, col, x, y, w, h) {
  if (arr.length < 2) return; c.strokeStyle = col; c.lineWidth = 3; c.beginPath();
  arr.forEach((v, i) => { const px = x + i / 119 * w, py = y + h - clamp(v / max, 0, 1) * h; i ? c.lineTo(px, py) : c.moveTo(px, py); }); c.stroke();
}
function drawStat(S) {
  const c = S.c.getContext('2d'), H = STATS.hist; c.fillStyle = '#04121a'; c.fillRect(0, 0, 512, 256); c.textAlign = 'left';
  const title = t => { c.fillStyle = '#5fd8ff'; c.font = 'bold 26px monospace'; c.fillText(t, 14, 32); };
  const row = (k, v, y, col) => { c.font = 'bold 24px monospace'; c.fillStyle = '#9fb3c0'; c.fillText(k, 14, y); c.fillStyle = col || '#e8eef2'; c.textAlign = 'right'; c.fillText(v, 498, y); c.textAlign = 'left'; };
  if (S.kind === 'core') {   // the LOADING PLAN: which holes take control rods this game, and what is in each hole now
    title('LOADING PLAN');
    const blink = Math.sin(performance.now() / 220) > 0;
    for (let i = 0; i < GRID * GRID; i++) {
      const x = 196 + (i % GRID) * 76, y = 8 + Math.floor(i / GRID) * 61, v = RX.core[i], C = PLAN[i] === 'C', sp = v === 1 && RX.burn[i] >= 1, wrong = v && v !== (C ? 2 : 1);
      c.fillStyle = C ? '#5a1410' : '#0f3a1e'; c.fillRect(x, y, 70, 56);
      c.strokeStyle = wrong && blink ? '#ffffff' : C ? '#ff4a3a' : '#3fd060'; c.lineWidth = wrong ? 5 : 2; c.strokeRect(x + 1.5, y + 1.5, 67, 53);
      c.textAlign = 'center'; c.fillStyle = C ? '#ffb0a8' : '#9fe0b0'; c.font = 'bold 13px monospace'; c.fillText(slotName(i), x + 35, y + 16);
      c.font = 'bold 18px monospace'; c.fillStyle = C ? '#ff6a5a' : '#5fd85a'; c.fillText(C ? 'CTRL' : 'FUEL', x + 35, y + 36);
      c.font = 'bold 12px monospace'; c.fillStyle = wrong ? '#ffffff' : '#c9d1d9'; c.fillText(!v ? 'empty' : v === 2 ? 'ctrl in' : sp ? 'SPENT' : 'fuel ' + Math.round((1 - RX.burn[i]) * 100) + '%', x + 35, y + 51);
      c.textAlign = 'left';
    }
    c.font = 'bold 15px monospace'; c.fillStyle = '#ff6a5a'; c.fillText('RED = CONTROL', 14, 70); c.fillText('ROD GOES HERE', 14, 90);
    c.fillStyle = '#5fd85a'; c.fillText('GREEN = FUEL', 14, 122);
    c.fillStyle = '#9fb3c0'; c.font = '13px monospace'; c.fillText('A-D west to east', 14, 158); c.fillText('1-4 north to south', 14, 176);
    const wr = wrongCount(); c.font = 'bold 15px monospace'; c.fillStyle = wr ? '#ff7a50' : '#5fd85a'; c.fillText(wr ? wr + ' IN WRONG HOLE' : 'LAYOUT OK', 14, 214);
  } else if (S.kind === 'temp') {
    title('CORE TEMP °C'); c.font = 'bold 40px monospace'; c.fillStyle = RX.temp < 550 ? '#5fd85a' : RX.temp < 650 ? '#ffd23f' : '#ff3a30'; c.textAlign = 'right'; c.fillText(Math.round(RX.temp) + '', 498, 40); c.textAlign = 'left';
    const gy = 60, gh = 180; c.fillStyle = '#0b1e28'; c.fillRect(14, gy, 484, gh);
    for (const [v, col] of [[550, '#ffd23f'], [650, '#ff7a30'], [800, '#ff3a30']]) { const y = gy + gh - v / 900 * gh; c.strokeStyle = col; c.lineWidth = 1; c.setLineDash([6, 6]); c.beginPath(); c.moveTo(14, y); c.lineTo(498, y); c.stroke(); c.setLineDash([]); c.fillStyle = col; c.font = '14px monospace'; c.fillText(v, 18, y - 3); }
    graph(c, H.temp, 900, '#ff9a40', 14, gy, 484, gh);
  } else if (S.kind === 'power') {
    title('POWER MW'); c.font = 'bold 22px monospace'; c.fillStyle = '#5fd85a'; c.fillText('OUT ' + Math.round(RX.power), 230, 32); c.fillStyle = '#c9d1d9'; c.fillText('NEED ' + Math.round(RX.demand), 370, 32);
    const gy = 50, gh = 190; c.fillStyle = '#0b1e28'; c.fillRect(14, gy, 484, gh);
    graph(c, H.demand, 800, '#c9d1d9', 14, gy, 484, gh); graph(c, H.power, 800, '#5fd85a', 14, gy, 484, gh);
  } else if (S.kind === 'systems') {
    title('SYSTEMS');
    row('PUMP 1', !RX.pumpsOk[0] ? 'JAMMED' : pumpRunning(0) ? 'RUNNING' : 'OFF', 72, pumpRunning(0) ? '#5fd85a' : '#ff5a4a');
    row('PUMP 2', !RX.pumpsOk[1] ? 'JAMMED' : pumpRunning(1) ? 'RUNNING' : 'OFF', 104, pumpRunning(1) ? '#5fd85a' : '#ff5a4a');
    row('TURBINE', !RX.breaker ? 'TRIPPED' : RX.turbine ? 'ONLINE' : 'OFF', 136, RX.turbine && RX.breaker ? '#5fd85a' : '#ff5a4a');
    row('STEAM', RX.leak ? 'LEAKING' : 'OK', 168, RX.leak ? '#ff7a50' : '#5fd85a');
    row('COOLANT', RX.inj > 0 ? 'INJECTING' : RX.injCool > 0 ? 'RECHARGING' : 'READY', 200, RX.injCool > 0 ? '#ffd23f' : '#5fd85a');
    row('SCRAM', RX.scram > 0 ? Math.ceil(RX.scram) + 's' : 'READY', 232, RX.scram > 0 ? '#ff3a30' : '#5fd85a');
  } else if (S.kind === 'fuel') {
    title('FUEL & RODS');
    const fuel = RX.core.filter(v => v === 1).length, ctrl = RX.core.filter(v => v === 2).length, sp = spentCount(), wr = wrongCount();
    const left = fuel ? RX.core.reduce((a, v, i) => a + (v === 1 ? 1 - Math.min(1, RX.burn[i]) : 0), 0) / fuel : 0;
    row('FUEL RODS', fuel + ' / 12', 72, fuel ? '#5fd85a' : '#ff5a4a'); row('CONTROL RODS', ctrl + ' / 4', 104, ctrl ? '#5fd85a' : '#ff5a4a');
    row('FUEL LEFT', fuel ? Math.round(left * 100) + '%' : '-', 136); row('SPENT', sp + '', 168, sp ? '#ffb040' : '#5fd85a');
    row('WRONG SLOT', wr + '', 200, wr ? '#ff7a50' : '#5fd85a'); row('BANK', '$' + FAC.money, 232, FAC.money < 0 ? '#ff5a4a' : '#5fd85a');
  }
  S.t.needsUpdate = true;
}
function animStats(dt) {
  STATS.sample -= dt;
  if (STATS.sample <= 0) { STATS.sample = 1; const H = STATS.hist; H.temp.push(RX.temp); H.power.push(RX.power); H.demand.push(RX.demand); for (const k in H) if (H[k].length > 120) H[k].shift(); }
  STATS.t -= dt; if (STATS.t > 0) return; STATS.t = 0.3;
  if (typeof local !== 'undefined' && !inRoom('CONTROL ROOM', local.pos.x, local.pos.z)) return;
  for (const S of STATS.list) drawStat(S);
  drawCamLabel();
}

// ---------- fitted doors ----------
// Every doorway gets a steel frame (two jambs and a header through the wall) and leaves that fill the opening edge to edge:
// a painted steel slab with pressed panels, a wire-glass window, a brushed kick plate, three hinges and a lever handle on both
// faces. The heavy reactor hall door is thicker, with hazard stripes. The leaves still swing on the game's hinges.
const DOOR_FR = 0.07, DOOR_H = 2.8;
const WIRE_TEX = canvasTex(128, 128, (c, W, H) => { c.fillStyle = 'rgba(180,205,220,0.35)'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(40,45,50,0.7)'; c.lineWidth = 2; for (let k = 0; k <= W; k += 16) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k, H); c.moveTo(0, k); c.lineTo(W, k); c.stroke(); } });
function doorLeaf(lw, lh, side, heavy, label) {
  const g = new THREE.Group(), th = heavy ? 0.09 : 0.055, sx = -side;   // the leaf runs from the hinge (x 0) to x = sx * lw
  const paint = new THREE.MeshStandardMaterial({ color: heavy ? 0x59606a : 0x3d5a73, metalness: 0.45, roughness: 0.5 });
  const press = new THREE.MeshStandardMaterial({ color: heavy ? 0x4c535c : 0x355068, metalness: 0.45, roughness: 0.55 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc8ced3, metalness: 0.85, roughness: 0.3 }), dark = M(0x1c1f23);
  const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  const cx = sx * lw / 2, ww = Math.min(0.34, lw * 0.38), wh = lh * 0.3, wy = lh * 0.17, wx = cx + sx * (lw / 2 - ww / 2 - 0.16) * (label === 'single' ? 0 : 1) * 0;
  // the slab, built round the window hole
  const yb = wy - wh / 2, yt = wy + wh / 2, xa = wx - ww / 2, xb = wx + ww / 2, x0 = Math.min(0, sx * lw), x1 = Math.max(0, sx * lw);
  box(x1 - x0, yb + lh / 2, th, (x0 + x1) / 2, (-lh / 2 + yb) / 2, 0, paint);
  box(x1 - x0, lh / 2 - yt, th, (x0 + x1) / 2, (yt + lh / 2) / 2, 0, paint);
  box(xa - x0, wh, th, (x0 + xa) / 2, wy, 0, paint); box(x1 - xb, wh, th, (xb + x1) / 2, wy, 0, paint);
  for (const z of [-1, 1]) {
    const zz = z * (th / 2 + 0.006);
    // the window: wire glass in a black rubber frame
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: WIRE_TEX, transparent: true, side: THREE.DoubleSide, depthWrite: false })); gl.position.set(wx, wy, 0); g.add(gl);
    for (const [fx, fy, fw, fh] of [[wx, yt, ww + 0.05, 0.025], [wx, yb, ww + 0.05, 0.025], [xa, wy, 0.025, wh], [xb, wy, 0.025, wh]]) box(fw, fh, 0.012, fx, fy, zz, dark);
    // a pressed panel below the window, a brushed kick plate, and (heavy door) a hazard band
    box(lw - 0.2, lh * 0.3, 0.01, cx, -lh * 0.17, zz, press);
    box(lw - 0.02, 0.26, 0.008, cx, -lh / 2 + 0.14, zz, steel);
    if (heavy) {
      const hz = new THREE.Mesh(new THREE.PlaneGeometry(lw - 0.02, 0.22), new THREE.MeshLambertMaterial({ map: hazardTex })); hz.position.set(cx, lh / 2 - 0.25, zz + z * 0.002); if (z < 0) hz.rotation.y = Math.PI; g.add(hz);
    }
    // the lever handle by the opening edge
    const hx = sx * (lw - 0.1), hy = -0.32;
    box(0.05, 0.2, 0.012, hx, hy, zz, steel);
    const lever = box(0.16, 0.025, 0.025, hx - sx * 0.07, hy + 0.04, zz + z * 0.04, steel);
    box(0.02, 0.02, 0.04, hx, hy + 0.04, zz + z * 0.02, steel);
  }
  for (const y of [-lh / 2 + 0.3, 0, lh / 2 - 0.3]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 8), steel); h.position.set(sx * 0.01, y, 0); g.add(h); }
  return g;
}
function buildFittedDoors() {
  for (const D of DOORS) {
    if (!D.leaves || !D.leaves.length) continue;
    const w = D.b - D.a, holder = D.leaves[0].hinge.parent, heavy = !!D.heavy;
    // the frame: jambs and a header, as deep as the wall, in its own group lined up with the doorway
    const F = new THREE.Group(); F.position.set(D.home.x, D.y, D.home.z); F.rotation.y = holder.rotation.y; scene.add(F);
    const fm = new THREE.MeshStandardMaterial({ color: heavy ? 0xe8c22a : 0x6d757d, metalness: 0.6, roughness: 0.4 }), dep = 0.3;
    for (const sg of [-1, 1]) { const j = new THREE.Mesh(new THREE.BoxGeometry(DOOR_FR, DOOR_H, dep), fm); j.position.set(sg * (w / 2 - DOOR_FR / 2), DOOR_H / 2, 0); F.add(j); }
    const hd = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, dep), fm); hd.position.set(0, DOOR_H - 0.035, 0); F.add(hd);
    if (heavy) { const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.22), new THREE.MeshBasicMaterial({ map: labelTex('☢ REACTOR HALL', '#b71c1c', '#fff', 512, 64, 'bold 40px Arial') })); sg.position.set(0, DOOR_H + 0.2, dep / 2 + 0.01); F.add(sg); const s2 = sg.clone(); s2.position.z = -dep / 2 - 0.01; s2.rotation.y = Math.PI; F.add(s2); }
    // the leaves: fill the opening between the jambs, from just above the floor to just under the header
    const inner = w - 2 * DOOR_FR, lh = DOOR_H - 0.07 - 0.03, lw = D.single ? inner - 0.012 : inner / 2 - 0.008;
    for (const L of D.leaves) {
      L.hinge.children.forEach(c => { c.visible = false; });
      L.hinge.position.x = L.side * (inner / 2 - 0.004);
      const leaf = doorLeaf(lw, lh, L.side, heavy, D.single ? 'single' : 'double');
      leaf.position.y = (0.03 + lh / 2) - 1.39;   // the hinge sits 1.39 m up
      L.hinge.add(leaf);
    }
  }
}

// ---------- the spawn room TV: an old green-screen monitor (phosphor green, glow, scan lines, dark curved edges). A title bar
// across the top; MONEY on the left half (big number, this shift, a bar through the shift); PLANT on the right half as a
// list of live readings with dotted leaders; a status line at the bottom ----------
function drawTV() {
  const T = PROPS.tv, c = T.cv.getContext('2d'), W = T.cv.width, H = T.cv.height, now = performance.now(), blink = Math.floor(now / 450) % 2;
  if (FAC.shift !== T.shift) { T.shift = FAC.shift; T.start = FAC.money; }
  const HI = '#d4ffd9', MID = '#5dff7e', LO = '#2fa24f', DIM = '#0f4a22';
  c.fillStyle = '#021507'; c.fillRect(0, 0, W, H);
  c.shadowColor = '#3aff6a'; c.shadowBlur = 5;
  const txt = (t, x, y, col, size, align = 'left') => { c.font = 'bold ' + size + 'px monospace'; c.fillStyle = col; c.textAlign = align; c.fillText(t, x, y); };
  const M = 44, mid = W * 0.5;
  // title bar (inverted: dark text on green)
  c.fillStyle = LO; c.fillRect(M - 14, 22, W - 2 * M + 28, 58);
  c.shadowBlur = 0; txt(BARE_MAP ? (ROD_ONLY ? 'SECTOR 7 STEEL CO.' : 'SECTOR 7 HOOP CO.') : 'SECTOR 7 POWER', M, 66, '#021507', 40); txt('SHIFT ' + FAC.shift, W - M, 66, '#021507', 40, 'right'); c.shadowBlur = 5;
  // the money, left half
  const earned = FAC.money - T.start, f = clamp((FAC.clock - 8 * 60) / (9 * 60), 0, 1);
  txt('MONEY', M, 132, MID, 38);
  txt('$' + FAC.money, M, 236, FAC.money < 0 && blink ? DIM : HI, 104);
  txt((earned < 0 ? '-$' : '+$') + Math.abs(earned) + ' TODAY', M, 290, MID, 38);
  txt(Math.round(f * 100) + '%', mid - M, 290, LO, 38, 'right');
  c.strokeStyle = MID; c.lineWidth = 3; c.strokeRect(M, 354, mid - 2 * M, 28); c.fillStyle = MID; c.fillRect(M + 5, 359, (mid - 2 * M - 10) * f, 18);
  // a divider
  c.fillStyle = DIM; for (let y = 108; y < 400; y += 16) c.fillRect(mid - 1, y, 3, 9);
  // the plant, right half: label ..... value
  const hoops = BALL.held || performance.now() - SHOTS.seen < 30000;   // shooting: the right half shows your basketball stats instead
  txt(hoops ? 'HOOPS' : BARE_MAP ? 'FACTORY' : 'PLANT', mid + M, 132, MID, 38);
  const rows = hoops ? [
    ['MADE', SHOTS.made + '/' + SHOTS.shots, false],
    ['PERCENT', SHOTS.shots ? Math.round(SHOTS.made / SHOTS.shots * 100) + '%' : '--', false],
    ['STREAK', SHOTS.streak + ' (BEST ' + SHOTS.best + ')', SHOTS.streak > 2],
    ['LAST', SHOTS.shots ? (SHOTS.t >= 0 ? 'IN AIR' : SHOTS.last) + ' ' + SHOTS.dist.toFixed(1) + 'M' : '--', false],
    ['SPEED', SHOTS.shots ? SHOTS.speed.toFixed(1) + ' M/S' : '--', false]] :  BARE_MAP && ROD_ONLY ? [
    ['DELIVERED', FX.shipped + '/' + FX.quota, false],
    ['ON THE WAY', [...FX.parts.values()].filter(p => p.k === 'pole').length + ' RODS', false],
    ['SCRAPPED', FX.broke + '', FX.broke > 0],
    ['EARNED', '$' + FX.earned, false]] : BARE_MAP ? [
    ['SHIPPED', FX.shipped + '/' + FX.quota, false],
    ['NEXT BASE', FX.orders[0] ? Math.round(FX.orders[0].fill * 100) + '%' : '--', false],
    ['OVEN', FX.power.oven ? (FX.oven.id ? Math.round(FX.oven.heat * 100) + '%' : 'ON') : 'OFF', FX.oven.heat > 0.85],
    ['BROKEN', FX.broke + '', FX.broke > 0],
    ['EARNED', '$' + FX.earned, false]] : [
    ['REACTOR', ALARM.on ? 'TRIP' : RX.fuel ? RX.fuel + ' RODS' : 'EMPTY', ALARM.on],
    ['TEMP', Math.round(RX.temp) + 'C', RX.temp > 550],
    ['OUTPUT', Math.round(RX.power) + ' MW', false],
    ['DEMAND', Math.round(RX.demand) + ' MW', false],
    ['ALARM', ALARM.on ? 'ON' : 'OFF', ALARM.on]];
  rows.forEach(([l, v, warn], k) => {
    const y = 186 + k * 48; txt(l, mid + M, y, MID, 36);
    c.font = 'bold 36px monospace'; const lw = c.measureText(l).width, vw = c.measureText(v).width; c.fillStyle = DIM; for (let x = mid + M + lw + 12; x < W - M - vw - 12; x += 14) c.fillRect(x, y - 6, 5, 5);
    txt(v, W - M, y, warn && blink ? DIM : HI, 36, 'right');
  });
  // the status line
  c.fillStyle = DIM; c.fillRect(M - 14, 418, W - 2 * M + 28, 3);
  txt(ALARM.on ? (blink ? '!! EVACUATE !!' : '') : '> ALL SYSTEMS OK' + (blink ? '_' : ''), W / 2, 484, ALARM.on ? HI : MID, 44, 'center');
  c.shadowBlur = 0;
  for (let y = 0; y < H; y += 4) { c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(0, y, W, 2); }   // scan lines
  const roll = (now / 9) % (H + 120) - 60, g = c.createLinearGradient(0, roll - 60, 0, roll + 60); g.addColorStop(0, 'rgba(80,255,120,0)'); g.addColorStop(0.5, 'rgba(80,255,120,0.06)'); g.addColorStop(1, 'rgba(80,255,120,0)'); c.fillStyle = g; c.fillRect(0, roll - 60, W, 120);
  const v = c.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.62); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.7)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
  T.tex.needsUpdate = true;
}

// ---------- the whiteboard: look at it and hold the left mouse button to write, the right button to rub out, E wipes it clean ----------
const BOARD = { pl: null, cv: null, tex: null, down: 0, last: null, pen: null, ray: new THREE.Raycaster() };
renderer.domElement.addEventListener('mousedown', e => { if (e.button === 0) BOARD.down = 1; else if (e.button === 2) BOARD.down = 2; });
addEventListener('mouseup', () => { BOARD.down = 0; BOARD.last = null; });
function boardMarker() {   // a blue whiteboard marker: white barrel, blue cap end and tip, tip at its origin pointing down -y
  if (PROPS.markerModel) {   // your marker: its tip points up in the file, so flip it: tip at the origin, pointing down -y
    const caps = []; PROPS.markerModel.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingBox(); if (o.geometry.boundingBox.max.x > 0.85) caps.push(o); } }); caps.forEach(o => o.parent.remove(o));   // no cap: it's the widest part
    const f = new THREE.Group(); f.add(PROPS.markerModel); PROPS.markerModel.rotation.x = Math.PI;
    const g = fit(f, MARKER_LEN); g.visible = false; scene.add(g); return g;
  }
  const g = new THREE.Group(), body = new THREE.MeshPhongMaterial({ color: 0xf2f2ee, shininess: 60 }), blue = new THREE.MeshPhongMaterial({ color: 0x1b3aa8, shininess: 40 });
  const add = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; g.add(o); };
  add(new THREE.ConeGeometry(0.006, 0.018, 10).rotateX(Math.PI), blue, 0.009);   // point down, onto the board add(new THREE.CylinderGeometry(0.009, 0.006, 0.012, 12), blue, 0.024);
  add(new THREE.CylinderGeometry(0.011, 0.011, 0.11, 14), body, 0.085); add(new THREE.CylinderGeometry(0.0115, 0.0115, 0.035, 14), blue, 0.155);
  g.scale.setScalar(1.6); g.visible = false; scene.add(g); return g;
}
function boardEraser() {   // your eraser: it sits tilted in its file, so find its real long / wide / thin directions from its shape, lay it flat
  const e = PROPS.eraserModel; e.updateMatrixWorld(true);
  const pts = []; e.traverse(o => { if (o.isMesh) { const a = o.geometry.attributes.position; for (let k = 0; k < a.count; k += 3) pts.push(V3(a.getX(k), a.getY(k), a.getZ(k)).applyMatrix4(o.matrixWorld)); } });
  const ext = d => { let lo = 1e9, hi = -1e9; for (const q of pts) { const v = q.dot(d); if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; };
  let T = V3(0, 1, 0), tb = 1e9;   // thin: the direction it measures least across (tried all round a half sphere)
  for (let a = 0; a < 90; a++) for (let b = 0; b < 45; b++) { const th = a / 90 * Math.PI * 2, ph = b / 45 * Math.PI / 2, d = V3(Math.cos(th) * Math.sin(ph), Math.cos(ph), Math.sin(th) * Math.sin(ph)), e2 = ext(d); if (e2 < tb) { tb = e2; T = d; } }
  const u = Math.abs(T.y) < 0.9 ? V3(0, 1, 0).cross(T).normalize() : V3(1, 0, 0).cross(T).normalize(), v = T.clone().cross(u);
  let L = u, W = v, best = 1e18;   // then turn it round its thin axis to the tightest box: long and wide
  for (let a = 0; a < 180; a++) { const th = a / 180 * Math.PI, l = u.clone().multiplyScalar(Math.cos(th)).addScaledVector(v, Math.sin(th)), w = T.clone().cross(l), A = ext(l) * ext(w); if (A < best) { best = A; L = ext(l) >= ext(w) ? l : w; W = T.clone().cross(L); } }
  W = T.clone().cross(L).negate();   // keep it right-handed: L x T = W
  const rot = new THREE.Matrix4().makeBasis(L, T, W).invert();   // model -> long along x, thin along y, wide along z
  if (ERASER_FLIP) rot.premultiply(new THREE.Matrix4().makeRotationX(Math.PI));
  const f = new THREE.Group(); f.add(e); e.quaternion.setFromRotationMatrix(rot.multiply(new THREE.Matrix4().extractRotation(e.matrix)));
  let g = fit(f, 1); const len = new THREE.Box3().setFromObject(g).getSize(V3()).x; g = fit(f, ERASER_LEN / len);   // ERASER_LEN long
  g.visible = false; scene.add(g); return g;   // felt face at the bottom (y = 0), facing down -y
}
function animBoard() {
  if (BOARD.pl && !BOARD.pen) BOARD.pen = boardMarker();
  if (BOARD.pl && !BOARD.rub && PROPS.eraserModel) BOARD.rub = boardEraser();
  const pen = BOARD.pen; if (pen) pen.visible = false; if (BOARD.rub) BOARD.rub.visible = false;
  if (!BOARD.pl || !locked() || local.hold || ROD.hand || BALL.held) { BOARD.last = null; return; }
  BOARD.ray.setFromCamera({ x: 0, y: 0 }, camera); BOARD.ray.far = 3.2;
  const hit = BOARD.ray.intersectObject(BOARD.pl)[0]; if (!hit || !hit.uv) { BOARD.last = null; return; }
  // the pen: its tip on the spot you aim at (just off the board unless you are pressing), leaning back towards you
  const n = BOARD.n, toCam = camera.position.clone().sub(hit.point).normalize();
  const up = n.clone().multiplyScalar(0.8).add(toCam.multiplyScalar(0.5)).add(V3(0, 0.35, 0)).normalize();
  pen.position.copy(hit.point).addScaledVector(n, BOARD.down ? 0.002 : 0.025); pen.quaternion.setFromUnitVectors(V3(0, 1, 0), up); pen.visible = true;
  let rubAt = null;
  if (BOARD.down === 2 && BOARD.rub) {   // rubbing out: the eraser flat on the board, long side level, held still
    pen.visible = false; const R = BOARD.rub, U = R.userData;
    if (!U.size) { R.quaternion.identity(); R.updateMatrixWorld(true); U.size = new THREE.Box3().setFromObject(R).getSize(V3()); }
    U.t = (U.t || 0) + 1 / 60; const t = BOARD.t, wig = 0;   // t: along the board (wig: no scrubbing motion)
    const q = U.size.x >= U.size.z ? new THREE.Matrix4().makeBasis(t, n, V3(0, -1, 0)) : new THREE.Matrix4().makeBasis(V3(0, 1, 0), n, t);
    R.quaternion.setFromRotationMatrix(q); R.position.copy(hit.point).addScaledVector(n, 0.004).addScaledVector(t, wig); R.visible = true;
    rubAt = { wig, L: Math.max(U.size.x, U.size.z), W: Math.min(U.size.x, U.size.z) };
  }
  if (BOARD.down !== 2) BOARD.rubLast = null;
  if (!BOARD.down) { BOARD.last = null; return; }
  const c = BOARD.cv.getContext('2d'), p = [hit.uv.x * BOARD.cv.width, (1 - hit.uv.y) * BOARD.cv.height];
  if (BOARD.down === 2) {   // wipe where the felt is, sweeping from where it was: each pass only fades the ink a bit, like a real eraser
    const pxX = BOARD.cv.width / 2.78, pxY = BOARD.cv.height / 1.63, r = rubAt || { wig: 0, L: 0.14, W: 0.05 };
    const w = r.L * pxX * 0.95, h = r.W * pxY * 0.95, cx = p[0] + r.wig * pxX, last = BOARD.rubLast || [cx, p[1]];   // the board's +z is the canvas's +x
    wbDo({ k: 'rub', a: last.map(Math.round), b: [Math.round(cx), Math.round(p[1])], w: Math.round(w), h: Math.round(h) }); BOARD.rubLast = [cx, p[1]];
  }
  else { const a = BOARD.last || p; wbDo({ k: 'pen', a: a.map(v => +v.toFixed(1)), b: p.map(v => +v.toFixed(1)) }); BOARD.last = p; }
}
function wbApply(o) {   // one mark on the whiteboard: a pen stroke, a rub of the eraser, or a wipe
  if (!BOARD.cv) return; const c = BOARD.cv.getContext('2d');
  if (o.k === 'clear') c.clearRect(0, 0, BOARD.cv.width, BOARD.cv.height);
  else if (o.k === 'rub') {
    c.globalCompositeOperation = 'destination-out'; c.globalAlpha = 0.3; c.fillStyle = '#000';
    for (let k = 0; k <= 4; k++) { const x = o.a[0] + (o.b[0] - o.a[0]) * k / 4, y = o.a[1] + (o.b[1] - o.a[1]) * k / 4; c.fillRect(x - o.w / 2, y - o.h / 2, o.w, o.h); }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  } else { c.strokeStyle = '#111111'; c.lineWidth = 7; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(o.a[0], o.a[1]); c.lineTo(o.b[0] + 0.01, o.b[1]); c.stroke(); }
  BOARD.tex.needsUpdate = true;
}
function wbDo(o) { wbApply(o); if (net.on) netSend({ type: 'wb', o }); }
function wbSnap() { return BOARD.cv ? BOARD.cv.toDataURL('image/png') : ''; }   // the whole board, for someone joining
function wbLoad(url) { if (!url || !BOARD.cv) return; const im = new Image(); im.onload = () => { const c = BOARD.cv.getContext('2d'); c.clearRect(0, 0, BOARD.cv.width, BOARD.cv.height); c.drawImage(im, 0, 0); BOARD.tex.needsUpdate = true; }; im.src = url; }

// ---------- posters: drawn on a canvas, in the style of old plant safety posters (flat colours, big words), then aged ----------
// the poster: words only, old print style, then worn
function hoopPoster(kind) {
  return canvasTex(512, 720, (c, W, H) => {
    const worn = kind;
    c.fillStyle = '#1c1a2e'; c.fillRect(0, 0, W, H);
    c.textAlign = 'center'; c.font = '150px Impact, Arial Black, sans-serif';
    c.fillStyle = '#e8661e'; c.fillText('PRACTICE', W / 2, 270, W - 50);
    c.fillStyle = '#f1e6cc'; c.fillText('MAKES', W / 2, 430, W - 50); c.fillText('PERFECT', W / 2, 590, W - 50);
    // worn: faded and yellowed, grubby edges, fold creases, a torn corner or two, and tape
    let seed = [...worn].reduce((h, ch) => h * 31 + ch.charCodeAt(0), 7) % 9973; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    c.fillStyle = 'rgba(235,215,160,0.22)'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 2500; i++) { c.fillStyle = 'rgba(60,45,20,' + (rnd() * 0.08) + ')'; c.fillRect(rnd() * W, rnd() * H, 2, 2); }
    const edge = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.72); edge.addColorStop(0, 'rgba(90,70,30,0)'); edge.addColorStop(1, 'rgba(90,70,30,0.35)'); c.fillStyle = edge; c.fillRect(0, 0, W, H);
    for (const [x0, y0, x1, y1] of [[0, H / 2 + (rnd() - 0.5) * 40, W, H / 2 + (rnd() - 0.5) * 40], [W / 2 + (rnd() - 0.5) * 30, 0, W / 2 + (rnd() - 0.5) * 30, H]]) {
      c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      c.strokeStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.moveTo(x0 + 3, y0 + 3); c.lineTo(x1 + 3, y1 + 3); c.stroke(); }
    for (let i = 0; i < 2; i++) { const g = c.createRadialGradient(rnd() * W, rnd() * H, 5, rnd() * W, rnd() * H, 90); g.addColorStop(0, 'rgba(120,85,30,0.18)'); g.addColorStop(1, 'rgba(120,85,30,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }   // water stains
    const corners = [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]], torn = Math.floor(rnd() * 4);
    c.globalCompositeOperation = 'destination-out'; { const [cx, cy, sx, sy] = corners[torn], a = 40 + rnd() * 50;   // a torn-off corner, ragged
      c.beginPath(); c.moveTo(cx, cy); for (let k = 0; k <= 8; k++) { const t = k / 8; c.lineTo(cx + sx * a * (1 - t) + sx * rnd() * 8, cy + sy * a * t + sy * rnd() * 8); } c.closePath(); c.fill(); }
    c.globalCompositeOperation = 'source-over';
    corners.forEach(([cx, cy, sx, sy], k) => { if (k === torn || rnd() < 0.3) return; c.save(); c.translate(cx + sx * 26, cy + sy * 22); c.rotate(sx * sy * 0.7 + (rnd() - 0.5) * 0.4); c.fillStyle = 'rgba(230,220,180,0.75)'; c.fillRect(-34, -11, 68, 22); c.restore(); });   // tape
  });
}
function posterTex(kind) {
  return canvasTex(360, 500, (c, W, H) => {
    const trefoil = (cx, cy, r, bg, fg) => { c.fillStyle = bg; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill(); c.fillStyle = fg;
      for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / 3; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, r * 0.85, a - 0.52, a + 0.52); c.fill(); }
      c.fillStyle = bg; c.beginPath(); c.arc(cx, cy, r * 0.22, 0, 7); c.fill(); c.fillStyle = fg; c.beginPath(); c.arc(cx, cy, r * 0.15, 0, 7); c.fill(); };
    const words = (lines, y, size, col, gap = size * 1.1) => { c.fillStyle = col; c.font = 'bold ' + size + 'px Arial Black, Arial'; c.textAlign = 'center'; lines.forEach((t, i) => c.fillText(t, W / 2, y + i * gap)); };
    if (kind === 'badge') { c.fillStyle = '#e9b81c'; c.fillRect(0, 0, W, H); trefoil(W / 2, 150, 95, '#e9b81c', '#161616'); words(['WEAR YOUR', 'BADGE'], 310, 46, '#161616'); words(['NO BADGE · NO ENTRY'], 430, 22, '#5a3a00'); }
    if (kind === 'care') { c.fillStyle = '#1d4e8f'; c.fillRect(0, 0, W, H); c.fillStyle = '#f2ead6'; c.fillRect(30, 30, W - 60, 200);
      c.fillStyle = '#c0281c'; c.beginPath(); c.moveTo(W / 2, 60); c.lineTo(W / 2 + 70, 200); c.lineTo(W / 2 - 70, 200); c.fill(); words(['!'], 185, 90, '#f2ead6');
      words(['HANDLE', 'WITH CARE'], 300, 50, '#f2ead6'); words(['every rod. every drum. every time.'], 440, 17, '#b8cdea'); }
    if (kind === 'atom') { c.fillStyle = '#f0e6cc'; c.fillRect(0, 0, W, H); c.strokeStyle = '#1d6b5a'; c.lineWidth = 7;
      for (let k = 0; k < 3; k++) { c.save(); c.translate(W / 2, 170); c.rotate(k * Math.PI / 3); c.beginPath(); c.ellipse(0, 0, 120, 42, 0, 0, 7); c.stroke(); c.restore(); }
      c.fillStyle = '#c0281c'; c.beginPath(); c.arc(W / 2, 170, 24, 0, 7); c.fill(); words(['THE ATOM', 'WORKS FOR YOU'], 345, 38, '#1d6b5a'); words(['SECTOR 7 · CLEAN POWER'], 455, 18, '#7a5a30'); }
    if (kind === 'spill') { c.fillStyle = '#c0281c'; c.fillRect(0, 0, W, H); c.fillStyle = '#f2ead6'; c.fillRect(24, 24, W - 48, H - 48); c.fillStyle = '#c0281c'; c.fillRect(36, 36, W - 72, 130);
      words(['DANGER'], 125, 64, '#f2ead6'); words(['REPORT', 'ALL SPILLS'], 250, 44, '#161616'); words(['CALL THE', 'CONTROL ROOM'], 380, 30, '#c0281c', 36); }
    if (kind === 'think') { c.fillStyle = '#2b2b2b'; c.fillRect(0, 0, W, H); words(['THINK.'], 150, 80, '#e9b81c'); words(['A SMALL', 'MISTAKE', 'HERE IS', 'A BIG ONE'], 250, 40, '#f2ead6', 48); }
    if (kind === 'days') { c.fillStyle = '#f2ead6'; c.fillRect(0, 0, W, H); c.fillStyle = '#1d4e8f'; c.fillRect(0, 0, W, 110); words(['THIS PLANT', 'HAS WORKED'], 50, 34, '#f2ead6', 40);
      c.fillStyle = '#161616'; c.fillRect(70, 150, W - 140, 150); words(['0047'], 262, 90, '#5dff7e'); words(['DAYS WITHOUT', 'AN ACCIDENT'], 360, 34, '#1d4e8f', 42); words(['LET\'S KEEP IT THAT WAY'], 465, 18, '#7a5a30'); }
    // age it: a yellowed tint, speckles, a fold line, dark scuffed corners, tape at the top
    c.fillStyle = 'rgba(150,120,40,0.13)'; c.fillRect(0, 0, W, H);
    for (let k = 0; k < 900; k++) { c.fillStyle = 'rgba(60,40,10,' + rand(0.03, 0.12) + ')'; c.fillRect(rand(0, W), rand(0, H), rand(1, 3), rand(1, 3)); }
    c.fillStyle = 'rgba(0,0,0,0.08)'; c.fillRect(0, H / 2 - 1, W, 2); c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(0, H / 2 + 1, W, 2);
    const g = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(40,25,0,0.35)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(235,225,190,0.7)'; c.save(); c.translate(W / 2, 8); c.rotate(rand(-0.06, 0.06)); c.fillRect(-45, -10, 90, 22); c.restore();
  });
}

// ---------- the spawn room's furniture, all built here: benches in front of the lockers, a break table with chairs, a counter with
// a coffee machine, a vending machine, a water cooler, a time clock with its card rack by the way out, a fire extinguisher, a bin ----------
function spawnStuff() {
  const Sp = R['SPAWN'], Y = Sp.y, WT = 0.12;
  const ph = (c, o = {}) => new THREE.MeshPhongMaterial(Object.assign({ color: c, shininess: 30, specular: 0x222222 }, o));
  const add = (geo, m, x, y, z, par = scene) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); par.add(o); return o; };
  const box = (w, h, d, m, x, y, z, par) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, par);
  const steel = ph(0xa9b0b6, { shininess: 70 }), dark = ph(0x2a2d30), wood = ph(0x8a6a44), red = ph(0xb02a20), white = ph(0xeeece6), blue = ph(0x2e5aa8);
  // benches in front of the lockers: a wooden top on two steel legs each
  for (const z of [-24.4, -21.6]) {
    box(0.4, 0.05, 1.8, wood, -16.35, Y + 0.45, z);
    for (const dz of [-0.75, 0.75]) { box(0.36, 0.04, 0.05, steel, -16.35, Y + 0.05, z + dz); box(0.05, 0.42, 0.05, steel, -16.35, Y + 0.23, z + dz); }
    block(-16.55, -16.15, z - 0.9, z + 0.9, Y + 0.48, { y0: Y });
  }
  // a bag and a hard hat left on a bench
  box(0.32, 0.22, 0.24, ph(0x3a4a2a), -16.35, Y + 0.585, -24.9).rotation.y = 0.3;
  { const hat = add(new THREE.SphereGeometry(0.15, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), ph(0xe8b81c, { shininess: 60 }), -16.3, Y + 0.475, -21.1); add(new THREE.CylinderGeometry(0.19, 0.19, 0.012, 20), ph(0xe8b81c), -16.3, Y + 0.48, -21.1); }
  // the break table, four chairs, two mugs and a newspaper
  { const tx = -13.4, tz = -18.4;
    box(1.6, 0.04, 0.9, ph(0xd8d4c4), tx, Y + 0.74, tz); box(1.64, 0.03, 0.94, steel, tx, Y + 0.715, tz);
    for (const [dx, dz] of [[-0.72, -0.37], [0.72, -0.37], [-0.72, 0.37], [0.72, 0.37]]) box(0.04, 0.72, 0.04, steel, tx + dx, Y + 0.36, tz + dz);
    block(tx - 0.82, tx + 0.82, tz - 0.47, tz + 0.47, Y + 0.76, { y0: Y });
    const chair = (x, z, ry) => { const g = new THREE.Group(); g.position.set(x, Y, z); g.rotation.y = ry; scene.add(g);
      box(0.42, 0.04, 0.42, ph(0x3a5f8f), 0, 0.45, 0, g); box(0.42, 0.42, 0.04, ph(0x3a5f8f), 0, 0.69, -0.2, g);
      for (const [dx, dz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) box(0.025, 0.45, 0.025, steel, dx, 0.225, dz, g); };
    chair(tx - 0.4, tz - 0.75, 0); chair(tx + 0.45, tz - 0.7, 0.2); chair(tx - 0.35, tz + 0.75, Math.PI + 0.1); chair(tx + 0.5, tz + 0.8, Math.PI - 0.35);
    for (const [dx, dz] of [[-0.4, -0.15], [0.35, 0.2]]) { add(new THREE.CylinderGeometry(0.04, 0.036, 0.1, 14), white, tx + dx, Y + 0.81, tz + dz); add(new THREE.CircleGeometry(0.034, 12), ph(0x3a2414), tx + dx, Y + 0.855, tz + dz).rotation.x = -Math.PI / 2; }
    const paper = canvasTex(256, 180, c => { c.fillStyle = '#e8e4d8'; c.fillRect(0, 0, 256, 180); c.fillStyle = '#222'; c.font = 'bold 24px serif'; c.fillText('PLANT NEWS', 14, 30); for (let r = 0; r < 9; r++) c.fillRect(14 + (r % 2) * 124, 48 + Math.floor(r / 2) * 26, 110, 5); });
    box(0.42, 0.006, 0.3, new THREE.MeshLambertMaterial({ map: paper }), tx + 0.1, Y + 0.763, tz - 0.05).rotation.y = 0.25; }
  // a counter against the front wall, west end, with a coffee machine, a coffee pot and a paper-cup stack
  { const cx = -17.0, cz = Sp.z1 - WT - 0.3;
    box(1.4, 0.88, 0.6, ph(0x6b7177), cx + 0.15, Y + 0.44, cz); box(1.44, 0.04, 0.64, ph(0x2b2b2b), cx + 0.15, Y + 0.9, cz);
    block(cx - 0.6, cx + 0.9, cz - 0.32, Sp.z1, Y + 0.92, { y0: Y });
    const mx = cx - 0.2; box(0.34, 0.46, 0.34, dark, mx, Y + 1.15, cz); box(0.26, 0.05, 0.2, steel, mx, Y + 0.95, cz - 0.04);
    add(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 14), new THREE.MeshPhongMaterial({ color: 0x8fb0b8, transparent: true, opacity: 0.5 }), mx, Y + 1.0, cz - 0.05);
    box(0.05, 0.02, 0.01, new THREE.MeshBasicMaterial({ color: 0x40ff60 }), mx + 0.1, Y + 1.3, cz - 0.172);
    for (let k = 0; k < 6; k++) add(new THREE.CylinderGeometry(0.04, 0.03, 0.09, 12), white, cx + 0.3, Y + 0.97 + k * 0.03, cz); }
  // a vending machine on the back wall, east end: a lit front with rows of snacks
  { const vx = -11.0, vz = Sp.z0 + WT + 0.42;
    const front = canvasTex(256, 512, c => {
      c.fillStyle = '#b8231a'; c.fillRect(0, 0, 256, 512); c.fillStyle = '#f2ead6'; c.font = 'bold 34px Arial'; c.textAlign = 'center'; c.fillText('SNACKS', 110, 44);
      c.fillStyle = '#10141a'; c.fillRect(14, 60, 180, 380);
      const cols = ['#e8b81c', '#3a9cff', '#ff6a3a', '#5dd86a', '#d84aa8', '#f2ead6'];
      for (let r = 0; r < 6; r++) { c.fillStyle = '#5a6068'; c.fillRect(14, 116 + r * 60, 180, 4); for (let k = 0; k < 4; k++) { c.fillStyle = cols[(r + k) % 6]; c.fillRect(24 + k * 44, 76 + r * 60, 30, 40); } }
      c.fillStyle = '#2b2b2b'; c.fillRect(204, 140, 40, 150); for (let k = 0; k < 9; k++) { c.fillStyle = '#c8c8c8'; c.fillRect(210 + (k % 3) * 11, 150 + Math.floor(k / 3) * 14, 8, 9); }
      c.fillStyle = '#111'; c.fillRect(30, 456, 150, 40); });
    const vm = box(0.9, 1.85, 0.8, [ph(0xb8231a), ph(0xb8231a), ph(0xb8231a), ph(0xb8231a), new THREE.MeshPhongMaterial({ map: front, emissive: 0x222222, emissiveMap: front }), ph(0x8a1a14)], vx, Y + 0.925, vz);
    block(vx - 0.45, vx + 0.45, Sp.z0, vz + 0.4, Y + 1.85, { y0: Y }); }
  // a water cooler on the east wall, near the back
  { const wx = Sp.x1 - WT - 0.2, wz = -25.6;
    box(0.32, 0.95, 0.32, white, wx, Y + 0.475, wz); add(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 18), new THREE.MeshPhongMaterial({ color: 0x7ab8e8, transparent: true, opacity: 0.55, shininess: 100 }), wx, Y + 1.16, wz);
    box(0.05, 0.03, 0.04, blue, wx - 0.17, Y + 0.8, wz - 0.05); box(0.05, 0.03, 0.04, red, wx - 0.17, Y + 0.8, wz + 0.05);
    block(wx - 0.17, Sp.x1, wz - 0.17, wz + 0.17, Y + 1.4, { y0: Y }); }
  // the time clock and its card rack, on the east wall just before the way out
  { const x = Sp.x1 - WT, z = -17.6;
    const face = canvasTex(128, 160, c => { c.fillStyle = '#d8d0b8'; c.fillRect(0, 0, 128, 160); c.fillStyle = '#111'; c.beginPath(); c.arc(64, 56, 42, 0, 7); c.fill(); c.fillStyle = '#f2ead6'; c.beginPath(); c.arc(64, 56, 38, 0, 7); c.fill();
      c.strokeStyle = '#111'; c.lineWidth = 4; c.beginPath(); c.moveTo(64, 56); c.lineTo(64, 28); c.moveTo(64, 56); c.lineTo(84, 64); c.stroke(); c.fillStyle = '#333'; c.fillRect(34, 112, 60, 24); c.fillStyle = '#111'; c.font = 'bold 14px Arial'; c.textAlign = 'center'; c.fillText('PUNCH IN', 64, 152); });
    const clk = box(0.06, 0.4, 0.32, [new THREE.MeshPhongMaterial({ map: face }), ph(0x8a8270), ph(0x8a8270), ph(0x8a8270), ph(0x8a8270), ph(0x8a8270)], x - 0.03, Y + 1.35, z);
    clk.rotation.y = Math.PI;   // the face (+x side) turned to look into the room (-x)
    box(0.04, 0.7, 0.5, steel, x - 0.02, Y + 1.3, z + 0.55);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) if (Math.random() < 0.8) box(0.012, 0.14, 0.08, ph(0xe8e2c8), x - 0.05, Y + 1.08 + r * 0.16 + 0.05, z + 0.37 + k * 0.12); }
  // a fire extinguisher on the wall by the way out, and a bin under the counter end
  { const x = Sp.x1 - WT - 0.1, z = -16.45;
    add(new THREE.CylinderGeometry(0.075, 0.075, 0.5, 16), red, x, Y + 0.75, z); add(new THREE.CylinderGeometry(0.03, 0.04, 0.08, 10), dark, x, Y + 1.04, z);
    box(0.02, 0.3, 0.18, steel, x + 0.09, Y + 0.85, z); }
  { const b = add(new THREE.CylinderGeometry(0.17, 0.14, 0.45, 18, 1, true), ph(0x4a5560, { side: THREE.DoubleSide }), -15.95, Y + 0.225, Sp.z1 - WT - 0.25); add(new THREE.CircleGeometry(0.14, 16), dark, -15.95, Y + 0.01, Sp.z1 - WT - 0.25).rotation.x = -Math.PI / 2; }
}
