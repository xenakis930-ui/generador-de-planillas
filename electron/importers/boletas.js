const ExcelJS = require('exceljs');
const { asText, normalizeHeader } = require('../lib/util');

function parseDateValue(value) {
  if (value === null || value === undefined || value === '') return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value).trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = text.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (dmy) {
    const year = dmy[3].length === 2 ? '20' + dmy[3] : dmy[3];
    return `${year}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return '';
}

function cleanDni(value) {
  const text = String(value || '').trim();
  const digits = text.replace(/\D/g, '');
  if (!digits) return text;
  // No inventar ceros para completar un DNI incompleto: debe revisarse en origen.
  if (digits.length < 8) return digits;
  return digits;
}

function cellText(ws, row, col) {
  return asText(ws.getCell(row, col).value).trim();
}

function findLabel(ws, maxRow, maxCol, regex) {
  for (let r = 1; r <= maxRow; r++) {
    for (let c = 1; c <= maxCol; c++) {
      const text = cellText(ws, r, c);
      if (text && regex.test(normalizeHeader(text))) return { row: r, col: c, text };
    }
  }
  return null;
}

const FIELD_LABEL_RX = /^(DOCUMENTO DE IDENTIDAD|APELLIDOS Y NOMBRES|FECHA DE INGRESO|REGIMEN PENSIONARIO|REGIMEN LABORAL|CUSSP|CONDICION LABORAL|CONDICION|SITUACION|CARGO|JORNADA LABORAL|UNIDAD ORGANICA|DIAS LABORADOS|DIAS NO LABORADOS|PERIODO VACACIONAL|DIAS SUBSIDIADOS)$/;

function isUsefulValue(text, labelText) {
  const norm = normalizeHeader(text);
  if (!norm) return false;
  if (/^[:;,\-–—]+$/.test(norm)) return false;
  if (labelText && norm === normalizeHeader(labelText)) return false;
  return true;
}

function valueRight(ws, row, col, maxCol, labelText) {
  // El valor está junto a la etiqueta (etiqueta, ":" y valor). No avanzar
  // más de 4 columnas para no tomar la etiqueta del campo siguiente.
  const end = Math.min(maxCol, col + 4);
  for (let c = col + 1; c <= end; c++) {
    const text = cellText(ws, row, c);
    if (isUsefulValue(text, labelText)) return text;
  }
  return '';
}

function valueRightOrBelow(ws, row, col, maxRow, maxCol, labelText) {
  const right = valueRight(ws, row, col, maxCol, labelText);
  if (right) return right;
  for (let r = row + 1; r <= Math.min(maxRow, row + 2); r++) {
    const text = cellText(ws, r, col);
    if (FIELD_LABEL_RX.test(normalizeHeader(text))) continue;
    if (isUsefulValue(text, labelText)) return text;
  }
  return '';
}

function readField(ws, maxRow, maxCol, labelRegex, fallbackRow, fallbackCol, valueCol) {
  const hit = findLabel(ws, maxRow, maxCol, labelRegex);
  if (hit) {
    const right = valueRightOrBelow(ws, hit.row, hit.col, maxRow, maxCol, hit.text);
    if (right) return right;
  }
  if (fallbackRow && fallbackCol) {
    return cellText(ws, fallbackRow, valueCol || fallbackCol);
  }
  return '';
}

async function parseWorkersFromBoletas(filePath) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  const workers = [];
  const byKey = new Map();
  const warnings = [];

  for (const ws of wb.worksheets) {
    const maxRow = Math.max(ws.rowCount || 0, 30);
    const maxCol = Math.max(ws.columnCount || 0, 30);

    const dni = cleanDni(readField(ws, maxRow, maxCol, /DOCUMENTO DE IDENTIDAD/i, 14, 2, 6));
    const nombres = readField(ws, maxRow, maxCol, /APELLIDOS Y NOMBRES/i, 15, 2, 6);
    if (!nombres && !dni) continue;

    const fechaIngreso = parseDateValue(readField(ws, maxRow, maxCol, /FECHA DE INGRESO/i, 16, 2, 6));
    const regimenPensionario = readField(ws, maxRow, maxCol, /REGIMEN PENSIONARIO/i, 17, 2, 6);
    const cussp = readField(ws, maxRow, maxCol, /CUSSP/i, 18, 2, 6);
    const condicionLaboral = readField(ws, maxRow, maxCol, /CONDICION LABORAL/i, 19, 2, 6);
    const regimenLaboral = readField(ws, maxRow, maxCol, /REGIMEN LABORAL/i, 14, 9, 12);
    const situacion = readField(ws, maxRow, maxCol, /SITUACION/i, 15, 9, 12);
    const condicion = readField(ws, maxRow, maxCol, /CONDICION$/i, 16, 9, 12) || 'Domiciliado';
    const cargo = readField(ws, maxRow, maxCol, /CARGO/i, 17, 9, 12);
    const jornada = readField(ws, maxRow, maxCol, /JORNADA LABORAL/i, 18, 9, 12);
    const unidadOrganica = readField(ws, maxRow, maxCol, /UNIDAD ORGANICA/i, 9, 9, 12);

    const title = cellText(ws, 1, 3) || cellText(ws, 1, 19);
    const planillaMatch = title.match(/PLANILLA\s*N[°º]?\s*([0-9A-Za-z\-\/]+)/i);
    const planillaNumero = planillaMatch ? planillaMatch[1] : '';

    if (dni && dni.length !== 8) {
      warnings.push(`DNI inválido en la hoja "${ws.name}".`);
      continue;
    }
    if (!dni) warnings.push(`No se detectó DNI en la hoja "${ws.name}"; no se fusionará automáticamente por nombre.`);
    const key = dni ? `dni:${dni}` : `sin-dni:${ws.name}`;
    const worker = {
      dni,
      nombres,
      fechaIngreso,
      regimenPensionario,
      cussp,
      regimenLaboral,
      situacion: situacion || 'Activo',
      condicion: condicion || 'Domiciliado',
      cargo,
      jornadaLaboral: jornada ? String(jornada).replace(/\s*HORAS?/i, '').trim() : '176',
      condicionLaboral,
      unidadOrganica,
      activo: true,
      fuente: { hoja: ws.name, planillaNumero }
    };

    if (byKey.has(key)) {
      const prev = byKey.get(key);
      if (normalizeHeader(prev.nombres) !== normalizeHeader(worker.nombres)) {
        warnings.push(`El DNI de la hoja "${ws.name}" aparece con nombres diferentes; revisa la identidad.`);
        continue;
      }
      // Completar solo campos vacíos cuando DNI y nombre coinciden.
      for (const k of Object.keys(worker)) {
        if (worker[k] && !prev[k]) prev[k] = worker[k];
      }
    } else {
      byKey.set(key, worker);
      workers.push(worker);
    }
  }

  if (!workers.length) {
    throw new Error('No se encontraron trabajadores en el archivo de boletas.');
  }

  return { trabajadores: workers, warnings };
}

module.exports = { parseWorkersFromBoletas };
