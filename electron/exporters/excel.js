const ExcelJS = require('exceljs');
const { formatDate, toNumber } = require('../lib/util');

const NAVY = 'FF0F2A43';
const GRAY = 'FFE4E4E4';
const SOFT = 'FFF5F7FA';
const WHITE = 'FFFFFFFF';

const thin = { style: 'thin', color: { argb: 'FF9AA7B4' } };
const medium = { style: 'medium', color: { argb: 'FF0F2A43' } };
const dotted = { style: 'dotted', color: { argb: 'FF9AA7B4' } };

function moneyFormat(cell) {
  cell.numFmt = '"S/" #,##0.00';
  cell.alignment = { horizontal: 'right', vertical: 'middle' };
}

function dataUrlToImage(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const m = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!m) return null;
  let ext = m[1].toLowerCase();
  if (ext === 'jpeg') ext = 'jpg';
  if (!['png', 'jpg', 'gif'].includes(ext)) ext = 'png';
  return { base64: m[2], extension: ext };
}

function addLogo(workbook, ws, dataUrl, colZeroBased, rowZeroBased, width = 52, height = 64) {
  const img = dataUrlToImage(dataUrl);
  if (!img) return null;
  try {
    // La misma imagen se reutiliza en ambas copias y en todas las hojas.
    if (!workbook.__logoImageId) {
      workbook.__logoImageId = workbook.addImage(img);
    }
    ws.addImage(workbook.__logoImageId, {
      tl: { col: colZeroBased, row: rowZeroBased },
      ext: { width, height },
      editAs: 'oneCell'
    });
    return workbook.__logoImageId;
  } catch {
    return null;
  }
}

/* Aplica formato sin tocar el valor: seguro para celdas fusionadas. */
function applyStyle(cell, opts = {}) {
  cell.font = {
    name: 'Segoe UI',
    size: opts.size || 9,
    bold: !!opts.bold,
    italic: !!opts.italic,
    color: { argb: opts.color || 'FF1F2937' }
  };
  if (opts.fill) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: opts.fill } };
  }
  cell.alignment = {
    horizontal: opts.align || 'left',
    vertical: opts.valign || 'middle',
    wrapText: !!opts.wrap
  };
  if (opts.border) cell.border = opts.border;
  if (opts.numFmt) cell.numFmt = opts.numFmt;
  return cell;
}

function setCell(ws, row, col, value, opts = {}) {
  const cell = ws.getCell(row, col);
  cell.value = value === undefined ? null : value;
  return applyStyle(cell, opts);
}

/* Fusiona, escribe el valor SOLO en la celda maestra y da formato a todo el rango. */
function mergeAndStyle(ws, row1, col1, row2, col2, value, opts = {}) {
  if (row1 !== row2 || col1 !== col2) {
    ws.mergeCells(row1, col1, row2, col2);
  }
  const master = ws.getCell(row1, col1);
  master.value = value === undefined ? null : value;
  for (let r = row1; r <= row2; r++) {
    for (let c = col1; c <= col2; c++) {
      applyStyle(ws.getCell(r, c), opts);
    }
  }
  return master;
}

/* Bordes por borde exterior del rango (sin dibujar líneas internas). */
function outlineBorder(ws, row1, col1, row2, col2, edges = {}) {
  for (let r = row1; r <= row2; r++) {
    for (let c = col1; c <= col2; c++) {
      const border = {};
      if (edges.top && r === row1) border.top = edges.top;
      if (edges.bottom && r === row2) border.bottom = edges.bottom;
      if (edges.left && c === col1) border.left = edges.left;
      if (edges.right && c === col2) border.right = edges.right;
      if (Object.keys(border).length) {
        const cell = ws.getCell(r, c);
        cell.border = { ...(cell.border || {}), ...border };
      }
    }
  }
}

