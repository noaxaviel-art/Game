# 🎮 Wasteland Raider — Cómo generar el .exe

Tu juego es una app web (React + Canvas) que se empaqueta como aplicación de escritorio con **Electron + electron-builder**.

---

## ✅ Pre-requisitos

Necesitas tener instalado en tu PC:
- **Node.js 18+** → https://nodejs.org/
- **Yarn** → `npm install -g yarn`

> Si compilas el `.exe` de Windows, lo más sencillo es hacerlo **desde Windows**. Desde Linux/Mac se puede pero requiere Wine y suele dar más problemas. Desde Linux puedes generar `.AppImage` sin lío. Desde Mac, `.dmg`.

---

## 📂 Estructura del proyecto

```
wasteland-raider/
├── frontend/        ← Juego React + Canvas
│   ├── src/
│   ├── public/
│   └── package.json
└── electron/        ← Wrapper de escritorio
    ├── main.js
    └── package.json ← Config electron-builder
```

---

## 🛠️ Pasos para generar el .exe

### 1️⃣ Compila el frontend

```bash
cd frontend
yarn install          # solo la primera vez
yarn build            # genera /frontend/build/
```

Esto crea la carpeta `frontend/build/` con el juego listo para producción.

### 2️⃣ Empaqueta con Electron

```bash
cd ../electron
yarn install          # solo la primera vez (descarga Electron + electron-builder)
yarn dist:win         # genera el .exe de Windows
```

> Para otros sistemas:
> - Linux: `yarn dist` → `.AppImage`
> - Mac: `yarn dist` → `.dmg`
> - Tu SO actual: `yarn dist`

### 3️⃣ Encuentra el ejecutable

El instalador y el `.exe` portable estarán en:
```
electron/dist/
├── Wasteland Raider Setup 1.0.0.exe   ← Instalador NSIS
└── Wasteland Raider 1.0.0.exe          ← Versión portable (no requiere instalación)
```

Copia el que prefieras y ya está, ¡listo para jugar como app de escritorio!

---

## 🎨 (Opcional) Icono personalizado

Antes de `yarn dist:win`, pon un archivo `icon.ico` (256x256 px) en:
```
electron/icon.ico
```
Si no, electron-builder usará el icono por defecto de Electron.

---

## 🐞 Problemas comunes

### "Cannot find module electron"
Asegúrate de haber hecho `yarn install` dentro de `/electron`.

### "yarn dist:win" falla en Linux
Compila el `.exe` desde Windows directamente. Es lo más fiable.

### El juego no carga (pantalla en blanco)
Verifica que `frontend/build/index.html` existe. Si no, repite `yarn build`.

### Pantalla completa no funciona en la versión empaquetada
La tecla `F` y el botón ⛶ funcionan dentro de Electron. Si quieres que arranque siempre en fullscreen, edita `electron/main.js` y añade `fullscreen: true` dentro del objeto `new BrowserWindow({ ... })`.

---

## 🎮 Controles (recordatorio)

| Acción | Teclado | Gamepad |
|---|---|---|
| Mover | ↑↓←→ / WASD | Stick izq. / DPad |
| Apuntar | Mouse (capturado dentro del juego) | Stick der. |
| Disparar | SPACE / Click izq. | A / RT |
| Carro entrar/salir | SHIFT | X |
| Hablar con NPC | E (vuelve a pulsar para cerrar) | Y |
| Cambiar arma | 1-6 | LB / RB |
| Pausa | P | Start |
| Fullscreen | F | — |
| Mute | M | — |

**Cooperativo 2 jugadores:** conecta un segundo mando y pulsa cualquier botón → P2 se une automáticamente con split-screen.

¡A reventar el wasteland!
