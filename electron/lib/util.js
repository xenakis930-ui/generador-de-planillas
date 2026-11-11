const path = require('path');

const MESES = [
  'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SETIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'
];

function toNumber(value, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  let text = String(value).trim();
  // Quitar símbolos de moneda y separadores de miles
  text = text.replace(/S\/\s*/gi, '').replace(/\s/g, '');
  if (text.includes(',') && text.includes('.')) {
    text = text.replace(/,/g, '');
  } else if (text.includes(',')) {
    text = text.replace(/,/g, '.');
  }
  const n = Number(text);
  return Number.isFinite(n) ? n : fallback;
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function formatMoney(value) {
  const n = toNumber(value);
  return 'S/ ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatMoneyOrDash(value) {
  const n = toNumber(value);
  return n === 0 ? 'S/ -' : formatMoney(n);
}

function formatNumber(value, decimals = 2) {
  const n = toNumber(value);
  return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function pad(value, length = 4) {
  return String(value).padStart(length, '0');
}

function formatDate(value) {
  if (!value) return '';
  const s = String(value);
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (dmy) {
    const year = dmy[3].length === 2 ? '20' + dmy[3] : dmy[3];
    return `${dmy[1].padStart(2, '0')}/${dmy[2].padStart(2, '0')}/${year}`;
  }
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }
  return s;
}

function monthName(month) {
  const n = Number(month);
  return MESES[n - 1] || '';
}

function periodoTexto(mes, anio) {
  const name = monthName(mes);
  return name ? `${name} - ${anio}` : String(anio || '');
}

function daysInMonth(mes, anio) {
  return new Date(Number(anio), Number(mes), 0).getDate();
}

function formatBoletaNumber(n, anio, formato = '{n:4}-{anio}') {
  let out = String(formato || '{n:4}-{anio}');
  out = out.replace(/\{n(?::(\d+))?\}/gi, (_, width) => pad(n, Number(width) || 4));
  out = out.replace(/\{anio\}/gi, String(anio || ''));
  return out;
}

function parseNumericPart(text) {
  const m = String(text || '').match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

function safeFileName(text, fallback = 'archivo') {
  const cleaned = String(text || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 120);
  return cleaned || fallback;
}

function normalizeHeader(text) {
  return String(text || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[°º]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function deepMerge(base, extra) {
  if (Array.isArray(base)) return Array.isArray(extra) ? extra : base;
  if (base && typeof base === 'object') {
    const out = { ...base };
    if (extra && typeof extra === 'object' && !Array.isArray(extra)) {
      for (const key of Object.keys(extra)) {
        out[key] = key in base ? deepMerge(base[key], extra[key]) : extra[key];
      }
    }
    return out;
  }
  return extra === undefined ? base : extra;
}

function workingDays(mes, anio) {
  const y = Number(anio) || new Date().getFullYear();
  const m = Number(mes) || (new Date().getMonth() + 1);
  const last = new Date(y, m, 0).getDate();
  let days = 0;
  for (let d = 1; d <= last; d++) {
    const dow = new Date(y, m - 1, d).getDay();
    if (dow !== 0 && dow !== 6) days++;
  }
  return days;
}

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function asText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  if (typeof value === 'object') {
    if (value.text) return String(value.text);
    if (value.richText) return value.richText.map(r => r.text || '').join('');
    if (value.result !== undefined) return asText(value.result);
    if (value.formula !== undefined) return '';
    if (value.hyperlink !== undefined) return String(value.hyperlink);
  }
  return String(value);
}

module.exports = {
  MESES,
  toNumber,
  round2,
  formatMoney,
  formatMoneyOrDash,
  formatNumber,
  pad,
  formatDate,
  monthName,
  periodoTexto,
  daysInMonth,
  formatBoletaNumber,
  parseNumericPart,
  safeFileName,
  normalizeHeader,
  deepMerge,
  uid,
  clone,
  asText,
  workingDays,
  path
};
