import React, { useEffect, useRef, useState } from "react";

/* ===========================================================
   WASTELAND RAIDER — Top-down survival shooter
   Canvas-based, single-file engine.
   =========================================================== */

const WORLD_W = 3200;
const WORLD_H = 2400;
const VIEW_W = 1280;
const VIEW_H = 720;

const WEAPONS = {
  1: { name: "Pistol",  dmg: 12, fireRate: 280, bulletSpeed: 9,  spread: 0.04, ammo: Infinity, color: "#f4ead0", size: 3,  pierce: 0 },
  2: { name: "AK-47",   dmg: 14, fireRate: 95,  bulletSpeed: 11, spread: 0.10, ammo: 90,       color: "#ffae3a", size: 3,  pierce: 0 },
  3: { name: "RPG",     dmg: 90, fireRate: 900, bulletSpeed: 7,  spread: 0,    ammo: 6,        color: "#e85d3a", size: 6,  pierce: 0, explosive: true, radius: 90 },
  4: { name: "Shotgun", dmg: 9,  fireRate: 520, bulletSpeed: 10, spread: 0.35, ammo: 24,       color: "#fff066", size: 3,  pierce: 0, pellets: 6 },
  5: { name: "Sniper",  dmg: 80, fireRate: 700, bulletSpeed: 18, spread: 0,    ammo: 12,       color: "#2af0ff", size: 4,  pierce: 3 },
  6: { name: "SMG",     dmg: 7,  fireRate: 55,  bulletSpeed: 10, spread: 0.14, ammo: 120,      color: "#c8ff2a", size: 2,  pierce: 0 },
};

// Mutable ammo per game (cloned from defaults each restart)
const cloneAmmo = () => {
  const a = {};
  for (const k of Object.keys(WEAPONS)) {
    a[k] = WEAPONS[k].ammo === Infinity ? Infinity : WEAPONS[k].ammo;
  }
  return a;
};

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };

// Procedural noise lookup (cheap deterministic terrain)
const TERRAIN = (() => {
  const cells = 80;
  const data = [];
  for (let y = 0; y < cells; y++) {
    const row = [];
    for (let x = 0; x < cells; x++) {
      const nx = x / cells, ny = y / cells;
      const n = Math.sin(nx * 6.28 * 3) * Math.cos(ny * 6.28 * 2)
             + Math.sin((nx + ny) * 6.28 * 5) * 0.5;
      row.push(n);
    }
    data.push(row);
  }
  return { cells, data };
})();

// Water pools (fixed positions)
const WATER_POOLS = [
  { x: 600,  y: 500,  r: 260 },
  { x: 2400, y: 1700, r: 320 },
  { x: 1200, y: 1900, r: 180 },
  { x: 2600, y: 600,  r: 220 },
];

// Car
const CAR = { x: 1700, y: 1200, w: 70, h: 38, hp: 200, maxHp: 200 };

// NPC
const NPC = {
  x: 1500, y: 1100, r: 14,
  name: "OLD MILES",
  lines: [
    "The bosses come every 5 waves. Save your RPG.",
    "Pools? Best place to hide and recover.",
    "Sniper rifle goes through three of them.",
    "Take the rig — it eats raiders for breakfast.",
  ],
};

