"use strict";
// ---------- the hoop factory: order parts at the dock, bake the glass, press the rim, build the hoop upstairs,
// test it on the court (fill the base with the hose first) and ship it from the dock. Everything breaks if you're rough.
// The host runs it all (hostFactory / facHost); everyone else gets a snapshot 10 times a second (facApply) ----------
const POLE_L = 3.0, RIM_R = 0.38;
const ROD_ONLY = true;   // for now just one job: a finished steel rod arrives at the dock, carry it up to the MACHINE ROOM. false = the whole hoop line
const THING = ROD_ONLY ? 'rods' : 'hoops';
const KIND = {   // n: name, fwd: how far in front of you it's held, dy: up from your hand, lay: tipped over on the floor, ly: its centre's height lying down
  glass: { n: 'GLASS SHEET', e: '🪟', fwd: 0.75, dy: 0.05, lay: -Math.PI / 2, ly: 0.0125 },
  board: { n: 'BACKBOARD', e: '🔲', fwd: 0.75, dy: 0.05, lay: -Math.PI / 2, ly: 0.0125 },
  blank: { n: 'RIM BLANK', e: '⭕', fwd: 0.7, dy: 0.05, lay: Math.PI / 2, ly: 0.035 },
  rim: { n: 'RIM', e: '🟠', fwd: 0.7, dy: 0.05, lay: Math.PI / 2, ly: 0.02 },
  net: { n: 'NET', e: '🕸', fwd: 0.6, dy: 0.25, lay: 0, ly: 0.48, cost: 10 },
  base: { n: 'HOOP BASE', e: '🛢', fwd: 0.8, dy: -0.6, lay: 0, ly: 0, cost: 40 },
  pole: { n: 'STEEL POLE', e: '🦯', cost: 40 },
  steel: { n: 'STEEL BARS', e: '🧱', fwd: 0.6, dy: -0.15, lay: 0, ly: 0, cost: 10 },   // raw: melt it in the furnace, pour it into a mold
  sand: { n: 'SAND BAG', e: '🟫', fwd: 0.6, dy: -0.2, lay: 0, ly: 0, cost: 10 },
  crucible: { n: 'CRUCIBLE', e: '🫕', fwd: 0.65, dy: -0.55, lay: 0, ly: 0 },
};
// where things are
const FURN = { x: -16.85, z: -5.25, p: V3(-16.1, 1.0, -5.25) };   // COOLANT ROOM, on the west wall: melts steel bars and sand
const MOLDS = [   // WASTE STORAGE, across the hall: pour the melt in and it sets into a part
  { k: 'pole', n: ROD_ONLY ? 'ROD MOLD' : 'POLE MOLD', mat: 'steel', need: 2, x: -16.85, z: 4.3, w: 0.7, d: 3.4 },
  { k: 'blank', n: 'RIM MOLD', mat: 'steel', need: 1, x: -11.2, z: 3.6, w: 0.9, d: 0.9 },
  { k: 'glass', n: 'GLASS MOLD', mat: 'glass', need: 1, x: -11.2, z: 5.6, w: 0.9, d: 1.3 },
].filter(() => !ROD_ONLY);
const CRUCIBLE_MAX = 3;
const OVEN = { x: -14, z: -8.25, p: V3(-14, 1.0, -7.55) };            // COOLANT ROOM, on the north wall
const PRESS = { x: -14, z: 8.3, p: V3(-14, 1.0, 7.65), btn: V3(-12.75, 1.0, 8.2) };   // WASTE STORAGE, on the south wall
const STAND = { a: V3(10.0, UP + 1.0, -28.5), c: V3(11.5, UP + 1.0, -28.5) };        // MACHINE ROOM (upstairs, far north-east)
const COURT = { x: 0, z: -4.6, a: V3(0, 0.35, -4.75), rim: V3(0, 3.05, -4.2) };       // CONTAMINATION (the big room): the test court
const TAP = V3(-6.86, 0.9, -2.5), HOSE_LEN = 14;
const SHIP = { x: -4.6, z: 8.75 };                                     // RECEIVING DOCK
const KIOSK = { x: -1.12, z: 9.7 };
const FCONSOLE = { x: 3.8, z: -7.6 };                                   // CONTROL ROOM, under the window over the court
const FILLS = [0.45, 0.55, 0.65, 0.75, 0.85];

const FX = {
  parts: new Map(), nid: 1, hands: {}, mesh: new Map(),
  power: { oven: false, press: false, furnace: false }, furn: { id: 0 }, molds: MOLDS.map(() => ({ fill: 0, flaw: 0, cool: 0, wait: 0 })), hot: [], oven: { id: 0, heat: 0 }, press: { id: 0, arm: 0, ph: 0 }, stand: { id: 0 },
  court: { base: 0, hoop: 0, makes: 0, tip: 0 }, hose: { h: '', x: TAP.x + 0.3, y: 0.05, z: TAP.z + 0.3, on: false, ax: 0, ay: 0, az: -1 },
  orders: [], onum: 1, shipped: 0, quota: 2, broke: 0, earned: 0,
  sendT: 0, handT: 0, billT: 0, mine: null, spray: false, scr: [], wetT: 0,
};
window.FAC_RIMS = [];