function box(ws, row1, col1, row2, col2, style = thin) {
  for (let r = row1; r <= row2; r++) {
    for (let c = col1; c <= col2; c++) {
      const cell = ws.getCell(r, c);
      const b = { ...(cell.border || {}) };
      if (r === row1) b.top = style;
      if (r === row2) b.bottom = style;
      if (c === col1) b.left = style;
      if (c === col2) b.right = style;
      cell.border = b;
    }
  }
}

function addCompanyHeader(ws, config, title, subtitle, lastCol = 10) {
  const empresa = config.empresa || {};
  mergeAndStyle(ws, 1, 1, 1, lastCol, (empresa.nombre || '').toUpperCase(), { size: 14, bold: true, align: 'center', color: NAVY });
  ws.getRow(1).height = 24;

  mergeAndStyle(ws, 2, 1, 2, lastCol, `RUC: ${empresa.ruc || ''}    |    ${empresa.direccion || ''}`, { size: 8, align: 'center', color: 'FF6B7280' });
  ws.getRow(2).height = 14;

  mergeAndStyle(ws, 3, 1, 3, lastCol, title, { size: 12, bold: true, align: 'center', color: NAVY });
  ws.getRow(3).height = 20;

  if (subtitle) {
    mergeAndStyle(ws, 4, 1, 4, lastCol, subtitle, { size: 9, align: 'center', color: 'FF374151' });
    ws.getRow(4).height = 16;
  }
}

function addPlanillaSheet(wb, boletas, config, planilla) {
  const ws = wb.addWorksheet('Planilla', { views: [{ state: 'frozen', ySplit: 7 }] });
  const widths = [5, 34, 12, 24, 16, 7, 14, 14, 14, 14, 15];
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  const periodo = planilla && planilla.periodo ? planilla.periodo : (boletas[0] && boletas[0].periodo) || '';
  const numero = planilla && planilla.numero ? planilla.numero : (boletas[0] && boletas[0].planillaNumero) || '';
  addCompanyHeader(ws, config, 'PLANILLA DE REMUNERACIONES', `PERÍODO: ${periodo}    |    PLANILLA N° ${numero}`, 11);

  const headers = ['NRO', 'APELLIDOS Y NOMBRES', 'DNI', 'CARGO', 'SISTEMA DE PENSIÓN', 'DÍAS', 'REMUNERACIÓN', 'TOTAL INGRESOS', 'TOTAL DESCUENTOS', 'TOTAL APORTES', 'NETO A PAGAR'];
  const headerRow = 6;
  headers.forEach((h, i) => {
    const cell = setCell(ws, headerRow, i + 1, h, { size: 8, bold: true, color: WHITE, fill: NAVY, align: 'center', wrap: true, border: thin });
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  });
  ws.getRow(headerRow).height = 34;

  let r = 7;
  boletas.forEach((b, index) => {
    const t = b.trabajador || {};
    const tot = b.totales || {};
    const values = [
      index + 1,
      t.nombres || '',
      t.dni || '',
      t.cargo || '',
      t.regimenPensionario || '',
      b.dias && b.dias.laborados !== undefined ? b.dias.laborados : '',
      toNumber(b.remuneracion || (b.ingresos && b.ingresos[0] && b.ingresos[0].importe) || 0),
      toNumber(tot.ingresos),
      toNumber(tot.descuentos),
      toNumber(tot.aportes),
      toNumber(tot.neto)
    ];
    values.forEach((v, i) => {
      const opts = { size: 8, border: thin, align: i === 1 || i === 3 ? 'left' : 'center', fill: index % 2 ? SOFT : undefined };
      const cell = setCell(ws, r, i + 1, v, opts);
      if (i >= 6) moneyFormat(cell);
      if (i === 1) cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    });
    ws.getRow(r).height = 18;
    r++;
  });

  if (!boletas.length) {
    mergeAndStyle(ws, r, 1, r, 11, 'Sin trabajadores en esta planilla.', { size: 9, italic: true, align: 'center', color: 'FF6B7280' });
    r++;
  }

  // Totales
  mergeAndStyle(ws, r, 1, r, 6, 'TOTALES', { size: 9, bold: true, align: 'right', fill: GRAY, border: thin });
  const sumCols = [7, 8, 9, 10, 11];
  sumCols.forEach(c => {
    const letter = ws.getColumn(c).letter;
    const cell = setCell(ws, r, c, { formula: `SUM(${letter}7:${letter}${r - 1})` }, { size: 9, bold: true, fill: GRAY, border: thin });
    moneyFormat(cell);
  });
  ws.getRow(r).height = 20;

  ws.pageSetup = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: { left: 0.3, right: 0.3, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 }
  };
  ws.printArea = `A1:K${r}`;
  ws.autoFilter = `A${headerRow}:K${r - 1}`;
  return ws;
}

