/* Estado central de la aplicación y reglas de negocio. */
window.State = (() => {
  let data = null;
  let saveChain = Promise.resolve();
  let currentUser = null;

  function ensureItems(items) {
    if (!Array.isArray(items)) return [];
    return items
      .filter(item => item && typeof item === 'object')
      .map(item => ({
        concepto: String(item.concepto || ''),
        importe: Util.toNumber(item.importe)
      }));
  }

  function applyExcepcionesCondicion(t) {
    if (!t || !t.nombres) return;
    const norm = Util.normalizeText(t.nombres);
    const excepciones = (data.config && data.config.excepcionesCondicionLaboral) || [];
    excepciones.forEach(ex => {
      if (norm.includes(Util.normalizeText(ex.nombre || ''))) {
        t.condicionLaboral = ex.condicion || t.condicionLaboral;
      }
    });
  }

  function normalizeData() {
    if (!data || typeof data !== 'object') {
      data = { config: {}, trabajadores: [], planillas: [], boletasEmitidas: [] };
    }
    const firma = data.config && data.config.firma;
    if (firma && (firma.nombre === 'ABOG. LORENZO CABAÑA PONCE' || firma.nombre === 'ABOG. LORENZO CABANA PONCE')) {
      firma.nombre = '';
    }
    if (firma && (firma.cargo === '(e) Jefe de la Unidad Gestión y Recursos Humanos' || firma.cargo === '(e) Jefe de la Unidad Gestion y Recursos Humanos')) {
      firma.cargo = '';
    }
    data.trabajadores = Array.isArray(data.trabajadores) ? data.trabajadores : [];
    data.planillas = Array.isArray(data.planillas) ? data.planillas : [];
    data.boletasEmitidas = Array.isArray(data.boletasEmitidas) ? data.boletasEmitidas : [];
    data.usuarios = Array.isArray(data.usuarios) ? data.usuarios : [];
    data.auditoria = Array.isArray(data.auditoria) ? data.auditoria : [];

    data.trabajadores.forEach(t => {
      if (!t.id) t.id = Util.uid('trab');
      t.dni = String(t.dni || '').trim();
      t.nombres = String(t.nombres || '').trim();
      t.activo = t.activo !== false;
      const norm = Util.normalizeText(t.nombres || '');
      const excepciones = (data.config && data.config.excepcionesCondicionLaboral) || [];
      excepciones.forEach(ex => {
        if (norm.includes(Util.normalizeText(ex.nombre || ''))) {
          t.condicionLaboral = ex.condicion || t.condicionLaboral;
        }
      });
    });

    data.planillas.forEach(p => {
      if (!p.id) p.id = Util.uid('plan');
      p.numero = String(p.numero || '').trim();
      p.tituloBoleta = String(p.tituloBoleta || '').trim();
      p.periodoMes = Number(p.periodoMes) || (new Date().getMonth() + 1);
      p.periodoAnio = Number(p.periodoAnio) || new Date().getFullYear();
      p.trabajadores = Array.isArray(p.trabajadores) ? p.trabajadores : [];
      p.trabajadores.forEach(entry => {
        if (!entry.id) entry.id = Util.uid('item');
        entry.trabajadorId = String(entry.trabajadorId || '');
        entry.numeroBoleta = String(entry.numeroBoleta || '');
        entry.fechaPagoAFP = String(entry.fechaPagoAFP || '');
        entry.fechaPagoEssalud = String(entry.fechaPagoEssalud || '');
        entry.fechaPagoOnp = String(entry.fechaPagoOnp || '');
        entry.fechaPagoRenta = String(entry.fechaPagoRenta || '');
        entry.ingresos = ensureItems(entry.ingresos);
        entry.descuentos = ensureItems(entry.descuentos);
        entry.aportes = ensureItems(entry.aportes);
      });
    });

    data.boletasEmitidas.forEach(b => {
      if (!b.id) b.id = Util.uid('emit');
      b.neto = Util.toNumber(b.neto);
    });
  }

  async function load() {
    data = await window.api.loadData();
    normalizeData();
    // Si ya existen usuarios, aún no hay sesión iniciada y el proceso principal
    // rechaza el guardado ("No autorizado"). En ese caso se guarda al iniciar sesión.
    const hasUsers = Array.isArray(data.usuarios) && data.usuarios.length > 0;
    if (!hasUsers) {
      try { await save(); } catch {}
    }
    return data;
  }

  function setData(next) {
    data = next;
    normalizeData();
  }

  function get() {
    return data;
  }

  function config() {
    return data.config || {};
  }

  function save() {
    if (!data) return Promise.resolve(null);
    const snapshot = JSON.parse(JSON.stringify(data));
    saveChain = saveChain.catch(() => {}).then(async () => {
      const saved = await window.api.saveData(snapshot);
      if (data && saved && saved.meta) data.meta = saved.meta;
      return saved;
    });
    return saveChain;
  }

  function uid(prefix) {
    return Util.uid(prefix);
  }

  function trabajadores(options = {}) {
    let list = data.trabajadores.slice();
    if (options.activeOnly) list = list.filter(t => t.activo !== false);
    if (options.search) {
      const q = Util.normalizeText(options.search);
      list = list.filter(t => Util.normalizeText(`${t.nombres} ${t.dni} ${t.cargo}`).includes(q));
    }
    return list.sort((a, b) => String(a.nombres || '').localeCompare(String(b.nombres || ''), 'es'));
  }

  function trabajador(id) {
    return data.trabajadores.find(t => t.id === id) || null;
  }

  function findTrabajador({ dni, nombres } = {}) {
    const cleanDni = String(dni || '').replace(/\D/g, '');
    const normName = Util.normalizeText(nombres || '');
    // La identidad se resuelve por DNI. El nombre solo confirma la coincidencia;
    // nunca se utiliza como identificador alternativo.
    if (!cleanDni) return null;
    // No lanzar error por DNI inválido.
    const byDni = data.trabajadores.find(t => String(t.dni || '').replace(/\D/g, '') === cleanDni);
    if (!byDni) return null;
    if (normName && Util.normalizeText(byDni.nombres) !== normName) {
      // No bloquear la importación; usar el registro existente.
      console.warn('DNI ' + cleanDni + ' registrado con nombre diferente: ' + byDni.nombres);
    }
    return byDni;
  }

  function addTrabajador(payload = {}) {
    const dni = String(payload.dni || '').replace(/\D/g, '');
    // No lanzar error por DNI inválido; permitir importar y corregir después.
    const t = {
      id: Util.uid('trab'),
      dni: dni,
      nombres: String(payload.nombres || '').trim(),
      fechaIngreso: payload.fechaIngreso || '',
      regimenPensionario: String(payload.regimenPensionario || '').trim(),
      cussp: String(payload.cussp || '').trim(),
      regimenLaboral: String(payload.regimenLaboral || '').trim(),
      situacion: String(payload.situacion || 'Activo').trim(),
      condicion: String(payload.condicion || 'Domiciliado').trim(),
      cargo: String(payload.cargo || '').trim(),
      jornadaLaboral: String(payload.jornadaLaboral || (Util.workingDays(new Date().getMonth() + 1, new Date().getFullYear()) * 8)).trim(),
      condicionLaboral: String(payload.condicionLaboral || '').trim(),
      unidadOrganica: String(payload.unidadOrganica || '').trim(),
      activo: payload.activo !== false,
      creadoEn: new Date().toISOString()
    };
    data.trabajadores.push(t);
    applyExcepcionesCondicion(t);
    return t;
  }

  function updateTrabajador(id, payload = {}) {
    const t = trabajador(id);
    if (!t) throw new Error('El trabajador ya no existe.');
    const fields = [
      'dni', 'nombres', 'fechaIngreso', 'regimenPensionario', 'cussp',
      'regimenLaboral', 'situacion', 'condicion', 'cargo', 'jornadaLaboral',
      'condicionLaboral', 'unidadOrganica'
    ];
    fields.forEach(key => {
      if (key in payload) t[key] = String(payload[key] === null || payload[key] === undefined ? '' : payload[key]).trim();
    });
    if ('activo' in payload) t.activo = !!payload.activo;
    t.actualizadoEn = new Date().toISOString();
    return t;
  }

  function upsertTrabajador(payload = {}, options = {}) {
    const existing = findTrabajador(payload);
    if (!existing) {
      return { trabajador: addTrabajador(payload), created: true };
    }
    if (options.preserveExisting) return { trabajador: existing, created: false, unchanged: true };
    const fields = [
      'dni', 'nombres', 'fechaIngreso', 'regimenPensionario', 'cussp',
      'regimenLaboral', 'situacion', 'condicion', 'cargo', 'jornadaLaboral',
      'condicionLaboral', 'unidadOrganica'
    ];
    fields.forEach(key => {
      const incoming = payload[key];
      if (incoming === null || incoming === undefined || String(incoming).trim() === '') return;
      if (options.overwrite || existing[key] === undefined || existing[key] === null || String(existing[key]).trim() === '') {
        existing[key] = String(incoming).trim();
      }
    });
    if (options.overwrite && 'activo' in payload) existing.activo = payload.activo !== false;
    applyExcepcionesCondicion(existing);
    return { trabajador: existing, created: false };
  }

  function removeTrabajador(id) {
    const t = trabajador(id);
    if (!t) return;
    // Baja lógica para proteger referencias históricas.
    t.activo = false;
    t.actualizadoEn = new Date().toISOString();
  }

  function workerPlanillaCount(id) {
    return data.planillas.filter(p => p.trabajadores.some(e => e.trabajadorId === id)).length;
  }

  function usuarios(options = {}) {
    let list = (data.usuarios || []).slice();
    if (options.activeOnly) list = list.filter(u => u.activo !== false);
    if (options.role) list = list.filter(u => u.role === options.role);
    return list;
  }

  function usuario(id) {
    return (data.usuarios || []).find(u => u.id === id) || null;
  }

  function findUsuario(username) {
    const clean = String(username || '').trim().toLowerCase();
    if (!clean) return null;
    return (data.usuarios || []).find(u => String(u.username || '').trim().toLowerCase() === clean) || null;
  }

  function addUsuario(payload = {}) {
    const u = {
      id: Util.uid('user'),
      username: String(payload.username || '').trim(),
      passwordHash: String(payload.passwordHash || ''),
      salt: String(payload.salt || ''),
      role: payload.role === 'worker' ? 'worker' : 'admin',
      trabajadorId: payload.trabajadorId || '',
      activo: payload.activo !== false,
      creadoEn: new Date().toISOString()
    };
    data.usuarios.push(u);
    return u;
  }

  function updateUsuario(id, payload = {}) {
    const u = usuario(id);
    if (!u) throw new Error('El usuario ya no existe.');
    if ('username' in payload) u.username = String(payload.username || '').trim();
    if ('passwordHash' in payload && payload.passwordHash) u.passwordHash = String(payload.passwordHash);
    if ('role' in payload) u.role = payload.role === 'worker' ? 'worker' : 'admin';
    if ('trabajadorId' in payload) u.trabajadorId = payload.trabajadorId || '';
    if ('activo' in payload) u.activo = !!payload.activo;
    u.actualizadoEn = new Date().toISOString();
    return u;
  }

  function removeUsuario(id) {
    const i = (data.usuarios || []).findIndex(u => u.id === id);
    if (i !== -1) data.usuarios.splice(i, 1);
  }

  function currentUserFn() { return currentUser; }
  function setCurrentUserFn(user) { currentUser = user || null; }

  function audit(accion, detalle = '', usuario = null) {
    const entry = {
      id: Util.uid('audit'),
      fecha: new Date().toISOString(),
      usuario: usuario ? (usuario.username || usuario) : (currentUser ? currentUser.username : 'sistema'),
      rol: usuario ? (usuario.role || '') : (currentUser ? currentUser.role : ''),
      accion: String(accion || ''),
      detalle: String(detalle || '')
    };
    data.auditoria = data.auditoria || [];
    data.auditoria.unshift(entry);
    if (data.auditoria.length > 500) data.auditoria.length = 500;
    return entry;
  }

  function sortedPlanillas() {
    return data.planillas.slice().sort((a, b) => {
      const pa = (Number(a.periodoAnio) || 0) * 100 + (Number(a.periodoMes) || 0);
      const pb = (Number(b.periodoAnio) || 0) * 100 + (Number(b.periodoMes) || 0);
      if (pb !== pa) return pb - pa;
      return String(b.creadoEn || b.actualizadoEn || '').localeCompare(String(a.creadoEn || a.actualizadoEn || ''));
    });
  }

  function planilla(id) {
    return data.planillas.find(p => p.id === id) || null;
  }

  function suggestPlanillaNumber(mes, anio) {
    const cfg = config();
    const formato = (cfg.numeracion && cfg.numeracion.formatoPlanilla) || '{n:4}-{anio}';
    const useYear = /\{anio\}/i.test(formato);
    const targetYear = Number(anio) || new Date().getFullYear();
    let max = 0;
    data.planillas.forEach(p => {
      if (useYear && Number(p.periodoAnio) !== targetYear) return;
      max = Math.max(max, Util.parseNumericPart(p.numero));
    });
    return Util.formatPattern(max + 1, targetYear, formato);
  }

  function createPlanilla(partial = {}) {
    const cfg = config();
    const defaults = cfg.planillaDefaults || {};
    const now = new Date();
    const mes = Number(partial.periodoMes) || (now.getMonth() + 1);
    const anio = Number(partial.periodoAnio) || now.getFullYear();
    return {
      id: Util.uid('plan'),
      numero: String(partial.numero || suggestPlanillaNumber(mes, anio)).trim(),
      tituloBoleta: String(partial.tituloBoleta || '').trim(),
      periodoMes: mes,
      periodoAnio: anio,
      fechaEmision: partial.fechaEmision || Util.todayISO(),
      tipoGasto: String(partial.tipoGasto || defaults.tipoGasto || '').trim(),
      regimenLaboral: String(partial.regimenLaboral || defaults.regimenLaboral || '').trim(),
      meta: String(partial.meta || defaults.meta || '').trim(),
      rubro: String(partial.rubro || defaults.rubro || '').trim(),
      unidadOrganica: String(partial.unidadOrganica || defaults.unidadOrganica || '').trim(),
      observaciones: String(partial.observaciones || ''),
      trabajadores: Array.isArray(partial.trabajadores) ? partial.trabajadores : [],
      creadoEn: new Date().toISOString(),
      actualizadoEn: new Date().toISOString()
    };
  }

  function addPlanilla(planillaObj) {
    data.planillas.push(planillaObj);
    return planillaObj;
  }

  function removePlanilla(id) {
    const i = data.planillas.findIndex(p => p.id === id);
    if (i !== -1) data.planillas.splice(i, 1);
  }

  function planillaNumberExists(numero, excludeId) {
    const clean = String(numero || '').trim().toLowerCase();
    if (!clean) return false;
    return data.planillas.some(p => p.id !== excludeId && String(p.numero || '').trim().toLowerCase() === clean);
  }

  function lastEntryForWorker(trabajadorId, excludePlanillaId) {
    const list = sortedPlanillas();
    for (const p of list) {
      if (p.id === excludePlanillaId) continue;
      const entry = p.trabajadores.find(e => e.trabajadorId === trabajadorId);
      if (entry) return { entry, planilla: p };
    }
    return null;
  }

  function createEntry(trabajadorId, numeroBoleta, source) {
    const base = {
      id: Util.uid('item'),
      trabajadorId,
      numeroBoleta: String(numeroBoleta || ''),
      diasLaborados: 30,
      diasNoLaborados: '',
      periodoVacacional: '',
      diasSubsidiados: '',
      ingresos: [{ concepto: 'REMUNERACIÓN', importe: 0 }],
      descuentos: [],
      aportes: [],
      observaciones: ''
    };
    if (source) {
      base.diasLaborados = source.diasLaborados !== undefined && source.diasLaborados !== null ? source.diasLaborados : '';
      base.diasNoLaborados = source.diasNoLaborados !== undefined && source.diasNoLaborados !== null ? source.diasNoLaborados : '';
      base.periodoVacacional = source.periodoVacacional || '';
      base.diasSubsidiados = source.diasSubsidiados !== undefined && source.diasSubsidiados !== null ? source.diasSubsidiados : '';
      base.ingresos = Util.clone(source.ingresos || []);
      base.descuentos = Util.clone(source.descuentos || []);
      base.aportes = Util.clone(source.aportes || []);
      base.observaciones = source.observaciones || '';
      if (!base.ingresos.length) base.ingresos = [{ concepto: 'REMUNERACIÓN', importe: 0 }];
    }
    return base;
  }

  function nextBoletaNumbers(count, anio) {
    const cfg = config();
    const formato = (cfg.numeracion && cfg.numeracion.formatoBoleta) || '{n:4}-{anio}';
    const useYear = /\{anio\}/i.test(formato);
    const targetYear = anio === null || anio === undefined || anio === '' ? '' : String(anio);
    let max = Math.max(0, Number(cfg.numeracion && cfg.numeracion.siguienteBoleta) - 1 || 0);

    const consider = (numero) => {
      if (!numero) return;
      if (useYear && targetYear && !String(numero).includes(targetYear)) return;
      const n = Util.parseNumericPart(numero);
      if (n > max) max = n;
    };
    data.planillas.forEach(p => p.trabajadores.forEach(e => consider(e.numeroBoleta)));
    data.boletasEmitidas.forEach(b => consider(b.numeroBoleta));

    const numbers = [];
    for (let i = 0; i < Number(count); i++) {
      numbers.push(Util.formatPattern(max + 1 + i, targetYear, formato));
    }
    if (cfg.numeracion) {
      cfg.numeracion.siguienteBoleta = max + Number(count) + 1;
    }
    return numbers;
  }

  function calcEntry(entry) {
    const ingresos = Util.sum(entry.ingresos);
    const descuentos = Util.sum(entry.descuentos);
    const aportes = Util.sum(entry.aportes);
    return {
      ingresos,
      descuentos,
      aportes,
      neto: Util.round2(ingresos - descuentos)
    };
  }

  function calcPlanilla(planillaObj) {
    const result = { count: 0, ingresos: 0, descuentos: 0, aportes: 0, neto: 0 };
    if (!planillaObj) return result;
    planillaObj.trabajadores.forEach(entry => {
      const t = calcEntry(entry);
      result.count++;
      result.ingresos += t.ingresos;
      result.descuentos += t.descuentos;
      result.aportes += t.aportes;
      result.neto += t.neto;
    });
    result.ingresos = Util.round2(result.ingresos);
    result.descuentos = Util.round2(result.descuentos);
    result.aportes = Util.round2(result.aportes);
    result.neto = Util.round2(result.neto);
    return result;
  }

  function cleanConceptItems(items) {
    return (items || [])
      .filter(item => item && (String(item.concepto || '').trim() !== '' || Util.toNumber(item.importe) !== 0))
      .map(item => ({
        concepto: String(item.concepto || '').trim(),
        importe: Util.toNumber(item.importe)
      }));
  }

  function buildBoleta(planillaObj, entry) {
    const cfg = config();
    const t = trabajador(entry.trabajadorId) || {};
    const defaults = cfg.planillaDefaults || {};
    const empresa = cfg.empresa || {};
    const totales = calcEntry(entry);
    const ingresos = cleanConceptItems(entry.ingresos);
    const mostrarNumero = !cfg.pdf || cfg.pdf.mostrarNumeroBoleta !== false;
    return {
      empresa: {
        nombre: empresa.nombre || '',
        ruc: empresa.ruc || '',
        direccion: empresa.direccion || '',
        logo: empresa.logo || ''
      },
      empleador: {
        rubro: planillaObj.rubro || defaults.rubro || '',
        meta: planillaObj.meta || defaults.meta || '',
        unidadOrganica: planillaObj.unidadOrganica || t.unidadOrganica || defaults.unidadOrganica || ''
      },
      trabajador: {
        dni: t.dni || '',
        nombres: t.nombres || '',
        fechaIngreso: t.fechaIngreso || '',
        regimenPensionario: t.regimenPensionario || '',
        cussp: t.cussp || '',
        regimenLaboral: planillaObj.regimenLaboral || t.regimenLaboral || '',
        situacion: t.situacion || '',
        condicion: t.condicion || '',
        cargo: t.cargo || '',
        jornadaLaboral: t.jornadaLaboral || '',
        condicionLaboral: t.condicionLaboral || '',
        unidadOrganica: t.unidadOrganica || ''
      },
      periodo: Util.periodLabel(planillaObj.periodoMes, planillaObj.periodoAnio),
      numeroBoleta: mostrarNumero ? String(entry.numeroBoleta || '') : '',
      planillaNumero: planillaObj.numero || '',
      titulo: String(planillaObj.tituloBoleta || '').trim() || (cfg.pdf && cfg.pdf.titulo) || 'BOLETA DE PAGO',
      dias: {
        laborados: entry.diasLaborados,
        noLaborados: entry.diasNoLaborados,
        periodoVacacional: entry.periodoVacacional,
        subsidiados: entry.diasSubsidiados
      },
      ingresos,
      descuentos: cleanConceptItems(entry.descuentos),
      aportes: cleanConceptItems(entry.aportes),
      totales,
      remuneracion: ingresos.length ? ingresos[0].importe : 0,
      firmaImagen: (cfg.firma && cfg.firma.imagen) || '',
      firmaNombre: (cfg.firma && cfg.firma.nombre) || '',
      firmaCargo: (cfg.firma && cfg.firma.cargo) || ''
    };
  }

  function buildBoletas(planillaObj) {
    return planillaObj.trabajadores.map(entry => buildBoleta(planillaObj, entry));
  }

  function numberConflicts(planillaObj) {
    if (!planillaObj) return [];
    const current = new Map();
    planillaObj.trabajadores.forEach(entry => {
      const numero = String(entry.numeroBoleta || '').trim();
      if (!numero) return;
      current.set(numero, (current.get(numero) || 0) + 1);
    });

    const conflicts = [];
    current.forEach((count, numero) => {
      // El N° de boleta puede coincidir con el N° de planilla para todos los trabajadores
      // de una misma planilla, por lo que ese caso no se considera conflicto.
      if (count > 1 && String(numero).trim() !== String(planillaObj.numero || '').trim()) {
        conflicts.push({ numero, motivo: `está repetido ${count} veces en esta planilla` });
      }
    });

    const others = new Map();
    data.planillas.forEach(p => {
      if (p.id === planillaObj.id) return;
      p.trabajadores.forEach(entry => {
        const numero = String(entry.numeroBoleta || '').trim();
        if (numero && current.has(numero) && !others.has(numero)) {
          others.set(numero, p.numero || 'otra planilla');
        }
      });
    });
    others.forEach((numeroPlanilla, numero) => {
      conflicts.push({ numero, motivo: `también está asignado en la planilla ${numeroPlanilla}` });
    });
    return conflicts;
  }

  function missingNumbers(planillaObj) {
    if (!planillaObj) return [];
    return planillaObj.trabajadores.filter(entry => !String(entry.numeroBoleta || '').trim());
  }

  function missingWorkers(planillaObj) {
    if (!planillaObj) return [];
    return planillaObj.trabajadores.filter(entry => {
      const t = trabajador(entry.trabajadorId);
      return !t || !String(t.nombres || '').trim();
    });
  }

  async function recordEmission(planillaObj, boletas, result) {
    const now = new Date().toISOString();
    const files = (result && Array.isArray(result.files)) ? result.files : [];
    const records = boletas.map((b, i) => ({
      id: Util.uid('emit'),
      generadoEn: now,
      planillaId: planillaObj.id,
      planillaNumero: planillaObj.numero || '',
      periodo: b.periodo || '',
      numeroBoleta: b.numeroBoleta || '',
      dni: (b.trabajador && b.trabajador.dni) || '',
      nombres: (b.trabajador && b.trabajador.nombres) || '',
      neto: b.totales ? b.totales.neto : 0,
      filePath: files.length === 1 ? files[0] : (files[i] || '')
    }));
    data.boletasEmitidas.unshift(...records);
    await save();
    return records;
  }

  return {
    load,
    setData,
    get,
    config,
    save,
    uid,
    trabajadores,
    trabajador,
    findTrabajador,
    addTrabajador,
    updateTrabajador,
    upsertTrabajador,
    removeTrabajador,
    workerPlanillaCount,
    sortedPlanillas,
    planilla,
    suggestPlanillaNumber,
    createPlanilla,
    addPlanilla,
    removePlanilla,
    planillaNumberExists,
    lastEntryForWorker,
    createEntry,
    nextBoletaNumbers,
    calcEntry,
    calcPlanilla,
    buildBoleta,
    buildBoletas,
    numberConflicts,
    missingNumbers,
    missingWorkers,
    recordEmission,
    usuarios,
    usuario,
    findUsuario,
    addUsuario,
    updateUsuario,
    removeUsuario,
    audit,
    currentUser: currentUserFn,
    setCurrentUser: setCurrentUserFn
  };
})();
