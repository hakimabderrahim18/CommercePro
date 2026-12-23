const { app, BrowserWindow, ipcMain, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION]:', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[UNHANDLED REJECTION]:', reason);
});

// Définir l'identité et le modèle d'application Windows pour la barre des tâches
app.name = 'Commerce Pro';
try {
  app.setAppUserModelId('com.hasoftwares.commercepro');
} catch (e) {}

// Définir le dossier persistant userData de Commerce Pro (avec migration automatique sécurisée depuis commercepost si existant)
try {
  const appDataDir = app.getPath('appData');
  const customUserData = path.join(appDataDir, 'commercepro');
  const oldUserData = path.join(appDataDir, 'commercepost');

  if (!fs.existsSync(customUserData) && fs.existsSync(oldUserData)) {
    try {
      fs.cpSync(oldUserData, customUserData, { recursive: true });
    } catch (e) {}
  } else if (fs.existsSync(oldUserData)) {
    // Même si customUserData existe déjà, vérifier si sa base est absente ou vide alors que l'ancienne existe
    const newDb = path.join(customUserData, 'data', 'commercepost.db');
    const oldDb = path.join(oldUserData, 'data', 'commercepost.db');
    try {
      const newMissingOrEmpty = !fs.existsSync(newDb) || fs.statSync(newDb).size < 4096;
      const oldValid = fs.existsSync(oldDb) && fs.statSync(oldDb).size >= 4096;
      if (newMissingOrEmpty && oldValid) {
        fs.mkdirSync(path.dirname(newDb), { recursive: true });
        fs.copyFileSync(oldDb, newDb);
      }
    } catch (e) {}
  }

  if (!fs.existsSync(customUserData)) {
    fs.mkdirSync(customUserData, { recursive: true });
  }
  app.setPath('userData', customUserData);
} catch (e) {}

// Activer l'accélération matérielle sûre
app.commandLine.appendSwitch('enable-gpu-rasterization');

// Empêcher les doublons d'instances
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

const { connectDB, getStatus } = require('./database/connection');
const { flushSync } = require('./database/sqlite');
const { registerStockHandlers } = require('./ipc/stockHandler');
const { registerPurchaseHandlers } = require('./ipc/purchaseHandler');
const { registerInvoiceHandlers } = require('./ipc/invoiceHandler');
const { registerCustomerHandlers } = require('./ipc/customerHandler');
const { registerDashboardHandlers } = require('./ipc/dashboardHandler');
const { registerPrintHandlers } = require('./ipc/printHandler');
const { registerLicenseHandlers } = require('./ipc/licenseHandler');
const { registerReturnHandlers } = require('./ipc/returnHandler');
const { registerTreasuryHandlers } = require('./ipc/treasuryHandler');
const { registerLossHandlers } = require('./ipc/lossHandler');
const { registerSupplierHandlers } = require('./ipc/supplierHandler');
const { registerAuthHandlers } = require('./ipc/authHandler');
const { registerReparationHandlers } = require('./ipc/reparationHandler');
const { registerUpdateHandlers } = require('./ipc/updateHandler');
const { registerHistoryHandlers } = require('./ipc/historyHandler');
const { registerAppClockHandlers } = require('./utils/appClock');

const isDev = process.env.NODE_ENV === 'development';
let mainWindow = null;
let ipcRegistered = false;

function setupIPC(win) {
  if (ipcRegistered) return;
  ipcRegistered = true;

  registerAuthHandlers(win);
  registerReparationHandlers(win);
  registerStockHandlers(win);
  registerPurchaseHandlers(win);
  registerInvoiceHandlers(win);
  registerReturnHandlers(win);
  registerCustomerHandlers(win);
  registerSupplierHandlers(win);
  registerTreasuryHandlers(win);
  registerLossHandlers(win);
  registerDashboardHandlers(win);
  registerPrintHandlers(win);
  registerLicenseHandlers(win);
  registerUpdateHandlers(win);
  registerHistoryHandlers(win);
  registerAppClockHandlers();

  ipcMain.handle('db:getStatus', async () => {
    return getStatus();
  });

  ipcMain.handle('db:reconnect', async () => {
    return await connectDB();
  });

  ipcMain.handle('app:toggleFullscreen', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return { success: false, isFullScreen: false };
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return { success: true, isFullScreen: next };
  });

  ipcMain.handle('app:setFullscreen', async (event, enabled) => {
    if (!mainWindow || mainWindow.isDestroyed()) return { success: false, isFullScreen: false };
    mainWindow.setFullScreen(Boolean(enabled));
    return { success: true, isFullScreen: mainWindow.isFullScreen() };
  });

  ipcMain.handle('app:isFullscreen', async () => {
    return { success: true, isFullScreen: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen()) };
  });
}

