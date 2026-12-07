"use strict";
// ---------- shifts, the quota, upgrades, and the main loop ----------
const SHIFT_LEN = 300;   // 5 minutes
const quotaFor = d => 500 + (d - 1) * 450;
const shift = { day: 1, t: SHIFT_LEN, quota: quotaFor(1), earned: 0, bank: 0, done: 0, incidents: 0, kos: 0, phase: 'title', nextDel: 3, calm: 0 };
const up = { suit: false, scanner: false, shoes: false, pads: false };
const UPGRADES = [
  { k: 'suit', name: 'Lead-lined suits', price: 400, desc: 'Radiation knocks you out 4x slower' },
  { k: 'scanner', name: 'Turbo scanner', price: 300, desc: 'Scans in 1 second instead of 3' },
  { k: 'shoes', name: 'Sneakers', price: 250, desc: 'Everyone walks 20% faster' },
  { k: 'pads', name: 'Bubble-wrap gloves', price: 350, desc: 'Fragile things survive harder drops, and running with them' },
];
const game = { playing: () => shift.phase === 'shift', time: 0 };

function snapShift() { return Object.assign({}, shift, { up: Object.assign({}, up), ch: CHAMBERS.map(C => +C.an.toFixed(1)), cg: +CONTAM.gas.toFixed(2), cb: +CONTAM.burn.toFixed(2), dr: DOORS.map(D => [D.locked ? 1 : 0, D.want]) }); }
function applyShift(s) {
  const was = shift.phase;
  Object.assign(shift, s); Object.assign(up, s.up || {});
  if (!isHost()) { if (s.ch) s.ch.forEach((an, i) => CHAMBERS[i].an = an); if (s.cg !== undefined) { CONTAM.gas = s.cg; CONTAM.burn = s.cb; } if (s.dr) s.dr.forEach(([l, w], i) => { DOORS[i].locked = !!l; DOORS[i].want = w; }); }
  if (was !== shift.phase) phaseChanged(was);
}
function pushShift() { if (net.on && net.host) netSend({ type: 'shift', s: snapShift() }); }
function addEarn(d, why) {
  shift.earned += d; shift.bank += d;
  if (d < 0) shift.calm = 0;
  if (why) sendEv({ k: 'money', d, why });
  pushShift();
}
function hostBuy(k) {
  const U = UPGRADES.find(u => u.k === k);
  if (!U || up[k] || shift.bank < U.price) return;
  shift.bank -= U.price; up[k] = true;
  sendEv({ k: 'bought', name: U.name });
  pushShift();
}

