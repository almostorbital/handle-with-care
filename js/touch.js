"use strict";
// ---------- phones and tablets: a thumb stick to walk (push it all the way to run), drag anywhere else to look,
// and buttons for what the keys and mouse do: USE (E), THROW (click: hold it to power up a shot, or to write on the whiteboard), DROP (Q), JUMP (space).
// Only shown on touch screens (or with ?touch in the address, for testing) ----------
const TOUCH = { on: /[?&]touch\b/.test(location.search) || matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window, f: 0, s: 0, run: false, stick: null, look: null };
function touchKey(code, down) {   // press a key as if on a keyboard, so the buttons do exactly what the keys do
  dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
}
if (TOUCH.on) {
  // no mouse to capture: treat the game as "mouse captured" all the time (the whiteboard and looking need it)
  locked = () => game.playing();
  renderer.shadowMap.enabled = false;   // cheaper to draw on a phone
  const css = document.createElement('style');
  css.textContent = `
    #touchui { position: fixed; inset: 0; z-index: 30; touch-action: none; user-select: none; -webkit-user-select: none; display: none; }
    #touchui .stick { position: absolute; left: 4vmin; bottom: 4vmin; width: 32vmin; height: 32vmin; border-radius: 50%; background: rgba(255,255,255,0.08); border: 2px solid rgba(255,255,255,0.25); }
    #touchui .nub { position: absolute; left: 50%; top: 50%; width: 13vmin; height: 13vmin; margin: -6.5vmin 0 0 -6.5vmin; border-radius: 50%; background: rgba(255,255,255,0.35); }
    #touchui .btn { position: absolute; width: 16vmin; height: 16vmin; border-radius: 50%; background: rgba(20,24,30,0.55); border: 2px solid rgba(255,255,255,0.35);
      color: #fff; font: bold 3.2vmin "Trebuchet MS", sans-serif; display: flex; align-items: center; justify-content: center; text-align: center; }
    #touchui .btn.on { background: rgba(63,217,74,0.55); }
    #help { display: none !important; }
    .k { display: none; }`;
  document.head.appendChild(css);
  const ui = document.createElement('div'); ui.id = 'touchui';
  ui.innerHTML = '<div class="stick"><div class="nub"></div></div>' +
    [['use', 'USE', 4, 30], ['throw', 'THROW', 22, 14], ['drop', 'DROP', 4, 12], ['jump', 'JUMP', 24, 34], ['punch', 'PUNCH', 40, 12]]
      .map(([id, t, r, b]) => `<div class="btn" data-b="${id}" style="right:${r}vmin;bottom:${b}vmin">${t}</div>`).join('');
  document.body.appendChild(ui);
  const stick = ui.querySelector('.stick'), nub = ui.querySelector('.nub');
  const press = (b, down) => {
    if (b === 'use' || b === 'drop' || b === 'jump') touchKey({ use: 'KeyE', drop: 'KeyQ', jump: 'Space' }[b], down);
    if (b === 'punch' && down) { if (punchOk()) punch(); else openCrate(); }
    if (b === 'throw') {
      if (down) { BOARD.down = 1; throwHeld(); }   // the same as a left click: throw, power up a shot, spray the hose, or write
      else { BOARD.down = 0; BOARD.last = null; ballShoot(); if (FX.spray) facClick(false); }
    }
  };
  const fingers = new Map();   // touch id -> what it's doing: 'stick', 'look' or a button
  ui.addEventListener('touchstart', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const el = document.elementFromPoint(t.clientX, t.clientY), btn = el && el.closest && el.closest('.btn');
      if (btn) { fingers.set(t.identifier, { b: btn.dataset.b, el: btn }); btn.classList.add('on'); press(btn.dataset.b, true); continue; }
      const r = stick.getBoundingClientRect();
      if (!TOUCH.stick && Math.hypot(t.clientX - (r.left + r.width / 2), t.clientY - (r.top + r.height / 2)) < r.width * 0.75) { TOUCH.stick = t.identifier; fingers.set(t.identifier, { stick: 1 }); moveStick(t); continue; }
      fingers.set(t.identifier, { look: 1, x: t.clientX, y: t.clientY });
    }
  }, { passive: false });
  function moveStick(t) {
    const r = stick.getBoundingClientRect(), R = r.width / 2;
    let dx = (t.clientX - (r.left + R)) / R, dy = (t.clientY - (r.top + R)) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    nub.style.transform = `translate(${dx * R * 0.6}px, ${dy * R * 0.6}px)`;
    const dead = l < 0.15; TOUCH.f = dead ? 0 : -dy; TOUCH.s = dead ? 0 : dx; TOUCH.run = l > 0.92;
  }
  ui.addEventListener('touchmove', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const F = fingers.get(t.identifier); if (!F) continue;
      if (F.stick) moveStick(t);
      else if (F.look) {   // drag to look: about a third of a turn across the screen
        const k = 2.2 / Math.max(innerWidth, innerHeight) * Math.PI;
        local.yaw -= (t.clientX - F.x) * k; local.pitch = clamp(local.pitch - (t.clientY - F.y) * k, -1.4, 1.4); F.x = t.clientX; F.y = t.clientY;
      }
    }
  }, { passive: false });
  const end = e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const F = fingers.get(t.identifier); if (!F) continue; fingers.delete(t.identifier);
      if (F.stick) { TOUCH.stick = null; TOUCH.f = TOUCH.s = 0; TOUCH.run = false; nub.style.transform = ''; }
      if (F.b) { F.el.classList.remove('on'); press(F.b, false); }
    }
  };
  ui.addEventListener('touchend', end, { passive: false }); ui.addEventListener('touchcancel', end, { passive: false });
  // show the controls while playing (not over the title screen or a menu)
  setInterval(() => { ui.style.display = game.playing() && $('title').style.display !== 'flex' && $('menu').style.display !== 'block' ? 'block' : 'none'; }, 250);
  // starting a game: go full screen, sideways if the phone allows it
  for (const id of ['solo', 'host', 'join']) $(id).addEventListener('click', () => {
    const d = document.documentElement; try { const r = (d.requestFullscreen || d.webkitRequestFullscreen || (() => null)).call(d); if (r && r.then) r.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(() => {}); } catch (e) {}
  });
}
