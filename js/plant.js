"use strict";
// ---------- the power plant: an open reactor core in the big hall downstairs, run from the control room upstairs ----------
// The core is a 4x4 grid of slots in the hall floor. You carry FUEL RODS (fuel rack, west wall) and CONTROL RODS (control rack,
// east wall) by hand and drop them into the holes. Which holes take control rods changes every game: only the LOADING PLAN screen
// in the control room shows it, so someone up there has to tell the people down here.
// Fuel makes heat and power, control rods next to it calm it down. Fuel in a red slot makes a hot spot. Fuel burns out: carry the
// spent rods to the SPENT FUEL POOL (south wall) and load fresh ones. Pumps carry the heat away. Things break: go fix them.
const GRID = 4, PITCH = 1.1;
function randomPlan() {   // one control rod in every row and every column, the rest fuel
  const c = [...Array(GRID).keys()];
  for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
  let s = ''; for (let r = 0; r < GRID; r++) for (let k = 0; k < GRID; k++) s += c[r] === k ? 'C' : 'F'; return s;
}
let PLAN = randomPlan();   // the loading plan, row by row from the north. The host's plan wins (sent with 'rx').
const slotName = i => 'ABCD'[i % GRID] + (Math.floor(i / GRID) + 1);
const slotPos = i => ({ x: ((i % GRID) - (GRID - 1) / 2) * PITCH, z: (Math.floor(i / GRID) - (GRID - 1) / 2) * PITCH });
const RX = { core: [], burn: [], temp: 40, intro: 4, power: 0, demand: 400, turbine: true, breaker: true, scram: 0, pumpsOk: [true, true], leak: false,
  inj: 0, injCool: 0, melt: 0, short: 0, faultT: 50, fix: {}, auto: false, warned: 0, syncT: 3, earnT: 0, slotHeat: [] };
// the core starts EMPTY: no fuel, no control rods. Load it by hand following the plan screen.
for (let i = 0; i < GRID * GRID; i++) { RX.core.push(0); RX.burn.push(0); RX.slotHeat.push(0); }
// what you are carrying: null, { t: 1 (fuel), b: burn } or { t: 2 } (control). The rod hangs off your hands on a spring (hp, hv).
const ROD = { hand: null, mesh: null, mats: {}, hp: null, hv: null, make: null };
const ROD_R = 0.12, ROD_L = 1.3, HOLE_R = 0.2, ROD_IN = 0.35 - ROD_L;   // fat rods; a loaded rod sticks 0.35 m out of the floor
const PLANT = { glow: [], light: null, rods: [], steam: [], pumps: [], valve: null, breaker: null, hum: null, humT: 0, flash: null, loose: [], looseN: 0 };
const FAULT_INFO = {
  pump0: { name: 'COOLANT PUMP 1 JAMMED', where: 'the PUMP ROOM (upstairs, north-east)' },
  pump1: { name: 'COOLANT PUMP 2 JAMMED', where: 'the PUMP ROOM (upstairs, north-east)' },
  leak: { name: 'STEAM LEAK', where: 'the REACTOR HALL (west wall valve)' },
  breaker: { name: 'TURBINE BREAKER TRIPPED', where: 'the SWITCHGEAR room (upstairs, west)' },
};
const pumpSwitch = i => CONSOLE.switches.find(s => s.SW.name === 'PUMP ' + (i + 1));
const pumpRunning = i => { const s = pumpSwitch(i); return !!(s && s.SW.on) && RX.pumpsOk[i]; };
const faultOn = f => f === 'pump0' ? !RX.pumpsOk[0] : f === 'pump1' ? !RX.pumpsOk[1] : f === 'leak' ? RX.leak : !RX.breaker;
const spentCount = () => RX.core.filter((v, i) => v === 1 && RX.burn[i] >= 1).length;
const wrongCount = () => RX.core.filter((v, i) => v && v !== (PLAN[i] === 'F' ? 1 : 2)).length;
const handName = h => !h ? '' : h.t === 2 ? 'a control rod' : h.b >= 1 ? 'a SPENT fuel rod' : 'a fuel rod (' + Math.round((1 - h.b) * 100) + '% left)';
function plantHud() {
  const tc = RX.temp < 550 ? '#5fd85a' : RX.temp < 650 ? '#ffd23f' : '#ff5a4a', pc = RX.power >= RX.demand * 0.9 ? '#5fd85a' : '#ffd23f';
  const faults = Object.keys(FAULT_INFO).filter(faultOn).length, sp = spentCount(), wr = wrongCount();
  return '<span class="dim">⚛ core <b style="color:' + tc + '">' + Math.round(RX.temp) + '°C</b> · ⚡ <b style="color:' + pc + '">' + Math.round(RX.power) + '</b> / ' + Math.round(RX.demand) + ' MW' +
    (RX.scram > 0 ? ' · <b style="color:#ff5a4a">SCRAM</b>' : '') + (faults ? '<br><b style="color:#ff7a50">⚠ ' + faults + ' fault' + (faults > 1 ? 's' : '') + '</b>' : '') +
    (sp ? '<br><b style="color:#ffb040">☢ ' + sp + ' spent fuel rod' + (sp > 1 ? 's' : '') + '</b>' : '') + (wr ? '<br><b style="color:#ff7a50">✖ ' + wr + ' rod' + (wr > 1 ? 's' : '') + ' in the wrong slot</b>' : '') +
    (ROD.hand ? '<br>🖐 carrying <b>' + handName(ROD.hand) + '</b>' : '');
}

