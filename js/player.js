"use strict";
// ---------- you: first person, carry one thing at a time ----------
const SUIT_COLORS = [0xe8c22a, 0xff7a1a, 0x3aa8ff, 0x5fd85a];
const local = {
  id: 'solo', name: 'You', color: 0, pos: SPAWN.clone(), vy: 0, yaw: SPAWN_YAW, pitch: 0, speed: 0, run: false,
  hold: 0, ko: 0, koWhy: '', dose: 0, gas: 0, suit: false, push: V3(), revT: 0, air: false, slipCool: 0, breathT: 0,
};
const keys = {};
const PLAYERS = new Map();   // everyone (you too): id -> {id, name, x, y, z, speed, ko, color}
function locked() { return document.pointerLockElement === renderer.domElement; }
function lockMouse() { try { const r = renderer.domElement.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} }
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  keys[e.code] = true;
  if (!game.playing() || $('menu').style.display === 'block') return;
  if (CAMVIEW.on) {   // looking through the cameras: A / D switch, E or Escape leaves
    const n = Math.min(10, SEC_FEEDS.length);
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') CAMVIEW.i = (CAMVIEW.i + n - 1) % n;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') CAMVIEW.i = (CAMVIEW.i + 1) % n;
    if ((e.code === 'KeyE' && !e.repeat) || e.code === 'Escape' || e.code === 'KeyQ') CAMVIEW.on = false;
    return;
  }
  if (e.code === 'KeyE' && !e.repeat) interact();
  if (e.code === 'KeyF' && !e.repeat) { if (!punchOk()) openCrate(); else punch(); }
  if (e.code === 'KeyQ') dropHeld(1.5);
  if (e.code === 'KeyL' && EMPTY_MAP && !e.repeat) { intent({ type: 'alarm' }); }   // the alarm test: through the host so everyone hears it
  if (e.code === 'Space' && !local.air && local.ko <= 0) { local.vy = 5; local.air = true; }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('mousemove', e => {
  if (!locked()) return;
  local.yaw -= e.movementX * 0.0022; local.pitch = clamp(local.pitch - e.movementY * 0.0022, -1.4, 1.4);
});
renderer.domElement.addEventListener('mousedown', e => {
  if (!game.playing()) return;
  if (!locked()) { lockMouse(); return; }
  if (e.button === 0) throwHeld();
  if (e.button === 2) dropHeld(1.5);
});
renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());

const fwd = () => V3(-Math.sin(local.yaw) * Math.cos(local.pitch), Math.sin(local.pitch), -Math.cos(local.yaw) * Math.cos(local.pitch));
function heldItem() { return local.hold ? items.get(local.hold) : null; }

// ---------- carrying ----------
function grab(it) { if (local.hold || local.ko > 0) return; local.hold = it.id; local.grabT = game.time; if (!isHost()) it.h = local.id; sfx.pick(); intent({ type: 'grab', id: it.id }); if (isHost() && it.h !== local.id) local.hold = 0; }
function release(vel) {
  const it = heldItem(); if (!it) return;
  local.hold = 0;
  const m = { type: 'release', id: it.id, x: it.x, y: it.y, z: it.z, vx: vel.x, vy: vel.y, vz: vel.z };
  intent(m);
}
function throwHeld() {
  if (facClick(true)) return;   // the hoop factory: spray the hose, throw a small part (js/factory.js)
  if (BALL.held) { if (BALL.charge < 0) ballCharge(0); return; }   // the basketball: hold to power up, let go to shoot (props.js)
  if (ROD.hand) { rodLetGo(true); return; }
  const it = heldItem(); if (!it) return;
  const heavy = HAZ[it.t].heavy, f = fwd();
  release(V3(f.x * (heavy ? 4 : 7.5), f.y * (heavy ? 4 : 7.5) + (heavy ? 1.5 : 2.5), f.z * (heavy ? 4 : 7.5)));
  sfx.whoosh();
}
function dropHeld(k = 1.5) { if (facLetGo(k === 0.5 ? 'fall' : 'set')) return; if (BALL.held) { ballLetGo(1.2, 0); return; } if (ROD.hand) { rodLetGo(false); return; } const it = heldItem(); if (!it) return; const f = fwd(); release(V3(f.x * k, 0, f.z * k)); }
function openCrate() {
  if (focus && focus.cdoor === 'out') { intent({ type: 'cdoor', lock: true }); return; }
  if (local.hold || !focus || !focus.item || !focus.item.cr) return;
  intent({ type: 'open', id: focus.item.id });
}

// ---------- getting hurt ----------
function knock(why, secs, from, force = 0) {
  if (local.ko > 0) return;
  local.ko = secs; local.koWhy = why;
  dropHeld(0.5);
  if (from && force) { const d = V3(local.pos.x - from.x, 0, local.pos.z - from.z); if (d.length() < 0.01) d.set(1, 0, 0); d.normalize(); local.push.copy(d.multiplyScalar(force)); local.vy = force * 0.6; local.air = true; }
  intent({ type: 'ko', why });
  $('ko').style.display = 'block'; $('koWhy').textContent = why;
}
function wake(by) {
  if (local.ko <= 0) return;
  local.ko = 0; local.dose = 0; local.gas = 0; $('ko').style.display = 'none';
  toast(by ? '💪 ' + by + ' got you back on your feet!' : 'You wake up. Ow.', 2.5);
}

