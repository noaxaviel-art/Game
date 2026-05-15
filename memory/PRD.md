# Wasteland Raider — PRD

## Problema original
> "quiero el juego desde 0 con todo"

Construir un juego desktop (Electron) top-down de supervivencia con TODAS las features pendientes:
1. Pantalla Game Over con botón Reintentar ✅
2. Barra de vida del jefe ✅
3. Minimapa ✅
4. Drops de munición y curación ✅
5. Empaquetado .exe (electron-builder) ✅ (config lista)

## Arquitectura

```
/app
├── frontend/                 React + HTML5 Canvas (juego)
│   └── src/
│       ├── App.js            Menú principal + START
│       ├── Game.js           Motor del juego (1 archivo, 1085 líneas)
│       ├── App.css           Estilos (tema cyber-wasteland)
│       └── index.css
└── electron/                 Wrapper desktop
    ├── main.js               Ventana Electron
    └── package.json          electron-builder config (NSIS, portable, AppImage, DMG)
```

## Features implementadas (Jan 2026)
- **Mundo**: 3200x2400 px, terreno procedural pintado en cells, 4 piscinas de agua, escombros dispersos.
- **Jugador**: HP 100, contact damage con cooldown, hit-flash visual, dirección hacia el mouse.
- **Carro**: rampar enemigos hace daño, HP propio (200), salida/entrada con SHIFT, daño por colisión.
- **NPC** ("OLD MILES"): 4 líneas aleatorias con prompt [E] y dialog box temporal.
- **Oleadas**: número de enemigos crece por oleada (6 + wave*2), tipos: raider / brute / runner.
- **Jefe cada 5 oleadas**: HP escalable por tier, dispara abanico de 5 balas, suelta drops grandes al morir.
- **Armas (1-6)**: Pistol(∞), AK-47, RPG (explosiva, splash 90, daño al jugador), Shotgun (6 pellets), Sniper (perforante x3), SMG. Cada arma con dmg, fireRate, spread, speed, color y munición.
- **Drops**: corazón (curación +30) y caja (munición +35%) — caen del 35% de enemigos, garantizados entre oleadas, drop masivo al matar al jefe.
- **HUD**:
  - Barra HP del jugador (cambia de verde a naranja a rojo).
  - Caja de oleada + tiempo a próxima / enemigos restantes.
  - Barra de vida del jefe centrada arriba con tier label.
  - Hotbar de armas en pie con slot activo highlight + munición.
  - Minimapa esquina inferior derecha (agua, drops, enemigos, jefe, carro, NPC, jugador, viewport).
- **Game Over overlay**: fadeIn, stats (wave + kills), botones **Retry** y **Menu**.
- **Pausa**: tecla P, overlay grande.
- **Controles dobles**: flechas + WASD para movimiento; click izquierdo para apuntar/disparar también.

## Empaquetado .exe
Instrucciones completas en `/app/ELECTRON_README.md`. Build flow:
```
cd /app/frontend && yarn build
cd /app/electron && yarn install && yarn dist:win
```
electron-builder genera NSIS installer + portable .exe en `/app/electron/dist/`.

## Testing
Iteration 1: 100% PASS, 0 errores en consola, todos los flujos (menu→game, pause, weapon-switch, shooting, wave-system) verificados.

## Backlog (P1)
- Sonidos / SFX y música ambiental
- Más tipos de enemigos (sniper enemy, suicide bomber, helicóptero del jefe)
- Sistema de niveles / XP / mejoras entre oleadas (roguelite light)
- Persistir mejor récord en localStorage
- Pantalla de victoria al alcanzar wave 50
- Joystick / soporte gamepad
