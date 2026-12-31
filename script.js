const $ = id => document.getElementById(id);
if (!window.THREE) { $('msg').textContent = 'Three.js load une nae. Internet connection eka balala refresh karanna.'; throw new Error('no three'); }
const T = THREE, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
let renderer;
try { renderer = new T.WebGLRenderer({ antialias: true }); }
catch (e) { $('msg').textContent = 'Mee browser eke WebGL wada karanne nae.'; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.toneMapping = T.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
const scene = new T.Scene();
scene.fog = new T.Fog(0x283055, 40, 190);
scene.background = scene.fog.color;
const camera = new T.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 400);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const hemi = new T.HemisphereLight(0x9fb6ff, 0x33251f, 0.8);
const sun = new T.DirectionalLight(0xffd2a1, 1.1);
sun.position.set(30, 60, 20); sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60 });
sun.shadow.mapSize.set(1024, 1024);
scene.add(hemi, sun, sun.target);

const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.35, ...o });
function mesh(geo, m, x, y, z, parent = scene) {
  const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
}
const box = (w, h, d, m, x, y, z, p) => mesh(new T.BoxGeometry(w, h, d), m, x, y, z, p);
const ball = (r, m, x, y, z, p) => mesh(new T.SphereGeometry(r, 16, 12), m, x, y, z, p);

// City
box(240, 1, 240, mat(0x30343f, { roughness: 0.9 }), 0, -0.5, 0);
const walls = [], glass = mat(0xffdf8a, { emissive: 0xffb347, emissiveIntensity: 0.7 });
for (let x = -96; x <= 96; x += 24) for (let z = -96; z <= 96; z += 24) {
  if (Math.abs(x) < 30 && Math.abs(z) < 30) continue;
  const h = 10 + Math.random() * 34, w = 10 + Math.random() * 4;
  box(w, h, w, mat([0x46557a, 0x6b5b73, 0x3d6670][Math.random() * 3 | 0]), x, h / 2, z);
  for (let y = 3; y < h - 1; y += 4) box(w + 0.1, 0.5, w + 0.1, glass, x, y, z);
  walls.push({ x, z, r: w / 2, h });
}

// Characters built from primitive shapes
function figure(body, trim, scale = 1) {
  const g = new T.Group(), a = mat(body), b = mat(trim, { metalness: 0.7 });
  box(1, 1.2, 0.6, a, 0, 1.8, 0, g); box(0.5, 0.3, 0.65, b, 0, 2, 0, g);
  ball(0.36, b, 0, 2.75, 0, g);
  const limb = (x, y, w, m) => { const p = new T.Group(); p.position.set(x, y, 0); box(w, 1.15, w, m, 0, -0.55, 0, p); g.add(p); return p; };
  g.limbs = [limb(-0.68, 2.35, 0.3, b), limb(0.68, 2.35, 0.3, a), limb(-0.27, 1.2, 0.38, a), limb(0.27, 1.2, 0.38, b)];
  g.scale.setScalar(scale); scene.add(g); return g;
}
function animate(f, t, moving, strike) {
  const s = moving ? Math.sin(t * 10) * 0.8 : 0;
  f.limbs[0].rotation.x = s; f.limbs[1].rotation.x = strike > 0 ? -1.8 : -s;
  f.limbs[2].rotation.x = -s; f.limbs[3].rotation.x = s;
}

const HEROES = [
  { name: 'Astra', c: [0xc8334a, 0xffd166], hp: 110, speed: 13, dmg: 18, reach: 30, fly: true, size: 1 },
  { name: 'Torvan', c: [0x2f4a8a, 0xbfd7ff], hp: 140, speed: 11, dmg: 30, reach: 5, size: 1.1 },
  { name: 'Brakk', c: [0x3f8f5f, 0x5a3f7a], hp: 200, speed: 10, dmg: 45, reach: 5.5, size: 1.5 }
];

let audio;
function sound(freq, dur = 0.12, type = 'square', vol = 0.05) {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain(), n = audio.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, n); o.frequency.exponentialRampToValueAtTime(freq / 3, n + dur);
  g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(0.001, n + dur);
  o.connect(g); g.connect(audio.destination); o.start(); o.stop(n + dur);
}

