const ExcelJS = require('exceljs');
const {
  asText, toNumber, normalizeHeader, monthName, pad, daysInMonth, workingDays
} = require('../lib/util');

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SETIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];

function buildGrid(ws) {
  const maxRow = Math.max(ws.rowCount || 0, ws.actualRowCount || 0, 60);
  const maxCol = Math.max(ws.columnCount || 0, 25);
  const grid = [];
  for (let r = 1; r <= maxRow; r++) {
    const row = [];
    for (let c = 1; c <= maxCol; c++) {
      const cell = ws.getCell(r, c);
      // En un rango fusionado ExcelJS repite el valor en todas las celdas.
      // Solo se conserva la celda maestra para no duplicar trabajadores ni
      // confundir etiquetas con valores.
      const isSlave = cell.isMerged && cell.master && cell.master.address !== cell.address;
      row[c] = isSlave ? '' : asText(cell.value);
    }
    grid[r] = row;
  }
  return { grid, maxRow, maxCol };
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

function parsePlanillaNumber(text) {
  if (!text) return '';
  const m = String(text).match(/PLANILLA\s*N[°º]?\s*([0-9A-Za-zÁÉÍÓÚÑáéíóúñ\-\/]+)/i);
  if (m) return m[1].trim();
  const m2 = String(text).match(/([0-9]{2,5}\s*[-/]\s*20\d{2})/);
  return m2 ? m2[1].replace(/\s+/g, '') : '';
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

function collectConcepts(grid, startRow, endRow, labelCol, amountCol) {
  const items = [];
  for (let r = startRow; r <= endRow; r++) {
    const label = String(grid[r] && grid[r][labelCol] || '').trim();
    const amountRaw = grid[r] && grid[r][amountCol];
    if (!label) continue;
    const norm = normalizeHeader(label);
    if (norm.includes('TOTAL')) continue;
    if (norm.includes('DESCUENTOS AL TRABAJADOR')) continue;
    if (norm.includes('APORTE + P + C')) continue;
    if (norm.includes('APORTES DEL EMPLEADOR')) continue;
    if (norm === 'DESCUENTOS' || norm === 'APORTES') continue;
    const amount = toNumber(amountRaw, NaN);
    if (!Number.isFinite(amount)) continue;
    if (amount === 0) continue;
    items.push({ concepto: label, importe: amount });
  }
  return items;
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

  const { grid, maxRow, maxCol } = buildGrid(ws);
  const warnings = [];

  // Buscar títulos y período
  let titleText = '';
  let periodText = '';
  let planillaText = '';
  for (let r = 1; r <= Math.min(maxRow, 12); r++) {
    for (let c = 1; c <= maxCol; c++) {
      const text = grid[r] && grid[r][c];
      if (!text) continue;
      if (/PLANILLA/i.test(text) && /REMUNERACION|BOLETA|PLANILLA\s*N/i.test(text)) {
        if (/PLANILLA\s*N[°º]?\s*[0-9]/i.test(text)) planillaText = text;
        if (!titleText && /PLANILLA DE REMUNERACIONES|BOLETA DE PAGO/i.test(text)) titleText = text;
      }
      if (/MES\s+DE\s+|PERIODO/i.test(text) && /(ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SETIEMBRE|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)/i.test(text)) {
        periodText = text;
      }
    }
  }

  let numero = parsePlanillaNumber(planillaText) || parsePlanillaNumber(titleText);
  if (!numero) {
    const hit = findLabel(grid, maxRow, maxCol, /PLANILLA\s*N[°º]?\s*[0-9]/i);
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
  if (!mes) {
    throw new Error('No se pudo detectar el mes en la planilla. Indica el período manualmente.');
  }
  if (!anio) {
    const periodYearText = [periodText, planillaText, titleText].filter(Boolean).join(' ');
    const ym = periodYearText.match(/(20\d{2})/);
    if (ym) anio = Number(ym[1]);
  }
  if (!anio) {
    throw new Error('No se pudo detectar el año en la planilla. Indica el período manualmente.');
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
  for (let r = 1; r <= Math.min(maxRow, 15); r++) {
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
  const colNro = findCol(/Nº/i) || findCol(/^NRO\.?$/i) || findCol(/NRO/i) || 1;
  const colNombre = findCol(/APELLIDOS/i) || 2;
  const colCargo = findCol(/CARGO/i);
  const colPension = findCol(/PENSI/i) || findCol(/SISTEMA/i);
  const colDias = findCol(/^D[IÍ]AS$/i) || findCol(/D[IÍ]AS/i);
  const colRemuneracion = findCol(/REMUN/i);
  const colTotalIngresos = findCol(/TOTAL[\s\S]*REMUN/i) || findCol(/TOTAL[\s\S]*INGRESO/i);
  const colTotalDescuento = findCol(/TOTAL.*DESCUENTO/i);
  const colTotalAporte = findCol(/TOTAL.*APORTE/i);
  const colNeto = findCol(/NETO/i);
  const colMeta = findCol(/META/i);
  const colIngGroup = findCol(/INGRESO/i) || 10;
  const colDescGroup = findCol(/DESCUENTO/i) || 12;
  const colApoGroup = findCol(/APORTE/i) || 16;
  const colNetoGroup = findCol(/NETO/i) || 18;
  const descStart = colDescGroup;
  const descEnd = colApoGroup - 1;
  const apoStart = colApoGroup;
  const apoEnd = colNetoGroup - 1;

  // Buscar filas de trabajadores
  const workerRows = [];
  for (let r = 1; r <= maxRow; r++) {
    if (rowLooksLikeWorker(grid, r)) workerRows.push(r);
  }

  const results = [];
  if (workerRows.length) {
    workerRows.forEach((r, idx) => {
      const next = idx + 1 < workerRows.length ? workerRows[idx + 1] : null;
      let end = next ? next - 1 : maxRow;
      // Cortar en la fila TOTAL
      for (let rr = r + 1; rr <= end; rr++) {
        const b = String(grid[rr] && grid[rr][2] || '').trim();
        if (normalizeHeader(b).startsWith('TOTAL')) { end = rr - 1; break; }
      }
      const nombre = colNombre ? String(grid[r] && grid[r][colNombre] || '').trim() : '';
      const cargo = colCargo ? String(grid[r] && grid[r][colCargo] || '').trim() : '';
      const pension = colPension ? String(grid[r] && grid[r][colPension] || '').trim() : '';
      const dias = colDias ? (grid[r] && grid[r][colDias]) : '';
      const remuneracion = colRemuneracion ? toNumber(grid[r] && grid[r][colRemuneracion], 0) : 0;
      const rawTotalIngresos = colTotalIngresos ? grid[r] && grid[r][colTotalIngresos] : undefined;
      const parsedTotalIngresos = toNumber(rawTotalIngresos, NaN);
      const totalIngresos = colTotalIngresos ? (Number.isFinite(parsedTotalIngresos) ? parsedTotalIngresos : remuneracion) : remuneracion;
      const totalDescuento = colTotalDescuento ? toNumber(grid[r] && grid[r][colTotalDescuento], 0) : 0;
      const totalAporte = colTotalAporte ? toNumber(grid[r] && grid[r][colTotalAporte], 0) : 0;
      const rawNeto = colNeto ? grid[r] && grid[r][colNeto] : undefined;
      const parsedNeto = toNumber(rawNeto, NaN);
      const neto = colNeto ? (Number.isFinite(parsedNeto) ? parsedNeto : (totalIngresos - totalDescuento)) : (totalIngresos - totalDescuento);
      if (totalIngresos === 0 && totalDescuento === 0 && totalAporte === 0) return;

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
          const cand = collectConcepts(grid, r, end, lc, ac);
          if (!cand.length) continue;
          const sum = cand.reduce((a,b)=>a+b.importe,0);
          if (Math.abs(sum - totalDescuento) < 0.05) { descuentos = cand; break outerD; }
        }
      }
      if (!descuentos.length && totalDescuento) descuentos = [{ concepto: 'DESCUENTOS', importe: totalDescuento }];
      let aportes = [];
      outerA: for (let lc = apoStart; lc < apoEnd; lc++) {
        for (let ac = lc + 1; ac <= apoEnd; ac++) {
          const cand = collectConcepts(grid, r, end, lc, ac);
          if (!cand.length) continue;
          const sum = cand.reduce((a,b)=>a+b.importe,0);
          if (Math.abs(sum - totalAporte) < 0.05) { aportes = cand; break outerA; }
        }
      }
      if (!aportes.length && totalAporte) aportes = [{ concepto: 'APORTES', importe: totalAporte }];
      let ingresos = [];
      const otrosIngresos = collectConcepts(grid, r, end, 11, 12);
      const sumaOtros = otrosIngresos.reduce((a,b)=>a+b.importe,0);
      if (remuneracion > 0 && Math.abs((remuneracion + sumaOtros) - totalIngresos) < 0.05) {
        ingresos.push({ concepto: 'REMUNERACIÓN', importe: remuneracion });
        ingresos.push(...otrosIngresos);
      } else if (Math.abs(sumaOtros - totalIngresos) < 0.05 && otrosIngresos.length) {
        ingresos = otrosIngresos;
      } else {
        ingresos = [{ concepto: 'REMUNERACIÓN', importe: totalIngresos }];
      }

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
        const cand = collectConcepts(grid, 12, 16, lc, ac);
        const sum = cand.reduce((a,b)=>a+b.importe,0);
        if (cand.length && Math.abs(sum - totalDescuento) < 0.05) { descuentos = cand; break; }
      }
      if (!descuentos.length && totalDescuento) descuentos = [{ concepto: 'DESCUENTOS', importe: totalDescuento }];
      let aportes = [];
      for (const [lc, ac] of [[16,17],[19,20]]) {
        const cand = collectConcepts(grid, 12, 16, lc, ac);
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
      observaciones: ''
    },
    trabajadores: results,
    warnings
  };
}

module.exports = { parsePlanillaFile };