// ---------- the day ----------
function startDay() {
  if (shift.phase === 'fired') Object.assign(shift, { day: 1, bank: 0 }), Object.assign(up, { suit: false, scanner: false, shoes: false, pads: false });
  else if (shift.phase === 'report') shift.day++;
  for (const it of [...items.values()]) removeItem(it);
  for (const p of puddles) scene.remove(p.m); puddles.length = 0; gasZones.length = 0;
  for (const C of CHAMBERS) { Object.assign(C, { an: 0, fail: false, item: 0 }); drawChamber(C, 'READY', 'sample on the table, use the scope', '#5fd8ff'); }
  Object.assign(CONTAM, { gas: 0, burn: 0, cool: 0 }); for (const D of DOORS) Object.assign(D, { locked: false, want: 0 }); shift.scans = [];
  Object.assign(shift, { t: SHIFT_LEN, quota: quotaFor(shift.day), earned: 0, done: 0, incidents: 0, kos: 0, phase: 'shift', nextDel: 3, calm: 0 });
  pushItems(); pushShift(); phaseChanged('report');
}
function hostShift(dt) {
  if (EMPTY_MAP) return;   // free roam: no deliveries, no clock
  shift.t -= dt; shift.calm += dt;
  shift.nextDel -= dt;
  const pool = Object.keys(HAZ).filter(k => HAZ[k].day <= shift.day);
  if (shift.nextDel <= 0) {
    if ([...items.values()].length < 6 + shift.day) {
      spawnItem(pick(pool), BELT.x0 + 0.6, BELT.top, BELT.z);
      sendEv({ k: 'deliver' }); pushItems();
    }
    shift.nextDel = Math.max(12, 30 - shift.day * 3) * rand(0.8, 1.2);
  }
  if (shift.t <= 0) {
    shift.t = 0;
    shift.phase = shift.earned >= shift.quota ? 'report' : 'fired';
    pushShift(); phaseChanged('shift');
  }
}
// every computer: show the right screen
function phaseChanged(was) {
  if (shift.phase === 'shift') {
    closeMenu();
    if (was !== 'shift' && EMPTY_MAP) { toast('🕗 SHIFT ' + FAC.shift + ' starts', 3); lockMouse(); }
    else if (was !== 'shift') { toast('☀️ DAY ' + shift.day + ' · quota $' + shift.quota.toLocaleString() + ' · deliveries come in at the RECEIVING DOCK', 5); lockMouse(); }
  } else if (shift.phase === 'report' || shift.phase === 'fired') {
    local.hold = 0; if (document.exitPointerLock) document.exitPointerLock();
    showReport();
  }
}
function showReport() {
  const ok = shift.phase === 'report';
  openMenu('<h1>' + (ok ? '✅ Day ' + shift.day + ' done!' : '📉 You\'re fired!') + '</h1>' +
    '<h2>' + (ok ? 'Quota met. The board is mildly impressed.' : 'You missed the quota. Security will escort you out (gently).') + '</h2>' +
    '<div class="stats"><div><b>$' + shift.earned.toLocaleString() + '</b> earned (quota $' + shift.quota.toLocaleString() + ')</div><div><b>' + shift.done + '</b> hazards neutralized</div>' +
    '<div><b>' + shift.incidents + '</b> incidents</div><div><b>' + shift.kos + '</b> times someone got knocked out</div><div>Lab bank: <b>$' + shift.bank.toLocaleString() + '</b></div></div>' +
    (ok ? shopHTML() : '') +
    (isHost() ? '<button id="next">' + (ok ? 'Start day ' + (shift.day + 1) + ' (quota $' + quotaFor(shift.day + 1).toLocaleString() + ')' : 'Start over from day 1') + '</button>' : '<p class="dim">Waiting for the host to start the next shift...</p>'));
  wireShop();
  if ($('next')) $('next').onclick = () => intent({ type: 'next' });
}
function shopHTML() {
  return '<h3>Lab supply (shared bank: $' + shift.bank.toLocaleString() + ')</h3>' + UPGRADES.map(u => '<div class="up' + (up[u.k] ? ' owned' : '') + '" data-k="' + u.k + '"><b>' + u.name + '</b> ' + (up[u.k] ? '✓ owned' : '$' + u.price) + '<div class="dim">' + u.desc + '</div></div>').join('');
}
function wireShop() { for (const el of document.querySelectorAll('.up')) el.onclick = () => { const U = UPGRADES.find(u => u.k === el.dataset.k); if (up[U.k]) return; if (shift.bank < U.price) { toast('Not enough money in the lab bank', 2); sfx.buzz(); return; } intent({ type: 'buy', k: U.k }); setTimeout(() => { if ($('menu').style.display === 'block') { if (shift.phase === 'shift') openShop(); else showReport(); } }, 250); }; }
function openShop() {
  if (document.exitPointerLock) document.exitPointerLock();
  openMenu('<h1>Supply terminal</h1>' + shopHTML() + '<button id="close">Back to work</button>');
  wireShop(); $('close').onclick = () => { closeMenu(); lockMouse(); };
}
// ---------- the control room phone: the protocol, the lab results, and calls to the team ----------
let phoneTab = 'results';
function openPhone() {
  if (document.exitPointerLock) document.exitPointerLock();
  const scans = (shift.scans || []).slice().reverse();
  const tabs = '<div class="row" style="justify-content:flex-start"><button class="' + (phoneTab === 'results' ? '' : 'alt') + '" id="tR">Lab results</button><button class="' + (phoneTab === 'proto' ? '' : 'alt') + '" id="tP">Protocol</button></div>';
  const body = phoneTab === 'results'
    ? (scans.length ? scans.map(s => '<div class="up"><b>Sample #' + s.n + '</b> is <b>' + HAZ[s.t].name + '</b> → <b style="color:#5fd85a">' + MACH[HAZ[s.t].machine].name + '</b><div class="dim">' + HAZ[s.t].tip + '</div></div>').join('') : '<p class="dim">No results yet. Someone has to put a sample under a microscope in the CONTAMINATION room.</p>')
    : Object.values(HAZ).map(H => '<div class="up"><b>' + H.name + '</b> → <b style="color:#5fd85a">' + MACH[H.machine].name + '</b><div class="dim">how to spot it: ' + H.sign + ' · ' + H.tip + '</div></div>').join('');
  openMenu('<h1>📞 Control room phone</h1><h2>Only this phone has the results. Tell your team where each sample goes.</h2>' + tabs + body +
    '<h3>Call the team</h3><div class="row" style="justify-content:flex-start"><input id="callTxt" maxlength="80" placeholder="e.g. sample 3 goes in the CRYO FREEZER" style="width:70%"><button id="callBtn">Send</button></div><button class="alt" id="close">Hang up</button>');
  $('tR').onclick = () => { phoneTab = 'results'; openPhone(); }; $('tP').onclick = () => { phoneTab = 'proto'; openPhone(); };
  const send = () => { const t = $('callTxt').value.trim(); if (!t) return; showCall(local.name, t); netSend({ type: 'call', name: local.name, text: t }); $('callTxt').value = ''; };
  $('callBtn').onclick = send; $('callTxt').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') send(); };
  $('close').onclick = () => { closeMenu(); lockMouse(); };
}
function showCall(name, text, from) { toast('📞 ' + name + (from ? ' (' + (from === 'CONTAMINATION' ? 'lab' : from.toLowerCase()) + ')' : '') + ': ' + text, 6); tone('sine', 1200, 1200, 0.08, 0.15); tone('sine', 1500, 1500, 0.08, 0.15, 0.12); }
function openLocks() {
  if (document.exitPointerLock) document.exitPointerLock();
  openMenu('<h1>🔒 Door control</h1><h2>Lock or unlock any door from here. Locked doors stop people and goo. The contamination door also locks from the locker room side.</h2>' +
    '<div class="row"><button id="unlockAll">🔓 Unlock all</button><button id="lockAll" class="alt">🔒 Lock all</button></div>' +
    DOORS.map(D => '<div class="up" data-d="' + D.id + '"><b>' + D.name + '</b> ' + (D.locked ? '🔒 LOCKED' : '🔓 open') + '<div class="dim">click to ' + (D.locked ? 'unlock' : 'lock') + '</div></div>').join('') + '<button class="alt" id="close">Done</button>');
  for (const el of document.querySelectorAll('.up[data-d]')) el.onclick = () => { intent({ type: 'lockdoor', id: el.dataset.d }); setTimeout(openLocks, 150); };
  $('unlockAll').onclick = () => { for (const D of DOORS) if (D.locked) intent({ type: 'lockdoor', id: D.id }); setTimeout(openLocks, 150); };
  $('lockAll').onclick = () => { for (const D of DOORS) if (!D.locked) intent({ type: 'lockdoor', id: D.id }); setTimeout(openLocks, 150); };
  $('close').onclick = () => { closeMenu(); lockMouse(); };
}
function openMenu(html) { $('menu').innerHTML = html; $('menu').style.display = 'block'; }
function closeMenu() { $('menu').style.display = 'none'; }