let hero, H, foes = [], shots = [], fx = [], boss, stage, running = false, time = 0;
let yaw = 0, pitch = 0.3, aim = false, cool = {}, strike = 0;
const keys = {};

function burst(pos, color, n = 14, size = 0.18) {
  const m = new T.MeshBasicMaterial({ color });
  for (let i = 0; i < n; i++) {
    const p = ball(size, m, pos.x, pos.y, pos.z);
    p.castShadow = false;
    fx.push({ p, life: 0.6, v: V(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(18) });
  }
}
function beam(a, b, color) {
  const d = b.clone().sub(a);
  const p = mesh(new T.CylinderGeometry(0.12, 0.12, d.length(), 6), new T.MeshBasicMaterial({ color }), 0, 0, 0);
  p.position.copy(a).addScaledVector(d, 0.5);
  p.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  fx.push({ p, life: 0.15, v: V() });
}

function spawn(n, elite) {
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    const f = figure(elite ? 0x552233 : 0x555b66, 0xff5533, elite ? 1.25 : 0.9);
    f.position.set(Math.sin(a) * 26, 0, Math.cos(a) * 26);
    foes.push({ f, hp: elite ? 110 : 50, cd: 1 + Math.random(), elite });
  }
}
function spawnBoss() {
  const f = figure(0x3b4048, 0x8d99a6, 2.2);
  f.position.set(0, 0, -24);
  const shield = ball(2.2, new T.MeshBasicMaterial({ color: 0x4dff88, transparent: true, opacity: 0.25 }), 0, 1.7, 0, f);
  shield.castShadow = false;
  boss = { f, shield, hp: 900, max: 900, cd: 2, tp: 5, phase: 1, isBoss: true };
  foes.push(boss); $('boss').hidden = false; sound(110, 1.2, 'sawtooth', 0.15);
}
function nextStage() {
  stage++;
  if (stage === 1) { spawn(6); $('goal').textContent = 'Mission 1: nagaraye drones 6 parajaya karanna'; }
  else if (stage === 2) { spawn(5, true); spawn(4); $('goal').textContent = 'Mission 2: elite hamudawa nawaththanna'; }
  else if (stage === 3) { spawnBoss(); $('goal').textContent = 'Mission 3: Vorgath ge shield eka off wena welawata gahanna'; }
  else end('Dinum! Vorgath parada una.');
  H.life = Math.min(H.hp, H.life + 50);
}
function start(i) {
  foes.forEach(e => scene.remove(e.f)); shots.concat(fx).forEach(s => scene.remove(s.p));
  if (hero) scene.remove(hero);
  foes = []; shots = []; fx = []; boss = null; stage = 0; cool = {}; $('boss').hidden = true;
  H = { ...HEROES[i], id: i, life: HEROES[i].hp, energy: 100, vy: 0 };
  hero = figure(H.c[0], H.c[1], H.size); hero.position.set(0, 0, 10);
  yaw = 0; $('who').textContent = H.name; nextStage(); play();
}
function play() {
  audio = audio || new (window.AudioContext || window.webkitAudioContext)();
  audio.resume(); running = true; $('menu').hidden = true;
  try { const p = renderer.domElement.requestPointerLock(); if (p) p.catch(() => {}); } catch (e) {}
}
function pause() { running = false; $('menu').hidden = false; $('resume').hidden = false; $('msg').textContent = 'Pause karala.'; }
function end(text) { running = false; document.exitPointerLock(); $('menu').hidden = false; $('resume').hidden = true; $('msg').textContent = text; }