function addResumenSheet(wb, boletas, config, planilla) {
  const ws = wb.addWorksheet('Resumen de Boletas', { views: [{ state: 'frozen', ySplit: 7 }] });
  const widths = [15, 12, 36, 24, 7, 14, 14, 14, 14, 15];
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  const periodo = planilla && planilla.periodo ? planilla.periodo : (boletas[0] && boletas[0].periodo) || '';
  const numero = planilla && planilla.numero ? planilla.numero : (boletas[0] && boletas[0].planillaNumero) || '';
  addCompanyHeader(ws, config, 'RESUMEN DE BOLETAS DE PAGO', `PERÍODO: ${periodo}    |    PLANILLA N° ${numero}`, 10);

  const headers = ['N° BOLETA', 'DNI', 'APELLIDOS Y NOMBRES', 'CARGO', 'DÍAS', 'REMUNERACIÓN', 'TOTAL INGRESOS', 'TOTAL DESCUENTOS', 'TOTAL APORTES', 'NETO A PAGAR'];
  const headerRow = 6;
  headers.forEach((h, i) => {
    setCell(ws, headerRow, i + 1, h, { size: 8, bold: true, color: WHITE, fill: NAVY, align: 'center', wrap: true, border: thin });
  });
  ws.getRow(headerRow).height = 32;

  let r = 7;
  boletas.forEach((b, index) => {
    const t = b.trabajador || {};
    const tot = b.totales || {};
    const values = [
      b.numeroBoleta || '',
      t.dni || '',
      t.nombres || '',
      t.cargo || '',
      b.dias && b.dias.laborados !== undefined ? b.dias.laborados : '',
      toNumber(b.remuneracion || (b.ingresos && b.ingresos[0] && b.ingresos[0].importe) || 0),
      toNumber(tot.ingresos),
      toNumber(tot.descuentos),
      toNumber(tot.aportes),
      toNumber(tot.neto)
    ];
    values.forEach((v, i) => {
      const cell = setCell(ws, r, i + 1, v, { size: 8, border: thin, align: i === 2 || i === 3 ? 'left' : 'center', fill: index % 2 ? SOFT : undefined });
      if (i >= 5) moneyFormat(cell);
      if (i === 2) cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    });
    ws.getRow(r).height = 18;
    r++;
  });

  if (!boletas.length) {
    mergeAndStyle(ws, r, 1, r, 10, 'Sin boletas seleccionadas.', { size: 9, italic: true, align: 'center', color: 'FF6B7280' });
    r++;
  }

  mergeAndStyle(ws, r, 1, r, 5, 'TOTALES', { size: 9, bold: true, align: 'right', fill: GRAY, border: thin });
  [6, 7, 8, 9, 10].forEach(c => {
    const letter = ws.getColumn(c).letter;
    const cell = setCell(ws, r, c, { formula: `SUM(${letter}7:${letter}${r - 1})` }, { size: 9, bold: true, fill: GRAY, border: thin });
    moneyFormat(cell);
  });
  ws.getRow(r).height = 20;

  ws.pageSetup = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: { left: 0.3, right: 0.3, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 }
  };
  ws.printArea = `A1:J${r}`;
  ws.autoFilter = `A${headerRow}:J${r - 1}`;
  return ws;
}