// ---------- rods: carry them by hand, drop them in the core ----------
function rodSet(i, v, b) { intent({ type: 'rod', i, v, b: b || 0 }); }   // the host checks it and tells everyone
function hostRod(m) { if ((m.v === 0) !== (RX.core[m.i] === 0)) sendEv({ k: 'rod', i: m.i, v: m.v, b: m.b }); }
function rodEv(e) { RX.core[e.i] = e.v; RX.burn[e.i] = e.b || 0; noise(0.35, 0.1, e.v ? 500 : 900); tone('square', e.v ? 300 : 520, e.v ? 180 : 700, 0.12, 0.05); }
function slotAct(i) {
  const v = RX.core[i], h = ROD.hand, n = slotName(i);
  if (!h) {
    if (!v) { toast('Hole ' + n + ' is empty · the LOADING PLAN screen in the control room says what goes here', 2.5); return; }
    if (RX.temp > 650 && v === 2) { toast('Too hot to pull a control rod out now!', 2); return; }
    ROD.hand = v === 1 ? { t: 1, b: RX.burn[i] } : { t: 2 }; rodSet(i, 0);
    toast('Pulled ' + handName(ROD.hand) + ' out of ' + n, 1.5); return;
  }
  if (v) { toast('Hole ' + n + ' is taken · take its rod out first (empty-handed)', 2); return; }
  rodSet(i, h.t, h.b); const was = h; ROD.hand = null;
  const ok = (was.t === 1) === (PLAN[i] === 'F');
  toast(was.t === 1 && was.b >= 1 ? 'That fuel is spent · it makes no power, swap it' : (was.t === 1 ? 'Fuel rod' : 'Control rod') + ' dropped into ' + n + (ok ? '' : ' · check the plan screen!'), ok ? 1.5 : 2.5);
}
function slotLabel(i) {
  const v = RX.core[i], h = ROD.hand, n = slotName(i);
  const what = !v ? 'empty' : v === 2 ? 'control rod' : RX.burn[i] >= 1 ? 'SPENT fuel' : 'fuel ' + Math.round((1 - RX.burn[i]) * 100) + '%';
  const head = '☢ HOLE ' + n + ' · ' + what + '<br><span class="k">E</span> ';
  return head + (!h ? (v ? 'pull the rod out' : '(bring a rod)') : v ? '(slot taken)' : 'drop in ' + handName(h));
}
function rackAct(kind) {
  const h = ROD.hand;
  if (kind === 'fuel') {
    if (!h) { ROD.hand = { t: 1, b: 0 }; addMoney(-25, 'fresh fuel rod'); toast('Took a fresh fuel rod (-$25)', 1.5); noise(0.3, 0.1, 700); return; }
    if (h.t === 1 && h.b < 0.02) { ROD.hand = null; addMoney(25, 'fuel rod returned'); toast('Fuel rod back on the rack', 1.2); return; }
    toast(h.t === 2 ? 'Control rods go on the CONTROL ROD rack (east wall)' : 'Used fuel can\'t go back · put it in the core or the SPENT FUEL POOL', 2.5); return;
  }
  if (kind === 'ctrl') {
    if (!h) { ROD.hand = { t: 2 }; toast('Took a control rod', 1.2); noise(0.3, 0.1, 700); return; }
    if (h.t === 2) { ROD.hand = null; toast('Control rod back on the rack', 1.2); return; }
    toast('Fuel doesn\'t go here', 1.5); return;
  }
  // the spent fuel pool
  if (!h) { toast('The SPENT FUEL POOL · drop used fuel rods in here', 2); return; }
  if (h.t === 2) { toast('Control rods go back on their rack (east wall)', 2); return; }
  ROD.hand = null; noise(1.0, 0.2, 300); tone('sine', 300, 120, 0.6, 0.06);
  if (h.b >= 1) { addMoney(5, 'spent fuel stored'); toast('☢ Spent fuel rod stored in the pool (+$5)', 2); } else toast('Dumped a fuel rod that still had ' + Math.round((1 - h.b) * 100) + '% left', 2.5);
}
// ---------- holding rods with physics ----------
// The rod in your hands hangs off a spring in front of you: it lags when you turn, sways when you walk and stops at walls.
// Q (or right click) lets go of it, Click throws it. A loose rod falls, tips over, rolls a little and lies on the floor
// until someone picks it up with E. The host numbers loose rods and tells everyone when one is dropped or picked up.
const holdPoint = () => camera.position.clone().add(V3(0.28, -0.48, -0.95).applyQuaternion(camera.quaternion));
function rodLetGo(throwIt) {
  const h = ROD.hand; if (!h || !ROD.hp) return;
  const f = camera.getWorldDirection(V3()), v = ROD.hv.clone().multiplyScalar(0.5);
  if (throwIt) v.add(f.multiplyScalar(6.5)).add(V3(0, 1.8, 0)); else v.add(f.multiplyScalar(0.8));
  const q = ROD.mesh.holder.quaternion, up = V3(0, 1, 0).applyQuaternion(q);
  ROD.hand = null;
  intent({ type: 'rdrop', t: h.t, b: h.b || 0, x: ROD.hp.x, y: ROD.hp.y, z: ROD.hp.z, vx: v.x, vy: v.y, vz: v.z, ux: up.x, uy: up.y, uz: up.z, spin: throwIt ? 5 : 1.5 });
  if (throwIt) sfx.whoosh();
}
function hostRodDrop(m) { sendEv(Object.assign({}, m, { k: 'rdrop', id: ++PLANT.looseN, type: undefined })); }
function hostRodPick(pid, m) { if (PLANT.loose.some(L => L.id === m.id)) sendEv({ k: 'rpick', id: m.id, who: pid }); }
function looseAdd(o) {
  if (!ROD.make || PLANT.loose.some(L => L.id === o.id)) return;
  const fm = o.t === 1 ? ROD.mats.fuel() : null, rod = ROD.make(o.t, fm), mesh = new THREE.Group();
  rod.position.y = -ROD_L / 2; mesh.add(rod); scene.add(mesh);
  if (fm) { const sp = o.b >= 1; fm.emissive.setHex(sp ? 0x803010 : 0x30ff60); fm.emissiveIntensity = sp ? 0.3 : 0.15 + 0.35 * (1 - o.b); }
  const L = { id: o.id, t: o.t, b: o.b || 0, mesh, p: V3(o.x, o.y, o.z), v: V3(o.vx || 0, o.vy || 0, o.vz || 0), up: V3(o.ux || 0, o.uy === undefined ? 1 : o.uy, o.uz || 0).normalize(), w: V3(), rest: 0, hit: 0 };
  // a little tumble to start with, round an axis across the rod
  const side = V3(0, 1, 0).cross(L.up); if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  L.w.copy(side.normalize().multiplyScalar(o.spin || 1));
  PLANT.loose.push(L); return L;
}
function looseRemove(id) { const k = PLANT.loose.findIndex(L => L.id === id); if (k < 0) return null; const L = PLANT.loose[k]; scene.remove(L.mesh); PLANT.loose.splice(k, 1); return L; }
function rodDropEv(e) { const L = looseAdd(e); if (L) noise(0.15, 0.05, 900); }
function rodPickEv(e) {
  const L = looseRemove(e.id); if (!L) return;
  if (e.who === local.id && !ROD.hand) {   // it swings up from where it lay
    ROD.hand = L.t === 1 ? { t: 1, b: L.b } : { t: 2 }; ROD.hp = L.p.clone(); ROD.hv = V3(0, 2, 0); noise(0.25, 0.08, 700);
    ROD.hq = null;
  }
}
function rodPick(id) { if (ROD.hand || local.hold) return; intent({ type: 'rpick', id }); }
const looseSnap = () => PLANT.loose.filter(L => L.rest > 0.5).map(L => [L.id, L.t, +L.b.toFixed(3), +L.p.x.toFixed(2), +L.p.y.toFixed(2), +L.p.z.toFixed(2), +L.up.x.toFixed(3), +L.up.y.toFixed(3), +L.up.z.toFixed(3)]);
function looseSync(list, n) {   // a client lines its loose rods up with the host's resting ones (and learns about any it missed)
  const ids = new Set(list.map(a => a[0]));
  for (const L of PLANT.loose.slice()) if (L.rest > 0.5 && !ids.has(L.id)) looseRemove(L.id);
  for (const [id, t, b, x, y, z, ux, uy, uz] of list) {
    let L = PLANT.loose.find(K => K.id === id);
    if (!L) L = looseAdd({ id, t, b, x, y, z, ux, uy, uz, spin: 0 });
    if (L) { L.p.set(x, y, z); L.up.set(ux, uy, uz).normalize(); L.v.set(0, 0, 0); L.w.set(0, 0, 0); L.rest = 1; }
  }
}
const _q = new THREE.Quaternion(), _y = V3(0, 1, 0);
function animRods(dt) {
  if (!ROD.mesh) return;
  const h = ROD.hand, H = ROD.mesh.holder;
  ROD.mesh.fuel.visible = !!h && h.t === 1; ROD.mesh.ctrl.visible = !!h && h.t === 2; H.visible = !!h;
  if (h) {
    const tgt = holdPoint();
    if (!ROD.hp || ROD.hp.distanceTo(tgt) > 2.5) { ROD.hp = tgt.clone(); ROD.hv = V3(); }
    // a spring with a bit of give: it lags behind and swings back
    const s = Math.min(dt, 1 / 30);
    ROD.hv.add(tgt.clone().sub(ROD.hp).multiplyScalar(90 * s)).multiplyScalar(Math.exp(-9 * s));
    ROD.hp.addScaledVector(ROD.hv, s);
    const fl = floorAt(ROD.hp.x, ROD.hp.z, ROD.hp.y) + ROD_R; if (ROD.hp.y < fl) { ROD.hp.y = fl; ROD.hv.y = Math.max(0, ROD.hv.y); }
    pushOut(ROD.hp, 0.16, ROD.hp.y);
    // it leans the way it's being dragged, and tips forward a little
    const lag = ROD.hp.clone().sub(tgt).applyQuaternion(camera.quaternion.clone().invert());
    H.position.copy(ROD.hp);
    if (!ROD.hq) ROD.hq = camera.quaternion.clone(); ROD.hq.slerp(camera.quaternion, Math.min(1, dt * 10)); H.quaternion.copy(ROD.hq);
    H.rotateX(-0.55 + clamp(lag.z * 2.5 - lag.y * 1.5, -0.7, 0.7)); H.rotateZ(-0.3 + clamp(-lag.x * 3, -0.8, 0.8));
    if (h.t === 1) { ROD.mesh.fm.emissive.setHex(h.b >= 1 ? 0x803010 : 0x30ff60); ROD.mesh.fm.emissiveIntensity = h.b >= 1 ? 0.3 : 0.15 + 0.35 * (1 - h.b); }
  } else ROD.hp = ROD.hq = null;
  // loose rods: gravity, a floor, walls, and they tip over to lie flat
  for (const L of PLANT.loose) {
    if (L.rest > 0.5) { L.mesh.position.copy(L.p); L.mesh.quaternion.setFromUnitVectors(_y, L.up); continue; }
    const s = Math.min(dt, 1 / 30);
    L.v.y -= 9.8 * s; L.p.addScaledVector(L.v, s);
    // turn the rod by its spin
    if (L.w.lengthSq() > 1e-6) { const a = L.w.length() * s; _q.setFromAxisAngle(L.w.clone().normalize(), a); L.up.applyQuaternion(_q).normalize(); }
    if (coreCatch(L)) { L.mesh.position.copy(L.p); L.mesh.quaternion.setFromUnitVectors(_y, L.up); continue; }   // fell into a core hole or the waste shaft
    // how low its lowest end reaches: half its length along the axis, plus its radius across
    const ext = Math.abs(L.up.y) * ROD_L / 2 + Math.sqrt(Math.max(0, 1 - L.up.y * L.up.y)) * ROD_R;
    const fl = floorAt(L.p.x, L.p.z, L.p.y - ext);
    if (L.p.y - ext < fl) {
      L.p.y = fl + ext;
      if (L.v.y < -1.2) { noise(0.12 + Math.min(0.3, -L.v.y * 0.05), Math.min(0.25, -L.v.y * 0.04), 400 + rand(0, 300)); L.hit++; }
      L.v.y = L.v.y < -1 ? -L.v.y * 0.25 : 0;
      // standing on an end it falls over: spin it round the horizontal axis that takes it down
      const flat = V3(L.up.x, 0, L.up.z);
      if (flat.lengthSq() < 0.01) { L.up.x += 0.1 * Math.cos(L.id * 2.4); L.up.z += 0.1 * Math.sin(L.id * 2.4); L.up.normalize(); flat.set(L.up.x, 0, L.up.z); }   // balanced on an end: nudge it
      flat.normalize(); const axis = V3(0, 1, 0).cross(flat).normalize();   // spinning round this tips the top towards 'flat'
      if (Math.abs(L.up.y) > 0.03) L.w.lerp(axis.multiplyScalar(Math.sign(L.up.y) * (2 + 6 * (1 - Math.abs(L.up.y)))), Math.min(1, s * 12));
      else { L.w.set(0, 0, 0); L.up.y = 0; L.up.normalize(); }
      // the floor slows it: a lot along the rod, less across it (it rolls)
      const along = L.up.clone().multiplyScalar(L.v.dot(L.up) * (1 - Math.exp(-6 * s)));
      L.v.sub(along); L.v.x *= Math.exp(-1.6 * s); L.v.z *= Math.exp(-1.6 * s);
      if (Math.abs(L.up.y) < 0.03 && Math.hypot(L.v.x, L.v.z) < 0.05 && Math.abs(L.v.y) < 0.05) { L.rest += s * 4; } else L.rest = 0;
    } else L.w.multiplyScalar(Math.exp(-0.3 * s));
    const before = L.p.clone(); pushOut(L.p, 0.14, L.p.y - ext);
    if (L.p.distanceToSquared(before) > 1e-6) { const n = L.p.clone().sub(before).setY(0).normalize(), vn = L.v.dot(n); if (vn < 0) L.v.addScaledVector(n, -vn * 1.4); }
    if (L.p.y < -5) L.p.set(0, 1, 3);   // fell out of the world somehow
    if (L.rest > 0.5) { L.v.set(0, 0, 0); L.w.set(0, 0, 0); }
    L.mesh.position.copy(L.p); L.mesh.quaternion.setFromUnitVectors(_y, L.up);
  }
}
function turbineSwitch() {
  if (!RX.turbine && !RX.breaker) { toast('The turbine breaker is tripped · reset it in the SWITCHGEAR room', 2.5); return; }
  RX.turbine = !RX.turbine; toast(RX.turbine ? '⚡ Turbine online' : 'Turbine offline', 1.5); tone('sawtooth', RX.turbine ? 60 : 120, RX.turbine ? 120 : 50, 1.2, 0.06);
}
function scram() {
  if (RX.scram > 0) return;
  RX.scram = 20; RX.turbine = false;
  noise(1.5, 0.3, 600); tone('square', 880, 880, 0.2, 0.1); tone('square', 880, 880, 0.2, 0.1, 0.3); tone('square', 880, 880, 0.2, 0.1, 0.6);
  toast('🛑 SCRAM · emergency boron in the core, the reactor is shutting down', 3); say('Reactor scram.');
}
function plantFault(f) {
  if (faultOn(f)) return;
  if (f === 'pump0' || f === 'pump1') RX.pumpsOk[+f[4]] = false; else if (f === 'leak') RX.leak = true; else { RX.breaker = false; RX.turbine = false; }
  RX.fix[f] = 0;
  toast('⚠ ' + FAULT_INFO[f].name + ' · fix it in ' + FAULT_INFO[f].where, 5);
  tone('square', 660, 660, 0.15, 0.08); tone('square', 440, 440, 0.25, 0.08, 0.18);
  ringPhones('CONTROL ROOM');
}
function fixFault(f) {   // three hits with E: unjam, close the valve, reset the breaker
  if (!faultOn(f)) { toast('Nothing wrong here', 1.2); return; }
  RX.fix[f] = (RX.fix[f] || 0) + 1; noise(0.3, 0.12, f === 'breaker' ? 2500 : 700); tone('square', 200 + RX.fix[f] * 120, 200 + RX.fix[f] * 120, 0.1, 0.05);
  if (RX.fix[f] < 3) { toast('🔧 ' + FAULT_INFO[f].name + ' · ' + RX.fix[f] + '/3', 1.2); return; }
  if (f === 'pump0' || f === 'pump1') RX.pumpsOk[+f[4]] = true; else if (f === 'leak') RX.leak = false; else RX.breaker = true;
  RX.fix[f] = 0; toast('✅ Fixed: ' + FAULT_INFO[f].name.toLowerCase() + (f === 'breaker' ? ' · put the turbine back online' : ''), 3); addMoney(10, 'repair bonus');
}
function meltdown() {
  RX.melt = 0; RX.scram = 30; RX.turbine = false; for (let i = 0; i < RX.burn.length; i++) if (RX.core[i] === 1) RX.burn[i] = 1;
  addMoney(-1000, 'MELTDOWN cleanup');
  if (!PLANT.flash) { const f = document.createElement('div'); f.style.cssText = 'position:fixed;inset:0;background:#fff4d0;opacity:0;pointer-events:none;transition:opacity 2.5s;z-index:6'; document.body.appendChild(f); PLANT.flash = f; }
  PLANT.flash.style.transition = 'none'; PLANT.flash.style.opacity = 0.9; setTimeout(() => { PLANT.flash.style.transition = 'opacity 2.5s'; PLANT.flash.style.opacity = 0; }, 60);
  noise(3, 0.7, 200); noise(2, 0.4, 1200); tone('sawtooth', 50, 20, 3, 0.2);
  toast('☢ MELTDOWN · every fuel rod is ruined · -$1000', 5); say('Core meltdown. Evacuate the reactor hall.');
  if (inRoom('CONTAMINATION', local.pos.x, local.pos.z) && local.pos.y < 2) knock('CAUGHT IN THE MELTDOWN', 8);
}