const chest = o => o.position.clone().add(V(0, 2 * o.scale.y, 0));
function hurt(e, dmg) {
  if (e.isBoss && e.shield.visible) { sound(900, 0.08, 'sine'); return; }
  e.hp -= dmg; burst(chest(e.f), 0xffcc55, 6); sound(180);
  if (e.hp > 0) return;
  burst(chest(e.f), 0xff6622, 30, 0.35); sound(90, 0.5, 'sawtooth', 0.1);
  scene.remove(e.f); foes.splice(foes.indexOf(e), 1);
  if (e.isBoss) { boss = null; $('boss').hidden = true; }
}
function nearest(range) {
  let best, d = range;
  for (const e of foes) { const n = e.f.position.distanceTo(hero.position); if (n < d) { d = n; best = e; } }
  return best;
}
function attack(kind) {
  if (!running || cool[kind] > 0) return;
  const cost = { light: 0, heavy: 15, special: 40 }[kind];
  if (H.energy < cost) return;
  H.energy -= cost; cool[kind] = { light: 0.35, heavy: 1, special: 3 }[kind]; strike = 0.25;
  const mult = kind === 'heavy' ? 2 : 1, target = nearest(kind === 'special' ? 35 : H.reach);
  if (target) hero.rotation.y = Math.atan2(target.f.position.x - hero.position.x, target.f.position.z - hero.position.z);
  if (kind === 'special') {
    if (H.id === 0) foes.slice().sort((a, b) => a.f.position.distanceTo(hero.position) - b.f.position.distanceTo(hero.position)).slice(0, 5).forEach(e => { beam(chest(hero), chest(e.f), 0xffd166); hurt(e, 55); });
    if (H.id === 1) foes.slice().forEach(e => { if (e.f.position.distanceTo(hero.position) < 30) { beam(e.f.position.clone().add(V(0, 45, 0)), chest(e.f), 0xbfe4ff); hurt(e, 60); } });
    if (H.id === 2) { burst(hero.position, 0xb98a5a, 60, 0.5); foes.slice().forEach(e => { if (e.f.position.distanceTo(hero.position) < 16) hurt(e, 90); }); }
    sound(60, 0.8, 'sawtooth', 0.15);
  } else {
    sound(H.fly ? 700 : 250);
    if (target) { if (H.fly) beam(chest(hero), chest(target.f), 0x66e0ff); hurt(target, H.dmg * mult); }
  }
}
function damage(n) {
  H.life -= keys.KeyC ? n * 0.25 : n; sound(120, 0.15);
  if (H.life <= 0) { H.life = 0; end('Parada una. Hero kenek thorala aayemath try karanna.'); }
}
function collide(p) {
  for (const w of walls) {
    const dx = p.x - w.x, dz = p.z - w.z, r = w.r + 0.8;
    if (p.y < w.h && Math.abs(dx) < r && Math.abs(dz) < r) {
      if (Math.abs(dx) > Math.abs(dz)) p.x = w.x + Math.sign(dx) * r; else p.z = w.z + Math.sign(dz) * r;
    }
  }
  p.x = T.MathUtils.clamp(p.x, -115, 115); p.z = T.MathUtils.clamp(p.z, -115, 115);
}

