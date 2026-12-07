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
  if (e.code === 'KeyF') openCrate();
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
function ragStart(vx, vz, s, by) {
  if (local.ko > 0) return;
  const l = Math.hypot(vx, vz) || 1;
  if (!local.rag) { dropHeld(0.5); if (BALL.held) ballLetGo(1, 0); }   // whatever you had goes flying
  local.rag = { t: RAG_T, e: 0, dx: vx / l, dz: vz / l };
  local.push.x += vx / l * Math.min(4, s * 0.45); local.push.z += vz / l * Math.min(4, s * 0.45);
  sfx.thud(); toast('🏀 BONK! ' + (by ? by + ' got you' : 'Hit by a ball'), 1.8);
}
// ---------- every frame ----------
function updateLocal(dt) {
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
  const fl = floorAt(p.x, p.z, p.y); if (p.y <= fl) { p.y = fl; local.vy = 0; local.air = false; } else if (fl > 0 && p.y - fl < 0.6 && local.vy <= 0) { p.y = fl; local.vy = 0; local.air = false; }
  pushOut(p, 0.35, p.y);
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
  const rag = R.rg && R.rg[0] > 0, air = !rag && Math.abs(c.vy) > 1.3 && !(R.ko > 0), sp = R.ko > 0 || rag ? 0 : R.speed || 0, run = sp > 4;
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
    if (carry === 2) { T.al = [-0.7, -0.8, 1.5]; T.ar = [0.7, 0.8, 1.5]; T.fl = [0, 0]; T.fr = [0, 0]; }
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
    if (R.rg && R.rg[0] > 0) {   // knocked flat: tip over the way they were hit, about their feet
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
