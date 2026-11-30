// Bikemoko for Windows. A thin Electron shell around the built web app (dist/index.html).
const { app, BrowserWindow, Menu, session, shell } = require('electron');
const path = require('node:path');

const isExternal = (url) => /^(https?:|mailto:|tel:|sms:|smsto:|viber:)/i.test(url);

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  // Printing no longer opens pop-ups (the app prints from a hidden frame). A blank pop-up is still allowed as a
  // normal child window. http(s) links go to the normal browser. Anything else is refused.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url || url === 'about:blank') return { action: 'allow' };
    if (isExternal(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  // Never navigate the app window away from the local app: sms:, viber:, mailto:, http(s) open outside.
  const guardNav = (event, url) => {
    if (url.startsWith('file:')) return;
    event.preventDefault();
    if (isExternal(url)) shell.openExternal(url);
  };
  win.webContents.on('will-navigate', guardNav);
  win.webContents.on('will-frame-navigate', guardNav);
  // A blank child window (allowed above) gets the same rules: it may not navigate anywhere or open more windows.
  win.webContents.on('did-create-window', (child) => {
    child.webContents.setWindowOpenHandler(({ url }) => {
      if (isExternal(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    child.webContents.on('will-navigate', guardNav);
    child.webContents.on('will-frame-navigate', guardNav);
  });

  // Printing: receipts use window.print() and labels, POs and quotes print from a hidden frame; Ctrl+P also opens the print dialog.
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.control && !input.alt && !input.shift && input.key.toLowerCase() === 'p') {
      event.preventDefault();
      win.webContents.print({ silent: false, printBackground: true });
    }
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    // Deny every browser permission: no camera, microphone, location, notifications, USB or anything else.
    // (Barcode scanners on the counter PC type like a keyboard; product photos use the file picker, which needs no permission.)
    // The one exception is writing text to the clipboard, which the "copy message" buttons need; reading it stays denied.
    const allowed = (permission) => permission === 'clipboard-sanitized-write';
    session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => callback(allowed(permission)));
    session.defaultSession.setPermissionCheckHandler((_wc, permission) => allowed(permission));
    session.defaultSession.setDevicePermissionHandler(() => false);
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  app.on('window-all-closed', () => app.quit());
}
