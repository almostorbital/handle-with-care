"use strict";
// ---------- the lab, built from your lab.blend (7x wide, 6x tall; north is up, -z) ----------
// Downstairs: A = CONTAMINATION (two stories tall), B = RECEIVING DOCK, C = LOCKER ROOM.
// A ramp climbs from the locker room to the top floor.
// Upstairs: D = CONTROL ROOM (the hub: every hall up here runs through it, its windows look down into contamination),
//           E = SPAWN (west), F = MACHINE ROOM (north-east, through the bent hall).
// EMPTY_MAP: just the building (rooms, halls, ramp, doors, lights). Set it to false to bring every game part back.
const EMPTY_MAP = true;
// BARE_MAP: on top of that, take out the reactor, rods, racks, consoles, screens, phones and every other prop. Walls, floors,
// doors, windows and ceiling lights stay. Set it to false to bring the power plant back.
const BARE_MAP = true;
// DRESSING: the things added on top of the bare map (coolant/waste room kit, the big pipe, the control console, the reactor core
// holes, the fuel store in the box room). false = just the shell: walls, doors, lights, windows.
const DRESSING = false;
// EXTRA_TRIM: the metal strip where the walls meet the ceiling and the grime stripe above the kick plate. false = only the
// door frames, the kick plate along the floor and the pillars keep any trim.
const EXTRA_TRIM = false;
const UP = 3.1;   // the top floor
const LAB = { x0: -17.85, x1: 17.15, z0: -35.7, z1: 11.9, h: 7.9 };
const SPAWN = V3(-13.7, UP, -25.2), SPAWN_YAW = Math.atan2(-(-9.625 + 13.7), -(-15.04 + 25.2));   // at the back of the spawn room, facing the way out in its front corner
const rampH = z => UP * clamp((-2.275 - z) / 7.525, 0, 1);
const WINDOWS = [], FIXTURES = [];   // filled while the shell is built; js/props.js swaps in your models
const CTRL_N = -22.5;   // the control room's north wall (it was -17.5: 3 m bigger to fit your console)
const REG = [   // [name, x0, x1, z0, z1, floor, ceiling]   (floor 'ramp' = sloped)
  ['RECEIVING DOCK', -5.95, -1.05, 7.525, 11.9, 0, 3.4], ['DOCK HALL', -5.25, -1.75, 7.0, 7.525, 0, 2.95],
  ['CONTAMINATION', -7, 7, -7, 7, 0, 7.9],
  ['LOCKER HALL', 7, 7.7, -1.75, 1.75, 0, 2.95], ['LOCKER ROOM', 7.7, 11.2, -2.275, 3.15, 0, 3.45],
  ['RAMP', 8.575, 10.325, -9.8, -2.275, 'ramp', 3.2],
  ['CONTROL ROOM', -5.25, 5.25, CTRL_N, -7, UP, UP + 3.9],
  ['WEST HALL', -9.625, -5.25, -16.2, -13.875, UP, UP + 3.2], ['SPAWN', -17.85, -9.625, -26.775, -13.65, UP, UP + 3.9],
  ['EAST HALL', 5.25, 10.325, -16.2, -9.8, UP, UP + 3.2],
  ['NORTH HALL', 0, 3.5, -26.25, CTRL_N, UP, UP + 3.2], ['NORTH HALL 2', 3.5, 5.6, -26.25, -22.75, UP, UP + 3.2],
  ['MACHINE ROOM', 5.6, 17.15, -35.7, -21.35, UP, UP + 3.9],
  // west of the big room: one door into a service hallway, with the coolant room and the nuclear waste store off it
  ['SERVICE HALL', -17.5, -7, -1.75, 1.75, 0, 3.2],      // runs straight out west, away from everything else
  ['COOLANT ROOM', -17.5, -10.5, -8.75, -1.75, 0, 4.6],   // off the far end of the hallway, on the north side
  ['WASTE STORAGE', -17.5, -10.5, 1.75, 8.75, 0, 3.6],    // and on the south side
];
const R = Object.fromEntries(REG.map(r => [r[0], { x0: r[1], x1: r[2], z0: r[3], z1: r[4], y: r[5] === 'ramp' ? 0 : r[5], top: r[6] }]));
const ROOMS = REG.map(r => [r[0], r[1], r[2], r[3], r[4]]);
const CONTAM = Object.assign({}, R['CONTAMINATION'], { gas: 0, burn: 0, cool: 0 });
function inRoom(name, x, z) { const r = R[name]; return x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1; }
const floorOf = (id, z) => REG[id][5] === 'ramp' ? 0 : REG[id][5];   // its side walls run from the bottom, in one piece
const ceilOf = (id, z) => REG[id][5] === 'ramp' ? UP + REG[id][6] : REG[id][6];   // the stairwell has one flat ceiling
const OPEN = ['RECEIVING DOCK|DOCK HALL', 'LOCKER HALL|LOCKER ROOM', 'LOCKER ROOM|RAMP', 'RAMP|EAST HALL', 'WEST HALL|SPAWN', 'NORTH HALL|NORTH HALL 2'];
const WIN = ['CONTROL ROOM|CONTAMINATION'];
const pairKey = (a, b) => [a, b].sort().join('|');
const ROOF = 7.9;   // all walls run from the ground to here: no steps, stubs or floating edges
const OPENK = new Set(OPEN.map(p => pairKey(...p.split('|')))), WINK = new Set(WIN.map(p => pairKey(...p.split('|'))));
const DOORS = [
  { id: 'dock', name: 'DOCK', axis: 'x', c: 7, a: -5.25, b: -1.75, y: 0, rooms: 'DOCK HALL|CONTAMINATION' },
  { id: 'contam', name: 'CONTAM', axis: 'z', c: 7, a: -1.75, b: 1.75, y: 0, heavy: true, rooms: 'CONTAMINATION|LOCKER HALL' },
  { id: 'ctrlW', single: true, name: 'CTRL WEST', axis: 'z', c: -5.25, a: -16.0, b: -14.075, y: UP, rooms: 'CONTROL ROOM|WEST HALL' },
  { id: 'ctrlE', single: true, name: 'CTRL EAST', axis: 'z', c: 5.25, a: -16.0, b: -14.075, y: UP, rooms: 'CONTROL ROOM|EAST HALL' },
  { id: 'ctrlN', name: 'CTRL NORTH', axis: 'x', c: CTRL_N, a: 0, b: 3.5, y: UP, rooms: 'CONTROL ROOM|NORTH HALL' },
  { id: 'svc', name: 'SERVICE', axis: 'z', c: -7, a: -1.4, b: 1.4, y: 0, rooms: 'CONTAMINATION|SERVICE HALL' },
  { id: 'cool', name: 'COOLANT', axis: 'x', c: -1.75, a: -14.35, b: -11.55, y: 0, rooms: 'SERVICE HALL|COOLANT ROOM' },
  { id: 'waste', name: 'WASTE', axis: 'x', c: 1.75, a: -14.35, b: -11.55, y: 0, rooms: 'SERVICE HALL|WASTE STORAGE' },
  { id: 'mach', name: 'MACHINES', axis: 'z', c: 5.6, a: -26.25, b: -22.75, y: UP, rooms: 'NORTH HALL 2|MACHINE ROOM' },
];
const DOORK = new Set(DOORS.map(D => pairKey(...D.rooms.split('|'))));
const HALL_SPOTS = [[-3, -3, 0], [3, 4, 0], [-4, 4, 0], [9, -30, UP], [11, -25, UP], [-13, -18, UP], [-2, -12, UP], [10, 0.5, 0]];

// ---------- the grid: which room every 17.5 cm square belongs to ----------
const CELL = 0.175, GW = Math.round((LAB.x1 - LAB.x0) / CELL), GD = Math.round((LAB.z1 - LAB.z0) / CELL);
const grid = new Int16Array(GW * GD).fill(-1);
REG.forEach((r, id) => { for (let j = Math.round((r[3] - LAB.z0) / CELL); j < Math.round((r[4] - LAB.z0) / CELL); j++) for (let i = Math.round((r[1] - LAB.x0) / CELL); i < Math.round((r[2] - LAB.x0) / CELL); i++) grid[j * GW + i] = id; });
const cellAt = (x, z) => { const i = Math.floor((x - LAB.x0) / CELL), j = Math.floor((z - LAB.z0) / CELL); return i < 0 || j < 0 || i >= GW || j >= GD ? -1 : grid[j * GW + i]; };

// ---------- materials ----------
const wallTex = canvasTex(512, 512, (c, w, h) => {   // off-white panels, a little worn
  c.fillStyle = '#e2e2dc'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2500; i++) { c.fillStyle = 'rgba(80,70,50,' + rand(0.01, 0.03) + ')'; c.fillRect(rand(0, w), rand(0, h), 2, 2); }
  for (let i = 0; i < 3; i++) { const x = rand(0, w), y = rand(0, h), r = rand(30, 80), g = c.createRadialGradient(x, y, 2, x, y, r); g.addColorStop(0, 'rgba(120,105,75,0.06)'); g.addColorStop(1, 'rgba(120,105,75,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 4; i++) { const x = rand(0, w), y0 = rand(0, h * 0.5), len = rand(40, 140), g = c.createLinearGradient(0, y0, 0, y0 + len); g.addColorStop(0, 'rgba(90,80,60,0.07)'); g.addColorStop(1, 'rgba(90,80,60,0)'); c.fillStyle = g; c.fillRect(x, y0, 3, len); }
  for (let i = 0; i < 6; i++) { c.strokeStyle = 'rgba(40,40,40,0.07)'; c.lineWidth = 1.5; c.beginPath(); const x = rand(0, w), y = rand(h * 0.6, h); c.moveTo(x, y); c.lineTo(x + rand(-30, 30), y + rand(-4, 4)); c.stroke(); }
  c.fillStyle = 'rgba(90,90,85,0.35)'; c.fillRect(0, 0, 3, h); c.fillRect(0, 0, w, 3);
});
wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
const wallMat = new THREE.MeshPhongMaterial({ map: wallTex, shininess: 6, specular: 0x0c0c0c });   // lit per pixel, so lamps make pools of light
// two-tone walls: dark blue up to 1.25 m above the floor you stand on, white above, a thin dark line between
wallMat.onBeforeCompile = sh => {
  sh.uniforms.uUP = { value: UP };
  // which floor a wall face belongs to: look 0.3 m in front of it and see if that spot is in a ground-floor room
  const rr = REG.find(r => r[5] === 'ramp'), RAMP_BOX = [rr[1], rr[2], rr[3], rr[4]].map(v => v.toFixed(3));
  const groundRooms = REG.filter(r => r[5] === 0).map(r => `(q.x > ${r[1].toFixed(3)} && q.x < ${r[2].toFixed(3)} && q.z > ${r[3].toFixed(3)} && q.z < ${r[4].toFixed(3)})`).join(' || ');
  sh.vertexShader = 'varying vec3 vWP;\nvarying vec3 vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n vWN = normalize(mat3(modelMatrix) * objectNormal);');
  sh.fragmentShader = 'varying vec3 vWP;\nvarying vec3 vWN;\nuniform float uUP;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    vec3 q = vWP + normalize(vWN) * 0.3;
    bool ground = vWP.y < uUP - 0.05 || ${groundRooms};
    float hh = vWP.y - (ground ? 0.0 : uUP);
    // on the stairs the floor climbs, so the blue band climbs with it
    if (q.x > ${RAMP_BOX[0]} && q.x < ${RAMP_BOX[1]} && q.z > ${RAMP_BOX[2]} && q.z < ${RAMP_BOX[3]}) hh = vWP.y - uUP * clamp((-2.275 - q.z) / 7.525, 0.0, 1.0);
    float lum = dot(diffuseColor.rgb, vec3(0.333));
    if (hh < 1.25) diffuseColor.rgb = vec3(0.10, 0.17, 0.33) * (0.55 + 0.5 * lum) * (0.72 + 0.28 * smoothstep(0.0, 0.45, hh));
    else if (hh < 1.29) diffuseColor.rgb = vec3(0.06, 0.08, 0.12);
    else diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.80, 0.78), 0.5);   // an off-white, so the lamps can show light and shade on it`);
};
// every wall gets one of these: 4 panels across, 2 up, each panel worn its own way (stains, drips, scuffs, handprints, old screw holes...)
function drawPanel(c, X, Y, PW, PH) {
  const tone = rand(-8, 6); c.fillStyle = 'rgb(' + (226 + tone) + ',' + (226 + tone) + ',' + (218 + tone) + ')'; c.fillRect(X, Y, PW, PH);
  for (let i = 0; i < 900; i++) { c.fillStyle = 'rgba(80,70,50,' + rand(0.015, 0.04) + ')'; c.fillRect(X + rand(0, PW), Y + rand(0, PH), 2, 2); }
  const blob = (x, y, r, col, a) => { const g = c.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, 'rgba(' + col + ',' + a + ')'); g.addColorStop(1, 'rgba(' + col + ',0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
  if (Math.random() < 0.45) for (let k = 0; k < rand(1, 3); k++) blob(X + rand(0, PW), Y + rand(0, PH), rand(20, 70), '120,100,65', rand(0.06, 0.14));          // stains
  if (Math.random() < 0.4) for (let k = 0; k < rand(1, 5); k++) { const x = X + rand(5, PW - 5), y0 = Y + rand(0, PH * 0.3), len = rand(40, PH * 0.7), g = c.createLinearGradient(0, y0, 0, y0 + len); g.addColorStop(0, 'rgba(95,80,55,0.16)'); g.addColorStop(1, 'rgba(95,80,55,0)'); c.fillStyle = g; c.fillRect(x, y0, rand(2, 5), len); }   // drips
  if (Math.random() < 0.6) for (let k = 0; k < rand(2, 8); k++) { c.strokeStyle = 'rgba(35,35,35,' + rand(0.06, 0.18) + ')'; c.lineWidth = rand(1, 3); c.beginPath(); const x = X + rand(0, PW), y = Y + PH * rand(0.72, 0.98); c.moveTo(x, y); c.lineTo(x + rand(-40, 40), y + rand(-5, 5)); c.stroke(); }   // scuffs low down
  if (Math.random() < 0.18) { const x = X + rand(30, PW - 30), y = Y + PH * rand(0.35, 0.6); for (let k = 0; k < 4; k++) blob(x + rand(-14, 14), y + rand(-18, 18), rand(9, 16), '70,65,55', 0.12); }   // handprints
  if (Math.random() < 0.15) { c.fillStyle = 'rgba(230,205,120,0.35)'; c.fillRect(X + rand(10, PW - 60), Y + rand(20, PH * 0.6), rand(25, 50), rand(8, 14)); }   // old tape
  if (Math.random() < 0.2) { const x = X + rand(20, PW - 40), y = Y + rand(30, PH * 0.7), d = rand(20, 50); for (const [a, b] of [[0, 0], [d, 0], [0, d], [d, d]]) { c.fillStyle = 'rgba(40,35,30,0.55)'; c.beginPath(); c.arc(x + a, y + b, 2.5, 0, 7); c.fill(); } }   // screw holes from something removed
  if (Math.random() < 0.08) { c.strokeStyle = 'rgba(50,45,40,0.35)'; c.lineWidth = 1; c.beginPath(); let x = X + rand(0, PW), y = Y + rand(0, PH); c.moveTo(x, y); for (let k = 0; k < 7; k++) { x += rand(-14, 14); y += rand(4, 16); c.lineTo(x, y); } c.stroke(); }   // hairline crack
  if (Math.random() < 0.1) { const x = X + rand(30, PW - 30), y = Y + rand(30, PH * 0.5), r = rand(18, 40); c.strokeStyle = 'rgba(140,110,60,0.22)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); blob(x, y, r, '160,130,80', 0.07); }   // water ring
  const g = c.createLinearGradient(0, Y + PH * 0.8, 0, Y + PH); g.addColorStop(0, 'rgba(80,70,50,0)'); g.addColorStop(1, 'rgba(80,70,50,' + rand(0.03, 0.1) + ')'); c.fillStyle = g; c.fillRect(X, Y + PH * 0.8, PW, PH * 0.2);   // dust settles low
  c.fillStyle = 'rgba(85,85,78,0.45)'; c.fillRect(X, Y, 3, PH); c.fillRect(X, Y, PW, 3);   // panel seams
}
const VARIED_WALLS = true;   // true: every wall worn differently (stains, drips, smudges, handprints...)
const WALL_MATS = !VARIED_WALLS ? [] : [0, 1, 2, 3].map(() => {
  const t = canvasTex(1024, 768, (c, W, H) => { for (let py = 0; py < 2; py++) for (let px = 0; px < 4; px++) drawPanel(c, px * 256, py * 384, 256, 384); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  const m = new THREE.MeshPhongMaterial({ map: t, shininess: 6, specular: 0x0c0c0c });
  m.onBeforeCompile = wallMat.onBeforeCompile;   // the same blue-and-white paint as every other wall
  return m;
});
const kickMat = M(0x3a3d40);
const grimeTex = canvasTex(64, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(70,58,40,0)'); g.addColorStop(1, 'rgba(70,62,48,0.16)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
grimeTex.wrapS = THREE.RepeatWrapping;
const grimeMat = new THREE.MeshBasicMaterial({ map: grimeTex, transparent: true, depthWrite: false });
const epoxyTex = canvasTex(512, 512, (c, w, h) => { c.fillStyle = '#8e918e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { c.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '255,255,255' : '0,0,0') + ',' + rand(0.02, 0.05) + ')'; c.fillRect(rand(0, w), rand(0, h), 2, 2); } for (let i = 0; i < 4; i++) { const x = rand(0, w), y = rand(0, h), r = rand(40, 110), g = c.createRadialGradient(x, y, 4, x, y, r); g.addColorStop(0, 'rgba(60,52,40,0.1)'); g.addColorStop(1, 'rgba(60,52,40,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); } for (let i = 0; i < 10; i++) { c.strokeStyle = 'rgba(20,20,20,0.08)'; c.lineWidth = rand(1, 3); c.beginPath(); const x = rand(0, w), y = rand(0, h); c.moveTo(x, y); c.quadraticCurveTo(x + rand(-30, 30), y + rand(-30, 30), x + rand(-60, 60), y + rand(-60, 60)); c.stroke(); } });
epoxyTex.wrapS = epoxyTex.wrapT = THREE.RepeatWrapping;
// drop ceiling: clean off-white acoustic tiles (0.6 m) with fine fissures, a slight bevel shadow and a bright metal T-bar grid
const ceilDirt = canvasTex(1024, 1024, (c, w, h) => {
  const T = 256;
  for (let ty = 0; ty < 4; ty++) for (let tx = 0; tx < 4; tx++) {
    const X = tx * T, Y = ty * T, v = Math.round(rand(-2, 2));
    c.fillStyle = 'rgb(' + (232 + v) + ',' + (231 + v) + ',' + (226 + v) + ')'; c.fillRect(X, Y, T, T);
    for (let i = 0; i < 900; i++) {   // fissures: short wormy marks and pinholes in the mineral fibre
      const x = X + rand(4, T - 4), y = Y + rand(4, T - 4);
      c.fillStyle = 'rgba(60,58,52,' + rand(0.05, 0.14) + ')';
      if (Math.random() < 0.45) c.fillRect(x, y, 1.6, 1.6);
      else { c.save(); c.translate(x, y); c.rotate(rand(0, Math.PI)); c.fillRect(0, 0, rand(3, 9), 1.3); c.restore(); }
    }
    for (let k = 0; k < 10; k++) { const a = 0.07 * (1 - k / 10); c.fillStyle = 'rgba(40,38,34,' + a + ')'; c.fillRect(X + k, Y, 1, T); c.fillRect(X, Y + k, T, 1); c.fillRect(X + T - 1 - k, Y, 1, T); c.fillRect(X, Y + T - 1 - k, T, 1); }   // tile edge sits back in the grid
  }
  for (let k = 0; k <= 4; k++) {   // the T-bar grid
    const p = k * T;
    c.fillStyle = '#f6f6f3'; c.fillRect(p - 5, 0, 10, h); c.fillRect(0, p - 5, w, 10);
    c.fillStyle = 'rgba(120,120,115,0.55)'; c.fillRect(p - 5, 0, 1, h); c.fillRect(p + 4, 0, 1, h); c.fillRect(0, p - 5, w, 1); c.fillRect(0, p + 4, w, 1);
  }
});
ceilDirt.anisotropy = 8;
const wallAngleMat = new THREE.MeshPhongMaterial({ color: 0xdcdcd6, shininess: 30, specular: 0x222222 });
const SHADE_TEX = canvasTex(4, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.35, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
const SHADE_MATS = {};
function shadeQuad(p0, p1, p2, p3, op) {   // a dark fade: solid along p0-p1, clear along p3-p2
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...p0, ...p1, ...p2, ...p0, ...p2, ...p3], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0], 2));
  const m = SHADE_MATS[op] || (SHADE_MATS[op] = new THREE.MeshBasicMaterial({ map: SHADE_TEX, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const q = new THREE.Mesh(g, m); q.renderOrder = 1; q.userData.noShadow = 1; scene.add(q); return q;
}
const FLOOR_HOLES = DRESSING ? { 'WASTE STORAGE': [-16.95, -15.55, 6.95, 8.35] } : {};
if (BARE_MAP && DRESSING) FLOOR_HOLES['CONTAMINATION'] = [-2.75, 2.75, -2.75, 2.75];   // the reactor core: a steel plate with 16 real holes goes in here (js/plant.js)   // the disposal shaft, in the waste store's far corner   // x0, x1, z0, z1 of holes cut in a room's floor
const CEIL_MATS = [];   // the tiles bounce a little of the room light back, so the ceiling isn't a dark grey slab
const ceilMat = t => { const m = new THREE.MeshPhongMaterial({ map: t, emissiveMap: t, emissive: 0x4a4a4a, shininess: 2, specular: 0x000000, side: THREE.DoubleSide }); CEIL_MATS.push(m); return m; };
ceilDirt.wrapS = ceilDirt.wrapT = THREE.RepeatWrapping;
const hazardTex = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#e8c22a'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; for (let x = -h; x < w; x += 40) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 20, h); c.lineTo(x + 20 + h, 0); c.lineTo(x + h, 0); c.fill(); } });
hazardTex.wrapS = THREE.RepeatWrapping;
const glassMat = new THREE.MeshPhongMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.22, shininess: 120, side: THREE.DoubleSide, depthWrite: false });
const steelMat = new THREE.MeshStandardMaterial({ color: 0xb8c0c6, metalness: 0.6, roughness: 0.35 });

function wallBox(x0, x1, z0, z1, y1, y0 = 0) {
  const w = x1 - x0, d = z1 - z0, h = y1 - y0; if (h <= 0.01 || w <= 0 || d <= 0) return;
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  if (VARIED_WALLS) { const ou = Math.floor(rand(0, 4)) / 4, ov = Math.floor(rand(0, 2)) / 2;   // start on a random panel so neighbouring walls differ
    for (let i = 0; i < uv.count; i++) { uv.setX(i, uv.getX(i) * Math.max(w, d) / 5.6 + ou); uv.setY(i, uv.getY(i) * h / 4.2 + ov); } }
  else for (let i = 0; i < uv.count; i++) { uv.setX(i, uv.getX(i) * Math.max(w, d) / 1.4); uv.setY(i, uv.getY(i) * h / 2.1); }
  const m = new THREE.Mesh(g, VARIED_WALLS ? WALL_MATS[Math.floor(rand(0, WALL_MATS.length))] : wallMat); m.position.set((x0 + x1) / 2, y0 + h / 2, (z0 + z1) / 2); scene.add(m);
  return block(x0, x1, z0, z1, y1, y0 > 0.01 ? { y0 } : undefined);
}
// ---------- old grey: worn painted concrete for the pillars and the extra trim (stains, drips, chips, scuffs, grime at the foot) ----------
// The texture is one metre wide and two metres tall; oldGreyBox() stretches its UVs so every face shows it at that size.
const OLD_GREY_TEX = canvasTex(256, 512, (c, W, H) => {
  c.fillStyle = '#878a8b'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 5000; i++) { const v = 110 + Math.floor(rand(0, 50)); c.fillStyle = 'rgba(' + v + ',' + v + ',' + (v + 2) + ',' + rand(0.05, 0.18) + ')'; c.fillRect(rand(0, W), rand(0, H), rand(1, 3), rand(1, 3)); }
  for (let i = 0; i < 14; i++) { const x = rand(0, W), y = rand(0, H * 0.7), l = rand(40, 220); const g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, 'rgba(70,64,52,0.22)'); g.addColorStop(1, 'rgba(70,64,52,0)'); c.fillStyle = g; c.fillRect(x, y, rand(2, 7), l); }   // drips
  for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(60,58,50,' + rand(0.05, 0.12) + ')'; c.beginPath(); c.ellipse(rand(0, W), rand(0, H), rand(15, 50), rand(10, 40), rand(0, 3), 0, 7); c.fill(); }   // damp patches
  for (let i = 0; i < 26; i++) { const x = rand(0, W), y = rand(0, H), r = rand(2, 7); c.fillStyle = '#b3b4b0'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = 'rgba(40,40,40,0.35)'; c.beginPath(); c.arc(x + 1, y + 1, r * 0.5, 0, 7); c.fill(); }   // chipped paint
  for (let i = 0; i < 18; i++) { c.strokeStyle = 'rgba(30,30,30,' + rand(0.1, 0.3) + ')'; c.lineWidth = rand(1, 2); c.beginPath(); const x = rand(0, W), y = rand(H * 0.6, H); c.moveTo(x, y); c.lineTo(x + rand(-40, 40), y + rand(-6, 6)); c.stroke(); }   // scuffs low down
  const g = c.createLinearGradient(0, H * 0.82, 0, H); g.addColorStop(0, 'rgba(50,45,38,0)'); g.addColorStop(1, 'rgba(50,45,38,0.45)'); c.fillStyle = g; c.fillRect(0, H * 0.82, W, H * 0.18);   // grime at the foot
});
OLD_GREY_TEX.wrapS = OLD_GREY_TEX.wrapT = THREE.RepeatWrapping;
const oldGreyMat = new THREE.MeshLambertMaterial({ map: OLD_GREY_TEX }), oldGreyDark = new THREE.MeshLambertMaterial({ map: OLD_GREY_TEX, color: 0x8c8c8c });
function oldGreyBox(w, h, d, x, y, z, mat = oldGreyMat) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];   // faces: +x -x +y -y +z -z
  for (let i = 0; i < uv.count; i++) { const [fu, fv] = size[Math.floor(i / 4)]; uv.setX(i, uv.getX(i) * fu + x * 0.37); uv.setY(i, uv.getY(i) * fv / 2 + z * 0.29); }
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); scene.add(m); return m;
}
// pillars built into a wall: old grey concrete standing out of the wall face, floor to ceiling, with a plinth and a cap,
// near both ends of every wall and about every 3 m between. axis/c is the wall line, sg the room side, s0..s1 the run.
function trim(x0, x1, z0, z1, y) {   // kick plate and teal stripe on a wall that starts at floor y
  const w = x1 - x0, d = z1 - z0;
  const kick = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.15, d + 0.02), kickMat); kick.position.set((x0 + x1) / 2, y + 0.075, (z0 + z1) / 2); scene.add(kick);
  if (!EXTRA_TRIM) return;   // only the kick plate at the floor: no grime stripe above it
  const gm = grimeMat.clone(); gm.map = grimeTex.clone(); gm.map.needsUpdate = true; gm.map.repeat.set(Math.max(w, d) / 0.5, 1);
  const acc = new THREE.Mesh(new THREE.BoxGeometry(w + 0.012, 0.45, d + 0.012), gm); acc.position.set((x0 + x1) / 2, y + 0.375, (z0 + z1) / 2); scene.add(acc);
}

