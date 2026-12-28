const ExcelJS = require('exceljs');
const path = require('path');
const {
  asText, toNumber, round2, normalizeHeader, monthName, pad, daysInMonth, workingDays
} = require('../lib/util');

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SETIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];

function buildGrid(ws) {
  const maxRow = Math.max(ws.rowCount || 0, ws.actualRowCount || 0, 60);
  const maxCol = Math.max(ws.columnCount || 0, 25);
  const grid = [];
  const allGrid = [];
  for (let r = 1; r <= maxRow; r++) {
    const row = [];
    const allRow = [];
    for (let c = 1; c <= maxCol; c++) {
      const cell = ws.getCell(r, c);
      const text = asText(cell.value);
      // En un rango fusionado ExcelJS repite el valor en todas las celdas.
      // Solo se conserva la celda maestra para no duplicar trabajadores ni
      // confundir etiquetas con valores. allGrid conserva el valor también en
      // las celdas combinadas para poder leer importes fusionados verticalmente.
      const isSlave = cell.isMerged && cell.master && cell.master.address !== cell.address;
      row[c] = isSlave ? '' : text;
      allRow[c] = text;
    }
    grid[r] = row;
    allGrid[r] = allRow;
  }
  return { grid, allGrid, maxRow, maxCol };
}

function findLabel(grid, maxRow, maxCol, regex) {
  for (let r = 1; r <= maxRow; r++) {
    for (let c = 1; c <= maxCol; c++) {
      const text = grid[r] && grid[r][c];
      if (text && regex.test(text)) return { row: r, col: c, text };
    }
  }
  return null;
}

function nextValueRight(grid, row, col, maxCol, skipText) {
  const skipNorm = skipText ? normalizeHeader(skipText) : '';
  for (let c = col + 1; c <= maxCol; c++) {
    const text = grid[row] && grid[row][c];
    if (text === undefined || text === null || String(text).trim() === '') continue;
    if (skipNorm && normalizeHeader(text) === skipNorm) continue;
    return text;
  }
  return '';
}

function valueBelow(grid, row, col, maxRow) {
  for (let r = row + 1; r <= Math.min(maxRow, row + 2); r++) {
    const text = grid[r] && grid[r][col];
    if (text !== undefined && text !== null && String(text).trim() !== '') return text;
  }
  return '';
}

function findValueForLabel(grid, maxRow, maxCol, labelRegex) {
  const hit = findLabel(grid, maxRow, maxCol, labelRegex);
  if (!hit) return '';
  const hitNorm = normalizeHeader(hit.text);
  const right = nextValueRight(grid, hit.row, hit.col, maxCol, hit.text);
  if (right) return right;
  const below = valueBelow(grid, hit.row, hit.col, maxRow);
  if (below && normalizeHeader(below) !== hitNorm) return below;
  // Buscar en la misma fila, a la izquierda (por si el valor está antes)
  for (let c = hit.col - 1; c >= 1; c--) {
    const text = grid[hit.row] && grid[hit.row][c];
    if (text && String(text).trim() !== '' && normalizeHeader(text) !== hitNorm) return text;
  }
  return '';
}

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
  if (/^\d+(\.\d+)?$/.test(text)) {
    const serial = Number(text);
    if (serial > 20000 && serial < 90000) {
      const d = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
      return d.toISOString().slice(0, 10);
    }
  }
  return '';
}

function cleanDni(value) {
  const text = String(value || '').trim();
  const digits = text.replace(/\D/g, '');
  if (!digits) return text;
  if (digits.length < 8) return digits;
  return digits.length <= 8 ? digits.padStart(8, '0') : digits;
}

function parsePeriodo(text) {
  const norm = normalizeHeader(text);
  for (let i = 0; i < MESES.length; i++) {
    const mes = MESES[i];
    const alt = mes === 'SETIEMBRE' ? 'SEPTIEMBRE' : mes;
    if (norm.includes(mes) || norm.includes(alt)) {
      const yearMatch = norm.match(/(20\d{2})/);
      return { mes: i + 1, anio: yearMatch ? Number(yearMatch[1]) : null };
    }
  }
  return { mes: null, anio: null };
}

