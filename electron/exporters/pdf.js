const fs = require('fs');
const path = require('path');
const { app, BrowserWindow } = require('electron');
const { renderBoletasHTML } = require('../templates/boleta-html');
const { safeFileName } = require('../lib/util');

function tempFile(name) {
  return path.join(app.getPath('temp'), `boletas-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${name}`);
}

async function waitForRender(win) {
  try {
    await win.webContents.executeJavaScript('Promise.resolve(document.fonts && document.fonts.ready).then(() => true)');
    await win.webContents.executeJavaScript(`Promise.all(Array.from(document.images).map(img => img.complete ? Promise.resolve(true) : new Promise(res => { img.onload = () => res(true); img.onerror = () => res(true); }))).then(() => true)`);
  } catch {
    // continuar: no bloquear la generación por una espera fallida
  }
  await new Promise(resolve => setTimeout(resolve, 250));
}

async function printHTMLToPDF(html, filePath) {
  const win = new BrowserWindow({
    show: false,
    width: 1500,
    height: 1000,
    backgroundColor: '#ffffff',
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
  });
  const tmp = tempFile('boleta.html');
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(tmp, html, 'utf8');
    await win.loadFile(tmp);
    await waitForRender(win);
    const pdf = await win.webContents.printToPDF({
      landscape: true,
      printBackground: true,
      preferCSSPageSize: true,
      margins: { marginType: 'none' }
    });
    fs.writeFileSync(filePath, pdf);
  } finally {
    try { win.destroy(); } catch {}
    try { fs.rmSync(tmp, { force: true }); } catch {}
  }
}

function nombreArchivoBoleta(b) {
  const numero = safeFileName(b.numeroBoleta || 'sin-numero', 'sin-numero');
  const dni = safeFileName(b.trabajador && b.trabajador.dni || '', '');
  const nombre = safeFileName(b.trabajador && b.trabajador.nombres || 'trabajador', 'trabajador');
  return `Boleta_${numero}${dni ? '_' + dni : ''}_${nombre}.pdf`;
}

async function generatePdfs({ boletas, config, output }) {
  if (!Array.isArray(boletas) || !boletas.length) {
    throw new Error('No hay boletas para generar.');
  }

  if (output && output.mode === 'individual') {
    const folder = output.folderPath;
    if (!folder) throw new Error('Selecciona una carpeta de destino.');
    fs.mkdirSync(folder, { recursive: true });
    const files = [];
    for (const b of boletas) {
      const filePath = path.join(folder, nombreArchivoBoleta(b));
      const html = renderBoletasHTML([b], config, { preview: false });
      await printHTMLToPDF(html, filePath);
      files.push(filePath);
    }
    return { files, count: files.length };
  }

  const filePath = output && output.filePath;
  if (!filePath) throw new Error('Selecciona un archivo de destino.');
  const html = renderBoletasHTML(boletas, config, { preview: false });
  await printHTMLToPDF(html, filePath);
  return { files: [filePath], count: boletas.length };
}

function previewHTML({ boletas, config, zoom }) {
  return renderBoletasHTML(boletas, config, { preview: true, zoom: zoom || 0.58 });
}

module.exports = { generatePdfs, previewHTML, printHTMLToPDF, nombreArchivoBoleta };