// ---------- what you're looking at ----------
let focus = null;
function findFocus() {
  focus = null;
  if (local.ko > 0) return;
  const eye = camera.position, f = camera.getWorldDirection(V3());
  let best = 0.93;
  const consider = (p, far, data) => { const d = p.clone().sub(eye), dist = d.length(); if (dist > far) return; const dot = d.normalize().dot(f); if (dot > best) { best = dot; focus = data; } };
  // card readers: lock / unlock that door, only from the side the reader is on (not through the wall)
  for (const D of DOORS) for (const r of D.readers || []) if (local.pos.clone().sub(r.p).dot(r.n) > 0.05) consider(r.p, 1.8, { reader: D });
  if (ALARM_BTN.lengthSq() > 0) consider(ALARM_BTN, 1.9, { alarmBtn: 1 });
  LIGHT_SW.forEach((S, i) => { if (local.pos.clone().sub(S.p).dot(S.n) > 0.05) consider(S.p, 1.9, { lsw: S }); });   // light switches, from the room side only
  if (!BARE_MAP && LOCKALL_BTN.lengthSq() > 0) consider(LOCKALL_BTN, 1.9, { lockAll: 1 });
  CONTROLS.forEach((C, i) => consider(C.p, C.range, { ctl: i }));
  if (!ROD.hand && !local.hold) for (const L of PLANT.loose) consider(L.p, 2.6, { loose: L.id });
  facFocus(consider);   // factory parts and the hose
  if (EMPTY_MAP) return;
  if (!local.hold) for (const it of items.values()) if (!it.h && !it.locked) consider(V3(it.x, it.y + it.s * 0.5, it.z), 2.8, { item: it });
  for (const R of remotes.values()) if (R.ko > 0) consider(V3(R.x, 0.4, R.z), 2.5, { player: R });
  consider(TERMINAL, 2.5, { terminal: true });
  for (const p of SUIT_SPOTS) consider(p, 2.4, { suit: true });
  for (const C of CHAMBERS) consider(C.btnAnalyze, 2.2, { analyze: C });
  consider(PHONE, 2.2, { phone: true }); consider(LOCKPANEL, 2.4, { locks: true }); consider(BURNBTN, 2.2, { burn: true });
  consider(CPANEL_OUT, 2.0, { cdoor: 'out' }); consider(CPANEL_IN, 2.0, { cdoor: 'in' });
}
function toggleSuit() {
  local.suit = !local.suit; sfx.pick(); noise(0.4, 0.2, 800);
  $('visor').style.display = local.suit ? 'block' : 'none';
  toast(local.suit ? '🦺 Suited up: safe from gas, radiation and zaps (a bit slower)' : 'Suit off. Breathe that fresh lab air.', 2.5);
}
function interact() {
  if (local.ko > 0) return;
  if (facInteract()) return;   // the hoop factory: put down, put in, pick up (js/factory.js)
  if (BALL.held) { ballLetGo(1.2, 0); return; }   // E with the basketball in hand: put it down
  if (local.hold) { dropHeld(1.2); return; }
  if (!focus) { if (ROD.hand) rodLetGo(false); return; }
  if (focus.loose) { rodPick(focus.loose); return; }
  if (focus.item) grab(focus.item);
  else if (focus.reader) {   // card readers need your access card (it's in your locker in the spawn room)
    if (!local.card) { sfx.buzz(); toast('🪪 You need your access card · it is in your locker in the spawn room', 2.5); return; }
    intent({ type: 'lockdoor', id: focus.reader.id }); sfx.pick(); if (PROPS.card) PROPS.card.userData.sw = 1;
  }
  else if (focus.alarmBtn) { intent({ type: 'alarm' }); sfx.pick(); }
  else if (focus.lsw) { const S = focus.lsw, on = S.room === '*' ? !(FAC.lights && !Object.keys(FAC.off).length) : !lightOn(S.room); intent({ type: 'light', room: S.room, on }); }
  else if (focus.lockAll) { intent({ type: 'lockall' }); sfx.pick(); }
  else if (focus.ctl !== undefined) { const C = CONTROLS[focus.ctl]; if (C.local) C.act(); else intent({ type: 'ctl', i: focus.ctl }); sfx.pick(); }
  else if (focus.terminal) openShop(false);
  else if (focus.suit) toggleSuit();
  else if (focus.analyze) intent({ type: 'analyze', i: focus.analyze.i });
  else if (focus.phone) openPhone();
  else if (focus.locks) openLocks();
  else if (focus.burn) intent({ type: 'burn' });
  else if (focus.cdoor) intent({ type: 'cdoor', lock: false });
}
function focusText() {
  const it = heldItem();
  if (it) {
    const H = HAZ[it.t];
    return (it.cr ? '📦 Sample #' + it.id + (it.rv ? ' (analyzed: ask the control room)' : ' · label: "' + it.lab + '"') : '⚫ Goo sample #' + it.id + (it.rv ? ' (ask the control room)' : '')) +
      '<br><span class="k">Click</span> throw · <span class="k">Q</span> drop' + (H.heavy ? ' · heavy!' : '');
  }
  if (CAMVIEW.on) { const F = SEC_FEEDS[CAMVIEW.i]; return '📹 CAM ' + (CAMVIEW.i + 1) + ' · ' + F.name + '<br><span class="k">A</span> / <span class="k">D</span> switch camera · <span class="k">E</span> leave'; }
  if (FX.mine) return facHeldText();
  if (focus && focus.fac) return facFocusText(focus);
  if (!focus) return ROD.hand ? '🖐 ' + handName(ROD.hand) + '<br><span class="k">Click</span> throw · <span class="k">Q</span> drop' : '';
  if (focus.loose) { const L = PLANT.loose.find(K => K.id === focus.loose); return L ? '<span class="k">E</span> pick up ' + handName(L.t === 1 ? { t: 1, b: L.b } : { t: 2 }) : ''; }
  if (focus && focus.ctl !== undefined) return CONTROLS[focus.ctl].label();
  if (focus.lockAll) { const all = DOORS.every(D => D.locked); return (all ? '🔒' : '🔓') + ' ALL DOORS<br><span class="k">E</span> ' + (all ? 'unlock every door' : 'lock every door'); }
  if (focus.lsw) { const S = focus.lsw, on = S.room === '*' ? FAC.lights && !Object.keys(FAC.off).length : lightOn(S.room); return '💡 ' + (S.room === '*' ? 'ALL LIGHTS' : 'Lights') + '<br><span class="k">E</span> ' + (on ? 'turn off' : 'turn on'); }
  if (focus.alarmBtn) return '🚨 LOCKDOWN button<br><span class="k">E</span> ' + (ALARM.on ? 'end the lockdown' : 'start a lockdown');
  if (focus.reader) return (focus.reader.locked ? '🔒 ' : '🔓 ') + focus.reader.name + ' door<br>' + (local.card ? '<span class="k">E</span> swipe your card to ' + (focus.reader.locked ? 'unlock it' : 'lock it') : '🪪 needs your access card (in your locker)');
  if (focus.terminal) return '<span class="k">E</span> supply terminal (upgrades)';
  if (focus.suit) return '<span class="k">E</span> ' + (local.suit ? 'take off your hazmat suit' : 'put on a hazmat suit');
  if (focus.analyze) return '<span class="k">E</span> look at the sample on the table (result goes to the control room)';
  if (focus.phone) return '<span class="k">E</span> pick up the phone (protocol · results · call your team)';
  if (focus.locks) return '<span class="k">E</span> door control: lock or unlock any door';
  if (focus.burn) return '<span class="k">E</span> 🔥 INCINERATE THE CONTAMINATION ROOM (everything inside dies)';
  if (focus.cdoor) { const D = DOOR.contam; return D.locked && focus.cdoor === 'in' ? '🔒 locked from outside!' : '<span class="k">E</span> ' + (D.want ? 'close' : 'open') + ' the heavy door' + (focus.cdoor === 'out' ? ' · <span class="k">F</span> ' + (D.locked ? 'unlock' : 'lock') + ' it' : ''); }
  if (focus.player) return '<span class="k">hold E</span> help ' + focus.player.name + ' up';
  const f = focus.item;
  const what = f.cr ? '📦 Sample #' + f.id + (f.rv ? ' · analyzed (ask the control room)' : ' · label: "' + f.lab + '"') : '⚠ LOOSE GOO · sample #' + f.id;
  return what + '<br><span class="k">E</span> ' + (f.cr ? 'pick up · <span class="k">F</span> pry it open' : f.t === 'zap' && !local.suit ? 'grab it (it zaps without a suit!)' : 'grab it (it wriggles!)');
}

