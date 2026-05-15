import React, { useEffect, useRef, useState } from "react";

/* ===========================================================
   WASTELAND RAIDER v3 — 2-player split-screen co-op
   =========================================================== */

const WORLD_W = 3200;
const WORLD_H = 2400;
const VIEW_W = 1280;
const VIEW_H = 720;

const WEAPONS = {
  1: { name: "Pistol",  dmg: 12, fireRate: 280, bulletSpeed: 9,  spread: 0.04, ammo: Infinity, color: "#f4ead0", size: 3, pierce: 0,
       sprite: { len: 16, w: 4, grip: true, mag: false, scope: false, tone: 400 } },
  2: { name: "AK-47",   dmg: 14, fireRate: 95,  bulletSpeed: 11, spread: 0.10, ammo: 90, color: "#ffae3a", size: 3, pierce: 0,
       sprite: { len: 26, w: 5, grip: true, mag: true,  scope: false, tone: 220 } },
  3: { name: "RPG",     dmg: 90, fireRate: 900, bulletSpeed: 7,  spread: 0,    ammo: 6,  color: "#e85d3a", size: 6, pierce: 0, explosive: true, radius: 90,
       sprite: { len: 30, w: 9, grip: true, mag: false, scope: false, tube: true, tone: 90 } },
  4: { name: "Shotgun", dmg: 9,  fireRate: 520, bulletSpeed: 10, spread: 0.35, ammo: 24, color: "#fff066", size: 3, pierce: 0, pellets: 6,
       sprite: { len: 24, w: 6, grip: true, mag: false, scope: false, twin: true, tone: 140 } },
  5: { name: "Sniper",  dmg: 80, fireRate: 700, bulletSpeed: 18, spread: 0,    ammo: 12, color: "#2af0ff", size: 4, pierce: 3,
       sprite: { len: 32, w: 4, grip: true, mag: true,  scope: true,  tone: 600 } },
  6: { name: "SMG",     dmg: 7,  fireRate: 55,  bulletSpeed: 10, spread: 0.14, ammo: 120, color: "#c8ff2a", size: 2, pierce: 0,
       sprite: { len: 18, w: 4, grip: true, mag: true,  scope: false, tone: 320 } },
};

const cloneAmmo = () => {
  const a = {};
  for (const k of Object.keys(WEAPONS)) a[k] = WEAPONS[k].ammo === Infinity ? Infinity : WEAPONS[k].ammo;
  return a;
};

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };

const TERRAIN = (() => {
  const cells = 80, data = [];
  for (let y = 0; y < cells; y++) {
    const row = [];
    for (let x = 0; x < cells; x++) {
      const nx = x / cells, ny = y / cells;
      const n = Math.sin(nx * 6.28 * 3) * Math.cos(ny * 6.28 * 2) + Math.sin((nx + ny) * 6.28 * 5) * 0.5;
      row.push(n);
    }
    data.push(row);
  }
  return { cells, data };
})();

const WATER_POOLS = [
  { x: 600,  y: 500,  r: 260 },
  { x: 2400, y: 1700, r: 320 },
  { x: 1200, y: 1900, r: 180 },
  { x: 2600, y: 600,  r: 220 },
];

const ROADS = [
  { x1: 0,    y1: 920,  x2: WORLD_W, y2: 1140, w: 110 },
  { x1: 1500, y1: 0,    x2: 1820,    y2: WORLD_H, w: 90 },
  { x1: 200,  y1: 2000, x2: WORLD_W - 300, y2: 2200, w: 70 },
];

const isFarFromSpawns = (x, y) => {
  if (Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) < 110) return false;
  if (Math.hypot(x - 1500, y - 1100) < 110) return false; // NPC
  if (Math.hypot(x - 1700, y - 1200) < 130) return false; // CAR
  for (const w of WATER_POOLS) if (Math.hypot(x - w.x, y - w.y) < w.r + 40) return false;
  return true;
};

const generateProps = () => {
  const props = [];
  const tryAdd = (type, count, opts = {}) => {
    let added = 0, tries = 0;
    while (added < count && tries < count * 12) {
      tries++;
      const x = rand(50, WORLD_W - 50);
      const y = rand(50, WORLD_H - 50);
      if (!isFarFromSpawns(x, y)) continue;
      // avoid overlapping
      let bad = false;
      for (const p of props) if (Math.hypot(p.x - x, p.y - y) < 36) { bad = true; break; }
      if (bad) continue;
      props.push({ x, y, type, angle: rand(0, Math.PI * 2), ...opts });
      added++;
    }
  };
  tryAdd("wreck", 26, { solid: true, blockR: 22 });
  tryAdd("rock",  38, { solid: true, blockR: 12 });
  tryAdd("cactus", 55, { solid: true, blockR: 7 });
  tryAdd("barrel", 22, { hp: 1, r: 12, maxHp: 1, solid: true, blockR: 11 });
  tryAdd("crate", 18,  { hp: 25, r: 12, maxHp: 25, solid: true, blockR: 12 });
  tryAdd("skull", 22);
  tryAdd("tent",  9, { solid: true, blockR: 16 });
  tryAdd("tower", 6, { solid: true, blockR: 14 });
  tryAdd("tirepile", 14, { solid: true, blockR: 11 });
  tryAdd("sign",  5);
  return props;
};

const generateTumbleweeds = () => {
  const arr = [];
  for (let i = 0; i < 14; i++) {
    arr.push({
      x: rand(0, WORLD_W), y: rand(0, WORLD_H),
      vx: rand(0.9, 1.9), vy: rand(-0.5, 0.5),
      rot: rand(0, Math.PI * 2), rotV: rand(0.04, 0.09), r: rand(9, 14),
    });
  }
  return arr;
};

const generateCritters = () => {
  const arr = [];
  for (let i = 0; i < 22; i++) {
    arr.push({
      x: rand(80, WORLD_W - 80), y: rand(80, WORLD_H - 80),
      vx: 0, vy: 0,
      kind: Math.random() < 0.5 ? "rat" : "lizard",
      restT: rand(0, 2500), runT: 0,
      dir: rand(0, Math.PI * 2),
      anim: 0,
    });
  }
  return arr;
};

const generateVultures = () => {
  const arr = [];
  for (let i = 0; i < 5; i++) {
    arr.push({
      cx: rand(500, WORLD_W - 500), cy: rand(400, WORLD_H - 400),
      angle: rand(0, Math.PI * 2),
      radius: rand(140, 240),
      speed: rand(0.0025, 0.0055) * (Math.random() < 0.5 ? 1 : -1),
      wingOff: rand(0, 10),
      driftX: rand(-0.05, 0.05), driftY: rand(-0.05, 0.05),
    });
  }
  return arr;
};

const CAR = { x: 1700, y: 1200, w: 70, h: 38, hp: 200, maxHp: 200 };
const NPC = {
  x: 1500, y: 1100, r: 14, name: "OLD MILES",
  lines: [
    "Bosses come every 5 waves. Save your RPG.",
    "Between waves you pick a perk. Choose well.",
    "Tank enemies hit hard. Kite them with the SMG.",
    "Bombers explode on death. Don't stand close.",
    "Bring a friend. Plug a second pad and they'll join.",
  ],
};

const UPGRADES_POOL = [
  { id: "hp",        name: "VITALITY",       desc: "+25 max HP and full heal (both players)", apply: (s) => { s.players.forEach(p => { if (!p) return; p.maxHp += 25; p.hp = p.maxHp; }); } },
  { id: "dmg",       name: "HOLLOW POINTS",  desc: "+15% damage on all weapons",              apply: (s) => { s.upgrades.dmgMult *= 1.15; } },
  { id: "rate",      name: "TRIGGER FINGER", desc: "+15% fire rate",                          apply: (s) => { s.upgrades.fireRateMult *= 0.87; } },
  { id: "speed",     name: "ADRENALINE",     desc: "+12% movement speed",                     apply: (s) => { s.upgrades.speedMult *= 1.12; } },
  { id: "regen",     name: "BLOOD CLOTTING", desc: "Regenerate 1.5 HP / second",              apply: (s) => { s.upgrades.regen += 1.5; } },
  { id: "lifesteal", name: "VAMPIRIC ROUNDS",desc: "Heal 6% of damage dealt",                 apply: (s) => { s.upgrades.lifesteal += 0.06; } },
  { id: "pierce",    name: "RAILGUN MOD",    desc: "+1 pierce on all bullets",                apply: (s) => { s.upgrades.pierceBonus += 1; } },
  { id: "multi",     name: "SPLIT SHOT",     desc: "+1 extra projectile",                     apply: (s) => { s.upgrades.multishot += 1; } },
  { id: "boom",      name: "DEMOLISHER",     desc: "+40% explosive radius and damage",        apply: (s) => { s.upgrades.explosiveMult *= 1.4; } },
  { id: "ammo",      name: "SCAVENGER",      desc: "Refill all weapons to full ammo",         apply: (s) => { for (const k of Object.keys(WEAPONS)) if (s.ammo[k] !== Infinity) s.ammo[k] = WEAPONS[k].ammo; } },
  { id: "armor",     name: "PLATING",        desc: "-20% damage taken",                       apply: (s) => { s.upgrades.armor += 0.2; } },
  { id: "ice",       name: "FROST ROUNDS",   desc: "Bullets slow enemies briefly",            apply: (s) => { s.upgrades.slow = true; } },
];

