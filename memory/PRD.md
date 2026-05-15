# Wasteland Raider — PRD

## Problema original
> "quiero el juego desde 0 con todo"

Juego desktop top-down survival shooter (Electron-ready) construido de cero. Todas las features pendientes implementadas.

## Arquitectura
```
/app
├── frontend/
│   └── src/
│       ├── App.js     Menú + START
│       ├── Game.js    Motor completo (1272 líneas)
│       ├── App.css    Tema cyber-wasteland + overlays
│       └── index.css
└── electron/
    ├── main.js
    └── package.json   electron-builder (NSIS + portable + AppImage + DMG)
```

## Features implementadas

### Iteración 1 (MVP)
- Mundo 3200x2400 con terreno procedural, agua, escombros, partículas, explosiones
- 6 armas con stats únicos (Pistol ∞, AK-47, RPG explosiva, Shotgun pellets, Sniper perforante, SMG)
- Oleadas + jefe cada 5 oleadas, drops (curación/munición), HUD completo + minimapa
- Game Over con Retry, NPC con diálogos, carro rampable, pausa, doble esquema de control
- Empaquetado electron-builder configurado

### Iteración 2 (Roguelite + Audio + Variedad)
- **Sistema de mejoras roguelite**: entre oleadas elige 1 de 3 perks aleatorios (12 perks: Vitality, Hollow Points, Trigger Finger, Adrenaline, Blood Clotting, Vampiric Rounds, Railgun Mod, Split Shot, Demolisher, Scavenger, Plating, Frost Rounds). Selección con click o teclas 1-3. HUD muestra los perks activos abajo.
- **Audio Web Audio API sintetizado** (sin assets externos): SFX de cada arma (tono distinto), hit, death, explosion, pickup, hurt, boss roar, wave start, upgrade jingle, y música ambient drone con LFO. Botón `♪ ON/OFF` (tecla `M`).
- **Nuevos enemigos**: Spitter (rangos, dispara proyectiles), Tank (lento pero tanque), Bomber (suicida, explota). HP escala con la oleada.
- **4 variantes de jefe rotativas**: Tyrant (spray 5 balas), Brute Lord (cargas frontales), Sniper Warlord (mantiene distancia, dispara rápido y duro), Swarm Mother (invoca minions). Ciclan según el tier y aumentan vida cada vuelta.
- **Auto-aim por dirección de movimiento**: el personaje apunta hacia donde camina. El mouse sigue funcionando opcionalmente como aim override (3.5s tras moverlo).
- **Soporte de gamepad**: stick izq = movimiento, stick der = aim, A/RT = disparo, X = carro, Y = hablar, LB/RB = arma -/+, Start = pausa, DPad = movimiento. Indicador `⊕ GAMEPAD` en HUD.
- **Sprites visibles de armas**: cada arma se dibuja con su forma (cañón, mango, mira, mira telescópica del sniper, ojiva del RPG, doble cañón del shotgun, cargador del AK/SMG, fogonazo) tanto en el personaje como en cada slot del hotbar.

## Testing
- **Iteration 1**: 100% PASS, 0 errores de consola
- **Iteration 2**: 100% PASS en todos los flujos verificables (menú, start, mute, pause, weapon switch, 40s sin errores, sprites visibles). El flujo de upgrade requiere matar enemigos (difícil automatizar sin aim assist) — verificado en source review.

## Empaquetado a .exe
```bash
cd /app/frontend && yarn build
cd /app/electron && yarn install && yarn dist:win
```
Salida en `/app/electron/dist/`. Instrucciones detalladas en `/app/ELECTRON_README.md`.

## Backlog (P1)
- Sistema de currency (chatarra) + tienda con OLD MILES entre oleadas
- Pantalla de victoria al llegar a wave 50
- Persistir mejor récord + perks en localStorage (run anterior + meta-progression)
- Multijugador local (split-screen con 2 gamepads)
- Más jefes (5+) y mecánicas tipo bullet-hell para el late game
- Refactor: dividir Game.js en módulos (audio, entities, render, hud)