// ---------- build: walls wherever two rooms (or a room and solid ground) meet ----------
// (these walls are also the collision; when your lab.blend map loads, it is what you see and these are hidden)
const SHELL_START = scene.children.length;
{
  const t = 0.12, runs = [];
  // collect edges: [axis, line, along-from, along-to, kind, y0, y1, floorForTrim]
  const edge = (axis, c, s0, s1, a, b) => {
    if (a === b) return;
    const ka = a >= 0 ? REG[a][0] : null, kb = b >= 0 ? REG[b][0] : null;
    const k = ka && kb ? pairKey(ka, kb) : null;
    const zmid = axis === 'z' ? (s0 + s1) / 2 : c;
    const fl = [a, b].filter(v => v >= 0).map(v => floorOf(v, zmid)), cl = [a, b].filter(v => v >= 0).map(v => ceilOf(v, zmid));
    // a door only opens the wall across its own width: where two rooms meet for longer than that, the rest is wall
    const inDoor = DOORS.some(D => D.axis === axis && Math.abs(c - D.c) < 0.3 && (s0 + s1) / 2 > D.a && (s0 + s1) / 2 < D.b);
    const kind = k && OPENK.has(k) ? 'open' : k && DOORK.has(k) ? (inDoor ? 'door' : 'wall') : k && WINK.has(k) ? 'win' : 'wall';
    runs.push([axis, c, s0, s1, kind, 0, ROOF, Math.max(...fl), [...new Set(fl)].join(','), Math.min(...cl), Math.min(...fl)]);
  };
  for (let i = 0; i <= GW; i++) for (let j = 0; j < GD; j++) { const a = i > 0 ? grid[j * GW + i - 1] : -1, b = i < GW ? grid[j * GW + i] : -1; edge('z', LAB.x0 + i * CELL, LAB.z0 + j * CELL, LAB.z0 + (j + 1) * CELL, a, b); }
  for (let j = 0; j <= GD; j++) for (let i = 0; i < GW; i++) { const a = j > 0 ? grid[(j - 1) * GW + i] : -1, b = j < GD ? grid[j * GW + i] : -1; edge('x', LAB.z0 + j * CELL, LAB.x0 + i * CELL, LAB.x0 + (i + 1) * CELL, a, b); }
  // merge neighbours along a line with the same kind and heights
  runs.sort((p, q) => p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : p[1] - q[1] || p[2] - q[2]);
  const merged = [];
  for (const r of runs) {
    const m = merged[merged.length - 1];
    if (m && m[0] === r[0] && Math.abs(m[1] - r[1]) < 1e-6 && Math.abs(m[3] - r[2]) < 1e-6 && m[4] === r[4] && Math.abs(m[7] - r[7]) < 0.01 && m[8] === r[8] && Math.abs(m[9] - r[9]) < 0.01) m[3] = r[3];
    else merged.push(r.slice());
  }
  // make every door fit its hole: the wall opening runs the whole length where the two rooms meet, between two posts,
  // so each door takes its line and width from the real opening instead of its rough numbers
  const POST = t + 0.008;
  for (const D of DOORS) {
    const R0 = merged.filter(r => r[4] === 'door' && r[0] === D.axis && Math.abs(r[1] - D.c) < 0.3 && r[3] > D.a - 0.3 && r[2] < D.b + 0.3);
    if (!R0.length) continue;
    D.c = R0[0][1]; D.ra = Math.min(...R0.map(r => r[2])); D.rb = Math.max(...R0.map(r => r[3]));
    D.a = D.ra + POST; D.b = D.rb - POST; D.y = R0[0][7];
  }
  const posts = new Map();   // every end of a wall run gets a square post, so corners and T-joins close up
  for (const [axis, c, s0, s1, kind, y0, y1, fTop, fls, cLow, fLow] of merged) for (const s2 of [s0, s1]) {
    if (kind === 'open') continue;
    const x = axis === 'z' ? c : s2, z = axis === 'z' ? s2 : c, k = x.toFixed(3) + ',' + z.toFixed(3);
    const lo = kind === 'door' ? fTop + 2.8 : y0, p = posts.get(k);
    if (!p) posts.set(k, [x, z, lo, y1]); else { p[2] = Math.min(p[2], lo); p[3] = Math.max(p[3], y1); }
  }
  for (const [k, [x, z, lo, hi]] of posts) {
    const doorSide = DOORS.some(D => D.axis === 'z' ? Math.abs(x - D.c) < 0.01 && (Math.abs(z - D.ra) < 0.01 || Math.abs(z - D.rb) < 0.01) : Math.abs(z - D.c) < 0.01 && (Math.abs(x - D.ra) < 0.01 || Math.abs(x - D.rb) < 0.01));
    const pt = t + 0.008, m = new THREE.Mesh(new THREE.BoxGeometry(pt * 2, hi - lo, pt * 2), wallMat);
    m.position.set(x, (lo + hi) / 2, z); scene.add(m);
    // the floor trim wraps round the foot of the post too, on every floor that touches it (so wall ends and corners close up)
    const fls = new Set();
    for (const [dx, dz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) { const r = REG.find(q => x + dx > q[1] && x + dx < q[2] && z + dz > q[3] && z + dz < q[4]); if (r && r[5] !== 'ramp') fls.add(r[5]); }
    for (const f of fls) if (lo <= f + 0.01) { const k2 = new THREE.Mesh(new THREE.BoxGeometry(pt * 2 + 0.024, 0.154, pt * 2 + 0.024), kickMat); k2.position.set(x, f + 0.077, z); scene.add(k2); }
  }
  const trimEnds = new Map();   // how many trimmed walls end at each point along each line
  for (const r of merged) if (r[4] === 'wall' || r[4] === 'win') for (const e of [r[2], r[3]]) { const k = r[0] + r[1].toFixed(3) + ':' + e.toFixed(3); trimEnds.set(k, (trimEnds.get(k) || 0) + 1); }
  const freeEnd = (axis, c, e) => (trimEnds.get(axis + c.toFixed(3) + ':' + e.toFixed(3)) || 0) < 2;
  for (const [axis, c, s0, s1, kind, y0, y1, fTop, fls, cLow, fLow] of merged) {
    const trims = () => { if (s1 - s0 > 0.02) for (const sg of [-1, 1]) {
      const m = (s0 + s1) / 2, px = axis === 'z' ? c + sg * 0.3 : m, pz = axis === 'z' ? m : c + sg * 0.3;
      const rm = REG.find(r => px > r[1] && px < r[2] && pz > r[3] && pz < r[4]);
      if (!rm || rm[5] === 'ramp') continue;
      const f = rm[5], a = sg > 0 ? c + t - 0.004 : c - t - 0.012, b = sg > 0 ? c + t + 0.012 : c - t + 0.004;
      const e0 = freeEnd(axis, c, s0) ? s0 - POST : s0, e1 = freeEnd(axis, c, s1) ? s1 + POST : s1;   // run past a free end, over the post, so the trim always meets the next wall
      if (axis === 'z') trim(a, b, e0, e1, f); else trim(e0, e1, a, b, f);
    } };
    const box = (ya, yb) => axis === 'z' ? wallBox(c - t, c + t, s0, s1, yb, ya) : wallBox(s0, s1, c - t, c + t, yb, ya);
    if (kind === 'open') { box(cLow, y1); if (fTop - fLow > 0.05) { const w = box(0, fTop); if (w) w.step = true; } continue; }
    if (kind === 'wall') { box(y0, y1); trims(); }
    else if (kind === 'door') { box(fTop + 2.8, y1); if (fTop > 0.01) box(0, fTop); }
    else {   // a window: wall below, glass, wall above (relative to the higher floor: the control room looks down)
      box(y0, fTop + 1.0); box(fTop + 2.6, y1); trims();
      const wy0 = fTop + 1.0, wy1 = fTop + 2.6, L = s1 - s0, n = L > 9 ? 3 : 1, WW = n === 1 ? Math.min(5.2, L - 1.5) : 2.7, gap = 0, edge = (L - n * WW) / 2;   // a long wall gets three windows side by side, joined into one long strip
      const span = (a, b, ya, yb, dep, mat) => { const g = axis === 'z' ? new THREE.BoxGeometry(dep, yb - ya, b - a) : new THREE.BoxGeometry(b - a, yb - ya, dep); const m = new THREE.Mesh(g, mat); m.position.set(axis === 'z' ? c : (a + b) / 2, (ya + yb) / 2, axis === 'z' ? (a + b) / 2 : c); scene.add(m); return m; };
      const frameMat = M(0x8d9296), fw = 0.09, fd = t * 2 + 0.07;
      let prev = s0;
      for (let k = 0; k < n; k++) {
        const ga = s0 + edge + k * (WW + gap), gb = ga + WW, mid = (ga + gb) / 2;
        span(prev, ga, wy0, wy1, t * 2, wallMat); prev = gb;   // solid wall between the windows
        const WP = { axis, c, ga, gb, wy0, wy1, depth: t * 2, parts: [] }; WINDOWS.push(WP);
        WP.parts.push(span(ga, gb, wy0, wy1, 0.06, glassMat));
        WP.parts.push(span(ga - fw, gb + fw, wy1, wy1 + fw, fd, frameMat), span(ga - fw, gb + fw, wy0 - fw, wy0, fd, frameMat));   // trim all the way round
        WP.parts.push(span(ga - fw, ga, wy0, wy1, fd, frameMat), span(gb, gb + fw, wy0, wy1, fd, frameMat));
        WP.parts.push(span(mid - 0.03, mid + 0.03, wy0, wy1, fd - 0.02, frameMat));   // a mullion in the middle
      }
      span(prev, s1, wy0, wy1, t * 2, wallMat);
      if (axis === 'z') block(c - t, c + t, s0, s1, fTop + 2.6, { y0: fTop + 1.0 }); else block(s0, s1, c - t, c + t, fTop + 2.6, { y0: fTop + 1.0 });
    }
  }
  // pillars in the walls, painted like the walls (blue below, white above, dark kick plate at the foot). Every room gets one
  // square pillar in each inside corner, poking out of both walls, and more along each wall about every 6.5 m, wherever
  // the wall is solid (not a door, an opening or the window).
  {
    const W = 0.7, D = 0.28, C = 0.55, GAP = 6.5, wallCovers = (axis, c, a, b) => [a, (a + b) / 2, b].every(s => merged.some(r => r[4] === 'wall' && r[0] === axis && Math.abs(r[1] - c) < 0.01 && r[2] <= s + 1e-6 && r[3] >= s - 1e-6));
    const swingHit = (x0, x1, z0, z1, y) => DOORS.some(D => Math.abs(D.y - y) < 0.5 && [D.a, D.b].some(hs => {   // an open door would hit it
      const lw = (D.single ? D.b - D.a : (D.b - D.a) / 2) + 0.1, hx = D.axis === 'z' ? D.c : hs, hz = D.axis === 'z' ? hs : D.c;
      return Math.hypot(clamp(hx, x0, x1) - hx, clamp(hz, z0, z1) - hz) < lw; }));
    const pil = (x0, x1, z0, z1, y, top) => {   // one pillar filling x0..x1, z0..z1 from the floor to the ceiling
      if (swingHit(x0, x1, z0, z1, y)) return;
      const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, h = top - y;
      for (const m of [oldGreyBox(w, h, d, cx, y + h / 2, cz, wallMat),
        oldGreyBox(w + 0.03, 0.158, d + 0.03, cx, y + 0.079, cz, kickMat)]) m.userData.pillar = true;   // kick plate round the foot, like the walls; the top runs straight into the ceiling
      block(x0, x1, z0, z1, top, y ? { y0: y } : undefined);
    };
    for (const [name, X0, X1, Z0, Z1, fl, top] of REG) {
      if (!(/HALL/.test(name) || name === 'MACHINE ROOM') || X1 - X0 < 1.5 || Z1 - Z0 < 1.5) continue;   // only the hallways and the machine room (and not the tiny halls)
      const ix0 = X0 + t, ix1 = X1 - t, iz0 = Z0 + t, iz1 = Z1 - t;   // the inside faces of the four walls
      // corners: only where both walls are really there
      for (const [cx, cz, sx, sz] of [[X0, Z0, 1, 1], [X1, Z0, -1, 1], [X0, Z1, 1, -1], [X1, Z1, -1, -1]]) {
        if (!wallCovers('z', cx, cz + (sz > 0 ? 0 : -C - t), cz + (sz > 0 ? C + t : 0)) || !wallCovers('x', cz, cx + (sx > 0 ? 0 : -C - t), cx + (sx > 0 ? C + t : 0))) continue;
        const fx = sx > 0 ? ix0 : ix1, fz = sz > 0 ? iz0 : iz1;
        pil(Math.min(fx, fx + sx * C), Math.max(fx, fx + sx * C), Math.min(fz, fz + sz * C), Math.max(fz, fz + sz * C), fl, top);
      }
      // along each wall, evenly between the corners
      for (const [axis, c, a, b, face, sg] of [['z', X0, Z0, Z1, ix0, 1], ['z', X1, Z0, Z1, ix1, -1], ['x', Z0, X0, X1, iz0, 1], ['x', Z1, X0, X1, iz1, -1]]) {
        const L = b - a, n = Math.round(L / GAP);
        for (let k = 1; k < n; k++) {
          const s2 = a + L * k / n;
          if (!wallCovers(axis, c, s2 - W / 2 - 0.05, s2 + W / 2 + 0.05)) continue;
          const f0 = Math.min(face, face + sg * D), f1 = Math.max(face, face + sg * D);
          if (axis === 'z') pil(f0, f1, s2 - W / 2, s2 + W / 2, fl, top); else pil(s2 - W / 2, s2 + W / 2, f0, f1, fl, top);
        }
      }
    }
  }
  // floors, ceilings, and the surfaces you walk on upstairs
  const floorMats = { 'CONTAMINATION': new THREE.MeshPhongMaterial({ color: 0x5a4848, shininess: 14, specular: 0x141414 }), 'MACHINE ROOM': new THREE.MeshPhongMaterial({ color: 0x6a6e72, shininess: 14, specular: 0x141414 }) };
  REG.forEach(([name, x0, x1, z0, z1, fl, ce], id) => {
    if (fl === 'ramp') {
      const st0 = scene.children.length;
      const L = z1 - z0, ang = Math.atan2(UP, L), len = Math.hypot(UP, L);
      // real stairs: solid steps with steel treads and a yellow nosing, handrails on both walls, a sloped ceiling
      // the ceiling slopes with the stairs: locker room ceiling height at the bottom, east hall ceiling height at the top
      const yb = R['LOCKER ROOM'].top, yt = R['EAST HALL'].top, sl = Math.hypot(L, yt - yb);
      const cg = new THREE.BufferGeometry();
      cg.setAttribute('position', new THREE.Float32BufferAttribute([x0, yb, z1, x1, yb, z1, x1, yt, z0, x0, yb, z1, x1, yt, z0, x0, yt, z0], 3));
      cg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, (x1 - x0) / 2.4, 0, (x1 - x0) / 2.4, sl / 2.4, 0, 0, (x1 - x0) / 2.4, sl / 2.4, 0, sl / 2.4], 2)); cg.computeVertexNormals();
      const ct = ceilDirt.clone(); ct.needsUpdate = true;
      const c2 = new THREE.Mesh(cg, ceilMat(ct)); scene.add(c2);
      const lp = new THREE.Group();
      SURFACES.push({ x0, x1, z0, z1, h: (x, z) => rampH(z) });
      const n = 18, run = L / n, rise = UP / n, W2 = x1 - x0, cx = (x0 + x1) / 2;
      const riserMat = M(0x8f979c), treadMat = new THREE.MeshStandardMaterial({ color: 0xb8c0c6, metalness: 0.6, roughness: 0.4 }), noseMat = M(0xe8c22a);
      for (let k = 0; k < n; k++) {
        const top = (k + 1) * rise, za = z1 - (k + 1) * run, zb = z1 - k * run;
        const body = new THREE.Mesh(new THREE.BoxGeometry(W2, top, run), riserMat); body.position.set(cx, top / 2, (za + zb) / 2); scene.add(body);
        const tread = new THREE.Mesh(new THREE.BoxGeometry(W2, 0.04, run + 0.03), treadMat); tread.position.set(cx, top + 0.02, (za + zb) / 2 - 0.015); scene.add(tread);
        const nose = new THREE.Mesh(new THREE.BoxGeometry(W2, 0.045, 0.06), noseMat); nose.position.set(cx, top + 0.025, zb - 0.03); scene.add(nose);
      }
      const top0 = new THREE.Mesh(new THREE.BoxGeometry(W2, 0.04, 0.3), treadMat); top0.position.set(cx, UP + 0.02, z0 + 0.15); scene.add(top0);
      for (let i = st0; i < scene.children.length; i++) scene.children[i].userData.stairs = true;
      c2.userData.stairs = false; lp.userData.stairs = false;
      return;
    }
    const tex = epoxyTex.clone(); tex.needsUpdate = true; tex.repeat.set((x1 - x0) / 4, (z1 - z0) / 4);
    let fg = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    const hole = FLOOR_HOLES[name];
    if (hole) {   // a floor with a square hole cut in it (the waste disposal shaft)
      const W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, P = (x, z) => new THREE.Vector2(x - cx, -(z - cz));
      const sh = new THREE.Shape([P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)]); sh.holes.push(new THREE.Path([P(hole[0], hole[2]), P(hole[0], hole[3]), P(hole[1], hole[3]), P(hole[1], hole[2])]));
      fg = new THREE.ShapeGeometry(sh); const uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + W / 2) / W, (uv.getY(i) + D / 2) / D);
    }
    const f = new THREE.Mesh(fg, floorMats[name] || new THREE.MeshPhongMaterial({ map: tex, shininess: 18, specular: 0x1a1a1a })); f.rotation.x = -Math.PI / 2; f.position.set((x0 + x1) / 2, fl + 0.002, (z0 + z1) / 2); scene.add(f);
    const ct = ceilDirt.clone(); ct.needsUpdate = true; ct.repeat.set((x1 - x0) / 2.4, (z1 - z0) / 2.4);
    const c = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), ceilMat(ct)); c.rotation.x = Math.PI / 2; c.position.set((x0 + x1) / 2, ce, (z0 + z1) / 2); scene.add(c);
    { // wall angle: the L-shaped metal trim a drop ceiling sits on, all the way round where the ceiling meets the walls
      const T = 0.12, a0 = x0 + T, a1 = x1 - T, b0 = z0 + T, b1 = z1 - T, o = 0.045, hh = 0.035, y = ce - hh / 2;
      const strip = (w, d, x, z) => { if (!EXTRA_TRIM) return; const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), wallAngleMat); m.position.set(x, y, z); scene.add(m); };   // off: no trim along the ceiling
      strip(a1 - a0, o, (a0 + a1) / 2, b0 + o / 2); strip(a1 - a0, o, (a0 + a1) / 2, b1 - o / 2);
      strip(o, b1 - b0 - 2 * o, a0 + o / 2, (b0 + b1) / 2); strip(o, b1 - b0 - 2 * o, a1 - o / 2, (b0 + b1) / 2);
      // soft shadow in the corner where wall meets ceiling (light never reaches right into it): a dark fade down the
      // top of each wall and out across the edge of the ceiling, only where there really is wall up there
      const bh = Math.min(0.6, ce - fl - 2.9), cw = 0.75;
      const hasWall = (axis, c0, sv) => merged.some(r => r[0] === axis && Math.abs(r[1] - c0) < 0.1 && r[2] <= sv && r[3] >= sv && (r[4] !== 'open' || r[9] <= ce - bh));
      for (const [axis, c0, wf, nx, nz, s0, s1] of [['z', x0, a0, 1, 0, b0, b1], ['z', x1, a1, -1, 0, b0, b1], ['x', z0, b0, 0, 1, a0, a1], ['x', z1, b1, 0, -1, a0, a1]]) {
        const P = (sv, off, yy) => axis === 'z' ? [wf + nx * off, yy, sv] : [sv, yy, wf + nz * off];
        let st = null;
        const N = Math.ceil((s1 - s0) / 0.1);
        for (let k = 0; k <= N; k++) {
          const sv = Math.min(s0 + k * 0.1, s1), ok = k < N && hasWall(axis, c0, Math.min(sv + 0.05, s1));
          if (ok && st === null) st = sv;
          if (!ok && st !== null) {
            const e = Math.min(sv, s1);
            if (bh > 0.05) shadeQuad(P(st, 0.004, ce), P(e, 0.004, ce), P(e, 0.004, ce - bh), P(st, 0.004, ce - bh), 0.5);   // down the wall
            shadeQuad(P(st, 0.004, ce - 0.004), P(e, 0.004, ce - 0.004), P(e, cw, ce - 0.004), P(st, cw, ce - 0.004), 0.55);   // across the ceiling
            st = null;
          }
        }
      }
    }
    if (fl > 0) SURFACES.push({ x0, x1, z0, z1, h: () => fl });
  });
}

const SHELL_STOP = scene.children.length;
function useLabMap(g) {
  for (let i = SHELL_START; i < SHELL_STOP; i++) {
    const o = scene.children[i], p = o.position;
    const windowWall = Math.abs(p.z + 7) < 0.3 && p.x > -5.4 && p.x < 5.4 && p.y > UP - 0.5;   // your map leaves the control room open to contamination: keep the window wall
    if (!o.userData.stairs && !windowWall) o.visible = false;
  }
  const floorTex = epoxyTex.clone(); floorTex.needsUpdate = true; floorTex.repeat.set(0.5, 0.5);
  const mats = { floor: new THREE.MeshLambertMaterial({ map: floorTex, side: THREE.DoubleSide }), ceiling: new THREE.MeshLambertMaterial({ color: 0xd8dadc, side: THREE.DoubleSide }), walls: new THREE.MeshLambertMaterial({ map: wallTex, side: THREE.DoubleSide }) };
  g.traverse(o => { if (o.isMesh) { const k = Object.keys(mats).find(n => (o.name + ' ' + (o.parent && o.parent.name)).includes(n)) || 'walls'; o.material = mats[k]; o.receiveShadow = true; } });
  g.userData.keep = true; scene.add(g);
}
// ---------- level signs: LEVEL A is the ground floor, LEVEL B is upstairs ----------
function levelSign(x, y, z, ry, lvl, sub, w = 1.3) {
  // just the words LEVEL A / LEVEL B painted on the wall: dark blue, chalky and worn
  const tex = canvasTex(512, 128, (c, W, H) => {
    c.fillStyle = '#1f3462'; c.font = 'bold 96px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const t = sub || 'LEVEL ' + lvl, fs = Math.min(96, 96 * (W - 20) / c.measureText(t).width); c.font = 'bold ' + Math.floor(fs) + 'px Arial';
    c.fillText(t, W / 2, H / 2 + 4);
    c.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 7000; k++) { c.fillStyle = 'rgba(0,0,0,' + rand(0.3, 0.9) + ')'; c.fillRect(rand(0, W), rand(0, H), rand(1, 2.5), rand(1, 2.5)); }   // powdery gaps
    for (let k = 0; k < 25; k++) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(rand(0, W), rand(0, H), rand(10, 50), rand(1, 3)); }   // rubbed-off streaks
    c.globalCompositeOperation = 'source-over';
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.05 }));
  m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
}
const OFF = 0.14;   // just off the wall surface
levelSign(8.6, UP + 2.1, -16.2 + OFF, 0, 'B', '', 2.6);              // top of the stairs (east hall)
levelSign(11.2 - OFF, 2.2, 0.4, -Math.PI / 2, 'A', '', 2.6);          // locker room, by the bottom of the stairs
levelSign(2.5, 2.6, 7 - OFF, Math.PI, 'A', '', 3.0);                  // reactor hall: south wall, above the control cabinets
// ---------- lights ----------
const HEMI = 0.06;   // creepy: almost no fill light, so it's dark everywhere except under the ceiling lights
const CEIL_I = 1.6;   // each ceiling light: bright right under it, falling off fast into the dark
scene.add(new THREE.HemisphereLight(0xb8c4d0, 0x8a8478, HEMI));   // the ground colour is light bouncing up off the floor
scene.add(new THREE.AmbientLight(0xd8dce0, 0.07));   // a touch of bounce everywhere, so undersides and edges facing away from the lights aren't pure black
const panelMat = new THREE.MeshBasicMaterial({ color: 0xf4fbff });
const LIGHT_SPOTS = [];
REG.forEach(([name, x0, x1, z0, z1, fl, ce]) => {
  // the stairwell already has its own ceiling panel, on its flat ceiling: only the light itself goes here
  if (fl === 'ramp') { const zm = (z0 + z1) / 2, yc = (R['LOCKER ROOM'].top + R['EAST HALL'].top) / 2; LIGHT_SPOTS.push([(x0 + x1) / 2, zm, yc, -1, 0]); return; }   // the stair light sits on the sloped ceiling
  const W = x1 - x0, D = z1 - z0;
  if (Math.min(W, D) < 1.6) return;   // door-sized passages (dock hall, locker hall) get no panel: it would poke into the walls
  const nx = Math.max(1, Math.round(W / 7)), nz = Math.max(1, Math.round(D / 7));
  // each panel lies along the room's long side and always stays 0.3 m clear of the walls
  const along = W >= D, pw = Math.min(1.6, (along ? W / nx : W / nx) - 0.6), pd = Math.min(0.6, (along ? D / nz : D / nz) - 0.6);
  for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) LIGHT_SPOTS.push([x0 + (a + 0.5) * W / nx, z0 + (b + 0.5) * D / nz, ce, along ? pw : pd, along ? pd : pw]);
});
// ceiling lights: a metal housing, a louvred diffuser (a few with dead bugs or a yellowed cover), end caps; one or two flicker
const louverTex = [0, 1, 2, 3].map(v => canvasTex(256, 128, (c, W, H) => {
  c.fillStyle = v === 3 ? '#fff3d8' : '#f6fbff'; c.fillRect(0, 0, W, H);
  for (let x = 0; x <= W; x += 32) { c.fillStyle = 'rgba(150,158,165,0.55)'; c.fillRect(x - 2, 0, 4, H); }
  for (let y = 0; y <= H; y += 32) { c.fillStyle = 'rgba(150,158,165,0.55)'; c.fillRect(0, y - 2, W, 4); }
  for (let x = 16; x < W; x += 32) for (let y = 16; y < H; y += 32) { const g = c.createRadialGradient(x, y, 2, x, y, 18); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(200,210,220,0.25)'); c.fillStyle = g; c.fillRect(x - 16, y - 16, 32, 32); }   // each cell glows
  if (v === 1 || v === 2) for (let k = 0; k < (v === 1 ? 5 : 12); k++) { c.fillStyle = 'rgba(30,25,20,' + rand(0.5, 0.85) + ')'; c.beginPath(); c.ellipse(rand(0, W), rand(0, H), rand(2, 4), rand(1, 2.5), rand(0, 3), 0, 7); c.fill(); }   // dead bugs
  if (v === 2) { const g = c.createRadialGradient(W * 0.3, H * 0.6, 4, W * 0.3, H * 0.6, 70); g.addColorStop(0, 'rgba(120,100,60,0.3)'); g.addColorStop(1, 'rgba(120,100,60,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
}));
const housingMat = new THREE.MeshLambertMaterial({ color: 0xb4b6b1 }), capMat = M(0x8c8f8c);
const FLICKER = [], CEIL_LIGHTS = [], LIGHT_MATS = [];
const FAC = { lights: true, vents: false, pa: 0, cool: 0, shut: false, spray: 0, beaconTest: false, flood: false, money: 500, shift: 1, clock: 8 * 60 };
function addMoney(n, why) { FAC.money += n; toast((n >= 0 ? '💵 +$' : '💸 -$') + Math.abs(n) + ' · ' + why, 2.5); }   // facility controls from the control room
LIGHT_SPOTS.forEach(([x, z, y, pw, pd], idx) => {
  const tall = y > 6, l = new THREE.PointLight(0xf2f6e6, CEIL_I * (tall ? 1.5 : 1), tall ? 10 : 5.6, 2); l.userData.k = tall ? 1.5 : 1; l.position.set(x, y - 0.4, z); scene.add(l); CEIL_LIGHTS.push(l);   // the big tall room's lights reach its floor
  if (pw === -1) {   // the stairwell: a fixture lying flat against the sloped ceiling
    const r = REG.find(q => q[5] === 'ramp'), L = r[4] - r[3], a = Math.atan2(R['EAST HALL'].top - R['LOCKER ROOM'].top, L);
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.x = a; scene.add(g);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 1.52), housingMat); housing.position.y = -0.03; g.add(housing);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.02, 1.42), capMat); lip.position.y = -0.065; g.add(lip);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.4), new THREE.MeshBasicMaterial({ map: louverTex[0] })); p.rotation.x = Math.PI / 2; p.position.y = -0.077; g.add(p);
    for (const sg of [-1, 1]) { const cap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.025, 0.06), capMat); cap.position.set(0, -0.08, sg * 0.67); g.add(cap); }
    FIXTURES.push({ x, y, z, pw: 0.6, pd: 1.4, stair: g, parts: g.children.slice(), l, mat: null, tired: false });   // js/props.js puts your panels in it, tilted with the ceiling
    return;
  }
  if (!(pw > 0.2 && pd > 0.2)) return;
  const v = Math.floor(rand(0, 4)), long = pw >= pd, mat = new THREE.MeshBasicMaterial({ map: louverTex[v] }); LIGHT_MATS.push(mat);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.12, 0.06, pd + 0.12), housingMat); housing.position.set(x, y - 0.03, z); scene.add(housing);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.02, 0.02, pd + 0.02), capMat); lip.position.set(x, y - 0.065, z); scene.add(lip);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), mat); p.rotation.x = Math.PI / 2; p.position.set(x, y - 0.077, z); scene.add(p);
  const FX = { x, y, z, pw, pd, parts: [housing, lip, p], l, mat, tired: idx % 4 === 1 }; FIXTURES.push(FX);   // a few tired tubes flicker all the time
  for (const sg of [-1, 1]) { const cap = new THREE.Mesh(new THREE.BoxGeometry(long ? 0.06 : pw, 0.025, long ? pd : 0.06), capMat); cap.position.set(long ? x + sg * (pw / 2 - 0.03) : x, y - 0.08, long ? z : z + sg * (pd / 2 - 0.03)); scene.add(cap); FX.parts.push(cap); }
});
// which room each ceiling light belongs to (its wall switch turns it off); the stairwell's light goes with the locker room
function lightRoom(x, y, z) {
  const r = REG.find(q => x > q[1] - 0.01 && x < q[2] + 0.01 && z > q[3] - 0.01 && z < q[4] + 0.01 && (q[5] === 'ramp' || (y > q[5] && y < q[6] + 0.3)));
  return !r ? '' : r[0] === 'RAMP' ? 'LOCKER ROOM' : r[0];
}
for (const F of FIXTURES) F.room = lightRoom(F.x, F.y, F.z);
for (const l of CEIL_LIGHTS) l.userData.room = lightRoom(l.position.x, l.position.y + 0.4, l.position.z);
FAC.off = {};   // rooms whose lights are switched off
const lightOn = room => FAC.lights && !FAC.off[room];
// ceiling lights stay on in an emergency, but every one of them flickers; tired tubes flicker a little all the time
let LIGHTS_OUT = false;   // the alarm has cut the ceiling lights
function animFlicker(dt) {
  const em = ALARM.on || BURN.count > 0 || BURN.t > 0;
  LIGHTS_OUT = false;   // the ceiling lights stay on through an alarm (they only flicker now and then, like always)
  const all = FAC.lights && !LIGHTS_OUT;
  for (const F of FIXTURES) {
    let k = 1; const on = all && !FAC.off[F.room];
    if (on) {   // every light flickers now and then; tired tubes often, and all of them hard in an emergency
      if (F.ft === undefined) { F.ft = rand(0, 2); F.fo = false; }
      F.ft -= dt;
      if (F.ft < 0) { F.fo = !F.fo && Math.random() < 0.6; F.ft = F.fo ? rand(0.03, 0.12) : F.tired ? rand(0.05, 3.5) : (Math.random() < 0.5 ? rand(0.04, 0.3) : rand(3, 12)); }   // quick bursts, then long steady stretches
      k = F.fo ? 0.15 : 1;
    }
    const lit = on ? k : 0.03;
    F.l.intensity = CEIL_I * F.l.userData.k * lit;
    if (F.mat) F.mat.color.setScalar(on ? 0.35 + 0.65 * k : 0.12);
    if (F.mats) for (const m of F.mats) m.emissiveIntensity = on ? k : 0.05;
  }
  const key = all + JSON.stringify(FAC.off);
  if (key !== animFlicker.key) { animFlicker.key = key; for (const l of CEIL_LIGHTS) if (!FIXTURES.some(F => F.l === l)) l.intensity = CEIL_I * l.userData.k * (all && !FAC.off[l.userData.room] ? 1 : 0.03); for (const m of CEIL_MATS) m.emissive.setScalar(all ? 0.03 : 0.0); }
  for (const S of LIGHT_SW) {   // the switch levers: up = on
    const want = S.room === '*' ? (FAC.lights && !Object.keys(FAC.off).length ? 1 : 0) : lightOn(S.room) ? 1 : 0;
    S.lever.rotation.x += ((want ? -0.45 : 0.45) - S.lever.rotation.x) * Math.min(1, 0.016 * 25);
    S.dot.material.color.setHex(want ? 0x40ff60 : 0xff7a20);
  }
}
// ---------- light switches: one by the door in every room, and an ALL LIGHTS switch in the spawn room and the control room ----------
const LIGHT_SW = [];
const SW_TEX = canvasTex(128, 192, (c, W, H) => { c.fillStyle = '#ecebe4'; c.fillRect(0, 0, W, H); c.strokeStyle = '#b9b7ae'; c.lineWidth = 6; c.strokeRect(3, 3, W - 6, H - 6); c.fillStyle = '#d2d0c8'; c.fillRect(W / 2 - 22, H / 2 - 38, 44, 76); });
const SW_ALL_TEX = canvasTex(192, 192, (c, W, H) => { c.fillStyle = '#f2c230'; c.fillRect(0, 0, W, H); c.fillStyle = '#1b1b1b'; c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.fillText('ALL', W / 2, 40); c.fillText('LIGHTS', W / 2, H - 16); c.fillStyle = '#d2d0c8'; c.fillRect(W / 2 - 22, H / 2 - 38, 44, 76); });
function lightSwitch(room, x, y, z, nx, nz) {
  const big = room === '*', g = new THREE.Group(); g.position.set(x + nx * 0.142, y, z + nz * 0.142); g.rotation.y = Math.atan2(nx, nz);   // just proud of the painted stripe on the wall
  const w = big ? 0.2 : 0.09, h = big ? 0.2 : 0.13;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.012), [M(0xd8d6cf), M(0xd8d6cf), M(0xd8d6cf), M(0xd8d6cf), new THREE.MeshLambertMaterial({ map: big ? SW_ALL_TEX : SW_TEX }), M(0xd8d6cf)]);
  plate.position.z = 0.006; g.add(plate);
  const lever = new THREE.Group(); lever.position.z = 0.012; g.add(lever);
  const tog = new THREE.Mesh(new THREE.BoxGeometry(big ? 0.035 : 0.022, big ? 0.05 : 0.036, 0.03), M(0xf4f3ee)); tog.position.set(0, 0, 0.015); lever.add(tog);
  const dot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.004), new THREE.MeshBasicMaterial({ color: 0x40ff60 })); dot.position.set(0, -h / 2 + 0.014, 0.013); g.add(dot);   // a little glowing dot, so you can find it in the dark
  g.userData.bare = true; scene.add(g); g.updateMatrixWorld(true);   // 'bare': the empty map keeps it
  LIGHT_SW.push({ room, p: V3(x + nx * 0.16, y, z + nz * 0.16), n: V3(nx, 0, nz), lever, dot });
}
function buildLightSwitches(spot, solid) {
  const readers = DOORS.flatMap(D => (D.readers || []).map(r => r.p));
  for (const r of REG) {
    const [name, x0, x1, z0, z1, fl] = r;
    if (fl === 'ramp' || Math.min(x1 - x0, z1 - z0) < 1.6) continue;
    if (!FIXTURES.some(F => F.room === name)) continue;   // no lights in here
    const y = fl + 1.2, cands = [];
    for (let sd = 0; sd < 4; sd++) {
      const L = sd < 2 ? x1 - x0 : z1 - z0, nx = sd === 2 ? 1 : sd === 3 ? -1 : 0, nz = sd === 0 ? 1 : sd === 1 ? -1 : 0;
      const wall = u => { const px = sd === 2 ? x0 : sd === 3 ? x1 : x0 + u, pz = sd === 0 ? z0 : sd === 1 ? z1 : z0 + u; return solid(px - nx * 0.05, y, pz - nz * 0.05); };
      for (let u = 0.4; u <= L - 0.4; u += 0.05) {
        const gapHi = u + 0.6 < L && !wall(u + 0.6), gapLo = u - 0.6 > 0 && !wall(u - 0.6);   // right beside a doorway or an opening
        const sp = spot(r, sd, u, y); if (!sp) continue;
        if (readers.some(q => Math.abs(q.y - y) < 1 && Math.hypot(q.x - sp[0], q.z - sp[1]) < 0.45)) continue;
        cands.push({ sp, score: (gapHi ? 0 : gapLo ? 1 : 5) + Math.abs(L / 2 - u) * 0.001 });   // beside a doorway, on the side a sliding door doesn't slide into; else anywhere on a wall
      }
    }
    if (!cands.length) continue;
    cands.sort((a, b) => a.score - b.score);
    const [px, pz, nx, nz] = cands[0].sp;
    lightSwitch(name, px, y, pz, nx, nz);
    if (name === 'SPAWN' || name === 'CONTROL ROOM') {   // the ALL LIGHTS switch, just along the wall from the room's own
      for (const du of [-0.4, 0.4, -0.55, 0.55]) {
        const qx = px + (nz ? du : 0), qz = pz + (nx ? du : 0), u = nz ? qx - x0 : qz - z0, sd = nz > 0 ? 0 : nz < 0 ? 1 : nx > 0 ? 2 : 3;
        if (spot(r, sd, u, y)) { lightSwitch('*', qx, y, qz, nx, nz); break; }
      }
    }
  }
}
function setRoomLight(room, on) {   // everyone: '*' = every room
  if (room === '*') { FAC.lights = true; FAC.off = {}; if (!on) for (const r of REG) FAC.off[r[0]] = true; }
  else { if (on) { delete FAC.off[room]; FAC.lights = true; } else FAC.off[room] = true; }
  if (typeof sfx !== 'undefined') sfx.click();
}
const contamLight = new THREE.PointLight(0xff2010, 0, 25, 1.2); contamLight.position.set(0, 4, 0); scene.add(contamLight);