// ---------- what happened (every computer shows it) ----------
let shake = 0;
function near(e, r = 14) { return Math.hypot(e.x - local.pos.x, e.z - local.pos.z) < r; }
function addPuddle(x, z, s, foam, y = 0, water = false) {   // water: from the factory hose
  const m = new THREE.Mesh(new THREE.CircleGeometry(s, 18), new THREE.MeshPhongMaterial({ color: water ? 0x4a9fe0 : foam ? 0xf4f8ff : 0x6adf2a, emissive: water ? 0x0a2a4a : foam ? 0x222222 : 0x1a5a0a, transparent: true, opacity: water ? 0.6 : 0.8, shininess: 100, depthWrite: !water }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.012 + puddles.length * 0.0004, z); scene.add(m);
  puddles.push({ x, z, s, s0: s, m, t: 0, foam, y, water });
  if (puddles.length > 40) { scene.remove(puddles[0].m); puddles.shift(); }
}
function handleEv(e) {
  if (e.k && e.k.startsWith('f_')) { factoryEv(e); return; }
  const me = local.pos, at = V3(e.x || 0, e.y || 0, e.z || 0), d = Math.hypot((e.x || 0) - me.x, (e.z || 0) - me.z);
  switch (e.k) {
    case 'thud': if (d < 10) sfx.thud(); break;
    case 'deliver': toast('📦 Delivery at the RECEIVING DOCK', 2); tone('square', 520, 520, 0.12, 0.12); tone('square', 390, 390, 0.2, 0.12, 0.15); break;
    case 'puddle': addPuddle(e.x, e.z, e.s, false, e.y || 0); break;
    case 'hiss': if (d < 8) sfx.hiss(); break;
    case 'tele': if (d < 12) sfx.giggle(); burst(at, 0xb05aff, 14, 2, 0.1, 0.8); burst(V3(e.x2, 0.6, e.z2), 0xb05aff, 14, 2, 0.1, 0.8); if (d < 8) toast('👧 The doll... moved.', 2); break;
    case 'escape': burst(at.clone().setY(at.y + 0.4), 0xb08a58, 14, 3, 0.1, 0.8); noise(0.25, 0.4, 1200); sfx.slurp(); toast('⚠ ' + (e.why ? e.why + ' ' : '') + HAZ[e.t].name + ' is LOOSE!', 3); break;
    case 'analyze': { const C = CHAMBERS[e.i]; if (!isHost()) C.an = 1; drawChamber(C, 'LOOKING... #' + e.n, e.toxic ? '☣ TOXIC GAS!' : 'stand back', e.toxic ? '#9fff5a' : '#ffd23f'); tone('sine', 400, 900, 0.6, 0.15); if (e.toxic) sfx.hiss(); break; }
    case 'say': { const C = CHAMBERS[e.i]; drawChamber(C, e.a, e.b, e.col); sfx.click(); if (Math.hypot(C.cx - me.x, C.cz - me.z) < 6) toast(e.a + ': ' + e.b, 2); break; }
    case 'say0': toast(e.text, 2); sfx.buzz(); break;
    case 'ctl': { const C = CONTROLS[e.i]; if (C) C.act(); break; }
    case 'fault': plantFault(e.f); break;
    case 'rod': rodEv(e); break;
    case 'rx': if (!isHost()) { Object.assign(RX, e.s); if (e.plan) PLAN = e.plan; if (e.loose) looseSync(e.loose); } break;
    case 'rdrop': rodDropEv(e); break;
    case 'rpick': rodPickEv(e); break;
    case 'coreIn': coreInEv(e); break;
    case 'coreOut': coreOutEv(e); break;
    case 'shaft': shaftEv(e); break;
    case 'light': setRoomLight(e.room, e.on); break;
    case 'alarm': setAlarm(e.on); toast(e.on ? '🚨 LOCKDOWN' : 'Lockdown over', 2.5); break;
    case 'lock': { const D = DOOR[e.id]; D.locked = e.on; if (e.on && D.heavy) D.want = 0; tone('square', e.on ? 300 : 700, e.on ? 200 : 900, 0.15, 0.15); if (Math.hypot(D.home.x - me.x, D.home.z - me.z) < 10 || inRoom('CONTROL ROOM', me.x, me.z)) toast((e.on ? '🔒 ' : '🔓 ') + D.name + (e.on ? ' locked' : ' unlocked'), 2); break; }
    case 'heavy': DOOR.contam.want = e.open; noise(1.2, 0.3, 150); break;
    case 'denied': sfx.buzz(); toast('🔒 Locked from the outside!', 2); break;
    case 'burnstart': CONTAM.burn = 6; DOOR.contam.want = 0; DOOR.contam.locked = true; for (let k = 0; k < 10; k++) tone('square', 880, 660, 0.25, 0.14, k * 0.6); toast('🔥 ROOM INCINERATION IN 6 SECONDS · GET OUT OF CONTAMINATION!', 5); break;
    case 'burned': sfx.boom(); noise(3, 0.6, 600); shake = Math.max(shake, inRoom('LOCKER ROOM', me.x, me.z) || inRoom('CONTAMINATION', me.x, me.z, me.y) ? 0.5 : 0.15); if (inRoom('CONTAMINATION', me.x, me.z, me.y)) knock(local.suit ? 'INCINERATED (the suit did not help)' : 'INCINERATED', 15); toast('🔥 Contamination room incinerated' + (e.n ? ': ' + e.n + ' thing' + (e.n > 1 ? 's' : '') + ' destroyed' : ''), 4); break;
    case 'burnout': DOOR.contam.locked = false; toast('Contamination room cooled down. Door unlocked.', 2.5); break;
    case 'gas': gasZones.push({ x: e.x, z: e.z, r: e.r, life: e.life, t: 0 }); break;
    case 'breach': { const C = CHAMBERS[e.i]; drawChamber(C, '!! SAMPLE BROKE OUT !!', 'lock the door · incinerate?', '#ff5a4a'); burst(V3(e.x, 1.5, e.z), 0x111111, 30, 5, 0.1, 1.2); noise(0.8, 0.8, 3000); sfx.buzz(); shake = Math.max(shake, 0.3);
      for (let k = 0; k < 6; k++) tone('square', 880, 660, 0.25, 0.12, k * 0.35);
      toast('🚨 CONTAINMENT BREACH in the CONTAMINATION ROOM!' + (e.gas ? ' Toxic gas!' : ''), 4); break; }
    case 'wriggle': if (e.who === local.id) { local.hold = 0; toast('🫧 The blob wriggled free!', 2); } sfx.slurp(); break;
    case 'gobble': sfx.slurp(); if (e.who === local.id) knock('THE GOO GOT YOU', 10, at, 3); break;
    case 'scan': { const C = CHAMBERS[e.i]; C.an = 0; drawChamber(C, 'SAMPLE #' + e.n + ' DONE', 'result sent to the CONTROL ROOM', '#5fd85a'); if (!isHost()) shift.scans = (shift.scans || []).concat([{ n: e.n, t: e.t }]); sfx.ding(); if (inRoom('CONTROL ROOM', me.x, me.z)) toast('📞 New result: sample #' + e.n + ' is ' + HAZ[e.t].name + ' → ' + MACH[HAZ[e.t].machine].name, 4); else if (Math.hypot(C.cx - me.x, C.cz - me.z) < 8) toast('🔬 Sample #' + e.n + ' done. The result is on the CONTROL ROOM phone.', 3); break; }
    case 'mstart': { const m = MACH[e.m]; const dd = Math.hypot(m.x - me.x, m.z - me.z); if (dd < 14) ({ incinerator: sfx.whoosh, acid: sfx.fizz, cryo: sfx.freeze, crusher: sfx.crunch, vault: sfx.thud })[e.m](); m.busy = 2.5; break; }
    case 'done': { const m = MACH[e.m]; m.busy = 0; popup('+$' + e.pay + ' NEUTRALIZED', V3(m.x, 2.2, m.z), '#5fd85a'); burst(V3(m.x, 1.4, m.z), m.color, 24, 3, 0.1, 1); sfx.ding(); toast('✅ ' + e.name + ' neutralized: +$' + e.pay, 2.5); break; }
    case 'boom': burst(at, 0xff8a1a, 40, 8, 0.2, 1.2); burst(at, 0x555555, 25, 4, 0.3, 1.8, 3, 1); sfx.boom(); shake = Math.max(shake, d < 15 ? 0.6 : 0.2); if (d < e.r) knock('BLOWN UP', 9, at, 9); break;
    case 'zap': burst(at, 0x5fd8ff, 30, 6, 0.06, 0.5); sfx.zap(); zapLines(at, e.r); if (d < e.r) knock('ZAPPED', 6, at, 3); break;
    case 'freeze': burst(at, 0xe8f8ff, 40, 5, 0.12, 1.4, 1, 1); sfx.freeze(); if (d < e.r) knock('FROZEN SOLID', 7); break;
    case 'foam': burst(at, 0xffffff, 40, 4, 0.25, 2, 2, 2); sfx.fizz(); for (let i = 0; i < 7; i++) addPuddle(e.x + rand(-2.5, 2.5), e.z + rand(-2.5, 2.5), rand(0.6, 1.2), true, (e.y || 1.2) - 1.2); if (d < e.r) knock('BURIED IN FOAM', 4); break;
    case 'splat': burst(at, 0x7cff3a, 40, 6, 0.12, 1.2); sfx.crunch(); for (let i = 0; i < 4; i++) addPuddle(e.x + rand(-2, 2), e.z + rand(-2, 2), rand(0.5, 0.9), false, (e.y || 1.2) - 1.2); if (d < e.r) knock('SPLATTED', 6, at, 4); break;
    case 'rad': burst(at, 0x2aff3a, 50, 7, 0.1, 1.5); tone('sine', 200, 1200, 0.8, 0.2); if (d < e.r) { if (up.suit) toast('☢ Your lead-lined suit took the hit!', 2); else knock('RADIATION NAP', 8); } break;
    case 'spit': sfx.buzz(); burst(at, 0xff3333, 16, 3, 0.1, 0.8); if (d < 14) toast('❌ The machine spat it back out!', 2.5); break;
    case 'money': if (e.d < 0) { sfx.buzz(); toast('💸 ' + e.why, 3.5); } break;
    case 'bought': sfx.ding(); toast('🛒 Bought: ' + e.name + ' (for the whole crew)', 3); break;
    case 'kotell': if (e.who !== local.id) { const R = remotes.get(e.who); if (R) popup('💫 ' + e.why, V3(R.x, 2.2, R.z), '#ff8a3d'); } break;
  }
}
const zapGeo = [];
function zapLines(at, r) {
  for (let i = 0; i < 6; i++) {
    const pts = [at.clone()]; let p = at.clone(); const a = rand(0, Math.PI * 2);
    for (let k = 0; k < 6; k++) { p = p.clone().add(V3(Math.cos(a) * r / 6 + rand(-0.3, 0.3), rand(-0.3, 0.2), Math.sin(a) * r / 6 + rand(-0.3, 0.3))); pts.push(p); }
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xbff4ff })); scene.add(l); zapGeo.push({ l, t: 0 });
  }
}