// ---------- knocked flat (a basketball to the head): you tip over the way you were hit, slide, lie there, get back up ----------
const RAG_T = 2.8;
function ragAngle(e) {   // how far over you are (radians, pi/2 = flat on the floor) e seconds after the hit
  if (e < 0.45) return Math.PI / 2 * (e / 0.45) * (e / 0.45);   // falling, faster and faster
  if (e < 0.75) return Math.PI / 2 - Math.sin((e - 0.45) / 0.3 * Math.PI) * 0.12;   // a little bounce off the floor
  if (e < RAG_T - 0.7) return Math.PI / 2;
  const u = Math.min(1, (e - (RAG_T - 0.7)) / 0.7); return Math.PI / 2 * (1 - u * u * (3 - 2 * u));   // getting back up
}
function ragStart(vx, vz, s, by, fall) {
  if (local.ko > 0) return;
  const l = Math.hypot(vx, vz) || 1, dx = vx / l, dz = vz / l, k = +Math.min(fall === true ? 6 : 5, 1.2 + s * (fall === true ? 0.5 : 0.4)).toFixed(2);
  if (BALL.held) { ballLetGo(0, 0); BALL.v.set(dx * 2.2 + rand(-0.6, 0.6), 2.6, dz * 2.2 + rand(-0.6, 0.6)); }   // the ball pops out of your hands and bounces away
  if (!local.rag) dropHeld(0.5);   // a rod (or anything else) falls out of your hands too
  const R = local.avR && local.avR.rs; if (R) ragKick(R, dx, dz, k);   // already down: another hit throws you further
  local.rag = { t: RAG_T, e: 0, dx, dz, k };
  local.push.set(0, 0, 0);
  sfx.thud(); toast(fall === 'punch' ? '👊 POW! ' + (by || 'Someone') + ' punched you' : fall ? '💥 OOF! You fell' : '🏀 BONK! ' + (by ? by + ' got you' : 'Hit by a ball'), 1.8);
}
// ---------- punching (F, or PUNCH on a phone): a quick jab with your right fist. It knocks a player in front of you over
// (they ragdoll, everyone sees it), and knocks a loose basketball away
const PUNCH = { t: 0, cool: 0, fist: null };
function punchOk() {   // F still pries a crate open when you look at one
  return !(focus && (focus.item && focus.item.cr || focus.cdoor === 'out'));
}
function punch() {
  if (PUNCH.cool > 0 || local.ko > 0 || local.rag || !game.playing()) return;
  PUNCH.t = 0.32; PUNCH.cool = 0.45;
  tone('sawtooth', 300, 90, 0.08, 0.05); noise(0.08, 0.12, 2500);   // a swish
  const f = V3(-Math.sin(local.yaw), 0, -Math.cos(local.yaw)), me = local.pos;
  let hit = null, best = 1.6;
  for (const R of remotes.values()) {
    if (R.ko > 0 || (R.rg && R.rg[0] > 0) || Math.abs((R.y || 0) - me.y) > 1.2) continue;
    const dx = R.x - me.x, dz = R.z - me.z, d = Math.hypot(dx, dz);
    if (d < best && (dx * f.x + dz * f.z) / (d || 1) > 0.55) { best = d; hit = R; }
  }
  if (hit) {
    setTimeout(() => { sfx.thud(); tone('square', 140, 60, 0.12, 0.2); popup('POW!', V3(hit.x, (hit.y || 0) + 1.7, hit.z)); }, 90);
    netSend({ type: 'bonk', who: hit.id, v: [+f.x.toFixed(2), +f.z.toFixed(2)], s: 7, by: local.name, p: 1 });
  }
  if (typeof BALLS !== 'undefined') for (const b of BALLS) {   // a loose ball in reach flies off
    const m = b.m; if (!m || m.userData.rh || (b === BALL && BALL.held)) continue;
    const p = m.position, d = Math.hypot(p.x - me.x, p.z - me.z);
    if (d < 1.4 && p.y > me.y && p.y < me.y + 2 && ((p.x - me.x) * f.x + (p.z - me.z) * f.z) / (d || 1) > 0.4 && typeof ballPunch === 'function') ballPunch(b, f);
  }
}
function animPunch(dt) {   // your own fist, seen from your eyes: shoots out from the lower right and back
  PUNCH.cool = Math.max(0, PUNCH.cool - dt); PUNCH.t = Math.max(0, PUNCH.t - dt);
  if (!PUNCH.fist) {
    const g = new THREE.Group(), skin = new THREE.MeshLambertMaterial({ color: 0xf0c6a0 }), sleeve = new THREE.MeshLambertMaterial({ color: 0xeeeeee });
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.07, 0.085), skin); g.add(fist);
    for (let k = 0; k < 4; k++) { const kn = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.02, 0.02), skin); kn.position.set(-0.027 + k * 0.018, 0.025, -0.045); g.add(kn); }   // knuckles
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.18, 10), skin); wrist.rotation.x = Math.PI / 2; wrist.position.z = 0.12; g.add(wrist);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.3, 10), sleeve); arm.rotation.x = Math.PI / 2; arm.position.z = 0.34; g.add(arm);
    g.visible = false; camera.add(g); if (!camera.parent) scene.add(camera); PUNCH.fist = g;
  }
  const g = PUNCH.fist, u = PUNCH.t / 0.32; g.visible = PUNCH.t > 0;
  if (g.visible) { const out = Math.sin((1 - u) * Math.PI); g.position.set(0.2 - out * 0.12, -0.2 + out * 0.08, -0.32 - out * 0.3); g.rotation.set(0, 0.2 * (1 - out), 0); }
}
// ---------- a real ragdoll: 13 points (hips, shoulders, head, elbows, hands, knees, feet) joined by sticks. The hit throws them,
// gravity pulls them down, they land on the floor, slide, and walls stop them; then every bone turns to point along its stick.
// Everyone runs the same ragdoll for you from the same start (the hit), and it is pulled to where you really are.
const RAG_N = ['ul', 'ur', 'al', 'ar', 'head', 'fl', 'hl', 'fr', 'hr', 'll', 'tl', 'lr', 'tr'];   // the bone at each point
const RAG_RX = { root: /rootjoint/i, neck: /^neck/i, head: /^head/i, ul: /^upperleg\.?l/i, ur: /^upperleg\.?r/i, ll: /^lowerleg\.?l/i, lr: /^lowerleg\.?r/i,
  al: /^upperarm\.?l/i, ar: /^upperarm\.?r/i, fl: /^lowerarm\.?l/i, fr: /^lowerarm\.?r/i, hl: /^hand\.?l/i, hr: /^hand\.?r/i, tl: /^foot\.?l/i, tr: /^foot\.?r/i };