/* ---------- Audio ---------- */
class AudioKit {
  constructor() { this.ctx = null; this.master = null; this.musicGain = null; this.sfxGain = null; this.ambient = null; this.muted = false; }
  ensure() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.55; this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.18; this.musicGain.connect(this.master);
      this.sfxGain   = this.ctx.createGain(); this.sfxGain.gain.value   = 0.6;  this.sfxGain.connect(this.master);
    } catch (e) {}
  }
  resume() { this.ensure(); if (this.ctx && this.ctx.state === "suspended") this.ctx.resume(); }
  setMuted(m) { this.ensure(); if (!this.master) return; this.muted = m; this.master.gain.value = m ? 0 : 0.55; }
  beep({ freq = 440, dur = 0.08, type = "square", vol = 0.4, slide = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  noise({ dur = 0.1, vol = 0.4, hp = 800, lp = 4000 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const hpF = this.ctx.createBiquadFilter(); hpF.type = "highpass"; hpF.frequency.value = hp;
    const lpF = this.ctx.createBiquadFilter(); lpF.type = "lowpass";  lpF.frequency.value = lp;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(hpF).connect(lpF).connect(g).connect(this.sfxGain);
    src.start(t);
  }
  shot(tone) { this.beep({ freq: tone, dur: 0.06, type: "square", vol: 0.2, slide: -tone * 0.6 }); this.noise({ dur: 0.05, vol: 0.15, hp: 600, lp: 3000 }); }
  hit() { this.noise({ dur: 0.07, vol: 0.16, hp: 200, lp: 1800 }); }
  death() { this.beep({ freq: 220, dur: 0.18, type: "sawtooth", vol: 0.25, slide: -180 }); this.noise({ dur: 0.15, vol: 0.18 }); }
  explosion() { this.noise({ dur: 0.35, vol: 0.45, hp: 80, lp: 2400 }); this.beep({ freq: 90, dur: 0.3, type: "sawtooth", vol: 0.3, slide: -50 }); }
  pickup() { this.beep({ freq: 660, dur: 0.08, type: "triangle", vol: 0.3, slide: 660 }); this.beep({ freq: 990, dur: 0.08, type: "triangle", vol: 0.25, slide: 400 }); }
  hurt() { this.beep({ freq: 180, dur: 0.18, type: "sawtooth", vol: 0.3, slide: -80 }); }
  bossRoar() { this.beep({ freq: 90, dur: 0.6, type: "sawtooth", vol: 0.4, slide: -40 }); this.noise({ dur: 0.5, vol: 0.3, hp: 80, lp: 600 }); }
  wave() { this.beep({ freq: 330, dur: 0.1, type: "square", vol: 0.25 }); this.beep({ freq: 495, dur: 0.12, type: "square", vol: 0.25 }); }
  upgrade() { for (let i = 0; i < 4; i++) setTimeout(() => this.beep({ freq: 440 + i * 110, dur: 0.1, type: "triangle", vol: 0.3 }), i * 70); }
  joined() { this.beep({ freq: 523, dur: 0.1, type: "triangle", vol: 0.3 }); setTimeout(() => this.beep({ freq: 784, dur: 0.15, type: "triangle", vol: 0.3 }), 100); }
  startAmbient() {
    if (!this.ctx || this.ambient) return;
    const t = this.ctx.currentTime;
    const o1 = this.ctx.createOscillator(); o1.type = "sawtooth"; o1.frequency.value = 55;
    const o2 = this.ctx.createOscillator(); o2.type = "sawtooth"; o2.frequency.value = 55.6;
    const o3 = this.ctx.createOscillator(); o3.type = "sine";     o3.frequency.value = 110;
    const lp = this.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 600;
    const g  = this.ctx.createGain(); g.gain.value = 0.12;
    const lfo = this.ctx.createOscillator(); lfo.type = "sine"; lfo.frequency.value = 0.12;
    const lfoG = this.ctx.createGain(); lfoG.gain.value = 220;
    lfo.connect(lfoG).connect(lp.frequency);
    o1.connect(lp); o2.connect(lp); o3.connect(g);
    lp.connect(g); g.connect(this.musicGain);
    o1.start(t); o2.start(t); o3.start(t); lfo.start(t);
    this.ambient = { o1, o2, o3, lfo, g, lp };
  }
}

const PLAYER_COLORS = [
  { body: "#c8ff2a", accent: "#7ea317", glow: "#c8ff2a55", name: "P1" },
  { body: "#2af0ff", accent: "#1a8aa6", glow: "#2af0ff55", name: "P2" },
];

const makePlayer = (id, x, y) => ({
  id, x, y, vx: 0, vy: 0,
  r: 12, speed: 3.4,
  hp: 100, maxHp: 100,
  facing: 0, weapon: 1,
  inCar: false,
  hitFlash: 0, damageCooldown: 0,
  alive: true, lastShot: 0,
  shotFlash: 0,
});

export default function Game({ onExitToMenu }) {
  const canvasRef = useRef(null);
  const stateRef = useRef(null);
  const audioRef = useRef(null);
  const [overlay, setOverlay] = useState({ gameOver: false, paused: false, dialog: null, finalWave: 1, finalKills: 0, upgrades: null, muted: false, p2Joined: false, p2Hint: false });

  const initState = () => ({
    keys: {},
    players: [makePlayer(0, WORLD_W / 2 - 30, WORLD_H / 2), null],
    cameras: [{ x: 0, y: 0 }, { x: 0, y: 0 }],
    car: { ...CAR }, npc: { ...NPC },
    ammo: cloneAmmo(),
    bullets: [], enemies: [], explosions: [], drops: [], particles: [],
    props: generateProps(),
    tumbleweeds: generateTumbleweeds(),
    critters: generateCritters(),
    vultures: generateVultures(),
    wave: 0, waveTimer: 0, waveDelay: 1200, waveActive: false,
    spawnQueue: 0, spawnTimer: 0,
    boss: null, kills: 0, elapsed: 0,
    mouseScreenX: VIEW_W / 4, mouseScreenY: VIEW_H / 2,
    mouseActive: 0, mouseX: 0, mouseY: 0,
    nearNpc: [false, false], nearCar: [false, false],
    paused: false, gameOver: false, dialogTimer: 0,
    upgrades: { dmgMult: 1, fireRateMult: 1, speedMult: 1, pierceBonus: 0, multishot: 0, regen: 0, lifesteal: 0, explosiveMult: 1, armor: 0, slow: false },
    pendingUpgrade: false,
    gamepads: [null, null], // gamepad index assigned to each player
    gpPrev: [{}, {}],
  });

  const nearestAlivePlayer = (s, x, y) => {
    let best = null, bestD = Infinity;
    for (const p of s.players) {
      if (!p || !p.alive) continue;
      const d = dist2(p.x, p.y, x, y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  };

  /* push out from any solid prop */
  const resolveSolids = (s, x, y, r) => {
    for (const prop of s.props) {
      if (!prop.solid) continue;
      const dx = x - prop.x, dy = y - prop.y;
      const minD = r + prop.blockR;
      const d2 = dx * dx + dy * dy;
      if (d2 < minD * minD && d2 > 0.001) {
        const d = Math.sqrt(d2);
        const push = (minD - d) / d;
        x += dx * push;
        y += dy * push;
      } else if (d2 <= 0.001) {
        x += minD; // nudge if exactly overlapping
      }
    }
    return [x, y];
  };

  const damageCar = (s, amt) => {
    if (s.car.hp <= 0) return;
    s.car.hp -= amt;
    if (s.car.hp <= 0) {
      s.car.hp = 0;
      // eject any driver(s) to a free position next to the wreck
      s.players.forEach(o => {
        if (!o || !o.inCar) return;
        o.inCar = false;
        const ejX = clamp(s.car.x + 30, 20, WORLD_W - 20);
        const ejY = clamp(s.car.y, 20, WORLD_H - 20);
        const [fx, fy] = resolveSolids(s, ejX, ejY, o.r);
        o.x = fx; o.y = fy;
      });
    }
  };

  /* -------- enemies -------- */
  const spawnEnemy = (s, type = "raider") => {
    // pick a random alive player to spawn around
    const alive = s.players.filter(p => p && p.alive);
    const target = alive[Math.floor(Math.random() * alive.length)] || s.players[0];
    const angle = Math.random() * Math.PI * 2;
    const rr = 700 + Math.random() * 300;
    const x = clamp(target.x + Math.cos(angle) * rr, 40, WORLD_W - 40);
    const y = clamp(target.y + Math.sin(angle) * rr, 40, WORLD_H - 40);
    const T = {
      raider: { hp: 30,  speed: 1.2, dmg: 8,  r: 13, color: "#e85d3a" },
      brute:  { hp: 80,  speed: 0.9, dmg: 16, r: 18, color: "#a23a18" },
      runner: { hp: 18,  speed: 2.2, dmg: 6,  r: 11, color: "#ffae3a" },
      spitter:{ hp: 35,  speed: 1.0, dmg: 4,  r: 13, color: "#8e44ad", ranged: true,  range: 320, shootCd: 1400, projDmg: 10 },
      tank:   { hp: 220, speed: 0.55,dmg: 22, r: 24, color: "#5a4a3a" },
      bomber: { hp: 22,  speed: 1.6, dmg: 0,  r: 12, color: "#ff3b3b", suicide: true, boom: 80, boomDmg: 35 },
    };
    const t = T[type] || T.raider;
    const playerCount = s.players.filter(p => p).length;
    const hpScale = 1 + s.wave * 0.05 + (playerCount - 1) * 0.4;
    s.enemies.push({
      x, y, vx: 0, vy: 0,
      hp: t.hp * hpScale, maxHp: t.hp * hpScale,
      speed: t.speed, dmg: t.dmg, r: t.r, color: t.color,
      type, hitFlash: 0, slowT: 0,
      ranged: !!t.ranged, range: t.range || 0, shootCd: t.shootCd || 0, projDmg: t.projDmg || 0,
      suicide: !!t.suicide, boom: t.boom || 0, boomDmg: t.boomDmg || 0,
      shootTimer: Math.random() * (t.shootCd || 0),
    });
  };

  const BOSS_DEFS = [
    { name: "WASTELAND TYRANT", color: "#c8ff2a", behavior: "spray",  baseHp: 600,  speed: 0.95, dmg: 22, r: 36 },
    { name: "BRUTE LORD",       color: "#a23a18", behavior: "charge", baseHp: 900,  speed: 0.75, dmg: 28, r: 42 },
    { name: "SNIPER WARLORD",   color: "#2af0ff", behavior: "snipe",  baseHp: 800,  speed: 0.8,  dmg: 18, r: 32 },
    { name: "SWARM MOTHER",     color: "#ff3b3b", behavior: "spawn",  baseHp: 1100, speed: 0.6,  dmg: 16, r: 44 },
  ];
  const spawnBoss = (s) => {
    const tier = Math.floor(s.wave / 5) - 1;
    const def = BOSS_DEFS[tier % BOSS_DEFS.length];
    const cycle = Math.floor(tier / BOSS_DEFS.length);
    const playerCount = s.players.filter(p => p).length;
    const hp = (def.baseHp + 300 * tier) * (1 + cycle * 0.4) * (1 + (playerCount - 1) * 0.6);
    const alive = s.players.filter(p => p && p.alive);
    const target = alive[0] || s.players[0];
    const angle = Math.random() * Math.PI * 2;
    const x = clamp(target.x + Math.cos(angle) * 600, 60, WORLD_W - 60);
    const y = clamp(target.y + Math.sin(angle) * 600, 60, WORLD_H - 60);
    s.boss = {
      x, y, vx: 0, vy: 0, hp, maxHp: hp,
      r: def.r, speed: def.speed + tier * 0.04,
      dmg: def.dmg + tier * 3,
      color: def.color, name: def.name, behavior: def.behavior, tier,
      hitFlash: 0, shootCd: 600, chargeCd: 2200, chargeDir: null, charging: 0, spawnCd: 4000,
    };
    audioRef.current?.bossRoar();
  };

  const startNextWave = (s) => {
    s.wave += 1;
    // revive downed players to 50% hp
    s.players.forEach(p => {
      if (!p) return;
      if (!p.alive) {
        const ref = s.players.find(o => o && o.alive) || s.players[0];
        p.x = ref.x + 30; p.y = ref.y;
        p.hp = Math.floor(p.maxHp * 0.5); p.alive = true;
      }
    });
    s.waveActive = true; s.waveTimer = 0;
    audioRef.current?.wave();
    if (s.wave % 5 === 0) {
      spawnBoss(s);
      s.spawnQueue = 4 + Math.floor(s.wave / 5);
    } else {
      s.spawnQueue = 6 + s.wave * 2;
    }
    s.spawnTimer = 0;
  };

  const rollEnemyType = (s) => {
    const w = s.wave; const pool = ["raider"];
    if (w >= 2) pool.push("runner");
    if (w >= 3) pool.push("spitter");
    if (w >= 4) pool.push("brute");
    if (w >= 6) pool.push("tank");
    if (w >= 7) pool.push("bomber");
    return pool[Math.floor(Math.random() * pool.length)];
  };

  const dropPickup = (s, x, y, force = null) => {
    let kind = force;
    if (!kind) {
      const r = Math.random();
      if (r < 0.18) kind = "health";
      else if (r < 0.45) kind = "ammo";
      else return;
    }
    s.drops.push({ x, y, r: 10, kind, bob: Math.random() * Math.PI * 2, life: 18000 });
  };

  const explode = (s, x, y, radius, dmg) => {
    audioRef.current?.explosion();
    s.explosions.push({ x, y, r: 0, max: radius, life: 380 });
    for (const e of s.enemies) {
      if (dist2(e.x, e.y, x, y) <= radius * radius) { e.hp -= dmg; e.hitFlash = 100; if (s.upgrades.slow) e.slowT = 1200; }
    }
    if (s.boss && dist2(s.boss.x, s.boss.y, x, y) <= radius * radius) { s.boss.hp -= dmg * 0.6; s.boss.hitFlash = 100; }
    for (const p of s.players) {
      if (!p || !p.alive) continue;
      if (dist2(p.x, p.y, x, y) <= (radius * 0.7) ** 2) damagePlayer(s, p, dmg * 0.25);
    }
    // chain reaction: nearby barrels/crates take damage too
    const chainBarrels = [];
    for (let i = s.props.length - 1; i >= 0; i--) {
      const prop = s.props[i];
      if (!prop.hp) continue;
      if (dist2(prop.x, prop.y, x, y) <= radius * radius) {
        prop.hp -= dmg;
        if (prop.hp <= 0) {
          if (prop.type === "barrel") chainBarrels.push({ x: prop.x, y: prop.y });
          else if (prop.type === "crate") {
            const r = Math.random();
            if (r < 0.55) dropPickup(s, prop.x, prop.y, "ammo");
            else dropPickup(s, prop.x, prop.y, "health");
          }
          s.props.splice(i, 1);
        }
      }
    }
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 4;
      s.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 500, color: "#ffae3a", r: 2 + Math.random() * 2 });
    }
    // trigger chained explosions after the loop to avoid mutation issues
    for (const cb of chainBarrels) setTimeout(() => explode(s, cb.x, cb.y, 95, 70), 60);
  };

  const damagePlayer = (s, p, amt) => {
    if (!p.alive || p.damageCooldown > 0) return;
    const reduced = amt * (1 - s.upgrades.armor);
    p.hp -= reduced;
    p.hitFlash = 200;
    p.damageCooldown = 220;
    audioRef.current?.hurt();
    if (p.hp <= 0) {
      p.hp = 0; p.alive = false;
      audioRef.current?.death();
      const anyAlive = s.players.some(o => o && o.alive);
      if (!anyAlive) {
        s.gameOver = true;
        document.exitPointerLock?.();
        setOverlay({ gameOver: true, paused: false, dialog: null, finalWave: s.wave, finalKills: s.kills, upgrades: null, muted: audioRef.current?.muted, p2Joined: s.players[1] !== null, p2Hint: false });
      }
    }
  };

  const shootFor = (s, p) => {
    const now = performance.now();
    const w = WEAPONS[p.weapon];
    const cd = w.fireRate * s.upgrades.fireRateMult;
    if (now - p.lastShot < cd) return;
    if (s.ammo[p.weapon] !== Infinity) {
      if (s.ammo[p.weapon] <= 0) return;
      s.ammo[p.weapon] -= 1;
    }
    p.lastShot = now; p.shotFlash = 60;
    audioRef.current?.shot(w.sprite.tone);

    const extra = s.upgrades.multishot;
    const baseAngle = p.facing;
    const expRad = (w.radius || 0) * s.upgrades.explosiveMult;
    const expDmg = w.dmg * s.upgrades.dmgMult * s.upgrades.explosiveMult;
    const normDmg = w.dmg * s.upgrades.dmgMult;
    const fire = (angle) => {
      s.bullets.push({
        x: p.x + Math.cos(angle) * 18, y: p.y + Math.sin(angle) * 18,
        vx: Math.cos(angle) * w.bulletSpeed, vy: Math.sin(angle) * w.bulletSpeed,
        dmg: w.explosive ? expDmg : normDmg,
        color: w.color, size: w.size, life: 900,
        explosive: !!w.explosive, radius: expRad,
        pierce: (w.pierce || 0) + s.upgrades.pierceBonus,
        hit: new Set(), ownerId: p.id,
      });
    };
    if (w.pellets) {
      const total = w.pellets + extra;
      for (let i = 0; i < total; i++) fire(baseAngle + (Math.random() - 0.5) * w.spread * 2);
    } else {
      const total = 1 + extra;
      for (let i = 0; i < total; i++) {
        const off = total === 1 ? 0 : (i - (total - 1) / 2) * 0.18;
        fire(baseAngle + off + (Math.random() - 0.5) * w.spread);
      }
    }
    for (let i = 0; i < 4; i++) {
      s.particles.push({
        x: p.x + Math.cos(p.facing) * 22, y: p.y + Math.sin(p.facing) * 22,
        vx: Math.cos(p.facing) * (2 + Math.random()), vy: Math.sin(p.facing) * (2 + Math.random()),
        life: 200, color: w.color, r: 2 + Math.random() * 2,
      });
    }
  };

  /* -------- setup -------- */
  useEffect(() => {
    audioRef.current = new AudioKit();
    const s = initState();
    stateRef.current = s;
    startNextWave(s);
    const startAudio = () => { audioRef.current.resume(); audioRef.current.startAmbient(); };

    const toggleCar = (p) => {
      // Only one player can drive at a time
      if (p.inCar) {
        p.inCar = false;
        p.x = s.car.x + 60; p.y = s.car.y;
      } else if (!s.players.some(o => o && o.inCar) && dist2(p.x, p.y, s.car.x, s.car.y) < 60 * 60 && s.car.hp > 0) {
        p.inCar = true; s.car.x = p.x; s.car.y = p.y;
      }
    };
    const tryTalkFor = (p) => {
      // toggle: if a dialog is open, close it
      if (s.dialogTimer > 0) {
        s.dialogTimer = 0;
        setOverlay((o) => o.dialog ? { ...o, dialog: null } : o);
        return;
      }
      if (dist2(p.x, p.y, s.npc.x, s.npc.y) < 70 * 70) {
        const line = s.npc.lines[Math.floor(Math.random() * s.npc.lines.length)];
        setOverlay((o) => ({ ...o, dialog: { name: s.npc.name, text: line } }));
        s.dialogTimer = 3500;
      }
    };

    const onKey = (e, down) => {
      const k = e.key.toLowerCase();
      s.keys[k] = down;
      // ALT toggles pointer-lock so the user can free the cursor while held
      if (k === "alt") {
        e.preventDefault();
        if (down) {
          if (document.pointerLockElement === canvas) document.exitPointerLock?.();
          canvas.style.cursor = "default";
        } else {
          canvas.style.cursor = "";
          if (!s.paused && !s.gameOver && !s.pendingUpgrade) {
            canvas.requestPointerLock?.();
          }
        }
        return;
      }
      if (down) {
        startAudio();
        if (["arrowup","arrowdown","arrowleft","arrowright"].includes(k) || e.key === " ") e.preventDefault();
        const p1 = s.players[0];
        if (p1 && p1.alive) {
          if (k >= "1" && k <= "6") p1.weapon = parseInt(k, 10);
          if (k === "shift") toggleCar(p1);
          if (k === "e") tryTalkFor(p1);
        }
        if (k === "p" && !s.gameOver && !s.pendingUpgrade) {
          s.paused = !s.paused;
          setOverlay((o) => ({ ...o, paused: s.paused }));
          if (s.paused) document.exitPointerLock?.();
          else if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
        }
        if (k === "m") {
          const m = !audioRef.current.muted;
          audioRef.current.setMuted(m);
          setOverlay((o) => ({ ...o, muted: m }));
        }
        if (k === "f") {
          toggleFullscreen();
        }
      }
    };
    const kd = (e) => onKey(e, true);
    const ku = (e) => onKey(e, false);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);

    const canvas = canvasRef.current;
    const onMove = (e) => {
      if (document.pointerLockElement === canvas) {
        // pointer locked: use delta movement, keep virtual cursor inside canvas
        const sens = 1;
        s.mouseScreenX = clamp(s.mouseScreenX + e.movementX * sens, 0, VIEW_W);
        s.mouseScreenY = clamp(s.mouseScreenY + e.movementY * sens, 0, VIEW_H);
      } else {
        const rect = canvas.getBoundingClientRect();
        const mx = (e.clientX - rect.left) * (VIEW_W / rect.width);
        const my = (e.clientY - rect.top) * (VIEW_H / rect.height);
        s.mouseScreenX = clamp(mx, 0, VIEW_W);
        s.mouseScreenY = clamp(my, 0, VIEW_H);
      }
      s.mouseX = s.mouseScreenX + s.cameras[0].x;
      s.mouseY = s.mouseScreenY + s.cameras[0].y;
      s.mouseActive = 2000;
    };
    const onMouseDown = (e) => {
      startAudio();
      s.keys[" "] = true;
      // request pointer lock so the cursor stays inside the game
      if (document.pointerLockElement !== canvas) {
        canvas.requestPointerLock?.();
      }
      onMove(e);
    };
    const onMouseUp = () => { s.keys[" "] = false; };
    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("mousedown", onMouseDown);
    canvas.addEventListener("mouseup", onMouseUp);
    canvas.focus();

    // Gamepad bind/unbind
    const onGpConnect = (e) => {
      const idx = e.gamepad.index;
      if (s.gamepads[0] === null) {
        s.gamepads[0] = idx;
      } else if (s.gamepads[0] !== idx && s.gamepads[1] === null) {
        s.gamepads[1] = idx;
        // Auto-spawn P2 at P1
        const p1 = s.players[0];
        s.players[1] = makePlayer(1, p1.x + 30, p1.y + 10);
        audioRef.current?.joined();
        setOverlay((o) => ({ ...o, p2Joined: true, p2Hint: false }));
      }
    };
    const onGpDisc = (e) => {
      const idx = e.gamepad.index;
      if (s.gamepads[0] === idx) s.gamepads[0] = null;
      if (s.gamepads[1] === idx) s.gamepads[1] = null;
    };
    window.addEventListener("gamepadconnected", onGpConnect);
    window.addEventListener("gamepaddisconnected", onGpDisc);

    let raf;
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(50, now - last); last = now;
      if (!s.paused && !s.gameOver && !s.pendingUpgrade) update(s, dt, { toggleCar, tryTalkFor });
      draw(s);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mousedown", onMouseDown);
      canvas.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("gamepadconnected", onGpConnect);
      window.removeEventListener("gamepaddisconnected", onGpDisc);
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* -------- gamepad poll per slot -------- */
  const pollGamepad = (s, slot, helpers) => {
    const gpIdx = s.gamepads[slot];
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];

    // If P2 hasn't joined, sniff gp1+ for join input
    if (slot === 1 && gpIdx === null) {
      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i];
        if (!pad || i === s.gamepads[0]) continue;
        const pressed = pad.buttons.some(b => b.pressed) || Math.hypot(pad.axes[0] || 0, pad.axes[1] || 0) > 0.5;
        if (pressed) {
          s.gamepads[1] = i;
          const p1 = s.players[0];
          s.players[1] = makePlayer(1, p1.x + 30, p1.y + 10);
          audioRef.current?.joined();
          setOverlay((o) => ({ ...o, p2Joined: true, p2Hint: false }));
          break;
        }
      }
      return null;
    }

    if (gpIdx === null) return null;
    const gp = pads[gpIdx];
    if (!gp || !gp.connected) return null;

    const prev = s.gpPrev[slot] || {};
    const cur = {};
    gp.buttons.forEach((b, i) => { cur[i] = b.pressed; });
    const press = (i) => cur[i] && !prev[i];

    let lx = gp.axes[0] || 0, ly = gp.axes[1] || 0;
    if (Math.abs(lx) < 0.18) lx = 0;
    if (Math.abs(ly) < 0.18) ly = 0;
    if (cur[14]) lx -= 1; if (cur[15]) lx += 1;
    if (cur[12]) ly -= 1; if (cur[13]) ly += 1;
    let rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
    if (Math.abs(rx) < 0.22) rx = 0;
    if (Math.abs(ry) < 0.22) ry = 0;
    const shoot = !!cur[0] || !!cur[7] || (gp.buttons[7] && gp.buttons[7].value > 0.4);

    const p = s.players[slot];
    if (p && p.alive) {
      if (press(2)) helpers.toggleCar(p);
      if (press(3)) helpers.tryTalkFor(p);
      if (press(5)) p.weapon = (p.weapon % 6) + 1;
      if (press(4)) p.weapon = p.weapon === 1 ? 6 : p.weapon - 1;
    }
    if (press(9) && !s.gameOver && !s.pendingUpgrade) {
      s.paused = !s.paused;
      setOverlay((o) => ({ ...o, paused: s.paused }));
    }

    s.gpPrev[slot] = cur;
    return { lx, ly, rx, ry, shoot };
  };

  /* -------- update -------- */
  const update = (s, dt, helpers) => {
    s.elapsed += dt;
    if (s.mouseActive > 0) s.mouseActive = Math.max(0, s.mouseActive - dt);

    // Show P2 hint if only one player and any gamepad index > current bound
    if (!s.players[1]) {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const extraExists = Array.from(pads).some((p, i) => p && i !== s.gamepads[0]);
      if (extraExists !== overlay.p2Hint) setOverlay((o) => ({ ...o, p2Hint: extraExists }));
    }

    const gp1 = pollGamepad(s, 0, helpers);
    const gp2 = pollGamepad(s, 1, helpers);

    // ---- Per-player update ----
    const updatePlayer = (p, slot, gp) => {
      if (!p || !p.alive) return;
      let mx = 0, my = 0;
      if (slot === 0) {
        const k = s.keys;
        if (k["arrowup"] || k["w"]) my -= 1;
        if (k["arrowdown"] || k["s"]) my += 1;
        if (k["arrowleft"] || k["a"]) mx -= 1;
        if (k["arrowright"] || k["d"]) mx += 1;
      }
      if (gp) { mx += gp.lx; my += gp.ly; }
      const lenM = Math.hypot(mx, my);
      if (lenM > 1) { mx /= lenM; my /= lenM; }

      // aim: gp right-stick > (P1 only: mouse) > movement direction
      let aimSet = false;
      if (gp && Math.hypot(gp.rx, gp.ry) > 0.25) {
        p.facing = Math.atan2(gp.ry, gp.rx); aimSet = true;
      }
      if (!aimSet && slot === 0 && s.mouseActive > 0 && !s.players[1]) {
        // mouse only aims for P1 in solo (in split, mouse is just camera look-ahead for P1's side)
        const wx = s.mouseScreenX + s.cameras[0].x;
        const wy = s.mouseScreenY + s.cameras[0].y;
        p.facing = Math.atan2(wy - p.y, wx - p.x); aimSet = true;
      }
      if (!aimSet && slot === 0 && s.mouseActive > 0 && s.players[1]) {
        // split mode: mouse in left half drives P1 aim toward world point under cursor in left view
        if (s.mouseScreenX < VIEW_W / 2) {
          const wx = s.mouseScreenX + s.cameras[0].x;
          const wy = s.mouseScreenY + s.cameras[0].y;
          p.facing = Math.atan2(wy - p.y, wx - p.x); aimSet = true;
        }
      }
      if (!aimSet && lenM > 0.05) p.facing = Math.atan2(my, mx);

      const speed = (p.inCar ? 6.5 : p.speed) * s.upgrades.speedMult;
      const nx = clamp(p.x + mx * speed * (dt / 16.6), 20, WORLD_W - 20);
      const ny = clamp(p.y + my * speed * (dt / 16.6), 20, WORLD_H - 20);
      const [rx, ry] = resolveSolids(s, nx, ny, p.inCar ? 26 : p.r);
      p.x = rx; p.y = ry;
      if (p.inCar) { s.car.x = p.x; s.car.y = p.y; }
      if (s.upgrades.regen > 0 && p.hp < p.maxHp) {
        p.hp = Math.min(p.maxHp, p.hp + s.upgrades.regen * (dt / 1000));
      }
      // shooting
      const shoot = (slot === 0 && s.keys[" "]) || (gp && gp.shoot);
      if (shoot) shootFor(s, p);

      p.hitFlash = Math.max(0, p.hitFlash - dt);
      p.damageCooldown = Math.max(0, p.damageCooldown - dt);
      p.shotFlash = Math.max(0, p.shotFlash - dt);
    };

    updatePlayer(s.players[0], 0, gp1);
    updatePlayer(s.players[1], 1, gp2);

    // ---- nearest prompts ----
    s.players.forEach((p, i) => {
      if (!p) { s.nearNpc[i] = false; s.nearCar[i] = false; return; }
      s.nearNpc[i] = dist2(p.x, p.y, s.npc.x, s.npc.y) < 70 * 70;
      s.nearCar[i] = !p.inCar && !s.players.some(o => o && o.inCar) && dist2(p.x, p.y, s.car.x, s.car.y) < 60 * 60 && s.car.hp > 0;
    });

    s.dialogTimer -= dt;
    if (s.dialogTimer <= 0) {
      setOverlay((o) => o.dialog ? { ...o, dialog: null } : o);
    }

    // wave spawning
    if (s.waveActive) {
      s.spawnTimer -= dt;
      if (s.spawnQueue > 0 && s.spawnTimer <= 0) {
        spawnEnemy(s, rollEnemyType(s));
        s.spawnQueue -= 1;
        s.spawnTimer = 300 + Math.random() * 400;
      }
      if (s.spawnQueue === 0 && s.enemies.length === 0 && !s.boss) {
        s.waveActive = false;
        const ref = s.players.find(p => p && p.alive) || s.players[0];
        for (let i = 0; i < 3; i++) dropPickup(s, ref.x + rand(-120, 120), ref.y + rand(-120, 120), Math.random() < 0.5 ? "ammo" : "health");
        s.pendingUpgrade = true;
        const pool = [...UPGRADES_POOL].sort(() => Math.random() - 0.5);
        audioRef.current?.upgrade();
        setOverlay((o) => ({ ...o, upgrades: pool.slice(0, 3) }));
        document.exitPointerLock?.();
      }
    }

    // bullets
    for (let i = s.bullets.length - 1; i >= 0; i--) {
      const b = s.bullets[i];
      b.x += b.vx * (dt / 16.6); b.y += b.vy * (dt / 16.6); b.life -= dt;
      let kill = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > WORLD_W || b.y > WORLD_H;

      if (!kill && b.enemy) {
        for (const p of s.players) {
          if (!p || !p.alive) continue;
          const hr = (p.inCar ? 28 : p.r) + b.size;
          if (dist2(b.x, b.y, p.x, p.y) < hr * hr) {
            if (p.inCar) damageCar(s, 3); else damagePlayer(s, p, b.damage || 10);
            kill = true; break;
          }
        }
      } else if (!kill) {
        for (const e of s.enemies) {
          if (b.hit.has(e)) continue;
          if (dist2(b.x, b.y, e.x, e.y) < (e.r + b.size) ** 2) {
            if (b.explosive) { explode(s, b.x, b.y, b.radius, b.dmg); kill = true; break; }
            e.hp -= b.dmg;
            const shooter = s.players[b.ownerId];
            if (shooter && s.upgrades.lifesteal > 0) shooter.hp = Math.min(shooter.maxHp, shooter.hp + b.dmg * s.upgrades.lifesteal);
            if (s.upgrades.slow) e.slowT = 1200;
            e.hitFlash = 100; audioRef.current?.hit();
            b.hit.add(e);
            if (b.pierce > 0) b.pierce -= 1; else { kill = true; break; }
          }
        }
        if (!kill && s.boss && !b.hit.has(s.boss) && dist2(b.x, b.y, s.boss.x, s.boss.y) < (s.boss.r + b.size) ** 2) {
          if (b.explosive) { explode(s, b.x, b.y, b.radius, b.dmg); kill = true; }
          else {
            s.boss.hp -= b.dmg;
            const shooter = s.players[b.ownerId];
            if (shooter && s.upgrades.lifesteal > 0) shooter.hp = Math.min(shooter.maxHp, shooter.hp + b.dmg * s.upgrades.lifesteal);
            s.boss.hitFlash = 100;
            b.hit.add(s.boss);
            if (b.pierce > 0) b.pierce -= 1; else kill = true;
          }
        }
        // bullets hit props (barrels & crates)
        if (!kill) {
          for (let pi = s.props.length - 1; pi >= 0; pi--) {
            const prop = s.props[pi];
            if (!prop.hp || b.hit.has(prop)) continue;
            if (dist2(b.x, b.y, prop.x, prop.y) < (prop.r + b.size) ** 2) {
              prop.hp -= b.dmg;
              b.hit.add(prop);
              if (prop.hp <= 0) {
                if (prop.type === "barrel") {
                  explode(s, prop.x, prop.y, 95, 70);
                } else if (prop.type === "crate") {
                  audioRef.current?.pickup();
                  const r = Math.random();
                  if (r < 0.55) dropPickup(s, prop.x, prop.y, "ammo");
                  else dropPickup(s, prop.x, prop.y, "health");
                  for (let pp = 0; pp < 10; pp++) {
                    const a = Math.random() * Math.PI * 2;
                    s.particles.push({ x: prop.x, y: prop.y, vx: Math.cos(a) * 2.5, vy: Math.sin(a) * 2.5, life: 500, color: "#8b6a3a", r: 3 });
                  }
                }
                s.props.splice(pi, 1);
              }
              if (b.pierce > 0) b.pierce -= 1; else { kill = true; }
              break;
            }
          }
        }
      }
      if (kill) s.bullets.splice(i, 1);
    }

    // enemies — target nearest alive player
    for (let i = s.enemies.length - 1; i >= 0; i--) {
      const e = s.enemies[i];
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.slowT = Math.max(0, e.slowT - dt);
      const target = nearestAlivePlayer(s, e.x, e.y);
      if (!target) { e.hp = 0; continue; }
      const dx = target.x - e.x, dy = target.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const slow = e.slowT > 0 ? 0.5 : 1;
      if (e.ranged && d < e.range) {
        if (d < e.range * 0.7) {
          const nx = e.x - (dx / d) * e.speed * slow * (dt / 16.6);
          const ny = e.y - (dy / d) * e.speed * slow * (dt / 16.6);
          const [rx, ry] = resolveSolids(s, nx, ny, e.r);
          e.x = rx; e.y = ry;
        }
        e.shootTimer -= dt;
        if (e.shootTimer <= 0) {
          e.shootTimer = e.shootCd;
          const a = Math.atan2(dy, dx);
          s.bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 5, vy: Math.sin(a) * 5, color: "#cc6cff", size: 4, life: 1400, enemy: true, damage: e.projDmg, dmg: 0, hit: new Set() });
        }
      } else {
        const nx = e.x + (dx / d) * e.speed * slow * (dt / 16.6);
        const ny = e.y + (dy / d) * e.speed * slow * (dt / 16.6);
        const [rx, ry] = resolveSolids(s, nx, ny, e.r);
        e.x = rx; e.y = ry;
      }
      // collision with each alive player
      for (const p of s.players) {
        if (!p || !p.alive) continue;
        const hitR = (p.inCar ? 30 : p.r) + e.r;
        if (dist2(e.x, e.y, p.x, p.y) < hitR * hitR) {
          if (e.suicide) { explode(s, e.x, e.y, e.boom, e.boomDmg); e.hp = 0; break; }
          if (p.inCar) {
            e.hp -= 35; e.hitFlash = 80;
            damageCar(s, 4);
          } else damagePlayer(s, p, e.dmg);
        }
      }
      if (e.hp <= 0) {
        s.kills += 1;
        if (e.suicide && e.hitFlash === 0) explode(s, e.x, e.y, e.boom, e.boomDmg);
        for (let pi = 0; pi < 12; pi++) {
          const a = Math.random() * Math.PI * 2;
          s.particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, life: 400, color: e.color, r: 2 + Math.random() * 2 });
        }
        if (Math.random() < (e.type === "tank" ? 0.7 : 0.35)) dropPickup(s, e.x, e.y);
        s.enemies.splice(i, 1);
      }
    }

    // boss
    if (s.boss) {
      const b = s.boss;
      b.hitFlash = Math.max(0, b.hitFlash - dt);
      const target = nearestAlivePlayer(s, b.x, b.y);
      if (target) {
        const dx = target.x - b.x, dy = target.y - b.y;
        const d = Math.hypot(dx, dy) || 1;
        if (b.behavior === "charge") {
          if (b.charging > 0) {
            const nx = b.x + Math.cos(b.chargeDir) * 6.5 * (dt / 16.6);
            const ny = b.y + Math.sin(b.chargeDir) * 6.5 * (dt / 16.6);
            const [rx, ry] = resolveSolids(s, nx, ny, b.r);
            b.x = rx; b.y = ry;
            b.charging -= dt;
          } else {
            const nx = b.x + (dx / d) * b.speed * (dt / 16.6);
            const ny = b.y + (dy / d) * b.speed * (dt / 16.6);
            const [rx, ry] = resolveSolids(s, nx, ny, b.r);
            b.x = rx; b.y = ry;
            b.chargeCd -= dt;
            if (b.chargeCd <= 0 && d < 600) { b.chargeCd = 2600; b.chargeDir = Math.atan2(dy, dx); b.charging = 700; }
          }
        } else if (b.behavior === "snipe") {
          let nx, ny;
          if (d < 420) { nx = b.x - (dx / d) * b.speed * (dt / 16.6); ny = b.y - (dy / d) * b.speed * (dt / 16.6); }
          else { nx = b.x + (dx / d) * b.speed * 0.4 * (dt / 16.6); ny = b.y + (dy / d) * b.speed * 0.4 * (dt / 16.6); }
          const [rx, ry] = resolveSolids(s, nx, ny, b.r);
          b.x = rx; b.y = ry;
          b.shootCd -= dt;
          if (b.shootCd <= 0) {
            b.shootCd = 1400;
            const a = Math.atan2(dy, dx);
            s.bullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * 12, vy: Math.sin(a) * 12, color: "#2af0ff", size: 5, life: 1800, enemy: true, damage: 28, dmg: 0, hit: new Set() });
          }
        } else if (b.behavior === "spawn") {
          const nx = b.x + (dx / d) * b.speed * (dt / 16.6);
          const ny = b.y + (dy / d) * b.speed * (dt / 16.6);
          const [rx, ry] = resolveSolids(s, nx, ny, b.r);
          b.x = rx; b.y = ry;
          b.spawnCd -= dt;
          if (b.spawnCd <= 0) { b.spawnCd = 5500; for (let i = 0; i < 3; i++) spawnEnemy(s, Math.random() < 0.5 ? "runner" : "bomber"); }
        } else {
          const nx = b.x + (dx / d) * b.speed * (dt / 16.6);
          const ny = b.y + (dy / d) * b.speed * (dt / 16.6);
          const [rx, ry] = resolveSolids(s, nx, ny, b.r);
          b.x = rx; b.y = ry;
          b.shootCd -= dt;
          if (b.shootCd <= 0 && d < 700) {
            b.shootCd = 900;
            for (let i = -2; i <= 2; i++) {
              const ang = Math.atan2(dy, dx) + i * 0.15;
              s.bullets.push({ x: b.x, y: b.y, vx: Math.cos(ang) * 6, vy: Math.sin(ang) * 6, color: "#e85d3a", size: 4, life: 1500, enemy: true, damage: 12, dmg: 0, hit: new Set() });
            }
          }
        }
        // damage on contact
        for (const p of s.players) {
          if (!p || !p.alive) continue;
          const hitR = (p.inCar ? 32 : p.r) + b.r;
          if (dist2(b.x, b.y, p.x, p.y) < hitR * hitR) {
            if (p.inCar) damageCar(s, 2); else damagePlayer(s, p, b.dmg);
          }
        }
      }
      if (b.hp <= 0) {
        explode(s, b.x, b.y, 140, 0);
        for (let p = 0; p < 60; p++) {
          const a = Math.random() * Math.PI * 2;
          s.particles.push({ x: b.x, y: b.y, vx: Math.cos(a) * 4, vy: Math.sin(a) * 4, life: 700, color: b.color, r: 3 });
        }
        s.kills += 10;
        for (let i = 0; i < 6; i++) dropPickup(s, b.x + rand(-60, 60), b.y + rand(-60, 60), i < 2 ? "health" : "ammo");
        s.boss = null;
      }
    }

    // explosions, particles, drops
    for (let i = s.explosions.length - 1; i >= 0; i--) {
      const ex = s.explosions[i];
      ex.life -= dt; ex.r = ex.max * (1 - ex.life / 380);
      if (ex.life <= 0) s.explosions.splice(i, 1);
    }
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const p = s.particles[i];
      p.x += p.vx; p.y += p.vy; p.vx *= 0.94; p.vy *= 0.94; p.life -= dt;
      if (p.life <= 0) s.particles.splice(i, 1);
    }

    // tumbleweeds drift with wind
    for (const t of s.tumbleweeds) {
      t.x += t.vx * (dt / 16.6);
      t.y += t.vy * (dt / 16.6);
      t.rot += t.rotV * (dt / 16.6);
      if (t.x > WORLD_W + 60) { t.x = -60; t.y = rand(0, WORLD_H); t.vx = rand(0.9, 1.9); t.vy = rand(-0.5, 0.5); }
      if (t.x < -60)           { t.x = WORLD_W + 60; t.y = rand(0, WORLD_H); }
      if (t.y > WORLD_H + 60)  { t.y = -60; }
      if (t.y < -60)           { t.y = WORLD_H + 60; }
    }

    // critters wander / flee
    for (const c of s.critters) {
      c.anim += dt;
      const target = nearestAlivePlayer(s, c.x, c.y);
      if (target && dist2(target.x, target.y, c.x, c.y) < 110 * 110) {
        const dx = c.x - target.x, dy = c.y - target.y;
        const d = Math.hypot(dx, dy) || 1;
        c.vx = (dx / d) * 3.5;
        c.vy = (dy / d) * 3.5;
        c.dir = Math.atan2(c.vy, c.vx);
        c.runT = 700;
      } else if (c.runT > 0) {
        c.runT -= dt;
        c.vx *= 0.94; c.vy *= 0.94;
      } else {
        c.restT -= dt;
        if (c.restT <= 0) {
          c.restT = rand(1500, 4500);
          c.dir = rand(0, Math.PI * 2);
          const sp = rand(0.4, 1.1);
          c.vx = Math.cos(c.dir) * sp;
          c.vy = Math.sin(c.dir) * sp;
        }
        c.vx *= 0.98; c.vy *= 0.98;
      }
      c.x = clamp(c.x + c.vx * (dt / 16.6), 10, WORLD_W - 10);
      c.y = clamp(c.y + c.vy * (dt / 16.6), 10, WORLD_H - 10);
    }

    // vultures circle and drift their center
    for (const v of s.vultures) {
      v.angle += v.speed * (dt / 16.6);
      v.cx = clamp(v.cx + v.driftX * (dt / 16.6), 200, WORLD_W - 200);
      v.cy = clamp(v.cy + v.driftY * (dt / 16.6), 200, WORLD_H - 200);
    }
    for (let i = s.drops.length - 1; i >= 0; i--) {
      const d = s.drops[i];
      d.bob += dt * 0.005; d.life -= dt;
      let taken = false;
      for (const p of s.players) {
        if (!p || !p.alive) continue;
        if (dist2(d.x, d.y, p.x, p.y) < (d.r + p.r + 4) ** 2) {
          audioRef.current?.pickup();
          if (d.kind === "health") p.hp = Math.min(p.maxHp, p.hp + 30);
          else if (d.kind === "ammo") {
            const w = p.weapon;
            if (s.ammo[w] !== Infinity) s.ammo[w] += Math.ceil(WEAPONS[w].ammo * 0.35);
            else {
              const keys = ["2","3","4","5","6"];
              const choice = keys[Math.floor(Math.random() * keys.length)];
              s.ammo[choice] += Math.ceil(WEAPONS[choice].ammo * 0.35);
            }
          }
          taken = true; break;
        }
      }
      if (taken || d.life <= 0) s.drops.splice(i, 1);
    }

    // ---- cameras per viewport ----
    const inSplit = s.players[1] !== null;
    const vw = inSplit ? VIEW_W / 2 : VIEW_W;
    const vh = VIEW_H;
    const ease = 0.18;

    const updateCamera = (slot, gp) => {
      const p = s.players[slot];
      if (!p) return;
      let camOffX = 0, camOffY = 0;
      const cam = s.cameras[slot];
      if (slot === 0 && s.mouseActive > 0) {
        // mouse in this player's viewport area only
        const localMx = inSplit ? s.mouseScreenX : s.mouseScreenX;
        const localMy = s.mouseScreenY;
        if (!inSplit || localMx < vw) {
          camOffX = (localMx - vw / 2) * 0.38;
          camOffY = (localMy - vh / 2) * 0.38;
        }
      }
      if (gp && Math.hypot(gp.rx, gp.ry) > 0.25) {
        camOffX = gp.rx * 220; camOffY = gp.ry * 220;
      }
      const tx = clamp(p.x - vw / 2 + camOffX, 0, WORLD_W - vw);
      const ty = clamp(p.y - vh / 2 + camOffY, 0, WORLD_H - vh);
      cam.x += (tx - cam.x) * ease;
      cam.y += (ty - cam.y) * ease;
    };
    updateCamera(0, gp1);
    updateCamera(1, gp2);
  };

  /* -------- weapon sprite -------- */
  const drawWeapon = (ctx, weapon, flash) => {
    const sp = weapon.sprite;
    const off = 8;
    ctx.fillStyle = "#1a1a1a"; ctx.fillRect(off - 4, -sp.w / 2 - 1, 5, sp.w + 2);
    ctx.fillStyle = "#2a2a2a"; ctx.fillRect(off, -sp.w / 2, sp.len, sp.w);
    ctx.fillStyle = "#4a4a4a"; ctx.fillRect(off, -sp.w / 2, sp.len, 1);
    if (sp.scope) {
      ctx.fillStyle = "#111"; ctx.fillRect(off + sp.len * 0.35, -sp.w / 2 - 4, 8, 3);
      ctx.fillStyle = "#2af0ff"; ctx.fillRect(off + sp.len * 0.35 + 2, -sp.w / 2 - 3, 4, 1);
    }
    if (sp.mag) { ctx.fillStyle = "#1a1a1a"; ctx.fillRect(off + 4, sp.w / 2, 7, 6); }
    if (sp.tube) {
      ctx.fillStyle = weapon.color;
      ctx.beginPath();
      ctx.moveTo(off + sp.len, -sp.w / 2 - 2);
      ctx.lineTo(off + sp.len + 6, 0);
      ctx.lineTo(off + sp.len, sp.w / 2 + 2);
      ctx.closePath(); ctx.fill();
    }
    if (sp.twin) {
      ctx.fillStyle = "#3a3a3a";
      ctx.fillRect(off, -sp.w / 2 - 2, sp.len, 2);
      ctx.fillRect(off, sp.w / 2, sp.len, 2);
    }
    if (flash) {
      ctx.fillStyle = "#fff066";
      ctx.beginPath();
      ctx.moveTo(off + sp.len + (sp.tube ? 8 : 0), -sp.w);
      ctx.lineTo(off + sp.len + (sp.tube ? 18 : 12), 0);
      ctx.lineTo(off + sp.len + (sp.tube ? 8 : 0), sp.w);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(off + sp.len + (sp.tube ? 6 : 1), 0, 2, 0, Math.PI * 2); ctx.fill();
    }
  };

  /* -------- prop / ambient renderers -------- */
  const drawProp = (ctx, p, dx, dy) => {
    ctx.save();
    ctx.translate(dx, dy);
    // small ground shadow
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath(); ctx.ellipse(2, 6, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(p.angle || 0);
    switch (p.type) {
      case "wreck": {
        ctx.fillStyle = "#2a1a14"; ctx.fillRect(-22, -12, 44, 24);
        ctx.fillStyle = "#0a0a0a"; ctx.fillRect(-16, -8, 28, 16);
        ctx.fillStyle = "#3a2014"; ctx.fillRect(-22, -14, 7, 4); ctx.fillRect(15, -14, 7, 4);
        ctx.fillStyle = "#1a1a1a"; ctx.fillRect(-26, -3, 4, 6); ctx.fillRect(22, -3, 4, 6);
        // smoke
        ctx.fillStyle = "rgba(80,80,80,0.4)";
        ctx.beginPath(); ctx.arc(-2, -16, 5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(4, -22, 4, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case "rock": {
        ctx.fillStyle = "#5a4a3a";
        ctx.beginPath();
        ctx.moveTo(-13, 1); ctx.lineTo(-9, -10); ctx.lineTo(3, -13); ctx.lineTo(14, -5); ctx.lineTo(11, 9); ctx.lineTo(-5, 12); ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#7a6a55";
        ctx.fillRect(-6, -7, 4, 4);
        ctx.fillStyle = "#3a2e22";
        ctx.fillRect(2, 4, 3, 3);
        break;
      }
      case "cactus": {
        ctx.fillStyle = "#3a5a2a";
        ctx.fillRect(-2, -12, 4, 18);
        ctx.fillRect(-9, -5, 7, 4);
        ctx.fillRect(2, -8, 7, 4);
        ctx.fillStyle = "#2a4520";
        ctx.fillRect(-2, -12, 1, 18);
        ctx.fillStyle = "#f4ead0";
        ctx.fillRect(0, -13, 1, 2);
        ctx.fillRect(-7, -2, 1, 1);
        ctx.fillRect(7, -5, 1, 1);
        break;
      }
      case "barrel": {
        ctx.fillStyle = "#c8302a";
        ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#7a1a14";
        ctx.fillRect(-11, -2, 22, 2);
        ctx.strokeStyle = "#000"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "#ffeb3a"; ctx.font = "bold 12px monospace"; ctx.textAlign = "center";
        ctx.fillText("!", 0, 4);
        ctx.fillStyle = "rgba(255,150,120,0.6)"; ctx.fillRect(-7, -8, 3, 4);
        break;
      }
      case "crate": {
        ctx.fillStyle = "#8b6a3a"; ctx.fillRect(-12, -12, 24, 24);
        ctx.fillStyle = "#6a4a20"; ctx.fillRect(-12, -2, 24, 2); ctx.fillRect(-2, -12, 2, 24);
        ctx.strokeStyle = "#3a2510"; ctx.lineWidth = 2; ctx.strokeRect(-12, -12, 24, 24);
        const hpPct = p.hp / p.maxHp;
        if (hpPct < 1) {
          ctx.fillStyle = "rgba(232,93,58,0.35)";
          ctx.fillRect(-12, -12, 24, 24);
        }
        ctx.fillStyle = "#c8ff2a"; ctx.font = "10px VT323, monospace"; ctx.textAlign = "center";
        ctx.fillText("LOOT", 0, 1);
        break;
      }
      case "skull": {
        ctx.fillStyle = "#d4cab0";
        ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#000";
        ctx.fillRect(-3, -1, 2, 2); ctx.fillRect(1, -1, 2, 2);
        ctx.fillRect(-1, 3, 2, 1);
        ctx.fillStyle = "#d4cab0";
        ctx.fillRect(-11, 6, 7, 2);
        ctx.fillRect(4, 6, 7, 2);
        ctx.beginPath(); ctx.arc(-12, 6, 2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(11, 6, 2, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case "tent": {
        ctx.fillStyle = "#8a4a2a";
        ctx.beginPath(); ctx.moveTo(-18, 10); ctx.lineTo(0, -14); ctx.lineTo(18, 10); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#5a2a10";
        ctx.beginPath(); ctx.moveTo(-3, 10); ctx.lineTo(0, -8); ctx.lineTo(3, 10); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#3a1a08"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(-18, 10); ctx.lineTo(18, 10); ctx.stroke();
        break;
      }
      case "tower": {
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.beginPath(); ctx.ellipse(8, 10, 22, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#3a2a1a"; ctx.fillRect(-11, -25, 22, 32);
        ctx.fillStyle = "#5a4a2a"; ctx.fillRect(-15, -32, 30, 9);
        ctx.fillStyle = "#1a1208"; ctx.fillRect(-2, -20, 4, 8);
        ctx.fillRect(-9, -3, 5, 5); ctx.fillRect(4, -3, 5, 5);
        ctx.strokeStyle = "#2a1a08"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(-11, 7); ctx.lineTo(11, 7); ctx.stroke();
        break;
      }
      case "tirepile": {
        ctx.fillStyle = "#0a0a0a";
        ctx.beginPath(); ctx.arc(-5, 1, 8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(5, 1, 8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(0, -7, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#1a1a1a";
        ctx.beginPath(); ctx.arc(-5, 1, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(5, 1, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(0, -7, 3, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case "sign": {
        ctx.fillStyle = "#3a2a1a"; ctx.fillRect(-1, -2, 2, 16);
        ctx.fillStyle = "#7a5a3a"; ctx.fillRect(-16, -12, 32, 11);
        ctx.strokeStyle = "#3a2a1a"; ctx.lineWidth = 1; ctx.strokeRect(-16, -12, 32, 11);
        ctx.fillStyle = "#000"; ctx.font = "bold 7px VT323, monospace"; ctx.textAlign = "center";
        ctx.fillText("KEEP OUT", 0, -3);
        break;
      }
      default: break;
    }
    ctx.restore();
  };

  const drawTumbleweed = (ctx, t, dx, dy) => {
    ctx.save();
    ctx.translate(dx, dy);
    // shadow
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.beginPath(); ctx.ellipse(2, 4, t.r * 0.9, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(t.rot);
    ctx.strokeStyle = "#8a7a4a"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, t.r, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * t.r, Math.sin(a) * t.r);
      ctx.lineTo(Math.cos(a + Math.PI) * t.r * 0.9, Math.sin(a + Math.PI) * t.r * 0.9);
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawCritter = (ctx, c, dx, dy) => {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath(); ctx.ellipse(0, 2, 5, 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(c.dir);
    const moving = (c.vx * c.vx + c.vy * c.vy) > 0.5;
    const bob = moving ? Math.sin(c.anim * 0.04) * 0.6 : 0;
    ctx.fillStyle = c.kind === "rat" ? "#5a4a3a" : "#7a8a3a";
    ctx.beginPath(); ctx.ellipse(0, bob, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#000";
    ctx.fillRect(3, bob - 1, 1, 1);
    ctx.strokeStyle = c.kind === "rat" ? "#5a4a3a" : "#7a8a3a";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-5, bob); ctx.lineTo(-9, bob + (c.kind === "rat" ? 1 : 2)); ctx.stroke();
    ctx.restore();
  };

  const drawVulture = (ctx, v, camX, camY, elapsed) => {
    const x = v.cx + Math.cos(v.angle) * v.radius - camX;
    const y = v.cy + Math.sin(v.angle) * v.radius - camY;
    // ground shadow
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.beginPath(); ctx.ellipse(x + 4, y + 22, 12, 3, 0, 0, Math.PI * 2); ctx.fill();
    // bird silhouette
    ctx.fillStyle = "#1a0a0a";
    const wing = Math.sin(elapsed * 0.01 + v.wingOff) * 5 + 2;
    ctx.beginPath();
    ctx.moveTo(x - 11, y);
    ctx.lineTo(x - 4, y - wing);
    ctx.lineTo(x, y);
    ctx.lineTo(x + 4, y - wing);
    ctx.lineTo(x + 11, y);
    ctx.lineTo(x, y + 2);
    ctx.closePath();
    ctx.fill();
  };

  /* -------- world rendering inside a viewport -------- */
  const drawWorld = (ctx, s, camX, camY, vw, vh) => {
    ctx.fillStyle = "#0a1208";
    ctx.fillRect(0, 0, vw, vh);

    // terrain
    const cellSize = WORLD_W / TERRAIN.cells;
    const startX = Math.max(0, Math.floor(camX / cellSize));
    const startY = Math.max(0, Math.floor(camY / cellSize));
    const endX = Math.min(TERRAIN.cells, Math.ceil((camX + vw) / cellSize));
    const endY = Math.min(TERRAIN.cells, Math.ceil((camY + vh) / cellSize));
    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        const n = TERRAIN.data[y][x];
        const v = (n + 1.5) / 3;
        const r = Math.floor(80 + v * 35);
        const g = Math.floor(70 + v * 28);
        const bl = Math.floor(40 + v * 18);
        ctx.fillStyle = `rgb(${r},${g},${bl})`;
        ctx.fillRect(x * cellSize - camX, y * cellSize - camY, cellSize + 1, cellSize + 1);
      }
    }

    // water
    for (const w of WATER_POOLS) {
      const wx = w.x - camX, wy = w.y - camY;
      if (wx + w.r < 0 || wy + w.r < 0 || wx - w.r > vw || wy - w.r > vh) continue;
      const grad = ctx.createRadialGradient(wx, wy, 10, wx, wy, w.r);
      grad.addColorStop(0, "#2af0ffaa"); grad.addColorStop(0.6, "#1a8aa688"); grad.addColorStop(1, "#0a1208");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(wx, wy, w.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.arc(wx, wy, w.r * (0.3 + i * 0.2) + Math.sin(s.elapsed * 0.002 + i) * 4, 0, Math.PI * 2); ctx.stroke();
      }
    }

    // roads (dusty paths)
    for (const road of ROADS) {
      const x1 = road.x1 - camX, y1 = road.y1 - camY;
      const x2 = road.x2 - camX, y2 = road.y2 - camY;
      ctx.strokeStyle = "#5a4a30";
      ctx.lineWidth = road.w;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = "#3a2c1a";
      ctx.lineWidth = Math.max(8, road.w - 30);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      // dashed center line
      ctx.strokeStyle = "#8a7a5a";
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 18]);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineCap = "butt";
    }

    // debris
    for (let i = 0; i < 60; i++) {
      const dx = (i * 137 % WORLD_W);
      const dy = ((i * 271 + 113) % WORLD_H);
      const sx = dx - camX, sy = dy - camY;
      if (sx < -8 || sy < -8 || sx > vw + 8 || sy > vh + 8) continue;
      ctx.fillStyle = "#3a3528";
      ctx.fillRect(sx, sy, 4, 4);
    }

    // car
    if (s.car.hp > 0) {
      const cx = s.car.x - camX, cy = s.car.y - camY;
      const driver = s.players.find(p => p && p.inCar);
      ctx.save(); ctx.translate(cx, cy);
      if (driver) ctx.rotate(driver.facing);
      ctx.fillStyle = "#8b2f1f"; ctx.fillRect(-35, -19, 70, 38);
      ctx.fillStyle = "#3a1810"; ctx.fillRect(-18, -14, 26, 28);
      ctx.fillStyle = "#2af0ff55"; ctx.fillRect(8, -10, 8, 20);
      ctx.fillStyle = "#111";
      ctx.fillRect(-28, -22, 14, 6); ctx.fillRect(14, -22, 14, 6);
      ctx.fillRect(-28, 16, 14, 6);  ctx.fillRect(14, 16, 14, 6);
      ctx.fillStyle = "#c8c8c8";
      ctx.beginPath(); ctx.moveTo(35, -14); ctx.lineTo(46, -10); ctx.lineTo(35, -6); ctx.closePath();
      ctx.moveTo(35, 6); ctx.lineTo(46, 10); ctx.lineTo(35, 14); ctx.closePath(); ctx.fill();
      ctx.restore();
      if (s.car.hp < s.car.maxHp) {
        ctx.fillStyle = "#000"; ctx.fillRect(cx - 30, cy - 32, 60, 5);
        ctx.fillStyle = "#e85d3a"; ctx.fillRect(cx - 30, cy - 32, 60 * (s.car.hp / s.car.maxHp), 5);
      }
    }

    // NPC
    {
      const nx = s.npc.x - camX, ny = s.npc.y - camY;
      if (nx > -40 && ny > -40 && nx < vw + 40 && ny < vh + 40) {
        ctx.fillStyle = "#f4ead0"; ctx.beginPath(); ctx.arc(nx, ny, s.npc.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#3a1810"; ctx.fillRect(nx - 4, ny - 6, 8, 4);
        if (s.nearNpc.some(v => v)) {
          ctx.fillStyle = "#c8ff2a"; ctx.font = "16px VT323, monospace"; ctx.textAlign = "center";
          ctx.fillText("[E / Y] TALK", nx, ny - 22);
        }
      }
    }
    if (s.nearCar.some(v => v)) {
      const cx = s.car.x - camX, cy = s.car.y - camY;
      if (cx > -40 && cy > -40 && cx < vw + 40 && cy < vh + 40) {
        ctx.fillStyle = "#c8ff2a"; ctx.font = "16px VT323, monospace"; ctx.textAlign = "center";
        ctx.fillText("[SHIFT / X] DRIVE", cx, cy - 36);
      }
    }

    // drops
    for (const d of s.drops) {
      const dx = d.x - camX, dy = d.y - camY + Math.sin(d.bob) * 3;
      if (dx < -20 || dy < -20 || dx > vw + 20 || dy > vh + 20) continue;
      ctx.save(); ctx.translate(dx, dy);
      if (d.kind === "health") {
        ctx.fillStyle = "#e85d3a";
        ctx.fillRect(-8, -2, 16, 4); ctx.fillRect(-2, -8, 4, 16);
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1; ctx.strokeRect(-9, -9, 18, 18);
      } else {
        ctx.fillStyle = "#ffae3a"; ctx.fillRect(-7, -8, 14, 16);
        ctx.fillStyle = "#000";
        ctx.fillRect(-5, -6, 10, 3); ctx.fillRect(-5, -1, 10, 2); ctx.fillRect(-5, 4, 10, 3);
      }
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = d.kind === "health" ? "#e85d3a" : "#ffae3a";
      ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // props (wrecks, rocks, cacti, barrels, crates, ...) - viewport culled
    for (const prop of s.props) {
      const dx = prop.x - camX, dy = prop.y - camY;
      if (dx < -40 || dy < -40 || dx > vw + 40 || dy > vh + 40) continue;
      drawProp(ctx, prop, dx, dy);
    }

    // critters (rats / lizards)
    for (const c of s.critters) {
      const dx = c.x - camX, dy = c.y - camY;
      if (dx < -20 || dy < -20 || dx > vw + 20 || dy > vh + 20) continue;
      drawCritter(ctx, c, dx, dy);
    }

    // tumbleweeds
    for (const t of s.tumbleweeds) {
      const dx = t.x - camX, dy = t.y - camY;
      if (dx < -30 || dy < -30 || dx > vw + 30 || dy > vh + 30) continue;
      drawTumbleweed(ctx, t, dx, dy);
    }

    // enemies
    for (const e of s.enemies) {
      const ex = e.x - camX, ey = e.y - camY;
      if (ex < -40 || ey < -40 || ex > vw + 40 || ey > vh + 40) continue;
      ctx.fillStyle = e.hitFlash > 0 ? "#fff" : e.color;
      ctx.beginPath(); ctx.arc(ex, ey, e.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#000";
      ctx.fillRect(ex - 4, ey - 4, 3, 3); ctx.fillRect(ex + 1, ey - 4, 3, 3);
      if (e.type === "tank") { ctx.strokeStyle = "#222"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ex, ey, e.r - 3, 0, Math.PI * 2); ctx.stroke(); }
      if (e.type === "spitter") { ctx.fillStyle = "#cc6cff"; ctx.fillRect(ex - 2, ey - 16, 4, 8); }
      if (e.type === "bomber") { ctx.fillStyle = Math.sin(s.elapsed * 0.02) > 0 ? "#ff0" : "#000"; ctx.fillRect(ex - 3, ey + 4, 6, 3); }
      if (e.slowT > 0) { ctx.strokeStyle = "#2af0ff"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(ex, ey, e.r + 3, 0, Math.PI * 2); ctx.stroke(); }
      if (e.hp < e.maxHp) {
        ctx.fillStyle = "#000"; ctx.fillRect(ex - e.r, ey - e.r - 6, e.r * 2, 3);
        ctx.fillStyle = "#c8ff2a"; ctx.fillRect(ex - e.r, ey - e.r - 6, (e.r * 2) * (e.hp / e.maxHp), 3);
      }
    }

    // boss
    if (s.boss) {
      const b = s.boss;
      const bx = b.x - camX, by = b.y - camY;
      ctx.fillStyle = b.hitFlash > 0 ? "#fff" : b.color;
      ctx.beginPath(); ctx.arc(bx, by, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#000"; ctx.lineWidth = 3;
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5 + s.elapsed * 0.002;
        ctx.beginPath();
        ctx.moveTo(bx + Math.cos(a) * b.r, by + Math.sin(a) * b.r);
        ctx.lineTo(bx + Math.cos(a) * (b.r + 14), by + Math.sin(a) * (b.r + 14));
        ctx.stroke();
      }
      ctx.fillStyle = "#000"; ctx.fillRect(bx - 10, by - 6, 6, 6); ctx.fillRect(bx + 4, by - 6, 6, 6);
      if (b.behavior === "charge" && b.charging > 0) {
        ctx.strokeStyle = "#ff3b3b"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(bx, by, b.r + 8, 0, Math.PI * 2); ctx.stroke();
      }
    }

    // bullets
    for (const b of s.bullets) {
      const bx = b.x - camX, by = b.y - camY;
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(bx, by, b.size, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = b.color; ctx.globalAlpha = 0.5; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(bx - b.vx * 2, by - b.vy * 2); ctx.lineTo(bx, by); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // explosions
    for (const ex of s.explosions) {
      const cx = ex.x - camX, cy = ex.y - camY;
      const alpha = ex.life / 380;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, ex.r);
      grad.addColorStop(0, `rgba(255,200,80,${alpha})`);
      grad.addColorStop(0.5, `rgba(255,90,30,${alpha * 0.7})`);
      grad.addColorStop(1, `rgba(0,0,0,0)`);
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(cx, cy, ex.r, 0, Math.PI * 2); ctx.fill();
    }

    // particles
    for (const p of s.particles) {
      ctx.globalAlpha = Math.max(0, p.life / 600);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - camX, p.y - camY, p.r, p.r);
    }
    ctx.globalAlpha = 1;

    // off-screen indicators for the OTHER player (helps find them)
    for (const op of s.players) {
      if (!op) continue;
      const ox = op.x - camX, oy = op.y - camY;
      if (ox > 0 && ox < vw && oy > 0 && oy < vh) continue;
      const cx = vw / 2, cy = vh / 2;
      const ang = Math.atan2(oy - cy, ox - cx);
      const margin = 30;
      const ax = clamp(cx + Math.cos(ang) * 200, margin, vw - margin);
      const ay = clamp(cy + Math.sin(ang) * 200, margin, vh - margin);
      const col = PLAYER_COLORS[op.id];
      ctx.fillStyle = col.body;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-10, -6); ctx.lineTo(-10, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    // players
    for (const p of s.players) {
      if (!p) continue;
      const px = p.x - camX, py = p.y - camY;
      if (px < -40 || py < -40 || px > vw + 40 || py > vh + 40) continue;
      const col = PLAYER_COLORS[p.id];
      // shadow
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath(); ctx.ellipse(px, py + 10, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
      if (!p.alive) {
        // downed marker
        ctx.fillStyle = col.body;
        ctx.globalAlpha = 0.4;
        ctx.beginPath(); ctx.arc(px, py, p.r + 4, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = col.body; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px - 8, py - 8); ctx.lineTo(px + 8, py + 8); ctx.moveTo(px + 8, py - 8); ctx.lineTo(px - 8, py + 8); ctx.stroke();
        continue;
      }
      if (p.inCar) {
        // marker on car
        const cx = s.car.x - camX, cy = s.car.y - camY;
        ctx.fillStyle = col.body;
        ctx.beginPath(); ctx.arc(cx + (p.id === 0 ? -6 : 6), cy, 4, 0, Math.PI * 2); ctx.fill();
        continue;
      }
      // player ring (color id)
      ctx.strokeStyle = col.body; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, p.r + 3, 0, Math.PI * 2); ctx.stroke();
      // body
      ctx.fillStyle = p.hitFlash > 0 ? "#fff" : col.body;
      ctx.beginPath(); ctx.arc(px, py, p.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#000"; ctx.fillRect(px - 4, py - 4, 3, 3); ctx.fillRect(px + 1, py - 4, 3, 3);
      // P1/P2 tag
      ctx.fillStyle = col.body; ctx.font = "11px VT323, monospace"; ctx.textAlign = "center";
      ctx.fillText(col.name, px, py - p.r - 6);
      // weapon
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(p.facing);
      drawWeapon(ctx, WEAPONS[p.weapon], p.shotFlash > 0);
      ctx.restore();
    }
    // vultures (drawn on top of world, with shadows)
    for (const v of s.vultures) {
      const sx = v.cx + Math.cos(v.angle) * v.radius - camX;
      const sy = v.cy + Math.sin(v.angle) * v.radius - camY;
      if (sx < -30 || sy < -30 || sx > vw + 30 || sy > vh + 30) continue;
      drawVulture(ctx, v, camX, camY, s.elapsed);
    }
  };

  /* -------- main draw -------- */
  const draw = (s) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#0a0d0a";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const inSplit = s.players[1] !== null;
    const vw = inSplit ? VIEW_W / 2 : VIEW_W;
    const vh = VIEW_H;

    // P1 viewport
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, vw, vh); ctx.clip();
    ctx.translate(0, 0);
    drawWorld(ctx, s, s.cameras[0].x, s.cameras[0].y, vw, vh);
    ctx.restore();

    if (inSplit) {
      ctx.save();
      ctx.beginPath(); ctx.rect(vw, 0, vw, vh); ctx.clip();
      ctx.translate(vw, 0);
      drawWorld(ctx, s, s.cameras[1].x, s.cameras[1].y, vw, vh);
      ctx.restore();
      // divider
      ctx.fillStyle = "#0a0d0a"; ctx.fillRect(vw - 2, 0, 4, vh);
      ctx.fillStyle = "#c8ff2a44"; ctx.fillRect(vw - 1, 0, 2, vh);
    }

    drawHUD(s, ctx, inSplit, vw, vh);
    drawMinimap(s, ctx, inSplit);

    // ---- Custom crosshair (replaces hidden system cursor under pointer lock) ----
    if (s.mouseActive > 0) {
      const cx = inSplit ? clamp(s.mouseScreenX, 0, vw) : s.mouseScreenX;
      const cy = s.mouseScreenY;
      const p1 = s.players[0];
      const col = p1 ? PLAYER_COLORS[0].body : "#c8ff2a";
      ctx.save();
      ctx.strokeStyle = col; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy); ctx.lineTo(cx - 4, cy);
      ctx.moveTo(cx + 4, cy);  ctx.lineTo(cx + 12, cy);
      ctx.moveTo(cx, cy - 12); ctx.lineTo(cx, cy - 4);
      ctx.moveTo(cx, cy + 4);  ctx.lineTo(cx, cy + 12);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(cx, cy, 1.6, 0, Math.PI * 2); ctx.fill();
      // outer ring for visibility
      ctx.strokeStyle = "rgba(0,0,0,0.6)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  };

  const drawPlayerHUD = (ctx, s, p, x, y, w, isP2) => {
    const col = PLAYER_COLORS[p.id];
    ctx.fillStyle = "#0c1208cc"; ctx.fillRect(x, y, w, 64);
    ctx.strokeStyle = col.accent; ctx.strokeRect(x, y, w, 64);
    ctx.fillStyle = col.body; ctx.font = "16px VT323, monospace"; ctx.textAlign = "left";
    ctx.fillText(`${col.name}`, x + 8, y + 18);
    // hp bar
    const hpW = w - 60;
    ctx.fillStyle = "#3a1810"; ctx.fillRect(x + 44, y + 6, hpW, 14);
    const hpPct = p.hp / p.maxHp;
    ctx.fillStyle = !p.alive ? "#666" : (hpPct > 0.5 ? col.body : hpPct > 0.25 ? "#ffae3a" : "#e85d3a");
    ctx.fillRect(x + 44, y + 6, hpW * Math.max(0, hpPct), 14);
    ctx.strokeStyle = col.accent; ctx.strokeRect(x + 44, y + 6, hpW, 14);
    ctx.fillStyle = "#f4ead0"; ctx.font = "13px VT323, monospace"; ctx.textAlign = "center";
    ctx.fillText(p.alive ? `${Math.ceil(p.hp)} / ${p.maxHp}` : "DOWNED", x + 44 + hpW / 2, y + 17);
    // weapon
    const W = WEAPONS[p.weapon];
    ctx.fillStyle = col.body; ctx.font = "16px VT323, monospace"; ctx.textAlign = "left";
    ctx.fillText(`[${p.weapon}] ${W.name}`, x + 8, y + 38);
    ctx.fillStyle = "#f4ead0";
    const ammo = s.ammo[p.weapon] === Infinity ? "∞" : s.ammo[p.weapon];
    ctx.fillText(`AMMO ${ammo}`, x + 8, y + 56);
    // mini weapon icon
    ctx.save();
    ctx.translate(x + w - 20, y + 44);
    ctx.scale(0.55, 0.55);
    drawWeapon(ctx, W, false);
    ctx.restore();
  };

  const drawHUD = (s, ctx, inSplit, vw, vh) => {
    // Player HUDs
    if (inSplit) {
      drawPlayerHUD(ctx, s, s.players[0], 8, 8, vw - 16, false);
      drawPlayerHUD(ctx, s, s.players[1], vw + 8, 8, vw - 16, true);
    } else {
      drawPlayerHUD(ctx, s, s.players[0], 8, 8, 280, false);
    }

    // Wave info
    const x0 = inSplit ? VIEW_W / 2 - 120 : VIEW_W - 296;
    const y0 = inSplit ? VIEW_H - 32 : 16;
    const ww = inSplit ? 240 : 280;
    const wh = inSplit ? 26 : 70;
    ctx.fillStyle = "#0c1208cc"; ctx.fillRect(x0, y0, ww, wh);
    ctx.strokeStyle = "#7ea317"; ctx.strokeRect(x0, y0, ww, wh);
    ctx.fillStyle = "#c8ff2a"; ctx.font = "18px VT323, monospace"; ctx.textAlign = "left";
    ctx.fillText(`WAVE ${s.wave}${s.wave % 5 === 0 ? "  ★ BOSS" : ""}`, x0 + 10, y0 + 18);
    ctx.fillStyle = "#f4ead0"; ctx.font = "14px VT323, monospace";
    if (inSplit) {
      const remaining = s.spawnQueue + s.enemies.length + (s.boss ? 1 : 0);
      ctx.textAlign = "right";
      ctx.fillText(s.waveActive ? `LEFT ${remaining}  KILLS ${s.kills}` : s.pendingUpgrade ? `★ PICK PERK` : `PREPARE…`, x0 + ww - 10, y0 + 18);
    } else {
      if (s.waveActive) {
        const remaining = s.spawnQueue + s.enemies.length + (s.boss ? 1 : 0);
        ctx.fillText(`ENEMIES LEFT: ${remaining}`, x0 + 12, y0 + 38);
      } else if (s.pendingUpgrade) {
        ctx.fillStyle = "#c8ff2a"; ctx.fillText(`★ CHOOSE A PERK`, x0 + 12, y0 + 38);
      } else {
        ctx.fillText(`PREPARE...`, x0 + 12, y0 + 38);
      }
      ctx.fillStyle = "#f4ead0"; ctx.fillText(`KILLS: ${s.kills}`, x0 + 12, y0 + 58);
    }

    // Boss bar (centered on full canvas)
    if (s.boss) {
      const bw = 600, bh = 18;
      const bx = (VIEW_W - bw) / 2, by = 96;
      ctx.fillStyle = "#0c1208cc"; ctx.fillRect(bx - 8, by - 22, bw + 16, bh + 30);
      ctx.strokeStyle = "#e85d3a"; ctx.strokeRect(bx - 8, by - 22, bw + 16, bh + 30);
      ctx.fillStyle = "#e85d3a"; ctx.font = "18px VT323, monospace"; ctx.textAlign = "center";
      ctx.fillText(`☠ ${s.boss.name} — TIER ${s.boss.tier + 1}`, VIEW_W / 2, by - 6);
      ctx.fillStyle = "#1a0a08"; ctx.fillRect(bx, by, bw, bh);
      const pct = clamp(s.boss.hp / s.boss.maxHp, 0, 1);
      const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      grad.addColorStop(0, "#c8ff2a"); grad.addColorStop(0.5, "#ffae3a"); grad.addColorStop(1, "#e85d3a");
      ctx.fillStyle = grad; ctx.fillRect(bx, by, bw * pct, bh);
      ctx.strokeStyle = "#e85d3a"; ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = "#f4ead0"; ctx.font = "14px VT323, monospace";
      ctx.fillText(`${Math.max(0, Math.ceil(s.boss.hp))} / ${Math.ceil(s.boss.maxHp)}`, VIEW_W / 2, by + 14);
    }

    // Hotbar (only in solo to save space — show selected for both in split)
    if (!inSplit) {
      const slotW = 64, slots = 6;
      const hx = (VIEW_W - slotW * slots) / 2;
      const hy = VIEW_H - 78;
      for (let i = 1; i <= 6; i++) {
        const x = hx + (i - 1) * slotW;
        const active = i === s.players[0].weapon;
        ctx.fillStyle = active ? "#c8ff2a" : "#0c1208cc";
        ctx.fillRect(x, hy, slotW - 4, 58);
        ctx.strokeStyle = active ? "#fff" : "#7ea317";
        ctx.strokeRect(x, hy, slotW - 4, 58);
        ctx.save();
        ctx.translate(x + (slotW - 4) / 2 - 6, hy + 16);
        ctx.scale(0.6, 0.6);
        drawWeapon(ctx, WEAPONS[i], false);
        ctx.restore();
        ctx.fillStyle = active ? "#0a0d0a" : "#c8ff2a";
        ctx.font = "14px VT323, monospace"; ctx.textAlign = "left";
        ctx.fillText(`${i}`, x + 4, hy + 12);
        ctx.fillStyle = active ? "#0a0d0a" : "#f4ead0";
        ctx.font = "12px VT323, monospace"; ctx.textAlign = "center";
        ctx.fillText(WEAPONS[i].name.slice(0, 8), x + (slotW - 4) / 2, hy + 38);
        const a = s.ammo[i];
        ctx.fillText(a === Infinity ? "∞" : `${a}`, x + (slotW - 4) / 2, hy + 52);
      }
    }

    // perks
    const u = s.upgrades;
    const labels = [];
    if (u.dmgMult > 1.001) labels.push(`DMG x${u.dmgMult.toFixed(2)}`);
    if (u.fireRateMult < 0.999) labels.push(`RATE x${(1 / u.fireRateMult).toFixed(2)}`);
    if (u.speedMult > 1.001) labels.push(`SPD x${u.speedMult.toFixed(2)}`);
    if (u.pierceBonus > 0) labels.push(`PIERCE +${u.pierceBonus}`);
    if (u.multishot > 0) labels.push(`MULTI +${u.multishot}`);
    if (u.regen > 0) labels.push(`REGEN ${u.regen.toFixed(1)}/s`);
    if (u.lifesteal > 0) labels.push(`LIFESTEAL ${Math.round(u.lifesteal * 100)}%`);
    if (u.explosiveMult > 1.001) labels.push(`BOOM x${u.explosiveMult.toFixed(2)}`);
    if (u.armor > 0) labels.push(`ARMOR ${Math.round(u.armor * 100)}%`);
    if (u.slow) labels.push(`FROST`);
    if (labels.length) {
      const cy = inSplit ? VIEW_H - 64 : VIEW_H - 110;
      ctx.fillStyle = "#0c1208cc";
      ctx.fillRect(16, cy, 14 + labels.length * 100, 22);
      ctx.fillStyle = "#c8ff2a"; ctx.font = "13px VT323, monospace"; ctx.textAlign = "left";
      labels.forEach((l, i) => ctx.fillText(l, 22 + i * 100, cy + 15));
    }

    // P2 join hint
    if (!s.players[1]) {
      const msg = "[ Press any button on a 2nd gamepad to join as P2 ]";
      ctx.fillStyle = "#0c1208cc"; ctx.fillRect(VIEW_W / 2 - 220, VIEW_H - 28, 440, 22);
      ctx.fillStyle = "#2af0ff"; ctx.font = "14px VT323, monospace"; ctx.textAlign = "center";
      ctx.fillText(msg, VIEW_W / 2, VIEW_H - 12);
    }

    // gamepad indicators
    let gpLabel = "";
    if (s.gamepads[0] !== null) gpLabel += "⊕ P1 ";
    if (s.gamepads[1] !== null) gpLabel += "⊕ P2";
    if (gpLabel) {
      ctx.fillStyle = "#0c1208cc"; ctx.fillRect(VIEW_W - 110, 8, 100, 20);
      ctx.fillStyle = "#2af0ff"; ctx.font = "13px VT323, monospace"; ctx.textAlign = "left";
      ctx.fillText(gpLabel, VIEW_W - 104, 22);
    }
  };

  const drawMinimap = (s, ctx, inSplit) => {
    const mw = inSplit ? 160 : 200, mh = inSplit ? 120 : 150;
    const mx = VIEW_W - mw - 12, my = inSplit ? VIEW_H - mh - 40 : VIEW_H - mh - 90;
    ctx.fillStyle = "#0c1208ee"; ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = "#7ea317"; ctx.strokeRect(mx, my, mw, mh);
    const sx = mw / WORLD_W, sy = mh / WORLD_H;
    ctx.fillStyle = "#2af0ff66";
    for (const w of WATER_POOLS) { ctx.beginPath(); ctx.arc(mx + w.x * sx, my + w.y * sy, w.r * sx, 0, Math.PI * 2); ctx.fill(); }
    // viewport rects
    s.players.forEach((p, i) => {
      if (!p) return;
      const cam = s.cameras[i];
      const vw = inSplit ? VIEW_W / 2 : VIEW_W;
      ctx.strokeStyle = i === 0 ? "#c8ff2a55" : "#2af0ff55";
      ctx.strokeRect(mx + cam.x * sx, my + cam.y * sy, vw * sx, VIEW_H * sy);
    });
    if (s.car.hp > 0) { ctx.fillStyle = "#e85d3a"; ctx.fillRect(mx + s.car.x * sx - 2, my + s.car.y * sy - 2, 5, 5); }
    ctx.fillStyle = "#fff066"; ctx.fillRect(mx + s.npc.x * sx - 2, my + s.npc.y * sy - 2, 4, 4);
    for (const e of s.enemies) {
      ctx.fillStyle = e.type === "tank" ? "#5a4a3a" : e.type === "bomber" ? "#ff3b3b" : e.type === "spitter" ? "#cc6cff" : "#e85d3a";
      ctx.fillRect(mx + e.x * sx - 1, my + e.y * sy - 1, 3, 3);
    }
    if (s.boss) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(mx + s.boss.x * sx, my + s.boss.y * sy, 4, 0, Math.PI * 2); ctx.fill(); }
    for (const d of s.drops) { ctx.fillStyle = d.kind === "health" ? "#ff6090" : "#ffae3a"; ctx.fillRect(mx + d.x * sx - 1, my + d.y * sy - 1, 2, 2); }
    // explosive barrels (red dots) and crates (brown dots)
    for (const prop of s.props) {
      if (prop.type === "barrel") {
        ctx.fillStyle = "#c8302a"; ctx.fillRect(mx + prop.x * sx - 1, my + prop.y * sy - 1, 2, 2);
      } else if (prop.type === "crate") {
        ctx.fillStyle = "#8b6a3a"; ctx.fillRect(mx + prop.x * sx - 1, my + prop.y * sy - 1, 2, 2);
      }
    }
    // players
    s.players.forEach((p, i) => {
      if (!p) return;
      ctx.fillStyle = PLAYER_COLORS[i].body;
      ctx.beginPath(); ctx.arc(mx + p.x * sx, my + p.y * sy, 3, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = "#c8ff2a"; ctx.font = "12px VT323, monospace"; ctx.textAlign = "left";
    ctx.fillText("MAP", mx + 6, my + 14);
  };

  const pickUpgrade = (idx) => {
    const s = stateRef.current;
    if (!s.pendingUpgrade || !overlay.upgrades) return;
    const choice = overlay.upgrades[idx];
    choice.apply(s);
    s.pendingUpgrade = false;
    setOverlay((o) => ({ ...o, upgrades: null }));
    s.waveTimer = 1200;
    setTimeout(() => { if (!s.gameOver) startNextWave(s); }, 800);
  };

  const retry = () => {
    const s = stateRef.current;
    if (!s) return;
    // mutate in place so the running game loop (which has `s` captured in closure)
    // keeps referring to the same object
    const fresh = initState();
    for (const k of Object.keys(s)) delete s[k];
    Object.assign(s, fresh);
    startNextWave(s);
    setOverlay({ gameOver: false, paused: false, dialog: null, finalWave: 1, finalKills: 0, upgrades: null, muted: audioRef.current?.muted, p2Joined: false, p2Hint: false });
  };

  const toggleFullscreen = () => {
    const el = canvasRef.current?.parentElement;
    if (!el) return;
    if (!document.fullscreenElement) {
      (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
    } else {
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
    }
  };


  return (
    <div className="game-wrap" data-testid="game-wrap">
      <canvas
        ref={canvasRef}
        width={VIEW_W} height={VIEW_H}
        className="game-canvas"
        tabIndex={0}
        data-testid="game-canvas"
        style={{ width: "min(96vw, calc(96vh * 16/9))", height: "auto" }}
      />

      {overlay.dialog && (
        <div
          className="dialog"
          data-testid="npc-dialog"
          onClick={() => {
            const s = stateRef.current;
            if (s) s.dialogTimer = 0;
            setOverlay((o) => ({ ...o, dialog: null }));
          }}
          title="Click or press E to close"
        >
          <div className="npc-name">{overlay.dialog.name}</div>
          <div>{overlay.dialog.text}</div>
          <div className="dialog-hint">[E / Y / click to close]</div>
        </div>
      )}

      {overlay.paused && !overlay.gameOver && !overlay.upgrades && (
        <div className="paused" data-testid="paused-overlay">PAUSED</div>
      )}

      {overlay.upgrades && !overlay.gameOver && (
        <div className="upgrade-overlay" data-testid="upgrade-overlay">
          <h3 className="upgrade-title">CHOOSE A PERK</h3>
          <p className="upgrade-sub">Wave {stateRef.current?.wave} cleared — pick one</p>
          <div className="upgrade-cards">
            {overlay.upgrades.map((u, i) => (
              <button
                key={u.id}
                className="upgrade-card"
                data-testid={`upgrade-card-${i}`}
                onClick={() => pickUpgrade(i)}
              >
                <div className="upgrade-name">{u.name}</div>
                <div className="upgrade-desc">{u.desc}</div>
                <div className="upgrade-key">[{i + 1}]</div>
              </button>
            ))}
          </div>
          <UpgradeHotkeys onPick={pickUpgrade} count={overlay.upgrades.length} />
        </div>
      )}

      {overlay.p2Joined && !overlay.upgrades && !overlay.gameOver && (
        <P2JoinedBadge />
      )}

      {overlay.gameOver && (
        <div className="gameover" data-testid="game-over-overlay">
          <h2>GAME OVER</h2>
          <div className="stats">
            Wave reached: <span>{overlay.finalWave}</span><br />
            Total kills:&nbsp;&nbsp; <span>{overlay.finalKills}</span>
          </div>
          <div className="btn-row">
            <button className="btn primary" data-testid="retry-button" onClick={retry}>↻ RETRY</button>
            <button className="btn" data-testid="menu-button" onClick={onExitToMenu}>← MENU</button>
          </div>
        </div>
      )}

      <button
        className="mute-btn"
        data-testid="mute-button"
        onClick={() => {
          const m = !audioRef.current.muted;
          audioRef.current.setMuted(m);
          setOverlay((o) => ({ ...o, muted: m }));
        }}
      >
        {overlay.muted ? "♪ OFF" : "♪ ON"}
      </button>

      <button
        className="fs-btn"
        data-testid="fullscreen-button"
        onClick={toggleFullscreen}
        title="Fullscreen (F)"
      >
        ⛶ FULLSCREEN
      </button>
    </div>
  );
}

function UpgradeHotkeys({ onPick, count }) {
  useEffect(() => {
    const h = (e) => {
      const n = parseInt(e.key, 10);
      if (!isNaN(n) && n >= 1 && n <= count) onPick(n - 1);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onPick, count]);
  return null;
}

function P2JoinedBadge() {
  const [show, setShow] = React.useState(true);
  useEffect(() => { const t = setTimeout(() => setShow(false), 2500); return () => clearTimeout(t); }, []);
  if (!show) return null;
  return <div className="p2-joined" data-testid="p2-joined-badge">P2 JOINED THE WASTELAND</div>;
}