// ---------- HUD and the quota board ----------
let boardKey = '';
function updateHUD() {
  if (EMPTY_MAP) { const hh = Math.floor(FAC.clock / 60), mm = Math.floor(FAC.clock % 60); $('hud').innerHTML = '<b>SHIFT ' + FAC.shift + '</b> · 🕗 ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + '<br><b style="color:' + (FAC.money < 0 ? '#ff5a4a' : '#5fd85a') + ';font-size:22px">$' + FAC.money + '</b><br>' + (BARE_MAP ? facHud() : plantHud()) + (ALARM.on ? ' · <b style="color:#ff5a4a">LOCKDOWN</b>' : '') + '</span>'; $('focus').innerHTML = focusText(); return; }
  const m = Math.floor(shift.t / 60), s = Math.floor(shift.t % 60);
  const met = shift.earned >= shift.quota;
  $('hud').innerHTML = '<b>DAY ' + shift.day + '</b> · ⏱ ' + m + ':' + String(s).padStart(2, '0') +
    '<br><span style="color:' + (met ? '#5fd85a' : '#ffd23f') + '">$' + shift.earned.toLocaleString() + ' / $' + shift.quota.toLocaleString() + '</span> quota' +
    '<br><span class="dim">Lab bank $' + shift.bank.toLocaleString() + (Object.values(up).some(Boolean) ? ' · ' + UPGRADES.filter(u => up[u.k]).map(u => u.name).join(', ') : '') + '</span>';
  const key = [shift.day, m, s, shift.earned, shift.quota].join();
  if (key !== boardKey) {
    boardKey = key;
    const c = boardCanvas.getContext('2d'), W = 768, H = 384;
    c.fillStyle = '#071018'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#5fd8ff'; c.font = 'bold 44px monospace'; c.fillText('DAY ' + shift.day, 30, 60); c.textAlign = 'right'; c.fillText(m + ':' + String(s).padStart(2, '0'), W - 30, 60); c.textAlign = 'left';
    c.fillStyle = '#fff'; c.font = 'bold 40px monospace'; c.fillText('QUOTA  $' + shift.quota.toLocaleString(), 30, 150); c.fillText('EARNED $' + shift.earned.toLocaleString(), 30, 210);
    c.fillStyle = '#222'; c.fillRect(30, 250, W - 60, 50); c.fillStyle = met ? '#5fd85a' : '#ffd23f'; c.fillRect(30, 250, (W - 60) * clamp(shift.earned / shift.quota, 0, 1), 50);
    c.fillStyle = '#aaa'; c.font = '26px monospace'; c.fillText(met ? 'QUOTA MET. KEEP GOING FOR THE BANK.' : 'NEUTRALIZE HAZARDS TO MEET QUOTA', 30, 345);
    boardTex.needsUpdate = true;
  }
  $('focus').innerHTML = game.playing() ? focusText() : '';
}

// ---------- main loop ----------
let last = performance.now(), sendT = 0, itemsT = 0, shiftT = 0, calmShown = -1;
// one part of the game going wrong mustn't stop everything (before, any error froze the screen): each part runs on its own,
// and the first time something breaks it says so in red at the bottom left (send a screenshot of it)
const GAME_ERRS = new Set();
function safe(name, f) {
  try { f(); } catch (e) {
    const at = ((e && e.stack) || '').split('\n').find(l => /\.js:\d+/.test(l)) || '', where = (at.match(/([\w-]+\.js:\d+)/) || [''])[0];
    const key = name + ': ' + (e && e.message) + (where ? ' (' + where + ')' : '');
    if (GAME_ERRS.has(key)) return; GAME_ERRS.add(key); console.error(e);
    let d = document.getElementById('gameerr'); if (!d) { d = document.createElement('div'); d.id = 'gameerr'; d.style.cssText = 'position:fixed;left:8px;bottom:40px;max-width:60%;color:#ff6b6b;font:12px monospace;background:rgba(0,0,0,0.6);padding:4px 6px;z-index:50;pointer-events:none;white-space:pre-wrap'; document.body.appendChild(d); }
    d.textContent = '⚠ game error · ' + [...GAME_ERRS].slice(-4).join('\n⚠ ');
  }
}
function step(dt) {
  game.time += dt;
  if (isHost()) {
    if (shift.phase === 'shift') safe('shift', () => hostShift(dt));
    safe('items', () => hostItems(dt));
    itemsT -= dt; if (itemsT <= 0) { itemsT = 0.1; safe('sync items', pushItems); }
    shiftT -= dt; if (shiftT <= 0) { shiftT = 0.5; safe('sync shift', pushShift); }
  }
  safe('you', () => updateLocal(dt));
  safe('factory', () => facStep(dt));
  safe('focus', findFocus);
  safe('items', () => renderItems(dt, game.time));
  safe('machines', () => { animMachines(game.time); animDecor(game.time); });
  safe('rooms', () => { animChambers(dt, game.time); animDoors(dt); });
  safe('security', () => {
    const loose = [...items.values()].filter(it => !it.cr && !it.bin && !it.locked);
    updateSecurity(dt, game.time, loose);
    $('breach').style.display = loose.length && game.playing() ? 'block' : 'none'; $('breach').textContent = '🚨 CONTAINMENT BREACH: ' + loose.length + ' goo loose · check the SECURITY cameras';
  });
  safe('players', () => updateRemotes(dt));
  safe('effects', () => { updateParts(dt); updatePops(dt); for (let i = zapGeo.length - 1; i >= 0; i--) { zapGeo[i].t += dt; if (zapGeo[i].t > 0.25) { scene.remove(zapGeo[i].l); zapGeo.splice(i, 1); } } });
  sendT -= dt; if (sendT <= 0) { sendT = 0.066; safe('send', sendState); }
  safe('hud', () => {
    const mins = Math.floor(shift.calm / 60); if (mins !== calmShown) { calmShown = mins; drawIncidents(mins); }
    if (shake > 0) { shake = Math.max(0, shake - dt); camera.position.x += rand(-1, 1) * shake * 0.15; camera.position.y += rand(-1, 1) * shake * 0.15; }
    updateHUD();
  });
}
function frame(now) {
  requestAnimationFrame(frame);   // first, so nothing below can stop the next frame
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!window.MANUAL) { step(dt); safe('draw', () => renderer.render(scene, camera)); }
}