function writeBlockField(ws, row, c0, leftLabel, leftValue, rightLabel, rightValue, opts = {}) {
  const c1 = c0 + 1, c2 = c0 + 2, c3 = c0 + 3, c4 = c0 + 4, c5 = c0 + 5, c6 = c0 + 6;
  const hasRight = rightLabel !== undefined && rightLabel !== '';
  // Izquierda: etiqueta + valor (si no hay bloque derecho, el valor usa todo el ancho)
  mergeAndStyle(ws, row, c0, row, c0, leftLabel ? leftLabel + ' :' : '', { size: 7.5, bold: true, wrap: true });
  if (leftValue !== undefined) {
    mergeAndStyle(ws, row, c1, row, hasRight ? c2 : c6, leftValue, { size: 7.8, wrap: opts.wrapLeft });
  }
  outlineBorder(ws, row, c0, row, hasRight ? c2 : c6, { bottom: dotted });
  // Derecha: etiqueta + valor
  if (hasRight) {
    mergeAndStyle(ws, row, c3, row, c4, rightLabel ? rightLabel + ' :' : '', { size: 7.5, bold: true, wrap: true });
    if (rightValue !== undefined) {
      mergeAndStyle(ws, row, c5, row, c6, rightValue, { size: 7.8, wrap: opts.wrapRight });
    }
    outlineBorder(ws, row, c3, row, c6, { bottom: dotted });
  }
}

function writeBlockSectionTitle(ws, row, c0, text) {
  const c6 = c0 + 6;
  mergeAndStyle(ws, row, c0, row, c6, text, { size: 8, bold: true, fill: GRAY });
  outlineBorder(ws, row, c0, row, c6, { top: thin, bottom: thin });
  ws.getRow(row).height = 16;
}

function writeBlockConcept(ws, row, c0, label, amount, isTotal) {
  const c4 = c0 + 4, c6 = c0 + 6;
  mergeAndStyle(ws, row, c0, row, c4, label, { size: 8, bold: !!isTotal });
  setCell(ws, row, c0 + 5, null, { size: 8 });
  const cell = mergeAndStyle(ws, row, c6, row, c6, toNumber(amount), { size: 8, bold: !!isTotal, align: 'right' });
  moneyFormat(cell);
  if (isTotal) {
    outlineBorder(ws, row, c0, row, c6, { top: thin });
  }
  ws.getRow(row).height = isTotal ? 17 : 15;
}