// ---------- doors: auto sliding doors (lockable from the control room) and the big heavy contamination door ----------
const DOOR_MODELS = {};
// a door leaf's own dirty steel: brushed, handprints by the push plate, scuffs and grime at the bottom
function doorTex(lw, lh, hu, hv, wu, wv) {
  const t = canvasTex(256, 512, (c, W, H) => {
    c.fillStyle = '#b9bfc3'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 400; i++) { c.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '255,255,255' : '40,45,50') + ',' + rand(0.03, 0.08) + ')'; c.fillRect(rand(0, W), rand(0, H), 1, rand(20, 120)); }   // brushed
    const blob = (x, y, r, col, a) => { const g = c.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, 'rgba(' + col + ',' + a + ')'); g.addColorStop(1, 'rgba(' + col + ',0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
    const hx = hu * W, hy = (1 - hv) * H;
    blob(hx, hy, 70, '60,58,52', 0.28);                                       // where everyone pushes
    for (let k = 0; k < 9; k++) blob(hx + rand(-45, 45), hy + rand(-80, 60), rand(7, 13), '55,50,45', 0.3);   // finger smudges
    blob(wu * W, (1 - wv) * H, 90, '80,75,65', 0.1);                          // dust round the window
    for (let k = 0; k < 4; k++) blob(rand(0, W), rand(0, H), rand(30, 80), '110,95,70', rand(0.05, 0.12));
    const g = c.createLinearGradient(0, H * 0.72, 0, H); g.addColorStop(0, 'rgba(70,60,45,0)'); g.addColorStop(1, 'rgba(70,60,45,0.45)'); c.fillStyle = g; c.fillRect(0, H * 0.72, W, H * 0.28);   // kicked and dirty low down
    for (let k = 0; k < 25; k++) { c.strokeStyle = 'rgba(30,30,30,' + rand(0.1, 0.3) + ')'; c.lineWidth = rand(1, 2.5); c.beginPath(); const x = rand(0, W), y = H * rand(0.65, 0.95); c.moveTo(x, y); c.lineTo(x + rand(-30, 30), y + rand(-8, 8)); c.stroke(); }
    for (let k = 0; k < 10; k++) { c.strokeStyle = 'rgba(240,240,240,' + rand(0.15, 0.35) + ')'; c.lineWidth = 1; c.beginPath(); const x = rand(0, W), y = rand(0, H); c.moveTo(x, y); c.lineTo(x + rand(-40, 40), y + rand(-15, 15)); c.stroke(); }   // bright scratches
  });
  t.repeat.set(1 / lw, 1 / lh); t.offset.set(0.5, 0.5);
  return new THREE.MeshStandardMaterial({ map: t, metalness: 0.55, roughness: 0.5, side: THREE.DoubleSide });
}
// card reader with a keypad, beside a door: its light goes red when the control room locks it
const readerTex = canvasTex(64, 112, (c, W, H) => {
  c.fillStyle = '#1b1d20'; c.fillRect(0, 0, W, H); c.fillStyle = '#2c3036'; c.fillRect(6, 26, W - 12, 30);
  c.fillStyle = '#9aa3ab'; c.font = 'bold 8px Arial'; c.textAlign = 'center'; c.fillText('SWIPE', W / 2, 44);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) { c.fillStyle = '#5a6068'; c.fillRect(9 + k * 16, 62 + r * 12, 13, 9); }
  for (let i = 0; i < 120; i++) { c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(rand(0, W), rand(0, H), 2, 2); }
});
function buildDoors() {
const n0 = scene.children.length, w0 = WALLS.length;
try {
for (const D of DOORS) {
  Object.assign(D, { locked: false, want: 0, open: 0 });
  const w = D.b - D.a, th = D.heavy ? 0.4 : 0.1, mid = (D.a + D.b) / 2;
  const mat = D.heavy ? new THREE.MeshStandardMaterial({ map: canvasTex(256, 192, (c, W, H) => { c.fillStyle = '#5a6068'; c.fillRect(0, 0, W, H); for (let x = -H; x < W; x += 40) { c.fillStyle = '#e8c22a'; c.beginPath(); c.moveTo(x, H); c.lineTo(x + 20, H); c.lineTo(x + 50, H - 30); c.lineTo(x + 30, H - 30); c.fill(); } c.fillStyle = '#b71c1c'; c.fillRect(20, 50, W - 40, 40); c.fillStyle = '#fff'; c.font = 'bold 22px Arial'; c.textAlign = 'center'; c.fillText('☣ CONTAMINATION', W / 2, 78); c.fillStyle = '#222'; c.font = 'bold 14px Arial'; c.fillText('LOCKS FROM OUTSIDE ONLY', W / 2, 120); }), metalness: 0.6, roughness: 0.4 })
    : new THREE.MeshPhongMaterial({ color: 0xcfe0ea, transparent: true, opacity: 0.55, shininess: 100 });
  D.home = D.axis === 'z' ? V3(D.c, D.y + 1.4, mid) : V3(mid, D.y + 1.4, D.c);
  if (false) { D.mesh = new THREE.Mesh(D.axis === 'z' ? new THREE.BoxGeometry(th, 2.8, w) : new THREE.BoxGeometry(w, 2.8, th), mat); D.mesh.position.copy(D.home); scene.add(D.mesh); }
  else {
    // two leaves on hinges at the sides of the doorway; they swing away from whoever walks through
    D.leaves = []; D.ang = 0;
    const steel = new THREE.MeshStandardMaterial({ color: 0xc8ced3, metalness: 0.7, roughness: 0.3, side: THREE.DoubleSide }), kick = M(0x4a5560), port = new THREE.MeshPhongMaterial({ color: 0x9fc8e0, transparent: true, opacity: 0.45, shininess: 120 });
    const single = D.single, leaves = single ? [1] : [-1, 1];
    for (const side of leaves) {
      const hinge = new THREE.Group(), INSET = 0.018, lw = single ? w - 2 * INSET : w / 2 - INSET - 0.004;   // D.a..D.b is the clear opening between the posts
      const lh = 2.76;
      // a leaf like your door: steel slab with a tall window; on double doors the windows sit by the middle seam
      const ww = Math.min(0.32, lw * 0.36), wh = lh * 0.4, wy = lh * 0.12;
      const wx = single ? 0 : -side * (lw / 2 - ww / 2 - 0.12);   // toward the middle seam
      const shape = new THREE.Shape(); shape.moveTo(-lw / 2, -lh / 2); shape.lineTo(lw / 2, -lh / 2); shape.lineTo(lw / 2, lh / 2); shape.lineTo(-lw / 2, lh / 2); shape.lineTo(-lw / 2, -lh / 2);
      const hole = new THREE.Path(); hole.moveTo(wx - ww / 2, wy - wh / 2); hole.lineTo(wx - ww / 2, wy + wh / 2); hole.lineTo(wx + ww / 2, wy + wh / 2); hole.lineTo(wx + ww / 2, wy - wh / 2); hole.lineTo(wx - ww / 2, wy - wh / 2); shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }); geo.translate(0, 0, -0.025);
      const hu = (-side * (lw / 2 - 0.13)) / lw + 0.5, hv = (wy - wh / 2 - 0.4) / lh + 0.5;
      const leaf = new THREE.Mesh(geo, doorTex(lw, lh, hu, hv, wx / lw + 0.5, wy / lh + 0.5)); leaf.position.set(-side * lw / 2, 0, 0); hinge.add(leaf);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), port); gl.position.set(-side * lw / 2 + wx, wy, 0); hinge.add(gl);
      (D.ports = D.ports || []).push({ hinge, gl, ww, wh, x: -side * lw / 2 + wx, y: wy });   // js/props.js puts wire glass in here
      for (const [fx, fy, fw, fh] of [[wx, wy + wh / 2, ww + 0.06, 0.03], [wx, wy - wh / 2, ww + 0.06, 0.03], [wx - ww / 2, wy, 0.03, wh], [wx + ww / 2, wy, 0.03, wh]]) { const fr = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.07), kick); fr.position.set(-side * lw / 2 + fx, fy, 0); hinge.add(fr); }
      const kp = new THREE.Mesh(new THREE.BoxGeometry(lw, 0.3, 0.06), kick); kp.position.set(-side * lw / 2, -lh / 2 + 0.15, 0); hinge.add(kp);
      const push = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.6, 0.074), new THREE.MeshStandardMaterial({ color: 0xd9dde0, metalness: 0.8, roughness: 0.25 })); push.position.set(-side * (lw - 0.17), wy - wh / 2 - 0.45, 0); hinge.add(push);   // a big push pad by the opening edge
      const holder = new THREE.Group(); holder.add(hinge);
      holder.position.copy(D.home).setY(D.y + 1.39); holder.rotation.y = D.axis === 'z' ? Math.PI / 2 : 0;
      hinge.position.x = side * (w / 2 - INSET); scene.add(holder);
      // work out which way a positive swing moves this leaf, so it can always swing away from you
      hinge.rotation.y = -side * 0.6; holder.updateMatrixWorld(true);
      const tip = new THREE.Vector3(-side * lw, 0, 0).applyMatrix4(hinge.matrixWorld), home = D.axis === 'z' ? tip.x - D.c : tip.z - D.c;
      hinge.rotation.y = 0;
      D.leaves.push({ hinge, side, k: home > 0 ? 1 : -1, lw, ang: 0, vel: 0 });
    }
    D.mesh = new THREE.Group();
  }
  if (D.heavy) { const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.06, 8, 20), M(0x222222)); wheel.rotation.y = Math.PI / 2; wheel.position.set(0.22, 0, 0); D.mesh.add(wheel); }
  const pad = D.heavy ? 0.35 : 0.2;
  D.wall = block(...(D.axis === 'z' ? [D.c - pad, D.c + pad, D.a, D.b] : [D.a, D.b, D.c - pad, D.c + pad]), D.y + 2.8, Object.assign({ door: D }, D.y ? { y0: D.y } : {}));
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x33ff55 }), rmat = new THREE.MeshLambertMaterial({ map: readerTex });
  D.readers = [];
  for (const sg of [-1, 1]) {   // one on each side of the wall, just past the door frame
    if (D.id === 'contam' && sg < 0) continue;   // the lab locks from the outside only: no reader inside contamination
    if (/CONTROL ROOM/.test(D.rooms)) {   // control room doors are worked from inside the control room only
      const px = D.axis === 'z' ? D.c + sg * 0.5 : D.b + 0.32, pz = D.axis === 'z' ? D.b + 0.32 : D.c + sg * 0.5;
      if (!inRoom('CONTROL ROOM', px, pz)) continue;
    }
    const off = 0.12 + 0.02, along = D.b + 0.4, g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.035), [M(0x1b1d20), M(0x1b1d20), M(0x1b1d20), M(0x1b1d20), rmat, M(0x1b1d20)]); g.add(body);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.01), ledMat); led.position.set(0, 0.06, 0.018); g.add(led);
    let n;
    if (D.axis === 'z') { g.position.set(D.c + sg * off, D.y + 1.25, along); g.rotation.y = sg > 0 ? Math.PI / 2 : -Math.PI / 2; n = V3(sg, 0, 0); }
    else { g.position.set(along, D.y + 1.25, D.c + sg * off); g.rotation.y = sg > 0 ? 0 : Math.PI; n = V3(0, 0, sg); }
    if (D.id === 'contam') { g.position.set(R['LOCKER ROOM'].x0 + off, D.y + 1.25, 2.35); g.rotation.y = Math.PI / 2; n = V3(1, 0, 0); }   // the lab's lock: on the locker room wall, right by the hall to the lab
    scene.add(g); D.readers.push({ p: g.position.clone(), n, g });
  }
  D.lamp = { material: ledMat };
  // a grey frame round the doorway only: two jambs and a header, just past the door's top, a little deeper than the wall
  { const fw = 0.1, dep = 0.3, fh = 2.8 + fw, fm = M(0x9aa0a6); fm.emissive = new THREE.Color(0x121314);   // a little glow so its underside and inner faces never go black
    const put = (s0, s1, y0, y1) => { const m = new THREE.Mesh(D.axis === 'z' ? new THREE.BoxGeometry(dep, y1 - y0, s1 - s0) : new THREE.BoxGeometry(s1 - s0, y1 - y0, dep), fm);
      m.position.set(D.axis === 'z' ? D.c : (s0 + s1) / 2, D.y + (y0 + y1) / 2, D.axis === 'z' ? (s0 + s1) / 2 : D.c); m.userData.frame = D.id; m.userData.noShadow = 1; scene.add(m); };   // frames sit inside the wall ends, so they'd only ever be in shadow
    put(D.a - fw, D.a + 0.012, 0, fh); put(D.b - 0.012, D.b + fw, 0, fh); put(D.a - fw, D.b + fw, 2.788, fh); }
}
} finally { for (let i = n0; i < scene.children.length; i++) scene.children[i].userData.keep = scene.children[i].userData.door = true; for (let i = w0; i < WALLS.length; i++) WALLS[i].keep = WALLS[i].doorPart = true; }
}
const DOOR = Object.fromEntries(DOORS.map(D => [D.id, D]));
// ---------- your key pads on the card readers, your security cameras in the rooms, and the red ALARM lights ----------
const ALARM = { on: false, t: 0, siren: 0 };
const RED_BEACONS = [], CEIL_SPEAKERS = [];
// red rotating beacon: a wall bracket, a black base, a red dome with a mirror that spins and throws two beams
const BEACON_DOME = new THREE.MeshStandardMaterial({ color: 0x8a0604, emissive: 0xff0400, emissiveIntensity: 0.08, roughness: 0.25, transparent: true, opacity: 0.88 });
const BEAM_TEX = canvasTex(8, 128, (c, W, H) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, '#8a8a8a'); g.addColorStop(0.7, '#202020'); g.addColorStop(1, '#000000'); c.fillStyle = g; c.fillRect(0, 0, W, H); });
const HALO_TEX = canvasTex(64, 64, (c, W, H) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); });
const HALO_MAT = new THREE.SpriteMaterial({ map: HALO_TEX, color: 0xff1a08, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
renderer.localClippingEnabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.64; scene.fog = new THREE.FogExp2(0x030405, 0.03);   // the far end of every hall fades into the dark   // bright spots roll off softly instead of burning white
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const beamGeo = (r, L) => { const g = new THREE.ConeGeometry(r, L, 24, 1, true); g.translate(0, -L / 2, 0); g.rotateZ(Math.PI / 2); return g; };
const BEAM_TILT = 0.35;   // how far the beams lean out of the wall plane into the room
const BEAM_GEO = beamGeo(0.8, 2.2), BEAM_CORE = beamGeo(0.3, 1.6);   // short beams that fade out well before the far walls
function makeBeacon(r) {
  const g = new THREE.Group(), dark = M(0x1c1d20), steel = M(0x5a5e63);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.015), steel); plate.position.set(0, -0.02, 0.008); g.add(plate);
  // the light lies on its side: its base on the wall plate, the red dome pointing straight out into the room
  const head = new THREE.Group(); head.position.set(0, -0.02, 0.015); head.rotation.x = Math.PI / 2; g.add(head);   // head's +y points out of the wall
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.045, 20), dark); base.position.y = 0.0225; head.add(base);
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.09, 20, 1, true), BEACON_DOME); dome.position.y = 0.09; head.add(dome);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.058, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), BEACON_DOME); cap.position.y = 0.135; head.add(cap);
  const axis = new THREE.Group(); axis.position.set(0, -0.02, 0.105); axis.rotation.x = Math.PI / 2; g.add(axis);   // the mirror turns round the dome's own axis (out of the wall)
  const spin = new THREE.Group(); axis.add(spin);   // so the beams sweep round in a circle across the wall, tilted a little into the room
  const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8), glow(0xffd0a0, 0.6)); spin.add(bulb);
  const mirror = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 12, 1, true, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 1, roughness: 0.15, side: THREE.DoubleSide })); mirror.position.x = -0.01; spin.add(mirror);
  // the beams only exist inside this room: clipped at its walls, floor and ceiling
  const [, x0, x1, z0, z1, fl, ce] = r, e = 0.13;
  const clip = [new THREE.Plane(V3(1, 0, 0), -(x0 + e)), new THREE.Plane(V3(-1, 0, 0), x1 - e), new THREE.Plane(V3(0, 0, 1), -(z0 + e)), new THREE.Plane(V3(0, 0, -1), z1 - e), new THREE.Plane(V3(0, 1, 0), -fl), new THREE.Plane(V3(0, -1, 0), ce)];
  const beam = new THREE.MeshBasicMaterial({ color: 0xff0a00, map: BEAM_TEX, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: clip });
  beam.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying float vEdge;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n  vEdge = abs(dot(normalize(normalMatrix * normal), normalize(-mvPosition.xyz)));');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vEdge;\nvoid main() {').replace('#include <dithering_fragment>', 'gl_FragColor.rgb *= pow(vEdge, 2.0);\n#include <dithering_fragment>');
  };
  for (const a of [0, Math.PI]) { const arm = new THREE.Group(); arm.rotation.y = a; spin.add(arm); for (const geo of [BEAM_GEO, BEAM_CORE]) { const b = new THREE.Mesh(geo, beam); b.rotation.z = BEAM_TILT; arm.add(b); } }
  const halo = new THREE.Sprite(HALO_MAT); halo.scale.set(0.9, 0.9, 1); halo.position.set(0, -0.02, 0.11); g.add(halo);
  g.traverse(o => { if (o.isMesh) o.userData.noShadow = 1; });
  return { g, spin, beam };
}
// round speaker grilles in the ceiling tiles
const GRILLE_TEX = canvasTex(128, 128, (c, W, H) => {
  c.fillStyle = '#d9d7d0'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#2a2a2a'; for (let y = 10; y < H; y += 9) for (let x = 10 + (y % 18 ? 4 : 0); x < W; x += 9) if (Math.hypot(x - 64, y - 64) < 52) { c.beginPath(); c.arc(x, y, 2.4, 0, 7); c.fill(); }
  c.strokeStyle = 'rgba(80,70,50,0.25)'; c.lineWidth = 6; c.beginPath(); c.arc(64, 64, 58, 0, 7); c.stroke();
});
function buildAlarmGear(kp, cam) {
  const n0 = scene.children.length;
  const solid = (x, y, z) => WALLS.some(w => !w.door && x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1 && y < w.y1 && y > (w.y0 || 0));
  // make a prototype that sits on a wall: back at z = 0, facing +z, biggest size = len
  const wallProto = (src, len, prep) => {
    const inner = src.clone(true); prep(inner);
    const holder = new THREE.Group(); holder.add(inner); holder.updateMatrixWorld(true);
    let b = new THREE.Box3().setFromObject(holder), sz = b.getSize(V3());
    inner.scale.multiplyScalar(len / Math.max(sz.x, sz.y, sz.z)); holder.updateMatrixWorld(true);
    b = new THREE.Box3().setFromObject(holder); const c = b.getCenter(V3());
    inner.position.sub(V3(c.x, c.y, b.min.z));
    return holder;
  };
  const padProto = kp && wallProto(kp.scene, 0.28, o => { o.rotation.set(Math.PI / 2, 0, 0); });   // big enough to read from the door
  const camProto = cam && wallProto(cam.scene, 0.4, o => { o.rotation.set(0, 0, 0); });
  // the key pad model goes on every card reader (the old box hides, the lock lamp stays on top)
  if (padProto) for (const D of DOORS) for (const r of D.readers || []) {
    const k = padProto.clone(true); k.position.z = -0.0175; r.g.add(k);
    r.g.children[0].visible = false; r.g.children[1].position.set(0, 0.12, 0.02);   // the lock lamp, just under the top of the pad
  }
  const used = [];
  const put = (proto, x, y, z, nx, nz, tilt = 0) => {
    const g = proto.clone(true); g.position.set(x + nx * 0.125, y, z + nz * 0.125); g.rotation.y = Math.atan2(nx, nz);
    if (tilt) g.children[0].rotation.x += tilt;
    scene.add(g); return g;
  };
  // a spot on a room's wall (side 0..3 = north, south, west, east, u metres along), only where there is real wall
  const spot = (r, sd, u, y) => {
    const [, x0, x1, z0, z1] = r;
    const px = sd === 2 ? x0 : sd === 3 ? x1 : x0 + u, pz = sd === 0 ? z0 : sd === 1 ? z1 : z0 + u;
    const nx = sd === 2 ? 1 : sd === 3 ? -1 : 0, nz = sd === 0 ? 1 : sd === 1 ? -1 : 0;
    for (const dy of [-0.3, 0, 0.3]) for (const du of [-0.4, 0, 0.4]) { const qx = px + (nz ? du : 0), qz = pz + (nx ? du : 0); if (!solid(qx - nx * 0.05, y + dy, qz - nz * 0.05)) return null; }
    for (const du of [-0.3, 0, 0.3]) { const qx = px + (nz ? du : 0), qz = pz + (nx ? du : 0); if (solid(qx + nx * 0.25, y, qz + nz * 0.25)) return null; }   // not where a pillar stands out of the wall
    return [px, pz, nx, nz];
  };
  const tryWall = (r, y, pref, cb) => {   // the middle of each wall first, then along it
    for (const sd of pref) { const L = sd < 2 ? r[2] - r[1] : r[4] - r[3]; for (const f of [0.5, 0.3, 0.7, 0.15, 0.85]) { const s = spot(r, sd, L * f, y); if (s && cb(...s) !== false) return true; } }
    return false;
  };
  REG.forEach(r => {
    const [name, x0, x1, z0, z1, fl, ce] = r;
    if (fl === 'ramp' || Math.min(x1 - x0, z1 - z0) < 1.6) return;
    // one security camera per room, high on a wall, looking down into it
    if (camProto) tryWall(r, ce - 0.35, [0, 1, 2, 3], (px, pz, nx, nz) => { put(camProto, px, ce - 0.35, pz, nx, nz, 0).userData.cam = 1; used.push([px, pz]); SEC_FEEDS.push({ name, p: V3(px + nx * 0.4, ce - 0.45, pz + nz * 0.4), look: V3((x0 + x1) / 2, fl + 0.8, (z0 + z1) / 2) }); });
  });
  // red beacons: on a wall of most rooms and halls (2 in big rooms), spinning in an ALARM
  REG.forEach(r => {
    const [name, x0, x1, z0, z1, fl, ce] = r;
    if (fl === 'ramp' || Math.min(x1 - x0, z1 - z0) < 1.6) return;
    const area = (x1 - x0) * (z1 - z0), y = Math.min(ce - 0.35, fl + 3.4), want = name === 'WEST HALL' ? 0 : name === 'SPAWN' ? 1 : area > 60 ? 2 : area > 10 ? 1 : 0;   // the hall into spawn has none, spawn just one   // fewer: 2 in big rooms, 1 elsewhere, none in tiny ones
    if (!want) return;
    let n = 0;
    for (const pref of [[1, 0, 2, 3], [0, 1, 3, 2], [2, 3, 0, 1], [3, 2, 1, 0]]) {
      if (n >= want) break;
      tryWall(r, y, pref, (px, pz, nx, nz) => {
        if (used.some(([ux, uz]) => Math.hypot(ux - px, uz - pz) < 2.2)) return false;
        const B = makeBeacon(r); B.g.position.set(px + nx * 0.125, y, pz + nz * 0.125); B.g.rotation.y = Math.atan2(nx, nz); scene.add(B.g); B.g.updateMatrixWorld(true); B.c = B.spin.getWorldPosition(V3());
        B.ph = rand(0, 6); B.sp = rand(3, 3.8); B.g.userData.bare = true; RED_BEACONS.push(B); used.push([px, pz]); n++;
      });
    }
  });
  // ceiling speakers: round grilles in the tiles, away from the lights (2 in big rooms)
  const grille = new THREE.MeshLambertMaterial({ map: GRILLE_TEX }), rim = M(0xcfcdc6);
  REG.forEach(r => {
    const [name, x0, x1, z0, z1, fl, ce] = r;
    if (fl === 'ramp' || Math.min(x1 - x0, z1 - z0) < 1.2) return;
    const want = (x1 - x0) * (z1 - z0) > 60 ? 2 : 1, got = [];
    const cands = [];
    for (let a = 1; a < 6; a++) for (let b = 1; b < 6; b++) cands.push([x0 + (x1 - x0) * a / 6, z0 + (z1 - z0) * b / 6]);
    cands.sort((p, q) => Math.hypot(p[0] - (x0 + x1) / 2, p[1] - (z0 + z1) / 2) - Math.hypot(q[0] - (x0 + x1) / 2, q[1] - (z0 + z1) / 2));
    for (const [cx, cz] of cands) {
      if (got.length >= want) break;
      if (LIGHT_SPOTS.some(L => Math.hypot(L[0] - cx, L[1] - cz) < 1.1)) continue;
      if (got.some(([gx, gz]) => Math.hypot(gx - cx, gz - cz) < 3)) continue;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.012, 28), rim); ring.position.set(cx, ce - 0.006, cz); scene.add(ring);
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.16, 28), grille); face.rotation.x = Math.PI / 2; face.position.set(cx, ce - 0.0125, cz); scene.add(face);
      got.push([cx, cz]); CEIL_SPEAKERS.push(V3(cx, ce, cz));
    }
  });
  buildLightSwitches(spot, solid);
  buildConsole(); buildPhones(tryWall, used); buildPlant();
  for (let i = n0; i < scene.children.length; i++) scene.children[i].userData.keep = true;
}
// ---------- the control room console: door lamps, switches, a live status screen, the LOCKDOWN button, a desk phone ----------
const ALARM_BTN = V3(), LOCKALL_BTN = V3(), CAMVIEW = { on: false, i: 0 }, CONSOLE = { lamps: [], switches: [], pcs: [], island: [], desks: [], scr: null, t: 0 }, PHONES = [], SEC_FEEDS = [], CONTAINMENT = { stab: 98 };
// CONTROLS: everything in the control room you can press E on. act() runs on every player (sent by the host).
const CONTROLS = [];
function addControl(p, label, act, range = 1.6, local = false) { CONTROLS.push({ p, label, act, range, local }); }
const say = t => {};   // no voice announcements: the alarm horn and strobes say it all
// one desk along the window: cabinet, a sloped top (25 degrees), its own labelled face. Returns the panel space.
function consoleDesk(cx, W, draw, cz = -7.75) {
  const G = new THREE.Group(); G.position.set(cx, UP, cz); G.rotation.y = Math.PI; scene.add(G);
  const body = M(0x30363d), trim = M(0x1a1d21);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(W, 0.78, 0.8), body); cab.position.y = 0.39; G.add(cab);
  const kick = new THREE.Mesh(new THREE.BoxGeometry(W - 0.04, 0.1, 0.02), trim); kick.position.set(0, 0.05, 0.401); G.add(kick);
  const nd = Math.max(1, Math.round(W / 1.3));
  for (let i = 0; i < nd; i++) { const x = -W / 2 + (i + 0.5) * W / nd; const d = new THREE.Mesh(new THREE.BoxGeometry(W / nd - 0.1, 0.55, 0.01), M(0x3a4048)); d.position.set(x, 0.42, 0.405); G.add(d); const h = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.025, 0.03), M(0x9aa0a6)); h.position.set(x, 0.62, 0.42); G.add(h); }
  const sh = new THREE.Shape(); sh.moveTo(-0.4, 0); sh.lineTo(0.4, 0); sh.lineTo(0.4, 0.37); sh.lineTo(-0.4, 0);
  const wg = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false }); wg.rotateY(Math.PI / 2); wg.translate(-W / 2, 0, 0);
  const wedge = new THREE.Mesh(wg, body); wedge.position.y = 0.78; G.add(wedge);
  const S = new THREE.Group(); S.position.set(0, 0.78 + 0.185, 0); S.rotation.x = 0.436; G.add(S);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.88), new THREE.MeshLambertMaterial({ map: canvasTex(Math.round(W * 340), 300, (c, w, h) => {
    const X = x => (x + W / 2) * w / W;
    c.fillStyle = '#23272c'; c.fillRect(0, 0, w, h); c.fillStyle = '#c9d1d9'; c.textAlign = 'center';
    draw(c, X, w, h);
    for (let i = 0; i < 90 * W; i++) { c.fillStyle = 'rgba(0,0,0,' + rand(0.03, 0.12) + ')'; c.fillRect(rand(0, w), rand(0, h), rand(2, 30), rand(1, 3)); }
  }) }));
  face.rotation.x = -Math.PI / 2; face.position.y = 0.004; S.add(face);
  const chair = makeChair(0, 0.95); G.add(chair);
  G.userData.wall = block(cx - W / 2, cx + W / 2, cz - 0.4, cz + 0.4, UP + 1.15, { y0: UP }); G.userData.S = S; G.userData.W = W; CONSOLE.desks.push(G);
  const at = (x, zz, y = 0) => V3(x, y, -zz);
  return { G, S, at, world: m => { G.updateMatrixWorld(true); return m.getWorldPosition(V3()); } };
}
function buildConsole() {
  const w0 = WALLS.length, trim = M(0x1a1d21);
  // 1) DOOR CONTROL: a lamp for every door and the LOCK ALL button
  { const { S, at, world } = consoleDesk(-2.9, 2.4, (c, X) => {
      c.font = 'bold 28px Arial'; c.fillText('DOOR CONTROL', X(0), 40);
      c.font = 'bold 15px Arial'; DOORS.forEach((D, i) => c.fillText(D.name, X(-0.85 + i * 0.34), i % 2 ? 196 : 176));
      c.fillStyle = '#ffd23f'; c.font = 'bold 20px Arial'; c.fillText('LOCK ALL', X(0), 286);
    });
    DOORS.forEach((D, i) => {
      const m = new THREE.MeshBasicMaterial({ color: 0x33ff55 }), l = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.03, 14), m); l.position.copy(at(-0.85 + i * 0.34, 0.12, 0.015)); S.add(l);
      const bz = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 14), M(0x888c90)); bz.position.copy(at(-0.85 + i * 0.34, 0.12, 0.006)); S.add(bz);
      CONSOLE.lamps.push({ D, m });
    });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.012, 0.22), M(0x9aa0a6)); plate.position.copy(at(0, -0.22, 0.006)); S.add(plate);
    const lb = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.05, 20), new THREE.MeshStandardMaterial({ color: 0x1f6fd0, emissive: 0x0a2a60, roughness: 0.4 })); lb.position.copy(at(0, -0.22, 0.03)); S.add(lb);
    CONSOLE.lockBtn = lb; LOCKALL_BTN.copy(world(lb));
  }
  // 2) SYSTEMS: eight switches you can flip (POWER = the lights, VENT A / B = the fans)
  { const names = ['VENT A', 'VENT B', 'PUMP 1', 'PUMP 2', 'AIRLOCK', 'SCRUBBER', 'POWER', 'BACKUP'];
    const { S, at, world } = consoleDesk(0.3, 2.6, (c, X) => {
      c.font = 'bold 28px Arial'; c.fillText('SYSTEMS', X(0), 40); c.font = 'bold 17px Arial';
      names.forEach((t, i) => c.fillText(t, X(-0.9 + (i % 4) * 0.6), i < 4 ? 150 : 270));
    });
    names.forEach((name, i) => {
      const x = -0.9 + (i % 4) * 0.6, zz = i < 4 ? 0.2 : -0.16;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.01, 0.14), M(0x9aa0a6)); plate.position.copy(at(x, zz, 0.005)); S.add(plate);
      const sw = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.09, 8), M(0xd9dde1)); sw.position.copy(at(x, zz, 0.045)); S.add(sw);
      const lamp = new THREE.MeshBasicMaterial({ color: 0x223322 }), lm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10), lamp); lm.position.copy(at(x + 0.15, zz, 0.01)); S.add(lm);
      const k = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.04, 16), M(0x111214)); k.position.copy(at(x - 0.17, zz, 0.02)); S.add(k);
      const SW = { name, sw, lamp, on: name === 'POWER' || name === 'BACKUP' || name === 'AIRLOCK' || /PUMP/.test(name) };
      const get = () => name === 'POWER' ? FAC.lights : /VENT/.test(name) ? FAC.vents : SW.on;
      CONSOLE.switches.push({ SW, get });
      addControl(world(sw), () => '🎚 ' + name + ' · ' + (get() ? 'ON' : 'OFF') + '<br><span class="k">E</span> switch ' + (get() ? 'off' : 'on'), () => {
        if (name === 'POWER') setLights(!FAC.lights); else if (/VENT/.test(name)) setVents(!FAC.vents); else { SW.on = !SW.on; toast('🎚 ' + name + (SW.on ? ' on' : ' off'), 1.5); }
        tone('square', 900, 600, 0.05, 0.08);
      }, 0.9);
    });
  }
  // 3) LOCKDOWN: the live status screen and the big red button
  { const { S, at, world } = consoleDesk(3.2, 2.1, (c, X) => {
      c.font = 'bold 28px Arial'; c.fillText('FACILITY', X(-0.45), 40);
      const bx = X(0.62); for (let i = -5; i < 6; i++) { c.fillStyle = i % 2 ? '#111' : '#f2c200'; c.beginPath(); c.moveTo(bx + i * 30, 60); c.lineTo(bx + i * 30 + 30, 60); c.lineTo(bx + i * 30 + 60, 0); c.lineTo(bx + i * 30 + 30, 0); c.fill(); }
      c.fillStyle = '#ff4a3a'; c.font = 'bold 30px Arial'; c.fillText('LOCKDOWN', bx, 280);
    });
    const sc = document.createElement('canvas'); sc.width = 512; sc.height = 256; const st = new THREE.CanvasTexture(sc); st.encoding = THREE.sRGBEncoding;
    const bez = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.02, 0.6), trim); bez.position.copy(at(-0.45, 0.0, 0.01)); S.add(bez);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshBasicMaterial({ map: st })); scr.rotation.x = -Math.PI / 2; scr.position.copy(at(-0.45, 0.0, 0.021)); S.add(scr);
    CONSOLE.scr = { c: sc, t: st };
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.04, 24), M(0xf2c200)); col.position.copy(at(0.62, 0.0, 0.02)); S.add(col);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 12), M(0x222222)); stem.position.copy(at(0.62, 0.0, 0.06)); S.add(stem);
    const mush = new THREE.Mesh(new THREE.SphereGeometry(0.095, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc8140c, emissive: 0x600000, roughness: 0.35 })); mush.position.copy(at(0.62, 0.0, 0.08)); S.add(mush);
    CONSOLE.mush = mush; ALARM_BTN.copy(world(mush));
  }
  // the phone gets its own little table at the end of the row
  { const t = new THREE.Group(); t.position.set(4.6, UP, CTRL_N + 0.45); t.rotation.y = 0; scene.add(t);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.62), M(0x2e3237)); top.position.y = 0.74; t.add(top);
    for (const [x, z] of [[-0.27, -0.27], [0.27, -0.27], [-0.27, 0.27], [0.27, 0.27]]) { const lg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.04), M(0x3b3f45)); lg.position.set(x, 0.36, z); t.add(lg); }
    const ph = makeDeskPhone(); ph.position.y = 0.76; ph.rotation.y = -0.3; t.add(ph);
    t.updateMatrixWorld(true); addPhone('CONTROL ROOM', 'Control room desk phone', ph.userData.hs, ph.getWorldPosition(V3()).add(V3(0, 0.15, 0)));
    block(4.44, 5.06, -8.06, -7.44, UP + 0.78, { y0: UP });
  }
  // computer desks on the side walls: LIGHTS and VENTILATION (west), PA SYSTEM and CONTAINMENT (east)
  const PA_LINES = ['Attention all personnel. This is a scheduled drill.', 'Attention. Maintenance crew report to the reactor hall.', 'All personnel, remain calm and proceed to the control room.', 'Reminder: hazmat suits are required beyond this point.', 'Attention. Lockdown is now lifted. Resume normal duties.'];
  pcDesk(-5.125, -20.2, Math.PI / 2, 'LIGHTS', () => FAC.lights ? 'ON' : 'OFF', () => FAC.lights ? 'turn the lights off' : 'turn the lights on', () => setLights(!FAC.lights));
  pcDesk(-5.125, -18.0, Math.PI / 2, 'VENTILATION', () => FAC.vents ? 'RUNNING' : 'OFF', () => FAC.vents ? 'stop the fans' : 'start the fans', () => setVents(!FAC.vents));
  pcDesk(5.125, -20.2, -Math.PI / 2, 'PA SYSTEM', () => 'MSG ' + (FAC.pa % PA_LINES.length + 1) + '/' + PA_LINES.length, () => 'make an announcement', () => { const t = PA_LINES[FAC.pa % PA_LINES.length]; FAC.pa++; say(t); toast('📢 ' + t, 4); });
  pcDesk(5.125, -18.0, -Math.PI / 2, 'COOLANT', () => RX.inj > 0 ? 'INJECTING' : RX.injCool > 0 ? 'WAIT ' + Math.ceil(RX.injCool) + 's' : 'READY', () => RX.injCool > 0 ? 'emergency coolant recharging' : 'inject emergency coolant ($40)', () => {
    if (RX.injCool > 0) { toast('Emergency coolant recharging (' + Math.ceil(RX.injCool) + 's)', 1.5); return; }
    RX.inj = 12; RX.injCool = 45; addMoney(-40, 'emergency coolant'); noise(2.5, 0.2, 2500); tone('sine', 900, 200, 1.2, 0.08); toast('❄ Emergency coolant flooding the core', 2.5);
  });
  // 4) REACTOR CONTROL: an island in the middle of the room, facing the window down onto the reactor
  { const names = ['TURBINE', 'SCRAM', 'SHUTTERS', 'SPRINKLERS'], X0 = -0.9;
    const { G: islandDesk, S, at, world } = consoleDesk(0.3, 3.8, (c, X) => { c.font = 'bold 28px Arial'; c.fillText('REACTOR CONTROL', X(0), 40); c.font = 'bold 18px Arial'; names.forEach((t, i) => { c.fillStyle = t === 'SCRAM' ? '#ff4a3a' : '#c9d1d9'; c.fillText(t, X(X0 + i * 0.6), 270); }); }, -12.3); CONSOLE.islandDesk = islandDesk;
    const kinds = [
      ['switch', () => RX.turbine, () => turbineSwitch(), () => RX.turbine ? 'take the turbine offline' : 'put the turbine online'],
      ['button', () => RX.scram > 0, () => scram(), () => 'SCRAM: flood the core with boron, shut the reactor down NOW', 0xd0140c],
      ['lever', () => FAC.shut, () => { FAC.shut = !FAC.shut; toast(FAC.shut ? '🛡 Blast shutters closing' : 'Blast shutters opening', 1.5); noise(1.5, 0.15, 400); }, () => FAC.shut ? 'open the shutters' : 'close the blast shutters'],
      ['button', () => FAC.spray > 0, () => { if (FAC.spray > 0) return; FAC.spray = 6; noise(6, 0.18, 4000); toast('💧 Reactor hall sprinklers on', 2); }, () => 'turn the reactor hall sprinklers on', 0x1f8ad0],
    ];
    kinds.forEach(([kind, get, act, hint, col], i) => {
      const x = X0 + i * 0.6, lamp = new THREE.MeshBasicMaterial({ color: 0x223322 });
      const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 10), lamp); lm.position.copy(at(x, 0.3, 0.01)); S.add(lm);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.012, 0.3), M(kind === 'button' && col === 0xd0140c ? 0xf2c200 : 0x9aa0a6)); plate.position.copy(at(x, 0.0, 0.006)); S.add(plate);
      let part;
      if (kind === 'lever') { part = new THREE.Group(); part.position.copy(at(x, 0.0, 0.02)); const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8), M(0xcfd3d6)); rod.position.y = 0.11; part.add(rod); const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), M(0xc8140c)); knob.position.y = 0.22; part.add(knob); S.add(part); }
      else if (kind === 'button') { const big = col === 0xd0140c; part = new THREE.Mesh(new THREE.CylinderGeometry(big ? 0.085 : 0.06, big ? 0.09 : 0.065, 0.05, 20), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25 })); part.position.copy(at(x, 0.0, 0.03)); S.add(part); }
      else { part = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.1, 8), M(0xd9dde1)); part.position.copy(at(x, 0.0, 0.05)); S.add(part); }
      CONSOLE.island.push({ kind, part, lamp, get });
      addControl(world(part), () => '🎛 ' + names[i] + '<br><span class="k">E</span> ' + hint(), act, 1.0);
    });
  }
  buildShutters(); buildSprinklers();
  buildMonitors();
  for (let i = w0; i < WALLS.length; i++) WALLS[i].keep = true;
}
// ---------- phones: pick one up (E) to ring the other room and say something; the other phones ring ----------
function addPhone(room, name, hs, p) {
  const P = { room, name, hs, p, ring: 0 }; PHONES.push(P);
  addControl(p, () => '📞 ' + name + '<br><span class="k">E</span> pick up', () => openCallPhone(P), 1.6, true);
}
function openCallPhone(P) {
  if (document.exitPointerLock) document.exitPointerLock();
  const rooms = [...new Set(PHONES.map(q => q.room))].filter(r => r !== P.room), nice = r => r === 'CONTAMINATION' ? 'the REACTOR HALL' : 'the ' + r;
  const quick = ['The core is too hot!', 'Bring me a control rod!', 'We need more power!', 'Pump is jammed, fixing it!', 'All clear.', 'I need help here!'];
  openMenu('<h1>📞 ' + P.name + '</h1><h2>Ring ' + rooms.map(nice).join(' / ') + ' and tell them something. Everyone hears it on their phone.</h2>' +
    '<div class="row" style="justify-content:flex-start">' + quick.map((q, i) => '<button class="alt" data-q="' + i + '">' + q + '</button>').join('') + '</div>' +
    '<div class="row" style="justify-content:flex-start"><input id="callTxt" maxlength="80" placeholder="say something..." style="width:70%"><button id="callBtn">Send</button></div><button class="alt" id="close">Hang up</button>');
  const send = t => { t = (t || '').trim(); if (!t) return; const to = rooms[0]; showCall(local.name, t, P.room); ringPhones(to); netSend({ type: 'call', name: local.name, text: t, from: P.room, to }); $('callTxt').value = ''; };
  for (const b of document.querySelectorAll('[data-q]')) b.onclick = () => send(quick[+b.dataset.q]);
  $('callBtn').onclick = () => send($('callTxt').value); $('callTxt').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') send($('callTxt').value); };
  $('close').onclick = () => { closeMenu(); lockMouse(); };
  tone('sine', 425, 425, 0.6, 0.06);   // dial tone
}
function ringPhones(room) {
  for (const P of PHONES) if (P.room === room) P.ring = 2.4;
  for (let i = 0; i < 3; i++) { tone('sine', 1300, 1300, 0.35, 0.08, i * 0.8); tone('sine', 1650, 1650, 0.35, 0.05, i * 0.8); }
}
// ---------- the goo: black blobs crawling round the lab. They wobble, stretch forward when they move and squash when they stop ----------
const GOO = [];
// pitch black with an oily sheen, a slow dark-violet pulse under the skin
const GOO_MAT = new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.08, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0x06000a, emissiveIntensity: 0.2 });
// ways out of the lab: a spot by the door inside, one just through it, and the room it then hunts in
const GOO_EXITS = [
  { door: 'contam', inn: [6.2, 0], out: [[7.9, 0], [9.4, 0.4]], room: 'LOCKER ROOM' },
  { door: 'dock', inn: [-3.5, 6.2], out: [[-3.5, 7.4], [-3.5, 9.6]], room: 'RECEIVING DOCK' },
];
function spawnGoo(x, z, R) {
  const geo = new THREE.SphereGeometry(1, 56, 36), base = geo.attributes.position.array.slice();
  const m = new THREE.Mesh(geo, GOO_MAT); scene.add(m); m.userData.keep = true;
  const G = { m, geo, base, R: R || rand(0.4, 0.55), x, z, tx: x, tz: z, vx: 0, vz: 0, ph: rand(0, 6), seed: rand(0, 100), hp: 1, grow: 0, mode: 'lab', urge: rand(5, 15), push: 0, bite: 0, anger: 0,
    tent: [0, 1, 2].map(() => ({ a: rand(0, 6.3), sp: rand(-0.8, 0.8), len: rand(0.5, 1.2) })) };
  GOO.push(G); return G;
}
function buildLabGoo() { for (const [x, z] of [[-3, 2], [2.5, -3], [4, 3.5]]) spawnGoo(x, z); }
function gooRoomOf(G) { return G.mode === 'out' ? REG.find(r => r[0] === G.exit.room) : null; }
function animGoo(dt) {
  const t = performance.now() / 1000, burning = BURN.t > 0, reach = (BURN_LEN - BURN.t) * 4.5;
  const me = typeof local !== 'undefined' ? local.pos : null, meIn = me && inRoom('CONTAMINATION', me.x, me.z) && me.y < 1;
  GOO_MAT.emissiveIntensity = 0.15 + 0.5 * Math.max(0, Math.sin(t * 1.3)) ** 6;   // a slow heartbeat glow
  for (let gi = GOO.length - 1; gi >= 0; gi--) {
    const G = GOO[gi];
    G.grow = Math.min(1, G.grow + dt * 0.5);
    G.R = Math.min(1.25, G.R + dt * 0.003);   // it keeps growing
    // --- what it wants: you, or a way out ---
    let hunting = false;
    if (G.mode === 'lab') {
      if (meIn && Math.hypot(me.x - G.x, me.z - G.z) < 7) { G.tx = me.x; G.tz = me.z; hunting = true; }
      else if (G.exit) { G.tx = G.exit.inn[0]; G.tz = G.exit.inn[1]; }
      else { G.urge -= dt; if (G.urge <= 0) { G.exit = pick(GOO_EXITS); G.urge = rand(10, 20); } else if (Math.hypot(G.tx - G.x, G.tz - G.z) < 0.5) { G.tx = rand(-6, 6); G.tz = rand(-6, 6); } }
      // at the door: push on it if it is locked, slip through if it is not
      if (G.exit && !hunting && Math.hypot(G.exit.inn[0] - G.x, G.exit.inn[1] - G.z) < 0.7) {
        const D = DOOR[G.exit.door];
        if (D.locked || burning) { G.push += dt; if (G.push > 4) { G.push = 0; G.exit = null; G.tx = rand(-5, 5); G.tz = rand(-5, 5); } }
        else { G.mode = 'path'; G.path = G.exit.out.slice(); G.push = 0; CONTAINMENT.stab = Math.max(0, CONTAINMENT.stab - 35); toast('⚠ THE GOO GOT OUT through the ' + D.name + ' door!', 4); noise(0.8, 0.5, 900); if (!ALARM.on) setAlarm(true); }
      } else G.push = Math.max(0, G.push - dt);
    } else if (G.mode === 'path') {
      const [px, pz] = G.path[0]; G.tx = px; G.tz = pz; if (Math.hypot(px - G.x, pz - G.z) < 0.5) { G.path.shift(); if (!G.path.length) G.mode = 'out'; }
    } else {
      const r = gooRoomOf(G);
      if (me && inRoom(G.exit.room, me.x, me.z) && me.y < 1) { G.tx = me.x; G.tz = me.z; hunting = true; }
      else if (Math.hypot(G.tx - G.x, G.tz - G.z) < 0.5) { G.tx = rand(r[1] + 0.8, r[2] - 0.8); G.tz = rand(r[3] + 0.8, r[4] - 0.8); }
    }
    G.anger += ((hunting || G.push > 0 || burning ? 1 : 0) - G.anger) * Math.min(1, dt * 2);
    // --- crawl in pulses; faster when it hunts or burns ---
    const dx = G.tx - G.x, dz = G.tz - G.z, d = Math.hypot(dx, dz) || 1, pulse = Math.max(0, Math.sin(t * (2.4 + G.anger * 2) + G.ph));
    const sp = (burning ? 1.6 : hunting ? 1.25 : 0.5) * pulse * (d < 0.05 ? 0 : 1);
    G.vx += (dx / d * sp - G.vx) * Math.min(1, dt * 4); G.vz += (dz / d * sp - G.vz) * Math.min(1, dt * 4);
    G.x += G.vx * dt; G.z += G.vz * dt;
    if (G.mode === 'lab') { G.x = clamp(G.x, -6.4, 6.4); G.z = clamp(G.z, -6.4, 6.4); }
    else if (G.mode === 'out') { const r = gooRoomOf(G); G.x = clamp(G.x, r[1] + 0.4, r[2] - 0.4); G.z = clamp(G.z, r[3] + 0.4, r[4] - 0.4); }
    // --- it bites ---
    G.bite -= dt;
    if (me && G.bite <= 0 && Math.abs(me.y) < 1 && Math.hypot(me.x - G.x, me.z - G.z) < G.R + 0.45 && typeof knock === 'function' && local.ko <= 0) { G.bite = 4; noise(0.5, 0.6, 600); knock('THE GOO GOT YOU', 6); }
    // --- fire: it shrieks, shrinks and pops ---
    if (burning && G.mode === 'lab' && Math.min(...BURN.vents.map(V => Math.hypot(V.p.x - G.x, V.p.z - G.z))) < reach) {
      G.hp -= dt * 0.45;
      if (G.hp <= 0) { scene.remove(G.m); G.geo.dispose(); GOO.splice(gi, 1); noise(0.5, 0.5, 1500); tone('sawtooth', 900, 80, 0.6, 0.12); addMoney(25, 'goo destroyed'); continue; }
    }
    // --- shape: oily wobble, a reaching pseudopod, three waving tentacles, spikes when it is angry, flat on the floor ---
    const v = Math.hypot(G.vx, G.vz), ux = v > 0.01 ? G.vx / v : Math.cos(G.ph), uz = v > 0.01 ? G.vz / v : Math.sin(G.ph), st = Math.min(1.4, v * 1.6);
    for (const T of G.tent) T.a += (T.sp + Math.sin(t * 0.7 + G.seed) * 0.6) * dt;
    const R = G.R * G.grow * (0.35 + 0.65 * Math.max(0, G.hp)), pos = G.geo.attributes.position.array, b = G.base;
    const tx = G.tent.map(T => [Math.cos(T.a), Math.sin(T.a), T.len * (0.6 + 0.4 * Math.sin(t * 1.9 + T.a * 3))]);
    for (let i = 0; i < pos.length; i += 3) {
      const nx = b[i], ny = b[i + 1], nz = b[i + 2];
      let r = 1 + 0.14 * Math.sin(nx * 3.1 + t * 2.2 + G.seed) * Math.sin(ny * 4.3 + t * 1.7) + 0.09 * Math.sin(nz * 5.2 - t * 2.9 + G.seed) + 0.05 * Math.sin((nx + nz) * 9 + t * 4);
      // spikes (like iron filings near a magnet) when it is angry
      const sk = Math.sin(nx * 23 + G.seed) * Math.sin(ny * 19 + t * 0.5) * Math.sin(nz * 21 - G.seed); if (sk > 0.55) r += (sk - 0.55) * 2.2 * G.anger * (0.7 + 0.3 * Math.sin(t * 12 + nx * 5));
      // the pseudopod reaching where it is going
      const along = nx * ux + nz * uz; if (along > 0.3 && ny > -0.5) r += (along - 0.3) ** 1.5 * (1.2 + 1.2 * pulse) * (0.4 + st);
      // tentacles: thin, long, waving along the floor
      for (const [cx, cz, L] of tx) { const dd = nx * cx + nz * cz; if (dd > 0.86 && Math.abs(ny) < 0.35) r += (dd - 0.86) * 14 * L * (1 - Math.abs(ny) * 2); }
      let x = nx * r, y = ny * r * 0.55, z = nz * r;
      const a = x * ux + z * uz; x += ux * a * st * 0.5; z += uz * a * st * 0.5;   // stretch along the way it moves
      if (y < -0.3) y = -0.3 + (y + 0.3) * 0.1;   // spread flat on the floor
      pos[i] = x * R; pos[i + 1] = y * R; pos[i + 2] = z * R;
    }
    G.geo.attributes.position.needsUpdate = true; G.geo.computeVertexNormals();
    G.m.position.set(G.x, 0.3 * R + 0.01, G.z);
  }
  // after a burn, new goo seeps back into the lab (up to 3)
  if (false) { FAC.seep = (FAC.seep || 0) + dt; if (FAC.seep > 30 && GOO.filter(G => G.mode === 'lab').length < 3) { FAC.seep = 0; const G = spawnGoo(rand(-5, 5), rand(-5, 5)); G.grow = 0; } }
}
// ---------- blast shutters over the control room window ----------
function buildShutters() {
  const g = new THREE.Group(); scene.add(g);
  const box = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 0.25), M(0x3a3e44)); box.position.set(0, UP + 2.74, -7.27); g.add(box);
  const tex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#6b7077'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { c.fillStyle = '#4a4e54'; c.fillRect(0, y, w, 3); c.fillStyle = '#8a9097'; c.fillRect(0, y + 3, w, 2); } for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(40,30,20,' + rand(0.05, 0.25) + ')'; c.fillRect(rand(0, w), rand(0, h), rand(2, 20), rand(1, 4)); } });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(4, 2);
  FAC.shutter = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.7, 0.05), new THREE.MeshStandardMaterial({ map: tex, metalness: 0.6, roughness: 0.5 }));
  FAC.shutter.position.set(0, UP + 2.6 - 0.85, -7.21); FAC.shutter.scale.y = 0.001; g.add(FAC.shutter); FAC.shutK = 0;
  g.userData.keep = true;
}
// ---------- sprinkler heads in the lab ceiling and the water they spray ----------
function buildSprinklers() {
  FAC.drops = [];
  for (const x of [-4.2, 0, 4.2]) for (const z of [-4.2, 0, 4.2]) {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.08, 10), M(0xc0c4c8)); h.position.set(x, 7.86, z); scene.add(h);
    for (let i = 0; i < 14; i++) { const m = new THREE.SpriteMaterial({ map: HALO_TEX, color: 0xbfe0ff, transparent: true, opacity: 0, depthWrite: false }); const sp = new THREE.Sprite(m); sp.visible = false; sp.scale.set(0.12, 0.4, 1); scene.add(sp); FAC.drops.push({ sp, m, x, z, t: rand(0, 1), a: rand(0, 6.3), r: rand(0.2, 2.2) }); }
  }
  FAC.floodL = new THREE.SpotLight(0xf4f8ff, 0, 18, 1.3, 0.6, 1); FAC.floodL.position.set(0, 7.7, 0); FAC.floodL.target.position.set(0, 0, 0); FAC.floodL.castShadow = true; FAC.floodL.shadow.mapSize.set(512, 512); FAC.floodL.visible = false; scene.add(FAC.floodL); scene.add(FAC.floodL.target);
}
function animFacility(dt) {
  // the shift clock: one game minute a second, 08:00 to 17:00, then you get paid and the next shift starts
  FAC.clock += dt;
  if (FAC.clock >= 17 * 60) {   // the host ends the shift (the factory's quota: js/factory.js); everyone else waits for its clock
    if (!isHost()) FAC.clock = 17 * 60 - 0.01;
    else { FAC.clock = 8 * 60; FAC.shift++; factoryShiftEnd(); sendEv({ k: 'f_say', t: '🕗 SHIFT ' + FAC.shift + ' starts · quota ' + FX.quota + ' ' + THING }); }
  }
  // shutters slide down / up
  FAC.shutK += clamp((FAC.shut ? 1 : 0) - FAC.shutK, -dt * 0.6, dt * 0.6);
  if (FAC.shutter) { FAC.shutter.scale.y = Math.max(0.001, FAC.shutK); FAC.shutter.position.y = UP + 2.6 - 0.85 * FAC.shutK; }
  // sprinkler water
  if (FAC.spray > 0) FAC.spray -= dt;
  const on = FAC.spray > 0;
  for (const D of FAC.drops || []) {
    if (!on) { D.sp.visible = false; continue; }
    D.t += dt * 1.6; if (D.t > 1) { D.t -= 1; D.a = rand(0, 6.3); D.r = rand(0.2, 2.2); }
    D.sp.visible = true; D.sp.position.set(D.x + Math.cos(D.a) * D.r * D.t, 7.8 - D.t * 7.6, D.z + Math.sin(D.a) * D.r * D.t); D.m.opacity = 0.5 * Math.min(1, FAC.spray);
  }
  if (FAC.floodL) { FAC.floodL.visible = FAC.flood; FAC.floodL.intensity = FAC.flood ? 2.2 : 0; }
  for (const P of PHONES) { if (P.ring > 0) { P.ring -= dt; P.hs.rotation.z = Math.sin(performance.now() / 25) * 0.15 * Math.min(1, P.ring); } else P.hs.rotation.z = 0; }
  for (const I of CONSOLE.island) { const v = I.get(); I.lamp.color.setHex(v ? 0x33ff55 : 0x223322); if (I.kind === 'lever') I.part.rotation.x = v ? 0.7 : -0.7; else if (I.kind === 'switch') I.part.rotation.x = v ? -0.5 : 0.5; }
}
function setLights(on) { FAC.lights = on; toast(on ? '💡 Lights on' : '🌑 Lights off', 1.5); }
function setVents(on) {
  FAC.vents = on; toast(on ? '🌀 Ventilation running' : 'Ventilation off', 1.5);
  const a = audio(); if (!a) return;
  if (on && !FAC.hum) {   // a low, steady fan hum through the whole building
    const len = a.sampleRate * 3, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.03 * (Math.random() * 2 - 1)) / 1.03; d[i] = last * 3; }
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); src.buffer = buf; src.loop = true; f.type = 'lowpass'; f.frequency.value = 380; g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.exponentialRampToValueAtTime(0.18, a.currentTime + 1.5);
    src.connect(f).connect(g).connect(a.destination); src.start(); FAC.hum = { src, g };
  } else if (!on && FAC.hum) { const h = FAC.hum; FAC.hum = null; h.g.gain.setValueAtTime(h.g.gain.value, a.currentTime); h.g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 1.2); h.src.stop(a.currentTime + 1.3); }
}
// a computer on its own desk against a side wall; its screen shows the system and what E does
function pcDesk(wx, wz, ry, title, state, hint, act) {
  const g = new THREE.Group(); g.position.set(wx, UP, wz); g.rotation.y = ry; scene.add(g);
  const dark = M(0x1a1c1f), legM = M(0x3b3f45);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.75), M(0x2e3237)); top.position.set(0, 0.735, 0.4); g.add(top);
  for (const sx of [-1, 1]) { const side = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.71, 0.7), legM); side.position.set(sx * 0.67, 0.355, 0.4); g.add(side); }
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.45, 0.45), dark); tower.position.set(0.45, 0.23, 0.35); g.add(tower);
  const pl = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial({ color: 0x33ff55 })); pl.position.set(0.45, 0.4, 0.58); g.add(pl);
  const mon = new THREE.Group(); mon.position.set(0, 1.08, 0.22); g.add(mon);
  const fr = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.05), dark); mon.add(fr);
  const c = document.createElement('canvas'); c.width = 320; c.height = 200; const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.57, 0.36), new THREE.MeshBasicMaterial({ map: t })); sc.position.z = 0.026; mon.add(sc);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.04), dark); neck.position.set(0, 0.84, 0.2); g.add(neck);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.015, 0.16), dark); foot.position.set(0, 0.765, 0.2); g.add(foot);
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 0.15), dark); kb.position.set(-0.05, 0.77, 0.55); g.add(kb);
  const ms = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.1), dark); ms.position.set(0.3, 0.77, 0.55); g.add(ms);
  const chair = makeChair(0, 1.15); chair.rotation.y += Math.PI; g.add(chair);
  g.updateMatrixWorld(true);
  const p = sc.getWorldPosition(V3()), n = V3(Math.sin(ry), 0, Math.cos(ry));
  const b0 = V3(wx, 0, wz), b1 = b0.clone().addScaledVector(n, 0.8);
  block(Math.min(b0.x, b1.x) - (n.z ? 0.7 : 0), Math.max(b0.x, b1.x) + (n.z ? 0.7 : 0), Math.min(b0.z, b1.z) - (n.x ? 0.7 : 0), Math.max(b0.z, b1.z) + (n.x ? 0.7 : 0), UP + 0.76, { y0: UP });
  CONSOLE.pcs.push({ c, t, title, state });
  addControl(p, () => '🖥 ' + title + ' · ' + state() + '<br><span class="k">E</span> ' + hint(), act, 1.9);
}
// ---------- lab incineration: fire vents low on the lab walls, fired from a covered button in the control room ----------
const BURN = { count: 0, t: 0, cool: 0, vents: [], floor: [], tick: 0 }, BURN_LEN = 9;
const FLAME_MATS = [];
function buildIncinerator() {
  // the button: a hazard box on the outer side of the DOOR CONTROL console, with a flip cover
  const g = new THREE.Group(); g.position.set(-4.1, UP, -7.75); g.rotation.y = -Math.PI / 2; scene.add(g);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.12), M(0x2a2d33)); box.position.set(0, 0.72, 0.06); g.add(box);
  const stripes = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.55), new THREE.MeshLambertMaterial({ map: canvasTex(128, 140, (c, w, h) => { for (let i = -6; i < 10; i++) { c.fillStyle = i % 2 ? '#111' : '#f2c200'; c.beginPath(); c.moveTo(i * 16, 0); c.lineTo(i * 16 + 16, 0); c.lineTo(i * 16 + 16 + h, h); c.lineTo(i * 16 + h, h); c.fill(); } c.fillStyle = '#2a2d33'; c.fillRect(10, 10, w - 20, h - 20); }) }));
  stripes.position.set(0, 0.72, 0.121); g.add(stripes);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.11), new THREE.MeshBasicMaterial({ map: labelTex('🔥 INCINERATE LAB', '#b71c1c', '#fff', 512, 130, 'bold 54px Arial') })); lab.position.set(0, 0.92, 0.123); g.add(lab);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 20), new THREE.MeshStandardMaterial({ color: 0xff5a10, emissive: 0x401000, roughness: 0.35 })); btn.rotation.x = Math.PI / 2; btn.position.set(0, 0.66, 0.15); g.add(btn);
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.1), new THREE.MeshPhongMaterial({ color: 0xffd23f, transparent: true, opacity: 0.45 })); cover.position.set(0, 0.66, 0.18); g.add(cover);
  BURN.btn = btn; BURN.cover = cover;
  g.updateMatrixWorld(true);
  addControl(btn.getWorldPosition(V3()), () => BURN.count > 0 || BURN.t > 0 ? '🔥 Incineration running' : BURN.cool > 0 ? '🔥 Incinerator recharging (' + Math.ceil(BURN.cool) + 's)' : '🔥 INCINERATE LAB<br><span class="k">E</span> burn everything in the lab', startBurn, 1.7);
  // the fire vents: nine giant grates in the lab floor; when they fire, flame columns roar up and the fire spreads over the whole floor
  const frameM = new THREE.MeshStandardMaterial({ color: 0x4a4d52, metalness: 0.7, roughness: 0.5 });
  const grateM = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#0b0a09'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#5c5f63'; for (let i = 0; i <= 16; i++) { c.fillRect(i * 16 - 2, 0, 4, h); } for (let j = 0; j <= 4; j++) c.fillRect(0, j * 64 - 3, w, 6);
    for (let i = 0; i < 120; i++) { c.fillStyle = 'rgba(20,12,6,' + rand(0.1, 0.4) + ')'; c.fillRect(rand(0, w), rand(0, h), rand(4, 30), rand(2, 8)); }
  }), metalness: 0.6, roughness: 0.6 });
  const VS = 1.8;
  for (const gx of [-4.2, 0, 4.2]) for (const gz of [-4.2, 0, 4.2]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(VS + 0.2, 0.03, VS + 0.2), frameM); f.position.set(gx, 0.015, gz); scene.add(f);
    const gr = new THREE.Mesh(new THREE.PlaneGeometry(VS, VS), grateM); gr.rotation.x = -Math.PI / 2; gr.position.set(gx, 0.032, gz); scene.add(gr);
    const soot = new THREE.Mesh(new THREE.PlaneGeometry(VS * 2, VS * 2), new THREE.MeshBasicMaterial({ map: HALO_TEX, color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false })); soot.rotation.x = -Math.PI / 2; soot.position.set(gx, 0.012, gz); scene.add(soot);
    const glowP = new THREE.Mesh(new THREE.PlaneGeometry(VS - 0.1, VS - 0.1), new THREE.MeshBasicMaterial({ color: 0xff5010, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); glowP.rotation.x = -Math.PI / 2; glowP.position.set(gx, 0.02, gz); scene.add(glowP);
    const parts = [];
    for (let i = 0; i < 24; i++) { const m = new THREE.SpriteMaterial({ map: HALO_TEX, color: 0xff7a20, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); const sp = new THREE.Sprite(m); sp.visible = false; scene.add(sp); parts.push({ sp, m, age: i / 24, ox: rand(-0.7, 0.7), oz: rand(-0.7, 0.7) }); }
    BURN.vents.push({ p: V3(gx, 0, gz), parts, glowP });
  }
  // the floor fire: flames all over the lab that light up spreading out from the vents
  for (let i = 0; i < 140; i++) {
    const x = rand(-6.6, 6.6), z = rand(-6.6, 6.6), d = Math.min(...BURN.vents.map(V => Math.hypot(V.p.x - x, V.p.z - z)));
    const m = new THREE.SpriteMaterial({ map: HALO_TEX, color: 0xff6a18, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); const sp = new THREE.Sprite(m); sp.visible = false; scene.add(sp);
    BURN.floor.push({ sp, m, x, z, d, ph: rand(0, 6), sz: rand(1.0, 2.2) });
  }
  BURN.light = new THREE.SpotLight(0xff6a20, 0, 16, 1.25, 0.8, 1); BURN.light.position.set(0, 7.6, 0); BURN.light.target.position.set(0, 0, 0); BURN.light.castShadow = true; BURN.light.shadow.mapSize.set(512, 512); BURN.light.shadow.bias = -0.002; BURN.light.visible = false; scene.add(BURN.light); scene.add(BURN.light.target);
}
function startBurn() {
  if (BURN.count > 0 || BURN.t > 0 || BURN.cool > 0) { toast(BURN.cool > 0 ? 'Incinerator recharging (' + Math.ceil(BURN.cool) + 's)' : 'Already burning!', 1.5); return; }
  BURN.count = 5; BURN.tick = 0; addMoney(-50, 'incinerator fuel');
  sirenStart();   // same alarm as a lockdown; the lights stay on but flicker BURN.was = { contam: DOOR.contam.locked, dock: DOOR.dock.locked };
  DOOR.contam.locked = true; DOOR.dock.locked = true;
  say('Warning. Lab incineration in five seconds. Clear the lab.'); toast('🔥 LAB INCINERATION IN 5 · lab doors sealed', 3);
}
function animBurn(dt) {
  if (BURN.cool > 0) BURN.cool -= dt;
  if (FAC.cool > 0) FAC.cool -= dt;
  if (BURN.count > 0) {
    BURN.count -= dt; BURN.tick -= dt;
    if (BURN.tick <= 0) { BURN.tick = 1; tone('square', 880, 880, 0.18, 0.12); }
    if (BURN.count <= 0) { BURN.t = BURN_LEN; ensureShadows(); noise(BURN_LEN, 0.5, 500); noise(BURN_LEN, 0.25, 1800); noise(1.5, 0.6, 3000); tone('sawtooth', 70, 45, BURN_LEN, 0.1); }
  }
  const burning = BURN.t > 0;
  if (burning) { BURN.t -= dt; if (BURN.t <= 0) { BURN.cool = 25; if (!ALARM.on) sirenStop(); DOOR.contam.locked = BURN.was.contam; DOOR.dock.locked = BURN.was.dock; toast('🔥 Incineration complete · lab doors released', 2.5); } }
  if (BURN.btn) BURN.btn.material.emissive.setHex(BURN.count > 0 || burning ? (Math.sin(performance.now() / 400) > 0 ? 0xff4000 : 0x401000) : 0x401000);
  // flames: columns roaring up out of each floor vent, and fire spreading over the whole floor
  const el = BURN_LEN - BURN.t, k = burning ? Math.min(1, el * 2, BURN.t * 0.8) : 0, now = performance.now() / 1000;
  for (const V of BURN.vents) {
    V.glowP.material.opacity = k * (0.25 + 0.05 * Math.sin(now * 1.5 + V.p.x));
    for (const P of V.parts) {
      if (!k) { P.sp.visible = false; continue; }
      P.age += dt * 1.3; if (P.age > 1) { P.age -= 1; P.ox = rand(-0.7, 0.7); P.oz = rand(-0.7, 0.7); P.r = rand(0.8, 1.3); }
      const a = P.age; P.sp.visible = true;
      P.sp.position.set(V.p.x + P.ox * (1 - a * 0.5), 0.2 + a * 5.5 * k, V.p.z + P.oz * (1 - a * 0.5));
      const sc = (1.0 + a * 2.6) * (P.r || 1); P.sp.scale.set(sc, sc * 1.3, 1);
      P.m.color.setHex(a < 0.2 ? 0xffa040 : a < 0.55 ? 0xe04a10 : 0x701804); P.m.opacity = k * (a < 0.1 ? a * 10 : 1 - a) * 0.16;
    }
  }
  const reach = el * 4.5;   // how far the fire has spread from the vents
  for (const F of BURN.floor) {
    const on = k > 0 && F.d < reach; F.sp.visible = on; if (!on) continue;
    const fl = 0.5 + 0.5 * Math.sin(now * 2 + F.ph) * Math.sin(now * 1.3 + F.ph * 2);
    F.sp.position.set(F.x, 0.35 + fl * 0.5, F.z); const sc = F.sz * (0.8 + fl * 0.5) * Math.min(1, (reach - F.d) * 0.8); F.sp.scale.set(sc, sc * 1.4, 1);
    F.m.color.setHex(fl > 0.6 ? 0xff8a30 : 0xd03a08); F.m.opacity = k * (0.06 + fl * 0.07);
  }
  if (BURN.light) BURN.light.visible = k > 0;
  if (BURN.light) BURN.light.intensity = k * (3.2 + 0.4 * Math.sin(now * 2));
  if (burning && typeof local !== 'undefined' && inRoom('CONTAMINATION', local.pos.x, local.pos.z)) { if (!BURN.warned) { BURN.warned = 1; toast('🔥 YOU ARE IN THE FIRE · get out!', 2); } } else BURN.warned = 0;
}
// the camera wall on the north side of the control room: one screen per security camera, plus the CONTAINMENT STABILITY board
function buildMonitors() {
  const w0 = WALLS.length, wz = CTRL_N + 0.125, tx = -2.62, tz = wz + 0.45, top = UP + 0.76, n0 = scene.children.length;
  // the security desk against the north wall, with a riser shelf at the back for the second row
  const wood = M(0x3b3f45), dark = M(0x1a1c1f);
  const desk = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.05, 0.9), M(0x2e3237)); desk.position.set(tx, top - 0.025, tz); scene.add(desk);
  for (const sx of [-1, 1]) { const side = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.71, 0.86), wood); side.position.set(tx + sx * 1.5, UP + 0.355, tz); scene.add(side); }
  const modesty = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.5, 0.03), wood); modesty.position.set(tx, UP + 0.45, wz + 0.05); scene.add(modesty);
  const riser = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.3, 0.3), dark); riser.position.set(tx, top + 0.15, wz + 0.17); scene.add(riser);
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 0.15), dark); kb.position.set(tx - 0.3, top + 0.01, tz + 0.3); scene.add(kb);
  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.1), dark); mouse.position.set(tx + 0.05, top + 0.01, tz + 0.3); scene.add(mouse);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.1, 12), M(0xe8e4da)); mug.position.set(tx + 1.2, top + 0.05, tz + 0.25); scene.add(mug);
  const chair = makeChair(0, 0); chair.position.set(tx, UP, tz + 0.95); chair.rotation.y = Math.PI + rand(-0.3, 0.3); scene.add(chair);
  addControl(V3(tx, top + 0.35, tz - 0.1), () => '📹 CAMERAS<br><span class="k">E</span> look through the cameras', () => { CAMVIEW.on = true; CAMVIEW.i = 0; toast('📹 A / D: switch camera · E: leave', 2.5); }, 2.0, true);
  CONSOLE.secCtl = CONTROLS[CONTROLS.length - 1];
  CONSOLE.secWall = block(tx - 1.55, tx + 1.55, wz, tz + 0.45, top, { y0: UP }); CONSOLE.secWall.keep = true;
  SEC_FEEDS.slice(0, 10).forEach((F, i) => {
    const row = i < 5 ? 1 : 0, x = tx - 1.2 + (i % 5) * 0.6, y = row ? top + 0.3 + 0.22 : top + 0.22, z = row ? wz + 0.2 : wz + 0.55;
    F.cam = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 40); F.cam.position.copy(F.p); F.cam.lookAt(F.look); F.cam.updateMatrixWorld();
    F.rt = new THREE.WebGLRenderTarget(256, 144); F.rt.texture.encoding = THREE.sRGBEncoding;
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.x = -0.08; scene.add(g);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.06), dark); g.add(frame);
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.29), new THREE.MeshBasicMaterial({ map: F.rt.texture })); sc.position.z = 0.031; g.add(sc);
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.04), new THREE.MeshBasicMaterial({ map: labelTex('CAM ' + (i + 1) + ' · ' + F.name, '#000', '#5fd8ff', 512, 72, 'bold 34px monospace'), transparent: true })); tag.position.set(-0.09, -0.125, 0.033); g.add(tag);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.04), dark); neck.position.set(x, y - 0.21, z - 0.02); scene.add(neck);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.015, 0.15), dark); foot.position.set(x, y - 0.245, z - 0.02); scene.add(foot);
  });
  CONSOLE.secDesk = scene.children.slice(n0);
  // the CONTAINMENT STABILITY board on the wall above the desk
  const bc = document.createElement('canvas'); bc.width = 1024; bc.height = 256; const bt = new THREE.CanvasTexture(bc); bt.encoding = THREE.sRGBEncoding;
  const bf = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.82, 0.06), M(0x0d0e10)); bf.position.set(tx, UP + 2.3, wz + 0.03); scene.add(bf);
  const bs = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.76), new THREE.MeshBasicMaterial({ map: bt })); bs.position.set(tx, UP + 2.3, wz + 0.065); scene.add(bs);
  CONSOLE.board = { c: bc, t: bt };
  for (let i = w0; i < WALLS.length; i++) WALLS[i].keep = true;
}
let feedIdx = 0;
function renderFeeds() {   // two screens a frame, only while you are in the control room
  if (!SEC_FEEDS.length || typeof local === 'undefined' || !inRoom('CONTROL ROOM', local.pos.x, local.pos.z)) return;
  if (typeof PROPS !== 'undefined' && PROPS.camScreen) { const F = SEC_FEEDS[PROPS.cam]; if (F && F.rt) { renderer.setRenderTarget(F.rt); renderer.render(scene, F.cam); renderer.setRenderTarget(null); } return; }
  const n = Math.min(10, SEC_FEEDS.length);
  for (let k = 0; k < 2; k++) { const F = SEC_FEEDS[feedIdx % n]; feedIdx++; if (!F.rt) continue; renderer.setRenderTarget(F.rt); renderer.render(scene, F.cam); }
  renderer.setRenderTarget(null);
}
function drawStability(c, x, y, w, h, big) {   // the core temperature bar (0-800 C)
  const v = RX.temp, col = v < 550 ? '#5fd85a' : v < 650 ? '#ffd23f' : '#ff3a30';
  c.fillStyle = '#9fb3c0'; c.font = 'bold ' + (big ? 44 : 17) + 'px monospace'; c.fillText('CORE TEMP', x, y);
  c.fillStyle = col; c.font = 'bold ' + (big ? 64 : 20) + 'px monospace'; c.textAlign = 'right'; c.fillText(Math.round(v) + '°C', x + w, y + (big ? 10 : 0)); c.textAlign = 'left';
  const by = y + (big ? 40 : 10); c.fillStyle = '#1a2a33'; c.fillRect(x, by, w, h); c.fillStyle = col; c.fillRect(x, by, w * clamp(v / 800, 0, 1), h);
  c.fillStyle = '#ffd23f'; c.fillRect(x + w * 550 / 800 - 1, by, 2, h); c.fillStyle = '#ff3a30'; c.fillRect(x + w * 650 / 800 - 1, by, 3, h);
}
function makeDeskPhone() {
  const g = new THREE.Group(), dark = M(0x1b1c1f);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.24), dark); base.position.y = 0.03; g.add(base);
  const slope = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.13), M(0x2a2b2f)); slope.position.set(0, 0.07, 0.05); slope.rotation.x = 0.35; g.add(slope);
  const keys = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), new THREE.MeshLambertMaterial({ map: canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#2a2b2f'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8d8d8'; for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) c.fillRect(6 + k * 19, 4 + r * 15, 14, 11); }) }));
  keys.rotation.x = -Math.PI / 2 + 0.35; keys.position.set(0, 0.082, 0.05); g.add(keys);
  const hs = new THREE.Group(); hs.position.set(0, 0.075, -0.06); g.add(hs); g.userData.hs = hs;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.045), dark); grip.position.y = 0.02; hs.add(grip);
  for (const s of [-1, 1]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.035, 12), dark); cup.position.set(s * 0.095, 0.005, 0); hs.add(cup); }
  for (let i = 0; i < 9; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 4, 8), dark); r.position.set(-0.13 - i * 0.012, 0.03, -0.02 + Math.sin(i) * 0.005); r.rotation.y = Math.PI / 2; g.add(r); }   // coiled cord
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.008, 0.008), new THREE.MeshBasicMaterial({ color: 0xff3020 })); led.position.set(0.08, 0.065, 0.1); g.add(led);
  return g;
}
function makeChair(x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rand(-0.4, 0.4);
  const dark = M(0x18191b), seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.46), M(0x26292e)); seat.position.y = 0.48; g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.06), M(0x26292e)); back.position.set(0, 0.8, 0.22); back.rotation.x = -0.12; g.add(back);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8), M(0x777b80)); post.position.y = 0.26; g.add(post);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.025, 0.04), dark); leg.position.set(Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15); leg.rotation.y = -a; g.add(leg); const w = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), dark); w.position.set(Math.cos(a) * 0.29, 0.025, Math.sin(a) * 0.29); g.add(w); }
  return g;
}
// yellow emergency wall phones around the building
function buildPhones(tryWall, used) {
  const housing = M(0xe0b412), dark = M(0x1b1c1f);
  for (const name of ['CONTAMINATION', 'CONTROL ROOM']) {
    const r = REG.find(q => q[0] === name); if (!r) continue;
    const y = r[5] + 1.35;
    tryWall(r, y, [3, 2, 1, 0], (px, pz, nx, nz) => {
      if (used.some(([ux, uz]) => Math.hypot(ux - px, uz - pz) < 1.2) || DOORS.some(D => Math.hypot(D.home.x - px, D.home.z - pz) < 2.2)) return false;
      const g = new THREE.Group(); g.position.set(px + nx * 0.125, y, pz + nz * 0.125); g.rotation.y = Math.atan2(nx, nz); scene.add(g); used.push([px, pz]);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.1), housing); box.position.z = 0.05; g.add(box);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.14), housing); hood.position.set(0, 0.225, 0.07); g.add(hood);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.3), new THREE.MeshLambertMaterial({ map: canvasTex(80, 120, (c, w, h) => {
        c.fillStyle = '#e0b412'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; c.font = 'bold 11px Arial'; c.textAlign = 'center'; c.fillText('EMERGENCY', w / 2, 14); c.fillText('PHONE', w / 2, 26);
        c.fillStyle = '#2a2b2f'; c.fillRect(14, 36, 52, 70); c.fillStyle = '#d8d8d8'; for (let rr = 0; rr < 4; rr++) for (let k = 0; k < 3; k++) c.fillRect(19 + k * 16, 41 + rr * 16, 11, 11);
        for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(60,40,0,' + rand(0.05, 0.2) + ')'; c.fillRect(rand(0, w), rand(0, h), rand(1, 8), rand(1, 3)); }
      }) }));
      face.position.set(-0.01, -0.01, 0.101); g.add(face);
      const hs = new THREE.Group(); hs.position.set(0.17, 0, 0.07); g.add(hs);   // the handset on its hook at the side
      g.updateMatrixWorld(true); addPhone(name, (name === 'CONTAMINATION' ? 'Lab' : 'Control room') + ' wall phone', hs, g.localToWorld(V3(0, 0, 0.15)));
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.04), dark); hs.add(grip);
      for (const s of [-1, 1]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.027, 0.04, 12), dark); cup.rotation.x = Math.PI / 2; cup.position.set(0, s * 0.11, 0.02); hs.add(cup); }
      const cord = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.006, 4, 20, Math.PI), dark); cord.position.set(0.1, -0.17, 0.06); cord.rotation.z = Math.PI; g.add(cord);
    });
  }
}
function updateConsole(dt) {
  renderFeeds(); animBurn(dt); animFacility(dt); if (!BARE_MAP) animPlant(dt); else { animRods(dt); if (DRESSING) animCore(dt); animBench(dt); plantLite(dt); } animProps(dt);
  CONSOLE.t -= dt; if (CONSOLE.t > 0 || !CONSOLE.scr) return; CONSOLE.t = 0.25;
  if (CONSOLE.lockBtn) CONSOLE.lockBtn.material.emissive.setHex(DOORS.every(D => D.locked) ? 0xa01010 : 0x0a2a60);
  if (CONSOLE.board) { const b = CONSOLE.board.c.getContext('2d'); b.fillStyle = '#04121a'; b.fillRect(0, 0, 1024, 256); drawPlantBoard(b); CONSOLE.board.t.needsUpdate = true; }
  for (const L of CONSOLE.lamps) L.m.color.setHex(L.D.locked ? 0xff2020 : 0x33ff55);
  for (const { SW, get } of CONSOLE.switches) { const on = get(); SW.sw.rotation.x = on ? -0.5 : 0.5; SW.lamp.color.setHex(on ? 0x33ff55 : 0x223322); }
  for (const P of CONSOLE.pcs) {
    const x = P.c.getContext('2d'); x.fillStyle = '#04121a'; x.fillRect(0, 0, 320, 200); x.fillStyle = '#1d3557'; x.fillRect(0, 0, 320, 40);
    x.fillStyle = '#5fd8ff'; x.font = 'bold 24px monospace'; x.fillText(P.title, 12, 29);
    const st = P.state(); x.fillStyle = /OFF|JAM|HOT|TRIP|WAIT/.test(st) ? '#ff7a50' : '#5fd85a'; x.font = 'bold 40px monospace'; x.fillText(st, 12, 100);
    x.fillStyle = '#9fb3c0'; x.font = '16px monospace'; x.fillText('> press E', 12, 170); if (Math.sin(performance.now() / 300) > 0) x.fillRect(118, 158, 10, 16);
    P.t.needsUpdate = true;
  }
  CONSOLE.mush.material.emissive.setHex(ALARM.on && Math.sin(ALARM.t * 3) > 0 ? 0xff1000 : 0x600000);
  const c = CONSOLE.scr.c.getContext('2d'), blink = Math.sin(ALARM.t * 3) > 0;
  c.fillStyle = '#04121a'; c.fillRect(0, 0, 512, 256);
  c.fillStyle = '#5fd8ff'; c.font = 'bold 26px monospace'; c.fillText('PLANT STATUS', 16, 34);
  c.font = 'bold 38px monospace'; c.fillStyle = ALARM.on ? (blink ? '#ff3030' : '#661010') : '#5fd85a'; c.fillText(ALARM.on ? '!! LOCKDOWN !!' : 'NORMAL', 16, 84);
  c.font = 'bold 18px monospace';
  DOORS.forEach((D, i) => { c.fillStyle = '#9fb3c0'; c.fillText(D.name, 16 + (i % 2) * 250, 114 + (i >> 1) * 26); c.fillStyle = D.locked ? '#ff4040' : '#5fd85a'; c.fillText(D.locked ? 'LOCKED' : 'OPEN', 150 + (i % 2) * 250, 114 + (i >> 1) * 26); });
  drawStability(c, 16, 206, 480, 14, false);
  CONSOLE.scr.t.needsUpdate = true;
}
// the alarm: a power plant evacuation horn. Long, deep, buzzing blasts (BWAAAH ... BWAAAH) from a big electro-mechanical
// horn that spins up at the start of each blast and sags at the end, echoing through the concrete, in step with the strobes
const SIREN = { n: null }, STROBE_HZ = 0.5;
function sirenStart() {
  const a = audio(); if (!a || SIREN.n) return;
  const t = a.currentTime, out = a.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.16, t + 0.2); out.connect(a.destination);
  const freq = a.createConstantSource(); freq.offset.value = 260;   // drives every oscillator's pitch together
  const osc = (type, mult, detune, vol) => { const o = a.createOscillator(), m = a.createGain(), g = a.createGain(); o.type = type; o.frequency.value = 0; o.detune.value = detune; m.gain.value = mult; freq.connect(m).connect(o.frequency); g.gain.value = vol; o.connect(g); return [o, g]; };
  const parts = [osc('sawtooth', 1, 0, 0.5), osc('square', 1, 9, 0.35), osc('sawtooth', 0.5, -6, 0.45), osc('sawtooth', 2, 4, 0.15)];
  const mix = a.createGain(); parts.forEach(([, g]) => g.connect(mix));
  const shaper = a.createWaveShaper(), curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 3.5); } shaper.curve = curve; shaper.oversample = '2x';   // horn grit
  const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 140;
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.Q.value = 0.7;
  const pk = a.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 650; pk.gain.value = 7; pk.Q.value = 1.2;   // the honky horn throat
  const gate = a.createGain(); gate.gain.value = 0;
  const rattle = a.createGain(), rat = a.createOscillator(), ratG = a.createGain(); rattle.gain.value = 0.8; rat.type = 'square'; rat.frequency.value = 48; ratG.gain.value = 0.2; rat.connect(ratG).connect(rattle.gain); rat.start(t);   // the diaphragm's buzz
  mix.connect(rattle); rattle.connect(shaper); shaper.connect(hp).connect(pk).connect(lp).connect(gate);
  const dry = a.createGain(); dry.gain.value = 0.8; gate.connect(dry).connect(out);
  // a big echoey facility: a reverb made from decaying noise
  const len = Math.floor(a.sampleRate * 2.6), ir = a.createBuffer(2, len, a.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  const verb = a.createConvolver(); verb.buffer = ir; const wet = a.createGain(); wet.gain.value = 0.45; gate.connect(verb).connect(wet).connect(out);
  const srcs = [freq, ...parts.map(([o]) => o)]; srcs.forEach(o => o.start(t)); srcs.push(rat);
  SIREN.n = { out, srcs, freq: freq.offset, gate: gate.gain, next: t + 0.05 };
  sirenTick();
}
function sirenTick() {   // keep the next few blasts scheduled just ahead of time
  const a = audio(), n = SIREN.n; if (!a || !n) return;
  const P = 1 / STROBE_HZ;
  if (n.next < a.currentTime) n.next = a.currentTime + 0.02;   // fell behind (tab in the background): pick up from now
  while (n.next < a.currentTime + 0.4) {
    const t = n.next;
    n.freq.setValueAtTime(120, t); n.freq.exponentialRampToValueAtTime(196, t + 0.3); n.freq.linearRampToValueAtTime(204, t + P * 0.66); n.freq.exponentialRampToValueAtTime(160, t + P * 0.76);   // spin up, hold, sag
    n.gate.setValueAtTime(0, t); n.gate.linearRampToValueAtTime(1, t + 0.12); n.gate.setValueAtTime(1, t + P * 0.66); n.gate.linearRampToValueAtTime(0, t + P * 0.76);
    n.next += P;
  }
}
function sirenStop() {
  const a = audio(), n = SIREN.n; if (!a || !n) return; SIREN.n = null;
  n.out.gain.cancelScheduledValues(a.currentTime); n.out.gain.setValueAtTime(Math.max(0.0001, n.out.gain.value), a.currentTime); n.out.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 1.2);
  for (const o of n.srcs) o.stop(a.currentTime + 1.3);
}
function setAlarm(on) {
  if (on === ALARM.on) return;
  ALARM.on = on; ALARM.t = 0;
  // lockdown: the main lights stutter and go out and the red beacons spin; the doors stay unlocked
  const burning = BURN.count > 0 || BURN.t > 0;
  if (on) sirenStart(); else if (!burning) sirenStop();
  if (!on && window.speechSynthesis) speechSynthesis.cancel();
}
// real red light from the 3 beacons nearest you: spotlights that sweep with the beams and cast shadows, so walls stop them
const BEACON_SPOTS = [];
let shadowsSet = false;
function ensureShadows() {   // once: walls and big things cast shadows, everything receives them
  if (shadowsSet) return; shadowsSet = true;
    const bx = new THREE.Box3(), sz = V3();
    scene.traverse(o => { if (!o.isMesh || o.userData.noShadow || (o.material && o.material.transparent) || o.material === kickMat || o.material === wallAngleMat) return;   // trim sits half inside the walls: it would only ever be in their shadow
    o.receiveShadow = true; bx.setFromObject(o).getSize(sz); o.castShadow = Math.max(sz.x, sz.y, sz.z) > 0.9; });   // only big things (walls, doors) cast
}
let hemi = null, hemiC = null, shadowsReady = false;
function alarmLights(dt) {
  if (!hemi) { hemi = scene.children.find(o => o.isHemisphereLight); hemiC = hemi && hemi.color.clone(); }
  if (hemi) hemi.intensity = HEMI * (FAC.lights && !LIGHTS_OUT && Object.keys(FAC.off).length < REG.length ? 1 : 0.35);
  if (hemi) { const k = (ALARM.on || BURN.count > 0 || BURN.t > 0) ? 0.12 : 0; hemi.color.copy(hemiC).lerp(new THREE.Color(0xff3020), k); }
  if (!(ALARM.on || BURN.count > 0 || BURN.t > 0 || FAC.beaconTest)) { for (const S of BEACON_SPOTS) S.visible = false; return; }
  if (!shadowsReady) {   // first alarm: the beacon spotlights
    shadowsReady = true;   // no shadows from the beacons: they only made black patches on trim and in doorways
    for (let i = 0; i < 6; i++) {
      const S = new THREE.SpotLight(0xff1a08, 2.6, 4.5, 0.62, 1.0, 2); S.castShadow = false; S.shadow.mapSize.set(512, 512); S.shadow.bias = -0.002; S.shadow.camera.near = 0.15; S.shadow.camera.far = 16;
      scene.add(S); scene.add(S.target); BEACON_SPOTS.push(S);
    }
  }
  const me = local.pos, near = RED_BEACONS.slice().sort((a, b) => a.c.distanceToSquared(me) - b.c.distanceToSquared(me)).slice(0, 3);
  BEACON_SPOTS.forEach((S, i) => {
    const B = near[i >> 1]; S.visible = !!B; if (!B) return;
    const d = V3((i & 1 ? -1 : 1) * Math.cos(BEAM_TILT), Math.sin(BEAM_TILT), 0).applyQuaternion(B.spin.getWorldQuaternion(new THREE.Quaternion()));
    S.position.copy(B.c).addScaledVector(d, 0.07); S.target.position.copy(B.c).addScaledVector(d, 4);
  });
}
function animAlarm(dt) {
  ALARM.t += dt;
  const act = ALARM.on || BURN.count > 0 || BURN.t > 0 || FAC.beaconTest;
  // no flashing: the beacons just glow a steady red and turn
  BEACON_DOME.emissiveIntensity = act ? 0.8 : 0.08;
  HALO_MAT.color.setHex(0xff1a08); for (const S of BEACON_SPOTS) S.color.setHex(0xff1a08);
  HALO_MAT.opacity = act ? 0.18 : 0;
  for (const B of RED_BEACONS) { B.beam.opacity = act ? 0.12 : 0; if (act) B.spin.rotation.y = B.ph + ALARM.t * B.sp; }
  alarmLights(dt); updateConsole(dt);
  sirenTick();
}
// ---------- the coolant room and the nuclear waste store: their own kit, so you can tell what they are at a glance ----------
if (DRESSING) {
  const n0 = scene.children.length, std = (c, o = {}) => new THREE.MeshPhongMaterial(Object.assign({ color: c, shininess: 30, specular: 0x222222 }, o));
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); scene.add(m); return m; };
  const trefoil = (c, cx, cy, r, bg, fg) => {   // the radiation sign
    c.fillStyle = bg; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill(); c.fillStyle = fg;
    for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / 3; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, r * 0.85, a - 0.52, a + 0.52); c.closePath(); c.fill(); }
    c.fillStyle = bg; c.beginPath(); c.arc(cx, cy, r * 0.22, 0, 7); c.fill(); c.fillStyle = fg; c.beginPath(); c.arc(cx, cy, r * 0.15, 0, 7); c.fill();
  };
  // --- COOLANT ROOM: two big coolant tanks, a pump, a heat exchanger, filters, the boric acid tank, a gauge board ---
  const C = R['COOLANT ROOM'], pipeMat = std(0x2c5f93), steel = std(0x8e979e, { shininess: 60 }), dark = std(0x2a2d30), yel = std(0xe0b21a);
  const czc = (C.z0 + C.z1) / 2, TZ = [C.z0 + 1.6, C.z1 - 1.6], tx = C.x0 + 1.6;
  levelSign(C.x1 - 1.8, 2.6, C.z0 + 0.14, 0, '', 'COOLANT', 2.6);   // north wall, above the heat exchanger
  const pipe = (x0, y0, z0, x1, y1, z1, r = 0.14) => { const a = V3(x0, y0, z0), b = V3(x1, y1, z1), L = a.distanceTo(b), m = add(new THREE.CylinderGeometry(r, r, L, 14), pipeMat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.quaternion.setFromUnitVectors(V3(0, 1, 0), b.clone().sub(a).normalize()); return m; };
  for (const tz of TZ) {
    add(new THREE.CylinderGeometry(1.15, 1.15, 3.0, 28), steel, tx, 1.75, tz);
    add(new THREE.SphereGeometry(1.15, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), steel, tx, 3.25, tz);
    add(new THREE.CylinderGeometry(1.22, 1.22, 0.25, 28), dark, tx, 0.125, tz);   // plinth
    for (const by of [1.0, 2.5]) add(new THREE.CylinderGeometry(1.17, 1.17, 0.08, 28), pipeMat, tx, by, tz);   // painted bands
    add(new THREE.BoxGeometry(0.06, 1.8, 0.12), std(0x1a2a3a, { emissive: 0x0a3a6a }), tx + 1.16, 1.9, tz);   // sight glass
    block(tx - 1.2, tx + 1.2, tz - 1.2, tz + 1.2, 3.6);
    pipe(tx, 3.4, tz, tx, 4.35, tz, 0.14);
  }
  const px = C.x0 + 4.2;   // the pump between the tanks
  add(new THREE.BoxGeometry(1.4, 0.9, 1.0), std(0x3a6b48), px, 0.55, czc); add(new THREE.BoxGeometry(1.6, 0.1, 1.2), dark, px, 0.05, czc);
  add(new THREE.CylinderGeometry(0.38, 0.38, 0.9, 20), std(0x3a6b48), px - 1.0, 0.6, czc).rotation.z = Math.PI / 2;   // the motor
  block(px - 1.5, px + 0.75, czc - 0.6, czc + 0.6, 1.1);
  pipe(tx, 4.35, TZ[0], tx, 4.35, TZ[1], 0.16); pipe(tx, 4.35, czc, px, 4.35, czc, 0.16); pipe(px, 4.35, czc, px, 1.0, czc, 0.12);   // header down into the pump
  for (const wz of [C.z0 + 0.35, C.z1 - 0.35]) { pipe(C.x0 + 0.3, 3.9, wz, C.x1 - 0.3, 3.9, wz, 0.11); pipe(C.x0 + 0.3, 3.55, wz, C.x1 - 0.3, 3.55, wz, 0.08); }   // runs along both walls
  for (const wz of [C.z0 + 0.35, C.z1 - 0.35]) for (let k = 0; k < 4; k++) { const x = C.x0 + 1 + k * 2; add(new THREE.BoxGeometry(0.06, 0.6, 0.12), dark, x, 4.1, wz); add(new THREE.BoxGeometry(0.08, 0.08, 0.3), yel, x, 3.72, wz); }   // brackets and valves
  const grate = add(new THREE.PlaneGeometry(1.0, 1.0), std(0x1c1e20), px + 1.6, 0.006, czc + 1.5); grate.rotation.x = -Math.PI / 2;   // floor drain
  { const hx = C.x1 - 1.75, hzz = C.z0 + 1.1, green = std(0x4d6b55);   // a heat exchanger on saddles along the north wall
    add(new THREE.CylinderGeometry(0.55, 0.55, 1.8, 24), green, hx, 0.95, hzz).rotation.z = Math.PI / 2;
    for (const e of [-1, 1]) { const d = add(new THREE.SphereGeometry(0.55, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), green, hx + e * 0.9, 0.95, hzz); d.rotation.z = -e * Math.PI / 2; add(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 24), dark, hx + e * 0.9, 0.95, hzz).rotation.z = Math.PI / 2; }
    for (const e of [-0.55, 0.55]) { add(new THREE.BoxGeometry(0.15, 0.5, 1.0), dark, hx + e, 0.25, hzz); pipe(hx + e, 1.45, hzz, hx + e, 3.55, hzz, 0.09); }
    block(hx - 1.45, hx + 1.45, hzz - 0.6, hzz + 0.6, 1.5); }
  for (const fz of [C.z0 + 2.55, C.z0 + 3.15, C.z0 + 3.75]) { const fx = C.x1 - 0.55; add(new THREE.CylinderGeometry(0.22, 0.22, 1.4, 16), std(0x9aa6ad), fx, 0.8, fz); add(new THREE.SphereGeometry(0.22, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), std(0x9aa6ad), fx, 1.5, fz); pipe(fx, 1.7, fz, fx, 3.9, fz, 0.04); }   // water filters along the east wall
  block(C.x1 - 0.85, C.x1 - 0.15, C.z0 + 2.25, C.z0 + 4.05, 1.8);
  { const bx = C.x0 + 0.7, bz = czc;   // the boric acid tank, tucked between the two big tanks, for poisoning the reactor in an emergency
    add(new THREE.CylinderGeometry(0.5, 0.5, 1.7, 22), std(0xe6e3da, { shininess: 15 }), bx, 0.85, bz);
    const lab = canvasTex(256, 96, (c, w, h) => { c.fillStyle = '#f4f1e8'; c.fillRect(0, 0, w, h); c.fillStyle = '#b01e14'; c.fillRect(0, 0, w, 22); c.fillStyle = '#111'; c.font = 'bold 30px Arial'; c.textAlign = 'center'; c.fillText('BORIC ACID', w / 2, 62); c.font = '16px Arial'; c.fillText('EMERGENCY BORATION', w / 2, 86); });
    const lb = add(new THREE.PlaneGeometry(0.7, 0.26), new THREE.MeshLambertMaterial({ map: lab }), bx + 0.505, 1.1, bz); lb.rotation.y = Math.PI / 2;
    block(bx - 0.55, bx + 0.55, bz - 0.55, bz + 0.55, 1.7); }
  { const gt = canvasTex(256, 192, (c, w, h) => {   // a gauge board on the wall beside the door
      c.fillStyle = '#34413b'; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 3; k++) { const cx = 46 + k * 82, cy = 62; c.fillStyle = '#ece6cc'; c.beginPath(); c.arc(cx, cy, 34, 0, 7); c.fill(); c.strokeStyle = '#111'; c.lineWidth = 2; c.stroke();
        c.fillStyle = '#b01e14'; c.beginPath(); c.arc(cx, cy, 34, -0.6, -0.1); c.lineTo(cx, cy); c.fill(); c.strokeStyle = '#111'; c.lineWidth = 3; c.beginPath(); c.moveTo(cx, cy); const a = Math.PI * (1.0 + 0.3 * k + 0.2); c.lineTo(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28); c.stroke(); }
      c.fillStyle = '#ddd'; c.font = 'bold 14px monospace'; c.textAlign = 'center'; ['PRESS', 'FLOW', 'TEMP'].forEach((t, k) => c.fillText(t, 46 + k * 82, 118));
      ['#3aff6a', '#3aff6a', '#ffb02a', '#3aff6a', '#ff3a2a'].forEach((col, k) => { c.fillStyle = col; c.beginPath(); c.arc(40 + k * 44, 156, 11, 0, 7); c.fill(); });
    });
    const wx = C.x1 - 0.12;
    add(new THREE.BoxGeometry(0.12, 0.75, 1.0), std(0x34413b), wx - 0.06, 1.55, C.z0 + 1.35);
    const face = add(new THREE.PlaneGeometry(1.0, 0.75), new THREE.MeshPhongMaterial({ map: gt, emissive: 0xffffff, emissiveMap: gt, emissiveIntensity: 0.3 }), wx - 0.125, 1.55, C.z0 + 1.35); face.rotation.y = -Math.PI / 2;
  }
  // --- WASTE STORAGE: yellow drums with the radiation sign on pallets, inside hazard stripes, and the disposal shaft in the far corner ---
  const Wr = R['WASTE STORAGE'], yelMat = std(0xe0b21a);
  levelSign(Wr.x0 + 0.14, 2.5, Wr.z0 + 2.9, Math.PI / 2, '', 'NUCLEAR WASTE', 3.4);
  const drumTex = canvasTex(256, 128, (c, w, h) => {
    c.fillStyle = '#d9a514'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) { c.fillStyle = 'rgba(60,40,10,' + rand(0.03, 0.12) + ')'; c.fillRect(rand(0, w), rand(0, h), rand(1, 3), rand(1, 3)); }   // worn paint
    c.fillStyle = 'rgba(70,45,15,0.35)'; c.fillRect(0, h * 0.18, w, 4); c.fillRect(0, h * 0.82, w, 4);   // the ribs
    for (const cx of [w * 0.25, w * 0.75]) trefoil(c, cx, h / 2, h * 0.26, '#e8b81c', '#161616');
  });
  const drumMat = new THREE.MeshPhongMaterial({ map: drumTex, shininess: 20 }), lidMat = std(0x8c6a12), palMat = std(0x6b5236, { shininess: 4 });
  const drum = (x, z, y = 0) => { const d = add(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 22), [drumMat, lidMat, lidMat], x, y + 0.44, z); d.rotation.y = rand(0, 6.28); };
  const pallet = (x, z) => { add(new THREE.BoxGeometry(1.2, 0.14, 1.2), palMat, x, 0.07, z); block(x - 0.6, x + 0.6, z - 0.6, z + 0.6, 1.05); };
  for (const [x, z] of [[Wr.x0 + 1.0, Wr.z0 + 1.25], [Wr.x0 + 1.0, Wr.z0 + 2.65], [Wr.x0 + 1.0, Wr.z0 + 4.05], [Wr.x0 + 3.5, Wr.z1 - 1.0], [Wr.x0 + 4.9, Wr.z1 - 1.0]]) {
    pallet(x, z); for (const [dx, dz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) if (Math.random() < 0.9) drum(x + dx, z + dz, 0.14);
  }
  drum(Wr.x1 - 0.7, Wr.z0 + 2.75); block(Wr.x1 - 1.0, Wr.x1 - 0.4, Wr.z0 + 2.45, Wr.z0 + 3.05, 0.9);   // one left out on its own
  const tip = add(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 22), [drumMat, lidMat, lidMat], Wr.x1 - 1.2, 0.29, Wr.z0 + 4.4); tip.rotation.z = Math.PI / 2; tip.rotation.y = 0.6;   // one knocked over
  const hz = canvasTex(256, 32, (c, w, h) => { for (let i = -2; i < 18; i++) { c.fillStyle = i % 2 ? '#161616' : '#e6b417'; c.beginPath(); c.moveTo(i * 16, 0); c.lineTo(i * 16 + 16, 0); c.lineTo(i * 16, h); c.lineTo(i * 16 - 16, h); c.fill(); } });
  hz.wrapS = THREE.RepeatWrapping;
  const stripe = (x0, x1, z0, z1) => { const t = hz.clone(); t.needsUpdate = true; const L = Math.max(x1 - x0, z1 - z0); t.repeat.set(L / 1.2, 1); const m = add(new THREE.PlaneGeometry(L, 0.12), new THREE.MeshLambertMaterial({ map: t }), (x0 + x1) / 2, 0.006, (z0 + z1) / 2); m.rotation.x = -Math.PI / 2; if (z1 - z0 > x1 - x0) m.rotation.z = Math.PI / 2; };
  stripe(Wr.x0 + 1.85, Wr.x0 + 1.85, Wr.z0 + 0.5, Wr.z0 + 4.8); stripe(Wr.x0 + 2.8, Wr.x0 + 5.6, Wr.z1 - 1.85, Wr.z1 - 1.85);
  // the disposal shaft: a square hole in the floor in the far corner where spent fuel and waste go, deep and dark
  { const [hx0, hx1, hz0, hz1] = FLOOR_HOLES['WASTE STORAGE'], hcx = (hx0 + hx1) / 2, hcz = (hz0 + hz1) / 2, hw = hx1 - hx0, hd = hz1 - hz0, deep = 3.6;
    const shaft = std(0x141516, { shininess: 4, side: THREE.DoubleSide }), rail = yelMat;
    add(new THREE.BoxGeometry(0.04, deep, hd), shaft, hx0, -deep / 2, hcz); add(new THREE.BoxGeometry(0.04, deep, hd), shaft, hx1, -deep / 2, hcz);
    add(new THREE.BoxGeometry(hw, deep, 0.04), shaft, hcx, -deep / 2, hz0); add(new THREE.BoxGeometry(hw, deep, 0.04), shaft, hcx, -deep / 2, hz1);
    for (let k = 1; k < 6; k++) { const y = -k * 0.6; for (const [w, d, x, z] of [[0.04, hd, hx0 + 0.03, hcz], [0.04, hd, hx1 - 0.03, hcz], [hw, 0.04, hcx, hz0 + 0.03], [hw, 0.04, hcx, hz1 - 0.03]]) add(new THREE.BoxGeometry(w, 0.05, d), std(0x0c0d0e), x, y, z); }   // rings down the shaft
    const water = add(new THREE.PlaneGeometry(hw, hd), new THREE.MeshBasicMaterial({ color: 0x000000 }), hcx, -deep + 0.2, hcz); water.rotation.x = -Math.PI / 2;   // pitch black at the bottom
    const rimT = hz.clone(); rimT.needsUpdate = true; rimT.repeat.set(2, 1); const rimM = new THREE.MeshLambertMaterial({ map: rimT });
    for (const [w, d, x, z] of [[hw + 0.4, 0.2, hcx, hz0 - 0.1], [hw + 0.4, 0.2, hcx, hz1 + 0.1], [0.2, hd, hx0 - 0.1, hcz], [0.2, hd, hx1 + 0.1, hcz]]) add(new THREE.BoxGeometry(w, 0.04, d), rimM, x, 0.02, z);
    // a yellow railing round it, open on the side facing into the room (a chain across it) so you can feed it
    const post = (x, z) => add(new THREE.CylinderGeometry(0.03, 0.03, 1.05, 8), rail, x, 0.525, z);
    const bar = (x0, z0, x1, z1, y) => { const L = Math.hypot(x1 - x0, z1 - z0), m = add(new THREE.CylinderGeometry(0.025, 0.025, L, 8), rail, (x0 + x1) / 2, y, (z0 + z1) / 2); m.rotation.z = Math.PI / 2; m.rotation.y = -Math.atan2(z1 - z0, x1 - x0); };
    const ex0 = hx0 - 0.25, ex1 = hx1 + 0.25, ez0 = hz0 - 0.25, ez1 = hz1 + 0.25;
    for (const [x, z] of [[ex0, ez0], [ex1, ez0], [ex1, ez1], [ex0, ez1], [hcx, ez0], [ex0, hcz]]) post(x, z);
    for (const y of [0.55, 1.05]) { bar(ex0, ez0, ex1, ez0, y); bar(ex0, ez0, ex0, ez1, y); bar(ex0, ez1, ex1, ez1, y); }
    const chain = add(new THREE.TorusGeometry((ez1 - ez0) / 2, 0.012, 4, 24, Math.PI), std(0x222222), ex1, 1.0, hcz); chain.rotation.y = Math.PI / 2; chain.rotation.z = Math.PI;
    block(ex0, ex1, ez0, ez1, 1.1);
    // an overhead hoist, its hook hanging over the shaft for lowering things in
    add(new THREE.BoxGeometry(Wr.x1 - Wr.x0 - 2.0, 0.14, 0.18), std(0xd9a514), (Wr.x0 + Wr.x1) / 2, Wr.top - 0.12, hcz);
    add(new THREE.BoxGeometry(0.4, 0.22, 0.3), std(0x2a2d30), hcx, Wr.top - 0.32, hcz);
    add(new THREE.CylinderGeometry(0.018, 0.018, 1.3, 6), std(0x777777), hcx, Wr.top - 1.08, hcz);
    const hook = add(new THREE.TorusGeometry(0.09, 0.025, 6, 14, Math.PI * 1.5), std(0x999999), hcx, Wr.top - 1.8, hcz); hook.rotation.y = Math.PI / 2;
    levelSign(hcx + 1.4, 2.3, Wr.z1 - 0.14, Math.PI, '', 'SPENT FUEL', 2.6);
  }
  // radiation signs either side of the waste store door
  const rs = canvasTex(256, 320, (c, w, h) => { c.fillStyle = '#e8b81c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#161616'; c.lineWidth = 10; c.strokeRect(8, 8, w - 16, h - 16); trefoil(c, w / 2, 120, 80, '#e8b81c', '#161616'); c.fillStyle = '#161616'; c.font = 'bold 34px Arial'; c.textAlign = 'center'; c.fillText('CAUTION', w / 2, 248); c.font = 'bold 22px Arial'; c.fillText('RADIOACTIVE', w / 2, 282); });
  for (const [z, ry] of [[Wr.z0 - 0.135, Math.PI], [Wr.z0 + 0.135, 0]]) { const m = add(new THREE.PlaneGeometry(0.5, 0.625), new THREE.MeshLambertMaterial({ map: rs }), -14.9, 1.7, z); m.rotation.y = ry; }
  for (let i = n0; i < scene.children.length; i++) Object.assign(scene.children[i].userData, { bare: true, keep: true });
}
// ---------- the reactor hall (the big room): one big grey pipe ----------
if (BARE_MAP && DRESSING) {
  const n0 = scene.children.length, mat = (c, o = {}) => new THREE.MeshPhongMaterial(Object.assign({ color: c, shininess: 40, specular: 0x333333 }, o));
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); scene.add(o); return o; };
  const clad = mat(0xb4babf, { shininess: 70 }), band = mat(0x6d7378), dark = mat(0x262a2e), red = mat(0xb0281e), blue = mat(0x2c5f93), conc = mat(0x7a7c78, { shininess: 4 });
  // just one medium grey pipe, straight from the floor up into the ceiling, beside the west wall
  { const px = -6.88 + 0.5, pz = -4.6, r = 0.3, grey = mat(0x8f9499, { shininess: 40 }), trim = mat(0x5e6368, { shininess: 50 }), bolt = mat(0x3a3d40);
    add(new THREE.CylinderGeometry(r, r, 7.9, 32), grey, px, 3.95, pz);
    add(new THREE.CylinderGeometry(r + 0.14, r + 0.18, 0.18, 32), trim, px, 0.09, pz);         // a base collar on the floor
    add(new THREE.CylinderGeometry(r + 0.18, r + 0.18, 0.03, 32), bolt, px, 0.015, pz);        // and its plate
    add(new THREE.CylinderGeometry(r + 0.14, r + 0.14, 0.14, 32), trim, px, 7.9 - 0.07, pz);   // a collar where it meets the ceiling
    for (const fy of [1.3, 3.1, 4.9, 6.6]) {   // bolted flanges along it
      add(new THREE.CylinderGeometry(r + 0.08, r + 0.08, 0.1, 32), trim, px, fy, pz);
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; for (const dy of [-0.065, 0.065]) add(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 6), bolt, px + Math.cos(a) * (r + 0.045), fy + dy, pz + Math.sin(a) * (r + 0.045)); }
    }
    for (const by of [2.2, 5.75]) add(new THREE.BoxGeometry(0.42, 0.06, 0.1), trim, -6.88 + 0.21, by, pz);   // wall brackets holding it
    block(px - r - 0.18, px + r + 0.18, pz - r - 0.18, pz + r + 0.18, 7.9); }
  for (let i = n0; i < scene.children.length; i++) Object.assign(scene.children[i].userData, { bare: true, keep: true });
}
// ---------- the control console: a hand-built benchboard in the middle of the control room, facing the window. A beige steel
// body (one extruded profile: kick, front, writing ledge, sloped desk, tilted upper board, top cap), five sections of real 3D
// switches, lit push buttons, knobs and gauges, an annunciator strip, and a screen that shows which core holes have rods ----------
const BENCH = { needles: [], tiles: null, scr: null, t: 0, x0: -3.3, x1: 3.3, zb: -8.7 };
if (BARE_MAP && DRESSING) {
  const n0 = scene.children.length, { x0, x1, zb } = BENCH, W = x1 - x0, Y = UP;
  const ph = (c, o = {}) => new THREE.MeshPhongMaterial(Object.assign({ color: c, shininess: 35, specular: 0x2a2a2a }, o));
  const body = ph(0xb7b19f), inset = ph(0x3b4145, { shininess: 20 }), trimM = ph(0x2b2e31), chrome = ph(0xd0d4d8, { shininess: 90, specular: 0x888888 }), white = ph(0xf2f0e8);
  const add = (geo, m, x, y, z, par = scene) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); par.add(o); return o; };
  // the body: one profile (u = distance out from the back, v = height) swept across the whole width
  const prof = [[0, 0], [0.92, 0], [0.92, 0.07], [0.88, 0.07], [0.88, 0.7], [1.2, 0.7], [1.2, 0.78], [0.95, 0.8], [0.45, 0.98], [0.25, 1.45], [0, 1.45]];
  const sh = new THREE.Shape(prof.map(([u, v]) => new THREE.Vector2(u, v)));
  const bod = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false }), body); bod.rotation.y = Math.PI / 2; bod.position.set(x0, Y, zb); scene.add(bod);
  for (const ex of [x0 - 0.03, x1]) { const cap = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }), trimM); cap.rotation.y = Math.PI / 2; cap.position.set(ex, Y, zb); scene.add(cap); }
  add(new THREE.BoxGeometry(W + 0.06, 0.03, 0.34), trimM, 0, Y + 1.465, zb - 0.15);   // top cap
  add(new THREE.BoxGeometry(W + 0.06, 0.025, 0.32), trimM, 0, Y + 0.79, zb - 1.06);   // ledge top: dark rubber
  // a face on a slope: a group whose +y is the face normal, +z up the slope, centred on the face
  const face = (ua, va, ub, vb) => { const g = new THREE.Group(), a = Math.atan2(vb - va, ua - ub); g.position.set(0, Y + (va + vb) / 2 + 0.002, zb - (ua + ub) / 2); g.rotation.x = -a; scene.add(g); return [g, Math.hypot(vb - va, ua - ub)]; };
  const [desk, dl] = face(0.95, 0.8, 0.45, 0.98), [board, bl] = face(0.45, 0.98, 0.25, 1.45);
  const SECT = ['REACTOR', 'COOLANT', 'TURBINE', 'POWER', 'DOORS'], SW = W / SECT.length, LAMP = [0xff3020, 0x30ff60, 0xffa020, 0xffffff, 0x3a9cff];
  const lampMat = (c, on) => new THREE.MeshPhongMaterial({ color: on ? c : 0x2a2a2a, emissive: on ? c : 0x000000, emissiveIntensity: on ? 0.9 : 0, shininess: 60 });
  const gaugeFace = canvasTex(256, 256, c => {
    c.fillStyle = '#efe9d2'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#111'; c.fillStyle = '#111';
    for (let t = 0; t <= 20; t++) { const an = Math.PI * (0.75 + t * 0.075), r0 = t % 5 ? 96 : 84; c.lineWidth = t % 5 ? 3 : 6; c.beginPath(); c.moveTo(128 + Math.cos(an) * r0, 128 + Math.sin(an) * r0); c.lineTo(128 + Math.cos(an) * 110, 128 + Math.sin(an) * 110); c.stroke(); }
    c.strokeStyle = '#c0281c'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 104, Math.PI * 2.0, Math.PI * 2.25); c.stroke();
    c.font = 'bold 22px Arial'; c.textAlign = 'center'; c.fillText('x100', 128, 190);
  });
  SECT.forEach((label, si) => {
    const cx = x0 + SW * (si + 0.5);
    // --- the desk: an inset plate, a row of lit push buttons, toggles, and knobs ---
    add(new THREE.BoxGeometry(SW - 0.1, 0.006, dl - 0.08), inset, cx, 0, 0, desk);
    for (let k = 0; k < 8; k++) {   // lit push buttons, square, in a chrome bezel
      const x = cx - SW / 2 + 0.13 + k * (SW - 0.26) / 7, z = 0.13, on = Math.random() < 0.6;
      add(new THREE.BoxGeometry(0.055, 0.012, 0.055), chrome, x, 0.008, z, desk);
      add(new THREE.BoxGeometry(0.042, 0.02, 0.042), lampMat(LAMP[(k + si) % 5], on), x, 0.02, z, desk);
    }
    for (let k = 0; k < 6; k++) {   // toggle switches with a little guard plate
      const x = cx - SW / 2 + 0.16 + k * (SW - 0.32) / 5, z = -0.02;
      add(new THREE.BoxGeometry(0.04, 0.01, 0.06), chrome, x, 0.006, z, desk);
      const lev = add(new THREE.CylinderGeometry(0.004, 0.007, 0.055, 8), chrome, x, 0.035, z, desk); lev.rotation.x = Math.random() < 0.5 ? 0.5 : -0.5;
      add(new THREE.SphereGeometry(0.008, 8, 6), white, x, 0.035 + Math.cos(lev.rotation.x) * 0.027, z + Math.sin(lev.rotation.x) * 0.027, desk);
    }
    for (let k = 0; k < (si === 0 ? 2 : 4); k++) {   // rotary selectors: a black skirted knob with a white pointer line
      const x = cx - SW / 2 + 0.17 + k * 0.17, z = -0.17;
      add(new THREE.CylinderGeometry(0.034, 0.038, 0.012, 20), trimM, x, 0.008, z, desk);
      add(new THREE.CylinderGeometry(0.022, 0.026, 0.035, 16), ph(0x141414), x, 0.03, z, desk);
      add(new THREE.BoxGeometry(0.006, 0.037, 0.03), white, x, 0.031, z, desk).rotation.y = rand(-1.2, 1.2);
    }
    if (si === 0) {   // the SCRAM: a big red mushroom in a yellow ring, under a clear flip-up cover
      const x = cx + 0.33, z = -0.15;
      add(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 28), ph(0xe6b417), x, 0.008, z, desk);
      add(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 14), trimM, x, 0.025, z, desk);
      add(new THREE.SphereGeometry(0.05, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), ph(0xd01a10, { emissive: 0x3a0000, shininess: 80 }), x, 0.04, z, desk);
      add(new THREE.BoxGeometry(0.17, 0.09, 0.17), new THREE.MeshPhongMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.18, shininess: 120, depthWrite: false }), x, 0.05, z, desk);
    }
    // --- the upper board: a label plate, an annunciator strip, round gauges, and bar meters ---
    add(new THREE.BoxGeometry(SW - 0.06, 0.006, bl - 0.04), inset, cx, 0, 0, board);
    const plate = canvasTex(256, 40, c => { c.fillStyle = '#e8e2cc'; c.fillRect(0, 0, 256, 40); c.fillStyle = '#111'; c.font = 'bold 26px Arial'; c.textAlign = 'center'; c.fillText(label, 128, 30); });
    add(new THREE.BoxGeometry(0.5, 0.004, 0.075), new THREE.MeshPhongMaterial({ map: plate }), cx, 0.006, bl / 2 - 0.06, board).rotation.y = Math.PI;
    for (let k = 0; k < 2; k++) {   // round gauges: a chrome bezel, a printed dial, a red needle that wanders a little
      const x = cx - 0.27 + k * 0.54, z = 0.0;
      add(new THREE.CylinderGeometry(0.105, 0.11, 0.03, 32), chrome, x, 0.015, z, board);
      const f = add(new THREE.CircleGeometry(0.092, 32), new THREE.MeshPhongMaterial({ map: gaugeFace, emissive: 0x1a1810 }), x, 0.031, z, board); f.rotation.x = -Math.PI / 2; f.rotation.z = Math.PI;
      const pivot = new THREE.Group(); pivot.position.set(x, 0.036, z); board.add(pivot);
      add(new THREE.BoxGeometry(0.005, 0.004, 0.08), ph(0xc0281c), 0, 0, 0.035, pivot);
      add(new THREE.CylinderGeometry(0.01, 0.01, 0.008, 12), trimM, x, 0.037, z, board);
      BENCH.needles.push({ p: pivot, base: rand(-1.2, 1.0), ph: rand(0, 6), sp: rand(0.2, 0.7) });
    }
    for (let k = 0; k < 3; k++) {   // vertical bar meters between the gauges
      const x = cx - 0.06 + k * 0.06;
      add(new THREE.BoxGeometry(0.035, 0.008, 0.2), ph(0x101214), x, 0.006, 0.0, board);
      const h = rand(0.05, 0.18); add(new THREE.BoxGeometry(0.022, 0.01, h), new THREE.MeshBasicMaterial({ color: [0x30ff60, 0xffa020, 0x30ff60][k] }), x, 0.008, -0.095 + h / 2, board);
    }
  });
  // the annunciator strip right across the top of the board: rows of little labelled windows, a few lit
  { const cols = 30, rows = 2, names = ['PMP TRIP', 'LO FLOW', 'HI TEMP', 'RAD HI', 'VLV OPEN', 'BUS FLT', 'FIRE', 'DOOR', 'SCRAM', 'LO LVL', 'HI PRES', 'AUX ON'];
    const lit = [...Array(cols * rows)].map(() => Math.random() < 0.12);
    const draw = glow => canvasTex(2048, 140, c => {
      c.fillStyle = glow ? '#000' : '#1a1c1e'; c.fillRect(0, 0, 2048, 140);
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
        const i = r * cols + k, x = 4 + k * (2040 / cols), y = 4 + r * 68, w = 2040 / cols - 6, on = lit[i], red = i % 7 === 3;
        c.fillStyle = on ? (red ? '#ff4a30' : '#ffc040') : (glow ? '#000' : '#d8d2bc'); c.fillRect(x, y, w, 62);
        if (!glow || on) { c.fillStyle = on ? '#2a1000' : '#333'; c.font = 'bold 15px Arial'; c.textAlign = 'center'; c.fillText(names[i % names.length], x + w / 2, y + 37); }
      }
    });
    const m = new THREE.MeshPhongMaterial({ map: draw(false), emissive: 0xffffff, emissiveMap: draw(true), emissiveIntensity: 0.8 });
    const st = add(new THREE.BoxGeometry(W - 0.1, 0.008, 0.12), [trimM, trimM, m, trimM, trimM, trimM], 0, 0.01, bl / 2 - 0.15, board); st.rotation.y = Math.PI;
    BENCH.tiles = m; }
  // the core screen: in the middle of the upper board, a little CRT showing the 16 core holes
  { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 192; const tex = new THREE.CanvasTexture(cv);
    const scr = add(new THREE.BoxGeometry(0.34, 0.012, 0.25), [trimM, trimM, new THREE.MeshBasicMaterial({ map: tex }), trimM, trimM, trimM], 0, 0.02, -0.04, board); scr.rotation.y = Math.PI;
    add(new THREE.BoxGeometry(0.38, 0.03, 0.29), trimM, 0, 0.008, -0.04, board);
    BENCH.scr = { cv, tex }; }
  block(x0 - 0.04, x1 + 0.04, zb - 1.2, zb, Y + 1.47, { y0: Y });
  for (let i = n0; i < scene.children.length; i++) scene.children[i].traverse(o => Object.assign(o.userData, { bare: true, keep: true }));
}
function animBench(dt) {
  if (!BENCH.scr) return;
  BENCH.t += dt;
  for (const N of BENCH.needles) N.p.rotation.y = N.base + 0.08 * Math.sin(BENCH.t * N.sp + N.ph) + 0.02 * Math.sin(BENCH.t * 7 + N.ph);
  BENCH.tiles.emissiveIntensity = ALARM.on ? 0.5 + 0.5 * Math.abs(Math.sin(BENCH.t * 4)) : 0.8;
  if ((BENCH.k = (BENCH.k || 0) + dt) < 0.25) return; BENCH.k = 0;
  const { cv, tex } = BENCH.scr, c = cv.getContext('2d'), sl = (typeof CORE !== 'undefined' && CORE.slots) || [];
  c.fillStyle = '#04140a'; c.fillRect(0, 0, 256, 192);
  c.fillStyle = '#3aff6a'; c.font = 'bold 16px monospace'; c.textAlign = 'left'; c.fillText('CORE LOADING', 12, 22);
  const n = sl.filter(S => S.rod).length; c.fillText(n + '/16', 190, 22);
  for (let i = 0; i < 16; i++) {
    const x = 50 + (i % 4) * 42, y = 50 + Math.floor(i / 4) * 34, S = sl[i];
    c.strokeStyle = '#2fbf52'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 12, 0, 7); c.stroke();
    if (S && S.rod) { c.fillStyle = S.rod.t === 2 ? '#ff4a30' : '#3aff6a'; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); }
  }
  for (let y = 0; y < 192; y += 3) { c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, y, 256, 1); }   // scan lines
  tex.needsUpdate = true;
}