// ---------- build: the reactor, the pump room, the steam valve, the switchgear ----------
function buildPlant() {
  const n0 = scene.children.length, w0 = WALLS.length;
  const steel = new THREE.MeshStandardMaterial({ color: 0xa9b2ba, metalness: 0.7, roughness: 0.35 }), dark = new THREE.MeshStandardMaterial({ color: 0x3a4047, metalness: 0.6, roughness: 0.5 });
  const concrete = M(0x8a8c88);
  const add = (geo, mat, x, y, z, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  // --- the core: 16 plain holes straight in the grey hall floor. No paint, no railing: the plan is on the control room screen ---
  const half = GRID * PITCH / 2 + 0.5;
  { // a grey steel floor plate: faint grid lines, a darker collar round each hole, small grey hole names
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const c = cv.getContext('2d'), k = 512 / (half * 2);
    c.fillStyle = '#767b80'; c.fillRect(0, 0, 512, 512); c.strokeStyle = '#6a6f74'; c.lineWidth = 2;
    for (let g = 0; g <= 512; g += 32) { c.beginPath(); c.moveTo(g, 0); c.lineTo(g, 512); c.moveTo(0, g); c.lineTo(512, g); c.stroke(); }
    c.strokeStyle = '#5a5f64'; c.lineWidth = 6; c.strokeRect(3, 3, 506, 506);
    c.font = 'bold 18px monospace'; c.textAlign = 'center';
    for (let i = 0; i < GRID * GRID; i++) {
      const P = slotPos(i), x = (P.x + half) * k, y = (P.z + half) * k;
      c.fillStyle = '#5a5f64'; c.beginPath(); c.arc(x, y, (HOLE_R + 0.06) * k, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#9aa0a6'; c.fillText(slotName(i), x, y + (HOLE_R + 0.2) * k);
    }
    const top = add(new THREE.PlaneGeometry(half * 2, half * 2), new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(cv) }), 0, 0.004, 0); top.rotation.x = -Math.PI / 2;
  }
  ROD.mats.fuel = () => new THREE.MeshStandardMaterial({ color: 0x9aa4ac, metalness: 0.6, roughness: 0.4, emissive: 0x30ff60, emissiveIntensity: 0.25 });
  ROD.mats.ctrl = new THREE.MeshStandardMaterial({ color: 0x24282c, metalness: 0.5, roughness: 0.5 });
  ROD.mats.cap = new THREE.MeshStandardMaterial({ color: 0xd0140c, emissive: 0x500000 });
  const rodMesh = (t, mat) => {   // a fat rod, 1.3 m long, origin at the bottom, a cap on top (green glow for fuel, red for control)
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(ROD_R, ROD_R, ROD_L, 16), t === 1 ? mat : ROD.mats.ctrl); body.position.y = ROD_L / 2; g.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(ROD_R + 0.025, ROD_R + 0.025, 0.09, 16), t === 1 ? mat : ROD.mats.cap); cap.position.y = ROD_L; g.add(cap);
    if (t === 1) for (const y of [0.35, 0.75]) { const b = new THREE.Mesh(new THREE.TorusGeometry(ROD_R + 0.004, 0.014, 6, 18), mat); b.position.y = y; b.rotation.x = Math.PI / 2; g.add(b); }
    return g;
  };
  ROD.make = rodMesh;
  for (let i = 0; i < GRID * GRID; i++) {
    const P = slotPos(i);
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x0a0c0e });
    const hole = add(new THREE.CircleGeometry(HOLE_R, 24), holeMat, P.x, 0.008, P.z); hole.rotation.x = -Math.PI / 2;
    const fm = ROD.mats.fuel(), fuel = rodMesh(1, fm), ctrl = rodMesh(2);
    fuel.position.set(P.x, ROD_IN - 0.5, P.z); ctrl.position.set(P.x, ROD_IN - 0.5, P.z); fuel.visible = ctrl.visible = false; scene.add(fuel); scene.add(ctrl);
    PLANT.rods.push({ fuel, ctrl, fm, hole: holeMat });
    addControl(V3(P.x, 0.4, P.z), () => slotLabel(i), () => slotAct(i), 2.4, true);
  }
  // the rod in your hands: both kinds hang in one holder, centred, so it can swing about its middle
  ROD.mesh = { fuel: rodMesh(1, ROD.mats.fuel()), ctrl: rodMesh(2), holder: new THREE.Group() };
  for (const m of [ROD.mesh.fuel, ROD.mesh.ctrl]) { m.position.y = -ROD_L / 2; m.visible = false; ROD.mesh.holder.add(m); }
  scene.add(ROD.mesh.holder);
  ROD.mesh.fm = ROD.mesh.fuel.children[0].material;
  PLANT.light = new THREE.PointLight(0x4a8aff, 0.8, 9, 1.6); PLANT.light.position.set(0, 0.6, 0); scene.add(PLANT.light); PLANT.light.visible = !BARE_MAP;   // the bare map has no reactor, so no blue glow on the floor
  // steam over the core when it runs hot, and from the valve when it leaks
  for (let i = 0; i < 40; i++) { const m = new THREE.SpriteMaterial({ map: HALO_TEX, color: 0xe8eef2, transparent: true, opacity: 0, depthWrite: false }); const sp = new THREE.Sprite(m); scene.add(sp); PLANT.steam.push({ sp, m, t: rand(0, 1), a: rand(0, 6.3), leak: i < 16 }); }
  sign('REACTOR HALL', '#1f3462', '#fff', 6.87, 5.4, -3.5, -Math.PI / 2, 3.2, 0.5);
  sign('☢ CORE · KEEP BELOW 550°C · THE LOADING PLAN IS ON THE CONTROL ROOM SCREEN', '#5a6068', '#fff', 2.4, 4.0, 6.87, Math.PI, 5.2, 0.3);
  // --- the racks: fresh fuel on the west wall, control rods on the east wall ---
  const rack = (x, z, ry, kind, title, col) => {
    const G = new THREE.Group(); G.position.set(x, 0, z); G.rotation.y = ry; scene.add(G);
    const frame = M(0x4a5057);
    for (const dx of [-1.1, 1.1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.0, 0.5), frame); p.position.set(dx, 1.0, 0); G.add(p); }
    for (const y of [0.08, 0.5, 1.75]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.06, 0.5), frame); bar.position.set(0, y, 0); G.add(bar); }
    for (let k = 0; k < 7; k++) { const r = rodMesh(kind === 'fuel' ? 1 : 2, ROD.mats.fuel()); r.position.set(-0.84 + k * 0.28, 0.12, 0); r.scale.y = 1.15; G.add(r); }
    block(x - (ry ? 0.3 : 1.2), x + (ry ? 0.3 : 1.2), z - (ry ? 1.2 : 0.3), z + (ry ? 1.2 : 0.3), 2.0);
    const f = V3(0, 0, 1).applyAxisAngle(V3(0, 1, 0), ry);
    sign(title, col, '#fff', x - f.x * 0.27, 2.35, z - f.z * 0.27, ry, 2.0, 0.32);
    addControl(V3(x + f.x * 0.35, 1.1, z + f.z * 0.35), () => kind === 'fuel' ? (ROD.hand ? (ROD.hand.t === 1 && ROD.hand.b < 0.02 ? '<span class="k">E</span> put the fuel rod back (+$25)' : '🟢 FUEL RACK') : '🟢 FUEL RACK<br><span class="k">E</span> take a fresh fuel rod ($25)') :
      (ROD.hand ? (ROD.hand.t === 2 ? '<span class="k">E</span> put the control rod back' : '🔴 CONTROL ROD RACK') : '🔴 CONTROL ROD RACK<br><span class="k">E</span> take a control rod'), () => rackAct(kind), 2.2, true);
  };
  rack(-6.55, 3.4, Math.PI / 2, 'fuel', 'FRESH FUEL', '#2a8a40');
  rack(6.55, 4.4, -Math.PI / 2, 'ctrl', 'CONTROL RODS', '#b71c1c');
  // --- the spent fuel pool by the south wall: deep blue water, a grate over it ---
  { const px = 4.1, pz = 5.6;
    add(new THREE.BoxGeometry(2.6, 0.5, 1.7), concrete, px, 0.25, pz);
    const water = add(new THREE.PlaneGeometry(2.2, 1.3), new THREE.MeshBasicMaterial({ color: 0x1a6aff }), px, 0.51, pz); water.rotation.x = -Math.PI / 2;
    for (let k = 0; k < 7; k++) add(new THREE.BoxGeometry(0.03, 0.04, 1.3), dark, px - 0.9 + k * 0.3, 0.53, pz);
    const pl = new THREE.PointLight(0x3a7aff, 0.5, 4, 2); pl.position.set(px, 0.9, pz); scene.add(pl); pl.visible = !BARE_MAP;
    block(px - 1.3, px + 1.3, pz - 0.85, pz + 0.85, 0.5);
    sign('SPENT FUEL POOL', '#1f3462', '#fff', px, 2.0, 6.87, Math.PI, 2.2, 0.32);
    addControl(V3(px, 0.7, pz), () => ROD.hand && ROD.hand.t === 1 ? '☢ SPENT FUEL POOL<br><span class="k">E</span> drop ' + handName(ROD.hand) + ' in' : '☢ SPENT FUEL POOL · used fuel goes in here', () => rackAct('pool'), 2.4, true);
  }
  // --- the steam valve on the reactor hall's west wall ---
  const vx = -6.75, vz = -3.2;
  const vp = add(new THREE.CylinderGeometry(0.14, 0.14, 6, 12), new THREE.MeshStandardMaterial({ color: 0xc8c8c0, metalness: 0.4, roughness: 0.6 }), vx + 0.05, 1.35, -1.5); vp.rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.35, 14), dark, vx + 0.05, 1.35, vz).rotation.x = Math.PI / 2;
  const wheel = new THREE.Group(); wheel.position.set(vx + 0.35, 1.35, vz); wheel.rotation.z = Math.PI / 2; scene.add(wheel);
  const wm = M(0xc8140c); wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 24), wm)); for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 0.02), wm); s.rotation.y = k * Math.PI / 3; wheel.add(s); }
  wheel.children.forEach(c => { c.rotation.x = Math.PI / 2; });
  PLANT.valve = { wheel, p: V3(vx + 0.35, 1.35, vz) };
  sign('STEAM VALVE', '#333', '#fff', -6.87, 1.95, vz, Math.PI / 2, 0.9, 0.16);
  addControl(V3(vx + 0.4, 1.35, vz), () => RX.leak ? '🔧 STEAM LEAK · E to turn the valve shut (' + (RX.fix.leak || 0) + '/3)' : '🔧 Steam valve · no leak', () => fixFault('leak'), 1.8);
  // --- the pump room (the old machine room upstairs): two coolant pumps ---
  sign('COOLANT PUMPS', '#2f5f8a', '#fff', 11.4, UP + 3.0, -21.48, Math.PI, 3.0, 0.45);
  [9.2, 13.6].forEach((px, i) => {
    const pz = -29.5, y = UP;
    add(new THREE.BoxGeometry(3.0, 0.3, 1.6), concrete, px, y + 0.15, pz);
    const motor = add(new THREE.CylinderGeometry(0.5, 0.5, 1.4, 20), new THREE.MeshStandardMaterial({ color: 0x2f5f8a, metalness: 0.4, roughness: 0.5 }), px - 0.6, y + 0.85, pz); motor.rotation.z = Math.PI / 2;
    for (let k = -3; k <= 3; k++) add(new THREE.TorusGeometry(0.51, 0.02, 4, 20), dark, px - 0.6 + k * 0.18, y + 0.85, pz).rotation.y = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.6, 0.6, 0.5, 24), steel, px + 0.6, y + 0.85, pz).rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.22, 0.22, 2.7, 14), new THREE.MeshStandardMaterial({ color: 0x2f6fae, metalness: 0.5, roughness: 0.5 }), px + 0.6, y + 2.5, pz);
    const lamp = add(new THREE.SphereGeometry(0.07, 12, 8), glow(0x113311, 1), px, y + 1.55, pz + 0.55);
    add(new THREE.BoxGeometry(0.5, 0.45, 0.12), dark, px, y + 1.25, pz + 0.85);
    sign('PUMP ' + (i + 1), '#2f5f8a', '#fff', px, y + 1.25, pz + 0.92, 0, 0.45, 0.2);
    block(px - 1.5, px + 1.5, pz - 0.8, pz + 0.8, y + 1.5, { y0: y });
    const sparks = [];
    for (let k = 0; k < 10; k++) { const m = new THREE.SpriteMaterial({ map: HALO_TEX, color: 0xffc040, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }); const sp = new THREE.Sprite(m); sp.scale.set(0.08, 0.08, 1); scene.add(sp); sparks.push({ sp, m, t: rand(0, 1), vx: rand(-1, 1), vz: rand(0.2, 1.2) }); }
    PLANT.pumps.push({ x: px, z: pz, motor, lamp, sparks });
    addControl(V3(px, y + 1.2, pz + 0.95), () => !RX.pumpsOk[i] ? '🔧 PUMP ' + (i + 1) + ' JAMMED · E to free it (' + (RX.fix['pump' + i] || 0) + '/3)' : '⚙ Pump ' + (i + 1) + ' · ' + (pumpRunning(i) ? 'running' : 'switched off in the control room'), () => fixFault('pump' + i), 2.0);
  });
  // --- the switchgear (the old spawn room upstairs): breaker cabinets and the turbine breaker ---
  const gz = -22.225 + 0.12;
  for (let k = 0; k < 4; k++) {
    const x = -16.6 + k * 0.95;
    add(new THREE.BoxGeometry(0.9, 2.1, 0.5), M(0x7a8288), x, UP + 1.05, gz + 0.25);
    add(new THREE.BoxGeometry(0.02, 1.9, 0.01), M(0x4a5056), x, UP + 1.05, gz + 0.505);
    for (let j = 0; j < 3; j++) add(new THREE.BoxGeometry(0.12, 0.06, 0.02), glow(j === 1 ? 0x30ff60 : 0x204020, 0.6), x - 0.25 + j * 0.25, UP + 1.85, gz + 0.51);
  }
  block(-17.1, -13.2, gz, gz + 0.5, UP + 2.1, { y0: UP });
  const bx = -12.6, handle = new THREE.Group(); handle.position.set(bx, UP + 1.3, gz + 0.12); scene.add(handle);
  add(new THREE.BoxGeometry(0.7, 1.0, 0.2), M(0x30353b), bx, UP + 1.3, gz + 0.1);
  const arm = add(new THREE.BoxGeometry(0.06, 0.4, 0.06), M(0xd0d4d8), 0, 0.15, 0.1, handle); add(new THREE.BoxGeometry(0.22, 0.07, 0.08), M(0xc8140c), 0, 0.35, 0.1, handle);
  PLANT.breaker = { handle, lamp: add(new THREE.SphereGeometry(0.05, 10, 8), glow(0x113311, 1), bx + 0.25, UP + 1.7, gz + 0.22) };
  sign('SWITCHGEAR', '#2f5f8a', '#fff', -14.5, UP + 3.0, gz + 0.02, 0, 2.6, 0.4);
  sign('TURBINE BREAKER', '#b71c1c', '#fff', bx, UP + 1.95, gz + 0.21, 0, 0.8, 0.15);
  addControl(V3(bx, UP + 1.4, gz + 0.3), () => !RX.breaker ? '🔧 TURBINE BREAKER TRIPPED · E to reset (' + (RX.fix.breaker || 0) + '/3)' : '⚡ Turbine breaker · closed', () => fixFault('breaker'), 1.8);
  for (let i = n0; i < scene.children.length; i++) scene.children[i].userData.keep = true;
  for (let i = w0; i < WALLS.length; i++) WALLS[i].keep = true;
}
function reactorHum() {   // a deep electric hum in the reactor hall and control room, louder with more power
  const a = audio(); if (!a || PLANT.hum) return;
  const g = a.createGain(); g.gain.value = 0; g.connect(a.destination);
  for (const [f, v] of [[50, 0.5], [100, 0.25], [150, 0.08]]) { const o = a.createOscillator(); o.frequency.value = f; const og = a.createGain(); og.gain.value = v; o.connect(og).connect(g); o.start(); }
  PLANT.hum = g;
}

