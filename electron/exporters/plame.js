const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');

function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
function findConcept(items, keywords) {
  const ks = Array.isArray(keywords) ? keywords : [keywords];
  const matches = (items || []).filter(it => {
    const c = String(it.concepto || '').toUpperCase();
    return ks.some(k => c.includes(String(k).toUpperCase()));
  });
  if (!matches.length) return '';
  return r2(matches.reduce((a, b) => a + (Number(b.importe) || 0), 0));
}

function exportPlame({ planillas, mes, anio, filePath }) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Control de pagos');
  const headers = ['N.º', 'PLANILLA', 'N.º BOLETA', 'APELLIDOS Y NOMBRES', 'RÉGIMEN LABORAL', 'MES DECLARADO',
    'MONTO DECLARADO', 'MONTO PAGADO', 'AFP - FECHA DE PAGO', 'MONTO',
    'ESSALUD - FECHA DE PAGO', 'MONTO', 'ONP - FECHA DE PAGO', 'MONTO',
    'RENTA DE 5.ª - FECHA DE PAGO', 'MONTO', 'NETO'];
  // Logo de la municipalidad
  try {
    const logoPath = path.join(__dirname, '..', '..', 'assets', 'logo.png');
    const logoBuffer = fs.readFileSync(logoPath);
    const imageId = wb.addImage({ buffer: logoBuffer, extension: 'png' });
    ws.addImage(imageId, { tl: { col: 0, row: 0 }, ext: { width: 80, height: 95 } });
    ws.getRow(1).height = 95;
  } catch (e) {
    // Si no se puede cargar el logo, continuar sin imagen.
  }

  ws.addRow(['CONTROL DE PAGOS - PLAME']);
  ws.mergeCells('A2:Q2');
  const titleRow = ws.getRow(2);
  titleRow.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  titleRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3864' } };
  titleRow.alignment = { horizontal: 'center', vertical: 'middle' };
  titleRow.height = 24;
  ws.addRow(['MUNICIPALIDAD DISTRITAL DE PACHÍA']);
  ws.mergeCells('A3:Q3');
  const subRow = ws.getRow(3);
  subRow.font = { bold: true, size: 11, color: { argb: 'FF5F6672' } };
  subRow.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.addRow([]);
  ws.addRow(headers);
  const headerRow = ws.getRow(5);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3864' } };
  headerRow.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  headerRow.height = 30;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
  });

  const MESES = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SETIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
  const mesNombre = MESES[(Number(mes) || 1) - 1] || '';

  let idx = 1;
  (planillas || []).forEach(p => {
    if (Number(p.periodoMes) !== Number(mes) || Number(p.periodoAnio) !== Number(anio)) return;
    (p.trabajadores || []).forEach(entry => {
      const t = entry._calc || {};
      const ingresos = t.ingresos || 0;
      const descuentos = t.descuentos || 0;
      const aportes = t.aportes || 0;
      const neto = t.neto || 0;
      const descItems = entry.descuentos || [];
      const apoItems = entry.aportes || [];
      const afp = findConcept(apoItems, ['AFP']) || findConcept(descItems, ['AFP', 'PENSIÓN', 'PENSION']);
      const essalud = findConcept(apoItems, ['ESSALUD', 'E SALUD']) || findConcept(descItems, ['ESSALUD']);
      const onp = findConcept(descItems, ['ONP']) || findConcept(apoItems, ['ONP']);
      const renta = findConcept(descItems, ['RENTA', '5TA', 'QUINTA']);
      const row = ws.addRow([
        idx++,
        String(p.numero || ''),
        String(entry.numeroBoleta || p.numero || ''),
        entry._nombre || '',
        p.regimenLaboral || '',
        mesNombre,
        r2(aportes),
        '',
        entry.fechaPagoAFP || '', r2(afp),
        entry.fechaPagoEssalud || '', r2(essalud),
        entry.fechaPagoOnp || '', r2(onp),
        entry.fechaPagoRenta || '', r2(renta),
        r2(neto)
      ]);
    row.eachCell((cell, colNumber) => {
      cell.border = { top: { style: 'thin', color: { argb: 'FFD9D9D9' } }, bottom: { style: 'thin', color: { argb: 'FFD9D9D9' } }, left: { style: 'thin', color: { argb: 'FFD9D9D9' } }, right: { style: 'thin', color: { argb: 'FFD9D9D9' } } };
      if (colNumber >= 7) cell.alignment = { horizontal: 'right' };
      if (colNumber >= 2 && colNumber <= 5) cell.alignment = { horizontal: 'left' };
      if (colNumber === 2 || colNumber === 3) cell.numFmt = '@';
    });
    if (idx % 2 === 0) {
      row.eachCell(cell => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F5FA' } }; });
    }
    });
  });

  // Totales
  let totalNeto = 0, totalDecl = 0, totalPag = 0, totalAfp = 0, totalEss = 0, totalOnp = 0, totalRenta = 0;
  for (let r = 6; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    totalNeto += Number(row.getCell(17).value) || 0;
    totalDecl += Number(row.getCell(7).value) || 0;
    totalPag += Number(row.getCell(8).value) || 0;
    totalAfp += Number(row.getCell(10).value) || 0;
    totalEss += Number(row.getCell(12).value) || 0;
    totalOnp += Number(row.getCell(14).value) || 0;
    totalRenta += Number(row.getCell(16).value) || 0;
  }
  const totalRow = ws.addRow(['', '', '', 'TOTAL', '', '', r2(totalDecl), r2(totalPag), '', r2(totalAfp), '', r2(totalEss), '', r2(totalOnp), '', r2(totalRenta), r2(totalNeto)]);
  totalRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  totalRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3864' } };
  totalRow.eachCell(cell => { cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } }; });

  // Formato numérico
  for (let r = 6; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    [7,8,10,12,14,16,17].forEach(c => {
      const cell = row.getCell(c);
      if (typeof cell.value === 'number') cell.numFmt = '#,##0.00';
    });
  }

  // column widths
  ws.freezePanes = 'A6';
  ws.columns = [
    { width: 6 }, { width: 14 }, { width: 16 }, { width: 32 }, { width: 18 }, { width: 12 },
    { width: 16 }, { width: 16 }, { width: 14 }, { width: 12 },
    { width: 14 }, { width: 12 }, { width: 14 }, { width: 12 },
    { width: 16 }, { width: 12 }, { width: 14 }
  ];

  return wb.xlsx.writeFile(filePath);
}

module.exports = { exportPlame };