// ---------- the spawn room: a long row of steel staff lockers down the west wall, a few left hanging open ----------
// (only when your downloaded locker model is missing: js/props.js puts a row of that in instead)
if (BARE_MAP && !(window.GLB && window.GLB.locker)) {
  const n0 = scene.children.length, Sp = R['SPAWN'], X = Sp.x0 + 0.12, D = 0.62, H = 2.25, LW = 0.6, N = 18, Y = Sp.y;
  const z0 = (Sp.z0 + Sp.z1) / 2 - N * LW / 2;
  const paint = new THREE.MeshPhongMaterial({ color: 0x5d7380, shininess: 40, specular: 0x333333 }), inner = new THREE.MeshPhongMaterial({ color: 0x2c3439, shininess: 10 });
  const chrome = new THREE.MeshPhongMaterial({ color: 0xc9cdd1, shininess: 90, specular: 0x888888 }), dark = new THREE.MeshPhongMaterial({ color: 0x1d2124 });
  const add = (geo, m, x, y, z, par = scene) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); par.add(o); return o; };
  // the door face: painted steel, vent louvres top and bottom, a few scuffs and dents
  const doorTex = canvasTex(128, 512, c => {
    c.fillStyle = '#5d7380'; c.fillRect(0, 0, 128, 512);
    for (const y0 of [30, 420]) for (let k = 0; k < 6; k++) { c.fillStyle = '#20282c'; c.fillRect(24, y0 + k * 11, 80, 5); c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(24, y0 + k * 11 + 5, 80, 2); }
    for (let k = 0; k < 40; k++) { c.fillStyle = 'rgba(30,30,30,' + rand(0.04, 0.14) + ')'; c.fillRect(rand(0, 128), rand(0, 512), rand(2, 14), rand(1, 3)); }
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 3; c.strokeRect(2, 2, 124, 508);
  });
  const doorMat = new THREE.MeshPhongMaterial({ map: doorTex, shininess: 40, specular: 0x333333 });
  for (let k = 0; k < N; k++) {
    const zc = z0 + LW * (k + 0.5), xf = X + D;
    // the box: back, sides, top, bottom, a shelf and a coat hook inside
    add(new THREE.BoxGeometry(0.02, H, LW), inner, X + 0.01, Y + 0.1 + H / 2, zc);
    for (const dz of [-LW / 2 + 0.01, LW / 2 - 0.01]) add(new THREE.BoxGeometry(D, H, 0.02), paint, X + D / 2, Y + 0.1 + H / 2, zc + dz);
    add(new THREE.BoxGeometry(D, 0.02, LW), paint, X + D / 2, Y + 0.1 + H - 0.01, zc);
    add(new THREE.BoxGeometry(D, 0.02, LW), inner, X + D / 2, Y + 0.11, zc);
    add(new THREE.BoxGeometry(D - 0.04, 0.015, LW - 0.04), inner, X + D / 2, Y + 0.1 + H - 0.3, zc);
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 6), chrome, X + 0.06, Y + 0.1 + H - 0.42, zc).rotation.z = Math.PI / 2;
    // the door, hinged on its north edge; a few hang open
    const open = [3, 7, 8, 14].includes(k) ? [1.9, 0.5, 1.2, 2.3][[3, 7, 8, 14].indexOf(k)] : 0;
    const hinge = new THREE.Group(); hinge.position.set(xf, Y + 0.1 + H / 2, zc - LW / 2 + 0.005); hinge.rotation.y = open; scene.add(hinge);
    add(new THREE.BoxGeometry(0.018, H - 0.03, LW - 0.012), doorMat, 0.009, 0, LW / 2 - 0.004, hinge);
    add(new THREE.BoxGeometry(0.03, 0.12, 0.025), chrome, 0.03, 0.05, LW - 0.07, hinge);   // handle
    add(new THREE.BoxGeometry(0.025, 0.04, 0.03), dark, 0.025, 0.14, LW - 0.07, hinge);    // lock
    const num = canvasTex(64, 32, c => { c.fillStyle = '#e8e2cc'; c.fillRect(0, 0, 64, 32); c.fillStyle = '#111'; c.font = 'bold 22px monospace'; c.textAlign = 'center'; c.fillText(String(101 + k), 32, 24); });
    add(new THREE.BoxGeometry(0.004, 0.035, 0.07), new THREE.MeshPhongMaterial({ map: num }), 0.02, H / 2 - 0.12, LW / 2, hinge).rotation.y = 0;
    // something left behind in a couple of the open ones
    if (k === 3) add(new THREE.BoxGeometry(0.28, 0.22, 0.3), new THREE.MeshPhongMaterial({ color: 0x8a6a3e }), X + 0.22, Y + 0.23, zc);
    if (k === 14) { const coat = add(new THREE.BoxGeometry(0.08, 0.75, 0.34), new THREE.MeshPhongMaterial({ color: 0xe8e4da }), X + 0.12, Y + 0.1 + H - 0.82, zc); coat.rotation.x = 0.05; }
  }
  add(new THREE.BoxGeometry(D, 0.1, N * LW), dark, X + D / 2, Y + 0.05, z0 + N * LW / 2);   // the plinth
  block(Sp.x0, X + D + 0.02, z0, z0 + N * LW, Y + H + 0.1, { y0: Y });
  for (let i = n0; i < scene.children.length; i++) scene.children[i].traverse(o => Object.assign(o.userData, { bare: true, keep: true }));
}
const SHELL_END = scene.children.length, SHELL_WALLS = WALLS.length;   // everything after this is furniture and game parts
// the contamination door's panels: outside (locker room) opens / closes and locks it; inside only opens it, and not when locked
const CPANEL_OUT = V3(7.82, 1.35, 2.45), CPANEL_IN = V3(6.82, 1.35, 2.45);
for (const [p, ry, txt] of [[CPANEL_OUT, Math.PI / 2, 'DOOR · LOCK'], [CPANEL_IN, -Math.PI / 2, 'DOOR']]) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.6), M(0x2a2d33)); b.position.copy(p); scene.add(b);
  const k = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 14), glow(0xffd23f, 0.8)); k.rotation.z = Math.PI / 2; k.position.copy(p).add(V3(ry > 0 ? 0.07 : -0.07, 0.1, 0)); scene.add(k);
  sign(txt, '#111', '#ffd23f', p.x + (ry > 0 ? 0.07 : -0.07), p.y - 0.25, p.z, ry, 0.55, 0.13);
}
// a loose ball against door leaves: called from the ball's small physics steps so a fast ball can't skip past a leaf.
// The leaf is pushed open far enough to let the ball by, takes the ball's speed into its swing, and slows the ball a little
function doorPushBall(p, v, r) {
  for (const D of DOORS) {
    if (!D.leaves || D.locked || p.y < D.y - 0.3 || p.y > D.y + 2.9) continue;
    for (const L of D.leaves) {
      if (!L.u) continue;
      const dx = p.x - L.H.x, dz = p.z - L.H.z, a = dx * L.u.x + dz * L.u.z, b = dx * L.n.x + dz * L.n.z, d = Math.hypot(a, b);
      if (d > L.lw + r || d < 0.02) continue;
      const phi = Math.atan2(b, a), al = d > r ? Math.asin(r / d) : Math.PI / 2;
      if (Math.abs(phi) > Math.PI / 2 + al) continue;
      let need = null;
      if (phi <= L.ang && phi + al > L.ang) need = Math.min(1.5, phi + al); else if (phi > L.ang && phi - al < L.ang) need = Math.max(-1.5, phi - al);
      if (need === null) continue;
      const tx = -Math.sin(phi) * L.u.x + Math.cos(phi) * L.n.x, tz = -Math.sin(phi) * L.u.z + Math.cos(phi) * L.n.z, vt = (v.x * tx + v.z * tz) / Math.max(0.3, d);
      if (Math.sign(vt) === Math.sign(need - L.ang) && Math.abs(vt * 0.9) > Math.abs(L.vel)) { L.vel = vt * 0.9; if (Math.abs(vt) > 1.5) tone('square', 150, 110, 0.08, 0.08); }
      v.x *= 0.96; v.z *= 0.96; L.ang = need; L.hinge.rotation.y = L.side * L.ang;
    }
  }
}
const DOOR_LAST = new Map();   // where each other player was last frame
function animDoors(dt) {
  animFlicker(dt); animAlarm(dt);
  // the other players' positions arrive in steps (15 a second): push the doors from every point along the way they moved, like you do
  const sweep = [];
  for (const P of PLAYERS.values()) {
    if (P.ko > 0) continue;
    const L = P.id !== local.id && DOOR_LAST.get(P.id), y = (P.y || 0) + 0.9;
    if (L && Math.hypot(P.x - L.x, P.z - L.z) < 2) { const n = Math.ceil(Math.hypot(P.x - L.x, P.z - L.z) / 0.06); for (let k = 1; k <= n; k++) sweep.push({ x: L.x + (P.x - L.x) * k / n, z: L.z + (P.z - L.z) * k / n, y, r: 0.32 }); }
    else sweep.push({ x: P.x, z: P.z, y, r: 0.32 });
    DOOR_LAST.set(P.id, { x: P.x, z: P.z });
  }
  for (const D of DOORS) {
    let target;
    { target = 0; if (!D.locked && GOO.some(G => G.mode !== 'lab' && Math.hypot(G.x - D.home.x, G.z - D.home.z) < 2)) target = 1; if (!D.locked) for (const P of PLAYERS.values()) if (!(P.ko > 0) && Math.abs((P.y || 0) - D.y) < 1.5 && Math.hypot(P.x - D.home.x, P.z - D.home.z) < 1.7) target = 1; }
    const was = D.open;
    D.open += clamp(target - D.open, -dt * 3, dt * 6);
    if (D.leaves) {
      // each leaf swings on its hinge only as far as something pushes it: you (walk halfway in, it's halfway open) or the ball
      // (it knocks the leaf open with its speed). Left alone, a leaf swings slowly shut. Locked doors don't move
      const pushers = [];
      if (!D.locked) {
        pushers.push(...sweep);
        if (typeof BALL !== 'undefined' && BALL.m && BALL.held) { const b = BALL.m.position; pushers.push({ x: b.x, z: b.z, y: b.y, r: BALL.R }); }   // a loose ball pushes from inside its own physics steps (doorPushBall)

        if (typeof facDoorPushers === 'function') facDoorPushers(D, pushers);   // a carried rod pushes them too
      }
      let most = 0;
      for (const L of D.leaves) {
        if (!L.u) { L.hinge.parent.updateMatrixWorld(true); const q = new THREE.Quaternion(); L.hinge.parent.getWorldQuaternion(q); L.H = L.hinge.getWorldPosition(V3()); L.u = V3(-L.side, 0, 0).applyQuaternion(q); L.n = V3(0, 0, 1).applyQuaternion(q); }
        const was = L.ang;
        if (D.locked) { L.vel += (-L.ang * 30 - L.vel * 6) * dt; }
        else L.vel += (-L.ang * 5 - L.vel * 2.2) * dt;   // a soft spring back to shut
        L.ang += L.vel * dt;
        if (Math.abs(L.ang) > 1.5) { L.ang = Math.sign(L.ang) * 1.5; L.vel = -L.vel * 0.3; }   // its stop, just before the wall
        for (const P of pushers) {
          if (P.y < D.y - 0.3 || P.y > D.y + 2.9) continue;
          const dx = P.x - L.H.x, dz = P.z - L.H.z, a = dx * L.u.x + dz * L.u.z, b = dx * L.n.x + dz * L.n.z, d = Math.hypot(a, b);
          if (d > L.lw + P.r || d < 0.02) continue;
          const phi = Math.atan2(b, a), al = d > P.r ? Math.asin(P.r / d) : Math.PI / 2;
          if (Math.abs(phi) > Math.PI / 2 + al) continue;   // behind the hinge
          let need = null;
          if (phi <= L.ang && phi + al > L.ang) need = Math.min(1.5, phi + al);   // pushing it towards +n
          else if (phi > L.ang && phi - al < L.ang) need = Math.max(-1.5, phi - al);   // pushing it towards -n
          if (need === null) continue;
          if (P.ball) {   // the ball: the leaf takes some of its speed and keeps swinging
            const v = BALL.v, tx = -Math.sin(phi) * L.u.x + Math.cos(phi) * L.n.x, tz = -Math.sin(phi) * L.u.z + Math.cos(phi) * L.n.z, vt = (v.x * tx + v.z * tz) / Math.max(0.3, d);
            if (Math.sign(vt) === Math.sign(need - L.ang)) L.vel = vt * 0.9; v.x *= 0.8; v.z *= 0.8;
            if (Math.abs(vt) > 1.5) tone('square', 150, 110, 0.08, 0.08);
          } else { L.vel = 0; if (P.rod) { const sg = need > L.ang ? -1 : 1; facDoorHit(P.rod, Math.abs(need - L.ang), L.ang, P.s, L.n.x * sg, L.n.z * sg); } }
          L.ang = need;
        }
        if (Math.abs(was) < 0.04 && Math.abs(L.ang) >= 0.04) tone('triangle', 220, 160, 0.12, 0.06);
        L.hinge.rotation.y = L.side * L.ang; most = Math.max(most, Math.abs(L.ang));
      }
      D.open = most / 1.45;
    } else {
      const s = D.open * (D.b - D.a + 0.1);
      D.mesh.position.copy(D.home); if (D.axis === 'z') D.mesh.position.z += s; else D.mesh.position.x += s;
    }
    D.lamp.material.color.setHex(D.locked ? 0xff2020 : 0x33ff55);
    if (D.locked && typeof local !== 'undefined' && local.pos) {
      const near = Math.abs(local.pos.y - D.y) < 1.5 && Math.hypot(local.pos.x - D.home.x, local.pos.z - D.home.z) < 1.1;
      if (near && !D.buzzed) { D.buzzed = true; sfx.buzz(); toast('🔒 ' + D.name + ' is locked · use a card reader to unlock it', 1.8); }
      if (!near) D.buzzed = false;
    }
  }
}