// ---------- every frame ----------
function animPlant(dt) {
  const t = performance.now() / 1000;
  // the physics: rods set the heat, pumps carry it off, the core follows slowly
  if (RX.intro > 0 && game.playing()) { RX.intro -= dt; if (RX.intro <= 0 && RX.core.every(v => !v)) { toast('☢ The core is EMPTY · carry fuel rods (west wall) and control rods (east wall) into the holes · the LOADING PLAN screen in the control room says which holes take control rods', 8); say('The reactor core is empty. Load the fuel and control rods.'); } }
  RX.scram = Math.max(0, RX.scram - dt); RX.inj = Math.max(0, RX.inj - dt); RX.injCool = Math.max(0, RX.injCool - dt);
  const pumps = (pumpRunning(0) ? 1 : 0) + (pumpRunning(1) ? 1 : 0);
  // each fuel rod makes heat; fuel next to fuel makes more, control rods next to it calm it down. Fuel in a CONTROL slot runs hot.
  let heat = 60;
  for (let i = 0; i < GRID * GRID; i++) {
    let h = 0;
    if (RX.core[i] === 1) {
      const c = i % GRID, r = Math.floor(i / GRID); let nf = 0, nc = 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= GRID || rr >= GRID) continue; const v = RX.core[rr * GRID + cc]; if (v === 1 && RX.burn[rr * GRID + cc] < 1) nf++; else if (v === 2) nc++; }
      const left = RX.burn[i] >= 1 ? 0.04 : 1 - RX.burn[i] * 0.6;
      h = 120 * left * (1 + 0.3 * nf) * Math.max(0.2, 1 - 0.3 * nc) * (PLAN[i] === 'C' ? 1.8 : 1);
      if (RX.scram > 0) h *= 0.03;
      if (RX.burn[i] < 1 && RX.scram <= 0) { RX.burn[i] = Math.min(1, RX.burn[i] + dt / 360 * (h / 150)); if (RX.burn[i] >= 1) toast('☢ Fuel rod ' + slotName(i) + ' is spent · swap it for fresh fuel', 3); }
    }
    RX.slotHeat[i] = h; heat += h;
  }
  const k = Math.max(0.3, 0.25 + pumps * 1.7 + (RX.inj > 0 ? 3 : 0) - (RX.leak ? 0.8 : 0) + (FAC.spray > 0 ? 0.3 : 0));
  const Teq = 40 + heat / k;
  RX.temp += (Teq - RX.temp) * Math.min(1, dt * 0.07);
  RX.power = RX.turbine && RX.breaker ? heat * 0.4 * clamp((RX.temp - 200) / 150, 0, 1) : 0;
  // the grid wants more power in the middle of the shift
  RX.demand = 380 + 170 * Math.sin(clamp((FAC.clock - 480) / 540, 0, 1) * Math.PI) + 25 * Math.sin(t / 23);
  CONTAINMENT.stab = clamp(100 - Math.max(0, RX.temp - 300) / 5, 0, 100);   // 'core safety' for anything that still reads it
  // money: you get paid for the power the grid needs (not for extra)
  RX.earnT += Math.min(RX.power, RX.demand) * dt / 300;
  if (RX.earnT >= 1) { const n = Math.floor(RX.earnT); RX.earnT -= n; FAC.money += n; }
  if (RX.power < RX.demand * 0.8) { RX.short += dt; if (RX.short > 25) { RX.short = -20; showCall('GRID OPERATOR', 'We need ' + Math.round(RX.demand) + ' MW and you are giving us ' + Math.round(RX.power) + '. More power!', ''); ringPhones('CONTROL ROOM'); } }
  else RX.short = Math.max(0, RX.short - dt);
  // too hot: warnings, then a lockdown, then a meltdown
  if (RX.temp > 550 && RX.warned < 1) { RX.warned = 1; toast('⚠ Core is running hot: ' + Math.round(RX.temp) + '°C · push the rods in', 3); tone('square', 700, 700, 0.3, 0.08); }
  if (RX.temp < 520) RX.warned = 0;
  if (RX.temp > 650 && !ALARM.on) { RX.auto = true; setAlarm(true); toast('🚨 REACTOR OVERHEAT · ' + Math.round(RX.temp) + '°C', 4); }
  if (RX.auto && ALARM.on && RX.temp < 480) { RX.auto = false; setAlarm(false); toast('Core temperature back to normal', 3); }
  if (RX.temp > 800) { RX.melt += dt; if (RX.melt > 4) meltdown(); } else RX.melt = Math.max(0, RX.melt - dt);
  // the host breaks things now and then, and keeps everyone's reactor in step
  if (isHost()) {
    RX.faultT -= dt;
    if (RX.faultT <= 0) { RX.faultT = rand(45, 90); const free = Object.keys(FAULT_INFO).filter(f => !faultOn(f)); if (free.length) sendEv({ k: 'fault', f: pick(free) }); }
    RX.syncT -= dt;
    if (RX.syncT <= 0 && net.on) { RX.syncT = 3; sendEv({ k: 'rx', plan: PLAN, loose: looseSnap(), s: { core: RX.core.slice(), burn: RX.burn.map(b => +b.toFixed(3)), temp: RX.temp, turbine: RX.turbine, breaker: RX.breaker, scram: RX.scram, pumpsOk: RX.pumpsOk.slice(), leak: RX.leak } }); }
  }
  // --- how it looks ---
  const hot = clamp((RX.temp - 350) / 300, 0, 1), on = heat > 100;
  const col = new THREE.Color(0x2a7aff).lerp(new THREE.Color(0xff8a20), Math.min(1, hot * 1.6)).lerp(new THREE.Color(0xff2010), Math.max(0, hot * 2 - 1));
  const pulse = 1 + (RX.temp > 650 ? 0.35 * Math.sin(t * 6) : 0.06 * Math.sin(t * 1.5));
  PLANT.light.color.copy(col); PLANT.light.intensity = (on ? 0.3 + heat / 2400 : 0.05) * pulse;
  PLANT.rods.forEach((R, i) => {
    const v = RX.core[i];
    for (const [m, want] of [[R.fuel, v === 1], [R.ctrl, v === 2]]) { const y = want ? ROD_IN : ROD_IN - 0.5; m.position.y += (y - m.position.y) * Math.min(1, dt * 6); m.visible = want || m.position.y > ROD_IN - 0.45; }
    const sp = v === 1 && RX.burn[i] >= 1, b = RX.burn[i];
    R.fm.emissive.setHex(sp ? 0x803010 : 0x30ff60); R.fm.emissiveIntensity = sp ? 0.25 + 0.1 * Math.sin(t * 4) : 0.15 + 0.35 * (1 - b);
    // the hole glows with how hot that rod is: blue, orange, red
    const hh = clamp(RX.slotHeat[i] / 260, 0, 1), c2 = new THREE.Color(v ? 0x1c2024 : 0x0a0c0e).lerp(new THREE.Color(0xff8a20), Math.min(1, hh * 1.5)).lerp(new THREE.Color(0xff2010), Math.max(0, hh * 2 - 1));
    R.hole.color.copy(c2);
  });
  animRods(dt);
  for (const S of PLANT.steam) {
    const vent = S.leak ? RX.leak : RX.temp > 520 || RX.inj > 0;
    S.t += dt * (S.leak ? 1.4 : 0.5); if (S.t > 1) { S.t -= 1; S.a = rand(0, 6.3); }
    if (!vent) { S.m.opacity = Math.max(0, S.m.opacity - dt); S.sp.visible = S.m.opacity > 0.01; continue; }
    S.sp.visible = true;
    if (S.leak) { S.sp.position.set(-6.35 + S.t * 2.2, 1.4 + S.t * 0.8 + Math.sin(S.a) * 0.2 * S.t, -3.2 + Math.cos(S.a) * 0.5 * S.t); S.sp.scale.setScalar(0.3 + S.t * 1.6); S.m.opacity = 0.45 * (1 - S.t); }
    else { S.sp.position.set(Math.cos(S.a) * 1.6, 0.8 + S.t * 3.5, Math.sin(S.a) * 1.6); S.sp.scale.setScalar(0.6 + S.t * 2); S.m.opacity = 0.22 * (1 - S.t); }
  }
  PLANT.pumps.forEach((P, i) => {
    const run = pumpRunning(i), jam = !RX.pumpsOk[i];
    P.motor.rotation.x += run ? dt * 20 : 0; P.motor.position.y = UP + 0.85 + (run ? Math.sin(t * 70) * 0.003 : 0);
    P.lamp.material.emissive.setHex(jam ? (Math.sin(t * 8) > 0 ? 0xff2010 : 0x300000) : run ? 0x30ff60 : 0x113311);
    for (const S of P.sparks) { if (!jam) { S.sp.visible = false; continue; } S.sp.visible = true; S.t += dt * 2.5; if (S.t > 1) { S.t = 0; S.vx = rand(-1, 1); S.vz = rand(0.2, 1.2); } S.sp.position.set(P.x - 0.2 + S.vx * S.t, UP + 1.0 + S.t * 0.6 - S.t * S.t * 1.4, P.z + 0.55 + S.vz * S.t); S.m.opacity = 1 - S.t; }
  });
  if (PLANT.valve) PLANT.valve.wheel.rotation.x = (RX.fix.leak || 0) * 1.2;
  if (PLANT.breaker) { PLANT.breaker.handle.rotation.x = RX.breaker ? 0 : 0.9; PLANT.breaker.lamp.material.emissive.setHex(RX.breaker ? 0x30ff60 : (Math.sin(t * 8) > 0 ? 0xff2010 : 0x300000)); }
  // the hum
  PLANT.humT -= dt;
  if (PLANT.humT <= 0) {
    PLANT.humT = 0.25; if (!PLANT.hum && actx) reactorHum();
    if (PLANT.hum) { const me = local.pos, near = inRoom('CONTAMINATION', me.x, me.z) ? 1 : inRoom('CONTROL ROOM', me.x, me.z) ? 0.35 : 0.08; PLANT.hum.gain.setTargetAtTime(near * 0.05 * (0.2 + heat / 2000), actx.currentTime, 0.4); }
  }
}
// the big board on the control room wall: core temp, power vs demand, rods, pumps, faults
function drawPlantBoard(b) {
  b.fillStyle = '#04121a'; b.fillRect(0, 0, 1024, 256);
  // the core map: what is in each slot, ringed with what the plan wants there
  const blink = Math.sin(performance.now() / 200) > 0;
  b.textAlign = 'center';
  for (let i = 0; i < GRID * GRID; i++) {
    const x = 30 + (i % GRID) * 54, y = 18 + Math.floor(i / GRID) * 54, v = RX.core[i], F = PLAN[i] === 'F', sp = v === 1 && RX.burn[i] >= 1, wrong = v && v !== (F ? 1 : 2);
    b.fillStyle = !v ? '#0b1e28' : v === 2 ? '#3a2024' : sp ? '#6a3a10' : '#14502a'; b.fillRect(x, y, 48, 48);
    b.strokeStyle = wrong && blink ? '#ffffff' : F ? '#3fd060' : '#e8402a'; b.lineWidth = wrong ? 5 : 3; b.strokeRect(x + 1.5, y + 1.5, 45, 45);
    b.font = 'bold 18px monospace'; b.fillStyle = '#e8eef2'; b.fillText(!v ? '·' : v === 2 ? 'C' : sp ? 'X' : Math.round((1 - RX.burn[i]) * 100), x + 24, y + 31);
  }
  b.textAlign = 'left';
  drawStability(b, 270, 60, 330, 50, true);
  const pc = RX.power >= RX.demand * 0.9 ? '#5fd85a' : '#ffd23f';
  b.fillStyle = '#9fb3c0'; b.font = 'bold 30px monospace'; b.fillText('OUTPUT', 630, 50); b.fillText('DEMAND', 630, 120);
  b.fillStyle = pc; b.font = 'bold 44px monospace'; b.fillText(Math.round(RX.power) + ' MW', 790, 52);
  b.fillStyle = '#c9d1d9'; b.fillText(Math.round(RX.demand) + ' MW', 790, 122);
  b.font = 'bold 22px monospace';
  const sp = spentCount(), wr = wrongCount();
  b.fillStyle = sp ? '#ffb040' : '#5fd85a'; b.fillText(sp ? sp + ' SPENT ROD' + (sp > 1 ? 'S' : '') : 'FUEL OK', 270, 160);
  b.fillStyle = wr ? '#ff7a50' : '#5fd85a'; b.fillText(wr ? wr + ' IN WRONG SLOT' : 'LAYOUT OK', 270, 190);
  b.fillStyle = '#9fb3c0'; b.fillText('PUMP 1 ', 470, 160); b.fillText('PUMP 2 ', 470, 190);
  b.fillStyle = pumpRunning(0) ? '#5fd85a' : '#ff5a4a'; b.fillText(!RX.pumpsOk[0] ? 'JAMMED' : pumpRunning(0) ? 'RUN' : 'OFF', 570, 160);
  b.fillStyle = pumpRunning(1) ? '#5fd85a' : '#ff5a4a'; b.fillText(!RX.pumpsOk[1] ? 'JAMMED' : pumpRunning(1) ? 'RUN' : 'OFF', 570, 190);
  b.fillStyle = RX.turbine && RX.breaker ? '#5fd85a' : '#ff5a4a'; b.fillText('TURBINE ' + (!RX.breaker ? 'TRIPPED' : RX.turbine ? 'ONLINE' : 'OFF'), 270, 222);
  const faults = Object.keys(FAULT_INFO).filter(faultOn);
  b.fillStyle = faults.length ? '#ff7a50' : '#5fd85a'; b.fillText(faults.length ? '⚠ ' + faults.map(f => FAULT_INFO[f].name).join(' · ') : 'NO FAULTS', 630, 190);
  if (RX.scram > 0) { b.fillStyle = blink ? '#ff3a30' : '#661010'; b.fillText('SCRAM ' + Math.ceil(RX.scram) + 's', 630, 222); }
  else if (RX.leak) { b.fillStyle = '#9fb3c0'; b.fillText('steam leak: cooling reduced', 630, 222); }
}

