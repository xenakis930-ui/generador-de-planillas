/* Vista de configuración. */
window.Views = window.Views || {};
(function () {
  const { icon, esc, formatPattern } = Util;

  let pendingLogo;
  let pendingSignature;
  let pendingOfficialLogo;

  function logoPreview(logo) {
    return logo
      ? `<img class="logo-preview" src="${esc(logo)}" alt="Logo de la empresa">`
      : `<div class="logo-preview logo-preview-empty">${icon('image')}<span>Sin logo</span></div>`;
  }

  function signaturePreview(signature) {
    return signature
      ? `<img class="signature-preview" src="${esc(signature)}" alt="Firma del empleador">`
      : `<div class="signature-preview logo-preview-empty">${icon('edit')}<span>Sin imagen de firma</span></div>`;
  }

  function render(root) {
    const cfg = State.config();
    const empresa = cfg.empresa || {};
    const firma = cfg.firma || {};
    const num = cfg.numeracion || {};
    const pdf = cfg.pdf || {};
    const defaults = cfg.planillaDefaults || {};
    const isAdmin = !!(window.Auth && Auth.isAdmin());
    pendingLogo = undefined;
    pendingSignature = undefined;
    pendingOfficialLogo = undefined;

    App.setTitle('Configuración', 'Empresa, numeración, respaldos y preferencias');
    App.setActions([
      { label: 'Guardar configuración', icon: 'save', variant: 'btn-primary', onClick: () => saveConfig() }
    ]);

    root.innerHTML = `
      <div class="settings-grid">
        <div class="stack">
          <div class="card card-pad">
            <div class="section-head">
              <div>
                <h2>Datos de la empresa</h2>
                <p>Aparecen en el encabezado de todas las boletas.</p>
              </div>
            </div>
            <div class="upload-row mb-2">
              <div id="logo-preview-box">${logoPreview(empresa.logo)}</div>
              <div class="flex-1">
                <div class="flex gap-2 mb-1" style="flex-wrap:wrap">
                  <button type="button" class="btn btn-outline btn-sm" id="btn-logo">${icon('upload')} Cambiar logo</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="btn-logo-remove">Quitar</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="btn-logo-official">Restaurar logo oficial</button>
                </div>
                <div class="hint">PNG con fondo transparente. Tamaño recomendado: 400 × 500 px.</div>
                <input type="file" id="logo-file" class="hidden" accept="image/png,image/jpeg,image/svg+xml">
              </div>
            </div>
            <div class="form-grid">
              <div class="field span-2">
                <label class="label" for="cfg-empresa-nombre">Nombre de la institución</label>
                <input id="cfg-empresa-nombre" class="input" value="${esc(empresa.nombre || '')}">
              </div>
              <div class="field">
                <label class="label" for="cfg-empresa-ruc">RUC</label>
                <input id="cfg-empresa-ruc" class="input" value="${esc(empresa.ruc || '')}">
              </div>
              <div class="field">
                <label class="label" for="cfg-empresa-direccion">Dirección</label>
                <input id="cfg-empresa-direccion" class="input" value="${esc(empresa.direccion || '')}">
              </div>
            </div>
          </div>

          <div class="card card-pad">
            <div class="section-head">
              <div>
                <h2>Firma del empleador</h2>
                <p>Se muestra al pie de la boleta, junto a la línea de firma.</p>
              </div>
            </div>
            <div class="upload-row mb-2">
              <div id="signature-preview-box">${signaturePreview(firma.imagen)}</div>
              <div class="flex-1">
                <div class="flex gap-2 mb-1" style="flex-wrap:wrap">
                  <button type="button" class="btn btn-outline btn-sm" id="btn-signature">${icon('upload')} Cambiar firma</button>
                  <button type="button" class="btn btn-ghost btn-sm" id="btn-signature-remove">Quitar</button>
                </div>
                <div class="hint">Opcional. PNG escaneado con fondo transparente. Se ajustará automáticamente.</div>
                <input type="file" id="signature-file" class="hidden" accept="image/png,image/jpeg,image/svg+xml">
              </div>
            </div>
            <div class="form-grid">
              <div class="field">
                <label class="label" for="cfg-firma-nombre">Nombre</label>
                <input id="cfg-firma-nombre" class="input" value="${esc(firma.nombre || '')}" placeholder="Ej. ABOG. LORENZO CABAÑA PONCE">
              </div>
              <div class="field">
                <label class="label" for="cfg-firma-cargo">Cargo</label>
                <input id="cfg-firma-cargo" class="input" value="${esc(firma.cargo || '')}" placeholder="Ej. Jefe de Recursos Humanos">
              </div>
            </div>
          </div>
        </div>

        <div class="stack">
          <div class="card card-pad">
            <div class="section-head">
              <div>
                <h2>Numeración</h2>
                <p>Define el formato de los correlativos y el siguiente número disponible.</p>
              </div>
            </div>
            <div class="form-grid">
              <div class="field">
                <label class="label" for="cfg-format-boleta">Formato de N° de boleta</label>
                <input id="cfg-format-boleta" class="input" value="${esc(num.formatoBoleta || '{n:4}-{anio}')}">
                <div class="hint">Usa <code>{n:4}</code> para el correlativo y <code>{anio}</code> para el año.</div>
              </div>
              <div class="field">
                <label class="label" for="cfg-format-planilla">Formato de N° de planilla</label>
                <input id="cfg-format-planilla" class="input" value="${esc(num.formatoPlanilla || '{n:4}-{anio}')}">
                <div class="hint">Ejemplo: <code>0177-2026</code>.</div>
              </div>
              <div class="field">
                <label class="label" for="cfg-siguiente-boleta">Siguiente N° de boleta</label>
                <input id="cfg-siguiente-boleta" class="input" type="number" min="1" step="1" value="${esc(num.siguienteBoleta || 1)}">
                <div class="hint">Se usa como base; si ya existen números mayores, se continúa desde el mayor.</div>
              </div>
              <div class="field">
                <label class="label">Vista del formato</label>
                <div id="format-preview" class="format-preview"></div>
              </div>
            </div>
          </div>

          <div class="card card-pad">
            <div class="section-head">
              <div>
                <h2>Boletas y PDF</h2>
                <p>Opciones aplicadas al generar los documentos.</p>
              </div>
            </div>
            <div class="form-grid">
              <div class="field">
                <label class="label" for="cfg-copias">Copias por hoja</label>
                <select id="cfg-copias" class="select">
                  <option value="2"${Number(pdf.copiasPorHoja) !== 1 ? ' selected' : ''}>2 copias por hoja A4 horizontal</option>
                  <option value="1"${Number(pdf.copiasPorHoja) === 1 ? ' selected' : ''}>1 boleta por hoja A4 horizontal</option>
                </select>
              </div>
              <div class="field">
                <label class="label" for="cfg-titulo">Título del documento</label>
                <input id="cfg-titulo" class="input" value="${esc(pdf.titulo || 'BOLETA DE PAGO')}">
              </div>
              <label class="checkline span-2 mt-1">
                <input type="checkbox" class="checkbox" id="cfg-mostrar-numero"${pdf.mostrarNumeroBoleta !== false ? ' checked' : ''}>
                Mostrar el N° de boleta en el encabezado del PDF
              </label>
            </div>
          </div>

          <div class="card card-pad">
            <div class="section-head">
              <div>
                <h2>Valores por defecto de la planilla</h2>
                <p>Se usan al crear una planilla nueva.</p>
              </div>
            </div>
            <div class="form-grid">
              <div class="field">
                <label class="label" for="cfg-tipo-gasto">Tipo de gasto</label>
                <input id="cfg-tipo-gasto" class="input" value="${esc(defaults.tipoGasto || '')}">
              </div>
              <div class="field">
                <label class="label" for="cfg-regimen-laboral">Régimen laboral</label>
                <input id="cfg-regimen-laboral" class="input" value="${esc(defaults.regimenLaboral || '')}">
              </div>
              <div class="field">
                <label class="label" for="cfg-meta">Meta presupuestal</label>
                <input id="cfg-meta" class="input" value="${esc(defaults.meta || '')}">
              </div>
              <div class="field">
                <label class="label" for="cfg-unidad">Unidad orgánica</label>
                <input id="cfg-unidad" class="input" value="${esc(defaults.unidadOrganica || '')}">
              </div>
              <div class="field span-2">
                <label class="label" for="cfg-rubro">Rubro de financiamiento</label>
                <input id="cfg-rubro" class="input" value="${esc(defaults.rubro || '')}">
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="card card-pad mt-2">
        <div class="section-head">
          <div>
            <h2>Datos y respaldos</h2>
            <p>Toda la información se guarda localmente en esta computadora. No se necesita internet.</p>
          </div>
        </div>
        <div class="data-grid">
          <div class="data-box">
            <div class="data-label">Carpeta de datos</div>
            <div class="data-path" id="data-path">Cargando…</div>
            <div class="flex gap-2 mt-1" style="flex-wrap:wrap">
              <button type="button" class="btn btn-outline btn-sm" id="btn-open-data">${icon('folder')} Abrir carpeta</button>
              <button type="button" class="btn btn-ghost btn-sm" id="btn-open-backups">${icon('database')} Ver respaldos</button>
            </div>
          </div>
          <div class="data-box">
            <div class="data-label">Respaldo manual</div>
            <div class="data-text">Guarda una copia de todos los datos en un archivo que puedes llevar a otra PC.</div>
            <div class="flex gap-2 mt-1" style="flex-wrap:wrap">
              <button type="button" class="btn btn-outline btn-sm" id="btn-backup">${icon('download')} Guardar respaldo</button>
              <button type="button" class="btn btn-outline btn-sm" id="btn-restore">${icon('upload')} Restaurar respaldo</button>
            </div>
          </div>
          <div class="data-box">
            <div class="data-label">Información del sistema</div>
            <div class="data-text" id="app-info">Cargando…</div>
          </div>
        </div>

        <div class="danger-zone mt-2">
          <h4>Restablecer todos los datos</h4>
          <p>Borra trabajadores, planillas, boletas e historial de esta computadora. Guarda un respaldo antes de continuar.</p>
          <button type="button" class="btn btn-danger btn-sm" id="btn-reset">${icon('alert-triangle')} Restablecer datos</button>
        </div>
      </div>
    ` + (isAdmin ? `
      <div class="card card-pad mt-2">
        <div class="section-head">
          <div>
            <h2>Usuarios y acceso</h2>
            <p>Crea cuentas para el administrador y los trabajadores. El trabajador solo verá sus propias boletas.</p>
          </div>
        </div>
        <div class="form-grid mb-2">
          <div class="field"><label class="label">Usuario</label><input id="new-user-name" class="input" placeholder="trabajador1"></div>
          <div class="field"><label class="label">Contraseña</label><input id="new-user-pass" class="input" type="password"></div>
          <div class="field"><label class="label">Rol</label><select id="new-user-role" class="select"><option value="worker">Trabajador</option><option value="admin">Administrador</option></select></div>
          <div class="field"><label class="label">Trabajador vinculado</label><select id="new-user-worker" class="select"><option value="">(ninguno)</option>${State.trabajadores().map(t => `<option value="${esc(t.id)}">${esc(t.nombres)}</option>`).join('')}</select></div>
        </div>
        <div class="actions mb-2">
          <button type="button" class="btn btn-primary btn-sm" id="btn-add-user">${icon('user-plus')} Crear usuario</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-logout">${icon('x')} Cerrar sesión</button>
        </div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Usuario</th><th>Rol</th><th>Trabajador vinculado</th><th>Estado</th><th></th></tr></thead>
            <tbody id="users-tbody"></tbody>
          </table>
        </div>
      </div>
      <div class="card card-pad mt-2">
        <div class="section-head">
          <div>
            <h2>Registro de actividad</h2>
            <p>Últimas acciones realizadas en el sistema.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Detalle</th></tr></thead>
            <tbody id="audit-tbody"></tbody>
          </table>
        </div>
      </div>

     ` : '') + '';

    bindUploads();
    bindDataActions();
    bindFormatPreview();
    if (isAdmin) { bindUsers(); bindAudit(); }

    window.api.appInfo().then(info => {
      const pathEl = document.getElementById('data-path');
      if (pathEl && info) pathEl.textContent = info.dataDir || 'No disponible';
      const infoEl = document.getElementById('app-info');
      if (infoEl && info) {
        infoEl.innerHTML = `Versión ${esc(info.version)} · Electron ${esc(info.electron)}<br>Chrome ${esc(info.chrome)}`;
      }
    }).catch(() => {
      const pathEl = document.getElementById('data-path');
      if (pathEl) pathEl.textContent = 'No disponible';
    });
  }

  function bindUploads() {
    const logoFile = document.getElementById('logo-file');
    const signatureFile = document.getElementById('signature-file');

    const btnLogo = document.getElementById('btn-logo');
    if (btnLogo) btnLogo.addEventListener('click', () => logoFile.click());
    const btnLogoRemove = document.getElementById('btn-logo-remove');
    if (btnLogoRemove) btnLogoRemove.addEventListener('click', () => {
      pendingLogo = '';
      const box = document.getElementById('logo-preview-box');
      if (box) box.innerHTML = logoPreview('');
    });
    const btnLogoOfficial = document.getElementById('btn-logo-official');
    if (btnLogoOfficial) btnLogoOfficial.addEventListener('click', async () => {
      try {
        const dataUrl = await loadOfficialLogo();
        pendingLogo = dataUrl;
        const box = document.getElementById('logo-preview-box');
        if (box) box.innerHTML = logoPreview(dataUrl);
      } catch (err) {
        Util.toast(err.message || 'No se pudo cargar el logo oficial.', 'error');
      }
    });

    logoFile.addEventListener('change', async () => {
      const file = logoFile.files && logoFile.files[0];
      if (!file) return;
      try {
        const dataUrl = await Util.imageToDataUrl(file, 640, 800);
        pendingLogo = dataUrl;
        const box = document.getElementById('logo-preview-box');
        if (box) box.innerHTML = logoPreview(dataUrl);
      } catch (err) {
        Util.toast(err.message || 'No se pudo cargar el logo.', 'error');
      } finally {
        logoFile.value = '';
      }
    });

    const btnSignature = document.getElementById('btn-signature');
    if (btnSignature) btnSignature.addEventListener('click', () => signatureFile.click());
    const btnSignatureRemove = document.getElementById('btn-signature-remove');
    if (btnSignatureRemove) btnSignatureRemove.addEventListener('click', () => {
      pendingSignature = '';
      const box = document.getElementById('signature-preview-box');
      if (box) box.innerHTML = signaturePreview('');
    });

    signatureFile.addEventListener('change', async () => {
      const file = signatureFile.files && signatureFile.files[0];
      if (!file) return;
      try {
        const dataUrl = await Util.imageToDataUrl(file, 800, 320);
        pendingSignature = dataUrl;
        const box = document.getElementById('signature-preview-box');
        if (box) box.innerHTML = signaturePreview(dataUrl);
      } catch (err) {
        Util.toast(err.message || 'No se pudo cargar la firma.', 'error');
      } finally {
        signatureFile.value = '';
      }
    });
  }

  function loadOfficialLogo() {
    if (pendingOfficialLogo) return Promise.resolve(pendingOfficialLogo);
    return fetch('../assets/logo.png')
      .then(res => {
        if (!res.ok) throw new Error('No se encontró el logo oficial.');
        return res.blob();
      })
      .then(blob => Util.imageToDataUrl(new File([blob], 'logo.png', { type: blob.type || 'image/png' }), 640, 800))
      .then(dataUrl => {
        pendingOfficialLogo = dataUrl;
        return dataUrl;
      });
  }

  function bindFormatPreview() {
    const boletaInput = document.getElementById('cfg-format-boleta');
    const planillaInput = document.getElementById('cfg-format-planilla');
    const preview = document.getElementById('format-preview');
    if (!preview) return;
    const update = () => {
      const anio = new Date().getFullYear();
      try {
        preview.innerHTML = `Boleta: <strong>${esc(formatPattern(1, anio, boletaInput.value || '0001'))}</strong><br>Planilla: <strong>${esc(formatPattern(177, anio, planillaInput.value || '0177'))}</strong>`;
      } catch {
        preview.textContent = 'Formato no válido';
      }
    };
    boletaInput.addEventListener('input', update);
    planillaInput.addEventListener('input', update);
    update();
  }

  function bindDataActions() {
    const openData = document.getElementById('btn-open-data');
    if (openData) openData.addEventListener('click', async () => {
      try { await window.api.openDataFolder(); } catch (err) { Util.toast(err.message, 'error'); }
    });
    const openBackups = document.getElementById('btn-open-backups');
    if (openBackups) openBackups.addEventListener('click', async () => {
      try { await window.api.openBackupsFolder(); } catch (err) { Util.toast(err.message, 'error'); }
    });

    const backup = document.getElementById('btn-backup');
    if (backup) backup.addEventListener('click', async () => {
      try {
        const res = await window.api.backupData();
        if (res && !res.canceled) Util.toast('Respaldo guardado correctamente.', 'success');
      } catch (err) {
        Util.toast(err && err.message ? err.message : 'No se pudo guardar el respaldo.', 'error');
      }
    });

    const restore = document.getElementById('btn-restore');
    if (restore) restore.addEventListener('click', async () => {
      const ok = await Util.confirm({
        title: 'Restaurar respaldo',
        html: '<p class="modal-text">Se reemplazarán <strong>todos</strong> los datos actuales por los del respaldo seleccionado.<br><br>¿Deseas continuar?</p>',
        confirmLabel: 'Elegir respaldo',
        danger: true
      });
      if (!ok) return;
      try {
        const res = await window.api.restoreData();
        if (!res || res.canceled) return;
        State.setData(res.data);
        App.applyBranding();
        Util.toast('Respaldo restaurado correctamente.', 'success');
        App.refresh();
      } catch (err) {
        Util.toast(err && err.message ? err.message : 'No se pudo restaurar el respaldo.', 'error');
      }
    });

    const excBtn = document.createElement('button');
    excBtn.type = 'button';
    excBtn.className = 'btn btn-outline btn-sm';
    excBtn.textContent = 'Editar excepciones';
    excBtn.addEventListener('click', () => {
      const cfg = State.config();
      const current = JSON.stringify(cfg.excepcionesCondicionLaboral || [], null, 2);
      Util.modal({
        title: 'Excepciones de condición laboral',
        subtitle: 'Lista JSON con el nombre y la condición a aplicar automáticamente.',
        size: 'lg',
        body: `<div class="field">
          <label class="label" for="cfg-excepciones">Excepciones (JSON)</label>
          <textarea id="cfg-excepciones" class="input" rows="10" style="width:100%;min-height:180px;font-family:monospace;resize:vertical">${esc(current)}</textarea>
          <div class="hint">Ejemplo: [{"nombre":"PEREZ","condicion":"Nombrado"}]</div>
        </div>`,
        actions: [
          { label: 'Cancelar', variant: 'btn-ghost' },
          {
            label: 'Guardar excepciones', icon: 'save', variant: 'btn-primary',
            onClick: async ({ body }) => {
              const textarea = body.querySelector('#cfg-excepciones');
              let parsed;
              try {
                parsed = JSON.parse((textarea && textarea.value) || '[]');
              } catch (e) {
                Util.toast('El JSON de excepciones no es válido.', 'error');
                return false;
              }
              if (!Array.isArray(parsed)) {
                Util.toast('Las excepciones deben ser una lista JSON.', 'error');
                return false;
              }
              State.config().excepcionesCondicionLaboral = parsed;
              try {
                await State.save();
                Util.toast('Excepciones guardadas.', 'success');
              } catch (err) {
                Util.toast(err && err.message ? err.message : 'No se pudieron guardar las excepciones.', 'error');
                return false;
              }
              return true;
            }
          }
        ]
      });
    });
    const dataBox = document.querySelector('.data-box');
    if (dataBox) dataBox.appendChild(excBtn);

    const reset = document.getElementById('btn-reset');
    if (reset) reset.addEventListener('click', async () => {
      const ok = await Util.confirm({
        title: 'Restablecer todos los datos',
        html: '<p class="modal-text">Se eliminarán <strong>todos los trabajadores, planillas, boletas e historial</strong> de esta computadora.<br><br>Esta acción no se puede deshacer. ¿Deseas continuar?</p>',
        confirmLabel: 'Sí, restablecer',
        danger: true
      });
      if (!ok) return;
      try {
        const data = await window.api.resetData();
        State.setData(data);
        App.applyBranding();
        Util.toast('Los datos fueron restablecidos.', 'success');
        App.navigate('inicio');
      } catch (err) {
        Util.toast(err && err.message ? err.message : 'No se pudieron restablecer los datos.', 'error');
      }
    });
  }

  function renderUserRows() {
    const tbody = document.getElementById('users-tbody');
    if (!tbody) return;
    const users = State.usuarios();
    tbody.innerHTML = users.map(u => {
      const worker = u.trabajadorId ? State.trabajador(u.trabajadorId) : null;
      return `<tr>
        <td class="strong">${esc(u.username)}</td>
        <td>${esc(u.role === 'admin' ? 'Administrador' : 'Trabajador')}</td>
        <td>${esc(worker ? worker.nombres : '—')}</td>
        <td>${u.activo === false ? 'Inactivo' : 'Activo'}</td>
        <td>
          <div class="actions">
            <button type="button" class="btn btn-outline btn-xs" data-toggle-user="${esc(u.id)}">${u.activo === false ? 'Activar' : 'Desactivar'}</button>
            <button type="button" class="btn btn-danger btn-xs" data-del-user="${esc(u.id)}">${icon('trash')}</button>
          </div>
        </td>
      </tr>`;
    }).join('') || `<tr><td colspan="5" class="muted">Sin usuarios.</td></tr>`;
  }

  function renderAuditRows() {
    const tbody = document.getElementById('audit-tbody');
    if (!tbody) return;
    const rows = (State.get().auditoria || []).slice(0, 50);
    tbody.innerHTML = rows.map(a => `<tr>
      <td>${esc(Util.formatDateTime(a.fecha))}</td>
      <td>${esc(a.usuario || '—')}</td>
      <td>${esc(a.accion || '')}</td>
      <td>${esc(a.detalle || '')}</td>
    </tr>`).join('') || `<tr><td colspan="4" class="muted">Sin registros.</td></tr>`;
  }

  function bindUsers() {
    renderUserRows();
    const addBtn = document.getElementById('btn-add-user');
    if (addBtn) addBtn.addEventListener('click', async () => {
      const username = String(document.getElementById('new-user-name').value || '').trim();
      const password = String(document.getElementById('new-user-pass').value || '');
      const role = document.getElementById('new-user-role').value;
      const trabajadorId = document.getElementById('new-user-worker').value;
      if (!username) { Util.toast('Escribe un nombre de usuario.', 'warn'); return; }
      if (password.length < 4) { Util.toast('La contraseña debe tener al menos 4 caracteres.', 'warn'); return; }
      if (State.findUsuario(username)) { Util.toast('Ese usuario ya existe.', 'warn'); return; }
      try {
        const salt = Auth.generateSalt ? Auth.generateSalt() : '';
        const hash = await Auth.hashPassword(password, salt);
        State.addUsuario({ username, passwordHash: hash, salt, role, trabajadorId, activo: true });
        State.audit('usuario-creado', `Usuario ${username} (${role}) creado`);
        await State.save();
        Util.toast('Usuario creado.', 'success');
        document.getElementById('new-user-name').value = '';
        document.getElementById('new-user-pass').value = '';
        renderUserRows();
        renderAuditRows();
      } catch (err) {
        Util.toast(err && err.message ? err.message : 'No se pudo crear el usuario.', 'error');
      }
    });
    const logoutBtn = document.getElementById('btn-logout');
    if (logoutBtn) logoutBtn.addEventListener('click', () => {
      Auth.logout();
      location.reload();
    });
    const tbody = document.getElementById('users-tbody');
    if (tbody) tbody.addEventListener('click', async (e) => {
      const tog = e.target.closest('[data-toggle-user]');
      if (tog) {
        const u = State.usuario(tog.dataset.toggleUser);
        if (!u) return;
        State.updateUsuario(u.id, { activo: !u.activo });
        State.audit('usuario-estado', `${u.username} ${u.activo === false ? 'desactivado' : 'activado'}`);
        await State.save();
        renderUserRows();
        renderAuditRows();
        return;
      }
      const del = e.target.closest('[data-del-user]');
      if (del) {
        const u = State.usuario(del.dataset.delUser);
        if (!u) return;
        if (u.id === (Auth.currentUser() || {}).id) { Util.toast('No puedes eliminar tu propia cuenta.', 'warn'); return; }
        const ok = await Util.confirm({ title: 'Eliminar usuario', html: `<p class="modal-text">¿Eliminar al usuario <strong>${Util.esc(u.username)}</strong>?</p>`, confirmLabel: 'Eliminar', danger: true });
        if (!ok) return;
        State.removeUsuario(u.id);
        State.audit('usuario-eliminado', `Usuario ${u.username} eliminado`);
        await State.save();
        renderUserRows();
        renderAuditRows();
      }
    });
  }

  function bindAudit() {
    renderAuditRows();
  }

  async function saveConfig() {
    const val = (id) => {
      const el = document.getElementById(id);
      return el ? String(el.value || '').trim() : '';
    };
    const cfg = State.config();

    const nombre = val('cfg-empresa-nombre');
    if (!nombre) {
      Util.toast('Escribe el nombre de la institución.', 'warn');
      document.getElementById('cfg-empresa-nombre').focus();
      return false;
    }
    const formatoBoleta = val('cfg-format-boleta') || '{n:4}-{anio}';
    const formatoPlanilla = val('cfg-format-planilla') || '{n:4}-{anio}';
    if (!/\{n/i.test(formatoBoleta) || !/\{n/i.test(formatoPlanilla)) {
      Util.toast('Los formatos de numeración deben incluir {n} para el correlativo.', 'warn', 6000);
      return false;
    }

    cfg.empresa = cfg.empresa || {};
    cfg.empresa.nombre = nombre;
    cfg.empresa.ruc = val('cfg-empresa-ruc');
    cfg.empresa.direccion = val('cfg-empresa-direccion');
    if (pendingLogo !== undefined) cfg.empresa.logo = pendingLogo;

    cfg.firma = cfg.firma || {};
    cfg.firma.nombre = val('cfg-firma-nombre');
    cfg.firma.cargo = val('cfg-firma-cargo');
    if (pendingSignature !== undefined) cfg.firma.imagen = pendingSignature;

    cfg.numeracion = cfg.numeracion || {};
    cfg.numeracion.formatoBoleta = formatoBoleta;
    cfg.numeracion.formatoPlanilla = formatoPlanilla;
    cfg.numeracion.siguienteBoleta = Math.max(1, Number.parseInt(val('cfg-siguiente-boleta'), 10) || 1);

    cfg.pdf = cfg.pdf || {};
    cfg.pdf.copiasPorHoja = Number(val('cfg-copias')) === 1 ? 1 : 2;
    cfg.pdf.titulo = val('cfg-titulo') || 'BOLETA DE PAGO';
    cfg.pdf.mostrarNumeroBoleta = document.getElementById('cfg-mostrar-numero').checked;

    cfg.planillaDefaults = cfg.planillaDefaults || {};
    cfg.planillaDefaults.tipoGasto = val('cfg-tipo-gasto');

    cfg.planillaDefaults.regimenLaboral = val('cfg-regimen-laboral');
    cfg.planillaDefaults.meta = val('cfg-meta');
    cfg.planillaDefaults.unidadOrganica = val('cfg-unidad');
    cfg.planillaDefaults.rubro = val('cfg-rubro');

    await State.save();
    pendingLogo = undefined;
    pendingSignature = undefined;
    App.applyBranding();
    Util.toast('Configuración guardada.', 'success');
    return true;
  }

  window.Views.Settings = { render };
})();