// ---------- small helpers ----------
const r2 = v => Math.round(v * 100) / 100;
function hostSay(t, opt = {}) { sendEv(Object.assign({ k: 'f_say', t }, opt)); }
function hostMoney(n, why) { FAC.money += n; if (n > 0) FX.earned += n; hostSay((n >= 0 ? '💵 +$' : '💸 -$') + Math.abs(n) + ' · ' + why, { s: n >= 0 ? 'ding' : 'buzz' }); }
function seeded(n) { let s = n * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
function inWall(x, y, z) {
  for (const w of WALLS) { if (w.door && !w.door.locked) continue; if (x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1 && y > (w.y0 || 0) && y < w.y1) return true; }
  return false;
}
function poleHandles(p) { return p.a & 1 ? [0.15, 2.4] : [0.15, POLE_L - 0.15]; }   // where hands go: on the grips, 15 cm in from each end
function polePt(p, s) { return V3(p.x + p.ax * s, p.y + p.ay * s, p.z + p.az * s); }
const _fm4 = new THREE.Matrix4();
function poleBasis(ax, ay, az) {
  const y = V3(ax, ay, az); const z = Math.abs(ay) > 0.97 ? V3(0, 0, 1) : V3(0, 1, 0).addScaledVector(y, -ay).normalize();
  return { x: y.clone().cross(z), y, z };
}
function poleQuat(p, q) { const b = poleBasis(p.ax, p.ay, p.az); _fm4.makeBasis(b.x, b.y, b.z); return q.setFromRotationMatrix(_fm4); }
// set a pole from two points on it: point P at s1 and Q at s2 (length kept exact)
function poleFrom(p, s1, P, s2, Q) {
  const d = Q.clone().sub(P); if (d.lengthSq() < 1e-6) return; d.normalize(); if (s2 < s1) d.negate();
  p.ax = d.x; p.ay = d.y; p.az = d.z; p.x = P.x - d.x * s1; p.y = P.y - d.y * s1; p.z = P.z - d.z * s1;
}
function partName(p) {
  if (p.k === 'pole') return p.a === 7 ? (p.t ? '🏀 TESTED HOOP' : '🏀 HOOP') : p.a ? '🦯 HOOP (half built)' : ROD_ONLY ? '🦯 STEEL ROD' : '🦯 STEEL POLE';
  if (p.k === 'steel') return '🧱 STEEL BARS ×' + p.n;
  if (p.k === 'crucible') return '🫕 CRUCIBLE' + (p.n ? ' · ' + p.n + ' ' + (p.mat === 'glass' ? 'sand' : 'steel') + ' · ' + (p.melt >= 0.99 ? 'MOLTEN' : Math.round(p.melt * 100) + '% melted') : ' (empty)');
  return KIND[p.k].e + ' ' + KIND[p.k].n;
}
function partState(p) {
  const s = [];
  if (p.k === 'pole') { if (p.bend > 0.04) s.push((ROD_ONLY ? 'rod' : 'pole') + ' bent ' + Math.round(p.bend * 100) + '%'); if (p.a & 1 && p.crack > 0.04) s.push('board cracked ' + Math.round(p.crack * 100) + '%'); if (p.a & 2 && p.rb > 0.04) s.push('rim bent ' + Math.round(p.rb * 100) + '%'); }
  else if (p.k === 'glass' || p.k === 'board') { if (p.crack > 0.04) s.push('cracked ' + Math.round(p.crack * 100) + '%'); }
  else if (p.k === 'rim' && p.bend > 0.04) s.push('bent ' + Math.round(p.bend * 100) + '%');
  else if (p.k === 'base' && p.f > 0.02) s.push(Math.round(p.f * 100) + '% full');
  return s.length ? ' · <span style="color:#ff9a5a">' + s.join(', ') + '</span>' : '';
}
function curFill() { return FX.orders[0] ? FX.orders[0].fill : 0.6; }

// ---------- host: parts ----------
function newPart(k, x, y, z, extra) {
  const p = Object.assign({ id: FX.nid++, k, x, y, z, ax: 1, ay: 0, az: 0, yw: 0, ly: 1, st: 'floor', h: ['', ''], crack: 0, bend: 0, rb: 0, a: 0, t: 0, f: 0, hitT: 0, mat: '', n: 0, melt: 0 }, extra || {});
  if (k !== 'pole') p.y = floorAt(x, z, y) + KIND[k].ly;
  FX.parts.set(p.id, p); return p;
}
function hostDeliver(what) {
  if (ROD_ONLY) {   // a finished 3 m rod, lying along the back of the dock
    if (FAC.money < KIND.pole.cost) { hostSay('💸 Not enough money for a rod ($' + KIND.pole.cost + ')', { s: 'buzz' }); return; }
    hostMoney(-KIND.pole.cost, 'steel rod ordered');
    newPart('pole', -5.5, 0.05, 11.55 - 0.35 * [...FX.parts.values()].filter(p => p.k === 'pole' && p.st === 'floor' && p.z > 10).length, { ax: 1, ay: 0, az: 0 });
    sendEv({ k: 'f_fx', t: 'deliver', x: -3.5, y: 1, z: 10.5 }); return;
  }
  const z0 = 10.7, list = what === 'kit' ? (ROD_ONLY ? ['steel', 'steel'] : ['steel', 'steel', 'steel', 'sand', 'net']) : [what];
  const cost = what === 'kit' ? (ROD_ONLY ? 20 : 60) : KIND[what].cost;
  if (FAC.money < cost) { hostSay('💸 Not enough money for that ($' + cost + ')', { s: 'buzz' }); return; }
  hostMoney(-cost, (what === 'kit' ? 'hoop kit' : KIND[what].n.toLowerCase()) + ' ordered');
  const spot = { steel: [-4.7, z0], sand: [-3.5, z0], net: [-2.6, z0], base: [-1.9, 10.9] }, bars = list.filter(k => k === 'steel').length;
  for (const k of new Set(list)) { const [x, z] = spot[k]; newPart(k, x + rand(-0.15, 0.15), 0, z + rand(-0.1, 0.1), { yw: rand(-0.3, 0.3), n: k === 'steel' ? bars : 1 }); }
  sendEv({ k: 'f_fx', t: 'deliver', x: -3.5, y: 1, z: 10.5 });
}
function shatter(p, why) {
  FX.parts.delete(p.id); FX.broke++;
  sendEv({ k: 'f_fx', t: 'shatter', x: p.x, y: p.y, z: p.z, why: why || 'GLASS SHATTERED' });
  hostMoney(-20, 'broken glass cleanup');
}
function hurt(p, what, amt, why) {   // a part takes damage: what = 'crack' | 'bend' | 'rb'
  if (amt <= 0) return;
  p[what] = Math.min(1.2, p[what] + amt);
  if (what === 'crack' && p.crack >= 1) {
    if (p.k === 'pole') {   // the board on a hoop smashes: the rim and net fall off
      const at = polePt(p, 2.9);
      if (p.a & 2) newPart('rim', at.x + 0.4, at.y, at.z + 0.3, { bend: p.rb });
      if (p.a & 4) newPart('net', at.x - 0.3, at.y, at.z + 0.4);
      p.a = 0; p.crack = 0; p.rb = 0; p.t = 0; FX.broke++;
      sendEv({ k: 'f_fx', t: 'shatter', x: at.x, y: at.y, z: at.z, why: 'THE BACKBOARD SHATTERED' }); hostMoney(-20, 'broken glass cleanup');
      return;
    }
    shatter(p, why); return;
  }
  const lvl = Math.floor(p[what] * 10), key = '_' + what;   // tiny knocks add up quietly: say so every 10%
  if (amt < 0.03 && lvl === (p[key] || 0)) return; p[key] = lvl;
  const at = p.k === 'pole' ? polePt(p, 1.5) : V3(p.x, p.y, p.z);
  sendEv({ k: 'f_fx', t: what === 'crack' ? 'crack' : 'clang', x: at.x, y: at.y, z: at.z, why, n: Math.round(p[what] * 100), what: what === 'crack' ? (p.k === 'pole' ? 'board' : KIND[p.k].n.toLowerCase()) : what === 'rb' ? 'rim' : p.k === 'pole' ? 'pole' : KIND[p.k].n.toLowerCase() });
}
function impact(p, v) {   // a short part hits the floor at speed v
  if (p.k === 'glass') hurt(p, 'crack', Math.max(0, v - 2.2) * 0.55, 'DROPPED');
  else if (p.k === 'board') hurt(p, 'crack', Math.max(0, v - 3.0) * 0.35, 'DROPPED');
  else if (p.k === 'rim') hurt(p, 'bend', Math.max(0, v - 4) * 0.25, 'DROPPED');
  else if (v > 2) sendEv({ k: 'f_fx', t: 'thud', x: p.x, y: p.y, z: p.z });
}
function handOf(pid) { return FX.hands[pid] || null; }
function holderOf(p) { return p.h[0] || p.h[1]; }
function shortPose(p, H) {
  const K = KIND[p.k], fx = -Math.sin(H.yaw), fz = -Math.cos(H.yaw), d = K.fwd - 0.6;
  const q = { x: H.x + fx * d, z: H.z + fz * d }; pushOut(q, 0.25, H.y);
  p.x = q.x; p.z = q.z; p.y = Math.max(floorAt(q.x, q.z, H.y) + 0.05, H.y + K.dy); p.yw = H.yaw; p.ly = 0;
}
function layPole(p) {   // lie it flat on the floor where it is
  const h = Math.hypot(p.ax, p.az) || 1; p.ax /= h; p.az /= h; p.ay = 0;
  p.y = floorAt(p.x, p.z, p.y + 0.6) + 0.05; p.st = 'floor'; p.fy = undefined;
}
function letGo(p, pid, how, vel) {
  const i = p.h.indexOf(pid); if (i < 0) return;
  p.h[i] = '';
  if (p.k === 'pole') {
    if (holderOf(p)) { p.fy = undefined; return; }   // the other person still has their end: yours drops (see the pole update)
    // let go of it completely: it falls, bounces and rolls (poleFloor). Putting it down (E) lowers it to just off the floor first
    p.st = 'floor'; p.fy = undefined; p.pa = null; poleFloor(p, 0);
    if (how === 'set') for (const e of [p.pa, p.pb]) { const fl = floorAt(e.x, e.z, e.y + 0.3) + 0.05; if (e.y > fl + 0.25) { e.y = fl + 0.25; } }
    for (const [e, o] of [[p.pa, p.pa0], [p.pb, p.pb0]]) { o.copy(e); if (vel) o.addScaledVector(vel, -1 / 60); }
    return;
  }
  if (how === 'set') { p.st = 'floor'; p.ly = 1; p.y = floorAt(p.x, p.z, p.y) + KIND[p.k].ly; return; }
  if (p.k === 'crucible' && p.n) spill(p);   // dropped it: the melt goes everywhere
  p.st = 'fly'; p.vx = vel ? vel.x : 0; p.vy = vel ? vel.y : 0; p.vz = vel ? vel.z : 0;
}
function poleDrop(p, va, vb) {   // pole ends hitting the floor at va (bottom) and vb (top) m/s
  const v = Math.max(va, vb);
  if (v > 3) hurt(p, 'bend', (v - 3) * 0.15, 'DROPPED');
  if (p.a & 1 && vb > 2.8) hurt(p, 'crack', (vb - 2.8) * 0.4, 'DROPPED');
  if (p.a & 2 && vb > 3.5) hurt(p, 'rb', (vb - 3.5) * 0.2, 'DROPPED');
  if (v > 1.5) sendEv({ k: 'f_fx', t: 'thud', x: p.x, y: p.y, z: p.z });
}
function spill(p) {
  const hot = p.melt > 0.25, fy = floorAt(p.x, p.z, p.y + 0.3);
  if (hot) for (let k = 0; k < 1 + p.n; k++) sendEv({ k: 'f_hot', x: p.x + rand(-0.6, 0.6), z: p.z + rand(-0.6, 0.6), y: fy, g: p.mat === 'glass' ? 1 : 0 });
  hostSay(hot ? '🔥 SPILLED THE MOLTEN ' + (p.mat === 'glass' ? 'GLASS' : 'STEEL') + '! Don\'t step in it' : '🫕 The crucible tipped over: the lumps are wasted', { s: 'buzz' });
  if (hot) sendEv({ k: 'f_fx', t: 'burn', x: p.x, y: fy + 0.3, z: p.z });
  p.n = 0; p.mat = ''; p.melt = 0; FX.broke++;
}
function facGrab(pid, id, hi) {
  for (const q of FX.parts.values()) if (q.h.includes(pid)) return;   // one thing at a time
  if (FX.hose.h === pid) return;
  const p = FX.parts.get(id); if (!p) return;
  if (p.k !== 'pole') hi = 0;
  if (p.h[hi]) return;
  if (p.st === 'oven' || p.st === 'press' || p.st === 'fly') return;
  if (p.k === 'base' && p.st === 'court') { if (FX.court.hoop) { hostSay('🛢 Take the hoop off the base first', { to: pid, s: 'buzz' }); return; } if (p.f > 0.05) { hostSay('🛢 Too heavy: drain it first (E on the base)', { to: pid, s: 'buzz' }); return; } FX.court.base = 0; }
  if (p.st === 'stand') FX.stand.id = 0;
  if (p.st === 'furnace') FX.furn.id = 0;
  if (p.st === 'court' && p.k === 'pole') takeDown(p);
  if (p.k === 'pole' && p.st !== 'held') p.ease = 1.2;   // lifted off something: its far end lowers itself gently the first time
  p.h[hi] = pid; p.st = 'held'; p.hitT = 0.7;
}
function takeDown(p) {   // off the test court: the base drains all over the floor
  FX.court.hoop = 0; FX.court.tip = 0;
  const B = FX.parts.get(FX.court.base);
  if (B && B.f > 0.05) { for (let k = 0; k < 3 + B.f * 4; k++) sendEv({ k: 'f_wet', x: COURT.x + rand(-1.4, 1.4), z: COURT.z + rand(-0.4, 1.6) }); B.f = 0; hostSay('💧 The base drained all over the floor. Careful, it\'s slippery.'); }
}
function hoopFall(p, why) {   // the hoop on the court tips over
  FX.court.hoop = 0; FX.court.tip = 0;
  p.st = 'floor'; p.x = COURT.x; p.z = COURT.a.z + 0.45; p.y = 0.05; p.ax = 0; p.ay = 0; p.az = 1;
  sendEv({ k: 'f_fx', t: 'topple', x: COURT.x, y: 1.5, z: COURT.z + 1.5, why });
  hurt(p, 'bend', 0.3, why); hurt(p, 'rb', 0.25, why); hurt(p, 'crack', 0.7, why);
}
function hostPut(pid, id, at, mi) {
  const p = FX.parts.get(id); if (!p || !p.h.includes(pid)) return;
  const say = (t) => hostSay(t, { to: pid, s: 'buzz' });
  const free = () => { p.h = ['', '']; };
  if (at === 'furnace') {
    const C = FX.parts.get(FX.furn.id);
    if (p.k === 'crucible') {
      if (C) return say('🔥 There\'s already a crucible in the furnace');
      free(); p.st = 'furnace'; p.x = FURN.x + 0.05; p.y = 0.55; p.z = FURN.z; p.yw = 0; p.ly = 0; FX.furn.id = p.id;
      sendEv({ k: 'f_fx', t: 'clunk', x: FURN.x, y: 1, z: FURN.z }); return;
    }
    if (p.k !== 'steel' && p.k !== 'sand') return say('🔥 Only steel bars and sand go in the furnace');
    if (!C) return say('🫕 Put the crucible in the furnace first');
    const mat = p.k === 'sand' ? 'glass' : 'steel';
    if (C.n && C.mat !== mat) return say('🫕 The crucible has ' + (C.mat === 'glass' ? 'glass' : 'steel') + ' in it: pour that out first (don\'t mix them)');
    const room = CRUCIBLE_MAX - C.n; if (room <= 0) return say('🫕 The crucible is full (' + CRUCIBLE_MAX + ')');
    const k = Math.min(room, p.n || 1);
    C.melt = C.melt * C.n / (C.n + k); C.n += k; C.mat = mat;   // cold stuff in: the melt cools down
    p.n = (p.n || 1) - k; if (p.n <= 0) FX.parts.delete(p.id);
    sendEv({ k: 'f_fx', t: 'clunk', x: FURN.x, y: 1, z: FURN.z });
    if (!FX.power.furnace) hostSay('🔥 Loaded. The furnace has no power: ask the CONTROL ROOM', { to: pid });
    return;
  }
  if (at === 'mold') {
    const D = MOLDS[mi], M = FX.molds[mi]; if (!D || p.k !== 'crucible') return;
    if (M.cool > 0) return say('⏳ The ' + D.n.toLowerCase() + ' is still setting');
    if (!p.n) return say('🫕 The crucible is empty: fill it at the furnace');
    if (p.mat !== D.mat) return say('🫕 The ' + D.n.toLowerCase() + ' takes molten ' + (D.mat === 'glass' ? 'glass (sand)' : 'steel'));
    if (p.melt < 0.3) return say('🫕 It\'s gone solid: put it back in the furnace');
    const amt = Math.min(p.n, D.need - M.fill);
    M.fill += amt; p.n -= amt; M.flaw = Math.max(M.flaw, p.melt < 0.7 ? (0.7 - p.melt) * 1.6 : 0);
    if (!p.n) { p.mat = ''; p.melt = 0; }
    sendEv({ k: 'f_fx', t: 'pour', x: D.x, y: 0.9, z: D.z, g: D.mat === 'glass' ? 1 : 0 });
    if (M.fill >= D.need) { M.cool = 6; M.wait = 0; hostSay('⏳ Poured! The ' + D.n.toLowerCase() + ' is setting...', { to: pid }); }
    else { M.wait = 25; hostSay('🫕 ' + M.fill + '/' + D.need + ' poured: it needs ' + (D.need - M.fill) + ' more before it sets!', { to: pid }); }
    return;
  }
  if (at === 'oven') {
    if (p.k !== 'glass') return say(p.k === 'board' ? '🔲 It\'s already been baked' : '🔥 Only glass sheets go in the oven');
    if (FX.oven.id) return say('🔥 The oven already has glass in it');
    free(); p.st = 'oven'; p.x = OVEN.x; p.y = 0.95; p.z = OVEN.z; p.yw = 0; p.ly = 0; FX.oven.id = p.id; FX.oven.heat = 0;
    sendEv({ k: 'f_fx', t: 'clunk', x: OVEN.x, y: 1, z: OVEN.z }); if (!FX.power.oven) hostSay('🔥 Glass is in. The oven has no power: ask the CONTROL ROOM to switch it on', { to: pid });
  } else if (at === 'press') {
    if (p.k !== 'blank') return say(p.k === 'rim' ? '🟠 That rim is already pressed' : '⚙ Only rim blanks go in the press');
    if (FX.press.id) return say('⚙ The press already has a blank in it');
    free(); p.st = 'press'; p.x = PRESS.x; p.y = 0.62; p.z = PRESS.z; p.yw = 0; p.ly = 1; FX.press.id = p.id; FX.press.arm = 0;
    sendEv({ k: 'f_fx', t: 'clunk', x: PRESS.x, y: 1, z: PRESS.z });
  } else if (at === 'stand') {
    const S = FX.parts.get(FX.stand.id);
    if (p.k === 'pole') {
      if (S) return say('🔧 The stand already has a pole on it');
      if (p.bend >= 1) return say('🦯 This pole is bent too far: scrap it at the dock');
      free(); p.st = 'stand'; p.ease = 0; p.fy = undefined; p.x = STAND.a.x; p.y = STAND.a.y; p.z = STAND.a.z; p.ax = 1; p.ay = 0; p.az = 0; FX.stand.id = p.id;
      sendEv({ k: 'f_fx', t: 'clunk', x: STAND.c.x, y: STAND.c.y, z: STAND.c.z }); return;
    }
    if (!S) return say('🔧 Put a pole on the stand first');
    const need = !(S.a & 1) ? 'board' : !(S.a & 2) ? 'rim' : !(S.a & 4) ? 'net' : null;
    if (!need) return say('🏀 This hoop is done: take it to the test court');
    if (p.k !== need) return say('🔧 Next it needs the ' + (need === 'board' ? 'BACKBOARD (baked glass)' : need === 'rim' ? 'RIM (pressed blank)' : 'NET'));
    if (p.k === 'rim' && p.bend >= 1) return say('🟠 That rim is bent too far: scrap it');
    FX.parts.delete(p.id);
    if (p.k === 'board') { S.a |= 1; S.crack = p.crack; if (S.bend > 0.3) { hostSay('🦯 The bent pole twisted the board as you bolted it on', { to: pid }); hurt(S, 'crack', S.bend * 0.4, 'BOLTED ON CROOKED'); } }
    if (p.k === 'rim') { S.a |= 2; S.rb = p.bend; }
    if (p.k === 'net') S.a |= 4;
    sendEv({ k: 'f_fx', t: 'bolt', x: STAND.c.x + 1.5, y: STAND.c.y, z: STAND.c.z });
    if (S.a === 7) hostSay('🏀 HOOP BUILT! Carry it down to the TEST COURT (two people: it\'s 3 m long and the glass is up top)', { s: 'ding' });
  } else if (at === 'court') {
    if (p.k === 'base') {
      if (FX.court.base) return say('🛢 There\'s already a base on the court');
      free(); p.st = 'court'; p.x = COURT.x; p.z = COURT.z; p.y = 0; p.yw = 0; p.ly = 0; FX.court.base = p.id;
      sendEv({ k: 'f_fx', t: 'thud', x: COURT.x, y: 0.3, z: COURT.z }); return;
    }
    if (p.k !== 'pole') return say('🏀 Only a hoop or a base goes on the court');
    if (p.a !== 7) return say('🔧 Finish building it on the assembly stand first (board, rim, net)');
    const B = FX.parts.get(FX.court.base); if (!B) return say('🛢 There\'s no base on the court: order one at the dock');
    if (FX.court.hoop) return say('🏀 There\'s already a hoop up');
    free(); p.st = 'court'; p.ease = 0; p.fy = undefined; p.x = COURT.a.x; p.y = COURT.a.y; p.z = COURT.a.z; p.ax = 0; p.ay = 1; p.az = 0;
    FX.court.hoop = p.id; FX.court.makes = 0; FX.court.tip = 0;
    const want = curFill();
    sendEv({ k: 'f_fx', t: 'clunk', x: COURT.x, y: 1, z: COURT.z });
    if (B.f > want + 0.1) {   // too heavy for this base: it splits
      FX.parts.delete(B.id); FX.court.base = 0; FX.broke++;
      for (let k = 0; k < 6; k++) sendEv({ k: 'f_wet', x: COURT.x + rand(-1.6, 1.6), z: COURT.z + rand(-0.6, 1.8) });
      hostSay('💥 TOO MUCH WATER: the base split open! (this order wants ' + Math.round(want * 100) + '%)', { s: 'buzz' });
      hoopFall(p, 'BASE SPLIT');
    } else if (B.f < want - 0.1) { FX.court.tip = 4; hostSay('⚠ The hoop is wobbling: the base is too light! (' + Math.round(B.f * 100) + '% of ' + Math.round(want * 100) + '%)', { s: 'buzz' }); }
    else hostSay('🏀 Hoop up and steady. Make 2 shots to pass the test!', { s: 'ding' });
  } else if (at === 'ship' && ROD_ONLY) {
    if (p.k !== 'pole') return say('📦 Only steel rods ship');
    if (p.bend >= 1) { FX.parts.delete(p.id); FX.broke++; hostSay('🗑 That rod was bent too far: scrapped, no pay', { s: 'buzz' }); sendEv({ k: 'f_fx', t: 'thud', x: STAND.c.x, y: UP + 0.5, z: STAND.c.z }); return; }
    const q = clamp(1 - p.bend, 0.1, 1), pay = Math.round(150 * q / 10) * 10;
    FX.parts.delete(p.id); FX.shipped++;
    hostMoney(pay, 'steel rod delivered (' + Math.round(q * 100) + '% straight)');
    sendEv({ k: 'f_fx', t: 'ship', x: STAND.c.x, y: UP + 1.2, z: STAND.c.z, pay });
    if (FX.shipped === FX.quota) hostSay('✅ QUOTA MET for this shift: ' + FX.shipped + '/' + FX.quota, { s: 'ding' });
  } else if (at === 'ship') {
    const ruined = (p.k === 'pole' && p.bend >= 1) || (p.k === 'rim' && p.bend >= 1);
    if (p.k === 'pole' && p.a === 7 && p.t) {
      const q = clamp(1 - 0.5 * p.bend - 0.6 * p.crack - 0.5 * p.rb, 0.1, 1), pay = Math.round(400 * q / 10) * 10;
      FX.parts.delete(p.id); FX.shipped++; const o = FX.orders.shift(); FX.orders.push({ n: FX.onum++, fill: pick(FILLS) });
      hostMoney(pay, 'hoop #' + (o ? o.n : '?') + ' shipped (' + Math.round(q * 100) + '% quality)');
      sendEv({ k: 'f_fx', t: 'ship', x: SHIP.x, y: 1.2, z: SHIP.z, pay });
      if (FX.shipped === FX.quota) hostSay('✅ QUOTA MET for this shift: ' + FX.shipped + '/' + FX.quota, { s: 'ding' });
    } else if (ruined) { FX.parts.delete(p.id); hostSay('🗑 Scrapped the ' + (p.k === 'pole' ? 'pole' : 'rim')); sendEv({ k: 'f_fx', t: 'thud', x: SHIP.x, y: 0.5, z: SHIP.z }); }
    else if (p.k === 'pole' && p.a === 7) say('🏀 Test it on the court before shipping it (2 made shots)');
    else say('📦 Only tested hoops ship (bent poles and rims go in as scrap)');
  }
}
function hostAct(pid, at, arg) {
  const say = (t) => hostSay(t, { to: pid, s: 'buzz' });
  if (at === 'power') { FX.power[arg] = !FX.power[arg]; hostSay(({ oven: '🔥 GLASS OVEN ', press: '⚙ RIM PRESS ', furnace: '🌋 FURNACE ' })[arg] + (FX.power[arg] ? 'powered on' : 'powered off'), { s: 'click' }); return; }
  if (at === 'kiosk') { hostDeliver(arg); return; }
  if (at === 'oven') {
    const p = FX.parts.get(FX.oven.id); if (!p) return say('🔥 Put a glass sheet in first');
    for (const q of FX.parts.values()) if (q.h.includes(pid)) return;
    const h = FX.oven.heat; FX.oven.id = 0; FX.oven.heat = 0;
    if (h >= 0.15) {
      p.k = 'board';
      if (h < 0.55) { p.crack = Math.max(p.crack, 0.45); hostSay('🔲 Underbaked: the board came out weak (it cracks easier)', { to: pid }); }
      else if (h > 0.85) { p.crack = Math.max(p.crack, 0.3); hostSay('🔲 Overbaked: the board came out warped', { to: pid }); }
      else hostSay('🔲 Perfect bake! A strong backboard', { to: pid, s: 'ding' });
    } else hostSay('🪟 Still raw glass: it needs heat (is the oven powered?)', { to: pid });
    p.st = 'held'; p.h = [pid, ''];
  } else if (at === 'press') {
    const p = FX.parts.get(FX.press.id); if (!p) return say('⚙ Put a rim blank in the press first');
    if (p.k === 'rim') { for (const q of FX.parts.values()) if (q.h.includes(pid)) return; FX.press.id = 0; p.st = 'held'; p.h = [pid, '']; return; }
    if (!FX.power.press) return say('⚙ The press has no power: ask the CONTROL ROOM');
    if (!FX.press.arm) { FX.press.arm = 1; FX.press.ph = 0; hostSay('⚙ Press E again when the needle is in the GREEN', { to: pid }); return; }
    pressStamp();
  } else if (at === 'drain') {
    const B = FX.parts.get(FX.court.base); if (!B || B.f < 0.02) return;
    B.f = Math.max(0, B.f - 0.1); sendEv({ k: 'f_wet', x: COURT.x + 0.7, z: COURT.z + 0.5 });
  }
}
function pressStamp() {
  const p = FX.parts.get(FX.press.id); if (!p) return;
  const n = Math.sin(FX.press.ph * 2.6), off = Math.abs(n);
  p.k = 'rim'; p.bend = Math.min(1.2, (p.bend || 0) + (off < 0.18 ? 0 : (off - 0.18) * 0.9)); FX.press.arm = 0;
  sendEv({ k: 'f_fx', t: 'stamp', x: PRESS.x, y: 1, z: PRESS.z, good: off < 0.18, n: Math.round(p.bend * 100) });
}
function hostDropAll(pid, how = 'fall') {
  for (const p of FX.parts.values()) if (p.h.includes(pid)) letGo(p, pid, how);
  if (FX.hose.h === pid) { FX.hose.h = ''; FX.hose.on = false; FX.hose.y = floorAt(FX.hose.x, FX.hose.z, FX.hose.y) + 0.05; }
}
function hostFactory(pid, m) {
  switch (m.type) {
    case 'f_hand': FX.hands[pid] = { x: m.x, y: m.y, z: m.z, yaw: m.yaw, pitch: m.pitch }; break;
    case 'f_grab': facGrab(pid, m.id, m.hi); break;
    case 'f_let': { for (const p of FX.parts.values()) if (p.h.includes(pid)) letGo(p, pid, m.how, m.v && V3(m.v[0], m.v[1], m.v[2])); if (FX.hose.h === pid) hostDropAll(pid); break; }
    case 'f_put': hostPut(pid, m.id, m.at, m.i); break;
    case 'f_act': hostAct(pid, m.at, m.arg); break;
    case 'f_noz': if (!FX.hose.h) { for (const q of FX.parts.values()) if (q.h.includes(pid)) return; FX.hose.h = pid; } break;
    case 'f_spray': if (FX.hose.h === pid) FX.hose.on = !!m.on; break;
    case 'f_make': if (FX.court.hoop && !FX.court.tip) { const p = FX.parts.get(FX.court.hoop); FX.court.makes++; if (FX.court.makes >= 2 && p && !p.t) { p.t = 1; hostSay('✅ TEST PASSED! Take the hoop down and ship it from the DOCK', { s: 'ding' }); } else if (p && !p.t) hostSay('🏀 ' + FX.court.makes + '/2 made', { s: 'click' }); } break;
    case 'f_rimhit': if (FX.court.hoop && FX.court.tip > 0) { const p = FX.parts.get(FX.court.hoop); if (p) hoopFall(p, 'TIPPED OVER (base too light)'); } break;
  }
}

// ---------- host: every frame ----------
function facHost(dt) {
  const H = FX.hands;
  for (const p of [...FX.parts.values()]) {
    if (!FX.parts.has(p.id)) continue;
    p.hitT = Math.max(0, (p.hitT || 0) - dt);
    for (let i = 0; i < 2; i++) if (p.h[i] && (!H[p.h[i]] || !PLAYERS.has(p.h[i]))) { if (!PLAYERS.has(p.h[i])) letGo(p, p.h[i], 'fall'); }
    if (p.st === 'held') { p.pa = null; if (p.k === 'pole') poleHeld(p, dt); else shortHeld(p, dt); }
    else if (p.st === 'floor' && p.k === 'pole') poleFloor(p, dt);
    else if (p.st === 'fly') {
      p.vy -= 9.81 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const q = { x: p.x, z: p.z }; pushOut(q, 0.2, p.y); if (q.x !== p.x) p.vx *= -0.3; if (q.z !== p.z) p.vz *= -0.3; p.x = q.x; p.z = q.z;
      const fl = floorAt(p.x, p.z, p.y + 0.3) + KIND[p.k].ly;
      if (p.y <= fl) { p.y = fl; p.st = 'floor'; p.ly = 1; const v = Math.hypot(p.vx, p.vy, p.vz); impact(p, v); }
    }
  }
  // the furnace melts what's in the crucible; out of it, the melt cools
  for (const p of FX.parts.values()) if (p.k === 'crucible' && p.n) {
    if (p.st === 'furnace') { if (FX.power.furnace) p.melt = Math.min(1, p.melt + dt * 0.06 / Math.sqrt(p.n)); }
    else p.melt = Math.max(0, p.melt - dt * 0.03);
  }
  // molds set into parts
  FX.molds.forEach((M, i) => {
    const D = MOLDS[i];
    if (M.cool > 0) { M.cool -= dt; if (M.cool <= 0) {
      M.cool = 0; const fl = Math.min(1.2, M.flaw);
      if (D.k === 'pole') newPart('pole', D.x + 0.75, 0.05, D.z - 1.5, { ax: 0, ay: 0, az: 1, bend: fl });
      else newPart(D.k, D.x - 0.85, 0, D.z, D.k === 'glass' ? { crack: fl } : { bend: fl });
      sendEv({ k: 'f_fx', t: 'cast', x: D.x, y: 0.6, z: D.z, n: D.n, bad: fl > 0.05 ? Math.round(fl * 100) : 0 });
      M.fill = 0; M.flaw = 0; } }
    else if (M.fill > 0 && M.wait > 0) { M.wait -= dt; if (M.wait <= 0) { M.fill = 0; M.flaw = 0; FX.broke++; hostSay('🧊 The ' + D.n.toLowerCase() + ' set half-full: wasted. Pour it all in quickly next time', { s: 'buzz' }); } }
  });
  // the oven bakes
  const O = FX.parts.get(FX.oven.id);
  if (O && FX.power.oven) { FX.oven.heat += dt * 0.05; if (FX.oven.heat >= 1) { FX.oven.id = 0; FX.oven.heat = 0; shatter(O, 'THE GLASS OVERHEATED AND BURST'); } }
  // the press: its needle swings, and stamps on its own if you wait too long
  if (FX.press.arm) { FX.press.ph += dt; if (FX.press.ph > 6) pressStamp(); }
  // the test hoop wobbles on a light base
  if (FX.court.tip > 0) { FX.court.tip -= dt; if (FX.court.tip <= 0) { const p = FX.parts.get(FX.court.hoop); if (p) hoopFall(p, 'TIPPED OVER (base too light)'); } }
  // the hose
  const S = FX.hose;
  if (S.h) {
    const h = H[S.h];
    if (!PLAYERS.has(S.h)) hostDropAll(S.h);
    else if (h) {
      const yw = h.yaw, rx = Math.cos(yw), rz = -Math.sin(yw);
      S.x = h.x + rx * 0.2; S.y = h.y - 0.05; S.z = h.z + rz * 0.2;
      S.ax = -Math.sin(yw) * Math.cos(h.pitch); S.ay = Math.sin(h.pitch); S.az = -Math.cos(yw) * Math.cos(h.pitch);
      if (Math.hypot(S.x - TAP.x, S.z - TAP.z) > HOSE_LEN) { hostSay('🚿 The hose won\'t reach any further: it slipped out of your hands', { to: S.h, s: 'buzz' }); hostDropAll(S.h); }
    }
  }
  if (S.h && S.on) {
    const L = sprayLand(S), B = FX.parts.get(FX.court.base);
    if (B && Math.hypot(L.x - COURT.x, L.z - COURT.z) < 0.7) {
      B.f += dt * 0.06;
      if (B.f > 1) { FX.parts.delete(B.id); FX.court.base = 0; FX.broke++; if (FX.court.hoop) { const p = FX.parts.get(FX.court.hoop); if (p) hoopFall(p, 'BASE BURST'); } for (let k = 0; k < 6; k++) sendEv({ k: 'f_wet', x: COURT.x + rand(-1.6, 1.6), z: COURT.z + rand(-0.6, 1.8) }); hostSay('💥 OVERFILLED: the base burst! Order a new one at the dock', { s: 'buzz' }); }
      else if (FX.court.tip > 0 && B.f >= curFill() - 0.1) { FX.court.tip = 0; hostSay('🏀 Steady now. Make 2 shots to pass the test!', { s: 'ding' }); }
    } else if ((FX.wetT -= dt) <= 0) { FX.wetT = 0.4; sendEv({ k: 'f_wet', x: L.x, z: L.z, y: L.y }); }
  }
  // the electric bill
  if ((FX.billT += dt * ((FX.power.oven ? 1 : 0) + (FX.power.press ? 1 : 0) + (FX.power.furnace ? 1.5 : 0))) >= 4) { FX.billT = 0; FAC.money -= 1; }
  if (!FX.orders.length) for (let k = 0; k < 3; k++) FX.orders.push({ n: FX.onum++, fill: pick(FILLS) });
  if (net.on && net.host && (FX.sendT -= dt) <= 0) { FX.sendT = 0.1; netSend({ type: 'fac', s: facSnap() }); }
}
function shortHeld(p, dt) {
  const pid = p.h[0], h = FX.hands[pid]; if (!h) return;
  shortPose(p, h);
  const P = PLAYERS.get(pid);
  if ((p.k === 'glass' || p.k === 'board') && P && P.speed > 4.4) {   // running with glass: it rattles and cracks
    p.rat = (p.rat || 0) + dt; hurt(p, 'crack', dt * 0.06, 'RATTLED');
    if (p.rat > 0.6 && !p.ratSaid) { p.ratSaid = 1; hostSay('🪟 The glass is rattling: don\'t run with it!', { to: pid, s: 'buzz' }); }
  } else p.rat = 0;
  if (p.k === 'net' && Math.hypot(p.x - OVEN.x, p.z - OVEN.z) < 1.4 && FX.oven.id && FX.power.oven) { FX.parts.delete(p.id); hostSay('🔥 The net got too close to the hot oven and burned up!', { s: 'buzz' }); sendEv({ k: 'f_fx', t: 'burn', x: p.x, y: p.y, z: p.z }); }
}
function poleHeld(p, dt) {
  const hs = poleHandles(p), A = p.h[0] && FX.hands[p.h[0]], B = p.h[1] && FX.hands[p.h[1]];
  if (A && B) {   // two people, one at each handle
    const PA = V3(A.x, A.y, A.z), PB = V3(B.x, B.y, B.z), d = PA.distanceTo(PB), span = hs[1] - hs[0];
    if (d > span + 0.9) { const lo = p.h[1]; p.h[1] = ''; hostSay('🦯 Too far apart: your end slipped out of your hands!', { to: lo, s: 'buzz' }); return; }
    if (Math.abs(PA.y - PB.y) > 1.7) { const lo = PA.y < PB.y ? 0 : 1, who = p.h[lo]; p.h[lo] = ''; hostSay('🦯 Your end slipped: keep it level!', { to: who, s: 'buzz' }); return; }
    if (d < span - 0.6) { hurt(p, 'bend', dt * 0.35 * (span - 0.6 - d), 'SQUEEZED'); if (!p.sq || game.time - p.sq > 2) { p.sq = game.time; hostSay('🦯 You\'re squashing the pole: back up!', { s: 'buzz' }); } }
    const mid = PA.clone().add(PB).multiplyScalar(0.5), dir = PB.clone().sub(PA).normalize();
    const was = { x: p.x, y: p.y, z: p.z, ax: p.ax, ay: p.ay, az: p.az }, W0 = rodWorld(p);
    poleFrom(p, (hs[0] + hs[1]) / 2, mid, (hs[0] + hs[1]) / 2 + 1, mid.clone().add(dir));
    p.fy = undefined; p.ease = 0;
    const hit = rodHit(p, hs);
    if (hit) {   // there's a wall in the way: it bends right where it hits and stays put (out of the wall); keep pulling and the end furthest from the hit gets yanked out of someone's hands
      rodDent(p, hit, W0, 'HIT THE WALL', dt);
      if (rodHit(p, hs)) Object.assign(p, was);
      p.jam = (p.jam || 0) + dt;
      if (p.jam > 0.2) { const lo = PA.distanceTo(hit.q) > PB.distanceTo(hit.q) ? 0 : 1, who = p.h[lo]; p.jam = 0; p.h[lo] = ''; p.fy = undefined; hostSay('🦯 The rod caught on the wall: your end got yanked out of your hands!', { to: who, s: 'buzz' }); }
    } else p.jam = 0;
  } else {   // one person: the far end drags on the floor
    const i = A ? 0 : 1, h = A || B; if (!h) return;
    const sh = hs[i], sf = sh < POLE_L / 2 ? POLE_L : 0, len = Math.abs(sf - sh), Hp = V3(h.x, h.y, h.z);
    const F0 = polePt(p, sf); let dir = V3(F0.x - Hp.x, 0, F0.z - Hp.z);
    if (dir.lengthSq() < 1e-4) dir.set(Math.sin(h.yaw), 0, Math.cos(h.yaw)); dir.normalize();
    const fl = floorAt(F0.x, F0.z, F0.y + 0.5) + 0.05;
    if (p.fy === undefined) { p.fy = F0.y; p.fvy = 0; }
    if (p.ease > 0) { p.ease -= dt; p.fy = Math.max(fl, p.fy - dt * 1.2); }
    else if (p.fy > fl) { p.fvy += 9.81 * dt; p.fy -= p.fvy * dt; }
    if (p.fy <= fl) { if (p.fvy > 0.5) poleDrop(p, sf === 0 ? p.fvy : 0, sf === 0 ? 0 : p.fvy); p.fy = fl; p.fvy = 0; }
    const dy = Hp.y - p.fy, D = Math.sqrt(Math.max(0.01, len * len - dy * dy));
    let F = Hp.clone().addScaledVector(dir, D); F.y = p.fy; pushOut(F, 0.06, F.y);
    const was = { x: p.x, y: p.y, z: p.z, ax: p.ax, ay: p.ay, az: p.az }, W0 = rodWorld(p), pose = G => { poleFrom(p, sh, Hp, sf, G); return rodHit(p, [sh]); };
    const hit = pose(F);
    if (hit) {   // the rod would go through a wall: it bends where it hits, then swings round the hand until it's clear (as close as it can to where it wanted to go)
      rodDent(p, hit, W0, 'HIT THE WALL', dt);
      const yaw0 = Math.atan2(dir.x, dir.z); let got = pose(F) ? null : F;
      for (let k = 1; k <= 26 && !got; k++) for (const sg of [1, -1]) {
        const a = yaw0 + sg * k * 0.06, G = V3(Hp.x + Math.sin(a) * D, p.fy, Hp.z + Math.cos(a) * D);
        if (!pose(G)) { got = G; break; }
      }
      if (!got) {   // stuck fast: it stays where it was, and if you keep pulling it's torn out of your hands
        Object.assign(p, was);
        p.jam = (p.jam || 0) + dt; if (p.jam > 0.3) { const who = h === A ? p.h[0] : p.h[1]; p.jam = 0; rodDent(p, hit, W0, 'JAMMED', 0); hostSay('🦯 The rod jammed against the wall: it got pulled out of your hands!', { to: who, s: 'buzz' }); letGo(p, who, 'set'); }
        return;
      }
      F = got;
    }
    p.jam = 0;
    poleFrom(p, sh, Hp, sf, F);
    for (let it = 0; it < 3; it++) {   // a bend or a step edge under it: the far end rides up so no part of it goes into the floor
      const sk = rodSink(p); if (sk.d <= 0.002) break;
      const tt = Math.max(0.15, Math.abs(sk.s - sh) / len); F.y += sk.d / tt; p.fy = F.y; p.fvy = 0; poleFrom(p, sh, Hp, sf, F);
    }
    // dragging it along the floor scrapes it (the glass end most of all)
    const mv = Math.hypot(F.x - F0.x, F.z - F0.z);
    if (p.fy <= fl + 0.01 && mv > 0.002) {
      if (sf === POLE_L && p.a & 1) { hurt(p, 'crack', mv * 0.09, 'SCRAPED'); if (!p.scr || game.time - p.scr > 4) { p.scr = game.time; hostSay('🔲 The backboard is scraping along the floor! Hold the other end, or get help', { to: h === A ? p.h[0] : p.h[1], s: 'buzz' }); } }
      else p.bend = Math.min(1.2, p.bend + mv * 0.004);
    }
  }
  // the backboard up top cracks if it's knocked into a wall (the rod itself is handled above)
  const sp = rodSpeed(p);
  if (p.a & 1 && sp > 1.7 && p.hitT <= 0) {
    const b = poleBasis(p.ax, p.ay, p.az), c = polePt(p, 2.95).addScaledVector(b.z, 0.12);
    for (const q of [c.clone().addScaledVector(b.x, 0.6), c.clone().addScaledVector(b.x, -0.6)]) if (inWall(q.x, q.y, q.z)) { p.hitT = 0.7; hurt(p, 'crack', 0.18 + sp * 0.05, 'BUMPED'); break; }
  }
}
// a rod nobody is holding: two ends (verlet points) joined at POLE_L. Gravity, bounces, it slides along its length only with a shove
// but rolls sideways easily, walls stop it, and anyone walking into it pushes it out of the way
function poleFloor(p, dt) {
  if (!p.pa) { p.pa = polePt(p, 0); p.pb = polePt(p, POLE_L); p.pa0 = p.pa.clone(); p.pb0 = p.pb.clone(); p.still = 0; }
  const A = p.pa, B = p.pb, A0 = p.pa0, B0 = p.pb0;
  // people walking into it shove it (and wake it up)
  for (const P of PLAYERS.values()) {
    if (P.ko > 0) continue; const py = P.y || 0, mid = (A.y + B.y) / 2;
    if (mid < py - 0.3 || mid > py + 1.2) continue;
    const ex = B.x - A.x, ez = B.z - A.z, L2 = ex * ex + ez * ez || 1, t = clamp(((P.x - A.x) * ex + (P.z - A.z) * ez) / L2, 0, 1);
    const cx = A.x + ex * t, cz = A.z + ez * t; let nx = cx - P.x, nz = cz - P.z; const d = Math.hypot(nx, nz), R = 0.38;
    if (d >= R) continue;
    if (d < 1e-4) { nx = -ez; nz = ex; } const l = Math.hypot(nx, nz); nx /= l; nz /= l;
    const push = (R - d) * 0.9;
    A.x += nx * push * (1 - t) * 1.6; A.z += nz * push * (1 - t) * 1.6; B.x += nx * push * t * 1.6; B.z += nz * push * t * 1.6;
    p.still = 0;
  }
  if (!dt || p.still > 1) return;
  const n = 3, h = dt / n;
  for (let k = 0; k < n; k++) {
    for (const [E, O] of [[A, A0], [B, B0]]) {   // move each end: keep its speed, add gravity
      const vx = E.x - O.x, vy = E.y - O.y, vz = E.z - O.z; O.copy(E);
      E.x += vx; E.y += vy - 9.81 * h * h; E.z += vz;
    }
    for (let it = 0; it < 2; it++) {   // stay POLE_L long
      const d = B.clone().sub(A), L = d.length() || 1, c = (L - POLE_L) / L * 0.5;
      A.addScaledVector(d, c); B.addScaledVector(d, -c);
    }
    const ax = B.x - A.x, az = B.z - A.z, al = Math.hypot(ax, az) || 1, ux = ax / al, uz = az / al;
    let hitV = [0, 0];
    [[A, A0], [B, B0]].forEach(([E, O], i) => {
      const fl = floorAt(E.x, E.z, E.y + 0.3) + 0.05;
      if (E.y < fl) {   // on the floor: bounce a little, slide along its length hardly at all, roll sideways freely
        const vy = (E.y - O.y) / h; if (vy < -1.5) hitV[i] = -vy;
        E.y = fl; O.y = vy < -1.5 ? fl + vy * h * 0.25 : fl;   // (a bounce: a quarter of the speed, back up)
        const vx = E.x - O.x, vz = E.z - O.z, along = vx * ux + vz * uz, sx = vx - along * ux, sz = vz - along * uz;
        const ka = Math.max(0, 1 - 9 * h), ks = Math.max(0, 1 - 1.6 * h);
        O.x = E.x - (along * ka * ux + sx * ks); O.z = E.z - (along * ka * uz + sz * ks);
      }
      const q = { x: E.x, z: E.z }; pushOut(q, 0.06, E.y); if (q.x !== E.x || q.z !== E.z) { E.x = q.x; E.z = q.z; O.x = E.x; O.z = E.z; }   // walls stop it dead
    });
    if (hitV[0] || hitV[1]) poleDrop(p, hitV[0], hitV[1]);
    poleFrom(p, 0, A, POLE_L, B);
    const sk = rodSink(p);
    if (sk.d > 0) { for (const E of [A, A0, B, B0]) E.y += sk.d; poleFrom(p, 0, A, POLE_L, B); }   // a bent bit (or a step) under it: it sits up on that
    if (rodHit(p, [])) {   // a wall across the middle of it: it doesn't move this step
      A.copy(A0); B.copy(B0); poleFrom(p, 0, A, POLE_L, B);
    }
  }
  const mv = A.distanceTo(A0) + B.distanceTo(B0);
  p.still = mv < 0.0005 ? p.still + dt : 0;
}
function rodSink(p) {   // how far the rod's real shape dips into the floor at its worst spot: { d, s } (d <= 0: it's clear)
  const W = rodWorld(p); let best = { d: 0, s: 0 };
  for (let i = 0; i < W.length; i++) for (let k = 0; k < (i < W.length - 1 ? 2 : 1); k++) {
    const q = k ? W[i].clone().lerp(W[i + 1], 0.5) : W[i], d = floorAt(q.x, q.z, q.y + 0.4) + 0.045 - q.y;
    if (d > best.d) best = { d, s: (i + k / 2) * ROD_SEG };
  }
  return best;
}
function rodSpeed(p) { return Math.max(...p.h.filter(Boolean).map(id => (PLAYERS.get(id) || {}).speed || 0), 0); }   // how fast the people carrying it are going
function rodSolid(x, y, z) {   // the wall the rod can't go through here: not stair steps, not unlocked doorways (their leaves get pushed open)
  for (const w of WALLS) { if (w.step || (w.door && !w.door.locked)) continue; if (x > w.x0 - 0.04 && x < w.x1 + 0.04 && z > w.z0 - 0.04 && z < w.z1 + 0.04 && y > (w.y0 || 0) && y < w.y1) return w; }
  return null;
}
// the rod's real shape: a chain of ROD_J joints along it, each with a permanent kink [x, z] (radians, in the rod's own frame: x = poleBasis x, z = poleBasis z).
// It bends at the joint nearest to where it hits. Whatever bend isn't from kinks (dragging, dropping, squeezing) shows as a gentle bow
const ROD_J = 9, ROD_SEG = POLE_L / (ROD_J + 1);
function rodShape(p) {   // points along the rod (s = 0 to POLE_L) in its local frame: the ends lie on the local y axis, POLE_L apart
  const kn = p.kn || [], key = kn.map(v => v[0].toFixed(2) + ',' + v[1].toFixed(2)).join(';') + '|' + p.bend.toFixed(2);
  if (p._sk === key) return p._sh;
  const ks = kn.reduce((a, v) => a + Math.hypot(v[0], v[1]), 0), bow = Math.max(0, Math.min(1.2, p.bend) - ks / 3) * 0.4 / ROD_J;
  const pts = [V3()], d = V3(0, 1, 0), c = V3();
  for (let j = 0; j <= ROD_J; j++) { c.addScaledVector(d, ROD_SEG); pts.push(c.clone()); if (j < ROD_J) { const k = kn[j] || [0, 0]; d.x += Math.tan(k[0]) + bow; d.z += Math.tan(k[1]); d.normalize(); } }
  const ch = pts[pts.length - 1].clone(), sc = POLE_L / ch.length(), q = new THREE.Quaternion().setFromUnitVectors(ch.normalize(), V3(0, 1, 0));
  for (const P of pts) P.applyQuaternion(q).multiplyScalar(sc);
  p._sk = key; p._sh = pts; return pts;
}
function rodWorld(p) { const b = poleBasis(p.ax, p.ay, p.az), o = V3(p.x, p.y, p.z); return rodShape(p).map(l => o.clone().addScaledVector(b.x, l.x).addScaledVector(b.y, l.y).addScaledVector(b.z, l.z)); }
const ROD_GAP = 0.07;   // how close the rod's middle line may get to a wall (it's 4.5 cm thick, plus a bit)
function segBox(P, Q, w) {   // where (0..1) the segment P->Q first enters wall box w, grown by ROD_GAP sideways; -1 if it doesn't
  let t0 = 0, t1 = 1;
  for (const [a, d, lo, hi] of [[P.x, Q.x - P.x, w.x0 - ROD_GAP, w.x1 + ROD_GAP], [P.y, Q.y - P.y, (w.y0 || 0) - 0.03, w.y1], [P.z, Q.z - P.z, w.z0 - ROD_GAP, w.z1 + ROD_GAP]]) {
    if (Math.abs(d) < 1e-9) { if (a <= lo || a >= hi) return -1; continue; }
    let ta = (lo - a) / d, tb = (hi - a) / d; if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return -1;
  }
  return t0;
}
function rodHit(p, held) {   // first spot along the rod's real shape that's inside a wall (not counting the bit in someone's hands): { q, w, s }
  const W = rodWorld(p), near = 0.12;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;   // only walls near the rod are worth testing
  for (const q of W) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
  const walls = WALLS.filter(w => !w.step && !(w.door && !w.door.locked) && w.x1 > x0 - 0.2 && w.x0 < x1 + 0.2 && w.z1 > z0 - 0.2 && w.z0 < z1 + 0.2 && w.y1 > y0 - 0.1 && (w.y0 || 0) < y1 + 0.1);
  if (!walls.length) return null;
  for (let i = 0; i < W.length - 1; i++) {
    const a = i * ROD_SEG, b = a + ROD_SEG; let parts = [[a, b]];   // this bit of rod, minus what's in someone's hands
    for (const h of held) parts = parts.flatMap(([u, v]) => { const lo = h - near, hi = h + near; if (hi <= u || lo >= v) return [[u, v]]; const r = []; if (lo > u) r.push([u, lo]); if (hi < v) r.push([hi, v]); return r; });
    for (const [u, v] of parts) {
      const P = W[i].clone().lerp(W[i + 1], (u - a) / ROD_SEG), Q = W[i].clone().lerp(W[i + 1], (v - a) / ROD_SEG);
      let best = 2, bw = null;
      for (const w of walls) { const t = segBox(P, Q, w); if (t >= 0 && t < best) { best = t; bw = w; } }
      if (bw) return { q: P.clone().lerp(Q, best), w: bw, s: u + (v - u) * best };
    }
  }
  return null;
}
function rodKink(p, s, nx, nz, a) {   // bend it at s: the part past the joint swings towards (nx, nz) in the world (back the way it came)
  const b = poleBasis(p.ax, p.ay, p.az), lx = nx * b.x.x + nz * b.x.z, lz = nx * b.z.x + nz * b.z.z, l = Math.hypot(lx, lz); if (l < 0.05) return;
  const j = clamp(Math.round(s / ROD_SEG) - 1, 0, ROD_J - 1);
  if (!p.kn) p.kn = Array.from({ length: ROD_J }, () => [0, 0]);
  const K = p.kn[j]; K[0] += lx / l * a; K[1] += lz / l * a; const m = Math.hypot(K[0], K[1]); if (m > 1.0) { K[0] *= 1.0 / m; K[1] *= 1.0 / m; }
}
function rodDent(p, hit, W0, why, dt) {   // the rod is up against a wall: steel bends easily, right where it touches
  const sp = rodSpeed(p), w = hit.w;
  // which way the wall pushes: from the wall towards where that bit of the rod was a moment ago (the side it came from)
  const k = clamp(hit.s / ROD_SEG, 0, W0.length - 1.001), i = Math.floor(k), o = W0[i].clone().lerp(W0[i + 1], k - i);
  let nx = o.x - clamp(o.x, w.x0, w.x1), nz = o.z - clamp(o.z, w.z0, w.z1);
  if (Math.hypot(nx, nz) < 1e-4) { const c = [[o.x - w.x0, -1, 0], [w.x1 - o.x, 1, 0], [o.z - w.z0, 0, -1], [w.z1 - o.z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; nx = c[1]; nz = c[2]; }
  if (p.hitT <= 0 && (sp >= 0.3 || why === 'JAMMED')) {   // a knock: a sharp bend
    const amt = 0.06 + sp * 0.05; p.hitT = 0.35; rodKink(p, hit.s, nx, nz, 0.18 + sp * 0.14); hurt(p, 'bend', amt, why);
  } else if (dt && sp > 0.15) {   // still pushing it into the wall: it keeps bending
    const a = dt * sp * 0.2; rodKink(p, hit.s, nx, nz, a); hurt(p, 'bend', a * 0.4, why);
  }
}
function facDoorPushers(D, out) {   // held rods push door leaves open like people do (js/lab.js animDoors)
  for (const p of FX.parts.values()) {
    if (p.k !== 'pole' || p.st !== 'held' || Math.hypot(polePt(p, 1.5).x - D.home.x, polePt(p, 1.5).z - D.home.z) > 3.5) continue;
    rodWorld(p).forEach((q, i) => { if (i) out.push({ x: q.x, z: q.z, y: q.y, r: 0.05, rod: p, s: i * ROD_SEG }); });
  }
}
function facDoorHit(p, da, ang, s, nx, nz) {   // the rod rammed a shut (or nearly shut) door leaf: a fast hit dents it. Sliding past a leaf that's already open is fine
  if (!isHost() || da < 0.12 || Math.abs(ang) > 0.35 || p.hitT > 0) return;
  const sp = rodSpeed(p); if (sp < 0.5) return;
  const amt = 0.06 + sp * 0.05; p.hitT = 0.35; rodKink(p, s, nx, nz, 0.18 + sp * 0.14); hurt(p, 'bend', amt, 'HIT A DOOR');
}
function sprayLand(S) {   // where the hose water lands: thrown at 7.5 m/s from the nozzle
  const v = 7.5, vx = S.ax * v, vy = S.ay * v, vz = S.az * v;
  let x = S.x, y = S.y, z = S.z, ux = vx, uy = vy, uz = vz;
  for (let k = 0; k < 60; k++) { const h = 0.03; uy -= 9.81 * h; x += ux * h; y += uy * h; z += uz * h; if (inWall(x, y, z)) break; const fl = floorAt(x, z, y + 0.3); if (y <= fl) { y = fl; break; } if (FX.court.base && Math.hypot(x - COURT.x, z - COURT.z) < 0.7 && y < 0.4) break; }
  return { x, y: Math.max(0, floorAt(x, z, y + 0.3)), z };
}
function facSnap() {
  const P = [...FX.parts.values()].map(p => ({ i: p.id, k: p.k, x: r2(p.x), y: r2(p.y), z: r2(p.z), ax: r2(p.ax), ay: r2(p.ay), az: r2(p.az), yw: r2(p.yw), ly: p.ly, s: p.st, h: p.h, c: r2(p.crack), b: r2(p.bend), rb: r2(p.rb), a: p.a, t: p.t, f: r2(p.f), mt: p.mat, n: p.n, ml: r2(p.melt), kn: p.kn ? p.kn.map(v => [r2(v[0]), r2(v[1])]) : 0 }));
  const S = FX.hose;
  return { p: P, pw: FX.power, ov: [FX.oven.id, r2(FX.oven.heat)], pr: [FX.press.id, FX.press.arm, r2(FX.press.ph)], st: FX.stand.id, ct: FX.court, fu: FX.furn.id, md: FX.molds,
    ho: [S.h, r2(S.x), r2(S.y), r2(S.z), S.on ? 1 : 0, r2(S.ax), r2(S.ay), r2(S.az)], o: FX.orders, sh: FX.shipped, q: FX.quota, br: FX.broke, er: FX.earned,
    m: FAC.money, cl: r2(FAC.clock), sf: FAC.shift };
}
function facApply(s) {   // clients: copy the host's factory
  const seen = new Set();
  for (const q of s.p) {
    seen.add(q.i);
    const p = FX.parts.get(q.i) || { id: q.i };
    Object.assign(p, { k: q.k, x: q.x, y: q.y, z: q.z, ax: q.ax, ay: q.ay, az: q.az, yw: q.yw, ly: q.ly, st: q.s, h: q.h, crack: q.c, bend: q.b, rb: q.rb, a: q.a, t: q.t, f: q.f, mat: q.mt, n: q.n, melt: q.ml, kn: q.kn || undefined });
    FX.parts.set(q.i, p);
  }
  for (const id of [...FX.parts.keys()]) if (!seen.has(id)) FX.parts.delete(id);
  FX.power = s.pw; FX.oven.id = s.ov[0]; FX.oven.heat = s.ov[1]; FX.press.id = s.pr[0]; FX.press.arm = s.pr[1]; FX.press.ph = s.pr[2]; FX.stand.id = s.st; FX.court = s.ct; FX.furn.id = s.fu; FX.molds = s.md;
  const S = FX.hose; [S.h, S.x, S.y, S.z, S.on, S.ax, S.ay, S.az] = s.ho; S.on = !!S.on;
  FX.orders = s.o; FX.shipped = s.sh; FX.quota = s.q; FX.broke = s.br; FX.earned = s.er;
  FAC.money = s.m; FAC.clock = s.cl; FAC.shift = s.sf;
}
function factoryShiftEnd() {   // 17:00 on the host: the shift's quota
  if (FX.shipped >= FX.quota) hostMoney(250, 'shift ' + (FAC.shift - 1) + ' quota met (' + FX.shipped + '/' + FX.quota + ' ' + THING + ')');
  else hostMoney(-100, 'shift ' + (FAC.shift - 1) + ' quota missed (' + FX.shipped + '/' + FX.quota + ' ' + THING + ')');
  FX.shipped = 0; FX.quota = FAC.shift + 1;
}

// ---------- everyone: events from the host ----------
function factoryEv(e) {
  const at = V3(e.x || 0, e.y || 0, e.z || 0), d = Math.hypot(at.x - local.pos.x, at.z - local.pos.z);
  switch (e.k) {
    case 'f_say': if (!e.to || e.to === local.id) { toast(e.t, 3); if (e.s && sfx[e.s]) sfx[e.s](); } break;
    case 'f_wet': facWet(e.x, e.z, e.y || 0); break;
    case 'f_hot': facHot(e.x, e.z, e.y || 0, e.g); break;
    case 'f_fx':
      if (e.t === 'shatter') { burst(at, 0xd8f4ff, 40, 4, 0.06, 1.2, 2, 9); burst(at, 0xffffff, 20, 3, 0.04, 1); sfx.crunch(); noise(0.5, 0.5, 5000); toast('💥 ' + e.why + '!', 3); shake = Math.max(shake, d < 6 ? 0.2 : 0); }
      else if (e.t === 'crack') { if (d < 14) { noise(0.12, 0.4, 4500); tone('triangle', 2400, 1800, 0.08, 0.1); } toast('⚠ ' + e.why + ': the ' + e.what + ' cracked (' + e.n + '%)', 2.5); popup('CRACK', at.clone().setY(at.y + 0.5), '#ff9a5a'); }
      else if (e.t === 'clang') { if (d < 14) { tone('square', 180, 120, 0.15, 0.15); tone('sine', 900, 860, 0.4, 0.08); } toast('⚠ ' + e.why + ': the ' + e.what + ' bent (' + e.n + '%)', 2.5); popup('CLANG', at.clone().setY(at.y + 0.5), '#ff9a5a'); }
      else if (e.t === 'thud') { if (d < 12) sfx.thud(); }
      else if (e.t === 'clunk') { if (d < 12) { sfx.thud(); sfx.click(); } }
      else if (e.t === 'bolt') { if (d < 14) for (let k = 0; k < 4; k++) tone('square', 1400, 1100, 0.04, 0.07, k * 0.09); }
      else if (e.t === 'deliver') { toast('📦 Parts delivered at the RECEIVING DOCK', 2.5); tone('square', 520, 520, 0.12, 0.12); tone('square', 390, 390, 0.2, 0.12, 0.15); }
      else if (e.t === 'ship') { popup('+$' + e.pay + (ROD_ONLY ? ' DELIVERED' : ' SHIPPED'), at, '#5fd85a'); burst(at, 0x5fd85a, 24, 3, 0.08, 1); sfx.ding(); }
      else if (e.t === 'topple') { sfx.boom(); toast('💥 THE HOOP FELL OVER! (' + e.why + ')', 3.5); shake = Math.max(shake, d < 10 ? 0.35 : 0); }
      else if (e.t === 'burn') { burst(at, 0xff8a1a, 24, 2, 0.08, 1); sfx.whoosh(); }
      else if (e.t === 'pour') { burst(at, e.g ? 0xffe9a0 : 0xff7a1a, 30, 1.5, 0.06, 0.8, 1, 4); if (d < 12) { noise(1.2, 0.25, 900); tone('sine', 200, 120, 0.8, 0.1); } }
      else if (e.t === 'cast') { if (d < 14) { noise(0.6, 0.2, 7000); sfx.click(); } toast('🧱 The ' + e.n.toLowerCase() + ' has set' + (e.bad ? ' (poured too cold: ' + e.bad + '% flawed)' : ': clean cast!'), 3); }
      else if (e.t === 'stamp') {
        PRESS_V.ram = 0.5; if (d < 16) { noise(0.25, 0.8, 300); tone('sine', 90, 40, 0.4, 0.5); } shake = Math.max(shake, d < 5 ? 0.25 : 0);
        toast(e.good ? '🟠 Perfect stamp! A true round rim' : '🟠 Stamped off-centre: the rim came out bent (' + e.n + '%)', 3);
        const P = local.pos; if (P.x > PRESS.x - 0.75 && P.x < PRESS.x + 0.75 && P.z > 7.0 && P.z < 7.9 && Math.abs(P.y) < 0.5) knock('SQUISHED BY THE PRESS', 4);
      }
      break;
  }
}
function facHot(x, z, y, glass) {   // molten metal / glass on the floor: burns anyone who steps in it until it cools
  const m = new THREE.Mesh(new THREE.CircleGeometry(rand(0.35, 0.55), 14), new THREE.MeshBasicMaterial({ color: glass ? 0xffe9a0 : 0xff6a10, transparent: true, opacity: 0.95 }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.015, z); scene.add(m); FX.hot.push({ x, z, y, m, t: 0, r: m.geometry.parameters.radius });
}
function facWet(x, z, y = 0) {   // hose water: a new puddle, or the one already there grows
  for (const pd of puddles) if (pd.water && Math.abs((pd.y || 0) - y) < 0.4 && Math.hypot(pd.x - x, pd.z - z) < Math.max(0.5, pd.s * 0.7)) { pd.s = Math.min(1.6, pd.s + 0.06); pd.m.scale.setScalar(pd.s / pd.s0); pd.t = 0; return; }
  addPuddle(x, z, 0.35, false, y, true);
}

// ---------- everyone: you and your hands ----------
function facMine() {
  for (const p of FX.parts.values()) { const i = p.h.indexOf(local.id); if (i >= 0) return { p, hi: i }; }
  return FX.hose.h === local.id ? { noz: true } : null;
}
function facHeld() { return !!FX.mine; }
function facHand() {
  const p = local.pos, f = V3(-Math.sin(local.yaw), 0, -Math.cos(local.yaw)), m = FX.mine;
  const long = m && m.p && m.p.k === 'pole';
  const h = { x: p.x + f.x * (long ? 0.24 : 0.6), y: p.y + (long ? 1.02 : 1.05), z: p.z + f.z * (long ? 0.24 : 0.6), yaw: local.yaw, pitch: local.pitch };   // a rod: where your character's hands are (see charWalk's rod pose)
  const q = { x: h.x, z: h.z }; pushOut(q, 0.12, h.y); h.x = q.x; h.z = q.z;
  return h;
}
function facSlow() {
  const m = FX.mine; if (!m || !m.p) return 1;
  if (m.p.k === 'pole') return m.p.h[0] && m.p.h[1] ? 0.8 : 0.5;
  return m.p.k === 'base' ? 0.7 : m.p.k === 'crucible' && m.p.n ? 0.65 : 1;
}
function facHeavy() { const m = FX.mine; return !!(m && m.p && (m.p.k === 'pole' || m.p.k === 'base' || m.p.k === 'crucible')); }
function facPutTarget() {   // E while carrying: put it in / on the station you're next to
  const m = FX.mine; if (!m || !m.p) return null;
  const p = m.p, P = local.pos, near = (x, z, r, y) => Math.hypot(P.x - x, P.z - z) < r && (y === undefined || Math.abs(P.y - y) < 1.2);
  if (near(FURN.p.x, FURN.z, 2.0, 0) && (p.k === 'steel' || p.k === 'sand' || p.k === 'crucible')) return { at: 'furnace', t: p.k === 'crucible' ? 'put the crucible in the FURNACE' : 'put it in the crucible to melt' };
  if (p.k === 'crucible') for (let i = 0; i < MOLDS.length; i++) { const D = MOLDS[i]; if (Math.abs(P.x - D.x) < D.w / 2 + 1.0 && Math.abs(P.z - D.z) < D.d / 2 + 0.6 && Math.abs(P.y) < 1.2) return { at: 'mold', i, t: 'pour into the ' + D.n + ' (' + FX.molds[i].fill + '/' + D.need + ')' }; }
  if (!ROD_ONLY && near(OVEN.x, OVEN.p.z, 2.2, 0) && (p.k === 'glass' || p.k === 'board')) return { at: 'oven', t: 'put it in the GLASS OVEN' };
  if (!ROD_ONLY && near(PRESS.x, PRESS.p.z, 2.2, 0) && (p.k === 'blank' || p.k === 'rim')) return { at: 'press', t: 'put it in the RIM PRESS' };
  if (!ROD_ONLY && near(STAND.c.x, STAND.c.z, 2.8, UP) && ['pole', 'board', 'rim', 'net'].includes(p.k)) return { at: 'stand', t: p.k === 'pole' ? 'lay it on the ASSEMBLY STAND' : 'bolt it onto the hoop' };
  if (!ROD_ONLY && near(COURT.x, COURT.z, 2.8, 0) && (p.k === 'base' || p.k === 'pole')) return { at: 'court', t: p.k === 'base' ? 'set the base on the court spot' : 'stand the hoop up on the base' };
  if (ROD_ONLY) return near(STAND.c.x, STAND.c.z, 2.8, UP) ? { at: 'ship', t: 'DELIVER IT' } : null;
  if (near(SHIP.x, SHIP.z, 1.8, 0)) return { at: 'ship', t: p.k === 'pole' && (p.a === 7 || ROD_ONLY) ? 'SHIP IT' : 'put it in for shipping / scrap' };
  return null;
}
function facInteract() {   // E. true if the factory used it
  if (FX.mine) {
    if (FX.mine.noz) { intent({ type: 'f_let', how: 'set' }); return true; }
    const T = facPutTarget();
    if (T) intent({ type: 'f_put', id: FX.mine.p.id, at: T.at, i: T.i }); else intent({ type: 'f_let', how: 'set' });
    sfx.pick(); return true;
  }
  if (focus && focus.fac) {
    if (focus.fac === 'noz') intent({ type: 'f_noz' }); else intent({ type: 'f_grab', id: focus.fac, hi: focus.hi || 0 });
    sfx.pick(); return true;
  }
  return false;
}
function facLetGo(how) {   // Q / right click: set it down. Knocked out: it falls
  if (!FX.mine) return false;
  if (FX.spray) { FX.spray = false; intent({ type: 'f_spray', on: false }); }
  intent({ type: 'f_let', how }); return true;
}
function facClick(down) {   // left mouse: spray the hose, or throw a small part
  const m = FX.mine; if (!m) return false;
  if (m.noz) { if (FX.spray !== down) { FX.spray = down; intent({ type: 'f_spray', on: down }); } return true; }
  if (!down) return true;
  if (m.p.k === 'pole' || m.p.k === 'base' || m.p.k === 'crucible') { toast('Too big to throw: E or Q to set it down', 1.5); return true; }
  const f = fwd(); intent({ type: 'f_let', how: 'throw', v: [f.x * 6, f.y * 6 + 2, f.z * 6] }); sfx.whoosh(); return true;
}
addEventListener('mouseup', e => { if (e.button === 0 && FX.spray) facClick(false); });
function facFocus(consider) {
  if (FX.mine || BALL.held || ROD.hand || local.hold) return;
  for (const p of FX.parts.values()) {
    if (p.st === 'oven' || p.st === 'press' || p.st === 'fly') continue;
    if (p.k === 'pole') { const hs = poleHandles(p); hs.forEach((s, i) => { if (!p.h[i]) consider(polePt(p, s), 2.4, { fac: p.id, hi: i }); }); }
    else if (!p.h[0]) consider(V3(p.x, p.y + (p.k === 'base' ? 0.3 : 0), p.z), 2.4, { fac: p.id, hi: 0 });
  }
  if (!ROD_ONLY && !FX.hose.h) consider(V3(FX.hose.x, FX.hose.y, FX.hose.z), 2.2, { fac: 'noz' });
}
function facFocusText(f) {
  if (f.fac === 'noz') return '🚿 HOSE<br><span class="k">E</span> pick up the nozzle';
  const p = FX.parts.get(f.fac); if (!p) return '';
  if (p.k === 'pole') {
    const two = p.h[0] || p.h[1];
    return partName(p) + partState(p) + '<br><span class="k">E</span> ' + (two ? 'grab the other end' : 'grab ' + (f.hi ? (p.a & 1 ? 'the top end (by the board)' : 'this end') : 'the bottom end')) + (two ? '' : ' · it\'s 3 m long: get a friend on the other end');
  }
  return partName(p) + partState(p) + '<br><span class="k">E</span> pick up' + (p.k === 'base' && p.st === 'court' ? ' (empty it first)' : '');
}
function facHeldText() {
  const m = FX.mine; if (!m) return '';
  if (m.noz) {
    const B = FX.parts.get(FX.court.base);
    return '🚿 HOSE · <span class="k">hold Click</span> spray · <span class="k">Q</span> put it down' + (B ? '<br>base ' + Math.round(B.f * 100) + '% full · order wants ' + Math.round(curFill() * 100) + '%' : '');
  }
  const p = m.p, T = facPutTarget();
  const two = p.k === 'pole' && p.h[0] && p.h[1];
  return partName(p) + partState(p) + (p.k === 'pole' ? (two ? ' · 🤝 carrying together' : ' · dragging (slow)') : '') +
    '<br>' + (T ? '<span class="k">E</span> ' + T.t + ' · ' : '<span class="k">E</span> set it down · ') + (p.k === 'pole' || p.k === 'base' || p.k === 'crucible' ? '<span class="k">Q</span> drop' : '<span class="k">Click</span> throw · <span class="k">Q</span> set down');
}
function facHud() {
  const o = FX.orders[0];
  if (ROD_ONLY) return '🦯 <b>' + FX.shipped + '/' + FX.quota + '</b> rods delivered this shift';
  return '🏀 <b>' + FX.shipped + '/' + FX.quota + '</b> hoops shipped this shift' + (o ? '<br><span class="dim">next order #' + o.n + ': base ' + Math.round(o.fill * 100) + '% full</span>' : '');
}

// ---------- everyone: the look of it ----------
const PRESS_V = { ram: 0 };
const pos = (o, x, y, z) => { o.position.set(x, y, z); return o; }, rot = (o, x, y, z) => { o.rotation.set(x, y, z); return o; };
const FMAT = {
  steel: new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.6, roughness: 0.4 }), dark: new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.4, roughness: 0.6 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xe8551e, metalness: 0.4, roughness: 0.5 }), grip: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 }),
  plastic: new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.7 }), water: new THREE.MeshPhongMaterial({ color: 0x3a8fd8, transparent: true, opacity: 0.75, shininess: 90 }),
  hose: new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.6 }), yellow: new THREE.MeshStandardMaterial({ color: 0xffc21a, roughness: 0.6 }),
};
function glassTex(kind, crack, id) {
  return canvasTex(240, 160, (c, W, H) => {
    if (kind === 'board') { c.fillStyle = '#f4f4f2'; c.fillRect(0, 0, W, H); c.strokeStyle = '#c62828'; c.lineWidth = 7; c.strokeRect(4, 4, W - 8, H - 8); c.lineWidth = 5; c.strokeRect(W / 2 - 34, H - 66, 68, 50); }
    else { c.fillStyle = 'rgba(190,230,255,0.45)'; c.fillRect(0, 0, W, H); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 3; c.strokeRect(2, 2, W - 4, H - 4); c.beginPath(); c.moveTo(30, 20); c.lineTo(70, 20); c.moveTo(30, 34); c.lineTo(50, 34); c.stroke(); }
    if (crack > 0.03) {   // cracks spread from one hit point
      const rnd = seeded(id), x0 = 40 + rnd() * (W - 80), y0 = 30 + rnd() * (H - 60), n = Math.round(3 + crack * 14);
      c.strokeStyle = kind === 'board' ? 'rgba(40,40,40,0.85)' : 'rgba(255,255,255,0.95)'; c.lineWidth = 1.5;
      for (let k = 0; k < n; k++) { let x = x0, y = y0, a = rnd() * 7; c.beginPath(); c.moveTo(x, y); for (let s = 0; s < 4 + crack * 6; s++) { a += rnd() - 0.5; x += Math.cos(a) * 14; y += Math.sin(a) * 14; c.lineTo(x, y); } c.stroke(); }
    }
  });
}
function glassMesh(kind, crack, id) {
  const tex = glassTex(kind, crack, id), clear = kind === 'glass';
  const face = clear ? new THREE.MeshPhongMaterial({ map: tex, transparent: true, shininess: 120, depthWrite: false, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ map: tex });
  const edge = clear ? new THREE.MeshPhongMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.6 }) : M(0xdddddd);
  return new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.025), [edge, edge, edge, edge, face, face]);
}
function netLines(rr) {
  const pts = [], N = 14, r2_ = rr * 0.62, drop = 0.48;
  for (let k = 0; k < N; k++) {
    const a = k / N * Math.PI * 2, a2 = (k + 0.5) / N * Math.PI * 2, top = V3(Math.cos(a) * rr, 0, Math.sin(a) * rr);
    for (const b of [a2, a2 - Math.PI * 2 / N]) pts.push(top, V3(Math.cos(b) * r2_, -drop, Math.sin(b) * r2_));
    pts.push(V3(Math.cos(a) * r2_, -drop, Math.sin(a) * r2_), V3(Math.cos(a + Math.PI * 2 / N) * r2_, -drop, Math.sin(a + Math.PI * 2 / N) * r2_));
  }
  return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xf2f2f2 }));
}
function rimMesh(bend, blank) {
  const g = new THREE.Group(), t = new THREE.Mesh(new THREE.TorusGeometry(RIM_R, blank ? 0.03 : 0.018, 8, 32), blank ? FMAT.steel : FMAT.orange); g.add(t);
  if (!blank) { const pl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.12), FMAT.orange); pl.position.set(0, -RIM_R - 0.03, 0); g.add(pl); }
  t.scale.set(1 + bend * 0.35, 1 - bend * 0.3, 1); return g;
}
function baseMesh(f) {
  const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 0.75), FMAT.plastic); b.position.y = 0.175; g.add(b);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), new THREE.MeshBasicMaterial({ color: 0x0a1622 })); win.position.set(0, 0.175, 0.376); g.add(win);
  if (f > 0.01) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.24 * Math.min(1, f)), new THREE.MeshBasicMaterial({ color: f > 1 ? 0xff5a4a : 0x3a8fd8 })); w.position.set(0, 0.055 + 0.12 * Math.min(1, f), 0.377); g.add(w); }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12), FMAT.yellow); cap.position.set(0.35, 0.37, 0.15); g.add(cap);
  return g;
}
function poleMesh(p) {
  if (!p.a) {   // a plain rod: a tube along its real (kinked) shape
    const g = new THREE.Group(), pts = rodShape(p);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 60, 0.045, 10), FMAT.dark));
    for (const [a, b2] of [[0, 1], [pts.length - 1, pts.length - 2]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.3, 10), FMAT.grip), d = pts[b2].clone().sub(pts[a]).normalize();
      m.position.copy(pts[a]).addScaledVector(d, 0.15); m.quaternion.setFromUnitVectors(V3(0, 1, 0), d); g.add(m);
    }
    if (p.t) { const tag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.02), new THREE.MeshBasicMaterial({ color: 0x3fd94a })); tag.position.set(0, 0.5, 0.06); g.add(tag); }
    return g;
  }
  const g = new THREE.Group(), half = POLE_L / 2, bend = Math.min(1.2, p.bend);
  const cyl = new THREE.CylinderGeometry(0.045, 0.045, half, 12);
  const lo = new THREE.Mesh(cyl, FMAT.dark); lo.position.y = half / 2; g.add(lo);
  const up = new THREE.Group(); up.position.y = half; up.rotation.z = bend * 0.4; g.add(up);
  const hi = new THREE.Mesh(cyl, FMAT.dark); hi.position.y = half / 2; up.add(hi);
  const grip = (s) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.3, 10), FMAT.grip); if (s <= half) { m.position.y = s; g.add(m); } else { m.position.y = s - half; up.add(m); } };
  grip(0.15); grip(p.a & 1 ? 2.4 : POLE_L - 0.15);
  if (p.a & 1) {
    const b = glassMesh('board', p.crack, p.id); b.position.set(0, 2.95 - half, 0.12); up.add(b);
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.12), FMAT.dark); br.position.set(0, 2.85 - half, 0.06); up.add(br);
  }
  if (p.a & 2) { const r = rimMesh(p.rb, false); r.rotation.x = Math.PI / 2; r.position.set(0, 2.7 - half, 0.55); up.add(r); }
  if (p.a & 4) { const n = netLines(RIM_R); n.position.set(0, 2.7 - half, 0.55); up.add(n); }
  if (p.t) { const tag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.02), new THREE.MeshBasicMaterial({ color: 0x3fd94a })); tag.position.set(0, 0.5, 0.06); g.add(tag); }
  return g;
}
function partMesh(p) {
  if (p.k === 'pole') return poleMesh(p);
  if (p.k === 'glass' || p.k === 'board') return glassMesh(p.k, p.crack, p.id);
  if (p.k === 'blank' || p.k === 'rim') return rimMesh(p.bend, p.k === 'blank');
  if (p.k === 'net') return netLines(RIM_R * 0.9);
  if (p.k === 'base') return baseMesh(p.f);
  if (p.k === 'steel') { const g = new THREE.Group(); for (let i = 0; i < p.n; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.14), FMAT.steel); b.position.set(0, 0.05 + i * 0.1, (i % 2 ? 0.02 : -0.02)); b.rotation.y = i % 2 ? 0.15 : -0.1; g.add(b); } return g; }
  if (p.k === 'sand') { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.34), new THREE.MeshLambertMaterial({ map: labelTex('SAND', '#c8a86a', '#5a4320', 256, 128, 'bold 70px Arial') })); b.position.y = 0.11; g.add(b); return g; }
  if (p.k === 'crucible') {
    const g = new THREE.Group(), pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a3330, roughness: 0.9, side: THREE.DoubleSide })); pot.position.y = 0.21; g.add(pot);
    const bot = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16), FMAT.dark); bot.rotation.x = -Math.PI / 2; bot.position.y = 0.01; g.add(bot);
    for (const sx of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 10, Math.PI), FMAT.steel); h.position.set(sx * 0.25, 0.32, 0); h.rotation.set(0, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 0); g.add(h); }
    if (p.n) {
      const hot = p.melt, col = p.mat === 'glass' ? new THREE.Color(0x6a5a3a).lerp(new THREE.Color(0xffe9a0), hot) : new THREE.Color(0x555555).lerp(new THREE.Color(0xff6a10), hot);
      const top = new THREE.Mesh(new THREE.CircleGeometry(0.17 + 0.06 * p.n / CRUCIBLE_MAX, 16), new THREE.MeshBasicMaterial({ color: col })); top.rotation.x = -Math.PI / 2; top.position.y = 0.04 + 0.33 * p.n / CRUCIBLE_MAX; g.add(top);
    }
    return g;
  }
}
function partSig(p) { return [p.k, p.a, Math.round(p.crack * 8), Math.round(p.bend * 10), Math.round(p.rb * 6), p.t, Math.round(p.f * 24), p.mat, p.n, Math.round((p.melt || 0) * 8), p.kn ? p.kn.map(v => Math.round(v[0] * 25) + ':' + Math.round(v[1] * 25)).join('') : ''].join(); }
const _fq = new THREE.Quaternion(), _fe = new THREE.Euler(0, 0, 0, 'YXZ');
function renderParts(dt) {
  const host = isHost(), k = host ? 1 : Math.min(1, dt * 14);
  for (const [id, M_] of FX.mesh) if (!FX.parts.has(id)) { scene.remove(M_.g); FX.mesh.delete(id); }
  for (const p of FX.parts.values()) {
    let M_ = FX.mesh.get(p.id); const sig = partSig(p);
    if (!M_ || M_.sig !== sig) { const old = M_ && M_.g; M_ = { g: partMesh(p), sig }; if (old) { M_.g.position.copy(old.position); M_.g.quaternion.copy(old.quaternion); scene.remove(old); } else M_.fresh = 1; scene.add(M_.g); FX.mesh.set(p.id, M_); }
    // where it should be (on a client: your own part follows your hands right away, not the host's copy)
    let x = p.x, y = p.y, z = p.z;
    if (p.k === 'pole') {
      let P = p; const i = p.h.indexOf(local.id);
      if (!host && i >= 0) { P = Object.assign({}, p); const hs = poleHandles(p), H = facHand(), other = p.h[1 - i] ? hs[1 - i] : (hs[i] < POLE_L / 2 ? POLE_L : 0); poleFrom(P, hs[i], V3(H.x, H.y, H.z), other, polePt(p, other)); if (rodHit(P, [hs[i]])) P = p; }
      x = P.x; y = P.y; z = P.z; poleQuat(P, _fq);
    } else {
      let P = p;
      if (!host && p.h[0] === local.id) { P = Object.assign({}, p); shortPose(P, facHand()); }
      x = P.x; y = P.y; z = P.z; _fe.set(P.ly ? KIND[p.k].lay : 0, P.yw, 0); _fq.setFromEuler(_fe);
    }
    const kk = M_.fresh || (!host && p.h.includes(local.id)) ? 1 : k; M_.fresh = 0;
    M_.g.position.lerp(V3(x, y, z), kk); M_.g.quaternion.slerp(_fq, kk);
  }
}