function update(dt) {
  time += dt; strike -= dt;
  for (const k in cool) cool[k] -= dt;
  H.energy = Math.min(100, H.energy + 9 * dt);
  const f = +!!keys.KeyW - +!!keys.KeyS, r = +!!keys.KeyD - +!!keys.KeyA;
  const move = V(-Math.sin(yaw) * f + Math.cos(yaw) * r, 0, -Math.cos(yaw) * f - Math.sin(yaw) * r);
  if (move.lengthSq()) {
    move.normalize(); hero.position.addScaledVector(move, H.speed * (keys.ShiftLeft ? 1.7 : 1) * dt);
    hero.rotation.y = Math.atan2(move.x, move.z);
  }
  if (H.fly && keys.Space) H.vy = 10;
  else { if (keys.Space && hero.position.y <= 0) H.vy = H.id === 2 ? 22 : 13; H.vy -= 28 * dt; }
  hero.position.y = T.MathUtils.clamp(hero.position.y + H.vy * dt, 0, 45);
  collide(hero.position); animate(hero, time, move.lengthSq(), strike);

  for (const e of foes.slice()) {
    const p = e.f.position, to = hero.position.clone().sub(p), dist = Math.hypot(to.x, to.z);
    e.f.rotation.y = Math.atan2(to.x, to.z); e.cd -= dt;
    const keep = e.isBoss ? 14 : e.elite ? 9 : 2.5;
    if (dist > keep) { p.x += to.x / dist * (e.elite ? 6 : 5) * dt; p.z += to.z / dist * (e.elite ? 6 : 5) * dt; collide(p); }
    animate(e.f, time, dist > keep, e.cd < 0.3 ? 1 : 0);
    if (e.isBoss) {
      e.phase = e.hp > 600 ? 1 : e.hp > 300 ? 2 : 3;
      e.shield.visible = time % 8 < 4.5;
      e.tp -= dt;
      if (e.tp < 0) { burst(chest(e.f), 0x4dff88); p.set(hero.position.x + (Math.random() - 0.5) * 30, 0, hero.position.z + (Math.random() - 0.5) * 30); collide(p); burst(chest(e.f), 0x4dff88); e.tp = 8 - e.phase * 1.5; }
    }
    if (e.cd > 0) continue;
    if (e.elite || e.isBoss) {
      const n = e.isBoss ? e.phase * 2 - 1 : 1;
      for (let i = 0; i < n; i++) {
        const v = chest(hero).sub(chest(e.f)).normalize().applyAxisAngle(V(0, 1, 0), (i - (n - 1) / 2) * 0.2).multiplyScalar(22);
        const s = ball(0.4, new T.MeshBasicMaterial({ color: e.isBoss ? 0x4dff88 : 0xff5533 }), 0, 0, 0);
        s.position.copy(chest(e.f)); shots.push({ p: s, v, life: 3 });
      }
      sound(400, 0.2, 'sawtooth', 0.03); e.cd = e.isBoss ? 2 - e.phase * 0.3 : 2.5;
    } else if (dist < 3.5 && Math.abs(to.y) < 3) { damage(7); e.cd = 1.3; }
  }
  for (const list of [shots, fx]) for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i]; s.life -= dt; s.p.position.addScaledVector(s.v, dt);
    const hit = list === shots && s.p.position.distanceTo(chest(hero)) < 1.6;
    if (hit) damage(10);
    if (hit || s.life <= 0) { scene.remove(s.p); s.p.geometry.dispose(); list.splice(i, 1); }
  }
  if (running && !foes.length) nextStage();
  const day = (Math.sin(time / 30) + 1) / 2;
  scene.fog.color.setHSL(0.62, 0.45, 0.08 + day * 0.35); sun.intensity = 0.35 + day;
  $('hp').style.width = H.life / H.hp * 100 + '%'; $('en').style.width = H.energy + '%';
  if (boss) $('bhp').style.width = Math.max(0, boss.hp / boss.max * 100) + '%';
}

const rainGeo = new T.BufferGeometry(), drops = new Float32Array(3000);
for (let i = 0; i < 3000; i += 3) drops.set([(Math.random() - 0.5) * 80, Math.random() * 40, (Math.random() - 0.5) * 80], i);
rainGeo.setAttribute('position', new T.BufferAttribute(drops, 3));
const rain = new T.Points(rainGeo, new T.PointsMaterial({ color: 0xaac4ff, size: 0.12 }));
scene.add(rain);

function follow() {
  const t = hero ? hero.position : V(), d = aim ? 7 : 13;
  camera.position.set(t.x + Math.sin(yaw) * Math.cos(pitch) * d, t.y + 3 + Math.sin(pitch) * d, t.z + Math.cos(yaw) * Math.cos(pitch) * d);
  camera.lookAt(t.x, t.y + 3, t.z);
  sun.position.set(t.x + 30, 60, t.z + 20); sun.target.position.copy(t);
  rain.position.set(t.x, 0, t.z);
}
const clock = new T.Clock();
(function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (running) {
    update(dt);
    for (let i = 1; i < 3000; i += 3) drops[i] = (drops[i] - 30 * dt + 40) % 40;
    rainGeo.attributes.position.needsUpdate = true;
  }
  follow(); renderer.render(scene, camera);
})();

document.querySelectorAll('[data-h]').forEach(b => b.onclick = () => start(+b.dataset.h));
$('resume').onclick = play;
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Space' && running) e.preventDefault();
  if (e.code === 'KeyF') attack('heavy');
  if (e.code === 'KeyQ') attack('special');
  if (e.code === 'Escape' && running) pause();
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
addEventListener('mousemove', e => {
  if (!running || (!document.pointerLockElement && !e.buttons)) return;
  yaw -= e.movementX * 0.003;
  pitch = T.MathUtils.clamp(pitch + e.movementY * 0.003, 0, 1.2);
});
renderer.domElement.addEventListener('mousedown', e => { if (e.button === 0) attack('light'); if (e.button === 2) aim = true; });
addEventListener('mouseup', e => { if (e.button === 2) aim = false; });
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && running) pause(); });
