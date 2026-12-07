"use strict";
// ---------- co-op over PeerJS: the host runs the lab, everyone else copies it ----------
const net = { on: false, host: false, id: 'solo', code: '', peer: null, conns: [], colors: 1 };
const PEER_PREFIX = 'hwc-lab-';
function netSend(m, except) {
  if (!net.on) { if (m.type === 'revive' && m.who === local.id) wake(m.by); return; }
  m.from = m.from || net.id;
  for (const c of net.conns) if (c !== except && c.open) { try { c.send(m); } catch (e) {} }
}
// things you want the host to do (grab, throw, open, buy...). Solo: you are the host.
const GAME_V = '20261206c';   // bump with each update (and the ?v= on the script tags in index.html): players on different versions are told to refresh
function intent(m) { if (isHost()) hostIntent(local.id, m); else netSend(m); }
function hostIntent(pid, m) {
  if (m.type && m.type.startsWith('f_')) { hostFactory(pid, m); return; }
  if (m.type === 'grab') hostGrab(pid, m.id);
  else if (m.type === 'release') hostRelease(pid, m);
  else if (m.type === 'open') hostOpen(pid, m.id);
  else if (m.type === 'ko') { hostDropAll(pid); shift.kos++; const P = PLAYERS.get(pid); sendEv({ k: 'kotell', who: pid, name: P ? P.name : 'Someone', why: m.why }); for (const it of items.values()) if (it.h === pid) it.h = ''; }
  else if (m.type === 'buy') hostBuy(m.k);
  else if (m.type === 'analyze') chamberAnalyze(CHAMBERS[m.i]);
  else if (m.type === 'cdoor') contamDoor(pid, m.lock);
  else if (m.type === 'lockdoor') lockDoor(m.id);
  else if (m.type === 'alarm') sendEv({ k: 'alarm', on: !ALARM.on });
  else if (m.type === 'light') sendEv({ k: 'light', room: m.room, on: !!m.on });
  else if (m.type === 'ctl') sendEv({ k: 'ctl', i: m.i });
  else if (m.type === 'rod') hostRod(m);
  else if (m.type === 'rdrop') hostRodDrop(m);
  else if (m.type === 'rpick') hostRodPick(pid, m);
  else if (m.type === 'coreOut') sendEv({ k: 'coreOut', i: m.i, who: pid });
  else if (m.type === 'lockall') { const lock = DOORS.some(D => !D.locked); for (const D of DOORS) if (D.locked !== lock) lockDoor(D.id); }
  else if (m.type === 'burn') burnRoom();
  else if (m.type === 'next') { if (pid === local.id) startDay(); }
}
function sendEv(e) { handleEv(e); if (net.on && net.host) netSend({ type: 'ev', e }); }
function pushItems() { if (net.on && net.host) netSend({ type: 'items', a: snapItems() }); }