// ---------- the bare map's fuel store: the RECEIVING DOCK (the box room) holds a rack of fresh fuel rods, crates, boxes and a
// transport cask. Take a rod from the rack, carry it through the halls and drop it down the disposal shaft in WASTE STORAGE ----------
function buildFuelStore() {
  const n0 = scene.children.length, D = R['RECEIVING DOCK'], WT = 0.12;
  const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, metalness: 0.2, roughness: 0.7 }, o));
  const add = (geo, mat, x, y, z, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const steel = std(0x8d959c, { metalness: 0.6, roughness: 0.4 }), dark = std(0x3a4047, { metalness: 0.5, roughness: 0.5 }), yel = std(0xe0b21a), blk = std(0x161718);
  const stripes = canvasTex(256, 32, c => { c.fillStyle = '#e0b21a'; c.fillRect(0, 0, 256, 32); c.fillStyle = '#161718'; for (let x = -32; x < 256; x += 32) { c.beginPath(); c.moveTo(x, 32); c.lineTo(x + 16, 0); c.lineTo(x + 32, 0); c.lineTo(x + 16, 32); c.fill(); } });

  // --- the fuel rack: against the back (south) wall, seven fresh rods standing in a steel frame, a hazard plinth under them ---
  { const cx = (D.x0 + D.x1) / 2, zb = D.z1 - WT, zc = zb - 0.32, W = 2.3;
    add(new THREE.BoxGeometry(W + 0.2, 0.14, 0.62), new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.6 }), cx, 0.07, zc);   // hazard-striped plinth
    add(new THREE.BoxGeometry(W, 0.03, 0.5), dark, cx, 0.155, zc);
    for (const dx of [-W / 2, W / 2]) add(new THREE.BoxGeometry(0.07, 1.75, 0.5), steel, cx + dx, 0.14 + 0.875, zc);   // uprights
    for (const [y, h] of [[0.55, 0.05], [1.15, 0.05], [1.86, 0.08]]) add(new THREE.BoxGeometry(W, h, 0.06), steel, cx, y, zc - 0.22);   // front rails
    add(new THREE.BoxGeometry(W, 0.06, 0.5), steel, cx, 1.86, zc);   // top
    add(new THREE.BoxGeometry(W + 0.07, 1.75, 0.03), dark, cx, 0.14 + 0.875, zb - 0.02);   // back panel
    const rods = [];
    for (let k = 0; k < 7; k++) {
      const x = cx - 0.9 + k * 0.3;
      add(new THREE.CylinderGeometry(ROD_R + 0.05, ROD_R + 0.05, 0.05, 20), blk, x, 0.195, zc);   // a socket for each rod
      const fm = ROD.mats.fuel(), r = ROD.make(1, fm); r.position.set(x, 0.2, zc); scene.add(r); rods.push(r);
    }
    const glow = new THREE.PointLight(0x40ff70, 0.35, 2.6, 2); glow.position.set(cx, 0.9, zc - 0.4); scene.add(glow);
    sign('FRESH FUEL', '#2a8a40', '#fff', cx, 2.25, zb - 0.01, Math.PI, 1.8, 0.34);
    sign('☢ RADIATION · RODS MUST BE CARRIED BY HAND, ONE AT A TIME', '#e0b21a', '#111', cx, 2.0, zb - 0.01, Math.PI, 2.6, 0.13);
    block(cx - W / 2 - 0.1, cx + W / 2 + 0.1, zc - 0.31, zb, 1.9);
    // how many rods are left shows on the rack: one stands for every rod not being carried or lying about
    PLANT.storeRods = rods;
    addControl(V3(cx, 1.0, zc - 0.25), () => ROD.hand ? (ROD.hand.t === 1 ? '🟢 FUEL RACK<br><span class="k">E</span> put the fuel rod back (+$25)' : '🟢 FUEL RACK') : '🟢 FUEL RACK<br><span class="k">E</span> take a fuel rod ($25)',
      () => { if (ROD.hand && ROD.hand.t === 1) { ROD.hand = null; addMoney(25, 'fuel rod returned'); toast('Fuel rod back on the rack', 1.2); noise(0.3, 0.1, 700); } else if (!ROD.hand) rackAct('fuel'); }, 2.4, true);
  }

  // --- crates and boxes: wooden crates stacked by the west wall, cardboard boxes on a steel shelf by the east wall ---
  const wood = canvasTex(256, 256, c => {
    c.fillStyle = '#9a7442'; c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 42) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(0, y, 256, 3); for (let i = 0; i < 30; i++) { c.fillStyle = 'rgba(60,35,10,0.12)'; c.fillRect(Math.random() * 256, y + 4 + Math.random() * 36, 40 + Math.random() * 80, 1.5); } }
    c.fillStyle = '#7a5a30'; c.fillRect(0, 0, 256, 20); c.fillRect(0, 236, 256, 20); c.fillRect(0, 0, 20, 256); c.fillRect(236, 0, 20, 256);
    c.save(); c.translate(128, 128); c.rotate(Math.atan2(216, 216)); c.fillRect(-150, -10, 300, 20); c.restore();
    c.fillStyle = 'rgba(20,20,20,0.75)'; c.font = 'bold 30px monospace'; c.textAlign = 'center'; c.fillText('HWC', 128, 86); c.font = 'bold 20px monospace'; c.fillText('THIS SIDE UP', 128, 190);
  });
  const crateMat = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.85 });
  const card = canvasTex(128, 128, c => { c.fillStyle = '#b8925e'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#c9a676'; c.fillRect(54, 0, 20, 128); c.fillStyle = 'rgba(0,0,0,0.5)'; c.font = 'bold 14px monospace'; c.textAlign = 'center'; c.fillText('FRAGILE', 64, 100); });
  const boxMat = new THREE.MeshStandardMaterial({ map: card, roughness: 0.95 });
  const pallet = (x, z, ry) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); const pm = std(0x8a6a3e);
    for (const dz of [-0.45, 0, 0.45]) add(new THREE.BoxGeometry(1.1, 0.09, 0.1), pm, 0, 0.045, dz, g);
    for (let k = 0; k < 7; k++) add(new THREE.BoxGeometry(0.12, 0.025, 1.0), pm, -0.48 + k * 0.16, 0.1, 0, g); return g; };
  const crate = (x, y, z, s, ry) => { const m = add(new THREE.BoxGeometry(s, s, s), crateMat, x, y + s / 2, z); m.rotation.y = ry; return m; };
  { const x = D.x0 + WT + 0.62;
    pallet(x, D.z1 - 1.25, 0); crate(x - 0.05, 0.11, D.z1 - 1.25, 0.9, 0.05); crate(x + 0.02, 1.01, D.z1 - 1.22, 0.62, -0.2);
    crate(x - 0.08, 0, D.z1 - 2.45, 0.7, 0.3);
    block(D.x0, x + 0.6, D.z1 - 2.85, D.z1 - 0.7, 1.6); }
  { const x = D.x1 - WT - 0.3, z = D.z1 - 1.9, L = 1.6, H = 1.9;   // a steel shelf with boxes
    for (const dz of [-L / 2, L / 2]) for (const dx of [-0.25, 0.25]) add(new THREE.BoxGeometry(0.04, H, 0.04), steel, x + dx, H / 2, z + dz);
    for (const y of [0.12, 0.72, 1.32, 1.88]) add(new THREE.BoxGeometry(0.54, 0.03, L), dark, x, y, z);
    for (const y of [0.135, 0.735, 1.335]) for (let k = 0; k < 3; k++) if (Math.random() < 0.85) {
      const s = rand(0.3, 0.46), b = add(new THREE.BoxGeometry(s, s * rand(0.7, 1), s * 1.1), boxMat, x + rand(-0.05, 0.05), y + 0.015 + s * 0.4, z - L / 2 + 0.28 + k * 0.52); b.rotation.y = rand(-0.2, 0.2); b.position.y = y + 0.015 + b.geometry.parameters.height / 2; }
    block(x - 0.3, D.x1, z - L / 2 - 0.05, z + L / 2 + 0.05, H); }
  // a couple of loose boxes on the floor
  for (const [x, z, s, ry] of [[D.x1 - 0.45, D.z1 - 3.15, 0.42, 0.4], [D.x1 - 0.85, D.z1 - 3.0, 0.3, -0.3]]) { const b = add(new THREE.BoxGeometry(s, s * 0.8, s), boxMat, x, s * 0.4, z); b.rotation.y = ry; }
  block(D.x1 - 1.05, D.x1, D.z1 - 3.4, D.z1 - 2.75, 0.4);

  // --- a fuel transport cask: a fat yellow-banded steel drum on a skid, in the back east corner ---
  { const x = D.x1 - WT - 0.5, z = D.z1 - WT - 0.5, r = 0.38;
    add(new THREE.BoxGeometry(0.95, 0.1, 0.95), dark, x, 0.05, z);
    add(new THREE.CylinderGeometry(r, r, 1.3, 28), std(0x9aa1a7, { metalness: 0.7, roughness: 0.35 }), x, 0.75, z);
    for (const y of [0.35, 1.15]) add(new THREE.CylinderGeometry(r + 0.025, r + 0.025, 0.12, 28), yel, x, y, z);
    add(new THREE.CylinderGeometry(r - 0.05, r, 0.08, 28), dark, x, 1.44, z);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; add(new THREE.BoxGeometry(0.06, 0.1, 0.06), dark, x + Math.cos(a) * (r - 0.1), 1.5, z + Math.sin(a) * (r - 0.1)); }
    sign('☢', '#e0b21a', '#111', x - r - 0.03, 0.75, z, -Math.PI / 2, 0.3, 0.3);
    block(x - 0.48, x + 0.48, z - 0.48, z + 0.48, 1.5); }
  for (let i = n0; i < scene.children.length; i++) scene.children[i].traverse(o => Object.assign(o.userData, { bare: true, keep: true }));

  // --- the disposal shaft in WASTE STORAGE: drop or throw a rod over it and it falls down the shaft ---
  const [hx0, hx1, hz0, hz1] = FLOOR_HOLES['WASTE STORAGE'];
  addControl(V3((hx0 + hx1) / 2, 0.3, (hz0 + hz1) / 2), () => ROD.hand ? '☢ DISPOSAL SHAFT<br>hold the rod over it · <span class="k">Q</span> drop it in' : '☢ DISPOSAL SHAFT · drop used rods down here', () => {}, 2.6, true);
  buildCore();
}