// ---------- the dock: crates come in on a conveyor through a hatch in the west wall ----------
const BELT = { x0: -5.8, x1: -2.4, z: 10.6, w: 1.2, top: 0.9, speed: 1.1 };
const beltTex = canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#2b2d30'; c.fillRect(0, 0, w, h); c.fillStyle = '#3c3f44'; c.fillRect(0, 0, 8, h); });
beltTex.wrapS = beltTex.wrapT = THREE.RepeatWrapping; beltTex.repeat.set(7, 1);
{
  const L = BELT.x1 - BELT.x0, cx = (BELT.x0 + BELT.x1) / 2;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(L, BELT.top - 0.06, BELT.w + 0.2), M(0x5d6066)); frame.position.set(cx, (BELT.top - 0.06) / 2, BELT.z); scene.add(frame);
  const belt = new THREE.Mesh(new THREE.PlaneGeometry(L, BELT.w), new THREE.MeshLambertMaterial({ map: beltTex })); belt.rotation.x = -Math.PI / 2; belt.position.set(cx, BELT.top + 0.002, BELT.z); scene.add(belt);
  for (const s of [-1, 1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(L, 0.12, 0.08), M(0xe8c22a)); rail.position.set(cx, BELT.top + 0.06, BELT.z + s * (BELT.w / 2 + 0.06)); scene.add(rail); }
  block(BELT.x0, BELT.x1, BELT.z - BELT.w / 2 - 0.1, BELT.z + BELT.w / 2 + 0.1, BELT.top, { belt: true });
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.6, 1.7), M(0x2a2d33)); hatch.position.set(-5.9, 1.4, BELT.z); scene.add(hatch);
  for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.95), new THREE.MeshLambertMaterial({ color: 0x1a1a1a, side: THREE.DoubleSide })); f.rotation.y = Math.PI / 2; f.position.set(-5.78, 1.45, BELT.z - 0.56 + i * 0.28); scene.add(f); }
  sign('INCOMING', '#b71c1c', '#fff', -5.82, 2.55, BELT.z, Math.PI / 2, 1.6, 0.36);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.9), new THREE.MeshLambertMaterial({ map: canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#8a9096'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) { c.fillStyle = '#6d737b'; c.fillRect(0, y, w, 2); } }) }));
  door.rotation.y = Math.PI; door.position.set(-3.5, 1.45, 11.78); scene.add(door);
  const hz = hazardTex.clone(); hz.needsUpdate = true; hz.repeat.set(3, 1);
  for (const dz of [-1.0, 1.0]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.25), new THREE.MeshBasicMaterial({ map: hz })); p.rotation.x = -Math.PI / 2; p.position.set(cx, 0.007, BELT.z + dz); scene.add(p); }
}