function netStatus(t) { $('net').innerHTML = t || ''; $('net').style.display = t ? 'block' : 'none'; }
function newCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let s = ''; for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)]; return s; }
function hostGame(done) {
  if (!window.Peer) { netStatus('Co-op needs the internet (PeerJS did not load).'); return; }
  net.code = newCode(); net.host = true;
  const peer = net.peer = new Peer(PEER_PREFIX + net.code);
  peer.on('open', id => { net.on = true; net.id = id; local.id = id; netStatus('Hosting · code <b>' + net.code + '</b> · tell your friends'); done && done(); });
  peer.on('connection', c => setupConn(c));
  peer.on('error', e => netStatus('Co-op error: ' + e.type));
}
function joinGame(code, done) {
  if (!window.Peer) { netStatus('Co-op needs the internet (PeerJS did not load).'); return; }
  net.code = code.toUpperCase().trim(); net.host = false;
  const peer = net.peer = new Peer();
  peer.on('open', id => {
    net.id = id; local.id = id;
    const c = peer.connect(PEER_PREFIX + net.code, { reliable: true });
    c.on('open', () => { net.on = true; c.send({ type: 'hello', name: local.name, from: id, v: GAME_V }); netStatus('Joined lab <b>' + net.code + '</b>'); done && done(); });
    setupConn(c);
  });
  peer.on('error', e => netStatus(e.type === 'peer-unavailable' ? 'No lab with code ' + net.code + '.' : 'Co-op error: ' + e.type));
}
function setupConn(c) {
  net.conns.push(c);
  c.on('data', m => onNet(m, c));
  c.on('close', () => {
    net.conns.splice(net.conns.indexOf(c), 1);
    const pid = c.peer;
    dropRemote(pid);
    if (net.host) hostDropAll(pid);
    if (net.host) { for (const it of items.values()) if (it.h === pid) it.h = ''; netSend({ type: 'bye', id: pid }); }
    if (!net.host) { netStatus('Lost the host. Refresh to play again.'); }
  });
}
function onNet(m, c) { safe('network ' + m.type, () => onNet2(m, c)); }
function onNet2(m, c) {
  if (net.host && ['state', 'revive', 'bye', 'call', 'ball', 'wb', 'bonk'].includes(m.type)) netSend(m, c);   // pass it on
  switch (m.type) {
    case 'hello':
      if (!net.host) break;
      c.send({ type: 'welcome', color: net.colors++ % SUIT_COLORS.length, items: snapItems(), shift: snapShift(), puddles: puddles.map(p => [p.x, p.z, p.s, p.foam ? 1 : 0, p.y || 0, p.water ? 1 : 0]), wb: wbSnap(), v: GAME_V, alarm: ALARM.on, lights: [FAC.lights, FAC.off] });
      toast('🧪 ' + m.name + ' joined the lab!', 3);
      if (m.v !== GAME_V) toast('⚠ ' + m.name + ' has an older version of the game · they should refresh the page', 6);
      break;
    case 'welcome':
      if (m.v !== GAME_V) netStatus('⚠ The host has a different version of the game · both of you refresh the page');
      local.color = m.color; applyItems(m.items); applyShift(m.shift);
      { const k = m.color || 1, side = k % 2 ? 1 : -1; local.pos.x = SPAWN.x + side * 1.3 * Math.ceil(k / 2); local.pos.z = SPAWN.z + 0.6; }   // don't start inside the host: stand beside them
      for (const [x, z, s, foam, y, w] of m.puddles || []) addPuddle(x, z, s, foam, y || 0, !!w);
      wbLoad(m.wb); if (m.alarm) setAlarm(true); if (m.lights) { FAC.lights = m.lights[0]; FAC.off = m.lights[1] || {}; }
      break;
    case 'state': {
      let R = remotes.get(m.id);
      if (!R) { R = { id: m.id, name: m.name, av: makeSuit(SUIT_COLORS[m.color % SUIT_COLORS.length]), tag: document.createElement('div') }; R.tag.className = 'tag'; R.tag.textContent = m.name; $('labels').appendChild(R.tag); remotes.set(m.id, R); }
      Object.assign(R, { name: m.name, x: m.x, y: m.y, z: m.z, yaw: m.yaw, speed: m.speed, ko: m.ko, rg: m.rg, pu: m.pu, hold: m.hold, carry: m.carry, suit: m.suit });
      PLAYERS.set(m.id, { id: m.id, name: m.name, x: m.x, y: m.y, z: m.z, speed: m.speed, ko: m.ko, rag: m.rg ? m.rg[0] : 0, suit: m.suit });
      if (net.host && m.hold) hostHold(m.id, { id: m.hold, x: m.hx, y: m.hy, z: m.hz, ry: m.hry });
      break;
    }
    case 'bye': dropRemote(m.id); break;
    case 'revive': if (m.who === local.id) wake(m.by); break;
    case 'call': showCall(m.name, m.text, m.from); if (m.to && window.ringPhones) ringPhones(m.to); break;
    case 'items': if (!net.host) applyItems(m.a); break;
    case 'ev': if (!net.host) handleEv(m.e); break;
    case 'shift': if (!net.host) applyShift(m.s); break;
    case 'fac': if (!net.host) facApply(m.s); break;
    case 'ball': ballNetGet(m); break;
    case 'bonk': if (m.who === local.id) ragStart(m.v[0], m.v[1], m.s, m.by, m.p ? 'punch' : false); break;
    case 'wb': wbApply(m.o); break;
    default: if (net.host) hostIntent(m.from, m);
  }
}
function dropRemote(id) { const R = remotes.get(id); if (!R) return; scene.remove(R.av.g); R.tag.remove(); remotes.delete(id); PLAYERS.delete(id); }
function sendState() {
  if (!net.on) return;
  const it = heldItem();
  netSend({ type: 'state', id: local.id, name: local.name, color: local.color, x: +local.pos.x.toFixed(2), y: +local.pos.y.toFixed(2), z: +local.pos.z.toFixed(2), yaw: +local.yaw.toFixed(2),
    speed: +local.speed.toFixed(1), ko: local.ko, pu: PUNCH.t > 0 ? 1 : 0, rg: local.rag ? [+local.rag.t.toFixed(2), +local.rag.dx.toFixed(2), +local.rag.dz.toFixed(2), local.rag.k] : 0, hold: local.hold, carry: FX.mine && FX.mine.p ? 2 : (local.hold || BALL.held || ROD.hand) ? 1 : 0, suit: local.suit, hx: it && it.x, hy: it && it.y, hz: it && it.z, hry: it && it.ry });
}
// where someone's hands should be: on the sides of a ball they hold, or on a rod either side of where they grip it (null: nothing to grip)
function holdGrips(R) {
  const f = V3(-Math.sin(R.yaw), 0, -Math.cos(R.yaw)), rt = V3(Math.cos(R.yaw), 0, -Math.sin(R.yaw));
  const b = BALLS.find(b => b.m && b.m.userData.rh && b.m.userData.own === R.id);
  if (b) { const c = b.m.position; return [c.clone().addScaledVector(rt, BALL.R * 0.85), c.clone().addScaledVector(rt, -BALL.R * 0.85)]; }
  for (const p of FX.parts.values()) {
    const i = p.h.indexOf(R.id); if (i < 0) continue;
    if (p.k !== 'pole') return null;
    const g = polePt(p, poleHandles(p)[i]), d = V3(p.ax, p.ay, p.az);
    return [g.clone().addScaledVector(d, 0.08), g.clone().addScaledVector(d, -0.08)];
  }
  return null;
}
function updateRemotes(dt) {
  for (const R of remotes.values()) {
    R.ik = R.rg ? null : holdGrips(R); R.pull = true;
    animSuit(R.av, R, dt);
    R.av.g.visible = Math.hypot(R.x - camera.position.x, R.z - camera.position.z) > 0.45 || Math.abs((R.y || 0) + 1.2 - camera.position.y) > 1.2;   // right on top of you: hide them, or you'd be looking at the inside of their head
    R.tag.style.display = 'none';   // no name tags over players
  }
}
