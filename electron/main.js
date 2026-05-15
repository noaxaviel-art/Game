// Electron main process
// Loads the production build of the React app and opens it in a desktop window.
const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');

const isDev = !app.isPackaged;

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#0a0d0a',
    title: 'Wasteland Raider',
    autoHideMenuBar: true,
    fullscreenable: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  Menu.setApplicationMenu(null);

  if (isDev) {
    // Dev mode: assumes "yarn start" is running on :3000
    win.loadURL('http://localhost:3000');
  } else {
    // Prod: load the bundled React build (placed in /app/electron/app-build/)
    win.loadFile(path.join(__dirname, 'app-build', 'index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