function writeBoletaBlock(ws, c0, boleta, config, workbook) {
  const t = boleta.trabajador || {};
  const emp = boleta.empleador || {};
  const empresa = boleta.empresa || (config.empresa || {});
  const dias = boleta.dias || {};
  const tot = boleta.totales || {};
  const c1 = c0 + 1, c6 = c0 + 6;

  // Título
  mergeAndStyle(ws, 1, c1, 1, c6, boleta.titulo || 'BOLETA DE PAGO', { size: 12, bold: true, align: 'center', color: NAVY });
  const numero = boleta.numeroBoleta ? `N° ${boleta.numeroBoleta}` : '';
  const planilla = boleta.planillaNumero ? `PLANILLA N° ${boleta.planillaNumero}` : '';
  mergeAndStyle(ws, 2, c1, 2, c6, [numero, planilla].filter(Boolean).join('  ·  '), { size: 8.5, bold: true, align: 'center' });
  mergeAndStyle(ws, 3, c1, 3, c6, `PERIODO: ${boleta.periodo || ''}`, { size: 8, align: 'center' });
  ws.getRow(1).height = 22;
  ws.getRow(2).height = 15;
  ws.getRow(3).height = 15;
  addLogo(workbook, ws, empresa.logo || '', c0 - 1, 0, 50, 62);

  // Empleador
  writeBlockField(ws, 5, c0, 'RUC', empresa.ruc || '', 'Rubro de Financiamiento', emp.rubro || '', { wrapRight: true });
  writeBlockField(ws, 6, c0, 'Empleador', empresa.nombre || '', 'Meta Presupuestal', emp.meta || '', { wrapLeft: true });
  writeBlockField(ws, 7, c0, 'Dirección', empresa.direccion || '', 'Unidad Orgánica', emp.unidadOrganica || '', { wrapLeft: true, wrapRight: true });
  ws.getRow(5).height = 25;
  ws.getRow(6).height = 25;
  ws.getRow(7).height = 25;

  // Datos del trabajador
  writeBlockSectionTitle(ws, 9, c0, 'DATOS DEL TRABAJADOR');
  writeBlockField(ws, 10, c0, 'Documento de Identidad', t.dni || '', 'Régimen Laboral', t.regimenLaboral || '');
  writeBlockField(ws, 11, c0, 'Apellidos y Nombres', t.nombres || '', 'Situación', t.situacion || '', { wrapLeft: true });
  writeBlockField(ws, 12, c0, 'Fecha de Ingreso', formatDate(t.fechaIngreso), 'Condición', t.condicion || '');
  writeBlockField(ws, 13, c0, 'Régimen Pensionario', t.regimenPensionario || '', 'Cargo', t.cargo || '');
  const jornada = t.jornadaLaboral ? (/hora/i.test(String(t.jornadaLaboral)) ? String(t.jornadaLaboral) : `${t.jornadaLaboral} HORAS`) : '-';
  writeBlockField(ws, 14, c0, 'CUSSP', t.cussp || '-', 'Jornada Laboral', jornada);
  writeBlockField(ws, 15, c0, 'Condición Laboral', t.condicionLaboral || '', '', '', { wrapLeft: true });
  ws.getRow(10).height = 15;
  ws.getRow(11).height = 25;
  ws.getRow(12).height = 15;
  ws.getRow(13).height = 20;
  ws.getRow(14).height = 15;
  ws.getRow(15).height = 28;

  // Días
  writeBlockField(ws, 16, c0, 'Días Laborados', dias.laborados === '' || dias.laborados === undefined ? '-' : dias.laborados, 'Días no Laborados', dias.noLaborados || '-');
  writeBlockField(ws, 17, c0, 'Periodo Vacacional', dias.periodoVacacional || '-', 'Días Subsidiados', dias.subsidiados || '-');
  ws.getRow(16).height = 15;
  ws.getRow(17).height = 15;

  let r = 19;
  // Ingresos
  writeBlockSectionTitle(ws, r, c0, 'INGRESOS');
  r++;
  const ingresos = boleta.ingresos && boleta.ingresos.length ? boleta.ingresos : [{ concepto: '', importe: 0 }];
  ingresos.forEach(item => {
    writeBlockConcept(ws, r, c0, item.concepto || '', item.importe);
    r++;
  });
  writeBlockConcept(ws, r, c0, 'TOTAL INGRESOS', tot.ingresos, true);
  r += 2;

  // Descuentos
  writeBlockSectionTitle(ws, r, c0, 'DESCUENTOS');
  r++;
  const descuentos = boleta.descuentos && boleta.descuentos.length ? boleta.descuentos : [{ concepto: '', importe: 0 }];
  descuentos.forEach(item => {
    writeBlockConcept(ws, r, c0, item.concepto || '', item.importe);
    r++;
  });
  writeBlockConcept(ws, r, c0, 'TOTAL DESCUENTOS', tot.descuentos, true);
  r += 2;

  // Aportes
  writeBlockSectionTitle(ws, r, c0, 'APORTES');
  r++;
  const aportes = boleta.aportes && boleta.aportes.length ? boleta.aportes : [{ concepto: '', importe: 0 }];
  aportes.forEach(item => {
    writeBlockConcept(ws, r, c0, item.concepto || '', item.importe);
    r++;
  });
  writeBlockConcept(ws, r, c0, 'TOTAL APORTES', tot.aportes, true);
  r += 2;

  // Neto
  mergeAndStyle(ws, r, c0, r, c0 + 3, 'NETO A PAGAR', { size: 9, bold: true, align: 'right' });
  outlineBorder(ws, r, c0, r, c0 + 3, { top: medium, bottom: medium, left: medium, right: medium });
  const netoCell = mergeAndStyle(ws, r, c0 + 4, r, c6, toNumber(tot.neto), { size: 9.5, bold: true, align: 'right' });
  outlineBorder(ws, r, c0 + 4, r, c6, { top: medium, bottom: medium, right: medium });
  moneyFormat(netoCell);
  ws.getRow(r).height = 21;
  r += 3;

  // Firmas
  mergeAndStyle(ws, r, c0, r, c0 + 2, 'Firma del Empleador', { size: 8, align: 'center' });
  outlineBorder(ws, r, c0, r, c0 + 2, { top: thin });
  mergeAndStyle(ws, r, c0 + 3, r, c6, 'Firma del Trabajador', { size: 8, align: 'center' });
  outlineBorder(ws, r, c0 + 3, r, c6, { top: thin });
  ws.getRow(r).height = 32;

  return r;
}