const RAG_STICK = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3], [4, 2], [4, 3], [4, 0, 0.4], [4, 1, 0.4],   // the body and head: stiff
  [2, 5], [5, 6], [3, 7], [7, 8], [0, 9], [9, 10], [1, 11], [11, 12]];   // arms and legs: floppy at the elbows and knees
const RAG_FOLD = [[2, 6, 0.55], [3, 8, 0.55], [0, 10, 0.6], [1, 12, 0.6]];   // an elbow or knee can't fold all the way shut
const RAG_RAD = [0.1, 0.1, 0.1, 0.1, 0.2, 0.06, 0.06, 0.06, 0.06, 0.07, 0.07, 0.07, 0.07];
const _rq = new THREE.Quaternion(), _rq2 = new THREE.Quaternion(), _rm = new THREE.Matrix4();
function ragBones(c) {
  if (c.rb) return c.rb;
  const b = {}; c.g.traverse(o => { if (!o.isBone) return; for (const k in RAG_RX) if (!b[k] && RAG_RX[k].test(o.name)) b[k] = o; });
  for (const k in RAG_RX) if (!b[k]) return (c.rb = null);
  c.rest = ['root', 'neck'].map(k => [b[k], b[k].position.clone(), b[k].quaternion.clone()]);
  return (c.rb = b);
}
function ragFrame(P, out) {   // the body's axes from the hip and shoulder points: x = to the left hip, y = up the back, z = the way the chest faces
  const hm = P[0].clone().add(P[1]).multiplyScalar(0.5), sm = P[2].clone().add(P[3]).multiplyScalar(0.5), up = sm.sub(hm).normalize();
  const rt = P[0].clone().sub(P[1]); rt.addScaledVector(up, -rt.dot(up)).normalize(); const fw = rt.clone().cross(up);
  out.setFromRotationMatrix(_rm.makeBasis(rt, up, fw)); return { hm, up, rt, fw };
}
function ragInit(S, c, R) {
  const b = ragBones(c); if (!b) return null;
  S.g.updateMatrixWorld(true);
  const W = k => b[k].getWorldPosition(V3());
  const P = RAG_N.map(k => W(k)), q0 = new THREE.Quaternion(), F = ragFrame(P, q0);
  P[4] = W('head').addScaledVector(F.up, 0.22);   // the middle of the (big cartoon) head
  const L = RAG_STICK.map(([i, j]) => P[i].distanceTo(P[j]));
  const rootQ = b.root.getWorldQuaternion(new THREE.Quaternion()), qi = q0.clone().invert();
  const rs = { P, O: P.map(p => p.clone()), L, e: RAG_T - R.rg[0], acc: 0,
    relQ: qi.clone().multiply(rootQ), relP: W('root').sub(F.hm).applyQuaternion(qi),
    dir: {} };
  for (const [k, ch] of [['neck', 'head'], ['al', 'fl'], ['fl', 'hl'], ['ar', 'fr'], ['fr', 'hr'], ['ul', 'll'], ['ll', 'tl'], ['ur', 'lr'], ['lr', 'tr']]) rs.dir[k] = b[ch].position.clone().normalize();
  ragKick(rs, R.rg[1], R.rg[2], R.rg[3] || 3);
  return rs;
}
function ragKick(rs, dx, dz, k) {   // the top of the body gets thrown hardest, so you go over instead of just sliding
  const h = 1 / 60, up = [0.45, 0.45, 1, 1, 1.15, 1, 1, 1, 1, 0.25, 0.05, 0.25, 0.05];
  rs.P.forEach((p, i) => { const v = k * up[i]; rs.O[i].x -= dx * v * h; rs.O[i].z -= dz * v * h; rs.O[i].y -= (i === 4 || i < 4 ? 0.6 : 0.3) * h; });
}
function ragStep(rs, R) {
  const h = 1 / 60, g = 14 * h * h, P = rs.P, O = rs.O;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], o = O[i], vx = (p.x - o.x) * 0.995, vy = (p.y - o.y) * 0.995, vz = (p.z - o.z) * 0.995;
    o.copy(p); p.x += vx; p.y += vy - g; p.z += vz;
  }
  for (let it = 0; it < 8; it++) {
    RAG_STICK.forEach(([i, j, st], n) => {
      const a = P[i], b = P[j], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-6, k = (d - rs.L[n]) / d * 0.5 * (st || 1);
      a.x += dx * k; a.y += dy * k; a.z += dz * k; b.x -= dx * k; b.y -= dy * k; b.z -= dz * k;
    });
    for (const [i, j, f] of RAG_FOLD) {
      const a = P[i], b = P[j], d = a.distanceTo(b), m = f * (j === 6 || j === 8 ? rs.L[10] + rs.L[11] : rs.L[14] + rs.L[15]);
      if (d < m && d > 1e-6) { const k = (d - m) / d * 0.5, dl = b.clone().sub(a).multiplyScalar(k); a.add(dl); b.sub(dl); }
    }
    for (let i = 0; i < P.length; i++) {
      const p = P[i], r = RAG_RAD[i], fy = floorAt(p.x, p.z, p.y) + r;
      if (p.y < fy) p.y = fy;
      const q = { x: p.x, z: p.z }; pushOut(q, r, p.y - r); p.x = q.x; p.z = q.z;
    }
  }
  for (let i = 0; i < P.length; i++) {   // things on the floor drag (and stop bouncing)
    const p = P[i], o = O[i];
    if (p.y <= floorAt(p.x, p.z, p.y) + RAG_RAD[i] + 0.01) { o.x += (p.x - o.x) * 0.12; o.z += (p.z - o.z) * 0.12; if (o.y < p.y) o.y += (p.y - o.y) * 0.5; }
  }
  if (R.pull) {   // someone else's ragdoll: drift to where they really are (they send where their hips are)
    const mx = (P[0].x + P[1].x) / 2, mz = (P[0].z + P[1].z) / 2, sx = (R.x - mx) * 0.06, sz = (R.z - mz) * 0.06;
    if (Math.hypot(R.x - mx, R.z - mz) > 3) { for (const p of P.concat(O)) { p.x += R.x - mx; p.z += R.z - mz; } }
    else for (const p of P.concat(O)) { p.x += sx; p.z += sz; }
  }
}
function ragAim(B, dirLocal, target) {   // turn a bone (keeping its parent) so it points at a world point
  B.updateMatrixWorld(true);
  const from = B.getWorldPosition(V3()), d = target.clone().sub(from); if (d.lengthSq() < 1e-8) return;
  B.getWorldQuaternion(_rq); const cur = dirLocal.clone().applyQuaternion(_rq).normalize();
  _rq.premultiply(_rq2.setFromUnitVectors(cur, d.normalize()));
  B.parent.getWorldQuaternion(_rq2); B.quaternion.copy(_rq2.invert().multiply(_rq)); B.updateMatrixWorld(true);
}
// run and show the ragdoll on one body. Returns true while it's down (the caller skips its other posing)
function ragBody(S, c, R, dt) {
  const on = R.rg && R.rg[0] > 0;
  if (on && !R.rs && c.rb !== null) R.rs = ragInit(S, c, R);
  const rs = R.rs;
  if (!rs) return false;
  if (!on || rs.e > RAG_T + 0.05) { R.rs = null; for (const [B, p, q] of c.rest) { B.position.copy(p); B.quaternion.copy(q); } return false; }
  rs.e += dt; rs.acc = Math.min(rs.acc + dt, 0.1);
  while (rs.acc >= 1 / 60) { rs.acc -= 1 / 60; ragStep(rs, R); }
  const b = c.rb, keep = {};
  const blend = clamp((rs.e - (RAG_T - 0.7)) / 0.7, 0, 1), u = blend * blend * (3 - 2 * blend);   // getting back up: ease from the ragdoll into standing
  if (u > 0) for (const k of ['root', 'neck', 'al', 'fl', 'ar', 'fr', 'ul', 'll', 'ur', 'lr']) keep[k] = [b[k].position.clone(), b[k].quaternion.clone()];
  if (u > 0) { const [, p, q] = c.rest[0], [, , nq] = c.rest[1]; keep.root = [p.clone(), q.clone()]; keep.neck[1].copy(nq); }
  S.g.updateMatrixWorld(true);
  const F = ragFrame(rs.P, _rq), Q = _rq.clone().multiply(rs.relQ), pos = F.hm.clone().add(rs.relP.clone().applyQuaternion(_rq));
  b.root.parent.updateMatrixWorld(true);
  b.root.position.copy(b.root.parent.worldToLocal(pos));
  b.root.parent.getWorldQuaternion(_rq2); b.root.quaternion.copy(_rq2.invert().multiply(Q)); b.root.updateMatrixWorld(true);
  const P = rs.P;
  ragAim(b.neck, rs.dir.neck, P[4]);
  ragAim(b.al, rs.dir.al, P[5]); ragAim(b.fl, rs.dir.fl, P[6]); ragAim(b.ar, rs.dir.ar, P[7]); ragAim(b.fr, rs.dir.fr, P[8]);
  ragAim(b.ul, rs.dir.ul, P[9]); ragAim(b.ll, rs.dir.ll, P[10]); ragAim(b.ur, rs.dir.ur, P[11]); ragAim(b.lr, rs.dir.lr, P[12]);
  if (u > 0) for (const k in keep) { b[k].position.lerp(keep[k][0], u); b[k].quaternion.slerp(keep[k][1], u); }
  rs.F = F;
  return true;
}
// ---------- every frame ----------
function updateLocal(dt) {
  animPunch(dt);
  if (local.rag) { local.rag.t -= dt; local.rag.e += dt; if (local.rag.t <= 0) local.rag = null; }
  if (local.slipCool > 0) local.slipCool -= dt;
  if (local.ko > 0) {
    local.ko -= dt; if (local.ko <= 0) { local.ko = 0.001; wake(); }
    $('koT').textContent = Math.ceil(local.ko) + 's';
  }
  const can = local.ko <= 0 && !local.rag && game.playing() && $('menu').style.display !== 'block' && !CAMVIEW.on;
  let f = 0, s = 0;
  if (can) { if (keys.KeyW || keys.ArrowUp) f += 1; if (keys.KeyS || keys.ArrowDown) f -= 1; if (keys.KeyA || keys.ArrowLeft) s -= 1; if (keys.KeyD || keys.ArrowRight) s += 1; }
  if (can && typeof TOUCH !== 'undefined' && TOUCH.on) { f += TOUCH.f; s += TOUCH.s; }   // the thumb stick on a phone (js/touch.js)
  const it = heldItem(), heavy = (it && HAZ[it.t].heavy) || facHeavy();
  local.run = !!(keys.ShiftLeft || keys.ShiftRight || (typeof TOUCH !== 'undefined' && TOUCH.run)) && !heavy;
  let target = (f || s) ? (local.run ? 5.4 : 3.2) * (up.shoes ? 1.2 : 1) * (heavy ? 0.62 : 1) * (local.suit ? 0.85 : 1) * facSlow() : 0;
  const len = Math.hypot(f, s) || 1;
  const dx = (-Math.sin(local.yaw) * f + Math.cos(local.yaw) * s) / len, dz = (-Math.cos(local.yaw) * f - Math.sin(local.yaw) * s) / len;
  local.speed += (target - local.speed) * Math.min(1, dt * 10);
  const p = local.pos;
  p.x += dx * local.speed * dt + local.push.x * dt; p.z += dz * local.speed * dt + local.push.z * dt;
  local.push.multiplyScalar(Math.pow(0.05, dt));
  local.vy -= 14 * dt; p.y += local.vy * dt;
  const hitV = local.vy;
  const fl = floorAt(p.x, p.z, p.y);
  if (p.y <= fl && hitV < -8 && !local.rag && local.ko <= 0 && !local.avR?.rs) {   // a long fall (over about 2.3 m): you hit the floor and ragdoll
    const mv = Math.hypot(dx, dz) * local.speed > 0.5 ? [dx, dz] : [-Math.sin(local.yaw), -Math.cos(local.yaw)];
    ragStart(mv[0], mv[1], -hitV + local.speed, null, true);
  }
  if (p.y <= fl) { p.y = fl; local.vy = 0; local.air = false; } else if (fl > 0 && p.y - fl < 0.6 && local.vy <= 0) { p.y = fl; local.vy = 0; local.air = false; }
  pushOut(p, 0.35, p.y);
  // your own body (hidden from you): it runs your ragdoll, and while you're down you are wherever its hips are
  if (typeof CHAR !== 'undefined' && CHAR.coat) {
    if (!local.av) { local.av = makeSuit(0); local.av.g.visible = false; local.avR = {}; }
    const LR = local.avR; Object.assign(LR, { id: local.id, x: p.x, y: p.y, z: p.z, yaw: local.yaw, speed: local.speed, suit: local.suit, ko: local.ko, carry: 0,
      rg: local.rag ? [local.rag.t, local.rag.dx, local.rag.dz, local.rag.k] : 0 });
    animSuit(local.av, LR, dt);
    if (LR.rs) { const P = LR.rs.P; local.push.set(0, 0, 0); p.x = (P[0].x + P[1].x) / 2; p.z = (P[0].z + P[1].z) / 2; p.y = floorAt(p.x, p.z, Math.min(P[0].y, P[1].y) + 0.3); local.vy = 0; }
  }
  p.x = clamp(p.x, LAB.x0 + 0.4, LAB.x1 - 0.4); p.z = clamp(p.z, LAB.z0 + 0.4, LAB.z1 - 0.4);
  // goo puddles and foam are slippery
  if (local.ko <= 0 && local.speed > 3.6 && local.slipCool <= 0 && !local.air) {
    for (const pd of puddles) if (Math.abs((pd.y || 0) - p.y) < 0.5 && Math.hypot(pd.x - p.x, pd.z - p.z) < pd.s * 0.8) { local.slipCool = 3; sfx.slip(); popup('WHOA!', p.clone().setY(1.8)); knock(pd.water ? 'SLIPPED ON WATER' : 'SLIPPED ON GOO', 2.2); break; }
  }
  // radiation from the Glow Goo
  let rad = 0;
  for (const r of items.values()) if (r.t === 'glow') { const d = Math.hypot(r.x - p.x, r.z - p.z) - (r.h === local.id ? 0.5 : 0); if (d < 4) rad += (4 - d) / 4; }
  if (rad > 0 && local.ko <= 0) { local.dose += rad * 0.22 * (local.suit ? (up.suit ? 0.05 : 0.25) : 1) * dt; if (Math.random() < rad * dt * 12) sfx.tick(); }
  else local.dose = Math.max(0, local.dose - 0.12 * dt);
  if (local.dose >= 1) knock('RADIATION NAP', 8);
  // gas: a gassed test chamber, a spill, or a loose Toxic Goo nearby
  let gas = 0;
  if (CONTAM.gas > 0.2 && inRoom('CONTAMINATION', p.x, p.z, p.y)) gas = Math.max(gas, CONTAM.gas);
  for (const g of gasZones) if (Math.hypot(g.x - p.x, g.z - p.z) < g.r) gas = Math.max(gas, 0.8);
  for (const r of items.values()) if (r.t === 'toxic' && !r.cr && !r.bin && Math.hypot(r.x - p.x, r.z - p.z) < 2.2) gas = Math.max(gas, 0.6);
  if (gas > 0 && !local.suit && local.ko <= 0) { local.gas += gas * 0.9 * dt; if (Math.random() < dt * 3) { noise(0.15, 0.15, 400); } }
  else local.gas = Math.max(0, local.gas - 0.3 * dt);
  if (local.gas >= 1) knock('GASSED (wear a suit!)', 6);
  $('gasfx').style.opacity = gas > 0 ? (local.suit ? 0.25 : 0.55) : 0;
  $('dose').style.display = local.dose > 0.05 || local.gas > 0.05 ? 'block' : 'none';
  $('doseLbl').textContent = local.gas > local.dose ? '☣ coughing...' : '☢ radiation dose';
  $('doseBar').style.width = Math.min(100, Math.max(local.dose, local.gas) * 100) + '%';
  if (local.suit) { local.breathT -= dt; if (local.breathT <= 0) { local.breathT = 3.2; noise(1.1, 0.04, 500); } }
  // the camera
  if (local.ko > 0) { camera.position.set(p.x, p.y + 0.35, p.z); camera.rotation.set(-0.2, local.yaw, 1.2); }
  else if (local.avR && local.avR.rs && local.avR.rs.F) {   // ragdolled: you see from your ragdoll's head, then ease back to standing as you get up
    const rs = local.avR.rs, F = rs.F, hd = rs.P[4], up = hd.clone().sub(rs.P[2].clone().add(rs.P[3]).multiplyScalar(0.5)).normalize();
    const fw0 = F.fw.clone().addScaledVector(up, -F.fw.dot(up)).normalize(), look = fw0.clone().add(up).normalize(), cu = up.clone().sub(fw0).normalize(), cz = look.clone().negate(), cx = cu.clone().cross(cz).normalize(), fw = fw0;   // look halfway between where your face points and where the top of your head points
    const eye = hd.clone().addScaledVector(fw, 0.16).addScaledVector(up, 0.05), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(cx, cu, cz));
    const bl = clamp((rs.e - (RAG_T - 0.7)) / 0.7, 0, 1), u = bl * bl * (3 - 2 * bl);
    const stand = new THREE.Quaternion().setFromEuler(new THREE.Euler(local.pitch, local.yaw, 0, 'YXZ'));
    camera.position.copy(eye).lerp(V3(p.x, p.y + 1.62, p.z), u); camera.quaternion.copy(q).slerp(stand, u);
  }
  else if (local.rag) {   // you go over: your eyes swing down the way you were knocked, the world rolls, then you get back up
    const a = ragAngle(local.rag.e) / (Math.PI / 2), R = local.rag, side = R.dx * Math.cos(local.yaw) - R.dz * Math.sin(local.yaw), back = -(R.dx * -Math.sin(local.yaw) + R.dz * -Math.cos(local.yaw));
    camera.position.set(p.x + R.dx * 1.3 * a, p.y + 1.62 - 1.35 * a, p.z + R.dz * 1.3 * a);
    camera.rotation.set(local.pitch * (1 - a) + back * 0.9 * a, local.yaw, -side * 1.3 * a);
  }
  else { camera.position.set(p.x, p.y + 1.62 + Math.sin(performance.now() / 120) * 0.02 * Math.min(1, local.speed / 3), p.z); camera.rotation.set(local.pitch, local.yaw, 0); }
  if (CAMVIEW.on && SEC_FEEDS[CAMVIEW.i]) { const F = SEC_FEEDS[CAMVIEW.i]; camera.position.copy(F.cam.position); camera.quaternion.copy(F.cam.quaternion); }
  // what you carry floats in front of you
  if (it) {
    const fv = fwd(), d = 1.0 + it.r;
    const fl = Math.hypot(fv.x, fv.z) || 1; it.x = p.x + fv.x / fl * d; it.z = p.z + fv.z / fl * d; it.y = Math.max(0, p.y + 1.42 - it.s * 0.3 + clamp(local.pitch, -0.6, 0.6) * 0.3); it.ry = local.yaw;
    const q = { x: it.x, z: it.z }; pushOut(q, it.r * 0.8, it.y); it.x = q.x; it.z = q.z;
  }
  // helping a teammate up: hold E on them
  if (focus && focus.player && keys.KeyE) {
    local.revT += dt; $('revive').style.display = 'block'; $('reviveBar').style.width = Math.min(100, local.revT / 1.2 * 100) + '%';
    if (local.revT > 1.2) { netSend({ type: 'revive', who: focus.player.id, by: local.name }); local.revT = 0; sfx.ding(); }
  } else { local.revT = 0; $('revive').style.display = 'none'; }
  // me in the players list (the host uses it for the blob)
  PLAYERS.set(local.id, { id: local.id, name: local.name, x: p.x, y: p.y, z: p.z, speed: local.speed, ko: local.ko, color: local.color, suit: local.suit });
}