// ---------- the stations (built once, on everyone's screen) ----------
const FSCR = [];   // little screens redrawn a few times a second
function facScreen(w, h, cw, ch, draw) {
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })); FSCR.push({ cv, tex, draw }); return m;
}
function facBar(c, x, y, w, h, f, col, zone) {
  c.fillStyle = '#111'; c.fillRect(x, y, w, h);
  if (zone) { c.fillStyle = 'rgba(63,217,74,0.35)'; c.fillRect(x + w * zone[0], y, w * (zone[1] - zone[0]), h); }
  c.fillStyle = col; c.fillRect(x + 3, y + 3, (w - 6) * clamp(f, 0, 1), h - 6);
}
function buildFactory() {
  const add = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); return o; };
  const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  const floorMark = (x, z, w, d, col, y = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 })); m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.006, z); scene.add(m); return m; };
  const frame = (x, z, w, d, col, y = 0) => { for (const [a, b, ww, dd] of [[x, z - d / 2, w, 0.08], [x, z + d / 2, w, 0.08], [x - w / 2, z, 0.08, d], [x + w / 2, z, 0.08, d]]) floorMark(a, b, ww, dd, col, y); };

  if (!ROD_ONLY) {   // GLASS OVEN (coolant room)
  const ov = new THREE.Group(); ov.add(pos(box(1.6, 1.7, 1.0, FMAT.dark), 0, 0.85, 0));
  const door = box(1.0, 0.6, 0.04, new THREE.MeshStandardMaterial({ color: 0x220800, emissive: 0xff5a10, emissiveIntensity: 0 })); door.position.set(0, 0.95, 0.51); ov.add(door); FX.ovenDoor = door;
  const ovs = facScreen(1.0, 0.3, 320, 96, (c, W, H) => { c.fillStyle = '#120600'; c.fillRect(0, 0, W, H); c.fillStyle = '#ffb36b'; c.font = 'bold 34px monospace'; c.fillText(FX.power.oven ? (FX.oven.id ? 'HEAT ' + Math.round(FX.oven.heat * 100) + '%' : 'EMPTY') : 'NO POWER', 10, 34); facBar(c, 10, 46, W - 20, 40, FX.oven.heat, FX.oven.heat > 0.85 ? '#ff3a1a' : '#ff8a1a'); });
  ovs.position.set(0, 1.45, 0.505); ov.add(ovs); add(ov, OVEN.x, 0, OVEN.z + 0.0);
  block(OVEN.x - 0.8, OVEN.x + 0.8, OVEN.z - 0.5, OVEN.z + 0.5, 1.7);
  sign('GLASS OVEN', '#7a1f00', '#fff', OVEN.x, 2.2, OVEN.z + 0.51, 0, 1.6, 0.3);
  addControl(V3(OVEN.x, 0.95, OVEN.z + 0.55), () => FX.mine ? '' : FX.oven.id ? '🔥 GLASS OVEN · ' + (FX.power.oven ? 'baking ' + Math.round(FX.oven.heat * 100) + '%' : 'NO POWER') + '<br><span class="k">E</span> take it out (bake it to 60–85%: the control room can see)' : '🔥 GLASS OVEN · bring a glass sheet' + (FX.power.oven ? '' : ' · NO POWER'), () => intent({ type: 'f_act', at: 'oven' }), 2.0, true);

  // FURNACE (coolant room, west wall): the crucible sits inside; melt steel bars or sand
  const fu = new THREE.Group(); fu.add(pos(box(1.2, 1.9, 1.3, new THREE.MeshStandardMaterial({ color: 0x4a3a32, roughness: 0.9 })), 0, 0.95, 0));
  const mouth = box(0.04, 0.6, 0.7, new THREE.MeshStandardMaterial({ color: 0x200500, emissive: 0xff3a00, emissiveIntensity: 0 })); mouth.position.set(0.61, 0.75, 0); fu.add(mouth); FX.furnMouth = mouth;
  fu.add(pos(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 1.2, 10), FMAT.dark), 0, 2.4, 0));
  add(fu, FURN.x - 0.05, 0, FURN.z); block(FURN.x - 0.65, FURN.x + 0.55, FURN.z - 0.65, FURN.z + 0.65, 1.9);
  const fus = facScreen(0.9, 0.3, 300, 100, (c, W, H) => { c.fillStyle = '#140400'; c.fillRect(0, 0, W, H); const C = FX.parts.get(FX.furn.id); c.fillStyle = '#ff9a5a'; c.font = 'bold 28px monospace';
    c.fillText(!FX.power.furnace ? 'NO POWER' : !C ? 'NO CRUCIBLE' : !C.n ? 'LOAD IT' : C.melt >= 0.99 ? 'MOLTEN!' : 'MELT ' + Math.round(C.melt * 100) + '%', 10, 32); if (C && C.n) facBar(c, 10, 50, W - 20, 36, C.melt, C.melt >= 0.99 ? '#ffd23f' : '#ff6a10'); });
  add(fus, FURN.x + 0.56, 1.5, FURN.z, Math.PI / 2);
  sign('FURNACE', '#5a1a00', '#fff', R['COOLANT ROOM'].x0 + 0.13, 2.6, FURN.z, Math.PI / 2, 1.4, 0.3);
  addControl(V3(FURN.x + 0.6, 1.0, FURN.z), () => FX.mine ? '' : (() => { const C = FX.parts.get(FX.furn.id); return '🌋 FURNACE' + (FX.power.furnace ? '' : ' · NO POWER (control room)') + '<br>' + (!C ? 'bring the crucible back' : !C.n ? 'bring steel bars or sand to melt' : C.melt >= 0.99 ? 'MOLTEN: grab the crucible and pour it into a mold (across the hall)' : 'melting ' + Math.round(C.melt * 100) + '%'); })(), () => {}, 1.6, true);

  // MOLDS (waste storage): pole, rim and glass sheet
  MOLDS.forEach((D, i) => {
    const g = new THREE.Group(); g.add(pos(box(D.w, 0.65, D.d, FMAT.dark), 0, 0.325, 0));
    const fill = box(D.w - 0.2, 0.02, D.d - 0.2, new THREE.MeshStandardMaterial({ color: 0x111111, emissive: D.mat === 'glass' ? 0xffd27a : 0xff5a10, emissiveIntensity: 0 })); fill.position.y = 0.66; g.add(fill); D.glow = fill;
    add(g, D.x, 0, D.z); block(D.x - D.w / 2, D.x + D.w / 2, D.z - D.d / 2, D.z + D.d / 2, 0.65);
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), new THREE.MeshBasicMaterial({ map: labelTex(D.n, '#3a2a1a', '#ffcf8a', 384, 96, 'bold 42px Arial') }));
    const side = D.x < -14 ? 1 : -1; lab.position.set(D.x + side * (D.w / 2 + 0.01), 0.45, D.z); lab.rotation.y = side * Math.PI / 2; scene.add(lab);
    addControl(V3(D.x, 0.75, D.z), () => { const M = FX.molds[i]; return FX.mine ? '' : '🧱 ' + D.n + ' · takes ' + D.need + ' ' + (D.mat === 'glass' ? 'sand' : 'steel') + ' of melt<br>' + (M.cool > 0 ? 'setting... ' + Math.ceil(M.cool) + 's' : M.fill ? M.fill + '/' + D.need + ' poured: hurry, it sets in ' + Math.ceil(M.wait) + 's' : 'bring a crucible of molten ' + (D.mat === 'glass' ? 'glass' : 'steel')); }, () => {}, 1.8, true);
  });
  sign('MOLDS', '#5a3a10', '#fff', -14, 2.4, R['WASTE STORAGE'].z0 + 0.13, 0, 1.2, 0.3);

  // RIM PRESS (waste storage)
  const pr = new THREE.Group(); pr.add(pos(box(1.4, 0.55, 0.9, FMAT.dark), 0, 0.275, 0));
  for (const sx of [-0.62, 0.62]) pr.add(pos(box(0.14, 2.2, 0.9, FMAT.yellow), sx, 1.1, 0));
  pr.add(pos(box(1.4, 0.4, 0.9, FMAT.dark), 0, 2.0, 0));
  const ram = box(1.0, 0.25, 0.8, FMAT.steel); ram.position.set(0, 1.6, 0); pr.add(ram); PRESS_V.mesh = ram;
  const prs = facScreen(0.9, 0.3, 300, 100, (c, W, H) => { c.fillStyle = '#0b0b0b'; c.fillRect(0, 0, W, H); c.fillStyle = '#3fd94a'; c.fillRect(W / 2 - 27, 50, 54, 40); c.fillStyle = '#ffc21a'; c.font = 'bold 30px monospace'; c.fillText(FX.power.press ? (FX.press.arm ? 'STAMP IN GREEN' : 'READY') : 'NO POWER', 10, 32);
    const n = FX.press.arm ? Math.sin(FX.press.ph * 2.6) : 0; c.fillStyle = '#fff'; c.fillRect(W / 2 + n * (W / 2 - 20) - 3, 44, 6, 52); });
  prs.position.set(0, 2.0, 0.455); pr.add(prs); add(pr, PRESS.x, 0, PRESS.z, Math.PI);
  block(PRESS.x - 0.7, PRESS.x + 0.7, PRESS.z - 0.45, PRESS.z + 0.45, 2.2);
  const stripe = hazardTex.clone(); stripe.needsUpdate = true; stripe.repeat.set(2, 1);
  const dz = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.85), new THREE.MeshBasicMaterial({ map: stripe, transparent: true, opacity: 0.85 })); dz.rotation.x = -Math.PI / 2; dz.position.set(PRESS.x, 0.006, 7.45); scene.add(dz);
  sign('RIM PRESS', '#6b5300', '#fff', PRESS.x, 2.5, PRESS.z - 0.46, Math.PI, 1.4, 0.3);
  const btn = new THREE.Group(); btn.add(pos(box(0.3, 1.0, 0.3, FMAT.dark), 0, 0.5, 0)); btn.add(pos(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 16), new THREE.MeshStandardMaterial({ color: 0xd22, emissive: 0x400 })), 0, 1.03, 0));
  add(btn, PRESS.btn.x, 0, PRESS.btn.z); block(PRESS.btn.x - 0.15, PRESS.btn.x + 0.15, PRESS.btn.z - 0.15, PRESS.btn.z + 0.15, 1.0);
  addControl(V3(PRESS.btn.x, 1.05, PRESS.btn.z), () => { if (FX.mine) return ''; const P = FX.parts.get(FX.press.id); return '⚙ RIM PRESS' + (FX.power.press ? '' : ' · NO POWER') + '<br>' + (!P ? 'bring a rim blank' : P.k === 'rim' ? '<span class="k">E</span> take the rim out' : FX.press.arm ? '<span class="k">E</span> STAMP (in the green!)' : '<span class="k">E</span> start the press · stand clear of the stripes'); }, () => intent({ type: 'f_act', at: 'press' }), 1.8, true);

  // ASSEMBLY STAND (machine room)
  for (const x of [STAND.a.x + 0.3, STAND.a.x + 2.7]) { const t = box(0.4, 0.95, 0.6, FMAT.yellow); add(t, x, UP + 0.475, STAND.a.z); block(x - 0.2, x + 0.2, STAND.a.z - 0.3, STAND.a.z + 0.3, UP + 0.95, { y0: UP }); }
  const sts = facScreen(1.6, 0.6, 400, 150, (c, W, H) => {
    c.fillStyle = '#10151c'; c.fillRect(0, 0, W, H); c.font = 'bold 26px monospace'; c.fillStyle = '#5fd8ff'; c.fillText('ASSEMBLY', 14, 32);
    const S = FX.parts.get(FX.stand.id), a = S ? S.a : -1;
    [['POLE', a >= 0], ['BOARD', a > 0 && a & 1], ['RIM', a > 0 && a & 2], ['NET', a > 0 && a & 4]].forEach(([n, ok], i) => { c.fillStyle = ok ? '#3fd94a' : '#555'; c.fillRect(14 + i * 96, 60, 86, 60); c.fillStyle = ok ? '#021507' : '#bbb'; c.font = 'bold 20px monospace'; c.fillText(n, 22 + i * 96, 98); });
  });
  sts.position.set(STAND.c.x, UP + 2.0, R['MACHINE ROOM'].z0 + 0.13); scene.add(sts);
  frame(STAND.c.x, STAND.a.z, 4.4, 1.8, 0xffc21a, UP);
  sign('ASSEMBLY STAND', '#1d3557', '#fff', STAND.c.x, UP + 2.6, R['MACHINE ROOM'].z0 + 0.13, 0, 2.2, 0.35);

  // TEST COURT (contamination): the base spot, the tap and hose, a few balls
  frame(COURT.x, COURT.z, 1.5, 1.1, 0xffffff); floorMark(COURT.x, COURT.z + 2.6, 3.0, 0.08, 0xffffff);
  const cts = facScreen(1.4, 0.55, 420, 165, (c, W, H) => {
    c.fillStyle = '#0d1a10'; c.fillRect(0, 0, W, H); c.font = 'bold 24px monospace'; c.fillStyle = '#9fffb0'; c.fillText('TEST COURT', 14, 30);
    const B = FX.parts.get(FX.court.base), want = curFill();
    c.font = 'bold 20px monospace'; c.fillStyle = '#ddd'; c.fillText(B ? 'BASE ' + Math.round(B.f * 100) + '%  WANT ' + Math.round(want * 100) + '%' : 'NO BASE: ORDER ONE', 14, 62);
    if (B) facBar(c, 14, 74, W - 28, 30, B.f, B.f > want + 0.1 ? '#ff5a4a' : B.f < want - 0.1 ? '#ffc21a' : '#3fd94a', [want - 0.1, want + 0.1]);
    const P = FX.parts.get(FX.court.hoop); c.fillStyle = '#fff'; c.fillText(!P ? 'BRING A FINISHED HOOP' : P.t ? 'PASSED! SHIP IT' : FX.court.tip > 0 ? '!! WOBBLING !!' : 'MADE ' + FX.court.makes + '/2', 14, 140);
  });
  add(cts, -6.86, 2.0, -4.6, Math.PI / 2);
  const tap = new THREE.Group(); tap.add(rot(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 10), FMAT.steel), 0, 0, Math.PI / 2));
  tap.add(rot(pos(new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 6, 14), new THREE.MeshStandardMaterial({ color: 0xd22 })), 0.05, 0.08, 0), 0, Math.PI / 2, 0));
  add(tap, TAP.x + 0.1, TAP.y, TAP.z);
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.15, 18), FMAT.hose); reel.rotation.z = Math.PI / 2; add(reel, TAP.x + 0.1, TAP.y - 0.35, TAP.z + 0.6);
  // the hose: a rope of little pieces from the tap to the nozzle
  FX.rope = []; FX.ropeM = []; const N = 29, segGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 6); segGeo.translate(0, 0.5, 0);
  for (let i = 0; i < N; i++) { FX.rope.push({ p: V3(TAP.x + 0.2 + i * 0.01, 0.05, TAP.z), o: V3(TAP.x + 0.2 + i * 0.01, 0.05, TAP.z) }); if (i) { const m = new THREE.Mesh(segGeo, FMAT.hose); scene.add(m); FX.ropeM.push(m); } }
  const noz = new THREE.Group(); noz.add(rot(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.25, 10), FMAT.yellow), Math.PI / 2, 0, 0));
  scene.add(noz); FX.noz = noz;
  FX.drops = []; const dg = new THREE.SphereGeometry(0.035, 5, 4), dm = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 90; i++) { const m = new THREE.Mesh(dg, dm); m.visible = false; scene.add(m); FX.drops.push({ m, v: V3(), on: false }); }
  if (BALL.m) for (const [x, z] of [[2.6, -1.2], [3.1, -0.8], [-2.6, -1.0]]) {
    const m = BALL.m.clone(); m.position.set(x, BALL.R, z); scene.add(m); BALLS.push({ m, v: V3(), held: false, rest: true, ce: 0 });
    addControl(m.position, () => BALL.held || FX.mine ? '' : '🏀 BASKETBALL<br><span class="k">E</span> pick it up (make 2 shots to test a hoop)', () => grabBall(m), 2.4, true);
  }
  addControl(V3(COURT.x + 0.55, 0.4, COURT.z + 0.38), () => { const B = FX.parts.get(FX.court.base); return FX.mine || !B || FX.court.hoop ? '' : '🛢 BASE ' + Math.round(B.f * 100) + '% full (order wants ' + Math.round(curFill() * 100) + '%)<br><span class="k">E</span> open the drain a bit' + (B.f < 0.05 ? ' · or pick it up' : ''); }, () => intent({ type: 'f_act', at: 'drain' }), 1.6, true);

  }
  // SHIPPING + the parts kiosk (receiving dock)
  if (ROD_ONLY) {   // the rod drop-off: the far end of the building, upstairs
    frame(STAND.c.x, STAND.a.z, 4.0, 1.6, 0x3fd94a, UP); floorMark(STAND.c.x, STAND.a.z, 3.9, 1.5, 0x153d1a, UP);
    sign('ROD DELIVERY', '#1b5e20', '#fff', STAND.c.x, UP + 2.4, R['MACHINE ROOM'].z0 + 0.13, 0, 2.2, 0.35);
  } else {
    frame(SHIP.x, SHIP.z, 1.8, 1.8, 0x3fd94a); floorMark(SHIP.x, SHIP.z, 1.7, 1.7, 0x153d1a);
    sign('SHIPPING', '#1b5e20', '#fff', R['RECEIVING DOCK'].x0 + 0.13, 2.2, SHIP.z, Math.PI / 2, 1.6, 0.3);
  }
  const ks = new THREE.Group(); ks.add(pos(box(0.12, 1.4, 2.2, FMAT.dark), 0, 1.0, 0)); add(ks, KIOSK.x - 0.06, 0, KIOSK.z);
  block(KIOSK.x - 0.15, KIOSK.x + 0.1, KIOSK.z - 1.1, KIOSK.z + 1.1, 1.7);
  sign(ROD_ONLY ? 'ORDER RODS' : 'ORDER PARTS', '#1d3557', '#fff', KIOSK.x - 0.13, 1.95, KIOSK.z, -Math.PI / 2, 2.0, 0.3);
  (ROD_ONLY ? [['pole', 'ROD', 40]] : [['kit', 'FULL KIT', 60], ['steel', 'STEEL', 10], ['sand', 'SAND', 10], ['net', 'NET', 10], ['base', 'BASE', 40]]).forEach(([k, n, c], i) => {
    const z = KIOSK.z - (ROD_ONLY ? 0 : 0.8) + i * (ROD_ONLY ? 0.5 : 0.4), b = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: canvasTex(256, 256, (cc, W, H) => { cc.fillStyle = k === 'kit' ? '#2e7d32' : '#37474f'; cc.fillRect(0, 0, W, H); cc.fillStyle = '#fff'; cc.textAlign = 'center'; cc.font = 'bold 50px Arial'; cc.fillText(n, W / 2, 110); cc.font = 'bold 64px Arial'; cc.fillStyle = '#ffd23f'; cc.fillText('$' + c, W / 2, 190); }) }));
    add(b, KIOSK.x - 0.13, 1.25, z, -Math.PI / 2);
    addControl(V3(KIOSK.x - 0.13, 1.25, z), () => FX.mine ? '' : '📦 ORDER ' + n + ' · $' + c + (k === 'pole' ? ' (3 m long: carry it up to the MACHINE ROOM)' : k === 'kit' ? ' (3 steel bars, a sand bag, a net)' : k === 'steel' ? ' (one bar: a pole takes 2, a rim 1)' : k === 'sand' ? ' (melts into one glass sheet)' : '') + '<br><span class="k">E</span> buy (you have $' + FAC.money + ')', () => intent({ type: 'f_act', at: 'kiosk', arg: k }), 1.4, true);
  });

  // CONTROL ROOM: power for the machines, and a screen with what's going on
  const cx = FCONSOLE.x, cz = FCONSOLE.z;
  add(box(1.3, 0.9, 0.55, FMAT.dark), cx, UP + 0.45, cz); block(cx - 0.65, cx + 0.65, cz - 0.28, cz + 0.4, UP + 0.9, { y0: UP });
  const cs = facScreen(1.2, 0.5, 480, 200, (c, W, H) => {
    c.fillStyle = '#021507'; c.fillRect(0, 0, W, H); c.font = 'bold 26px monospace'; c.fillStyle = '#5dff7e'; c.fillText('FACTORY', 14, 30); c.textAlign = 'right'; c.fillText(FX.shipped + '/' + FX.quota + ' SHIPPED', W - 14, 30); c.textAlign = 'left';
    c.font = 'bold 20px monospace';
    if (ROD_ONLY) { c.font = 'bold 30px monospace'; c.fillStyle = '#d4ffd9'; const out = [...FX.parts.values()].filter(p => p.k === 'pole').length; c.fillText('RODS ON THE WAY ' + out, 14, 80); c.fillText('DELIVERED ' + FX.shipped + '/' + FX.quota, 14, 120); facBar(c, 14, 134, W - 28, 26, FX.shipped / Math.max(1, FX.quota), '#5dff7e'); c.font = 'bold 20px monospace'; c.fillText('SCRAPPED ' + FX.broke, 14, 190); return; }
    c.fillStyle = FX.power.oven ? '#d4ffd9' : '#2fa24f'; c.fillText('OVEN  ' + (FX.power.oven ? 'ON ' : 'OFF') + (FX.oven.id ? '  ' + Math.round(FX.oven.heat * 100) + '%' : '  empty'), 14, 66);
    if (FX.oven.id) facBar(c, 14, 76, W - 28, 26, FX.oven.heat, FX.oven.heat > 0.85 ? '#ff5a4a' : '#5dff7e', [0.55, 0.85]);
    c.fillStyle = FX.power.press ? '#d4ffd9' : '#2fa24f'; c.fillText('PRESS ' + (FX.power.press ? 'ON ' : 'OFF') + (FX.press.id ? '  loaded' : '  empty'), 14, 132);
    const C = FX.parts.get(FX.furn.id); c.fillStyle = FX.power.furnace ? '#d4ffd9' : '#2fa24f'; c.fillText('FURN  ' + (FX.power.furnace ? 'ON ' : 'OFF') + (C && C.n ? '  ' + Math.round(C.melt * 100) + '% melted' : '  empty'), 250, 132);
    const o = FX.orders[0]; c.fillStyle = '#d4ffd9'; c.fillText(o ? 'NEXT: #' + o.n + ' BASE ' + Math.round(o.fill * 100) + '%' : '', 14, 168); c.fillText('BROKEN ' + FX.broke, W - 150, 168);
  });
  cs.position.set(cx, UP + 0.93, cz - 0.05); cs.lookAt(cx, UP + 0.93 + 1, cz - 0.05 - 0.45); scene.add(cs);
  FX.levers = {};
  (ROD_ONLY ? [] : [['furnace', cx - 0.45, 'FURNACE'], ['oven', cx, 'OVEN'], ['press', cx + 0.45, 'PRESS']]).forEach(([k, x, n]) => {
    const g = new THREE.Group(); g.add(pos(box(0.06, 0.3, 0.06, FMAT.steel), 0, 0.15, 0)); g.add(pos(new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshStandardMaterial({ color: k === 'oven' ? 0xff5a10 : k === 'furnace' ? 0xd02020 : 0xffc21a })), 0, 0.3, 0));
    add(g, x, UP + 0.9, cz - 0.15); FX.levers[k] = g;
    addControl(V3(x, UP + 1.05, cz - 0.15), () => FX.mine ? '' : ({ oven: '🔥 GLASS OVEN power', press: '⚙ RIM PRESS power', furnace: '🌋 FURNACE power' })[k] + ': ' + (FX.power[k] ? 'ON' : 'OFF') + '<br><span class="k">E</span> switch it ' + (FX.power[k] ? 'off' : 'on') + ' (costs a little while on)', () => intent({ type: 'f_act', at: 'power', arg: k }), 1.5, true);
  });

  // start: one empty base on the court
  if (isHost() && !FX.parts.size) { if (!ROD_ONLY) { const B = newPart('base', COURT.x, 0, COURT.z); B.st = 'court'; B.ly = 0; FX.court.base = B.id; }
    if (!ROD_ONLY) { const C = newPart('crucible', FURN.x + 0.05, 0.55, FURN.z); C.st = 'furnace'; C.y = 0.55; C.ly = 0; FX.furn.id = C.id; } }
}