async function createWindow() {
  let winIcon = null;
  try {
    const exeDir = path.dirname(app.getPath('exe'));
    const candidates = [
      path.join(exeDir, 'icon.ico'),
      path.join(exeDir, 'icon.png'),
      path.join(__dirname, 'assets/icon.ico'),
      path.join(__dirname, 'assets/icon.png'),
      path.join(__dirname, '../assets/icon.ico'),
      path.join(__dirname, '../assets/icon.png'),
      path.join(process.resourcesPath || '', 'assets/icon.ico'),
      path.join(process.resourcesPath || '', 'assets/icon.png')
    ];
    const iconFile = candidates.find((p) => p && fs.existsSync(p));
    if (iconFile) {
      winIcon = nativeImage.createFromPath(iconFile);
    }
  } catch (e) {}

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: 'Commerce Pro - Gestion Commerciale, Stock & SAV',
    icon: winIcon || undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      spellcheck: false
    },
    show: true,
    backgroundColor: '#f8fafc'
  });

  if (winIcon && !winIcon.isEmpty()) {
    try { mainWindow.setIcon(winIcon); } catch (e) {}
  }

  setupIPC(mainWindow);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url && (url.startsWith('https://wa.me') || url.startsWith('https://api.whatsapp.com') || url.startsWith('whatsapp:'))) {
      require('electron').shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.on('enter-full-screen', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app:fullscreen-changed', true);
    }
  });
  mainWindow.on('leave-full-screen', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app:fullscreen-changed', false);
    }
  });

  const distIndex = path.join(__dirname, '../dist/index.html');

  if (app.isPackaged) {
    mainWindow.loadFile(distIndex);
  } else if (process.env.NODE_ENV === 'development') {
    const http = require('http');
    const checkVite = http.get('http://127.0.0.1:5173', (res) => {
      mainWindow.loadURL('http://127.0.0.1:5173');
    });
    checkVite.on('error', () => {
      console.warn('[Vite non démarré sur port 5173 -> Chargement depuis dist/index.html]');
      if (fs.existsSync(distIndex)) {
        mainWindow.loadFile(distIndex);
      }
    });
    checkVite.setTimeout(1000, () => {
      checkVite.destroy();
      if (fs.existsSync(distIndex)) {
        mainWindow.loadFile(distIndex);
      }
    });
  } else {
    if (fs.existsSync(distIndex)) {
      mainWindow.loadFile(distIndex);
    }
  }

  // Protection contre la fermeture accidentelle ou rafraîchissement destructif (F5 / Ctrl+W) tout en relayant F5 à l'app
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F5') {
      event.preventDefault();
      if (input.type === 'keyDown') {
        mainWindow.webContents.send('shortcut:f5');
      }
    }
    if (input.control && input.key.toLowerCase() === 'w') {
      event.preventDefault();
    }
    if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
      mainWindow.webContents.toggleDevTools();
    }
    if (input.control && input.key.toLowerCase() === 'r') {
      mainWindow.webContents.reloadIgnoringCache();
    }
  });

  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log(`[RENDERER CONSOLE ${level}]: ${message} (${sourceId}:${line})`);
  });

  mainWindow.webContents.on('did-finish-load', () => {
    console.log('[PAGE LOADED SUCCESSFULLY]');
  });

  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    if (errorCode === -3) return; // Navigation intentionnellement avortée
    console.error(`[DID-FAIL-LOAD]: ${errorCode} - ${errorDescription} (${validatedURL})`);
  });

  mainWindow.webContents.on('render-process-gone', (event, details) => {
    console.error('[RENDER PROCESS GONE]:', details);
    if (details.reason !== 'clean-exit' && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.reload();
    }
  });

  mainWindow.on('focus', () => {
    try {
      if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
        mainWindow.webContents.focus();
      }
    } catch (e) {}
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

// Initialisation de l'application
app.whenReady().then(async () => {
  try {
    await connectDB();
    await createWindow();
  } catch (err) {
    console.error('Erreur démarrage app:', err);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  try {
    flushSync();
  } catch (e) {
    console.error('[before-quit flushSync error]:', e);
  }
});

app.on('will-quit', () => {
  try {
    flushSync();
  } catch (e) {}
});

app.on('window-all-closed', () => {
  try {
    flushSync();
  } catch (e) {}
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
