const { formatMoneyOrDash, formatMoney, formatDate, toNumber } = require('../lib/util');

function esc(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sizeClass(text, thresholds = [34, 46, 60]) {
  const len = String(text || '').length;
  if (len > thresholds[2]) return ' shrink-3';
  if (len > thresholds[1]) return ' shrink-2';
  if (len > thresholds[0]) return ' shrink-1';
  return '';
}

function field(label, value, extraClass = '') {
  return `<div class="field${extraClass}">
    <span class="lbl">${esc(label)}</span><span class="colon">:</span>
    <span class="val${sizeClass(value)}">${esc(value)}</span>
  </div>`;
}

function conceptRows(items) {
  if (!items || !items.length) {
    return '<div class="row"><span class="concept">&nbsp;</span><span class="amount">S/ -</span></div>';
  }
  return items.map(item => `<div class="row">
    <span class="concept">${esc(item.concepto || '')}</span>
    <span class="amount">${esc(formatMoneyOrDash(item.importe))}</span>
  </div>`).join('');
}

function section(title, items, total, cls = '') {
  return `<div class="section ${cls}">
    <div class="section-title">${esc(title)}</div>
    <div class="rows">${conceptRows(items)}</div>
    <div class="total-row"><span class="total-label">TOTAL ${esc(title)}</span><span class="total-amount">${esc(formatMoneyOrDash(total))}</span></div>
  </div>`;
}

function renderBoleta(b) {
  const empresa = b.empresa || {};
  const trabajador = b.trabajador || {};
  const dias = b.dias || {};
  const emp = b.empleador || {};
  const totales = b.totales || {};
  const jornada = String(trabajador.jornadaLaboral || '').trim();
  const jornadaTexto = !jornada ? '-' : (/hora/i.test(jornada) ? jornada : `${jornada} HORAS`);
  const totalRows = (b.ingresos || []).length + (b.descuentos || []).length + (b.aportes || []).length;
  const dense = totalRows > 20 ? ' dense-2' : totalRows > 13 ? ' dense' : '';
  const logo = empresa.logo || b.logo || '';
  const titulo = b.titulo || 'BOLETA DE PAGO';
  const numero = b.numeroBoleta ? `N° ${b.numeroBoleta}` : '';
  // Si el N° de boleta coincide con el N° de planilla, se muestra una sola vez.
  const planilla = (b.planillaNumero && String(b.planillaNumero).trim() !== String(b.numeroBoleta || '').trim()) ? `PLANILLA N° ${b.planillaNumero}` : '';
  const subtitulo = [numero, planilla].filter(Boolean).join(' · ');
  const firmaImagen = b.firmaImagen || '';
  const firmaNombre = b.firmaNombre || '';
  const firmaCargo = b.firmaCargo || '';

  return `<div class="boleta${dense}">
    <div class="bhead">
      ${logo ? `<img class="logo" src="${esc(logo)}" alt="Logo">` : '<div class="logo logo-empty"></div>'}
      <div class="bhead-center">
        <div class="title">${esc(titulo)}</div>
        ${subtitulo ? `<div class="subtitle">${esc(subtitulo)}</div>` : ''}
        <div class="period">PERIODO: ${esc(b.periodo || '')}</div>
      </div>
      <div class="bhead-right"></div>
    </div>

    <div class="emp">
      ${field('RUC', empresa.ruc || '')}
      ${field('Rubro de Financiamiento', emp.rubro || '', ' field-rubro')}
      ${field('Empleador', empresa.nombre || '')}
      ${field('Meta Presupuestal', emp.meta || '')}
      ${field('Dirección', empresa.direccion || '')}
      ${field('Unidad Orgánica', emp.unidadOrganica || '')}
    </div>

    <div class="worker">
      <div class="worker-title">DATOS DEL TRABAJADOR</div>
      <div class="worker-grid">
        ${field('Documento de Identidad', trabajador.dni || '')}
        ${field('Régimen Laboral', trabajador.regimenLaboral || '')}
        ${field('Apellidos y Nombres', trabajador.nombres || '', ' field-name')}
        ${field('Situación', trabajador.situacion || '')}
        ${field('Fecha de Ingreso', formatDate(trabajador.fechaIngreso))}
        ${field('Condición', trabajador.condicion || '')}
        ${field('Régimen Pensionario', trabajador.regimenPensionario || '')}
        ${field('Cargo', trabajador.cargo || '')}
        ${field('CUSSP', trabajador.cussp || '-')}
        ${field('Jornada Laboral', jornadaTexto)}
        ${field('Condición Laboral', trabajador.condicionLaboral || '', ' field-wide')}
        <div class="field field-placeholder"></div>
      </div>
      <div class="days-grid">
        ${field('Días Laborados', dias.laborados === '' || dias.laborados === null || dias.laborados === undefined ? '-' : dias.laborados)}
        ${field('Días no Laborados', dias.noLaborados || '-')}
        ${field('Periodo Vacacional', dias.periodoVacacional || '-')}
        ${field('Días Subsidiados', dias.subsidiados || '-')}
      </div>
    </div>

    ${section('INGRESOS', b.ingresos, totales.ingresos, 'ingresos')}
    ${section('DESCUENTOS', b.descuentos, totales.descuentos, 'descuentos')}
    ${section('APORTES', b.aportes, totales.aportes, 'aportes')}

    <div class="neto-wrap">
      <div class="neto"><span class="neto-label">NETO A PAGAR</span><span class="neto-amount">${esc(formatMoneyOrDash(totales.neto))}</span></div>
    </div>

    <div class="firmas">
      <div class="firma">
        ${firmaImagen ? `<img class="firma-img" src="${esc(firmaImagen)}" alt="Firma">` : ''}
        <div class="firma-line"></div>
        <div class="firma-role">Firma del Empleador</div>
        ${firmaNombre ? `<div class="firma-name">${esc(firmaNombre)}</div>` : ''}
        ${firmaCargo ? `<div class="firma-cargo">${esc(firmaCargo)}</div>` : ''}
      </div>
      <div class="firma">
        <div class="firma-line"></div>
        <div class="firma-role">Firma del Trabajador</div>
      </div>
    </div>
  </div>`;
}

function renderPage(boletas, copies) {
  if (copies === 1) {
    return `<div class="page single">${renderBoleta(boletas[0])}</div>`;
  }
  return `<div class="page">${renderBoleta(boletas[0])}${renderBoleta(boletas[0])}</div>`;
}

function renderBoletasHTML(boletas, config = {}, options = {}) {
  const pdf = config.pdf || {};
  const copies = Number(pdf.copiasPorHoja) === 1 ? 1 : 2;
  const preview = !!options.preview;
  const pages = boletas.map(b => renderPage([b], copies)).join('\n');

  const previewCSS = preview ? `
  html { background: #e7ebf0; zoom: ${options.zoom || 0.58}; }
  body { padding: 8px 0; }
  .page { margin: 0 auto 12px; box-shadow: 0 6px 22px rgba(15, 42, 67, .20); }
  ` : '';

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Boletas de pago</title>
<style>
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: "Segoe UI", Arial, Helvetica, sans-serif; color: #000; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { width: 297mm; height: 210mm; padding: 5mm 6mm; display: flex; gap: 4mm; align-items: stretch; justify-content: space-between; page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .page.single { justify-content: center; }
  .page.single .boleta { width: 150mm; }
  .boleta { width: 140.5mm; height: 200mm; border: 1.3px solid #000; padding: 2.6mm 3mm 2.2mm; display: flex; flex-direction: column; font-size: 6.9pt; line-height: 1.18; overflow: hidden; }
  .bhead { display: flex; align-items: flex-start; height: 22mm; flex: none; }
  .logo { width: 18mm; height: 21mm; object-fit: contain; flex: none; }
  .logo-empty { border: .5px dashed #bbb; }
  .bhead-center { flex: 1; text-align: center; padding: 1.2mm 1mm 0; min-width: 0; }
  .bhead-right { width: 18mm; flex: none; }
  .title { font-size: 11.4pt; font-weight: 800; line-height: 1.1; letter-spacing: .1px; }
  .subtitle { font-size: 7.6pt; font-weight: 700; margin-top: 1.4mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .period { font-size: 7.2pt; margin-top: .8mm; }
  .emp { border-top: .7px solid #000; margin-top: .6mm; padding-top: 1.2mm; display: grid; grid-template-columns: .88fr 1.12fr; column-gap: 3.2mm; row-gap: .55mm; flex: none; }
  .field { display: flex; align-items: baseline; gap: .7mm; min-width: 0; }
  .lbl { font-weight: 700; white-space: nowrap; flex: none; }
  .colon { font-weight: 700; flex: none; }
  .val { flex: 1; min-width: 0; padding-bottom: .25mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .val.shrink-1 { font-size: 6.4pt; }
  .val.shrink-2 { font-size: 6.0pt; }
  .val.shrink-3 { font-size: 5.6pt; }
  .worker { flex: none; margin-top: 1.6mm; }
  .worker-title { background: #e4e4e4; border-top: .7px solid #000; border-bottom: .7px solid #000; text-align: center; font-weight: 700; height: 4.4mm; line-height: 4.2mm; font-size: 6.9pt; }
  .worker-grid { display: grid; grid-template-columns: 1.15fr .85fr; column-gap: 3.2mm; row-gap: .55mm; padding: 1.1mm .2mm .9mm; }
  .field-placeholder { visibility: hidden; }
  .field-wide .val { white-space: normal; line-height: 1.05; font-size: 6.0pt; }
  .field-name .val, .field-rubro .val { white-space: normal; line-height: 1.05; overflow: visible; }
  .days-grid { display: grid; grid-template-columns: 1fr 1fr; column-gap: 3.2mm; row-gap: .55mm; border-top: .6px solid #000; padding: 1mm .2mm .2mm; }
  .section { border-top: .8px solid #000; margin-top: 1.4mm; flex: none; }
  .section.ingresos { flex: none; display: flex; flex-direction: column; min-height: 26mm; }
  .section.ingresos .rows { flex: 1; }
  .section-title { background: #e4e4e4; font-weight: 700; padding: .55mm 1mm; font-size: 6.9pt; border-bottom: .5px solid #000; }
  .rows { padding: .7mm 1mm .2mm; display: flex; flex-direction: column; gap: .35mm; }
  .row { display: flex; justify-content: space-between; gap: 2mm; min-height: 3.1mm; align-items: baseline; }
  .concept { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .amount { width: 27mm; flex: none; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .total-row { display: flex; justify-content: flex-end; align-items: baseline; gap: 4mm; border-top: .6px solid #000; margin: .5mm 1mm 0; padding: .55mm 0 .1mm; font-weight: 700; }
  .total-label { text-align: right; }
  .total-amount { width: 27mm; flex: none; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .neto-wrap { display: flex; justify-content: flex-end; margin-top: 1.8mm; flex: none; }
  .neto { width: 50mm; border: 1.3px solid #000; display: flex; justify-content: space-between; align-items: center; padding: .9mm 1.4mm; font-weight: 800; }
  .neto-label { font-size: 6.9pt; }
  .neto-amount { font-size: 8.2pt; font-variant-numeric: tabular-nums; }
  .firmas { display: flex; align-items: flex-start; justify-content: space-around; margin-top: auto; padding-top: 4mm; flex: none; gap: 6mm; }
  .firma { width: 44mm; text-align: center; font-size: 6.4pt; position: relative; padding-top: 11mm; }
  .firma-line { border-top: .8px solid #000; margin-bottom: 1mm; }
  .firma-img { position: absolute; top: 0; left: 50%; transform: translateX(-50%); height: 11mm; max-width: 52mm; object-fit: contain; }
  .firma-role { font-size: 6.4pt; font-weight: 600; }
  .firma-name { font-size: 6.0pt; font-weight: 700; margin-top: .5mm; }
  .firma-cargo { font-size: 5.7pt; margin-top: .2mm; }
  .boleta.dense { font-size: 6.4pt; }
  .boleta.dense .row { min-height: 2.8mm; }
  .boleta.dense-2 { font-size: 5.9pt; }
  .boleta.dense-2 .row { min-height: 2.5mm; }
  .boleta.dense-2 .section { margin-top: 1mm; }
  ${previewCSS}
</style>
</head>
<body>${pages}</body>
</html>`;
}

module.exports = { renderBoletasHTML, renderBoleta, esc };
