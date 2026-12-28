const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const store = require('./store');
const { parsePlanillaFile } = require('./importers/planilla');
const { parseWorkersFromBoletas } = require('./importers/boletas');
const { generatePdfs, previewHTML } = require('./exporters/pdf');
const { exportBoletasExcel } = require('./exporters/excel');
const { exportPlame } = require('./exporters/plame');

// Permite ejecutar una instancia aislada con otra carpeta de datos
// (por ejemplo, para pruebas sin tocar la información real).
if (process.env.PLANILLAS_DATA_DIR) {
  const dataDir = path.resolve(process.env.PLANILLAS_DATA_DIR);
  try {
    fs.mkdirSync(dataDir, { recursive: true });
  } catch {
    // si no se puede crear, Electron usará la carpeta habitual
  }
  app.setPath('userData', dataDir);
}

let mainWindow = null;
let currentUser = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1100,
    minHeight: 680,
    show: true,
    backgroundColor: '#f5f7fa',
    title: 'Generador de Planillas y Boletas',
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  const fs = require('fs');
  const indexPath = path.join(__dirname, '..', 'src', 'index.html');
  try { fs.writeFileSync('C:/temp/debug.txt', 'dirname=' + __dirname + ' exists=' + fs.existsSync(indexPath)); } catch (e) {}
  mainWindow.loadFile(indexPath).catch(e => { try { fs.writeFileSync('C:/temp/loaderr.txt', e.message); } catch {} });
  mainWindow.once('ready-to-show', () => { mainWindow.maximize(); mainWindow.show(); });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = String(input.key || '').toLowerCase();
    if (key === 'f5') {
      mainWindow.reload();
      event.preventDefault();
    }
    if (!app.isPackaged) {
      if (input.control && input.shift && key === 'i') {
        mainWindow.webContents.toggleDevTools();
        event.preventDefault();
      }
      if (key === 'f12') {
        mainWindow.webContents.toggleDevTools();
        event.preventDefault();
      }
    }
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

function showOpenDialog(options) {
  return dialog.showOpenDialog(mainWindow, options);
}

function showSaveDialog(options) {
  return dialog.showSaveDialog(mainWindow, options);
}

