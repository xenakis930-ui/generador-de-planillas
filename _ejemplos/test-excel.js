const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const { parsePlanillaFile } = require('../electron/importers/planilla');
const { exportBoletasExcel } = require('../electron/exporters/excel');

(async () => {
  const parsed = await parsePlanillaFile('C:/Users/USER/Downloads/Planilla Nº0177.xlsx');
  const planilla = { ...parsed.planilla, id: 'test', periodo: 'JUNIO - 2026' };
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
    pdf: { copiasPorHoja: 2, titulo: 'BOLETA DE PAGO' }
  };

  const base = {
    empresa: config.empresa,
    empleador: {
      rubro: planilla.rubro,
      meta: planilla.meta,
      unidadOrganica: 'GERENCIA MUNICIPAL'
    },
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

  // Se repite el número a propósito para comprobar que las hojas tengan nombres únicos.
  const boletas = [base, { ...base }, { ...base }];
  boletas[1].numeroBoleta = '0002-2026';
  const out = path.join(__dirname, 'test-export.xlsx');
  await exportBoletasExcel({ boletas, config, filePath: out, planilla });
  console.log('Archivo generado:', out);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(out);
  console.log('Hojas:', wb.worksheets.map(ws => ws.name).join(' | '));
  const boletaSheet = wb.worksheets[2];
  console.log('Filas:', boletaSheet.rowCount, 'Columnas:', boletaSheet.columnCount);
  console.log('Fusiones:', (boletaSheet.model.merges || []).length);
  console.log('Logo/imágenes:', boletaSheet.getImages().length);
  console.log('B16:', boletaSheet.getCell('B16').value);
  console.log('H24:', boletaSheet.getCell('H24').value, '| H30:', boletaSheet.getCell('H30').value);
  console.log('Excel OK');
})().catch(err => {
  console.error('ERROR', err);
  process.exit(1);
});