// ---------- everyone: every frame ----------
function facStep(dt) {
  FX.mine = facMine();
  // your hands: the host uses them right away, everyone else sends them
  if (FX.mine) { const h = facHand(); if (isHost()) FX.hands[local.id] = h; else if ((FX.handT -= dt) <= 0) { FX.handT = 0.066; intent(Object.assign({ type: 'f_hand' }, h)); } }
  else if (FX.spray) { FX.spray = false; intent({ type: 'f_spray', on: false }); }
  if (isHost()) facHost(dt);
  renderParts(dt);
  // the test hoop's rim, backboard and base: real things the ball (and you) bump into
  const hoop = FX.parts.get(FX.court.hoop), B = FX.parts.get(FX.court.base);
  syncBlock('base', !!B && B.st === 'court', () => block(COURT.x - 0.55, COURT.x + 0.55, COURT.z - 0.375, COURT.z + 0.375, 0.35));
  syncBlock('board', !!(hoop && hoop.a & 1), () => block(COURT.x - 0.6, COURT.x + 0.6, COURT.a.z + 0.12 - 0.02, COURT.a.z + 0.12 + 0.02, COURT.a.y + 3.35, { y0: COURT.a.y + 2.55 }));
  syncBlock('post', !!hoop, () => block(COURT.x - 0.06, COURT.x + 0.06, COURT.a.z - 0.06, COURT.a.z + 0.06, COURT.a.y + 3.0));
  window.FAC_RIMS.length = 0;
  if (hoop && hoop.a & 2) window.FAC_RIMS.push({ c: COURT.rim, rr: RIM_R * (1 - hoop.rb * 0.15), tube: 0.018, make: () => intent({ type: 'f_make' }), hit: () => { if ((FX.rimT || 0) < game.time) { FX.rimT = game.time + 0.4; intent({ type: 'f_rimhit' }); } } });
  // machines
  const C = FX.parts.get(FX.furn.id);
  if (FX.furnMouth) FX.furnMouth.material.emissiveIntensity = FX.power.furnace ? 0.5 + (C && C.n ? C.melt : 0) : 0;
  FX.molds.forEach((M, i) => { const D = MOLDS[i]; if (D.glow) D.glow.material.emissiveIntensity = M.cool > 0 ? M.cool / 6 * 1.4 : M.fill ? 0.5 : 0; });
  for (let i = FX.hot.length - 1; i >= 0; i--) {   // spilled melt: glows, cools, burns you while it's hot
    const H = FX.hot[i]; H.t += dt; const k = Math.max(0, 1 - H.t / 20);
    H.m.material.color.setHex(0x333333).lerp(new THREE.Color(0xff6a10), k);
    if (k > 0.25 && local.ko <= 0 && Math.abs(local.pos.y - H.y) < 0.5 && Math.hypot(local.pos.x - H.x, local.pos.z - H.z) < H.r + 0.15) { knock('BURNED BY MOLTEN METAL', 4); popup('OUCH!', local.pos.clone().setY(local.pos.y + 1.8), '#ff6a10'); }
    if (H.t > 30) { scene.remove(H.m); FX.hot.splice(i, 1); }
  }
  if (FX.ovenDoor) FX.ovenDoor.material.emissiveIntensity = FX.oven.id && FX.power.oven ? 0.3 + FX.oven.heat * 1.4 : 0;
  if (!isHost() && FX.press.arm) FX.press.ph += dt;
  PRESS_V.ram = Math.max(0, PRESS_V.ram - dt); if (PRESS_V.mesh) PRESS_V.mesh.position.y = PRESS_V.ram > 0.2 ? 0.75 : 1.6;
  if (FX.levers) for (const k in FX.levers) FX.levers[k].rotation.x = FX.power[k] ? 0.6 : -0.6;
  if ((FX.scrT = (FX.scrT || 0) - dt) <= 0) { FX.scrT = 0.2; for (const S of FSCR) { S.draw(S.cv.getContext('2d'), S.cv.width, S.cv.height); S.tex.needsUpdate = true; } }
  animHose(dt);
  // hose puddles dry up
  for (let i = puddles.length - 1; i >= 0; i--) { const pd = puddles[i]; if (!pd.water) continue; pd.t += dt; if (pd.t > 80) { pd.m.material.opacity = Math.max(0, 0.75 - (pd.t - 80) / 10); if (pd.t > 90) { scene.remove(pd.m); puddles.splice(i, 1); } } }
}
const FBLK = {};
function syncBlock(k, want, make) {
  if (want && !FBLK[k]) FBLK[k] = make();
  else if (!want && FBLK[k]) { const i = WALLS.indexOf(FBLK[k]); if (i >= 0) WALLS.splice(i, 1); FBLK[k] = null; }
}
function animHose(dt) {
  if (!FX.rope) return;
  const S = FX.hose, mine = S.h === local.id, Hh = mine ? facHand() : null;
  const nz = mine ? V3(Hh.x + Math.cos(Hh.yaw) * 0.2, Hh.y - 0.05, Hh.z - Math.sin(Hh.yaw) * 0.2) : V3(S.x, S.y, S.z);
  const aim = mine ? fwd() : V3(S.ax, S.ay, S.az);
  FX.noz.position.copy(nz); FX.noz.lookAt(nz.clone().add(S.h ? aim : V3(1, 0, 0)));
  // the rope: pinned at the tap and the nozzle, sagging and lying on the floor in between
  const P = FX.rope, n = P.length, seg = HOSE_LEN / (n - 1);
  P[0].p.set(TAP.x + 0.1, TAP.y - 0.35, TAP.z + 0.6); P[n - 1].p.copy(nz).addScaledVector(aim, -0.12);
  for (let i = 1; i < n - 1; i++) { const q = P[i], v = q.p.clone().sub(q.o).multiplyScalar(0.9); q.o.copy(q.p); q.p.add(v); q.p.y -= 9.81 * dt * dt; }
  for (let it = 0; it < 12; it++) {
    for (let i = 0; i < n - 1; i++) {
      const a = P[i].p, b = P[i + 1].p, d = b.clone().sub(a), L = d.length(); if (L < 1e-6 || L < seg) continue;   // a hose can bunch up, but not stretch
      const c = d.multiplyScalar((L - seg) / L), pa = i === 0, pb = i + 1 === n - 1;
      if (pa && pb) continue; if (pa) b.sub(c); else if (pb) a.add(c); else { a.addScaledVector(c, 0.5); b.addScaledVector(c, -0.5); }
    }
    for (let i = 1; i < n - 1; i++) { const q = P[i].p, fl = floorAt(q.x, q.z, q.y + 0.3) + 0.03; if (q.y < fl) q.y = fl; pushOut(q, 0.04, q.y); }
  }
  for (let i = 0; i < n - 1; i++) { const a = P[i].p, b = P[i + 1].p, m = FX.ropeM[i], d = b.clone().sub(a), L = d.length(); m.position.copy(a); m.scale.set(1, Math.max(0.001, L), 1); if (L > 1e-5) m.quaternion.setFromUnitVectors(V3(0, 1, 0), d.multiplyScalar(1 / L)); }
  // water
  const on = S.on || (mine && FX.spray);
  if (on) for (let k = 0; k < 3; k++) { const D = FX.drops.find(q => !q.on); if (!D) break; D.on = true; D.m.visible = true; D.m.position.copy(nz).addScaledVector(aim, 0.15); D.v.copy(aim).multiplyScalar(7.5).add(V3(rand(-0.4, 0.4), rand(-0.3, 0.3), rand(-0.4, 0.4))); }
  for (const D of FX.drops) if (D.on) { D.v.y -= 9.81 * dt; D.m.position.addScaledVector(D.v, dt); if (D.m.position.y < floorAt(D.m.position.x, D.m.position.z, D.m.position.y + 0.3) + 0.02 || inWall(D.m.position.x, D.m.position.y, D.m.position.z)) { D.on = false; D.m.visible = false; } }
  if (on && Math.random() < dt * 8) noise(0.12, 0.06, 3000);
}