function uniqueSheetName(wb, base) {
  const clean = String(base || 'Boleta')
    .replace(/[\\/:*?"<>|\[\]]/g, '-')
    .replace(/^'+|'+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31) || 'Boleta';
  const used = new Set(wb.worksheets.map(ws => String(ws.name || '').toLowerCase()));
  let name = clean;
  let n = 2;
  while (used.has(name.toLowerCase())) {
    const suffix = ` (${n++})`;
    name = clean.slice(0, 31 - suffix.length) + suffix;
  }
  return name;
}

function addBoletaSheet(wb, boleta, config, index) {
  const numero = boleta.numeroBoleta || `sin-numero-${index + 1}`;
  const name = uniqueSheetName(wb, `Boleta ${numero}`);
  const ws = wb.addWorksheet(name);

  const widths = [2, 24, 2, 14, 2, 14, 2, 17, 3, 24, 2, 14, 2, 14, 2, 17, 2];
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  // Dos copias idénticas: izquierda (B:H) y derecha (J:P)
  const lastRowLeft = writeBoletaBlock(ws, 2, boleta, config, wb);
  const lastRowRight = writeBoletaBlock(ws, 10, boleta, config, wb);
  const lastRow = Math.max(lastRowLeft, lastRowRight) + 1;

  for (let r = 1; r <= lastRow; r++) {
    if (!ws.getRow(r).height) ws.getRow(r).height = 15;
  }
  ws.getRow(4).height = 6;
  ws.getRow(8).height = 6;
  ws.getRow(18).height = 6;

  // Caja exterior de cada boleta
  box(ws, 1, 2, lastRow, 8, medium);
  box(ws, 1, 10, lastRow, 16, medium);

  ws.pageSetup = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
    horizontalCentered: true,
    margins: { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0.15, footer: 0.15 }
  };
  ws.printArea = `A1:Q${lastRow}`;
  return ws;
}

async function exportBoletasExcel({ boletas, config, filePath, planilla }) {
  if (!Array.isArray(boletas) || !boletas.length) {
    throw new Error('No hay boletas para exportar.');
  }
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Generador de Planillas y Boletas';
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  addPlanillaSheet(wb, boletas, config, planilla);
  addResumenSheet(wb, boletas, config, planilla);
  boletas.forEach((b, i) => addBoletaSheet(wb, b, config, i));

  await wb.xlsx.writeFile(filePath);
  return { filePath, count: boletas.length };
}

module.exports = { exportBoletasExcel };