// ---------- the other players: hazmat suits ----------
function makeSuit(color) {
  if (CHAR.coat && CHAR.haz) { const g = new THREE.Group(), coat = charClone(CHAR.coat), haz = charClone(CHAR.haz); g.add(coat.g, haz.g); scene.add(g); return { g, coat, haz }; }
  const g = new THREE.Group(), suit = M(color), dark = M(0x222222);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.35), suit); body.position.y = 1.15; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), suit); head.position.y = 1.72; g.add(head);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10, Math.PI / 2 - 0.9, 1.8, 0.9, 1.0), new THREE.MeshPhongMaterial({ color: 0x111111, shininess: 120 })); visor.position.set(0, 1.72, 0.07); visor.scale.set(1.05, 1, 1.05); g.add(visor);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.55, 10), M(0x9aa0a6)); tank.position.set(0, 1.2, -0.27); g.add(tank);
  const limb = (x, y, len, w) => { const p = new THREE.Group(); p.position.set(x, y, 0); const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, w), suit); m.position.y = -len / 2; p.add(m); g.add(p); return p; };
  const armL = limb(-0.36, 1.48, 0.62, 0.16), armR = limb(0.36, 1.48, 0.62, 0.16), legL = limb(-0.14, 0.78, 0.78, 0.2), legR = limb(0.14, 0.78, 0.78, 0.2);
  for (const l of [legL, legR]) { const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.3), dark); boot.position.set(0, -0.74, 0.04); l.add(boot); }
  for (const a of [armL, armR]) { const glove = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), dark); glove.position.y = -0.64; a.add(glove); }
  scene.add(g);
  return { g, armL, armR, legL, legR, mat: suit, color };
}
const remotes = new Map();
// your models: the worker (no suit) and the hazmat suit, each with its own animations
const CHAR = {};
function charFrom(gltf, height, clips, byMesh) {
  const root = gltf.scene; root.updateMatrixWorld(true);
  const box = new THREE.Box3(); if (!byMesh) root.traverse(o => { if (o.isBone) box.expandByPoint(o.getWorldPosition(V3())); });
  if (box.isEmpty()) box.setFromObject(root);
  if (byMesh) root.traverse(o => { if (o.isMesh && o.material) o.material.metalness = 0; });   // no metalness in the file means "fully metal" in glTF: it came out black
  return { root, k: height / (box.max.y - box.min.y), y0: box.min.y, clips: gltf.animations, pick: clips };
}
function charClone(C) {
  const m = THREE.SkeletonUtils.clone(C.root); m.scale.setScalar(C.k); m.position.y = -C.y0 * C.k;
  m.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  const g = new THREE.Group(); g.add(m);
  const mixer = new THREE.AnimationMixer(m), acts = {};
  for (const [name, i] of Object.entries(C.pick)) if (C.clips[i]) acts[name] = mixer.clipAction(C.clips[i]);
  return { g, mixer, acts, cur: null };
}
function charPlay(c, name) { if (c.cur === name || !c.acts[name]) return; const a = c.acts[name]; a.reset().fadeIn(0.2).play(); if (c.cur && c.acts[c.cur]) c.acts[c.cur].fadeOut(0.2); c.cur = name; }
// a model with no animations of its own (the cartoon worker): we pose its bones every frame.
// Legs swing forward/back on local Z (knees bend on Z too), arms hang down on Z and swing forward/back on Y (elbows bend on Y)
// poses: idle (breathing, arms sway), walk, run (bigger swing, lean, bent elbows), carry (arms out front), jump/fall (legs tucked, arms up)
function charWalk(c, R, dt) {
  if (!c.bones) {
    c.bones = {}; const want = { ul: /upperleg\.?l/i, ur: /upperleg\.?r/i, ll: /lowerleg\.?l/i, lr: /lowerleg\.?r/i, al: /upperarm\.?l/i, ar: /upperarm\.?r/i, fl: /lowerarm\.?l/i, fr: /lowerarm\.?r/i };
    c.g.traverse(o => { if (!o.isBone) return; for (const k in want) if (!c.bones[k] && want[k].test(o.name)) c.bones[k] = { b: o, q0: o.quaternion.clone(), x: 0, y: 0, z: 0 }; if (/^hand\.?l/i.test(o.name)) c.hl = o; if (/^hand\.?r/i.test(o.name)) c.hr = o; });
    c.y0 = c.g.position.y; c.ly = R.y || 0; c.vy = 0; c.t = 0; c.ph = 0; c.lean = 0;
  }
  dt = Math.min(dt, 0.1); c.t += dt;
  const y = R.y || 0; if (dt > 0) c.vy += ((y - c.ly) / dt - c.vy) * Math.min(1, dt * 10); c.ly = y;
  const rag = R.rg && R.rg[0] > 0 && !R.rs, air = !rag && Math.abs(c.vy) > 1.3 && !(R.ko > 0), sp = R.ko > 0 || rag ? 0 : R.speed || 0, run = sp > 4;
  c.ph += dt * sp * (run ? 2.0 : 2.4);
  const amt = Math.min(1, sp / 3), sw = Math.sin(c.ph) * amt * (run ? 0.95 : 0.6), D = 1.25;
  const T = {};   // the target pose: [Y, Z] for each bone
  if (rag) {   // a ragdoll: arms fly up and flail as they go over, legs splay, then everything flops
    const e = R.ragE || 0, fl = Math.max(0, 1 - e / 1.2), w = Math.sin(c.t * 13) * fl * 0.5;
    T.al = [-0.4 + w, 0.3 + w]; T.ar = [0.4 - w, -0.3 + w]; T.fl = [-0.5, 0]; T.fr = [0.5, 0];
    T.ul = [0.25, 0.5 + w * 0.6]; T.ur = [-0.25, -0.2 - w * 0.6]; T.ll = [0, -0.6]; T.lr = [0, -0.3];
  } else if (air) {   // jumping or falling: knees up, arms out
    T.ul = [0, 0.7]; T.ur = [0, 0.4]; T.ll = [0, -1.1]; T.lr = [0, -0.7];
    T.al = [0, -0.5]; T.ar = [0, 0.5]; T.fl = [-0.4, 0]; T.fr = [0.4, 0];
  } else {
    T.ul = [0, sw]; T.ur = [0, -sw];
    const kn = run ? 1.3 : 0.8;
    T.ll = [0, -Math.max(0, -Math.cos(c.ph)) * amt * kn]; T.lr = [0, -Math.max(0, Math.cos(c.ph)) * amt * kn];
    const carry = R.carry || (R.hold ? 1 : 0);
    // poses found by search over the shoulder angles ([Y, Z, X]): wrists 44 cm apart round a ball or box, 16 cm apart side by side on a rod
    if (R.pu > 0) { T.ar = [0.75, 0.85, 1.55]; T.fr = [0, 0]; T.al = [-0.3, -0.9]; T.fl = [-0.9, 0]; }   // punching: right arm shoots straight out
    else if (carry === 2) { T.al = [-0.7, -0.8, 1.5]; T.ar = [0.7, 0.8, 1.5]; T.fl = [0, 0]; T.fr = [0, 0]; }
    else if (carry) { T.al = [-0.6, -0.7, 1.1]; T.ar = [0.6, 0.7, 1.1]; T.fl = [0, 0]; T.fr = [0, 0]; }
    else {
      const idle = (1 - amt) * Math.sin(c.t * 1.7) * 0.05, elb = run ? 1.2 : 0.25 * amt + 0.1;
      T.al = [-sw * 0.9, -D + idle]; T.ar = [-sw * 0.9, D - idle]; T.fl = [-elb, 0]; T.fr = [elb, 0];
    }
  }
  const k = Math.min(1, dt * ((R.rg && R.rg[0] > 0) ? 7 : 14)), W = charWalk;   // floppier while ragdolled
  if (!W.q) { W.q = new THREE.Quaternion(); W.e = new THREE.Euler(); }
  for (const n in c.bones) {   // each bone: its rest pose, then turned by [Y, Z, X] (applied X, then Y, then Z)
    const B = c.bones[n], t = T[n] || [0, 0]; B.y += (t[0] - B.y) * k; B.z += (t[1] - B.z) * k; B.x += ((t[2] || 0) - B.x) * k;
    B.b.quaternion.copy(B.q0).multiply(W.q.setFromEuler(W.e.set(B.x, B.y, B.z)));
  }
  // the whole body: lean into a run, bob with each step, breathe when standing still
  c.lean += ((run ? 0.16 : sp > 0.4 ? 0.05 : 0) + (R.hold ? -0.04 : 0) - c.lean) * k;
  c.g.rotation.x = c.lean;
  c.g.position.y = air ? 0 : Math.abs(Math.sin(c.ph)) * amt * (run ? 0.07 : 0.035) + (1 - amt) * Math.sin(c.t * 1.7) * 0.006;
}
// holding for real: each arm turns at the shoulder so its hand lands on a grip point (the side of the ball, the rod where they hold it).
// The arms keep their length, so if the thing is out of reach the hand gets as close as it can
const _ikA = new THREE.Quaternion(), _ikB = new THREE.Quaternion(), _ikD = new THREE.Quaternion();
function charReach(S, c, ik) {
  if (!c.hl || !c.hr) return;
  S.g.updateMatrixWorld(true);
  const L = c.bones.al, Rr = c.bones.ar; if (!L || !Rr) return;
  let [tL, tR] = ik;
  const sL = L.b.getWorldPosition(V3()), sR = Rr.b.getWorldPosition(V3());
  if (tL.distanceTo(sL) + tR.distanceTo(sR) > tL.distanceTo(sR) + tR.distanceTo(sL)) [tL, tR] = [tR, tL];   // each hand takes the grip on its own side
  for (const [B, hand, t, sh] of [[L, c.hl, tL, sL], [Rr, c.hr, tR, sR]]) {
    const hp = hand.getWorldPosition(V3()), a = hp.sub(sh), b = t.clone().sub(sh); if (a.lengthSq() < 1e-6 || b.lengthSq() < 1e-6) continue;
    _ikD.setFromUnitVectors(a.normalize(), b.normalize());
    B.b.getWorldQuaternion(_ikA); B.b.parent.getWorldQuaternion(_ikB);
    B.b.quaternion.copy(_ikB.invert().multiply(_ikD.multiply(_ikA)));
    B.b.updateMatrixWorld(true);
  }
}
function charHands(R) {   // the point between someone's hands (where a ball they hold sits), or null
  const c = R && R.av && R.av.coat; if (!c || !c.hl || !c.hr || !c.g.visible) return null;
  R.av.g.updateMatrixWorld(true); return c.hl.getWorldPosition(V3()).add(c.hr.getWorldPosition(V3())).multiplyScalar(0.5);
}
function animSuit(S, R, dt) {
  if (S.coat) {   // the downloaded models
    S.coat.g.visible = !R.suit; S.haz.g.visible = !!R.suit;
    const c = R.suit ? S.haz : S.coat;
    charPlay(c, R.speed > 4 ? 'run' : R.speed > 0.4 ? 'walk' : 'idle');
    if (c.acts.walk && c.cur === 'walk') c.acts.walk.timeScale = clamp(R.speed / 2.2, 0.6, 1.6);
    if (!Object.keys(c.acts).length) charWalk(c, R, dt); else c.mixer.update(dt);
    S.g.rotation.set(R.ko > 0 ? -Math.PI / 2 : 0, R.yaw + Math.PI, 0);
    S.g.position.set(R.x, (R.y || 0) + (R.ko > 0 ? 0.3 : 0), R.z);
    if (ragBody(S, c, R, dt)) { R.ragE = undefined; return; }   // a real ragdoll (above)
    if (R.rg && R.rg[0] > 0) {   // knocked flat, if the model has no bones for a ragdoll: tip over the way they were hit, about their feet
      if (R.ragE === undefined) R.ragE = RAG_T - R.rg[0]; else R.ragE += dt;
      const ang = ragAngle(R.ragE), ax = V3(R.rg[2], 0, -R.rg[1]).normalize();   // the axis: flat on the floor, across the way they fall
      S.g.quaternion.setFromAxisAngle(ax, ang).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), R.yaw + Math.PI));
      S.g.position.y += Math.sin(ang) * 0.12;
    } else R.ragE = undefined;
    if (c === S.coat && R.ik && !(R.ko > 0)) charReach(S, c, R.ik);
    return;
  }
  R.bob = (R.bob || 0) + dt * R.speed * 2.6;
  const sw = Math.sin(R.bob) * Math.min(1, R.speed / 3) * 0.7;
  S.legL.rotation.x = sw; S.legR.rotation.x = -sw;
  if (R.hold) { S.armL.rotation.x = S.armR.rotation.x = -1.3; }
  else { S.armL.rotation.x = -sw * 0.8; S.armR.rotation.x = sw * 0.8; }
  S.g.rotation.x = R.ko > 0 ? -Math.PI / 2 : 0;
  S.mat.color.setHex(R.suit ? S.color : 0xf2f2ee);
  S.g.position.set(R.x, R.ko > 0 ? 0.3 : R.y, R.z); S.g.rotation.y = R.yaw + Math.PI;
}
