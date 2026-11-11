const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const { parsePlanillaFile } = require('../electron/importers/planilla');
const { renderBoletasHTML } = require('../electron/templates/boleta-html');
const { printHTMLToPDF } = require('../electron/exporters/pdf');

app.whenReady().then(async () => {
  try {
    const parsed = await parsePlanillaFile('C:/Users/USER/Downloads/Planilla Nº0177.xlsx');
    const planilla = { ...parsed.planilla, periodo: 'JUNIO - 2026' };
    const w = parsed.trabajadores[0];
    const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'assets', 'logo.png')).toString('base64');
    const config = {
      empresa: {
        nombre: 'MUNICIPALIDAD DISTRITAL DE PACHÍA',
        ruc: '20142438365',
        direccion: 'Calle Arias Araguez S/N Tacna - Pachía',
        logo
      },
      firma: {
        nombre: 'ABOG. LORENZO CABAÑA PONCE',
        cargo: '(e) Jefe de la Unidad Gestión y Recursos Humanos',
        imagen: ''
      },
      pdf: { copiasPorHoja: 2, mostrarNumeroBoleta: true, titulo: 'BOLETA DE PAGO' }
    };
    const base = {
      empresa: config.empresa,
      empleador: { rubro: planilla.rubro, meta: planilla.meta, unidadOrganica: 'GERENCIA MUNICIPAL' },
      trabajador: w.trabajador,
      periodo: 'JUNIO - 2026',
      numeroBoleta: '0001-2026',
      planillaNumero: planilla.numero,
      titulo: 'BOLETA DE PAGO',
      dias: {
        laborados: w.planillaWorker.diasLaborados,
        noLaborados: '',
        periodoVacacional: '',
        subsidiados: ''
      },
      ingresos: w.planillaWorker.ingresos,
      descuentos: w.planillaWorker.descuentos,
      aportes: w.planillaWorker.aportes,
      totales: w.totales,
      remuneracion: 4700,
      firmaImagen: '',
      firmaNombre: config.firma.nombre,
      firmaCargo: config.firma.cargo
    };
    const boletas = [base, { ...base, numeroBoleta: '0002-2026' }];
    const html = renderBoletasHTML(boletas, config, { preview: false });
    const out = path.join(__dirname, 'test-boletas.pdf');
    await printHTMLToPDF(html, out);
    console.log('PDF generado:', out, fs.statSync(out).size, 'bytes');
    app.quit();
  } catch (err) {
    console.error('ERROR', err);
    app.exit(1);
  }
});