export default function Game({ onExitToMenu }) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const stateRef = useRef(null);
  const [overlay, setOverlay] = useState({ gameOver: false, paused: false, dialog: null, finalWave: 1, finalKills: 0 });

  // ----------- init full state -----------
  const initState = () => ({
    keys: {},
    lastShot: 0,
    player: {
      x: WORLD_W / 2, y: WORLD_H / 2,
      vx: 0, vy: 0,
      r: 12, speed: 3.4,
      hp: 100, maxHp: 100,
      facing: 0,
      weapon: 1,
      inCar: false,
      hitFlash: 0,
      damageCooldown: 0,
    },
    car: { ...CAR },
    npc: { ...NPC },
    ammo: cloneAmmo(),
    bullets: [],
    enemies: [],
    explosions: [],
    drops: [],
    particles: [],
    wave: 0,
    waveTimer: 0,
    waveDelay: 4000,
    waveActive: false,
    enemiesThisWave: 0,
    spawnQueue: 0,
    spawnTimer: 0,
    boss: null,
    kills: 0,
    elapsed: 0,
    cameraX: 0,
    cameraY: 0,
    nearNpc: false,
    nearCar: false,
    paused: false,
    gameOver: false,
    dialogTimer: 0,
    shotFlash: 0,
  });

  // -------- enemy factories ----------
  const spawnEnemy = (s, type = "raider") => {
    // spawn at edge of world relative to player
    const angle = Math.random() * Math.PI * 2;
    const r = 700 + Math.random() * 300;
    let x = s.player.x + Math.cos(angle) * r;
    let y = s.player.y + Math.sin(angle) * r;
    x = clamp(x, 40, WORLD_W - 40);
    y = clamp(y, 40, WORLD_H - 40);

    const tiers = {
      raider:  { hp: 30, speed: 1.2, dmg: 8,  r: 13, color: "#e85d3a", reward: 1 },
      brute:   { hp: 80, speed: 0.9, dmg: 16, r: 18, color: "#a23a18", reward: 2 },
      runner:  { hp: 18, speed: 2.2, dmg: 6,  r: 11, color: "#ffae3a", reward: 1 },
    };
    const t = tiers[type] || tiers.raider;
    s.enemies.push({
      x, y, vx: 0, vy: 0,
      hp: t.hp, maxHp: t.hp,
      speed: t.speed,
      dmg: t.dmg,
      r: t.r,
      color: t.color,
      type, hitFlash: 0,
      reward: t.reward,
    });
  };

  const spawnBoss = (s) => {
    const angle = Math.random() * Math.PI * 2;
    const r = 600;
    const x = clamp(s.player.x + Math.cos(angle) * r, 60, WORLD_W - 60);
    const y = clamp(s.player.y + Math.sin(angle) * r, 60, WORLD_H - 60);
    const tier = Math.floor(s.wave / 5);
    const hp = 600 + tier * 350;
    s.boss = {
      x, y, vx: 0, vy: 0,
      hp, maxHp: hp,
      r: 36, speed: 0.95 + tier * 0.05,
      dmg: 22 + tier * 4,
      color: "#c8ff2a",
      shootCd: 0, hitFlash: 0,
      tier,
    };
  };

  const startNextWave = (s) => {
    s.wave += 1;
    const isBossWave = s.wave % 5 === 0;
    s.waveActive = true;
    s.waveTimer = 0;
    if (isBossWave) {
      spawnBoss(s);
      // Some minions with boss
      s.spawnQueue = 4 + Math.floor(s.wave / 5);
      s.enemiesThisWave = s.spawnQueue;
    } else {
      const n = 6 + s.wave * 2;
      s.spawnQueue = n;
      s.enemiesThisWave = n;
    }
    s.spawnTimer = 0;
  };

  const dropPickup = (s, x, y, force = null) => {
    let kind = force;
    if (!kind) {
      const roll = Math.random();
      if (roll < 0.18) kind = "health";
      else if (roll < 0.45) kind = "ammo";
      else return;
    }
    s.drops.push({
      x, y, r: 10, kind,
      bob: Math.random() * Math.PI * 2,
      life: 18000,
    });
  };

  const explode = (s, x, y, radius, dmg) => {
    s.explosions.push({ x, y, r: 0, max: radius, life: 380 });
    // Damage enemies
    for (const e of s.enemies) {
      if (dist2(e.x, e.y, x, y) <= radius * radius) {
        e.hp -= dmg;
        e.hitFlash = 100;
      }
    }
    if (s.boss && dist2(s.boss.x, s.boss.y, x, y) <= radius * radius) {
      s.boss.hp -= dmg * 0.6;
      s.boss.hitFlash = 100;
    }
    // Damage player too (RPG splash)
    if (dist2(s.player.x, s.player.y, x, y) <= (radius * 0.7) ** 2) {
      damagePlayer(s, dmg * 0.25);
    }
    // particles
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 4;
      s.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 500, color: "#ffae3a", r: 2 + Math.random() * 2 });
    }
  };

  const damagePlayer = (s, amt) => {
    if (s.player.damageCooldown > 0) return;
    s.player.hp -= amt;
    s.player.hitFlash = 200;
    s.player.damageCooldown = 220;
    if (s.player.hp <= 0) {
      s.player.hp = 0;
      s.gameOver = true;
      setOverlay({ gameOver: true, paused: false, dialog: null, finalWave: s.wave, finalKills: s.kills });
    }
  };

  // ----------- shooting -----------
  const shoot = (s) => {
    const now = performance.now();
    const w = WEAPONS[s.player.weapon];
    if (now - s.lastShot < w.fireRate) return;
    // ammo check
    if (s.ammo[s.player.weapon] !== Infinity) {
      if (s.ammo[s.player.weapon] <= 0) return;
      s.ammo[s.player.weapon] -= 1;
    }
    s.lastShot = now;
    s.shotFlash = 60;

    const fire = (angle) => {
      s.bullets.push({
        x: s.player.x + Math.cos(angle) * 18,
        y: s.player.y + Math.sin(angle) * 18,
        vx: Math.cos(angle) * w.bulletSpeed,
        vy: Math.sin(angle) * w.bulletSpeed,
        dmg: w.dmg,
        color: w.color,
        size: w.size,
        life: 900,
        explosive: !!w.explosive,
        radius: w.radius || 0,
        pierce: w.pierce || 0,
        hit: new Set(),
      });
    };

    if (w.pellets) {
      for (let i = 0; i < w.pellets; i++) {
        const a = s.player.facing + (Math.random() - 0.5) * w.spread * 2;
        fire(a);
      }
    } else {
      const a = s.player.facing + (Math.random() - 0.5) * w.spread;
      fire(a);
    }

    // muzzle particles
    for (let i = 0; i < 4; i++) {
      s.particles.push({
        x: s.player.x + Math.cos(s.player.facing) * 22,
        y: s.player.y + Math.sin(s.player.facing) * 22,
        vx: Math.cos(s.player.facing) * (2 + Math.random()) + (Math.random() - 0.5),
        vy: Math.sin(s.player.facing) * (2 + Math.random()) + (Math.random() - 0.5),
        life: 200,
        color: w.color,
        r: 2 + Math.random() * 2,
      });
    }
  };

  // ----------- input -----------
  useEffect(() => {
    const s = initState();
    stateRef.current = s;
    startNextWave(s);

    const onKey = (e, down) => {
      const k = e.key.toLowerCase();
      s.keys[k] = down;
      if (down) {
        if (["arrowup","arrowdown","arrowleft","arrowright"," "].includes(e.key.toLowerCase()) || e.key === " ") e.preventDefault();
        if (k >= "1" && k <= "6") s.player.weapon = parseInt(k, 10);
        if (k === "shift") {
          // toggle car
          if (s.player.inCar) {
            // exit
            s.player.inCar = false;
            s.player.x = s.car.x + 60;
            s.player.y = s.car.y;
          } else {
            // try enter
            if (dist2(s.player.x, s.player.y, s.car.x, s.car.y) < 60 * 60 && s.car.hp > 0) {
              s.player.inCar = true;
              s.car.x = s.player.x;
              s.car.y = s.player.y;
            }
          }
        }
        if (k === "e") {
          if (dist2(s.player.x, s.player.y, s.npc.x, s.npc.y) < 70 * 70) {
            const line = s.npc.lines[Math.floor(Math.random() * s.npc.lines.length)];
            setOverlay((o) => ({ ...o, dialog: { name: s.npc.name, text: line } }));
            s.dialogTimer = 3500;
          }
        }
        if (k === "p") {
          s.paused = !s.paused;
          setOverlay((o) => ({ ...o, paused: s.paused }));
        }
      }
    };
    const kd = (e) => onKey(e, true);
    const ku = (e) => onKey(e, false);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);

    // mouse aim
    const canvas = canvasRef.current;
    const onMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const mx = (e.clientX - rect.left) * (VIEW_W / rect.width);
      const my = (e.clientY - rect.top) * (VIEW_H / rect.height);
      const wx = mx + s.cameraX;
      const wy = my + s.cameraY;
      s.player.facing = Math.atan2(wy - s.player.y, wx - s.player.x);
    };
    const onMouseDown = (e) => { s.keys[" "] = true; onMove(e); };
    const onMouseUp = () => { s.keys[" "] = false; };
    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("mousedown", onMouseDown);
    canvas.addEventListener("mouseup", onMouseUp);
    canvas.focus();

    // game loop
    let raf;
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(50, now - last);
      last = now;
      if (!s.paused && !s.gameOver) update(s, dt);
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
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // -------- update --------
  const update = (s, dt) => {
    s.elapsed += dt;

    // player movement
    const k = s.keys;
    let mx = 0, my = 0;
    if (k["arrowup"] || k["w"]) my -= 1;
    if (k["arrowdown"] || k["s"]) my += 1;
    if (k["arrowleft"] || k["a"]) mx -= 1;
    if (k["arrowright"] || k["d"]) mx += 1;
    const len = Math.hypot(mx, my);
    if (len > 0) { mx /= len; my /= len; }

    const speed = s.player.inCar ? 6.5 : s.player.speed;
    s.player.x = clamp(s.player.x + mx * speed * (dt / 16.6), 20, WORLD_W - 20);
    s.player.y = clamp(s.player.y + my * speed * (dt / 16.6), 20, WORLD_H - 20);
    if (s.player.inCar) {
      s.car.x = s.player.x;
      s.car.y = s.player.y;
      if (len > 0) s.player.facing = Math.atan2(my, mx);
    }

    // shooting
    if (k[" "] || k["space"]) shoot(s);

    // cooldowns
    s.player.hitFlash = Math.max(0, s.player.hitFlash - dt);
    s.player.damageCooldown = Math.max(0, s.player.damageCooldown - dt);
    s.shotFlash = Math.max(0, s.shotFlash - dt);
    s.dialogTimer -= dt;
    if (s.dialogTimer <= 0 && overlay.dialog) setOverlay((o) => ({ ...o, dialog: null }));

    // proximity
    s.nearNpc = dist2(s.player.x, s.player.y, s.npc.x, s.npc.y) < 70 * 70;
    s.nearCar = !s.player.inCar && dist2(s.player.x, s.player.y, s.car.x, s.car.y) < 60 * 60 && s.car.hp > 0;

    // wave spawning
    if (s.waveActive) {
      s.spawnTimer -= dt;
      if (s.spawnQueue > 0 && s.spawnTimer <= 0) {
        const type = Math.random() < 0.15 ? "brute" : Math.random() < 0.35 ? "runner" : "raider";
        spawnEnemy(s, type);
        s.spawnQueue -= 1;
        s.spawnTimer = 350 + Math.random() * 400;
      }
      if (s.spawnQueue === 0 && s.enemies.length === 0 && !s.boss) {
        s.waveActive = false;
        s.waveTimer = s.waveDelay;
        // wave reward drops near player
        for (let i = 0; i < 3; i++) {
          dropPickup(s, s.player.x + rand(-120, 120), s.player.y + rand(-120, 120), Math.random() < 0.5 ? "ammo" : "health");
        }
      }
    } else {
      s.waveTimer -= dt;
      if (s.waveTimer <= 0) startNextWave(s);
    }

    // bullets
    for (let i = s.bullets.length - 1; i >= 0; i--) {
      const b = s.bullets[i];
      b.x += b.vx * (dt / 16.6);
      b.y += b.vy * (dt / 16.6);
      b.life -= dt;
      let kill = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > WORLD_W || b.y > WORLD_H;
      if (!kill) {
        // hit enemies
        for (const e of s.enemies) {
          if (b.hit.has(e)) continue;
          if (dist2(b.x, b.y, e.x, e.y) < (e.r + b.size) ** 2) {
            if (b.explosive) {
              explode(s, b.x, b.y, b.radius, b.dmg);
              kill = true; break;
            }
            e.hp -= b.dmg;
            e.hitFlash = 100;
            b.hit.add(e);
            if (b.pierce > 0) b.pierce -= 1;
            else { kill = true; break; }
          }
        }
        // hit boss
        if (!kill && s.boss && dist2(b.x, b.y, s.boss.x, s.boss.y) < (s.boss.r + b.size) ** 2 && !b.hit.has(s.boss)) {
          if (b.explosive) {
            explode(s, b.x, b.y, b.radius, b.dmg);
            kill = true;
          } else {
            s.boss.hp -= b.dmg;
            s.boss.hitFlash = 100;
            b.hit.add(s.boss);
            if (b.pierce > 0) b.pierce -= 1;
            else kill = true;
          }
        }
      }
      if (kill) s.bullets.splice(i, 1);
    }

    // enemies
    for (let i = s.enemies.length - 1; i >= 0; i--) {
      const e = s.enemies[i];
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      const dx = s.player.x - e.x, dy = s.player.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      e.x += (dx / d) * e.speed * (dt / 16.6);
      e.y += (dy / d) * e.speed * (dt / 16.6);
      // contact damage
      const hitR = (s.player.inCar ? 30 : s.player.r) + e.r;
      if (dist2(e.x, e.y, s.player.x, s.player.y) < hitR * hitR) {
        if (s.player.inCar) {
          // ram enemies for damage
          e.hp -= 35;
          e.hitFlash = 80;
          s.car.hp -= 4;
          if (s.car.hp <= 0) {
            s.car.hp = 0;
            s.player.inCar = false;
          }
        } else {
          damagePlayer(s, e.dmg);
        }
      }
      if (e.hp <= 0) {
        s.kills += 1;
        // particles
        for (let p = 0; p < 12; p++) {
          const a = Math.random() * Math.PI * 2;
          s.particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, life: 400, color: e.color, r: 2 + Math.random() * 2 });
        }
        // drop chance
        if (Math.random() < 0.35) dropPickup(s, e.x, e.y);
        s.enemies.splice(i, 1);
      }
    }

    // boss
    if (s.boss) {
      const b = s.boss;
      b.hitFlash = Math.max(0, b.hitFlash - dt);
      const dx = s.player.x - b.x, dy = s.player.y - b.y;
      const d = Math.hypot(dx, dy) || 1;
      b.x += (dx / d) * b.speed * (dt / 16.6);
      b.y += (dy / d) * b.speed * (dt / 16.6);
      b.shootCd -= dt;
      if (b.shootCd <= 0 && d < 700) {
        b.shootCd = 900;
        // spray
        for (let i = -2; i <= 2; i++) {
          const ang = Math.atan2(dy, dx) + i * 0.15;
          s.bullets.push({
            x: b.x, y: b.y,
            vx: Math.cos(ang) * 6, vy: Math.sin(ang) * 6,
            dmg: -1, // negative dmg flag => enemy bullet (use isEnemy instead)
            color: "#e85d3a",
            size: 4,
            life: 1500,
            enemy: true,
            damage: 12,
            hit: new Set(),
          });
        }
      }
      const hitR = (s.player.inCar ? 32 : s.player.r) + b.r;
      if (dist2(b.x, b.y, s.player.x, s.player.y) < hitR * hitR) {
        if (s.player.inCar) { s.car.hp -= 2; }
        else damagePlayer(s, b.dmg);
      }
      if (b.hp <= 0) {
        // explode
        explode(s, b.x, b.y, 120, 0);
        for (let p = 0; p < 60; p++) {
          const a = Math.random() * Math.PI * 2;
          s.particles.push({ x: b.x, y: b.y, vx: Math.cos(a) * 4, vy: Math.sin(a) * 4, life: 700, color: "#c8ff2a", r: 3 });
        }
        s.kills += 10;
        // big drops
        for (let i = 0; i < 5; i++) dropPickup(s, b.x + rand(-60, 60), b.y + rand(-60, 60), i < 2 ? "health" : "ammo");
        s.boss = null;
      }
    }

    // enemy bullets (boss bullets)
    for (let i = s.bullets.length - 1; i >= 0; i--) {
      const b = s.bullets[i];
      if (!b.enemy) continue;
      const hr = (s.player.inCar ? 28 : s.player.r) + b.size;
      if (dist2(b.x, b.y, s.player.x, s.player.y) < hr * hr) {
        if (s.player.inCar) s.car.hp -= 3;
        else damagePlayer(s, b.damage);
        s.bullets.splice(i, 1);
      }
    }

    // explosions
    for (let i = s.explosions.length - 1; i >= 0; i--) {
      const ex = s.explosions[i];
      ex.life -= dt;
      ex.r = ex.max * (1 - ex.life / 380);
      if (ex.life <= 0) s.explosions.splice(i, 1);
    }

    // particles
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const p = s.particles[i];
      p.x += p.vx; p.y += p.vy;
      p.vx *= 0.94; p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) s.particles.splice(i, 1);
    }

    // drops pickup
    for (let i = s.drops.length - 1; i >= 0; i--) {
      const d = s.drops[i];
      d.bob += dt * 0.005;
      d.life -= dt;
      if (dist2(d.x, d.y, s.player.x, s.player.y) < (d.r + s.player.r + 4) ** 2) {
        if (d.kind === "health") {
          s.player.hp = Math.min(s.player.maxHp, s.player.hp + 30);
        } else if (d.kind === "ammo") {
          // refill current weapon (or random non-pistol)
          const w = s.player.weapon;
          if (s.ammo[w] !== Infinity) s.ammo[w] += Math.ceil(WEAPONS[w].ammo * 0.35);
          else {
            // pistol picked: refill a random gun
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

    // camera follows player
    s.cameraX = clamp(s.player.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    s.cameraY = clamp(s.player.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  };

  // -------- draw --------
  const draw = (s) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#0a1208";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // terrain (sand cells)
    const cellSize = WORLD_W / TERRAIN.cells;
    const startX = Math.max(0, Math.floor(s.cameraX / cellSize));
    const startY = Math.max(0, Math.floor(s.cameraY / cellSize));
    const endX = Math.min(TERRAIN.cells, Math.ceil((s.cameraX + VIEW_W) / cellSize));
    const endY = Math.min(TERRAIN.cells, Math.ceil((s.cameraY + VIEW_H) / cellSize));
    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        const n = TERRAIN.data[y][x];
        const v = (n + 1.5) / 3; // 0..1
        const r = Math.floor(80 + v * 35);
        const g = Math.floor(70 + v * 28);
        const bl = Math.floor(40 + v * 18);
        ctx.fillStyle = `rgb(${r},${g},${bl})`;
        ctx.fillRect(x * cellSize - s.cameraX, y * cellSize - s.cameraY, cellSize + 1, cellSize + 1);
      }
    }

    // water pools
    for (const w of WATER_POOLS) {
      const wx = w.x - s.cameraX, wy = w.y - s.cameraY;
      if (wx + w.r < 0 || wy + w.r < 0 || wx - w.r > VIEW_W || wy - w.r > VIEW_H) continue;
      const grad = ctx.createRadialGradient(wx, wy, 10, wx, wy, w.r);
      grad.addColorStop(0, "#2af0ffaa");
      grad.addColorStop(0.6, "#1a8aa688");
      grad.addColorStop(1, "#0a1208");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(wx, wy, w.r, 0, Math.PI * 2); ctx.fill();
      // wave lines
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(wx, wy, w.r * (0.3 + i * 0.2) + Math.sin(s.elapsed * 0.002 + i) * 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // scattered debris (deterministic)
    for (let i = 0; i < 60; i++) {
      const dx = (i * 137 % WORLD_W);
      const dy = ((i * 271 + 113) % WORLD_H);
      const sx = dx - s.cameraX, sy = dy - s.cameraY;
      if (sx < -8 || sy < -8 || sx > VIEW_W + 8 || sy > VIEW_H + 8) continue;
      ctx.fillStyle = "#3a3528";
      ctx.fillRect(sx, sy, 4, 4);
    }

    // car
    if (s.car.hp > 0) {
      const cx = s.car.x - s.cameraX, cy = s.car.y - s.cameraY;
      ctx.save();
      ctx.translate(cx, cy);
      if (s.player.inCar) ctx.rotate(s.player.facing);
      // body
      ctx.fillStyle = "#8b2f1f";
      ctx.fillRect(-35, -19, 70, 38);
      // roof
      ctx.fillStyle = "#3a1810";
      ctx.fillRect(-18, -14, 26, 28);
      // windshield
      ctx.fillStyle = "#2af0ff55";
      ctx.fillRect(8, -10, 8, 20);
      // wheels
      ctx.fillStyle = "#111";
      ctx.fillRect(-28, -22, 14, 6);
      ctx.fillRect(14, -22, 14, 6);
      ctx.fillRect(-28, 16, 14, 6);
      ctx.fillRect(14, 16, 14, 6);
      // spikes
      ctx.fillStyle = "#c8c8c8";
      ctx.beginPath();
      ctx.moveTo(35, -14); ctx.lineTo(46, -10); ctx.lineTo(35, -6); ctx.closePath();
      ctx.moveTo(35, 6); ctx.lineTo(46, 10); ctx.lineTo(35, 14); ctx.closePath();
      ctx.fill();
      ctx.restore();
      // car hp bar (above)
      if (s.car.hp < s.car.maxHp) {
        const w = 60;
        ctx.fillStyle = "#000";
        ctx.fillRect(cx - w / 2, cy - 32, w, 5);
        ctx.fillStyle = "#e85d3a";
        ctx.fillRect(cx - w / 2, cy - 32, w * (s.car.hp / s.car.maxHp), 5);
      }
    }

    // NPC
    {
      const nx = s.npc.x - s.cameraX, ny = s.npc.y - s.cameraY;
      ctx.fillStyle = "#f4ead0";
      ctx.beginPath(); ctx.arc(nx, ny, s.npc.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#3a1810";
      ctx.fillRect(nx - 4, ny - 6, 8, 4);
      if (s.nearNpc) {
        ctx.fillStyle = "#c8ff2a";
        ctx.font = "16px VT323, monospace";
        ctx.textAlign = "center";
        ctx.fillText("[E] TALK", nx, ny - 22);
      }
    }

    // car prompt
    if (s.nearCar) {
      const cx = s.car.x - s.cameraX, cy = s.car.y - s.cameraY;
      ctx.fillStyle = "#c8ff2a";
      ctx.font = "16px VT323, monospace";
      ctx.textAlign = "center";
      ctx.fillText("[SHIFT] DRIVE", cx, cy - 36);
    }

    // drops
    for (const d of s.drops) {
      const dx = d.x - s.cameraX, dy = d.y - s.cameraY + Math.sin(d.bob) * 3;
      if (dx < -20 || dy < -20 || dx > VIEW_W + 20 || dy > VIEW_H + 20) continue;
      ctx.save();
      ctx.translate(dx, dy);
      if (d.kind === "health") {
        ctx.fillStyle = "#e85d3a";
        ctx.fillRect(-8, -2, 16, 4);
        ctx.fillRect(-2, -8, 4, 16);
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1;
        ctx.strokeRect(-9, -9, 18, 18);
      } else {
        ctx.fillStyle = "#ffae3a";
        ctx.fillRect(-7, -8, 14, 16);
        ctx.fillStyle = "#000";
        ctx.fillRect(-5, -6, 10, 3);
        ctx.fillRect(-5, -1, 10, 2);
        ctx.fillRect(-5, 4, 10, 3);
      }
      // glow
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
      ctx.fillStyle = "#000";
      ctx.fillRect(ex - 4, ey - 4, 3, 3);
      ctx.fillRect(ex + 1, ey - 4, 3, 3);
      // hp bar small
      if (e.hp < e.maxHp) {
        ctx.fillStyle = "#000";
        ctx.fillRect(ex - e.r, ey - e.r - 6, e.r * 2, 3);
        ctx.fillStyle = "#c8ff2a";
        ctx.fillRect(ex - e.r, ey - e.r - 6, (e.r * 2) * (e.hp / e.maxHp), 3);
      }
    }

    // boss
    if (s.boss) {
      const b = s.boss;
      const bx = b.x - s.cameraX, by = b.y - s.cameraY;
      ctx.fillStyle = b.hitFlash > 0 ? "#fff" : b.color;
      ctx.beginPath(); ctx.arc(bx, by, b.r, 0, Math.PI * 2); ctx.fill();
      // spikes
      ctx.strokeStyle = "#8c2a14";
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4 + s.elapsed * 0.002;
        ctx.beginPath();
        ctx.moveTo(bx + Math.cos(a) * b.r, by + Math.sin(a) * b.r);
        ctx.lineTo(bx + Math.cos(a) * (b.r + 12), by + Math.sin(a) * (b.r + 12));
        ctx.stroke();
      }
      ctx.fillStyle = "#000";
      ctx.fillRect(bx - 10, by - 6, 6, 6);
      ctx.fillRect(bx + 4, by - 6, 6, 6);
    }

    // bullets
    for (const b of s.bullets) {
      const bx = b.x - s.cameraX, by = b.y - s.cameraY;
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(bx, by, b.size, 0, Math.PI * 2); ctx.fill();
      // tracer
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx - b.vx * 2, by - b.vy * 2);
      ctx.lineTo(bx, by);
      ctx.stroke();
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

    // player
    if (!s.player.inCar) {
      const px = s.player.x - s.cameraX, py = s.player.y - s.cameraY;
      // body
      ctx.fillStyle = s.player.hitFlash > 0 ? "#fff" : "#c8ff2a";
      ctx.beginPath(); ctx.arc(px, py, s.player.r, 0, Math.PI * 2); ctx.fill();
      // gun
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(s.player.facing);
      ctx.fillStyle = "#222";
      ctx.fillRect(6, -3, 18, 6);
      // muzzle flash
      if (s.shotFlash > 0) {
        ctx.fillStyle = "#fff066";
        ctx.beginPath();
        ctx.moveTo(24, -5); ctx.lineTo(34, 0); ctx.lineTo(24, 5); ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else {
      // driver indicator
      const cx = s.car.x - s.cameraX, cy = s.car.y - s.cameraY;
      ctx.fillStyle = "#c8ff2a";
      ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
    }

    // ----- HUD -----
    drawHUD(s, ctx);
    drawMinimap(s, ctx);
  };

  const drawHUD = (s, ctx) => {
    // top-left: health
    ctx.fillStyle = "#0c1208cc";
    ctx.fillRect(16, 16, 280, 70);
    ctx.strokeStyle = "#7ea317";
    ctx.strokeRect(16, 16, 280, 70);
    ctx.fillStyle = "#c8ff2a";
    ctx.font = "18px VT323, monospace";
    ctx.textAlign = "left";
    ctx.fillText(`HP`, 28, 38);
    // hp bar
    ctx.fillStyle = "#3a1810";
    ctx.fillRect(56, 24, 220, 18);
    const hpPct = s.player.hp / s.player.maxHp;
    ctx.fillStyle = hpPct > 0.5 ? "#c8ff2a" : hpPct > 0.25 ? "#ffae3a" : "#e85d3a";
    ctx.fillRect(56, 24, 220 * hpPct, 18);
    ctx.strokeStyle = "#7ea317";
    ctx.strokeRect(56, 24, 220, 18);
    ctx.fillStyle = "#f4ead0";
    ctx.font = "16px VT323, monospace";
    ctx.fillText(`${Math.ceil(s.player.hp)} / ${s.player.maxHp}`, 130, 38);

    // weapon
    const w = WEAPONS[s.player.weapon];
    ctx.fillStyle = "#c8ff2a";
    ctx.font = "20px VT323, monospace";
    ctx.fillText(`[${s.player.weapon}] ${w.name}`, 28, 64);
    ctx.fillStyle = "#f4ead0";
    const ammoStr = s.ammo[s.player.weapon] === Infinity ? "∞" : s.ammo[s.player.weapon];
    ctx.fillText(`AMMO  ${ammoStr}`, 28, 82);

    // top-right: wave info
    const x0 = VIEW_W - 296;
    ctx.fillStyle = "#0c1208cc";
    ctx.fillRect(x0, 16, 280, 70);
    ctx.strokeStyle = "#7ea317";
    ctx.strokeRect(x0, 16, 280, 70);
    ctx.fillStyle = "#c8ff2a";
    ctx.font = "20px VT323, monospace";
    ctx.textAlign = "left";
    ctx.fillText(`WAVE ${s.wave}${s.wave % 5 === 0 ? "  ★ BOSS" : ""}`, x0 + 12, 38);
    ctx.fillStyle = "#f4ead0";
    ctx.font = "16px VT323, monospace";
    if (s.waveActive) {
      const remaining = s.spawnQueue + s.enemies.length + (s.boss ? 1 : 0);
      ctx.fillText(`ENEMIES LEFT: ${remaining}`, x0 + 12, 58);
    } else {
      const secs = Math.ceil(s.waveTimer / 1000);
      ctx.fillText(`NEXT WAVE: ${secs}s`, x0 + 12, 58);
    }
    ctx.fillText(`KILLS: ${s.kills}`, x0 + 12, 78);

    // boss bar (center top)
    if (s.boss) {
      const bw = 600, bh = 18;
      const bx = (VIEW_W - bw) / 2;
      const by = 96;
      ctx.fillStyle = "#0c1208cc";
      ctx.fillRect(bx - 8, by - 22, bw + 16, bh + 30);
      ctx.strokeStyle = "#e85d3a";
      ctx.strokeRect(bx - 8, by - 22, bw + 16, bh + 30);
      ctx.fillStyle = "#e85d3a";
      ctx.font = "18px VT323, monospace";
      ctx.textAlign = "center";
      ctx.fillText(`☠ WASTELAND TYRANT — TIER ${s.boss.tier + 1}`, VIEW_W / 2, by - 6);
      ctx.fillStyle = "#1a0a08";
      ctx.fillRect(bx, by, bw, bh);
      const pct = clamp(s.boss.hp / s.boss.maxHp, 0, 1);
      const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      grad.addColorStop(0, "#c8ff2a");
      grad.addColorStop(0.5, "#ffae3a");
      grad.addColorStop(1, "#e85d3a");
      ctx.fillStyle = grad;
      ctx.fillRect(bx, by, bw * pct, bh);
      ctx.strokeStyle = "#e85d3a";
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = "#f4ead0";
      ctx.font = "14px VT323, monospace";
      ctx.fillText(`${Math.max(0, Math.ceil(s.boss.hp))} / ${s.boss.maxHp}`, VIEW_W / 2, by + 14);
    }

    // weapon hotbar (bottom-center)
    const slotW = 56, slots = 6;
    const hx = (VIEW_W - slotW * slots) / 2;
    const hy = VIEW_H - 70;
    for (let i = 1; i <= 6; i++) {
      const x = hx + (i - 1) * slotW;
      ctx.fillStyle = i === s.player.weapon ? "#c8ff2a" : "#0c1208cc";
      ctx.fillRect(x, hy, slotW - 4, 50);
      ctx.strokeStyle = i === s.player.weapon ? "#fff" : "#7ea317";
      ctx.strokeRect(x, hy, slotW - 4, 50);
      ctx.fillStyle = i === s.player.weapon ? "#0a0d0a" : "#c8ff2a";
      ctx.font = "16px VT323, monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${i}`, x + (slotW - 4) / 2, hy + 16);
      ctx.fillStyle = i === s.player.weapon ? "#0a0d0a" : "#f4ead0";
      ctx.font = "12px VT323, monospace";
      ctx.fillText(WEAPONS[i].name.slice(0, 7), x + (slotW - 4) / 2, hy + 32);
      const a = s.ammo[i];
      ctx.fillText(a === Infinity ? "∞" : `${a}`, x + (slotW - 4) / 2, hy + 46);
    }
  };

  const drawMinimap = (s, ctx) => {
    const mw = 200, mh = 150;
    const mx = VIEW_W - mw - 16;
    const my = VIEW_H - mh - 16;
    ctx.fillStyle = "#0c1208ee";
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = "#7ea317";
    ctx.strokeRect(mx, my, mw, mh);

    const sx = mw / WORLD_W, sy = mh / WORLD_H;

    // water
    ctx.fillStyle = "#2af0ff66";
    for (const w of WATER_POOLS) {
      ctx.beginPath();
      ctx.arc(mx + w.x * sx, my + w.y * sy, w.r * sx, 0, Math.PI * 2);
      ctx.fill();
    }

    // view rect
    ctx.strokeStyle = "#c8ff2a55";
    ctx.strokeRect(mx + s.cameraX * sx, my + s.cameraY * sy, VIEW_W * sx, VIEW_H * sy);

    // car
    if (s.car.hp > 0) {
      ctx.fillStyle = "#e85d3a";
      ctx.fillRect(mx + s.car.x * sx - 2, my + s.car.y * sy - 2, 5, 5);
    }
    // NPC
    ctx.fillStyle = "#fff066";
    ctx.fillRect(mx + s.npc.x * sx - 2, my + s.npc.y * sy - 2, 4, 4);

    // enemies
    ctx.fillStyle = "#e85d3a";
    for (const e of s.enemies) {
      ctx.fillRect(mx + e.x * sx - 1, my + e.y * sy - 1, 3, 3);
    }
    // boss
    if (s.boss) {
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(mx + s.boss.x * sx, my + s.boss.y * sy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // drops
    for (const d of s.drops) {
      ctx.fillStyle = d.kind === "health" ? "#ff6090" : "#ffae3a";
      ctx.fillRect(mx + d.x * sx - 1, my + d.y * sy - 1, 2, 2);
    }
    // player
    ctx.fillStyle = "#c8ff2a";
    ctx.beginPath();
    ctx.arc(mx + s.player.x * sx, my + s.player.y * sy, 3, 0, Math.PI * 2);
    ctx.fill();

    // label
    ctx.fillStyle = "#c8ff2a";
    ctx.font = "12px VT323, monospace";
    ctx.textAlign = "left";
    ctx.fillText("MAP", mx + 6, my + 14);
  };

  // -------- retry --------
  const retry = () => {
    const s = initState();
    stateRef.current = s;
    startNextWave(s);
    setOverlay({ gameOver: false, paused: false, dialog: null, finalWave: 1, finalKills: 0 });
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

      {overlay.paused && !overlay.gameOver && (
        <div className="paused" data-testid="paused-overlay">PAUSED</div>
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
    </div>
  );
}