// Algunas planillas especiales (por ejemplo, asignación única por 25 años)
// no indican el período dentro de la hoja; se intenta obtener del archivo o carpeta.
function parsePeriodFromPath(filePath) {
  const parts = [];
  let current = filePath ? path.resolve(String(filePath)) : '';
  for (let i = 0; i < 4 && current; i++) {
    const base = path.basename(current);
    if (base) parts.push(base);
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  const text = parts.join(' ');
  const yearMatch = text.match(/(20\d{2})/);
  const anio = yearMatch ? Number(yearMatch[1]) : null;
  const norm = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  for (let i = 0; i < MESES.length; i++) {
    const mes = MESES[i];
    const alt = mes === 'SETIEMBRE' ? 'SEPTIEMBRE' : mes;
    const re = new RegExp(`(?:^|[^A-Z])(${mes}|${alt})(?:[^A-Z]|$)`);
    if (re.test(norm)) return { mes: i + 1, anio };
  }
  return { mes: null, anio };
}

const PLANILLA_NUM_CELL = /PLANILLA\s*N(?:RO\.?|R[OÓ]\.?|[°º]\.?|\.\s*[°º]|\.º)?\s*[:#]?\s*[0-9A-Za-zÁÉÍÓÚÑáéíóúñ]/i;

function parsePlanillaNumber(text) {
  if (!text) return '';
  const m = String(text).match(/PLANILLA\s*N(?:RO\.?|R[OÓ]\.?|[°º]\.?|\.\s*[°º]|\.º)?\s*[:#]?\s*([0-9A-Za-zÁÉÍÓÚÑáéíóúñ][0-9A-Za-zÁÉÍÓÚÑáéíóúñ\-\/]*)/i);
  if (m) {
    // El número de planilla suele venir como "0366-2026" o "0366 - 2026".
    // Se conserva solo la numeración base (ej. 0366, B-001), sin el año ni
    // guiones sobrantes, para que coincida con la numeración de la app.
    return m[1]
      .trim()
      .replace(/[\-\/]+$/, '')
      .replace(/[\-\/]20\d{2}$/, '');
  }
  const m2 = String(text).match(/([0-9]{2,5}\s*[-/]\s*20\d{2})/);
  return m2 ? m2[1].replace(/\s+/g, '').replace(/[\-\/]20\d{2}$/, '') : '';
}

function rowLooksLikeWorker(grid, r) {
  const a = String(grid[r] && grid[r][1] || '').trim();
  const b = String(grid[r] && grid[r][2] || '').trim();
  if (!b) return false;
  if (normalizeHeader(b).startsWith('TOTAL')) return false;
  if (!a) return false;
  if (!/^\d+$/.test(a)) return false;
  if (b.length < 5) return false;
  if (/\d/.test(b)) return false;
  return true;
}

function cleanConceptText(value) {
  const raw = String(value === undefined || value === null ? '' : value).replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  // No es una etiqueta: es un importe, un guion o un código numérico.
  if (/^[\d.,+\-=()\/\s]+$/.test(raw)) return '';
  const norm = normalizeHeader(raw);
  if (!norm) return '';
  if (/^(TOTAL|TOT|SUBTOTAL|SUB TOTAL)(\b|\.|\s|$)/.test(norm)) return '';
  if (norm === 'DESCUENTOS' || norm === 'APORTES') return '';
  if (norm === 'DESCUENTOS AL TRABAJADOR' || norm === 'APORTES DEL EMPLEADOR') return '';
  if (norm === 'DESCUENTOS AL EMPLEADOR' || norm === 'APORTES AL EMPLEADOR') return '';
  if (/^(DNI|F\.?\s*INGRESO|FECHA DE INGRESO|META|D[IÍ]AS|CARGO|SISTEMA DE PENSION)/.test(norm)) return '';
  return raw;
}

function collectConcepts(grid, allGrid, startRow, endRow, labelCol, amountCol) {
  const items = [];
  for (let r = startRow; r <= endRow; r++) {
    const label = cleanConceptText(grid[r] && grid[r][labelCol]);
    if (!label) continue;
    let amount = toNumber(grid[r] && grid[r][amountCol], NaN);
    if (!Number.isFinite(amount)) {
      // Importe combinado verticalmente: la etiqueta queda en una fila
      // distinta a la celda maestra del importe (ej. AFP PROFUTURO en M12:M13).
      amount = toNumber(allGrid && allGrid[r] && allGrid[r][amountCol], NaN);
    }
    if (!Number.isFinite(amount)) continue;
    if (amount === 0) continue;
    items.push({ concepto: label, importe: round2(amount) });
  }
  return items;
}

// Conceptos de ingreso:
// 1) Horizontales: etiqueta en la subcabecera y valor en la fila del trabajador.
// 2) Verticales: par etiqueta/importe en columnas contiguas dentro del bloque del
//    trabajador (las columnas de etiqueta e importe varían según la planilla).
function collectIncomeConcepts(grid, allGrid, headerRow, labelRow, workerRow, endRow, startCol, totalCol) {
  const items = [];
  const colFrom = Number(startCol) || 1;
  const colTo = Number(totalCol) || colFrom;

  for (let c = colFrom; c < colTo; c++) {
    let label = cleanConceptText(grid[labelRow] && grid[labelRow][c]);
    if (!label && grid[headerRow]) {
      const headerLabel = cleanConceptText(grid[headerRow][c]);
      const normHeader = normalizeHeader(headerLabel);
      if (headerLabel && !['INGRESOS', 'INGRESO', 'REMUNERACIONES', 'REMUNERACION', 'DESCUENTOS', 'APORTES'].includes(normHeader)) {
        label = headerLabel;
      }
    }
    if (!label) continue;
    let amount = toNumber(grid[workerRow] && grid[workerRow][c], NaN);
    if (!Number.isFinite(amount)) {
      amount = toNumber(allGrid && allGrid[workerRow] && allGrid[workerRow][c], NaN);
    }
    if (!Number.isFinite(amount) || amount === 0) continue;
    items.push({ concepto: label, importe: round2(amount) });
  }

  for (let r = workerRow; r <= endRow; r++) {
    for (let c = colFrom; c < colTo - 1; c++) {
      const label = cleanConceptText(grid[r] && grid[r][c]);
      if (!label) continue;
      let amount = toNumber(grid[r] && grid[r][c + 1], NaN);
      if (!Number.isFinite(amount)) {
        amount = toNumber(allGrid && allGrid[r] && allGrid[r][c + 1], NaN);
      }
      if (!Number.isFinite(amount) || amount === 0) continue;
      items.push({ concepto: label, importe: round2(amount) });
    }
  }
  return items;
}

function detectPayrollTheme(text) {
  const norm = normalizeHeader(text);
  if (/AGUINALDO/.test(norm)) return 'AGUINALDO';
  if (/GRATIFICACION/.test(norm)) return 'GRATIFICACION';
  return '';
}

// El total real de ingresos (neto + descuentos) es la fuente de verdad.
// Cuando el desglose detectado no cuadra (por ejemplo, una planilla de aguinaldo
// que repite la remuneración como base en otra columna), se busca el subconjunto
// de conceptos que sí suma el total, prefiriendo el concepto propio de la planilla.
function pickIncomeConcepts(concepts, target, theme) {
  const tolerance = 0.06;
  const sum = items => round2(items.reduce((acc, item) => acc + item.importe, 0));
  if (!concepts.length) {
    return { conceptos: [{ concepto: 'REMUNERACIÓN', importe: round2(target) }], fallback: true };
  }
  if (Math.abs(sum(concepts) - target) <= tolerance) {
    return { conceptos: concepts, fallback: false };
  }

  const themeNorm = normalizeHeader(theme || '');
  function subsetScore(subset, count) {
    let score = count * 1000;
    if (themeNorm) {
      const themeHit = subset.some(item => normalizeHeader(item.concepto).includes(themeNorm));
      if (themeHit) score += 500;
    }
    const specific = subset.some(item => /(AGUINALDO|GRATIFIC|BONIF|ASIGN|PACTO|D\.?S\.?|COSTO|REFRIG|REUNIF|HOMOLOG|EXTRAORDINARIA|MOVILIDAD|VIVIENDA)/.test(normalizeHeader(item.concepto)));
    if (specific) score += 50;
    return score;
  }

  let best = null;
  const n = concepts.length;
  if (n <= 16) {
    const fullMask = (1 << n) - 1;
    for (let mask = 1; mask <= fullMask; mask++) {
      let partial = 0;
      let count = 0;
      for (let i = 0; i < n; i++) {
        if (mask & (1 << i)) { partial += concepts[i].importe; count++; }
      }
      if (Math.abs(partial - target) > tolerance) continue;
      const subset = concepts.filter((_, i) => mask & (1 << i));
      const score = subsetScore(subset, count);
      if (!best || score > best.score) best = { subset, score };
    }
  } else {
    for (let i = 0; i < n; i++) {
      const subset = concepts.filter((_, j) => j !== i);
      if (Math.abs(sum(subset) - target) > tolerance) continue;
      const score = subsetScore(subset, subset.length);
      if (!best || score > best.score) best = { subset, score };
    }
  }
  if (best) return { conceptos: best.subset, fallback: false };

  const totalConcepts = sum(concepts);
  const diff = round2(target - totalConcepts);
  if (diff > tolerance) {
    return {
      conceptos: concepts.concat([{ concepto: 'OTROS INGRESOS', importe: diff }]),
      fallback: true
    };
  }
  return { conceptos: [{ concepto: 'REMUNERACIÓN', importe: round2(target) }], fallback: true };
}

function findExtraValue(grid, maxRow, maxCol, regex, startRow, endRow) {
  for (let r = startRow; r <= endRow; r++) {
    for (let c = 1; c <= maxCol; c++) {
      const text = grid[r] && grid[r][c];
      if (!text || !regex.test(text)) continue;
      const below = valueBelow(grid, r, c, maxRow);
      if (below && !regex.test(below)) return below;
      const right = nextValueRight(grid, r, c, maxCol);
      if (right && !regex.test(right)) return right;
    }
  }
  return '';
}

async function parsePlanillaFile(filePath) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('El archivo no tiene hojas.');

  const { grid, allGrid, maxRow, maxCol } = buildGrid(ws);
  const warnings = [];

  // Buscar títulos y período
  let titleText = '';
  let periodText = '';
  let planillaText = '';
  let tituloBoleta = '';
  let headerContext = '';
  for (let r = 1; r <= Math.min(maxRow, 12); r++) {
    for (let c = 1; c <= maxCol; c++) {
      const text = grid[r] && grid[r][c];
      if (!text) continue;
      headerContext += ' ' + text;
      if (/PLANILLA/i.test(text) && /REMUNERACION|BOLETA|PLANILLA\s*N/i.test(text)) {
        if (PLANILLA_NUM_CELL.test(text)) planillaText = text;
        if (!titleText && /PLANILLA DE REMUNERACIONES|BOLETA DE PAGO/i.test(text)) titleText = text;
      }
      if (!tituloBoleta && /ASIGNACI[OÓ]N\s+[UÚ]NICA|25\s*A[ÑN]OS\s+DE\s+SERVICIO/i.test(text)) {
        const raw = String(text).replace(/\s+/g, ' ').trim();
        tituloBoleta = raw.replace(/^PLANILLA\b/i, 'BOLETA');
      }
      if (/MES\s+DE\s+|PERIODO/i.test(text) && /(ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SETIEMBRE|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)/i.test(text)) {
        periodText = text;
      }
    }
  }
  const payrollTheme = detectPayrollTheme(headerContext + ' ' + path.basename(String(filePath || '')));

  let numero = parsePlanillaNumber(planillaText) || parsePlanillaNumber(titleText);
  if (!numero) {
    const hit = findLabel(grid, maxRow, maxCol, PLANILLA_NUM_CELL);
    if (hit) numero = parsePlanillaNumber(hit.text);
  }
  if (!numero) {
    const hit = findLabel(grid, maxRow, maxCol, /PLANILLA/i);
    if (hit) numero = parsePlanillaNumber(hit.text);
  }

  let { mes, anio } = parsePeriodo(periodText);
  if (!mes) {
    const hit = findLabel(grid, maxRow, maxCol, /(ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SETIEMBRE|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)/i);
    if (hit) ({ mes, anio } = parsePeriodo(hit.text));
  }
  if (!anio) {
    const periodYearText = [periodText, planillaText, titleText, tituloBoleta].filter(Boolean).join(' ');
    const ym = periodYearText.match(/(20\d{2})/);
    if (ym) anio = Number(ym[1]);
  }
  if (!mes || !anio) {
    const fromPath = parsePeriodFromPath(filePath);
    if (!mes && fromPath.mes) {
      mes = fromPath.mes;
      warnings.push('No se detectó el mes en la planilla; se tomó del nombre del archivo o de la carpeta.');
    }
    if (!anio && fromPath.anio) anio = fromPath.anio;
  }
  if (!mes) {
    mes = new Date().getMonth() + 1;
    warnings.push('No se detectó el mes en la planilla; se usó el mes actual. Puedes cambiarlo en el editor.');
  }
  if (!anio) {
    anio = new Date().getFullYear();
    warnings.push('No se detectó el año en la planilla; se usó el año actual. Puedes cambiarlo en el editor.');
  }
  if (!numero) {
    numero = `${pad(1, 4)}-${anio}`;
    warnings.push('No se pudo detectar el N° de planilla. Se sugirió uno; puedes cambiarlo.');
  }

  const tipoGasto = findValueForLabel(grid, maxRow, maxCol, /TIPO DE GASTO/i);
  const regimenLaboral = findValueForLabel(grid, maxRow, maxCol, /R[EÉ]GIMEN LABORAL/i);
  const meta = findValueForLabel(grid, maxRow, maxCol, /META/i) || findValueForLabel(grid, maxRow, maxCol, /META PRESUPUESTAL/i);
  const rubro = findValueForLabel(grid, maxRow, maxCol, /RUBRO/i) || findValueForLabel(grid, maxRow, maxCol, /RUBRO DE FINANCIAMIENTO/i) || findValueForLabel(grid, maxRow, maxCol, /FUENTE/i);
  const unidadOrganica = findValueForLabel(grid, maxRow, maxCol, /UNIDAD ORG[AÁ]NICA/i);

  // Detectar columnas dinámicamente a partir del encabezado.
  let headerRow = -1;
  for (let r = 1; r <= Math.min(maxRow, 20); r++) {
    for (let c = 1; c <= maxCol; c++) {
      if (grid[r] && grid[r][c] && /APELLIDOS/i.test(grid[r][c])) { headerRow = r; break; }
    }
    if (headerRow > 0) break;
  }
  const subHeaderRow = (headerRow > 0 && headerRow + 1 <= maxRow) ? headerRow + 1 : headerRow;
  function findCol(regex) {
    const rows = [headerRow, subHeaderRow].filter(r => r > 0);
    for (const r of rows) {
      for (let c = 1; c <= maxCol; c++) {
        const text = grid[r] && grid[r][c];
        if (text && regex.test(text)) return c;
      }
    }
    return null;
  }
  function findColInRow(row, regex) {
    if (!(row > 0)) return null;
    for (let c = 1; c <= maxCol; c++) {
      const text = grid[row] && grid[row][c];
      if (text && regex.test(text)) return c;
    }
    return null;
  }
  const colNro = findCol(/Nº/i) || findCol(/^NRO\.?$/i) || findCol(/NRO/i) || 1;
  const colNombre = findCol(/APELLIDOS/i) || 2;
  const colCargo = findCol(/CARGO/i);
  const colPension = findCol(/PENSI/i) || findCol(/SISTEMA/i);
  const colDias = findCol(/^D[IÍ]AS$/i) || findCol(/D[IÍ]AS/i);
  const colRemuneracion = findCol(/REMUN/i);
  let colTotalIngresos = findCol(/^(?:TOTAL|TOT\.?)\s*(?:DE\s*)?(?:REMUN|ING)/i)
    || findCol(/^TOTAL\s*$/i)
    || findCol(/TOTAL[\s\S]*REMUN/i)
    || findCol(/TOTAL[\s\S]*INGRESO/i);
  const colTotalDescuento = findCol(/TOTAL.*DESCUENTO/i) || findCol(/TOTAL.*DESC/i);
  const colTotalAporte = findCol(/TOTAL.*APORTE/i);
  const colNeto = findCol(/NETO/i);
  const colMeta = findCol(/META/i);
  const colIngGroup = findCol(/INGRESO/i) || 10;
  const colDescGroup = findCol(/DESCUENTO/i) || 12;
  const colApoGroup = findCol(/APORTE/i) || 16;
  const colNetoGroup = findCol(/NETO/i) || 18;
  if (!colTotalIngresos) colTotalIngresos = colDescGroup > 1 ? colDescGroup - 1 : null;
  const descStart = colDescGroup;
  const descEnd = colApoGroup - 1;
  const apoStart = colApoGroup;
  const apoEnd = colNetoGroup - 1;

  // Inicio de las columnas de conceptos de ingreso: después de las columnas de
  // identificación / días / meta y desde el grupo "INGRESOS" si existe.
  const boundaryCols = [colNro, colNombre, colCargo, colPension, colDias, colMeta].filter(c => Number(c) > 0);
  let incomeStartCol = boundaryCols.length ? Math.max(...boundaryCols) + 1 : 1;
  const incomeGroupCol = findColInRow(headerRow, /^INGRESOS?$/i) || findColInRow(headerRow, /^REMUNERACIONES?$/i);
  if (incomeGroupCol && colTotalIngresos && incomeGroupCol < colTotalIngresos) {
    incomeStartCol = Math.max(incomeStartCol, incomeGroupCol);
  }
  if (colTotalIngresos && incomeStartCol >= colTotalIngresos) {
    incomeStartCol = Math.max(1, (colIngGroup && colIngGroup < colTotalIngresos) ? colIngGroup : colTotalIngresos - 1);
  }

  function cellNumber(row, col) {
    if (!col || !grid[row]) return NaN;
    let value = toNumber(grid[row][col], NaN);
    if (!Number.isFinite(value) && allGrid[row]) value = toNumber(allGrid[row][col], NaN);
    return value;
  }

  // Buscar filas de trabajadores (solo después del encabezado).
  const workerRows = [];
  for (let r = (headerRow > 0 ? headerRow + 1 : 1); r <= maxRow; r++) {
    if (rowLooksLikeWorker(grid, r)) workerRows.push(r);
  }

  const results = [];
  if (workerRows.length) {
    workerRows.forEach((r, idx) => {
      const next = idx + 1 < workerRows.length ? workerRows[idx + 1] : null;
      let end = next ? next - 1 : maxRow;
      let totalRow = null;
      // Cortar el bloque del trabajador antes de la fila de totales o del
      // resumen que suele venir debajo de las planillas de un solo trabajador.
      for (let rr = r + 1; rr <= end; rr++) {
        const textA = normalizeHeader(grid[rr] && grid[rr][1]);
        const textB = normalizeHeader(grid[rr] && grid[rr][colNombre]);
        const isTotal = textB.startsWith('TOTAL') || textA.startsWith('TOTAL') || textB === '.' || textA === '.';
        if (isTotal) { totalRow = rr; end = rr - 1; break; }
        const isSummary = textA === 'DESCUENTOS' || textA === 'APORTES' || textA === 'AFP' || textA === 'ONP' || textA === 'META'
          || textA.startsWith('ESPECIFICA DE GASTO') || textA.startsWith('NETO A PAGAR') || textA.startsWith('SUB TOTAL');
        if (isSummary) { end = rr - 1; break; }
      }

      const nombre = colNombre ? String(grid[r] && grid[r][colNombre] || '').trim() : '';
      const cargo = colCargo ? String(grid[r] && grid[r][colCargo] || '').trim() : '';
      const pension = colPension ? String(grid[r] && grid[r][colPension] || '').trim() : '';
      const dias = colDias ? (grid[r] && grid[r][colDias]) : '';

      const rawDesc = cellNumber(r, colTotalDescuento);
      let descValue = rawDesc;
      if (!Number.isFinite(descValue) && totalRow) descValue = cellNumber(totalRow, colTotalDescuento);
      const totalDescuentoRaw = Number.isFinite(descValue) ? descValue : 0;
      const totalDescuento = round2(totalDescuentoRaw);

      const rawAporte = cellNumber(r, colTotalAporte);
      let aporteValue = rawAporte;
      if (!Number.isFinite(aporteValue) && totalRow) aporteValue = cellNumber(totalRow, colTotalAporte);
      const totalAporte = Number.isFinite(aporteValue) ? round2(aporteValue) : 0;

      const rawNeto = cellNumber(r, colNeto);
      let netoValue = rawNeto;
      if (!Number.isFinite(netoValue) && totalRow) netoValue = cellNumber(totalRow, colNeto);

      const rawTotalCell = cellNumber(r, colTotalIngresos);
      let totalCell = rawTotalCell;
      if (!Number.isFinite(totalCell) && totalRow) totalCell = cellNumber(totalRow, colTotalIngresos);

      // Ingreso total real: neto + descuentos del trabajador (la celda de total
      // de la fila muchas veces omite aguinaldos/gratificaciones adicionales).
      let targetIngresos;
      if (Number.isFinite(netoValue)) targetIngresos = round2(netoValue + totalDescuentoRaw);
      else if (Number.isFinite(totalCell)) targetIngresos = round2(totalCell);

      const incomeCandidates = (colTotalIngresos && headerRow > 0)
        ? collectIncomeConcepts(grid, allGrid, headerRow, subHeaderRow, r, end, incomeStartCol, colTotalIngresos)
        : [];
      if (!Number.isFinite(targetIngresos)) {
        targetIngresos = round2(incomeCandidates.reduce((acc, item) => acc + item.importe, 0));
        if (!targetIngresos && Number.isFinite(totalCell)) targetIngresos = round2(totalCell);
      }
      const pickedIncome = pickIncomeConcepts(incomeCandidates, targetIngresos, payrollTheme);
      const ingresos = pickedIncome.conceptos;
      const totalIngresos = round2(targetIngresos);
      const neto = Number.isFinite(netoValue) ? round2(netoValue) : round2(totalIngresos - totalDescuento);
      if (totalIngresos === 0 && totalDescuento === 0 && totalAporte === 0) return;
      if (pickedIncome.fallback) {
        warnings.push(`No se pudo desglosar por completo los ingresos de ${nombre}; revisa los conceptos importados.`);
      }

      let dniRaw = findExtraValue(grid, maxRow, maxCol, /DNI/i, r, end) || '';
      // Si el valor viene pegado en la misma celda ("DNI Nº 42738954"), extraer los dígitos.
      const dniCell = (() => {
        for (let rr = r; rr <= end; rr++) {
          for (let cc = 1; cc <= maxCol; cc++) {
            const t = grid[rr] && grid[rr][cc];
            if (t && /DNI/i.test(t)) return t;
          }
        }
        return '';
      })();
      const dniMatch = String(dniCell).match(/DNI[^0-9]*(\d{6,})/i);
      if (dniMatch) dniRaw = dniMatch[1];
      const dni = cleanDni(dniRaw);
      let fechaRaw = findExtraValue(grid, maxRow, maxCol, /F\.?\s*INGRESO|FECHA DE INGRESO/i, r, end) || '';
      const fechaCell = (() => {
        for (let rr = r; rr <= end; rr++) {
          for (let cc = 1; cc <= maxCol; cc++) {
            const t = grid[rr] && grid[rr][cc];
            if (t && /F\.?\s*INGRESO|FECHA DE INGRESO/i.test(t)) return t;
          }
        }
        return '';
      })();
      const fechaMatch = String(fechaCell).match(/(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/);
      if (fechaMatch) fechaRaw = fechaMatch[1];
      const fechaIngreso = parseDateValue(fechaRaw);

      let descuentos = [];
      outerD: for (let lc = descStart; lc < descEnd; lc++) {
        for (let ac = lc + 1; ac <= descEnd; ac++) {
          const cand = collectConcepts(grid, allGrid, r, end, lc, ac);
          if (!cand.length) continue;
          const sum = round2(cand.reduce((a, b) => a + b.importe, 0));
          if (Math.abs(sum - totalDescuento) <= 0.06) { descuentos = cand; break outerD; }
        }
      }
      if (!descuentos.length && totalDescuento) descuentos = [{ concepto: 'DESCUENTOS', importe: totalDescuento }];
      let aportes = [];
      outerA: for (let lc = apoStart; lc < apoEnd; lc++) {
        for (let ac = lc + 1; ac <= apoEnd; ac++) {
          const cand = collectConcepts(grid, allGrid, r, end, lc, ac);
          if (!cand.length) continue;
          const sum = round2(cand.reduce((a, b) => a + b.importe, 0));
          if (Math.abs(sum - totalAporte) <= 0.06) { aportes = cand; break outerA; }
        }
      }
      if (!aportes.length && totalAporte) aportes = [{ concepto: 'APORTES', importe: totalAporte }];

      results.push({
        trabajador: {
          dni,
          nombres: nombre,
          fechaIngreso,
          regimenPensionario: pension,
          cussp: '',
          regimenLaboral: regimenLaboral || '',
          situacion: 'Activo',
          condicion: 'Domiciliado',
          cargo,
          jornadaLaboral: String(workingDays(mes, anio) * 8),
          condicionLaboral: '',
          unidadOrganica: unidadOrganica || '',
          activo: true
        },
        planillaWorker: {
          numeroBoleta: '',
          diasLaborados: dias === undefined || dias === null || dias === '' ? '' : dias,
          diasNoLaborados: '',
          periodoVacacional: '',
          diasSubsidiados: '',
          ingresos,
          descuentos,
          aportes,
          observaciones: ''
        },
        totales: { ingresos: totalIngresos, descuentos: totalDescuento, aportes: totalAporte, neto }
      });
    });
  }

  // Si no se detectaron filas, intentar el formato de una sola fila (ejemplo)
  if (!results.length) {
    const nombre = String(grid[12] && grid[12][2] || '').trim();
    if (nombre) {
      const cargo = colCargo ? String(grid[12] && grid[12][colCargo] || '').trim() : '';
      const pension = colPension ? String(grid[12] && grid[12][colPension] || '').trim() : '';
      const dias = colDias ? (grid[12] && grid[12][colDias]) : '';
      const remuneracion = colRemuneracion ? toNumber(grid[12] && grid[12][colRemuneracion], 0) : 0;
      const rawTotalIngresos = colTotalIngresos ? grid[12] && grid[12][colTotalIngresos] : undefined;
      const parsedTotalIngresos = toNumber(rawTotalIngresos, NaN);
      const totalIngresos = colTotalIngresos ? (Number.isFinite(parsedTotalIngresos) ? parsedTotalIngresos : remuneracion) : remuneracion;
      const totalDescuento = colTotalDescuento ? toNumber(grid[12] && grid[12][colTotalDescuento], 0) : 0;
      const totalAporte = colTotalAporte ? toNumber(grid[12] && grid[12][colTotalAporte], 0) : 0;
      const rawNeto = colNeto ? grid[12] && grid[12][colNeto] : undefined;
      const parsedNeto = toNumber(rawNeto, NaN);
      const neto = colNeto ? (Number.isFinite(parsedNeto) ? parsedNeto : (totalIngresos - totalDescuento)) : (totalIngresos - totalDescuento);
      const dni = cleanDni(grid[16] && grid[16][2] || '');
      const fechaIngreso = parseDateValue(grid[16] && grid[16][4] || '');
      let descuentos = [];
      for (const [lc, ac] of [[12,13],[14,15]]) {
        const cand = collectConcepts(grid, allGrid, 12, 16, lc, ac);
        const sum = cand.reduce((a,b)=>a+b.importe,0);
        if (cand.length && Math.abs(sum - totalDescuento) < 0.05) { descuentos = cand; break; }
      }
      if (!descuentos.length && totalDescuento) descuentos = [{ concepto: 'DESCUENTOS', importe: totalDescuento }];
      let aportes = [];
      for (const [lc, ac] of [[16,17],[19,20]]) {
        const cand = collectConcepts(grid, allGrid, 12, 16, lc, ac);
        const sum = cand.reduce((a,b)=>a+b.importe,0);
        if (cand.length && Math.abs(sum - totalAporte) < 0.05) { aportes = cand; break; }
      }
      if (!aportes.length && totalAporte) aportes = [{ concepto: 'APORTES', importe: totalAporte }];
      const ingresos = [{ concepto: 'REMUNERACIÓN', importe: totalIngresos }];
      results.push({
        trabajador: {
          dni, nombres: nombre, fechaIngreso, regimenPensionario: pension, cussp: '',
          regimenLaboral: regimenLaboral || '', situacion: 'Activo', condicion: 'Domiciliado',
          cargo, jornadaLaboral: String(workingDays(mes, anio) * 8), condicionLaboral: '', unidadOrganica: unidadOrganica || '', activo: true
        },
        planillaWorker: {
          numeroBoleta: '', diasLaborados: dias === undefined || dias === null || dias === '' ? '' : dias,
          diasNoLaborados: '', periodoVacacional: '', diasSubsidiados: '',
          ingresos, descuentos, aportes, observaciones: ''
        },
        totales: { ingresos: totalIngresos, descuentos: totalDescuento, aportes: totalAporte, neto }
      });
    }
  }

  // Validaciones de negocio.
  results.forEach(r => {
    const t = r.totales || {};
    if ((t.descuentos || 0) > (t.ingresos || 0) + 0.01) {
      warnings.push(`Los descuentos de ${r.trabajador.nombres} superan los ingresos.`);
    }
    const calcNeto = Math.round(((t.ingresos || 0) - (t.descuentos || 0)) * 100) / 100;
    if (Math.abs(calcNeto - (t.neto || 0)) > 0.05) {
      warnings.push(`El neto de ${r.trabajador.nombres} no coincide con ingresos - descuentos.`);
    }
    if (!r.trabajador.dni) {
      warnings.push(`No se detectó DNI para ${r.trabajador.nombres}.`);
    }
  });
  const dnis = results.map(r => r.trabajador.dni).filter(Boolean);
  const dup = dnis.filter((d, i) => dnis.indexOf(d) !== i);
  if (dup.length) warnings.push(`DNI duplicado en la planilla: ${dup.join(', ')}.`);

  if (!results.length) {
    throw new Error('No se encontraron trabajadores en la planilla. Verifica que el archivo tenga la tabla de trabajadores.');
  }

  const fechaEmision = new Date(anio, mes, 0);
  return {
    planilla: {
      numero,
      periodoMes: mes,
      periodoAnio: anio,
      tipoGasto: tipoGasto || '',
      regimenLaboral: regimenLaboral || '',
      meta: meta || '',
      rubro: rubro || '',
      unidadOrganica: unidadOrganica || '',
      fechaEmision: fechaEmision.toISOString().slice(0, 10),
      observaciones: '',
      tituloBoleta
    },
    trabajadores: results,
    warnings
  };
}

module.exports = { parsePlanillaFile };
