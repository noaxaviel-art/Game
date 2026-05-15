import React, { useEffect, useRef, useState } from "react";

/* ===========================================================
   WASTELAND RAIDER v2
   - Roguelite upgrades between waves
   - Audio (Web Audio API synth)
   - 5 enemy types + 4 boss variants
   - Auto-aim by movement direction (mouse optional)
   - Gamepad support
   - Visible weapon sprites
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

const CAR = { x: 1700, y: 1200, w: 70, h: 38, hp: 200, maxHp: 200 };
const NPC = {
  x: 1500, y: 1100, r: 14, name: "OLD MILES",
  lines: [
    "Bosses come every 5 waves. Save your RPG.",
    "Between waves you pick a perk. Choose well.",
    "Tank enemies hit hard. Kite them with the SMG.",
    "Bombers explode on death. Don't stand close.",
  ],
};

/* -------- Upgrades pool -------- */
const UPGRADES_POOL = [
  { id: "hp",        name: "VITALITY",       desc: "+25 max HP and heal to full",         apply: (s) => { s.player.maxHp += 25; s.player.hp = s.player.maxHp; } },
  { id: "dmg",       name: "HOLLOW POINTS",  desc: "+15% damage on all weapons",          apply: (s) => { s.upgrades.dmgMult *= 1.15; } },
  { id: "rate",      name: "TRIGGER FINGER", desc: "+15% fire rate",                       apply: (s) => { s.upgrades.fireRateMult *= 0.87; } },
  { id: "speed",     name: "ADRENALINE",     desc: "+12% movement speed",                 apply: (s) => { s.upgrades.speedMult *= 1.12; } },
  { id: "regen",     name: "BLOOD CLOTTING", desc: "Regenerate 1.5 HP / second",          apply: (s) => { s.upgrades.regen += 1.5; } },
  { id: "lifesteal", name: "VAMPIRIC ROUNDS",desc: "Heal 6% of damage dealt",             apply: (s) => { s.upgrades.lifesteal += 0.06; } },
  { id: "pierce",    name: "RAILGUN MOD",    desc: "+1 pierce on all bullets",            apply: (s) => { s.upgrades.pierceBonus += 1; } },
  { id: "multi",     name: "SPLIT SHOT",     desc: "+1 extra projectile",                 apply: (s) => { s.upgrades.multishot += 1; } },
  { id: "boom",      name: "DEMOLISHER",     desc: "+40% explosive radius and damage",    apply: (s) => { s.upgrades.explosiveMult *= 1.4; } },
  { id: "ammo",      name: "SCAVENGER",      desc: "Refill all weapons to full ammo",     apply: (s) => {
      for (const k of Object.keys(WEAPONS)) if (s.ammo[k] !== Infinity) s.ammo[k] = WEAPONS[k].ammo;
  }},
  { id: "armor",     name: "PLATING",        desc: "-20% damage taken",                   apply: (s) => { s.upgrades.armor += 0.2; } },
  { id: "ice",       name: "FROST ROUNDS",   desc: "Bullets slow enemies briefly",        apply: (s) => { s.upgrades.slow = true; } },
];

