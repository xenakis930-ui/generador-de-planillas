/* Genera PDF y Excel con las boletas creadas desde la interfaz. */
const fs = require('fs');
const path = require('path');
const { app, BrowserWindow } = require('electron');
const { generatePdfs } = require('../electron/exporters/pdf');
const { exportBoletasExcel } = require('../electron/exporters/excel');

app.whenReady().then(async () => {
  // La app real mantiene su ventana principal abierta; en la prueba se usa
  // una ventana oculta para que Electron no termine al cerrar la del PDF.
  const keeper = new BrowserWindow({ show: false });
  try {
    const payload = JSON.parse(fs.readFileSync(path.join(__dirname, 'boletas-ui.json'), 'utf8'));
    const pdfPath = path.join(__dirname, 'ui-boletas.pdf');
    const xlsxPath = path.join(__dirname, 'ui-boletas.xlsx');

    const pdf = await generatePdfs({
      boletas: payload.boletas,
      config: payload.config,
      output: { mode: 'combined', filePath: pdfPath }
    });
    console.log('PDF:', pdfPath, fs.statSync(pdfPath).size, 'bytes', JSON.stringify(pdf));

    const excel = await exportBoletasExcel({
      boletas: payload.boletas,
      config: payload.config,
      planilla: payload.planilla,
      filePath: xlsxPath
    });
    console.log('Excel:', xlsxPath, fs.statSync(xlsxPath).size, 'bytes', JSON.stringify(excel));
    app.quit();
  } catch (err) {
    console.error('ERROR', err);
    app.exit(1);
  }
});