// ---------- microscope stations along the contamination room's west wall ----------
const CHAMBERS = [-4, 0, 4].map((cz, i) => ({ i, cx: -6.3, cz, name: 'MICROSCOPE ' + (i + 1), an: 0, anLen: 0, fail: false, item: 0 }));
for (const C of CHAMBERS) {
  C.table = { x0: -6.9, x1: -5.7, z0: C.cz - 0.9, z1: C.cz + 0.9, top: 1.0 };
  const t = C.table, tb = new THREE.Mesh(new THREE.BoxGeometry(t.x1 - t.x0, t.top, t.z1 - t.z0), steelMat); tb.position.set((t.x0 + t.x1) / 2, t.top / 2, C.cz); scene.add(tb);
  block(t.x0, t.x1, t.z0, t.z1, t.top, { top: true });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.6), glow(0x1f6fa8, 0.5)); plate.rotation.x = -Math.PI / 2; plate.position.set((t.x0 + t.x1) / 2, t.top + 0.005, C.cz); scene.add(plate); C.plate = plate;
  const g = new THREE.Group(); g.position.set(-6.5, 0, C.cz + 1.45); g.rotation.y = Math.PI / 2; scene.add(g);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.7), M(0x2a2d33)); base.position.y = 0.45; g.add(base);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.8, 0.14), M(0xe8ecee)); arm.position.set(0, 1.3, -0.15); g.add(arm);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.55, 12), M(0x222222)); tube.position.set(0, 1.6, 0.08); tube.rotation.x = -0.6; g.add(tube);
  const stage = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.35), M(0x111111)); stage.position.set(0, 1.05, 0.1); g.add(stage);
  C.lens = new THREE.Mesh(new THREE.CircleGeometry(0.06, 12), glow(0x5fd8ff, 0.4)); C.lens.position.set(0, 1.83, 0.27); C.lens.rotation.x = -0.9; g.add(C.lens);
  block(-6.85, -6.15, C.cz + 1.1, C.cz + 1.8, 2);
  C.btnAnalyze = V3(-6.0, 1.5, C.cz + 1.45);
  C.canvas = document.createElement('canvas'); C.canvas.width = 512; C.canvas.height = 200;
  C.tex = new THREE.CanvasTexture(C.canvas); C.tex.encoding = THREE.sRGBEncoding;
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.74), new THREE.MeshBasicMaterial({ map: C.tex })); scr.rotation.y = Math.PI / 2; scr.position.set(-6.86, 2.5, C.cz); scene.add(scr);
  drawChamber(C, 'READY', 'sample on the table, use the scope', '#5fd8ff');
}
function drawChamber(C, a, b, col) {
  const c = C.canvas.getContext('2d'); c.fillStyle = '#04121a'; c.fillRect(0, 0, 512, 200);
  for (let y = 0; y < 200; y += 4) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(0, y, 512, 1); }
  c.fillStyle = '#9aa8b4'; c.font = 'bold 22px monospace'; c.textAlign = 'center'; c.fillText(C.name, 256, 34);
  c.fillStyle = col; c.font = 'bold 34px monospace'; c.fillText(a, 256, 100); c.font = 'bold 22px monospace'; c.fillText(b || '', 256, 150); C.tex.needsUpdate = true;
}
function inChamber(C, x, z) { return inRoom('CONTAMINATION', x, z); }
const gasMesh = new THREE.Mesh(new THREE.BoxGeometry(13.7, 7.6, 13.7), new THREE.MeshBasicMaterial({ color: 0x7cff3a, transparent: true, opacity: 0, depthWrite: false })); gasMesh.position.set(0, 3.8, 0); scene.add(gasMesh);
const fireMesh = new THREE.Mesh(new THREE.BoxGeometry(13.7, 7.6, 13.7), new THREE.MeshBasicMaterial({ color: 0xff5a10, transparent: true, opacity: 0, depthWrite: false })); fireMesh.position.set(0, 3.8, 0); scene.add(fireMesh);
for (let x = -5; x <= 5; x += 2.5) for (const z of [-5, 5]) { const n = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 0.35, 8), M(0x3a3a3a)); n.position.set(x, 7.7, z); scene.add(n); }
function animChambers(dt, t) {
  for (const C of CHAMBERS) { C.plate.material.emissiveIntensity = C.an > 0 ? 1.5 + Math.sin(t * 20) * 0.5 : 0.5; C.lens.material.emissiveIntensity = C.an > 0 ? 2 : 0.4; }
  gasMesh.material.opacity = CONTAM.gas * 0.45;
  const fire = CONTAM.burn < 0 ? Math.min(1, -CONTAM.burn) : 0;
  fireMesh.material.opacity = fire * (0.55 + Math.sin(t * 30) * 0.15);
  contamLight.intensity = CONTAM.burn > 0 ? (Math.sin(t * 10) > 0 ? 1.5 : 0) : fire * 3;
  if (fire > 0) for (let k = 0; k < 6; k++) burst(V3(rand(-6.5, 6.5), rand(0.3, 7), rand(-6.5, 6.5)), pick([0xff5a10, 0xffb020, 0xff2000]), 1, 2, 0.25, 0.6, 2, -2);
}