/* ---------- Audio (Web Audio API synth) ---------- */
class AudioKit {
  constructor() {
    this.ctx = null; this.master = null; this.musicGain = null; this.sfxGain = null;
    this.ambient = null; this.muted = false;
  }
  ensure() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.55; this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.18; this.musicGain.connect(this.master);
      this.sfxGain   = this.ctx.createGain(); this.sfxGain.gain.value   = 0.6;  this.sfxGain.connect(this.master);
    } catch (e) { /* no audio */ }
  }
  resume() { this.ensure(); if (this.ctx && this.ctx.state === "suspended") this.ctx.resume(); }
  setMuted(m) { this.ensure(); if (!this.master) return; this.muted = m; this.master.gain.value = m ? 0 : 0.55; }

  beep({ freq = 440, dur = 0.08, type = "square", vol = 0.4, slide = 0, dest }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(dest || this.sfxGain);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  noise({ dur = 0.1, vol = 0.4, hp = 800, lp = 4000 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const hpF = this.ctx.createBiquadFilter(); hpF.type = "highpass"; hpF.frequency.value = hp;
    const lpF = this.ctx.createBiquadFilter(); lpF.type = "lowpass";  lpF.frequency.value = lp;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(hpF).connect(lpF).connect(g).connect(this.sfxGain);
    src.start(t);
  }
  shot(tone) { this.beep({ freq: tone, dur: 0.06, type: "square", vol: 0.25, slide: -tone * 0.6 }); this.noise({ dur: 0.05, vol: 0.18, hp: 600, lp: 3000 }); }
  hit()      { this.noise({ dur: 0.07, vol: 0.18, hp: 200, lp: 1800 }); }
  death()    { this.beep({ freq: 220, dur: 0.18, type: "sawtooth", vol: 0.25, slide: -180 }); this.noise({ dur: 0.15, vol: 0.18 }); }
  explosion(){ this.noise({ dur: 0.35, vol: 0.45, hp: 80, lp: 2400 }); this.beep({ freq: 90, dur: 0.3, type: "sawtooth", vol: 0.3, slide: -50 }); }
  pickup()   { this.beep({ freq: 660, dur: 0.08, type: "triangle", vol: 0.3, slide: 660 }); this.beep({ freq: 990, dur: 0.08, type: "triangle", vol: 0.25, slide: 400 }); }
  hurt()     { this.beep({ freq: 180, dur: 0.18, type: "sawtooth", vol: 0.3, slide: -80 }); }
  bossRoar() { this.beep({ freq: 90, dur: 0.6, type: "sawtooth", vol: 0.4, slide: -40 }); this.noise({ dur: 0.5, vol: 0.3, hp: 80, lp: 600 }); }
  wave()     { this.beep({ freq: 330, dur: 0.1, type: "square", vol: 0.25 }); this.beep({ freq: 495, dur: 0.12, type: "square", vol: 0.25 }); }
  upgrade()  { for (let i = 0; i < 4; i++) setTimeout(() => this.beep({ freq: 440 + i * 110, dur: 0.1, type: "triangle", vol: 0.3 }), i * 70); }

  startAmbient() {
    if (!this.ctx || this.ambient) return;
    const t = this.ctx.currentTime;
    // Slow drone: two detuned saws + a slow LFO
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

export default function Game({ onExitToMenu }) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const stateRef = useRef(null);
  const audioRef = useRef(null);
  const [overlay, setOverlay] = useState({ gameOver: false, paused: false, dialog: null, finalWave: 1, finalKills: 0, upgrades: null, muted: false });

  // ----------- init state -----------
  const initState = () => ({
    keys: {},
    lastShot: 0,
    player: {
      x: WORLD_W / 2, y: WORLD_H / 2, vx: 0, vy: 0,
      r: 12, speed: 3.4, hp: 100, maxHp: 100,
      facing: 0, weapon: 1, inCar: false,
      hitFlash: 0, damageCooldown: 0,
    },
    car: { ...CAR },
    npc: { ...NPC },
    ammo: cloneAmmo(),
    bullets: [], enemies: [], explosions: [], drops: [], particles: [],
    wave: 0, waveTimer: 0, waveDelay: 1200, waveActive: false,
    spawnQueue: 0, spawnTimer: 0,
    boss: null, kills: 0, elapsed: 0, cameraX: 0, cameraY: 0,
    nearNpc: false, nearCar: false,
    paused: false, gameOver: false, dialogTimer: 0, shotFlash: 0,
    upgrades: { dmgMult: 1, fireRateMult: 1, speedMult: 1, pierceBonus: 0, multishot: 0, regen: 0, lifesteal: 0, explosiveMult: 1, armor: 0, slow: false },
    pendingUpgrade: false,
    moveDir: 0, // last move angle for facing when idle
    gamepadIndex: null,
  });

  /* -------- enemies -------- */
  const spawnEnemy = (s, type = "raider") => {
    const angle = Math.random() * Math.PI * 2;
    const rr = 700 + Math.random() * 300;
    let x = clamp(s.player.x + Math.cos(angle) * rr, 40, WORLD_W - 40);
    let y = clamp(s.player.y + Math.sin(angle) * rr, 40, WORLD_H - 40);
    const T = {
      raider: { hp: 30,  speed: 1.2, dmg: 8,  r: 13, color: "#e85d3a" },
      brute:  { hp: 80,  speed: 0.9, dmg: 16, r: 18, color: "#a23a18" },
      runner: { hp: 18,  speed: 2.2, dmg: 6,  r: 11, color: "#ffae3a" },
      spitter:{ hp: 35,  speed: 1.0, dmg: 4,  r: 13, color: "#8e44ad", ranged: true,  range: 320, shootCd: 1400, projDmg: 10 },
      tank:   { hp: 220, speed: 0.55,dmg: 22, r: 24, color: "#5a4a3a" },
      bomber: { hp: 22,  speed: 1.6, dmg: 0,  r: 12, color: "#ff3b3b", suicide: true, boom: 80, boomDmg: 35 },
    };
    const t = T[type] || T.raider;
    s.enemies.push({
      x, y, vx: 0, vy: 0,
      hp: t.hp * (1 + s.wave * 0.05), maxHp: t.hp * (1 + s.wave * 0.05),
      speed: t.speed, dmg: t.dmg, r: t.r, color: t.color,
      type, hitFlash: 0, slowT: 0,
      ranged: !!t.ranged, range: t.range || 0, shootCd: t.shootCd || 0, projDmg: t.projDmg || 0,
      suicide: !!t.suicide, boom: t.boom || 0, boomDmg: t.boomDmg || 0,
      shootTimer: Math.random() * (t.shootCd || 0),
    });
  };

  /* -------- bosses (4 variants by tier) -------- */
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
    const hp = (def.baseHp + 300 * tier) * (1 + cycle * 0.4);
    const angle = Math.random() * Math.PI * 2;
    const x = clamp(s.player.x + Math.cos(angle) * 600, 60, WORLD_W - 60);
    const y = clamp(s.player.y + Math.sin(angle) * 600, 60, WORLD_H - 60);
    s.boss = {
      x, y, vx: 0, vy: 0,
      hp, maxHp: hp,
      r: def.r, speed: def.speed + tier * 0.04,
      dmg: def.dmg + tier * 3,
      color: def.color, name: def.name, behavior: def.behavior,
      tier, hitFlash: 0,
      shootCd: 600, chargeCd: 2200, chargeDir: null, charging: 0, spawnCd: 4000,
    };
    audioRef.current?.bossRoar();
  };

  const startNextWave = (s) => {
    s.wave += 1;
    s.waveActive = true;
    s.waveTimer = 0;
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
    const w = s.wave;
    const pool = ["raider"];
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
    if (dist2(s.player.x, s.player.y, x, y) <= (radius * 0.7) ** 2) damagePlayer(s, dmg * 0.25);
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 4;
      s.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 500, color: "#ffae3a", r: 2 + Math.random() * 2 });
    }
  };

  const damagePlayer = (s, amt) => {
    if (s.player.damageCooldown > 0) return;
    const reduced = amt * (1 - s.upgrades.armor);
    s.player.hp -= reduced;
    s.player.hitFlash = 200;
    s.player.damageCooldown = 220;
    audioRef.current?.hurt();
    if (s.player.hp <= 0) {
      s.player.hp = 0;
      s.gameOver = true;
      audioRef.current?.death();
      setOverlay({ gameOver: true, paused: false, dialog: null, finalWave: s.wave, finalKills: s.kills, upgrades: null, muted: audioRef.current?.muted });
    }
  };

  /* -------- shooting -------- */
  const shoot = (s) => {
    const now = performance.now();
    const w = WEAPONS[s.player.weapon];
    const cd = w.fireRate * s.upgrades.fireRateMult;
    if (now - s.lastShot < cd) return;
    if (s.ammo[s.player.weapon] !== Infinity) {
      if (s.ammo[s.player.weapon] <= 0) return;
      s.ammo[s.player.weapon] -= 1;
    }
    s.lastShot = now;
    s.shotFlash = 60;
    audioRef.current?.shot(w.sprite.tone);

    const extra = s.upgrades.multishot;
    const baseAngle = s.player.facing;
    const expRad = (w.radius || 0) * s.upgrades.explosiveMult;
    const expDmg = w.dmg * s.upgrades.dmgMult * s.upgrades.explosiveMult;
    const normDmg = w.dmg * s.upgrades.dmgMult;

    const fire = (angle) => {
      s.bullets.push({
        x: s.player.x + Math.cos(angle) * 18,
        y: s.player.y + Math.sin(angle) * 18,
        vx: Math.cos(angle) * w.bulletSpeed,
        vy: Math.sin(angle) * w.bulletSpeed,
        dmg: w.explosive ? expDmg : normDmg,
        color: w.color, size: w.size, life: 900,
        explosive: !!w.explosive, radius: expRad,
        pierce: (w.pierce || 0) + s.upgrades.pierceBonus,
        hit: new Set(),
      });
    };

    if (w.pellets) {
      const total = w.pellets + extra;
      for (let i = 0; i < total; i++) fire(baseAngle + (Math.random() - 0.5) * w.spread * 2);
    } else {
      const total = 1 + extra;
      const spreadStep = 0.18;
      for (let i = 0; i < total; i++) {
        const off = total === 1 ? 0 : (i - (total - 1) / 2) * spreadStep;
        fire(baseAngle + off + (Math.random() - 0.5) * w.spread);
      }
    }

    for (let i = 0; i < 4; i++) {
      s.particles.push({
        x: s.player.x + Math.cos(s.player.facing) * 22,
        y: s.player.y + Math.sin(s.player.facing) * 22,
        vx: Math.cos(s.player.facing) * (2 + Math.random()),
        vy: Math.sin(s.player.facing) * (2 + Math.random()),
        life: 200, color: w.color, r: 2 + Math.random() * 2,
      });
    }
  };

  /* -------- input + setup -------- */
  useEffect(() => {
    audioRef.current = new AudioKit();
    const s = initState();
    stateRef.current = s;
    startNextWave(s);

    const startAudio = () => { audioRef.current.resume(); audioRef.current.startAmbient(); };

    const onKey = (e, down) => {
      const k = e.key.toLowerCase();
      s.keys[k] = down;
      if (down) {
        startAudio();
        if (["arrowup","arrowdown","arrowleft","arrowright"].includes(k) || e.key === " ") e.preventDefault();
        if (k >= "1" && k <= "6") s.player.weapon = parseInt(k, 10);
        if (k === "shift") toggleCar(s);
        if (k === "e") tryTalk(s);
        if (k === "p" && !s.gameOver && !s.pendingUpgrade) {
          s.paused = !s.paused;
          setOverlay((o) => ({ ...o, paused: s.paused }));
        }
        if (k === "m") {
          const m = !audioRef.current.muted;
          audioRef.current.setMuted(m);
          setOverlay((o) => ({ ...o, muted: m }));
        }
      }
    };
    const kd = (e) => onKey(e, true);
    const ku = (e) => onKey(e, false);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);

    const canvas = canvasRef.current;
    const onMove = (e) => {
      // OPTIONAL mouse aim (works only while moving the mouse over canvas)
      const rect = canvas.getBoundingClientRect();
      const mx = (e.clientX - rect.left) * (VIEW_W / rect.width);
      const my = (e.clientY - rect.top) * (VIEW_H / rect.height);
      s.mouseX = mx + s.cameraX; s.mouseY = my + s.cameraY;
      s.mouseActive = 350;
    };
    const onMouseDown = (e) => { startAudio(); s.keys[" "] = true; onMove(e); };
    const onMouseUp = () => { s.keys[" "] = false; };
    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("mousedown", onMouseDown);
    canvas.addEventListener("mouseup", onMouseUp);
    canvas.focus();

    // Gamepad
    const onGpConnect = (e) => { s.gamepadIndex = e.gamepad.index; };
    const onGpDisc = (e) => { if (s.gamepadIndex === e.gamepad.index) s.gamepadIndex = null; };
    window.addEventListener("gamepadconnected", onGpConnect);
    window.addEventListener("gamepaddisconnected", onGpDisc);

    let raf;
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(50, now - last); last = now;
      if (!s.paused && !s.gameOver && !s.pendingUpgrade) update(s, dt);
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

  const toggleCar = (s) => {
    if (s.player.inCar) {
      s.player.inCar = false;
      s.player.x = s.car.x + 60; s.player.y = s.car.y;
    } else if (dist2(s.player.x, s.player.y, s.car.x, s.car.y) < 60 * 60 && s.car.hp > 0) {
      s.player.inCar = true; s.car.x = s.player.x; s.car.y = s.player.y;
    }
  };
  const tryTalk = (s) => {
    if (dist2(s.player.x, s.player.y, s.npc.x, s.npc.y) < 70 * 70) {
      const line = s.npc.lines[Math.floor(Math.random() * s.npc.lines.length)];
      setOverlay((o) => ({ ...o, dialog: { name: s.npc.name, text: line } }));
      s.dialogTimer = 3500;
    }
  };

  /* -------- gamepad poll -------- */
  const pollGamepad = (s) => {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const p of pads) if (p && p.connected) { gp = p; break; }
    if (!gp) { s._gpPrev = s._gpPrev || {}; return null; }
    const prev = s._gpPrev || {};
    const cur = {};
    gp.buttons.forEach((b, i) => { cur[i] = b.pressed; });
    const press = (i) => cur[i] && !prev[i];

    // Movement: left stick + dpad
    let lx = gp.axes[0] || 0, ly = gp.axes[1] || 0;
    if (Math.abs(lx) < 0.18) lx = 0;
    if (Math.abs(ly) < 0.18) ly = 0;
    if (cur[14]) lx -= 1; if (cur[15]) lx += 1;
    if (cur[12]) ly -= 1; if (cur[13]) ly += 1;

    // Right stick aim
    let rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
    if (Math.abs(rx) < 0.22) rx = 0;
    if (Math.abs(ry) < 0.22) ry = 0;

    // Buttons (Xbox layout): 0=A 1=B 2=X 3=Y, 4/5 LB/RB, 7=RT-ish, 9=Start
    const shoot = !!cur[0] || !!cur[7] || (gp.buttons[7] && gp.buttons[7].value > 0.4);
    if (press(2)) toggleCar(s);     // X = car
    if (press(3)) tryTalk(s);       // Y = talk
    if (press(9)) { s.paused = !s.paused; setOverlay((o) => ({ ...o, paused: s.paused })); }
    if (press(5)) s.player.weapon = (s.player.weapon % 6) + 1;
    if (press(4)) s.player.weapon = s.player.weapon === 1 ? 6 : s.player.weapon - 1;

    s._gpPrev = cur;
    return { lx, ly, rx, ry, shoot };
  };

  /* -------- update -------- */
  const update = (s, dt) => {
    s.elapsed += dt;
    if (s.mouseActive) s.mouseActive = Math.max(0, s.mouseActive - dt);

    const gp = pollGamepad(s);
    const k = s.keys;

    let mx = 0, my = 0;
    if (k["arrowup"] || k["w"]) my -= 1;
    if (k["arrowdown"] || k["s"]) my += 1;
    if (k["arrowleft"] || k["a"]) mx -= 1;
    if (k["arrowright"] || k["d"]) mx += 1;
    if (gp) { mx += gp.lx; my += gp.ly; }
    const lenM = Math.hypot(mx, my);
    if (lenM > 1) { mx /= lenM; my /= lenM; }

    // Aim: priority -> right stick > recent mouse > movement direction > last
    let aimSet = false;
    if (gp && Math.hypot(gp.rx, gp.ry) > 0.25) {
      s.player.facing = Math.atan2(gp.ry, gp.rx); aimSet = true;
    }
    if (!aimSet && s.mouseActive > 0 && s.mouseX != null) {
      s.player.facing = Math.atan2(s.mouseY - s.player.y, s.mouseX - s.player.x); aimSet = true;
    }
    if (!aimSet && lenM > 0.05) {
      s.player.facing = Math.atan2(my, mx);
    }

    const speed = (s.player.inCar ? 6.5 : s.player.speed) * s.upgrades.speedMult;
    s.player.x = clamp(s.player.x + mx * speed * (dt / 16.6), 20, WORLD_W - 20);
    s.player.y = clamp(s.player.y + my * speed * (dt / 16.6), 20, WORLD_H - 20);
    if (s.player.inCar) { s.car.x = s.player.x; s.car.y = s.player.y; }

    // Regen
    if (s.upgrades.regen > 0 && s.player.hp < s.player.maxHp) {
      s.player.hp = Math.min(s.player.maxHp, s.player.hp + s.upgrades.regen * (dt / 1000));
    }

    if (k[" "] || (gp && gp.shoot)) shoot(s);

    s.player.hitFlash = Math.max(0, s.player.hitFlash - dt);
    s.player.damageCooldown = Math.max(0, s.player.damageCooldown - dt);
    s.shotFlash = Math.max(0, s.shotFlash - dt);
    s.dialogTimer -= dt;
    if (s.dialogTimer <= 0 && overlay.dialog) setOverlay((o) => ({ ...o, dialog: null }));

    s.nearNpc = dist2(s.player.x, s.player.y, s.npc.x, s.npc.y) < 70 * 70;
    s.nearCar = !s.player.inCar && dist2(s.player.x, s.player.y, s.car.x, s.car.y) < 60 * 60 && s.car.hp > 0;

    if (s.waveActive) {
      s.spawnTimer -= dt;
      if (s.spawnQueue > 0 && s.spawnTimer <= 0) {
        spawnEnemy(s, rollEnemyType(s));
        s.spawnQueue -= 1;
        s.spawnTimer = 300 + Math.random() * 400;
      }
      if (s.spawnQueue === 0 && s.enemies.length === 0 && !s.boss) {
        s.waveActive = false;
        for (let i = 0; i < 3; i++) dropPickup(s, s.player.x + rand(-120, 120), s.player.y + rand(-120, 120), Math.random() < 0.5 ? "ammo" : "health");
        // Trigger upgrade picker
        s.pendingUpgrade = true;
        const pool = [...UPGRADES_POOL].sort(() => Math.random() - 0.5);
        const choices = pool.slice(0, 3);
        audioRef.current?.upgrade();
        setOverlay((o) => ({ ...o, upgrades: choices }));
      }
    }

    // bullets
    for (let i = s.bullets.length - 1; i >= 0; i--) {
      const b = s.bullets[i];
      b.x += b.vx * (dt / 16.6); b.y += b.vy * (dt / 16.6); b.life -= dt;
      let kill = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > WORLD_W || b.y > WORLD_H;

      if (!kill && b.enemy) {
        // enemy bullet vs player
        const hr = (s.player.inCar ? 28 : s.player.r) + b.size;
        if (dist2(b.x, b.y, s.player.x, s.player.y) < hr * hr) {
          if (s.player.inCar) s.car.hp -= 3; else damagePlayer(s, b.damage || 10);
          kill = true;
        }
      } else if (!kill) {
        for (const e of s.enemies) {
          if (b.hit.has(e)) continue;
          if (dist2(b.x, b.y, e.x, e.y) < (e.r + b.size) ** 2) {
            if (b.explosive) { explode(s, b.x, b.y, b.radius, b.dmg); kill = true; break; }
            e.hp -= b.dmg;
            if (s.upgrades.lifesteal > 0) s.player.hp = Math.min(s.player.maxHp, s.player.hp + b.dmg * s.upgrades.lifesteal);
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
            if (s.upgrades.lifesteal > 0) s.player.hp = Math.min(s.player.maxHp, s.player.hp + b.dmg * s.upgrades.lifesteal);
            s.boss.hitFlash = 100;
            b.hit.add(s.boss);
            if (b.pierce > 0) b.pierce -= 1; else kill = true;
          }
        }
      }
      if (kill) s.bullets.splice(i, 1);
    }

    // enemies
    for (let i = s.enemies.length - 1; i >= 0; i--) {
      const e = s.enemies[i];
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.slowT = Math.max(0, e.slowT - dt);
      const dx = s.player.x - e.x, dy = s.player.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const slow = e.slowT > 0 ? 0.5 : 1;
      // ranged: maintain distance & shoot
      if (e.ranged && d < e.range) {
        // keep distance
        if (d < e.range * 0.7) { e.x -= (dx / d) * e.speed * slow * (dt / 16.6); e.y -= (dy / d) * e.speed * slow * (dt / 16.6); }
        e.shootTimer -= dt;
        if (e.shootTimer <= 0) {
          e.shootTimer = e.shootCd;
          const a = Math.atan2(dy, dx);
          s.bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 5, vy: Math.sin(a) * 5, color: "#cc6cff", size: 4, life: 1400, enemy: true, damage: e.projDmg, dmg: 0, hit: new Set() });
        }
      } else {
        e.x += (dx / d) * e.speed * slow * (dt / 16.6);
        e.y += (dy / d) * e.speed * slow * (dt / 16.6);
      }
      const hitR = (s.player.inCar ? 30 : s.player.r) + e.r;
      if (dist2(e.x, e.y, s.player.x, s.player.y) < hitR * hitR) {
        if (e.suicide) {
          explode(s, e.x, e.y, e.boom, e.boomDmg);
          e.hp = 0;
        } else if (s.player.inCar) {
          e.hp -= 35; e.hitFlash = 80; s.car.hp -= 4;
          if (s.car.hp <= 0) { s.car.hp = 0; s.player.inCar = false; }
        } else {
          damagePlayer(s, e.dmg);
        }
      }
      if (e.hp <= 0) {
        s.kills += 1;
        if (e.suicide && e.hitFlash === 0) explode(s, e.x, e.y, e.boom, e.boomDmg);
        for (let p = 0; p < 12; p++) {
          const a = Math.random() * Math.PI * 2;
          s.particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, life: 400, color: e.color, r: 2 + Math.random() * 2 });
        }
        if (Math.random() < (e.type === "tank" ? 0.7 : 0.35)) dropPickup(s, e.x, e.y);
        s.enemies.splice(i, 1);
      }
    }

    // boss AI
    if (s.boss) {
      const b = s.boss;
      b.hitFlash = Math.max(0, b.hitFlash - dt);
      const dx = s.player.x - b.x, dy = s.player.y - b.y;
      const d = Math.hypot(dx, dy) || 1;

      if (b.behavior === "charge") {
        if (b.charging > 0) {
          b.x += Math.cos(b.chargeDir) * 6.5 * (dt / 16.6);
          b.y += Math.sin(b.chargeDir) * 6.5 * (dt / 16.6);
          b.charging -= dt;
        } else {
          b.x += (dx / d) * b.speed * (dt / 16.6);
          b.y += (dy / d) * b.speed * (dt / 16.6);
          b.chargeCd -= dt;
          if (b.chargeCd <= 0 && d < 600) { b.chargeCd = 2600; b.chargeDir = Math.atan2(dy, dx); b.charging = 700; }
        }
      } else if (b.behavior === "snipe") {
        // keep distance
        if (d < 420) { b.x -= (dx / d) * b.speed * (dt / 16.6); b.y -= (dy / d) * b.speed * (dt / 16.6); }
        else { b.x += (dx / d) * b.speed * 0.4 * (dt / 16.6); b.y += (dy / d) * b.speed * 0.4 * (dt / 16.6); }
        b.shootCd -= dt;
        if (b.shootCd <= 0) {
          b.shootCd = 1400;
          const a = Math.atan2(dy, dx);
          s.bullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * 12, vy: Math.sin(a) * 12, color: "#2af0ff", size: 5, life: 1800, enemy: true, damage: 28, dmg: 0, hit: new Set() });
        }
      } else if (b.behavior === "spawn") {
        b.x += (dx / d) * b.speed * (dt / 16.6);
        b.y += (dy / d) * b.speed * (dt / 16.6);
        b.spawnCd -= dt;
        if (b.spawnCd <= 0) { b.spawnCd = 5500; for (let i = 0; i < 3; i++) spawnEnemy(s, Math.random() < 0.5 ? "runner" : "bomber"); }
      } else { // spray
        b.x += (dx / d) * b.speed * (dt / 16.6);
        b.y += (dy / d) * b.speed * (dt / 16.6);
        b.shootCd -= dt;
        if (b.shootCd <= 0 && d < 700) {
          b.shootCd = 900;
          for (let i = -2; i <= 2; i++) {
            const ang = Math.atan2(dy, dx) + i * 0.15;
            s.bullets.push({ x: b.x, y: b.y, vx: Math.cos(ang) * 6, vy: Math.sin(ang) * 6, color: "#e85d3a", size: 4, life: 1500, enemy: true, damage: 12, dmg: 0, hit: new Set() });
          }
        }
      }

      const hitR = (s.player.inCar ? 32 : s.player.r) + b.r;
      if (dist2(b.x, b.y, s.player.x, s.player.y) < hitR * hitR) {
        if (s.player.inCar) s.car.hp -= 2;
        else damagePlayer(s, b.dmg);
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

    // explosions
    for (let i = s.explosions.length - 1; i >= 0; i--) {
      const ex = s.explosions[i];
      ex.life -= dt; ex.r = ex.max * (1 - ex.life / 380);
      if (ex.life <= 0) s.explosions.splice(i, 1);
    }

    // particles
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const p = s.particles[i];
      p.x += p.vx; p.y += p.vy; p.vx *= 0.94; p.vy *= 0.94; p.life -= dt;
      if (p.life <= 0) s.particles.splice(i, 1);
    }

    // drops
    for (let i = s.drops.length - 1; i >= 0; i--) {
      const d = s.drops[i];
      d.bob += dt * 0.005; d.life -= dt;
      if (dist2(d.x, d.y, s.player.x, s.player.y) < (d.r + s.player.r + 4) ** 2) {
        audioRef.current?.pickup();
        if (d.kind === "health") s.player.hp = Math.min(s.player.maxHp, s.player.hp + 30);
        else if (d.kind === "ammo") {
          const w = s.player.weapon;
          if (s.ammo[w] !== Infinity) s.ammo[w] += Math.ceil(WEAPONS[w].ammo * 0.35);
          else {
            const keys = ["2","3","4","5","6"];
            const choice = keys[Math.floor(Math.random() * keys.length)];
            s.ammo[choice] += Math.ceil(WEAPONS[choice].ammo * 0.35);
          }
        }
        s.drops.splice(i, 1);
        continue;
      }
      if (d.life <= 0) s.drops.splice(i, 1);
    }

    s.cameraX = clamp(s.player.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    s.cameraY = clamp(s.player.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  };

  /* -------- weapon sprite -------- */
  const drawWeapon = (ctx, weapon, flash) => {
    const sp = weapon.sprite;
    // gun is drawn in player local space, facing +X. Translation+rotation already applied.
    const off = 8;
    // grip / receiver
    ctx.fillStyle = "#1a1a1a";
    ctx.fillRect(off - 4, -sp.w / 2 - 1, 5, sp.w + 2);
    // barrel/body
    ctx.fillStyle = "#2a2a2a";
    ctx.fillRect(off, -sp.w / 2, sp.len, sp.w);
    // highlights
    ctx.fillStyle = "#4a4a4a";
    ctx.fillRect(off, -sp.w / 2, sp.len, 1);
    // weapon-specific accents
    if (sp.scope) {
      ctx.fillStyle = "#111";
      ctx.fillRect(off + sp.len * 0.35, -sp.w / 2 - 4, 8, 3);
      ctx.fillStyle = "#2af0ff";
      ctx.fillRect(off + sp.len * 0.35 + 2, -sp.w / 2 - 3, 4, 1);
    }
    if (sp.mag) {
      ctx.fillStyle = "#1a1a1a";
      ctx.fillRect(off + 4, sp.w / 2, 7, 6);
    }
    if (sp.tube) {
      // RPG warhead
      ctx.fillStyle = weapon.color;
      ctx.beginPath();
      ctx.moveTo(off + sp.len, -sp.w / 2 - 2);
      ctx.lineTo(off + sp.len + 6, 0);
      ctx.lineTo(off + sp.len, sp.w / 2 + 2);
      ctx.closePath(); ctx.fill();
    }
    if (sp.twin) {
      // shotgun double barrel
      ctx.fillStyle = "#3a3a3a";
      ctx.fillRect(off, -sp.w / 2 - 2, sp.len, 2);
      ctx.fillRect(off, sp.w / 2, sp.len, 2);
    }
    // muzzle flash
    if (flash) {
      ctx.fillStyle = "#fff066";
      ctx.beginPath();
      ctx.moveTo(off + sp.len + (sp.tube ? 8 : 0), -sp.w);
      ctx.lineTo(off + sp.len + (sp.tube ? 18 : 12), 0);
      ctx.lineTo(off + sp.len + (sp.tube ? 8 : 0), sp.w);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(off + sp.len + (sp.tube ? 6 : 1), 0, 2, 0, Math.PI * 2); ctx.fill();
    }
  };

  /* -------- draw -------- */
  const draw = (s) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#0a1208";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const cellSize = WORLD_W / TERRAIN.cells;
    const startX = Math.max(0, Math.floor(s.cameraX / cellSize));
    const startY = Math.max(0, Math.floor(s.cameraY / cellSize));
    const endX = Math.min(TERRAIN.cells, Math.ceil((s.cameraX + VIEW_W) / cellSize));
    const endY = Math.min(TERRAIN.cells, Math.ceil((s.cameraY + VIEW_H) / cellSize));
    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        const n = TERRAIN.data[y][x];
        const v = (n + 1.5) / 3;
        const r = Math.floor(80 + v * 35);
        const g = Math.floor(70 + v * 28);
        const bl = Math.floor(40 + v * 18);
        ctx.fillStyle = `rgb(${r},${g},${bl})`;
        ctx.fillRect(x * cellSize - s.cameraX, y * cellSize - s.cameraY, cellSize + 1, cellSize + 1);
      }
    }

    for (const w of WATER_POOLS) {
      const wx = w.x - s.cameraX, wy = w.y - s.cameraY;
      if (wx + w.r < 0 || wy + w.r < 0 || wx - w.r > VIEW_W || wy - w.r > VIEW_H) continue;
      const grad = ctx.createRadialGradient(wx, wy, 10, wx, wy, w.r);
      grad.addColorStop(0, "#2af0ffaa"); grad.addColorStop(0.6, "#1a8aa688"); grad.addColorStop(1, "#0a1208");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(wx, wy, w.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.arc(wx, wy, w.r * (0.3 + i * 0.2) + Math.sin(s.elapsed * 0.002 + i) * 4, 0, Math.PI * 2); ctx.stroke();
      }
    }

    for (let i = 0; i < 60; i++) {
      const dx = (i * 137 % WORLD_W);
      const dy = ((i * 271 + 113) % WORLD_H);
      const sx = dx - s.cameraX, sy = dy - s.cameraY;
      if (sx < -8 || sy < -8 || sx > VIEW_W + 8 || sy > VIEW_H + 8) continue;
      ctx.fillStyle = "#3a3528";
      ctx.fillRect(sx, sy, 4, 4);
    }

    if (s.car.hp > 0) {
      const cx = s.car.x - s.cameraX, cy = s.car.y - s.cameraY;
      ctx.save(); ctx.translate(cx, cy);
      if (s.player.inCar) ctx.rotate(s.player.facing);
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

    {
      const nx = s.npc.x - s.cameraX, ny = s.npc.y - s.cameraY;
      ctx.fillStyle = "#f4ead0"; ctx.beginPath(); ctx.arc(nx, ny, s.npc.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#3a1810"; ctx.fillRect(nx - 4, ny - 6, 8, 4);
      if (s.nearNpc) {
        ctx.fillStyle = "#c8ff2a"; ctx.font = "16px VT323, monospace"; ctx.textAlign = "center";
        ctx.fillText("[E] TALK", nx, ny - 22);
      }
    }
    if (s.nearCar) {
      const cx = s.car.x - s.cameraX, cy = s.car.y - s.cameraY;
      ctx.fillStyle = "#c8ff2a"; ctx.font = "16px VT323, monospace"; ctx.textAlign = "center";
      ctx.fillText("[SHIFT] DRIVE", cx, cy - 36);
    }

    for (const d of s.drops) {
      const dx = d.x - s.cameraX, dy = d.y - s.cameraY + Math.sin(d.bob) * 3;
      if (dx < -20 || dy < -20 || dx > VIEW_W + 20 || dy > VIEW_H + 20) continue;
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

    // enemies
    for (const e of s.enemies) {
      const ex = e.x - s.cameraX, ey = e.y - s.cameraY;
      if (ex < -40 || ey < -40 || ex > VIEW_W + 40 || ey > VIEW_H + 40) continue;
      ctx.fillStyle = e.hitFlash > 0 ? "#fff" : e.color;
      ctx.beginPath(); ctx.arc(ex, ey, e.r, 0, Math.PI * 2); ctx.fill();
      // type marker
      ctx.fillStyle = "#000";
      ctx.fillRect(ex - 4, ey - 4, 3, 3); ctx.fillRect(ex + 1, ey - 4, 3, 3);
      if (e.type === "tank") {
        ctx.strokeStyle = "#222"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(ex, ey, e.r - 3, 0, Math.PI * 2); ctx.stroke();
      }
      if (e.type === "spitter") {
        ctx.fillStyle = "#cc6cff"; ctx.fillRect(ex - 2, ey - 16, 4, 8);
      }
      if (e.type === "bomber") {
        ctx.fillStyle = Math.sin(s.elapsed * 0.02) > 0 ? "#ff0" : "#000";
        ctx.fillRect(ex - 3, ey + 4, 6, 3);
      }
      if (e.slowT > 0) {
        ctx.strokeStyle = "#2af0ff"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(ex, ey, e.r + 3, 0, Math.PI * 2); ctx.stroke();
      }
      if (e.hp < e.maxHp) {
        ctx.fillStyle = "#000"; ctx.fillRect(ex - e.r, ey - e.r - 6, e.r * 2, 3);
        ctx.fillStyle = "#c8ff2a"; ctx.fillRect(ex - e.r, ey - e.r - 6, (e.r * 2) * (e.hp / e.maxHp), 3);
      }
    }

    // boss
    if (s.boss) {
      const b = s.boss;
      const bx = b.x - s.cameraX, by = b.y - s.cameraY;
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
      // tier badge
      ctx.fillStyle = "#000";
      ctx.fillRect(bx - 10, by - 6, 6, 6);
      ctx.fillRect(bx + 4, by - 6, 6, 6);
      if (b.behavior === "charge" && b.charging > 0) {
        ctx.strokeStyle = "#ff3b3b"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(bx, by, b.r + 8, 0, Math.PI * 2); ctx.stroke();
      }
    }

    // bullets
    for (const b of s.bullets) {
      const bx = b.x - s.cameraX, by = b.y - s.cameraY;
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(bx, by, b.size, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = b.color; ctx.globalAlpha = 0.5; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(bx - b.vx * 2, by - b.vy * 2); ctx.lineTo(bx, by); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // explosions
    for (const ex of s.explosions) {
      const cx = ex.x - s.cameraX, cy = ex.y - s.cameraY;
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
      ctx.fillRect(p.x - s.cameraX, p.y - s.cameraY, p.r, p.r);
    }
    ctx.globalAlpha = 1;

    // player + weapon
    if (!s.player.inCar) {
      const px = s.player.x - s.cameraX, py = s.player.y - s.cameraY;
      // shadow
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath(); ctx.ellipse(px, py + 10, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
      // body
      ctx.fillStyle = s.player.hitFlash > 0 ? "#fff" : "#c8ff2a";
      ctx.beginPath(); ctx.arc(px, py, s.player.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#000"; ctx.fillRect(px - 4, py - 4, 3, 3); ctx.fillRect(px + 1, py - 4, 3, 3);
      // weapon
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(s.player.facing);
      drawWeapon(ctx, WEAPONS[s.player.weapon], s.shotFlash > 0);
      ctx.restore();
    } else {
      const cx = s.car.x - s.cameraX, cy = s.car.y - s.cameraY;
      ctx.fillStyle = "#c8ff2a"; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
    }

    drawHUD(s, ctx);
    drawMinimap(s, ctx);
  };

  const drawHUD = (s, ctx) => {
    ctx.fillStyle = "#0c1208cc"; ctx.fillRect(16, 16, 280, 70);
    ctx.strokeStyle = "#7ea317"; ctx.strokeRect(16, 16, 280, 70);
    ctx.fillStyle = "#c8ff2a"; ctx.font = "18px VT323, monospace"; ctx.textAlign = "left";
    ctx.fillText(`HP`, 28, 38);
    ctx.fillStyle = "#3a1810"; ctx.fillRect(56, 24, 220, 18);
    const hpPct = s.player.hp / s.player.maxHp;
    ctx.fillStyle = hpPct > 0.5 ? "#c8ff2a" : hpPct > 0.25 ? "#ffae3a" : "#e85d3a";
    ctx.fillRect(56, 24, 220 * hpPct, 18);
    ctx.strokeStyle = "#7ea317"; ctx.strokeRect(56, 24, 220, 18);
    ctx.fillStyle = "#f4ead0"; ctx.font = "16px VT323, monospace";
    ctx.fillText(`${Math.ceil(s.player.hp)} / ${s.player.maxHp}`, 130, 38);
    const w = WEAPONS[s.player.weapon];
    ctx.fillStyle = "#c8ff2a"; ctx.font = "20px VT323, monospace";
    ctx.fillText(`[${s.player.weapon}] ${w.name}`, 28, 64);
    ctx.fillStyle = "#f4ead0";
    const ammoStr = s.ammo[s.player.weapon] === Infinity ? "∞" : s.ammo[s.player.weapon];
    ctx.fillText(`AMMO  ${ammoStr}`, 28, 82);

    const x0 = VIEW_W - 296;
    ctx.fillStyle = "#0c1208cc"; ctx.fillRect(x0, 16, 280, 70);
    ctx.strokeStyle = "#7ea317"; ctx.strokeRect(x0, 16, 280, 70);
    ctx.fillStyle = "#c8ff2a"; ctx.font = "20px VT323, monospace"; ctx.textAlign = "left";
    ctx.fillText(`WAVE ${s.wave}${s.wave % 5 === 0 ? "  ★ BOSS" : ""}`, x0 + 12, 38);
    ctx.fillStyle = "#f4ead0"; ctx.font = "16px VT323, monospace";
    if (s.waveActive) {
      const remaining = s.spawnQueue + s.enemies.length + (s.boss ? 1 : 0);
      ctx.fillText(`ENEMIES LEFT: ${remaining}`, x0 + 12, 58);
    } else if (s.pendingUpgrade) {
      ctx.fillStyle = "#c8ff2a"; ctx.fillText(`★ CHOOSE A PERK`, x0 + 12, 58);
    } else {
      ctx.fillText(`PREPARE...`, x0 + 12, 58);
    }
    ctx.fillStyle = "#f4ead0";
    ctx.fillText(`KILLS: ${s.kills}`, x0 + 12, 78);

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

    // hotbar with mini gun icon
    const slotW = 64, slots = 6;
    const hx = (VIEW_W - slotW * slots) / 2;
    const hy = VIEW_H - 78;
    for (let i = 1; i <= 6; i++) {
      const x = hx + (i - 1) * slotW;
      const active = i === s.player.weapon;
      ctx.fillStyle = active ? "#c8ff2a" : "#0c1208cc";
      ctx.fillRect(x, hy, slotW - 4, 58);
      ctx.strokeStyle = active ? "#fff" : "#7ea317";
      ctx.strokeRect(x, hy, slotW - 4, 58);
      // weapon icon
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

    // perks counter (bottom-left)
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
      ctx.fillStyle = "#0c1208cc";
      ctx.fillRect(16, VIEW_H - 36, 14 + labels.length * 110, 24);
      ctx.fillStyle = "#c8ff2a"; ctx.font = "14px VT323, monospace"; ctx.textAlign = "left";
      labels.forEach((l, i) => ctx.fillText(l, 24 + i * 110, VIEW_H - 20));
    }

    // gamepad indicator
    if (s.gamepadIndex !== null) {
      ctx.fillStyle = "#0c1208cc"; ctx.fillRect(VIEW_W - 96, VIEW_H - 36, 80, 24);
      ctx.fillStyle = "#2af0ff"; ctx.font = "14px VT323, monospace"; ctx.textAlign = "left";
      ctx.fillText("⊕ GAMEPAD", VIEW_W - 90, VIEW_H - 20);
    }
  };

  const drawMinimap = (s, ctx) => {
    const mw = 200, mh = 150;
    const mx = VIEW_W - mw - 16, my = VIEW_H - mh - 90;
    ctx.fillStyle = "#0c1208ee"; ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = "#7ea317"; ctx.strokeRect(mx, my, mw, mh);
    const sx = mw / WORLD_W, sy = mh / WORLD_H;
    ctx.fillStyle = "#2af0ff66";
    for (const w of WATER_POOLS) {
      ctx.beginPath(); ctx.arc(mx + w.x * sx, my + w.y * sy, w.r * sx, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = "#c8ff2a55";
    ctx.strokeRect(mx + s.cameraX * sx, my + s.cameraY * sy, VIEW_W * sx, VIEW_H * sy);
    if (s.car.hp > 0) { ctx.fillStyle = "#e85d3a"; ctx.fillRect(mx + s.car.x * sx - 2, my + s.car.y * sy - 2, 5, 5); }
    ctx.fillStyle = "#fff066"; ctx.fillRect(mx + s.npc.x * sx - 2, my + s.npc.y * sy - 2, 4, 4);
    for (const e of s.enemies) {
      ctx.fillStyle = e.type === "tank" ? "#5a4a3a" : e.type === "bomber" ? "#ff3b3b" : e.type === "spitter" ? "#cc6cff" : "#e85d3a";
      ctx.fillRect(mx + e.x * sx - 1, my + e.y * sy - 1, 3, 3);
    }
    if (s.boss) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(mx + s.boss.x * sx, my + s.boss.y * sy, 4, 0, Math.PI * 2); ctx.fill(); }
    for (const d of s.drops) {
      ctx.fillStyle = d.kind === "health" ? "#ff6090" : "#ffae3a";
      ctx.fillRect(mx + d.x * sx - 1, my + d.y * sy - 1, 2, 2);
    }
    ctx.fillStyle = "#c8ff2a"; ctx.beginPath(); ctx.arc(mx + s.player.x * sx, my + s.player.y * sy, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#c8ff2a"; ctx.font = "12px VT323, monospace"; ctx.textAlign = "left";
    ctx.fillText("MAP", mx + 6, my + 14);
  };

  /* -------- pick upgrade -------- */
  const pickUpgrade = (idx) => {
    const s = stateRef.current;
    if (!s.pendingUpgrade || !overlay.upgrades) return;
    const choice = overlay.upgrades[idx];
    choice.apply(s);
    s.pendingUpgrade = false;
    setOverlay((o) => ({ ...o, upgrades: null }));
    // brief delay then next wave
    s.waveTimer = 1200;
    setTimeout(() => {
      if (!s.gameOver) startNextWave(s);
    }, 800);
  };

  /* -------- retry -------- */
  const retry = () => {
    const s = initState();
    stateRef.current = s;
    startNextWave(s);
    setOverlay({ gameOver: false, paused: false, dialog: null, finalWave: 1, finalKills: 0, upgrades: null, muted: audioRef.current?.muted });
  };

  return (
    <div className="game-wrap" ref={wrapRef} data-testid="game-wrap">
      <canvas
        ref={canvasRef}
        width={VIEW_W}
        height={VIEW_H}
        className="game-canvas"
        tabIndex={0}
        data-testid="game-canvas"
        style={{ width: "min(96vw, calc(96vh * 16/9))", height: "auto" }}
      />

      {overlay.dialog && (
        <div className="dialog" data-testid="npc-dialog">
          <div className="npc-name">{overlay.dialog.name}</div>
          <div>{overlay.dialog.text}</div>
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
    </div>
  );
}

/* Lightweight number-key picker for upgrades */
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
