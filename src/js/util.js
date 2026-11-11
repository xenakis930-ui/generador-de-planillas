/* Helpers de interfaz, formato y componentes reutilizables. */
window.Util = (() => {
  const MESES = [
    'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
    'JULIO', 'AGOSTO', 'SETIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'
  ];

  const ICONS = {
    home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    'file-text': '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/><line x1="8" y1="7" x2="16" y2="7"/><line x1="8" y1="11" x2="16" y2="11"/><line x1="8" y1="15" x2="12" y2="15"/>',
    settings: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    'chevron-left': '<polyline points="15 18 9 12 15 6"/>',
    'chevron-right': '<polyline points="9 18 15 12 9 6"/>',
    'chevron-down': '<polyline points="6 9 12 15 18 9"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    'alert-triangle': '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    'check-circle': '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    'x-circle': '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    briefcase: '<rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    'user-plus': '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="17" y1="11" x2="23" y2="11"/>',
    calculator: '<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="8" y2="10"/><line x1="12" y1="10" x2="12" y2="10"/><line x1="16" y1="10" x2="16" y2="10"/><line x1="8" y1="14" x2="8" y2="14"/><line x1="12" y1="14" x2="12" y2="14"/><line x1="16" y1="14" x2="16" y2="14"/>',
    spreadsheet: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/><line x1="12" y1="9" x2="12" y2="21"/>',
    'arrow-left': '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>'
  };

  function icon(name, extra = '') {
    const body = ICONS[name] || ICONS.info;
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra ? ' ' + extra : ''}>${body}</svg>`;
  }

  function esc(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toNumber(value, fallback = 0) {
    if (value === null || value === undefined || value === '') return fallback;
    if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
    let text = String(value).trim().replace(/S\/\s*/gi, '').replace(/\s/g, '');
    if (!text) return fallback;
    if (text.includes(',') && text.includes('.')) {
      if (text.lastIndexOf(',') > text.lastIndexOf('.')) {
        text = text.replace(/\./g, '').replace(/,/g, '.');
      } else {
        text = text.replace(/,/g, '');
      }
    } else if (text.includes(',')) {
      text = text.replace(/,/g, '.');
    }
    const n = Number(text);
    return Number.isFinite(n) ? n : fallback;
  }

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function pad(value, length = 4) {
    return String(value).padStart(length, '0');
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

  function formatPattern(n, anio, formato = '{n:4}-{anio}') {
    return String(formato || '{n:4}-{anio}')
      .replace(/\{n(?::(\d+))?\}/gi, (_, width) => pad(n, Number(width) || 4))
      .replace(/\{anio\}/gi, String(anio === null || anio === undefined ? '' : anio));
  }

  function parseNumericPart(text) {
    const m = String(text || '').match(/(\d+)/);
    return m ? Number(m[1]) : 0;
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

  function formatDateTime(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString('es-PE', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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

  function monthName(month) {
    return MESES[Number(month) - 1] || '';
  }

  function periodLabel(mes, anio) {
    const name = monthName(mes);
    return name ? `${name} - ${anio || ''}`.trim() : String(anio || '');
  }

  function monthOptions(selected) {
    return MESES.map((name, i) => `<option value="${i + 1}"${Number(selected) === i + 1 ? ' selected' : ''}>${name.charAt(0)}${name.slice(1).toLowerCase()}</option>`).join('');
  }

  function options(list, selected) {
    return list.map(item => {
      const value = typeof item === 'object' ? item.value : item;
      const label = typeof item === 'object' ? item.label : item;
      return `<option value="${esc(value)}"${String(selected) === String(value) ? ' selected' : ''}>${esc(label)}</option>`;
    }).join('');
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function sum(items, field = 'importe') {
    return round2((Array.isArray(items) ? items : []).reduce((acc, item) => acc + toNumber(item && item[field]), 0));
  }

  function debounce(fn, wait = 400) {
    let timer = null;
    const wrapped = (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), wait);
    };
    wrapped.cancel = () => clearTimeout(timer);
    wrapped.flush = (...args) => {
      clearTimeout(timer);
      fn(...args);
    };
    return wrapped;
  }

  function badge(text, kind = '') {
    return `<span class="badge ${kind ? 'badge-' + kind : ''}">${esc(text)}</span>`;
  }

  function toast(message, type = 'info', timeout = 4200) {
    const root = document.getElementById('toast-root');
    if (!root) return null;
    while (root.children.length >= 4) root.firstElementChild.remove();
    const ico = type === 'success' ? 'check-circle'
      : type === 'error' ? 'x-circle'
        : type === 'warn' ? 'alert-triangle' : 'info';
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.innerHTML = `<span class="t-ico">${icon(ico)}</span><div class="t-msg">${esc(message)}</div>`;
    root.appendChild(t);
    let removed = false;
    const close = () => {
      if (removed) return;
      removed = true;
      t.style.opacity = '0';
      t.style.transform = 'translateY(6px)';
      setTimeout(() => t.remove(), 220);
    };
    setTimeout(close, timeout);
    t.addEventListener('click', close);
    return { close };
  }

  function modal(opts = {}) {
    const root = document.getElementById('modal-root');
    if (!root) return null;

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.setAttribute('role', 'presentation');

    const sizeClass = opts.size === 'xl' ? 'modal-xl' : opts.size === 'lg' ? 'modal-lg' : '';
    const closable = opts.closable !== false;
    backdrop.innerHTML = `
      <div class="modal ${sizeClass}" role="dialog" aria-modal="true" aria-label="${esc(opts.title || 'Ventana')}">
        ${opts.title ? `<div class="modal-head">
          <div>
            <h3>${esc(opts.title)}</h3>
            ${opts.subtitle ? `<p>${esc(opts.subtitle)}</p>` : ''}
          </div>
          ${closable ? `<button type="button" class="modal-close" aria-label="Cerrar">&times;</button>` : ''}
        </div>` : ''}
        <div class="modal-body"></div>
        <div class="modal-foot"></div>
      </div>`;

    const modalEl = backdrop.querySelector('.modal');
    const bodyEl = backdrop.querySelector('.modal-body');
    const footEl = backdrop.querySelector('.modal-foot');
    if (opts.body instanceof Node) bodyEl.appendChild(opts.body);
    else bodyEl.innerHTML = opts.body || '';

    let closed = false;
    const onKey = (e) => {
      if (e.key === 'Escape' && closable) {
        e.preventDefault();
        close();
      }
    };
    function close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
      if (typeof opts.onClose === 'function') opts.onClose();
    }

    const actions = Array.isArray(opts.actions) ? opts.actions : [];
    if (actions.length) {
      actions.forEach(action => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `btn ${action.variant || 'btn-outline'}${action.left ? ' left' : ''}`;
        btn.innerHTML = `${action.icon ? icon(action.icon) : ''}<span>${esc(action.label || 'Aceptar')}</span>`;
        if (action.disabled) btn.disabled = true;
        btn.addEventListener('click', async () => {
          if (btn.disabled && !action.allowWhileDisabled) return;
          if (typeof action.onClick !== 'function') {
            close();
            return;
          }
          const originallyDisabled = btn.disabled;
          btn.disabled = true;
          try {
            const result = await action.onClick({ close, body: bodyEl, modal: modalEl, button: btn });
            if (result !== false && action.close !== false) close();
          } catch (err) {
            console.error(err);
            toast(err && err.message ? err.message : 'Ocurrió un error inesperado.', 'error');
          } finally {
            if (!closed) btn.disabled = originallyDisabled;
          }
        });
        if (action.left) {
          btn.classList.add('left');
          footEl.prepend(btn);
        } else {
          footEl.appendChild(btn);
        }
      });
      if (!footEl.children.length) footEl.style.display = 'none';
    } else {
      footEl.style.display = 'none';
    }

    if (closable) {
      const closeBtn = backdrop.querySelector('.modal-close');
      if (closeBtn) closeBtn.addEventListener('click', close);
      backdrop.addEventListener('mousedown', (e) => {
        if (e.target === backdrop && opts.closeOnBackdrop !== false) close();
      });
      document.addEventListener('keydown', onKey);
    }

    root.appendChild(backdrop);
    setTimeout(() => {
      const focusable = bodyEl.querySelector('input, select, textarea, button');
      if (focusable) focusable.focus();
    }, 50);

    return { close, root: backdrop, modal: modalEl, body: bodyEl, footer: footEl };
  }

  function confirmDialog(opts = {}) {
    return new Promise(resolve => {
      let settled = false;
      const settle = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      const m = modal({
        title: opts.title || 'Confirmar',
        subtitle: opts.subtitle || '',
        size: opts.size || '',
        body: opts.html || `<p class="modal-text">${esc(opts.message || '¿Deseas continuar?')}</p>`,
        closeOnBackdrop: false,
        onClose: () => settle(false),
        actions: [
          {
            label: opts.cancelLabel || 'Cancelar',
            variant: 'btn-ghost',
            onClick: ({ close }) => { settle(false); close(); }
          },
          {
            label: opts.confirmLabel || 'Aceptar',
            variant: opts.danger ? 'btn-danger' : 'btn-primary',
            onClick: ({ close }) => { settle(true); close(); }
          }
        ]
      });
      if (!m) settle(false);
    });
  }

  function blocking(text = 'Procesando…') {
    const root = document.getElementById('modal-root');
    if (!root) return { close() {} };
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `<div class="busy-card"><span class="spinner spinner-lg"></span><div>${esc(text)}</div></div>`;
    root.appendChild(backdrop);
    return {
      close() { backdrop.remove(); }
    };
  }

  function emptyState({ iconName = 'file-text', title = 'Sin información', text = '', actionLabel = '', actionId = '', actionIcon = 'plus' } = {}) {
    return `<div class="empty">
      <div class="empty-ico">${icon(iconName)}</div>
      <h3>${esc(title)}</h3>
      <p>${esc(text)}</p>
      ${actionLabel ? `<button type="button" class="btn btn-primary"${actionId ? ` id="${esc(actionId)}"` : ''}>${icon(actionIcon)}${esc(actionLabel)}</button>` : ''}
    </div>`;
  }

  function spinner(text = 'Cargando…') {
    return `<div class="loading-inline"><span class="spinner"></span><span>${esc(text)}</span></div>`;
  }

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error('No se pudo leer el archivo.'));
      reader.readAsDataURL(file);
    });
  }

  async function imageToDataUrl(file, maxWidth = 640, maxHeight = 640) {
    if (!file) throw new Error('No se seleccionó ninguna imagen.');
    if (!/^image\//i.test(file.type || '')) throw new Error('El archivo seleccionado no es una imagen.');
    if (file.size > 10 * 1024 * 1024) throw new Error('La imagen supera los 10 MB.');
    const raw = await fileToDataUrl(file);
    if (/svg\+xml/i.test(file.type)) return raw;
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo procesar la imagen.'));
      el.src = raw;
    });
    const ratio = Math.min(1, maxWidth / img.width, maxHeight / img.height);
    if (ratio === 1 && String(raw).length < 600000) return raw;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * ratio));
    canvas.height = Math.max(1, Math.round(img.height * ratio));
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  }

  function normalizeText(text) {
    return String(text || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[°º]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();
  }

  return {
    MESES,
    icon,
    esc,
    toNumber,
    round2,
    pad,
    formatMoney,
    formatMoneyOrDash,
    formatNumber,
    formatPattern,
    parseNumericPart,
    formatDate,
    formatDateTime,
    todayISO,
    monthName,
    periodLabel,
    monthOptions,
    options,
    uid,
    clone,
    sum,
    debounce,
    badge,
    toast,
    modal,
    confirm: confirmDialog,
    blocking,
    emptyState,
    spinner,
    fileToDataUrl,
    imageToDataUrl,
    normalizeText,
    workingDays
  };
})();