// ---------- the disposal machines in the machine room (top floor) ----------
const GRILLE_SLOTS = canvasTex(128, 64, (c, w, h) => { c.fillStyle = '#5a5f66'; c.fillRect(0, 0, w, h); c.fillStyle = '#16181b'; for (let y = 6; y < h - 4; y += 7) c.fillRect(6, y, w - 12, 3); });
const MACHINES = [
  { id: 'incinerator', name: 'INCINERATOR', x: 8.6, z: -33.2, bx: 0, bz: -1, color: 0xff6a1a },
  { id: 'acid', name: 'ACID VAT', x: 14.0, z: -33.2, bx: 0, bz: -1, color: 0x7cff3a },
  { id: 'cryo', name: 'CRYO FREEZER', x: 14.65, z: -28.4, bx: 1, bz: 0, color: 0x7fd8ff },
  { id: 'crusher', name: 'CRUSHER', x: 14.65, z: -24.0, bx: 1, bz: 0, color: 0xffd23f },
  { id: 'vault', name: 'LEAD VAULT', x: 8.3, z: -29.6, bx: -1, bz: 0, color: 0xb0b8c0 },
].map(m => Object.assign(m, { y: UP }));
const MACH = {};
const BIN = 0.95, RIM = 0.85, BIN_FLOOR = 0.2;
for (const m of MACHINES) {
  MACH[m.id] = m;
  m.busy = 0; m.settle = 0; m.item = 0;
  const g = new THREE.Group(); g.position.set(m.x, m.y, m.z); scene.add(g); m.g = g;
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a3f46, metalness: 0.6, roughness: 0.4 });
  for (const [x, z, w, d] of [[-BIN, 0, 0.12, BIN * 2], [BIN, 0, 0.12, BIN * 2], [0, -BIN, BIN * 2, 0.12], [0, BIN, BIN * 2, 0.12]]) { const wl = new THREE.Mesh(new THREE.BoxGeometry(w, RIM, d), dark); wl.position.set(x, RIM / 2, z); g.add(wl); }
  const hz = hazardTex.clone(); hz.needsUpdate = true; hz.repeat.set(5, 1);
  for (const [x, z, ry] of [[0, BIN + 0.07, 0], [0, -BIN - 0.07, Math.PI], [BIN + 0.07, 0, Math.PI / 2], [-BIN - 0.07, 0, -Math.PI / 2]]) { const st = new THREE.Mesh(new THREE.PlaneGeometry(BIN * 2, 0.16), new THREE.MeshBasicMaterial({ map: hz })); st.position.set(x, RIM - 0.12, z); st.rotation.y = ry; g.add(st); }
  m.inside = new THREE.Mesh(new THREE.PlaneGeometry(BIN * 2 - 0.12, BIN * 2 - 0.12), glow(m.color, 0.5)); m.inside.rotation.x = -Math.PI / 2; m.inside.position.y = BIN_FLOOR; g.add(m.inside);
  m.block = block(m.x - BIN - 0.06, m.x + BIN + 0.06, m.z - BIN - 0.06, m.z + BIN + 0.06, m.y + RIM, { bin: m, y0: m.y });
  const body = new THREE.Group(); g.add(body); body.position.set(m.bx * 1.9, 0, m.bz * 1.9); body.rotation.y = Math.atan2(-m.bx, -m.bz);
  const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.0, 1.4), new THREE.MeshStandardMaterial({ color: m.id === 'cryo' ? 0xdfe8ee : m.id === 'vault' ? 0x5a6068 : 0x6d737b, metalness: 0.5, roughness: 0.45 })); box.position.y = 1.5; body.add(box);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), glow(m.color, 0.9)); win.position.set(0, 1.7, 0.71); body.add(win); m.win = win;
  m.light = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color: 0x33ff55 })); m.light.position.set(0, 3.2, 0.3); body.add(m.light);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.42), new THREE.MeshBasicMaterial({ map: labelTex(m.name, '#111', '#' + m.color.toString(16).padStart(6, '0'), 512, 94, 'bold 52px Arial') })); lab.position.set(0, 2.65, 0.71); body.add(lab);
  if (m.id === 'acid') { m.liquid = new THREE.Mesh(new THREE.PlaneGeometry(BIN * 2 - 0.12, BIN * 2 - 0.12), new THREE.MeshStandardMaterial({ color: 0x7cff3a, emissive: 0x2a8a10, transparent: true, opacity: 0.75 })); m.liquid.rotation.x = -Math.PI / 2; m.liquid.position.y = 0.55; g.add(m.liquid); }
  if (m.id === 'cryo') for (let i = 0; i < 6; i++) { const ic = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 5), new THREE.MeshPhongMaterial({ color: 0xe8f8ff, shininess: 100 })); ic.rotation.x = Math.PI; ic.position.set(-1 + i * 0.4, 2.85, 0.72); body.add(ic); }
  if (m.id === 'crusher') {
    for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.4, 0.2), dark); post.position.set(s * (BIN + 0.2) * (m.bz ? 1 : 0), 1.7, s * (BIN + 0.2) * (m.bx ? 1 : 0)); g.add(post); }
    m.plate = new THREE.Mesh(new THREE.BoxGeometry(BIN * 2 - 0.1, 0.4, BIN * 2 - 0.1), new THREE.MeshStandardMaterial({ color: 0x8a6a1a, metalness: 0.7, roughness: 0.3 })); m.plate.position.y = 3.2; g.add(m.plate);
  }
  if (m.id === 'vault') { const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 6, 20), M(0x222222)); wheel.position.set(0.8, 1.2, 0.75); body.add(wheel); const tre = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ map: labelTex('☢', '#e8c22a', '#111', 128, 128, 'bold 100px Arial') })); tre.position.set(-0.6, 1.0, 0.71); body.add(tre); }
  const cx = m.x + m.bx * 1.9, cz = m.z + m.bz * 1.9, hx = m.bx ? 0.7 : 1.3, hz2 = m.bx ? 1.3 : 0.7;
  block(cx - hx, cx + hx, cz - hz2, cz + hz2, m.y + 3.0, { y0: m.y });
  // detail: pipes up into the ceiling, a side control box with lamps, a vent grille, bolts along the base
  const pipeM = new THREE.MeshStandardMaterial({ color: 0x8a8f95, metalness: 0.7, roughness: 0.35 });
  for (const px of [-0.9, 0.85]) { const pp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.95, 12), pipeM); pp.position.set(px, 3.45, -0.25); body.add(pp); const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12), pipeM); fl.position.set(px, 3.02, -0.25); body.add(fl); }
  const cb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.6, 0.18), M(0x2a2d33)); cb.position.set(1.05, 1.1, 0.79); body.add(cb);
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 10), new THREE.MeshBasicMaterial({ color: [0x33ff55, 0xffd23f, 0xff3030][i] })); l.rotation.x = Math.PI / 2; l.position.set(0.93 + i * 0.12, 1.28, 0.885); body.add(l); }
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 14), M(0x111111)); knob.rotation.x = Math.PI / 2; knob.position.set(1.05, 1.0, 0.89); body.add(knob);
  const vent = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), new THREE.MeshLambertMaterial({ map: GRILLE_SLOTS })); vent.position.set(-0.7, 0.55, 0.705); body.add(vent);
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.12, 1.5), M(0x24272b)); base.position.y = 0.06; body.add(base);
  for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 6), M(0x9a9ea3)); b.rotation.x = Math.PI / 2; b.position.set(-1.2 + i * 0.3, 0.06, 0.755); body.add(b); }
}
function animMachines(t) {
  for (const m of MACHINES) {
    const k = m.busy > 0 ? 1 - m.busy / 2.5 : 0;
    m.light.material.color.setHex(m.busy > 0 ? (Math.sin(t * 20) > 0 ? 0xffd23f : 0x553300) : 0x33ff55);
    m.inside.material.emissiveIntensity = m.busy > 0 ? 1.4 + Math.sin(t * 30) * 0.5 : 0.4 + Math.sin(t * 2 + m.x) * 0.1;
    m.win.material.emissiveIntensity = m.busy > 0 ? 2 : 0.8 + Math.sin(t * 7 + m.z) * 0.15;
    if (m.liquid) m.liquid.position.y = 0.55 + Math.sin(t * 2) * 0.02;
    if (m.plate) m.plate.position.y = m.busy > 0 ? 3.2 - Math.sin(Math.min(1, k * 2) * Math.PI) * 2.6 : 3.2;
  }
}