// ---------- the bare map's reactor core: a steel plate in the middle of the big room with 16 real holes, each a deep shaft.
// Hold a rod over a hole and let go (Q): if its bottom end lands in the hole and it is fairly upright, it drops in and sinks
// down until 0.35 m sticks out. Empty-handed, E pulls it back out. Rods dropped or thrown over the waste shaft fall down it. ----------
const CORE = { slots: [], falling: [], light: null };
function buildCore() {
  const n0 = scene.children.length, HALF = 2.75, HR = 0.21, DEEP = 1.7;
  const shape = new THREE.Shape(); shape.moveTo(-HALF, -HALF); shape.lineTo(HALF, -HALF); shape.lineTo(HALF, HALF); shape.lineTo(-HALF, HALF); shape.lineTo(-HALF, -HALF);
  for (let i = 0; i < GRID * GRID; i++) { const P = slotPos(i), h = new THREE.Path(); h.absarc(P.x, -P.z, HR, 0, Math.PI * 2, true); shape.holes.push(h); }
  // the plate texture: one tile per hole (1.1 m), worn steel, seams between tiles, a yellow-and-black ring painted round the hole
  const tex = canvasTex(256, 256, c => {
    c.fillStyle = '#6e7377'; c.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 2500; k++) { const v = 95 + Math.floor(Math.random() * 40); c.fillStyle = 'rgba(' + v + ',' + v + ',' + (v + 4) + ',0.25)'; c.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
    c.strokeStyle = '#3c4044'; c.lineWidth = 5; c.strokeRect(0, 0, 256, 256);
    for (const [x, y] of [[14, 14], [242, 14], [14, 242], [242, 242]]) { c.fillStyle = '#4a4e52'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); }   // bolts
    for (let a = 0; a < 16; a++) { c.strokeStyle = a % 2 ? '#141414' : '#e0b21a'; c.lineWidth = 12; c.beginPath(); c.arc(128, 128, 68, a * Math.PI / 8, (a + 1) * Math.PI / 8); c.stroke(); }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1 / PITCH, 1 / PITCH); tex.offset.set(0.5, 0.5);
  const plateMat = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.5, roughness: 0.55 }), shaftMat = new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: 0.4, roughness: 0.7, side: THREE.DoubleSide });
  const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.25, bevelEnabled: false, curveSegments: 28 }), [plateMat, shaftMat]);
  plate.rotation.x = -Math.PI / 2; plate.position.y = -0.246; scene.add(plate);
  // a hazard border round the plate
  const hz = new THREE.MeshLambertMaterial({ map: hazardTex });
  for (const [w, d, x, z] of [[HALF * 2 + 0.3, 0.15, 0, -HALF - 0.075], [HALF * 2 + 0.3, 0.15, 0, HALF + 0.075], [0.15, HALF * 2, -HALF - 0.075, 0], [0.15, HALF * 2, HALF + 0.075, 0]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), hz); m.position.set(x, 0.006, z); scene.add(m); }
  const collar = new THREE.MeshStandardMaterial({ color: 0xa9b2ba, metalness: 0.7, roughness: 0.35 }), black = new THREE.MeshBasicMaterial({ color: 0x000000 });
  for (let i = 0; i < GRID * GRID; i++) {
    const P = slotPos(i);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(HR, HR, DEEP - 0.25, 24, 1, true), shaftMat); tube.position.set(P.x, -0.25 - (DEEP - 0.25) / 2, P.z); scene.add(tube);
    const bot = new THREE.Mesh(new THREE.CircleGeometry(HR, 24), black); bot.rotation.x = -Math.PI / 2; bot.position.set(P.x, -DEEP, P.z); scene.add(bot);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(HR + 0.012, 0.022, 8, 32), collar); ring.rotation.x = Math.PI / 2; ring.position.set(P.x, 0.008, P.z); scene.add(ring);
    // a little status lamp by each hole: dim when empty, green when a rod is in
    const lm = new THREE.MeshStandardMaterial({ color: 0x1a2a1e, emissive: 0x30ff60, emissiveIntensity: 0.05 });
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.025, 14), lm); lamp.position.set(P.x + 0.36, 0.012, P.z + 0.36); scene.add(lamp);
    const S = { x: P.x, z: P.z, rod: null, lamp: lm, name: slotName(i) };
    CORE.slots.push(S);
    addControl(V3(P.x, 0.2, P.z), () => S.rod ? '☢ CORE ' + S.name + ' · ' + (S.rod.t === 2 ? 'control rod' : 'fuel rod') + (ROD.hand ? '' : '<br><span class="k">E</span> pull it out') : '☢ CORE ' + S.name + ' · empty' + (ROD.hand ? '<br>hold the rod over the hole · <span class="k">Q</span> let go' : ''),
      () => { if (S.rod && !ROD.hand && !local.hold) intent({ type: 'coreOut', i }); }, 2.0, true);
  }
  sign('☢ REACTOR CORE', '#1f3462', '#fff', 0, 3.3, -6.85, 0, 2.6, 0.45);
  CORE.light = new THREE.PointLight(0x3a8aff, 0, 7, 2); CORE.light.position.set(0, 0.5, 0); scene.add(CORE.light);
  for (let i = n0; i < scene.children.length; i++) scene.children[i].traverse(o => Object.assign(o.userData, { bare: true, keep: true }));
}
function coreCatch(L) {
  if (!BARE_MAP || !CORE.slots.length) return false;
  if (L.gone) return true;
  const [a0, a1, b0, b1] = FLOOR_HOLES['WASTE STORAGE'];   // over the waste shaft: it goes down
  if (L.p.x > a0 + 0.05 && L.p.x < a1 - 0.05 && L.p.z > b0 + 0.05 && L.p.z < b1 - 0.05 && L.p.y < 0.9) { if (isHost()) { L.gone = 1; sendEv({ k: 'shaft', id: L.id }); } return true; }
  if (L.up.y < 0.55) return false;   // too far over to go in a hole
  const bx = L.p.x - L.up.x * ROD_L / 2, by = L.p.y - L.up.y * ROD_L / 2, bz = L.p.z - L.up.z * ROD_L / 2;
  if (by > 0.3 || by < -0.4) return false;
  for (let i = 0; i < CORE.slots.length; i++) {
    const S = CORE.slots[i]; if (S.rod || Math.hypot(bx - S.x, bz - S.z) > 0.16) continue;
    if (isHost()) { L.gone = 1; sendEv({ k: 'coreIn', i, id: L.id, t: L.t, b: L.b, y: Math.max(-0.3, by) }); }
    return true;
  }
  return false;
}
function coreInEv(e) {
  looseRemove(e.id); const S = CORE.slots[e.i]; if (!S || S.rod) return;
  const fm = e.t === 1 ? ROD.mats.fuel() : null, mesh = ROD.make(e.t, fm); mesh.position.set(S.x, e.y, S.z); scene.add(mesh);
  S.rod = { t: e.t, b: e.b || 0, mesh, vy: -1 };
  noise(0.25, 0.08, 1400); tone('sine', 220, 140, 0.4, 0.06);
  if (Math.hypot(S.x - local.pos.x, S.z - local.pos.z) < 6) toast('☢ Rod in ' + S.name, 1.2);
}
function coreOutEv(e) {
  const S = CORE.slots[e.i]; if (!S || !S.rod) return;
  const R = S.rod; scene.remove(R.mesh); S.rod = null; noise(0.3, 0.1, 900);
  if (e.who === local.id && !ROD.hand) { ROD.hand = R.t === 1 ? { t: 1, b: R.b } : { t: 2 }; ROD.hp = V3(S.x, 0.7, S.z); ROD.hv = V3(0, 2, 0); ROD.hq = null; }
}
function shaftEv(e) {
  const k = PLANT.loose.findIndex(L => L.id === e.id); if (k < 0) return;
  const L = PLANT.loose[k]; PLANT.loose.splice(k, 1);
  CORE.falling.push({ mesh: L.mesh, p: L.p, v: L.v.clone(), up: L.up, w: L.w.clone().add(V3(rand(-2, 2), 0, rand(-2, 2))), hit: 0 });
  if (isHost()) addMoney(5, 'rod down the waste shaft');
}
function animCore(dt) {
  let n = 0;
  for (const S of CORE.slots) {
    if (S.rod) {   // it sinks into the hole, slowing as it goes, and stops with a clunk
      n++; const m = S.rod.mesh, y = ROD_IN;
      if (m.position.y > y) { S.rod.vy = Math.max(S.rod.vy - 6 * dt, -1.6); m.position.y = Math.max(y, m.position.y + S.rod.vy * dt); if (m.position.y <= y) { noise(0.3, 0.12, 350); tone('square', 90, 60, 0.15, 0.06); } }
    }
    S.lamp.emissiveIntensity += ((S.rod ? 1.2 : 0.05) - S.lamp.emissiveIntensity) * Math.min(1, dt * 4);
  }
  CORE.light.intensity += (Math.min(1.4, n * 0.12) * (0.9 + 0.1 * Math.sin(performance.now() / 300)) - CORE.light.intensity) * Math.min(1, dt * 2);
  const [a0, a1, b0, b1] = FLOOR_HOLES['WASTE STORAGE'];
  for (let i = CORE.falling.length - 1; i >= 0; i--) {   // down the waste shaft, banging off the sides
    const F = CORE.falling[i]; F.v.y -= 9.8 * dt; F.v.x *= 0.9; F.v.z *= 0.9; F.p.addScaledVector(F.v, dt);
    F.p.x = clamp(F.p.x, a0 + 0.2, a1 - 0.2); F.p.z = clamp(F.p.z, b0 + 0.2, b1 - 0.2);
    const a = F.w.length() * dt; if (a > 0) { _q.setFromAxisAngle(F.w.clone().normalize(), a); F.up.applyQuaternion(_q).normalize(); }
    if (F.p.y < -0.6 * (F.hit + 1)) { F.hit++; noise(0.15, 0.08 / F.hit, 500 + rand(0, 400)); }
    F.mesh.position.copy(F.p); F.mesh.quaternion.setFromUnitVectors(_y, F.up);
    if (F.p.y < -3.3) { scene.remove(F.mesh); CORE.falling.splice(i, 1); noise(0.6, 0.12, 250); tone('sine', 120, 50, 0.8, 0.05); }
  }
}

// ---------- the bare map's plant numbers (what the spawn room TV shows): the same heat sum as the full reactor, from the fuel rods
// really sitting in the core holes. No rods: a cold, empty core making no power. The grid's demand follows the shift clock ----------
function plantLite(dt) {
  const fuel = (CORE.slots || []).filter(S => S.rod && S.rod.t === 1).length, ctrl = (CORE.slots || []).filter(S => S.rod && S.rod.t === 2).length;
  const heat = 60 + fuel * 120 * Math.max(0.2, 1 - 0.08 * ctrl), k = 4.0;   // the coolant pumps carry the heat off
  RX.temp += (40 + heat / k - RX.temp) * Math.min(1, dt * 0.07);
  RX.power = fuel ? heat * 0.4 * clamp((RX.temp - 200) / 150, 0, 1) : 0;
  RX.demand = 380 + 170 * Math.sin(clamp((FAC.clock - 480) / 540, 0, 1) * Math.PI);
  RX.fuel = fuel;
}
