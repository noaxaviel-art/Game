# Wasteland Raider — PRD

## Problema original
> "quiero el juego desde 0 con todo"

Juego desktop top-down survival shooter (Electron-ready) construido de cero.

## Arquitectura
```
/app
├── frontend/
│   └── src/
│       ├── App.js     Menú + START
│       ├── Game.js    Motor (1494 líneas) — pendiente refactor en módulos
│       ├── App.css
│       └── index.css
└── electron/
    ├── main.js
    └── package.json
```

## Features acumuladas

### Iteración 1 — MVP
Mundo procedural, 6 armas, oleadas + jefe cada 5, drops, HUD, minimapa, Game Over con Retry, NPC, carro, electron-builder.

### Iteración 2 — Roguelite + Audio + Variedad
- Sistema de **mejoras roguelite** entre oleadas (12 perks, 3 cartas aleatorias)
- **Audio Web Audio API** sintetizado (SFX + ambient drone, sin assets externos)
- 3 nuevos enemigos: Spitter (rangos), Tank, Bomber (suicida)
- 4 variantes de jefe: Tyrant, Brute Lord, Sniper Warlord, Swarm Mother
- **Auto-aim por dirección de movimiento** (mouse opcional)
- **Soporte de gamepad** (Xbox/PS)
- **Sprites visibles de armas** (todas las armas con su forma única + fogonazo)

### Iteración 3 — Cámara look-ahead + 2P Split-screen co-op
- **Cámara sigue al mouse** con look-ahead suave (38% offset, easing 0.15)
- **Split-screen multijugador local** con 2 gamepads:
  - **P1** (verde acid): teclado + 1er gamepad
  - **P2** (cyan): se une automáticamente al pulsar cualquier botón del 2º mando
  - Vistas divididas verticalmente, cada una con su propia cámara y look-ahead
  - **HP independiente**, **munición y perks compartidos** (co-op real)
  - Enemigos atacan al jugador más cercano
  - HP/spawn de enemigos y jefe escalan con número de jugadores
  - Si un jugador muere queda "DOWNED" hasta la siguiente oleada (revive con 50% HP). Game Over solo si ambos mueren.
  - Indicadores fuera de pantalla (flechas de color de tu compañero) cuando se separan
  - Badge "P2 JOINED THE WASTELAND" al unirse, hint visible cuando se detecta 2º mando sin usar
  - Tags P1/P2 sobre cada personaje
  - Minimap muestra ambos viewports
  - HUD per-jugador (HP/arma/munición) en cada mitad
  - Indicador `⊕ P1 ⊕ P2` cuando hay mandos asignados

## Controles

### Teclado (P1)
| Tecla | Acción |
|-------|--------|
| ↑ ↓ ← → / WASD | Mover |
| Mouse | Mirar + look-ahead de cámara |
| SPACE / Click | Disparar |
| SHIFT | Entrar/Salir del carro |
| E | Hablar con NPC |
| 1-6 | Cambiar arma |
| P | Pausar |
| M | Mute |

### Gamepad (P1 y P2)
| Botón | Acción |
|-------|--------|
| Stick izq / DPad | Mover |
| Stick der | Apuntar + look-ahead |
| A / RT | Disparar |
| X | Carro |
| Y | NPC |
| LB / RB | Cambiar arma |
| Start | Pausa |

## Testing
- **Iter 1**: 100% PASS
- **Iter 2**: 100% PASS en flujos testables
- **Iter 3**: 100% PASS solo. Split-screen + join P2 solo testables manualmente con 2 mandos reales.

## Empaquetado a .exe
```bash
cd /app/frontend && yarn build
cd /app/electron && yarn install && yarn dist:win
```
Output en `/app/electron/dist/`. Instrucciones en `/app/ELECTRON_README.md`.

## Backlog (P1)
- Refactor de Game.js (1494 líneas → audio.js, render.js, entities.js, mp.js)
- Meta-progression con currency persistente en localStorage
- Victoria al wave 50
- Tienda con OLD MILES (chatarra como currency)
- Voto P1+P2 para perks (en vez de solo P1 elige)
- Friendly fire toggle