// ---------- start ----------
function titleScreen() {
  $('title').style.display = 'flex';
  const nm = localStorageGet('hwc-name'); if (nm) $('name').value = nm;
  const go = () => { local.name = ($('name').value || 'Scientist').slice(0, 14); localStorageSet('hwc-name', local.name); $('title').style.display = 'none'; };
  $('solo').onclick = () => { go(); audio(); startDay(); };
  $('host').onclick = () => { go(); audio(); hostGame(() => startDay()); };
  $('join').onclick = () => { const code = $('code').value; if (code.length < 4) { $('code').focus(); return; } go(); audio(); joinGame(code); };
}
function localStorageGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function localStorageSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
async function boot() {
  const [hl, shelf, br, cc, hz, wk] = await Promise.all(['hanglight', 'shelf', 'breaker', 'cctv', 'hazmat', 'worker2'].map(glbFromBase64));
  if (hz && window.THREE.SkeletonUtils) { CHAR.haz = charFrom(hz, 1.8, { idle: 7, walk: 5, run: 1 }); PREFAB.hazmat = () => { const c = charClone(CHAR.haz); c.mixer.clipAction(CHAR.haz.clips[3] || CHAR.haz.clips[0]).play(); c.mixer.update(0.01); return c.g; }; }
  if (wk && window.THREE.SkeletonUtils) CHAR.coat = charFrom(wk, 1.9, {}, true);   // the cartoon worker: no animations of its own, it walks by swinging its bones (charWalk)
  if (hl) PREFAB.hanglight = fit(hl.scene, 0.75, Math.PI / 2);
  if (shelf) PREFAB.shelf = fit(shelf.scene, 2.0);
  if (br) PREFAB.breaker = fit(br.scene, 1.1);
  if (cc) PREFAB.cctv = fit(cc.scene, 0.55, -Math.PI / 2);
  const [dd, ds] = await Promise.all(['doordouble', 'doorsingle'].map(glbFromBase64));
  if (dd) DOOR_MODELS.double = dd.scene; if (ds) DOOR_MODELS.single = ds.scene;
  buildDoors();
  const [kp, sc] = await Promise.all(['keypad', 'seccam'].map(glbFromBase64));
  buildAlarmGear(kp, sc);
  // (your lab.blend mesh can be shown instead with: const lm = await glbFromBase64('labmap'); if (lm) useLabMap(lm.scene);)
  decorate();
  await placeProps(); buildFactory();   // the hoop factory (js/factory.js) after your downloaded lights, doors, window, consoles, phone and speakers (js/props.js)
  pixelArt();   // chunky pixel-art textures everywhere (js/core.js)
  camera.position.set(0, 1.6, 6); camera.rotation.set(0, 0, 0);
  $('loading').style.display = 'none';
  titleScreen();
  requestAnimationFrame(frame);
}
boot();
