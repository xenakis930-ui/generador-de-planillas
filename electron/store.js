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

function readDataFile(file) {
  const raw = fs.readFileSync(file, 'utf8');
  return validateData(JSON.parse(raw));
}

function quarantineCorruptFile(file) {
  if (!fs.existsSync(file)) return '';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const quarantined = path.join(getDataDir(), `data.corrupt-${stamp}.json`);
  fs.copyFileSync(file, quarantined);
  return quarantined;
}

function loadData() {
  const file = getDataFile();
  const mainMissing = !fs.existsSync(file);

  try {
    return readDataFile(file);
  } catch (err) {
    // Si el archivo principal no existe, primero intentar recuperar el respaldo.
    // Solo crear datos iniciales cuando ninguno de los dos archivos exista.
    let quarantined = '';
    if (!mainMissing) {
      try {
        quarantined = quarantineCorruptFile(file);
      } catch (copyError) {
        throw new Error(
          'El archivo principal de datos está dañado y no se pudo conservar una copia de seguridad. ' +
          'No se modificarán los archivos existentes. Detalle: ' + copyError.message
        );
      }
    }

    try {
      const recovered = readDataFile(getBackupFile());
      // Promover el respaldo recuperado al archivo principal mediante guardado seguro.
      const restored = saveData(recovered);
      console.warn('[store] Se recuperaron los datos desde data.backup.json. ' +
        (quarantined ? 'Se conservó el archivo dañado en: ' + quarantined : ''));
      return restored;
    } catch (backupError) {
      if (mainMissing && backupError.code === 'ENOENT') {
        return saveData(defaultData());
      }

      const mainDetail = mainMissing
        ? 'No existe data.json.'
        : 'data.json está dañado.';
      const backupDetail = backupError.code === 'ENOENT'
        ? 'No existe data.backup.json.'
        : 'El respaldo también está dañado o no es válido.';
      throw new Error(
        'No se pudo cargar la información: ' + mainDetail + ' ' + backupDetail +
        ' Los archivos existentes se conservaron para recuperación manual.' +
        (quarantined ? ' Copia del archivo dañado: ' + quarantined : '') +
        ' No se creó una base vacía para evitar pérdida de información.'
      );
    }
  }
}

function dailyBackup() {
  try {
    const dir = getBackupsDir();
    const today = new Date().toISOString().slice(0, 10);
    const dest = path.join(dir, `data-${today}.json`);
    const source = getDataFile();
    if (!fs.existsSync(dest) && fs.existsSync(source)) {
      // Solo respaldar un archivo que pueda leerse y validarse.
      readDataFile(source);
      fs.copyFileSync(source, dest);
    }
  } catch (err) {
    console.warn('[store] No se pudo crear el respaldo diario:', err.message);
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
  const backup = getBackupFile();
  const tmp = file + '.tmp';
  const rollback = file + '.rollback';

  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', flag: 'w' });

  // Nunca sustituir un respaldo válido por un archivo principal corrupto.
  if (fs.existsSync(file)) {
    try {
      readDataFile(file);
      fs.copyFileSync(file, backup);
    } catch (err) {
      console.warn('[store] Se omitió actualizar el respaldo porque el archivo principal no es válido:', err.message);
    }
  }

  let movedOriginal = false;
  try {
    if (fs.existsSync(rollback)) fs.rmSync(rollback, { force: true });
    if (fs.existsSync(file)) {
      fs.renameSync(file, rollback);
      movedOriginal = true;
    }

    fs.renameSync(tmp, file);

    if (movedOriginal) fs.rmSync(rollback, { force: true });
  } catch (err) {
    try {
      if (fs.existsSync(tmp)) fs.rmSync(tmp, { force: true });
      if (movedOriginal && fs.existsSync(rollback) && !fs.existsSync(file)) {
        fs.renameSync(rollback, file);
      }
    } catch (restoreError) {
      throw new Error(
        'No se pudo completar el guardado y tampoco restaurar el archivo anterior. ' +
        'Conserva el archivo .rollback para recuperación. Error de guardado: ' +
        err.message + '. Error de restauración: ' + restoreError.message
      );
    }
    throw new Error('No se pudo guardar la información; se conservó el archivo anterior. ' + err.message);
  }

  return data;
}

function backupTo(destPath) {
  const file = getDataFile();
  if (!fs.existsSync(file)) {
    throw new Error('Todavía no hay datos para respaldar.');
  }
  // Validar antes de copiar.
  const data = loadData();
  if (!data) throw new Error('Los datos no son válidos.');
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