// ---------- the locker room: hazmat suits on the east wall ----------
const SUIT_SPOTS = [], SUIT_RACK = [];
{
  for (let i = 0; i < 5; i++) {
    const x = 10.95, z = -1.6 + i * 1.0, g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.1, 0.55), M(0xe8c22a)); body.position.y = 1.45; g.add(body);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), M(0xe8c22a)); hood.position.y = 2.2; g.add(hood);
    g.position.set(x, 0, z); g.rotation.y = Math.PI; scene.add(g); SUIT_RACK.push(g);
    SUIT_SPOTS.push(V3(x - 0.4, 1.5, z));
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 5), M(0x777777)); rail.position.set(11.05, 2.6, 0.4); scene.add(rail);
  block(10.4, 11.2, -2.1, 2.9, 2.6);
  sign('SUIT UP BEFORE CONTAMINATION', '#e8a800', '#111', 11.08, 3.0, 0.4, -Math.PI / 2, 3, 0.32);
}

// ---------- the control room (the hub): the phone, door locks, the room incinerator, screens ----------
const PHONE = V3(-2.6, UP + 1.05, -8.1), LOCKPANEL = V3(0.4, UP + 1.05, -8.1), BURNBTN = V3(3.3, UP + 1.05, -8.1);
const HAZ_GUIDE = [];
const guideTex = new THREE.CanvasTexture(document.createElement('canvas'));
function drawGuide() {
  const c = guideTex.image; c.width = 512; c.height = 640; const x = c.getContext('2d');
  x.fillStyle = '#f4f6f8'; x.fillRect(0, 0, 512, 640); x.fillStyle = '#1d3557'; x.fillRect(0, 0, 512, 80);
  x.fillStyle = '#fff'; x.font = 'bold 34px Arial'; x.textAlign = 'center'; x.fillText('GOO DISPOSAL PROTOCOL', 256, 54);
  x.textAlign = 'left';
  HAZ_GUIDE.forEach(([name, mach, tip], i) => {
    const y = 120 + i * 72; x.fillStyle = '#111'; x.font = 'bold 24px Arial'; x.fillText(name, 20, y);
    x.fillStyle = '#1d3557'; x.font = 'bold 22px Arial'; x.fillText('→ ' + mach, 20, y + 26); x.fillStyle = '#7a1a1a'; x.font = 'italic 18px Arial'; x.fillText(tip, 250, y + 26);
  });
  x.fillStyle = '#555'; x.font = 'italic 16px Arial'; x.fillText('CONTROL ROOM COPY · DO NOT REMOVE', 20, 625);
  guideTex.encoding = THREE.sRGBEncoding; guideTex.needsUpdate = true;
}
{ const gp = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.6), new THREE.MeshBasicMaterial({ map: guideTex })); gp.rotation.y = -Math.PI / 2; gp.position.set(5.12, UP + 1.9, -8.4); scene.add(gp); }
const resultsCanvas = document.createElement('canvas'); resultsCanvas.width = 512; resultsCanvas.height = 384;
const resultsTex = new THREE.CanvasTexture(resultsCanvas); resultsTex.encoding = THREE.sRGBEncoding;
{ const rs = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.8), new THREE.MeshBasicMaterial({ map: resultsTex })); rs.rotation.y = -Math.PI / 2; rs.position.set(5.12, UP + 2.0, -15.0); scene.add(rs); }
let resultsKey = '';
function drawResults(scans) {
  const key = JSON.stringify(scans || []); if (key === resultsKey) return; resultsKey = key;
  const c = resultsCanvas.getContext('2d'); c.fillStyle = '#04121a'; c.fillRect(0, 0, 512, 384);
  c.fillStyle = '#5fd8ff'; c.font = 'bold 28px monospace'; c.fillText('LAB RESULTS', 20, 40);
  c.font = 'bold 21px monospace';
  (scans || []).slice(-9).forEach((s, i) => { const H = HAZ[s.t]; c.fillStyle = '#fff'; c.fillText('#' + s.n + ' ' + H.name.toUpperCase(), 20, 84 + i * 32); c.fillStyle = '#5fd85a'; c.fillText('→ ' + MACH[H.machine].name, 290, 84 + i * 32); });
  if (!(scans || []).length) { c.fillStyle = '#9aa8b4'; c.fillText('no samples yet', 20, 84); }
  resultsTex.needsUpdate = true;
}
const boardCanvas = document.createElement('canvas'); boardCanvas.width = 768; boardCanvas.height = 384;
const boardTex = new THREE.CanvasTexture(boardCanvas); boardTex.encoding = THREE.sRGBEncoding;
for (const [x, y, z, ry] of [[-5.12, UP + 2.2, -14.5, Math.PI / 2], [-17.72, UP + 2.2, -15.5, Math.PI / 2], [17.02, UP + 2.2, -31.5, -Math.PI / 2], [-6.88, 4.5, -4, Math.PI / 2]]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshBasicMaterial({ map: boardTex })); b.rotation.y = ry; b.position.set(x, y, z); scene.add(b); }
const TERMINAL = V3(-13.7, UP + 1.25, -21.6);
{
  const desk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.7), M(0x3a3f46)); desk.position.set(-13.7, UP + 0.45, -21.75); scene.add(desk); block(-14.6, -12.8, -22.1, -21.4, UP + 0.9, { y0: UP, top: true });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), new THREE.MeshBasicMaterial({ map: canvasTex(256, 160, (c, w, h) => { c.fillStyle = '#0b1a10'; c.fillRect(0, 0, w, h); c.fillStyle = '#3f3'; c.font = 'bold 26px monospace'; c.fillText('LAB SUPPLY', 20, 50); c.font = '18px monospace'; c.fillText('> upgrades', 20, 90); c.fillText('> press E', 20, 120); }) }));
  scr.position.set(-13.7, UP + 1.35, -21.85); scene.add(scr);
  sign('SUPPLY TERMINAL', '#2a8a3a', '#fff', -13.7, UP + 2.1, -22.1, 0, 1.6, 0.3);
}
const incidentSign = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 200; const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.86), new THREE.MeshBasicMaterial({ map: t })); m.position.set(-13.7, UP + 2.9, -9.22); m.rotation.y = Math.PI; scene.add(m); return { c, t }; })();
function drawIncidents(n) {
  const x = incidentSign.c.getContext('2d'); x.fillStyle = '#f4f6f8'; x.fillRect(0, 0, 512, 200); x.fillStyle = '#2a8a3a'; x.fillRect(0, 0, 512, 46);
  x.fillStyle = '#fff'; x.font = 'bold 30px Arial'; x.textAlign = 'center'; x.fillText('MINUTES WITHOUT AN INCIDENT', 256, 34);
  x.fillStyle = '#b71c1c'; x.font = 'bold 120px Arial Black, Arial'; x.fillText(String(n), 256, 178); incidentSign.t.needsUpdate = true;
}
drawIncidents(0);
const CAMS = [
  ['DOCK', [-1.3, 3.0, 11.6], [-5, 0.5, 9]], ['CONTAM NW', [-6.7, 7.5, -6.7], [2, 0, 3]], ['CONTAM SE', [6.7, 7.5, 6.7], [-2, 0, -3]], ['MICROSCOPES', [-1, 6, 6.5], [-6.3, 0.8, 0]],
  ['LOCKERS', [7.9, 3.1, 3.0], [10, 0.5, -1]], ['RAMP', [9.45, 5.8, -11.5], [9.45, 1, -2.5]], ['MACHINE ROOM', [5.8, UP + 3.6, -21.6], [13, UP, -32]], ['SPAWN', [-9.8, UP + 3.6, -9.3], [-16, UP, -20]],
].map(([name, p, look]) => { const c = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 60); c.position.set(...p); c.lookAt(...look); c.updateMatrixWorld(); const rt = new THREE.WebGLRenderTarget(320, 180); rt.texture.encoding = THREE.sRGBEncoding; return { name, cam: c, rt }; });
const mapCanvas = document.createElement('canvas'); mapCanvas.width = 420; mapCanvas.height = 560;
const mapTex = new THREE.CanvasTexture(mapCanvas); mapTex.encoding = THREE.sRGBEncoding;
let secAlarm = null;
{
  // the camera wall: the north wall, west of the door
  CAMS.forEach((C, i) => {
    const x = -4.55 + (i % 4) * 1.17, y = UP + (i < 4 ? 2.75 : 2.05);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.62), new THREE.MeshBasicMaterial({ map: C.rt.texture })); s.position.set(x, y, CTRL_N + 0.14); scene.add(s);
    const f = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.67, 0.05), M(0x15171a)); f.position.set(x, y, CTRL_N + 0.1); scene.add(f);
    sign(C.name, '#111', '#5fd8ff', x, y - 0.38, CTRL_N + 0.15, 0, 0.9, 0.11);
    const cb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.36), M(0x2a2d33)); cb.position.copy(C.cam.position); cb.quaternion.copy(C.cam.quaternion); scene.add(cb);
  });
  sign('CAMERAS', '#111', '#ff5a4a', -2.8, UP + 3.4, CTRL_N + 0.15, 0, 2, 0.3);
  const map = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.2), new THREE.MeshBasicMaterial({ map: mapTex })); map.rotation.y = Math.PI / 2; map.position.set(-5.12, UP + 2.0, -15.2); scene.add(map);
  // the desk along the windows, looking down into the contamination room
  const desk = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.9, 0.8), M(0x2a2d33)); desk.position.set(0.3, UP + 0.45, -7.9); scene.add(desk); block(-3.9, 4.5, -8.3, -7.5, UP + 0.9, { y0: UP, top: true });
  const ph = new THREE.Group(); ph.position.copy(PHONE).setY(UP + 0.9); scene.add(ph);
  const pb = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 0.25), M(0xb71c1c)); pb.position.y = 0.05; ph.add(pb);
  const hs = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.38, 8), M(0x111111)); hs.rotation.z = Math.PI / 2; hs.position.set(0, 0.14, 0); ph.add(hs);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M(0x111111)); e.position.set(s * 0.18, 0.14, 0); ph.add(e); }
  sign('📞 PHONE', '#b71c1c', '#fff', PHONE.x, UP + 0.65, -8.31, Math.PI, 0.6, 0.15);
  const lp = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.5), M(0x15171a)); lp.position.copy(LOCKPANEL).setY(UP + 0.94); scene.add(lp);
  DOORS.forEach((D, i) => { D.ctlLamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.2), new THREE.MeshBasicMaterial({ color: 0x33ff55 })); D.ctlLamp.position.set(LOCKPANEL.x - 0.85 + i * 0.34, UP + 1.0, LOCKPANEL.z); scene.add(D.ctlLamp); });
  sign('DOOR LOCKS', '#111', '#5fd8ff', LOCKPANEL.x, UP + 0.65, -8.31, Math.PI, 1.2, 0.15);
  const bb = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 18), glow(0xff2020, 0.9)); bb.position.copy(BURNBTN).setY(UP + 0.97); scene.add(bb);
  const cov = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.42), new THREE.MeshPhongMaterial({ color: 0xffd23f, transparent: true, opacity: 0.5 })); cov.position.copy(BURNBTN).setY(UP + 1.12); cov.rotation.x = 0.6; scene.add(cov);
  sign('🔥 INCINERATE CONTAMINATION', '#b71c1c', '#fff', BURNBTN.x, UP + 0.65, -8.31, Math.PI, 1.6, 0.18);
  for (const x of [-2.6, 0.4, 3.3]) { const ch = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.0, 0.55), M(0x111111)); ch.position.set(x, UP + 0.5, -9.2); scene.add(ch); }
  secAlarm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshBasicMaterial({ color: 0x331111 })); secAlarm.position.set(-4.9, UP + 3.5, CTRL_N + 0.3); scene.add(secAlarm);
  sign('CONTROL ROOM', '#333', '#fff', -7.45, UP + 2.95, -13.875 - 0.02, 0, 2.4, 0.36);
}
let camIdx = 0, mapT = 0;
function updateSecurity(dt, t, loose) {
  secAlarm.material.color.setHex(loose.length && Math.sin(t * 10) > 0 ? 0xff2020 : 0x331111);
  for (const D of DOORS) D.ctlLamp.material.color.setHex(D.locked ? 0xff2020 : 0x33ff55);
  drawResults(shift.scans);
  if (!inRoom('CONTROL ROOM', local.pos.x, local.pos.z)) return;
  for (let k = 0; k < 2; k++) { const C = CAMS[camIdx]; camIdx = (camIdx + 1) % CAMS.length; renderer.setRenderTarget(C.rt); renderer.render(scene, C.cam); }
  renderer.setRenderTarget(null);
  mapT -= dt; if (mapT > 0) return; mapT = 0.2;
  const c = mapCanvas.getContext('2d'), W = 420, H = 560, s = Math.min(W / 35, H / 47.6);
  const X = x => (x - LAB.x0) * s, Z = z => (z - LAB.z0) * s;
  c.fillStyle = '#020a10'; c.fillRect(0, 0, W, H);
  for (const [name, x0, x1, z0, z1, fl] of REG) { c.fillStyle = name === 'CONTAMINATION' ? '#3a1216' : fl === 0 ? '#0b2230' : '#123448'; c.fillRect(X(x0), Z(z0), (x1 - x0) * s, (z1 - z0) * s); if (x1 - x0 > 4 && z1 - z0 > 4) { c.fillStyle = '#6fafc8'; c.font = 'bold 10px monospace'; c.fillText(name, X(x0) + 3, Z(z0) + 12); } }
  for (const D of DOORS) { c.fillStyle = D.locked ? '#ff3030' : D.open > 0.5 ? '#5fd85a' : '#ffd23f'; c.fillRect(X(D.home.x) - 4, Z(D.home.z) - 4, 8, 8); }
  for (const m of MACHINES) { c.fillStyle = '#' + m.color.toString(16).padStart(6, '0'); c.fillRect(X(m.x) - 5, Z(m.z) - 5, 10, 10); }
  c.fillStyle = '#5fd85a'; for (const P of PLAYERS.values()) { c.beginPath(); c.arc(X(P.x), Z(P.z), 4, 0, 7); c.fill(); }
  for (const it of loose) { c.fillStyle = Math.sin(t * 8) > 0 ? '#ff3030' : '#ffd23f'; c.beginPath(); c.arc(X(it.x), Z(it.z), 3 + 3 * (it.size || 1), 0, 7); c.fill(); }
  c.fillStyle = loose.length ? '#ff5a4a' : '#5fd85a'; c.font = 'bold 18px monospace'; c.fillText(loose.length ? '⚠ ' + loose.length + ' GOO LOOSE' : 'ALL CONTAINED', 10, H - 12);
  mapTex.needsUpdate = true;
}

// ---------- equipment and props ----------
const DISPLAY = [], BEACONS = [];
function animDecor(t) {
  for (const d of DISPLAY) { d.g.position.y = d.y + 1.3 + Math.sin(t * 0.8 + d.x) * 0.3; d.g.rotation.y = t * 0.3 + d.z; const u = d.g.userData; const w = Math.sin(t * 3 + d.x) * 0.06; u.body.scale.set(1 + w, 0.75 - w, 1 + w); }
  const alarm = CONTAM.burn > 0 || [...items.values()].some(it => !it.cr && !it.bin && !it.locked);
  for (const b of BEACONS) b.material.color.setHex(alarm && Math.sin(t * 9 + b.position.x) > 0 ? 0xff2020 : 0x441111);
}
function decorate() {
  const add = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); return o; };
  const box = (x, y, z, w, h, d, col, ry = 0) => add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof col === 'number' ? M(col) : col), x, y, z, ry);
  const solid = (x, z, w, d, h, y = 0) => block(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h, y ? { y0: y } : undefined);
  const beaker = (x, y, z, col) => {
    const g = new THREE.Group(), hgt = rand(0.15, 0.3);
    const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, hgt, 10, 1, true), new THREE.MeshPhongMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.35, side: THREE.DoubleSide, shininess: 100 })); gl.position.y = hgt / 2;
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, hgt * 0.55, 10), glow(col, 0.6)); liq.position.y = hgt * 0.28;
    g.add(gl, liq); return add(g, x, y, z);
  };
  const cabinetBox = (x, z, w, h, d, col, label, ry = 0, glowCol, y = 0) => {
    const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(col)); b.position.y = h / 2; g.add(b);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.6, h * 0.35), glowCol ? glow(glowCol, 0.5) : new THREE.MeshPhongMaterial({ color: 0x9fc8e0, transparent: true, opacity: 0.5 })); win.position.set(0, h * 0.62, d / 2 + 0.005); g.add(win);
    if (label) { const l = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, 0.16), new THREE.MeshBasicMaterial({ map: labelTex(label, '#1d3557', '#fff', 512, 82, 'bold 40px Arial') })); l.position.set(0, h - 0.12, d / 2 + 0.006); g.add(l); }
    add(g, x, y, z, ry); const side = Math.abs(Math.sin(ry)) > 0.5; block(x - (side ? d : w) / 2, x + (side ? d : w) / 2, z - (side ? w : d) / 2, z + (side ? w : d) / 2, y + h, y ? { y0: y } : undefined);
  };
  const cylinders = (x, z, n, y = 0) => { for (let i = 0; i < n; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.5, 12), M(pick([0x2a8a3a, 0x1d3557, 0xb71c1c, 0x777777]))); add(c, x + i * 0.35, y + 0.75, z); } block(x - 0.2, x + n * 0.35 - 0.15, z - 0.2, z + 0.2, y + 1.6, y ? { y0: y } : undefined); };
  const stripe = (x, z, w, d, y = 0) => { const t = hazardTex.clone(); t.needsUpdate = true; t.repeat.set(w / 1.2, 1); const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: t })); p.rotation.x = -Math.PI / 2; p.position.set(x, y + 0.008, z); scene.add(p); };
  const tank = (x, z, t, y = 0) => {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.35, 20), M(0x2a2d33)); add(base, x, y + 0.18, z);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.2, 20), M(0x2a2d33)); add(cap, x, y + 2.75, z);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 2.3, 20), new THREE.MeshPhongMaterial({ color: 0x9fd8e0, transparent: true, opacity: 0.25, shininess: 120, depthWrite: false })); add(water, x, y + 1.5, z);
    const g = buildGoo(t); add(g, x, y + 1.2, z); DISPLAY.push({ g, x, z, t, y }); solid(x, z, 1.6, 1.6, 3, y);
  };
  const beacon = (x, y, z) => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0x441111 })); add(b, x, y, z); BEACONS.push(b); };
  // B: RECEIVING DOCK
  for (const [x, z] of [[-2.0, 8.6], [-5.2, 8.3]]) { box(x, 0.07, z, 1.1, 0.14, 0.9, 0xb08a58); for (let k = 0; k < 2; k++) box(x + rand(-0.15, 0.15), 0.14 + 0.32 + k * 0.64, z, 0.64, 0.64, 0.64, 0x9a7a4a, rand(-0.3, 0.3)); solid(x, z, 1.1, 0.9, 1.5); }
  sign('RECEIVING DOCK', '#b71c1c', '#fff', -3.5, 2.9, 7.67, 0, 2.6, 0.4);
  // A: CONTAMINATION (two stories)
  tank(5.5, -5.5, 'phantom'); tank(5.5, 5.5, 'glow'); tank(-1.5, 5.6, 'toxic');
  cabinetBox(2.5, -6.4, 1.6, 2.2, 0.9, 0xdfe3e6, 'BIOSAFETY CABINET', 0);
  for (const x of [0.3, -1.2]) cabinetBox(x, -6.5, 1.0, 1.9, 0.8, 0xc8ccd0, 'INCUBATOR', 0, 0xffb040);
  for (const [x, z] of [[-2, -2], [2, 2], [0, 0]]) { const dr = new THREE.Mesh(new THREE.CircleGeometry(0.25, 14), M(0x222222)); dr.rotation.x = -Math.PI / 2; add(dr, x, 0.006, z); }
  sign('🔥 ROOM INCINERATION · LEAVE WHEN THE ALARM SOUNDS', '#b71c1c', '#fff', 0, 5.0, 6.86, Math.PI, 5, 0.4);
  sign('☣ CONTAMINATION', '#7a1a1a', '#fff', 7.84, 2.95, 0, Math.PI / 2, 2.6, 0.36);
  stripe(6.2, 0, 3.6, 0.25); beacon(6.8, 6.5, -6.8); beacon(-6.8, 6.5, 6.8); beacon(6.8, 6.5, 6.8);
  // C: LOCKER ROOM
  for (let i = 0; i < 5; i++) { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2, 0.5), M(pick([0x5a6a7a, 0x4a5a6a]))); b.position.y = 1; g.add(b); add(g, 8.3 + i * 0.6, 0, 2.85, Math.PI); }
  block(8.0, 11.0, 2.6, 3.15, 2);
  box(9.2, 0.22, 0.4, 0.4, 0.44, 2.4, 0x6b4a2e); solid(9.2, 0.4, 0.4, 2.4, 0.44);
  sign('▲ RAMP TO THE TOP FLOOR', '#333', '#fff', 9.45, 2.6, -2.2, Math.PI, 1.6, 0.3);
  // D: CONTROL ROOM extras
  if (PREFAB.breaker) { const b = PREFAB.breaker.clone(); add(b, 5.1, UP + 0.9, -13, -Math.PI / 2); }
  beacon(0, UP + 3.6, -7.2);
  // E: SPAWN (the break room)
  box(-12.0, UP + 0.25, -10.1, 2.4, 0.5, 0.9, 0x7a2a2a); box(-12.0, UP + 0.75, -9.75, 2.4, 0.6, 0.2, 0x7a2a2a); solid(-12, -10.0, 2.4, 1.0, 1, UP);
  box(-16.0, UP + 0.75, -14.0, 1.6, 0.06, 1.0, 0xdfe3e6); for (const [dx, dz] of [[-0.7, -0.4], [0.7, -0.4], [-0.7, 0.4], [0.7, 0.4]]) box(-16 + dx, UP + 0.37, -14 + dz, 0.05, 0.74, 0.05, 0x555555); solid(-16, -14, 1.6, 1.0, 0.8, UP);
  box(-17.4, UP + 0.95, -18.0, 0.7, 1.9, 0.7, 0xeeeeee); solid(-17.4, -18, 0.7, 0.7, 1.9, UP);
  sign('DO NOT STORE SAMPLES IN HERE', '#b71c1c', '#fff', -17.04, UP + 1.3, -18, Math.PI / 2, 0.6, 0.18);
  for (let i = 0; i < 6; i++) { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2, 0.5), M(pick([0x5a6a7a, 0x4a5a6a]))); b.position.y = 1; g.add(b); add(g, -17.5, UP, -12 - i * 0.6, Math.PI / 2); }
  block(-17.85, -17.2, -15.4, -11.6, UP + 2, { y0: UP });
  sign('SPAWN · SHIFT STARTS HERE', '#2f5f8a', '#fff', -13.7, UP + 3.2, -22.1, 0, 3, 0.4);
  sign('▶ CONTROL ROOM', '#333', '#fff', -9.7, UP + 2.4, -10.75, -Math.PI / 2, 1.8, 0.3);
  // F: MACHINE ROOM
  for (const m of MACHINES) { if (m.bx) { stripe(m.x - m.bx * 1.45, m.z, 0.25, BIN * 2 + 1, m.y); } else { stripe(m.x, m.z - m.bz * 1.45, BIN * 2 + 1, 0.25, m.y); } }
  cylinders(9.5, -21.75, 4, UP);
  tank(11.4, -28.6, 'crystal', UP);
  sign('MACHINE ROOM · DISPOSAL', '#b71c1c', '#fff', 11.4, UP + 3.3, -21.48, Math.PI, 3.4, 0.45);
  for (const [y, r, col] of [[UP + 3.5, 0.1, 0x2a8a3a], [UP + 3.3, 0.07, 0xd8a800]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 11.4, 10), new THREE.MeshStandardMaterial({ color: col, metalness: 0.5, roughness: 0.4 })); p.rotation.z = Math.PI / 2; add(p, 11.4, y, -35.45); }
  beacon(16.9, UP + 3.5, -21.6); beacon(5.8, UP + 3.5, -35.5);
  // halls
  sign('▼ CONTROL ROOM', '#333', '#fff', 1.75, UP + 2.6, -26.1, 0, 2, 0.3);
  sign('MACHINE ROOM ▶', '#b71c1c', '#fff', 3.6, UP + 2.6, -26.1, 0, 2, 0.3);
  if (PREFAB.hazmat) for (const g of SUIT_RACK) { g.children.forEach(c => c.visible = false); const s = PREFAB.hazmat(); s.rotation.y = Math.PI / 2; g.add(s); }
  if (EMPTY_MAP) { for (let i = SHELL_END; i < scene.children.length; i++) if (!scene.children[i].isLight && (BARE_MAP ? !(scene.children[i].userData.door || scene.children[i].userData.bare) : !scene.children[i].userData.keep)) scene.children[i].visible = false; if (BARE_MAP) { CONTROLS.length = 0; ROD.mesh.holder.userData.bare = true; ROD.mesh.holder.visible = true; } const kept = WALLS.filter((w, i) => i < SHELL_WALLS || (w.keep && (!BARE_MAP || w.doorPart))); WALLS.length = 0; WALLS.push(...kept); if (BARE_MAP && DRESSING) buildFuelStore(); }
}
