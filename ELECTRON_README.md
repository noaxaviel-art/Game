# Wasteland Raider — Empaquetado a .exe (Electron)

Tu juego corre en `/app/frontend` (React + Canvas) y se empaqueta como app de escritorio usando **Electron** + **electron-builder**.

## 1. Estructura

```
/app
├── frontend/        ← React + Canvas (juego)
└── electron/        ← Wrapper de escritorio
    ├── main.js
    └── package.json
```

## 2. Probar en modo desarrollo

En una terminal:
```bash
cd /app/frontend
yarn start          # arranca React en http://localhost:3000
```
En otra terminal:
```bash
cd /app/electron
yarn install
yarn dev            # abre la ventana de Electron apuntando a localhost:3000
```

## 3. Generar el ejecutable

### a) Build de la web
```bash
cd /app/frontend
yarn build          # genera /app/frontend/build/
```

### b) Empaquetar
```bash
cd /app/electron
yarn install        # solo la primera vez
yarn dist           # genera para tu sistema actual
# o específico:
yarn dist:win       # Windows .exe (NSIS installer + portable)
```

El instalador y el `.exe` aparecerán en `/app/electron/dist/`.

> **Nota:** para compilar el `.exe` de Windows desde Linux/Mac, electron-builder descargará un toolchain (Wine no es necesario en versiones recientes para el target NSIS, pero sí recomendado). Lo más sencillo es generar el `.exe` desde una máquina Windows.

## 4. Icono

Coloca un `icon.ico` (256x256) en `/app/electron/icon.ico` antes de `yarn dist:win`. Si no, electron-builder usará el icono por defecto.

## 5. Controles (recordatorio)

| Tecla       | Acción                  |
|-------------|-------------------------|
| ↑ ↓ ← →     | Mover                   |
| SPACE       | Disparar                |
| SHIFT       | Entrar/Salir del carro  |
| E           | Hablar con NPC          |
| 1 – 6       | Cambiar arma            |
| P           | Pausar                  |
| Click ratón | Apuntar / disparar      |
