const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const { deepMerge, uid } = require('./lib/util');

function getDataDir() {
  return app.getPath('userData');
}

function getDataFile() {
  return path.join(getDataDir(), 'data.json');
}

function getBackupFile() {
  return path.join(getDataDir(), 'data.backup.json');
}

function getBackupsDir() {
  const dir = path.join(getDataDir(), 'backups');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function readAssetDataUrl(relativePath, mime) {
  try {
    const file = path.join(app.getAppPath(), relativePath);
    const data = fs.readFileSync(file);
    return `data:${mime};base64,${data.toString('base64')}`;
  } catch {
    return '';
  }
}

function defaultData() {
  return {
    version: 1,
    config: {
      excepcionesCondicionLaboral: [
        { nombre: 'MILAGROS SUCSO', condicion: 'Servidor público permanente' },
        { nombre: 'ISIDORA CASTILLO', condicion: 'Servidor público permanente' },
        { nombre: 'TERESA CHAMBILLA', condicion: 'Servidor público permanente' },
        { nombre: 'VERONICA PAMPA', condicion: 'Respuesta judicial con sentencia definitiva' }
      ],
      empresa: {
        nombre: 'MUNICIPALIDAD DISTRITAL DE PACHÍA',
        ruc: '20142438365',
        direccion: 'Calle Arias Araguez S/N Tacna - Pachía',
        logo: readAssetDataUrl(path.join('assets', 'logo.png'), 'image/png')
      },
      firma: {
        nombre: '',
        cargo: '',
        imagen: ''
      },
      numeracion: {
        formatoBoleta: '{n:4}-{anio}',
        formatoPlanilla: '{n:4}-{anio}',
        siguienteBoleta: 1
      },
      pdf: {
        copiasPorHoja: 2,
        mostrarNumeroBoleta: true,
        titulo: 'BOLETA DE PAGO'
      },
      planillaDefaults: {
        tipoGasto: 'CAS FUNCIONAMIENTO',
        regimenLaboral: 'D.LEG. N° 1057 (CAS)',
        meta: '11',
        rubro: '07-A FONDO DE COMPENSACIÓN MUNICIPAL',
        unidadOrganica: ''
      }
    },
    trabajadores: [],
    planillas: [],
    boletasEmitidas: [],
    usuarios: [],
    auditoria: [],
    meta: {
      creadoEn: new Date().toISOString(),
      actualizadoEn: new Date().toISOString()
    }
  };
}

function validateData(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('El archivo de datos no tiene un formato válido.');
  }
  const merged = deepMerge(defaultData(), raw);
  if (!Array.isArray(merged.trabajadores)) merged.trabajadores = [];
  if (!Array.isArray(merged.planillas)) merged.planillas = [];
  if (!Array.isArray(merged.boletasEmitidas)) merged.boletasEmitidas = [];
  if (!merged.meta || typeof merged.meta !== 'object') merged.meta = {};
  return merged;
}

function loadData() {
  const file = getDataFile();
  try {
    const raw = fs.readFileSync(file, 'utf8');
    return validateData(JSON.parse(raw));
  } catch (err) {
    if (fs.existsSync(file)) {
      // Crear copia de recuperación con fecha y hora.
      try {
        const backups = getBackupsDir();
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        fs.copyFileSync(file, path.join(backups, `data.damaged.${stamp}.json`));
      } catch {}
      // Intentar con el respaldo antes de rendirse
      try {
        const backup = fs.readFileSync(getBackupFile(), 'utf8');
        const data = validateData(JSON.parse(backup));
        return data;
      } catch {
        // No sobrescribir el archivo dañado; conservar el original y lanzar error.
        throw new Error('El archivo de datos está dañado y no se pudo recuperar. Restaura un respaldo manualmente desde Configuración.');
      }
    }
    const data = defaultData();
    saveData(data);
    return data;
  }
}

function dailyBackup() {
  try {
    const dir = getBackupsDir();
    const today = new Date().toISOString().slice(0, 10);
    const dest = path.join(dir, `data-${today}.json`);
    if (!fs.existsSync(dest) && fs.existsSync(getDataFile())) {
      fs.copyFileSync(getDataFile(), dest);
    }
  } catch {
    // no bloquear el guardado por un respaldo fallido
  }
}

function saveData(raw) {
  const data = validateData(raw);
  data.meta = data.meta || {};
  data.meta.actualizadoEn = new Date().toISOString();
  if (!data.meta.creadoEn) data.meta.creadoEn = data.meta.actualizadoEn;

  const dir = getDataDir();
  fs.mkdirSync(dir, { recursive: true });
  dailyBackup();

  const file = getDataFile();
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');

  if (fs.existsSync(file)) {
    try {
      fs.copyFileSync(file, getBackupFile());
    } catch {
      // respaldo best-effort
    }
  }

  try {
    fs.rmSync(file, { force: true });
    fs.renameSync(tmp, file);
  } catch (err) {
    try { fs.rmSync(tmp, { force: true }); } catch {}
    throw new Error('No se pudo guardar la información: ' + err.message);
  }

  return data;
}

function backupTo(destPath) {
  const file = getDataFile();
  if (!fs.existsSync(file)) {
    throw new Error('Todavía no hay datos para respaldar.');
  }
  fs.copyFileSync(file, destPath);
  return destPath;
}

function restoreFrom(srcPath) {
  const raw = fs.readFileSync(srcPath, 'utf8');
  const data = validateData(JSON.parse(raw));
  return saveData(data);
}

function resetData() {
  const data = defaultData();
  return saveData(data);
}

module.exports = {
  getDataDir,
  getDataFile,
  getBackupsDir,
  defaultData,
  validateData,
  loadData,
  saveData,
  backupTo,
  restoreFrom,
  resetData
};