function initIpc() {
  function requireAdmin() {
    if (!currentUser || currentUser.role !== 'admin') {
      throw new Error('No autorizado: se requiere cuenta de administrador.');
    }
  }
  function requireAuth() {
    if (!currentUser) throw new Error('No autorizado: inicia sesión.');
  }

  const crypto = require('crypto');
  function hashPasswordMain(password, salt) {
    return crypto.createHash('sha256').update(String(salt || '') + String(password || '')).digest('hex');
  }

  ipcMain.handle('auth:setup', (_e, { username, passwordHash, salt }) => {
    const data = store.loadData();
    if ((data.usuarios || []).length > 0) {
      throw new Error('La configuración inicial ya fue realizada. Inicia sesión.');
    }
    const cleanUsername = String(username || '').trim();
    const cleanHash = String(passwordHash || '');
    const cleanSalt = String(salt || '');
    if (!cleanUsername) throw new Error('Escribe un nombre de usuario.');
    if (!/^[a-f0-9]{64}$/i.test(cleanHash) || !/^[a-f0-9]{32}$/i.test(cleanSalt)) {
      throw new Error('Los datos de seguridad de la cuenta no son válidos.');
    }
    const user = {
      id: require('./lib/util').uid('user'),
      username: cleanUsername,
      passwordHash: cleanHash.toLowerCase(),
      salt: cleanSalt.toLowerCase(),
      role: 'admin',
      trabajadorId: '',
      activo: true,
      creadoEn: new Date().toISOString()
    };
    data.usuarios = [user];
    data.auditoria = Array.isArray(data.auditoria) ? data.auditoria : [];
    data.auditoria.unshift({
      id: require('./lib/util').uid('audit'),
      fecha: new Date().toISOString(),
      usuario: cleanUsername,
      rol: 'admin',
      accion: 'setup',
      detalle: 'Creación de administrador inicial'
    });
    store.saveData(data);
    currentUser = { username: user.username, role: 'admin' };
    return { username: user.username, role: 'admin' };
  });

  ipcMain.handle('auth:login', (_e, { username, password }) => {
    const data = store.loadData();
    const u = (data.usuarios || []).find(x => String(x.username || '').trim().toLowerCase() === String(username || '').trim().toLowerCase());
    if (!u || u.activo === false) throw new Error('Usuario no encontrado o inactivo.');
    const hash = hashPasswordMain(password, u.salt);
    if (hash !== u.passwordHash) throw new Error('Contraseña incorrecta.');
    currentUser = { username: u.username, role: u.role || 'worker' };
    try { store.audit && store.audit('login', 'Inicio de sesión', u); } catch {}
    store.saveData(data);
    return { username: u.username, role: u.role || 'worker' };
  });
  ipcMain.handle('auth:logout', () => {
    currentUser = null;
    return { ok: true };
  });
  ipcMain.handle('auth:setCurrentUser', (_e, user) => {
    currentUser = user && user.username ? { username: user.username, role: user.role || 'worker' } : null;
    return { ok: true };
  });

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    name: app.getName(),
    platform: process.platform,
    dataDir: store.getDataDir(),
    electron: process.versions.electron,
    chrome: process.versions.chrome
  }));

  ipcMain.handle('data:load', () => store.loadData());
  ipcMain.handle('data:save', (_e, data) => {
    const hasUsers = data && Array.isArray(data.usuarios) && data.usuarios.length > 0;
    if (!currentUser && hasUsers) throw new Error('No autorizado.');
    return store.saveData(data);
  });
  ipcMain.handle('data:reset', () => { requireAdmin(); return store.resetData(); });
  ipcMain.handle('data:openFolder', async () => {
    const dir = store.getDataDir();
    fs.mkdirSync(dir, { recursive: true });
    await shell.openPath(dir);
    return dir;
  });
  ipcMain.handle('data:openBackupsFolder', async () => {
    const dir = store.getBackupsDir();
    await shell.openPath(dir);
    return dir;
  });

  ipcMain.handle('data:backup', async () => {
    requireAdmin();
    const date = new Date().toISOString().slice(0, 10);
    const result = await showSaveDialog({
      title: 'Guardar respaldo de datos',
      defaultPath: path.join(app.getPath('documents'), `Respaldo_Planillas_${date}.json`),
      filters: [{ name: 'Respaldo JSON', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    await store.backupTo(result.filePath);
    return { filePath: result.filePath };
  });

  ipcMain.handle('data:restore', async () => {
    requireAdmin();
    const result = await showOpenDialog({
      title: 'Seleccionar respaldo',
      properties: ['openFile'],
      filters: [{ name: 'Respaldo JSON', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePaths.length) return { canceled: true };
    const data = await store.restoreFrom(result.filePaths[0]);
    return { data, filePath: result.filePaths[0] };
  });

  ipcMain.handle('file:toDataUrl', async (_e, filePath) => {
    const data = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase().replace('.', '') || 'png';
    const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;
    return `data:${mime};base64,${data.toString('base64')}`;
  });

  ipcMain.handle('excel:importPlanilla', async () => {
    const result = await showOpenDialog({
      title: 'Seleccionar planilla de Excel',
      properties: ['openFile'],
      filters: [{ name: 'Excel', extensions: ['xlsx', 'xlsm'] }]
    });
    if (result.canceled || !result.filePaths.length) return { canceled: true };
    const parsed = await parsePlanillaFile(result.filePaths[0]);
    return { ...parsed, filePath: result.filePaths[0] };
  });

  ipcMain.handle('excel:importWorkers', async () => {
    const result = await showOpenDialog({
      title: 'Seleccionar archivo de boletas de Excel',
      properties: ['openFile'],
      filters: [{ name: 'Excel', extensions: ['xlsx', 'xlsm'] }]
    });
    if (result.canceled || !result.filePaths.length) return { canceled: true };
    const parsed = await parseWorkersFromBoletas(result.filePaths[0]);
    return { ...parsed, filePath: result.filePaths[0] };
  });

  ipcMain.handle('excel:importFolder', async () => {
    const result = await showOpenDialog({
      title: 'Seleccionar carpeta con planillas de Excel',
      properties: ['openDirectory', 'createDirectory']
    });
    if (result.canceled || !result.filePaths.length) return { canceled: true };
    const dir = result.filePaths[0];
    const files = fs.readdirSync(dir)
      .filter(name => /\.xlsx?$/i.test(name))
      .map(name => path.join(dir, name))
      .sort();
    const parsed = [];
    for (const file of files) {
      try {
        const r = await parsePlanillaFile(file);
        parsed.push({ file, ok: true, ...r });
      } catch (err) {
        parsed.push({ file, ok: false, error: err && err.message ? err.message : 'Error al leer el archivo.' });
      }
    }
    return { dir, files, parsed };
  });

  ipcMain.handle('pdf:preview', async (_e, { boletas, config, zoom }) => {
    return previewHTML({ boletas, config, zoom });
  });

  ipcMain.handle('pdf:generate', async (_e, { boletas, config, mode, defaultFileName }) => {
    const planillaNumero = boletas && boletas[0] ? boletas[0].planillaNumero : '';
    if (mode === 'individual') {
      const result = await showOpenDialog({
        title: 'Seleccionar carpeta para las boletas PDF',
        properties: ['openDirectory', 'createDirectory']
      });
      if (result.canceled || !result.filePaths.length) return { canceled: true };
      return await generatePdfs({
        boletas,
        config,
        output: { mode: 'individual', folderPath: result.filePaths[0] }
      });
    }

    const result = await showSaveDialog({
      title: 'Guardar boletas en PDF',
      defaultPath: path.join(app.getPath('documents'), defaultFileName || `Boletas_${planillaNumero || 'planilla'}.pdf`),
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    return await generatePdfs({
      boletas,
      config,
      output: { mode: 'combined', filePath: result.filePath }
    });
  });

  ipcMain.handle('excel:export', async (_e, { boletas, config, planilla, defaultFileName }) => {
    const numero = planilla && planilla.numero ? planilla.numero : (boletas && boletas[0] ? boletas[0].planillaNumero : '');
    const result = await showSaveDialog({
      title: 'Guardar boletas en Excel',
      defaultPath: path.join(app.getPath('documents'), defaultFileName || `Boletas_${numero || 'planilla'}.xlsx`),
      filters: [{ name: 'Excel', extensions: ['xlsx'] }]
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    return await exportBoletasExcel({
      boletas,
      config,
      planilla,
      filePath: result.filePath
    });
  });

  ipcMain.handle('excel:exportPlame', async (_e, { planillas, mes, anio, defaultFileName }) => {
    const result = await showSaveDialog({
      title: 'Guardar reporte PLAME',
      defaultPath: path.join(app.getPath('documents'), defaultFileName || `Reporte_PLAME_${mes}_${anio}.xlsx`),
      filters: [{ name: 'Excel', extensions: ['xlsx'] }]
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    await exportPlame({ planillas, mes, anio, filePath: result.filePath });
    return { filePath: result.filePath };
  });

  ipcMain.handle('pdf:fromHtml', async (_e, { html, defaultFileName }) => {
    const result = await showSaveDialog({
      title: 'Guardar reporte en PDF',
      defaultPath: path.join(app.getPath('documents'), defaultFileName || 'Reporte.pdf'),
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    const win = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true } });
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    const pdfData = await win.webContents.printToPDF({ printBackground: true, landscape: true });
    fs.writeFileSync(result.filePath, pdfData);
    win.close();
    return { filePath: result.filePath };
  });

  ipcMain.handle('shell:openPath', async (_e, targetPath) => {
    if (!targetPath) return { ok: false, error: 'Ruta vacía' };
    if (!fs.existsSync(targetPath)) return { ok: false, error: 'El archivo no existe.' };
    const error = await shell.openPath(targetPath);
    return error ? { ok: false, error } : { ok: true };
  });

  ipcMain.handle('shell:showItem', async (_e, targetPath) => {
    if (!targetPath || !fs.existsSync(targetPath)) return { ok: false };
    shell.showItemInFolder(targetPath);
    return { ok: true };
  });
}

app.whenReady().then(() => {
  app.setAppUserModelId('pe.munipachia.planillasboletas');
  try {
    Menu.setApplicationMenu(null);
  } catch {
    // en macOS se puede mantener el menú por defecto
  }
  initIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
