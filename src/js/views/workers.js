/* Vista de trabajadores. */
window.Views = window.Views || {};
(function () {
  const { icon, esc, badge, formatDate } = Util;

  const REGIMENES_LABORALES = [
    'D.LEG. N° 1057 (CAS)',
    'D.LEG. N° 276',
    'D.LEG. N° 728',
    'Ley N° 30057 (SERVIR)',
    'Locación de servicios',
    'Otro'
  ];
  const REGIMENES_PENSIONARIOS = [
    'AFP INTEGRA',
    'AFP PRIMA',
    'AFP PROFUTURO',
    'AFP HABITAT',
    'ONP',
    'Sin régimen pensionario'
  ];
  const SITUACIONES = ['Activo', 'Cesado', 'Suspendido'];
  const CONDICIONES = ['Domiciliado', 'No Domiciliado'];

  let search = '';
  let estado = '';

  function inputField(opts) {
    const id = opts.id;
    const attrs = [
      `id="${id}"`,
      `class="input"`,
      `type="${opts.type || 'text'}"`,
      `value="${esc(opts.value || '')}"`
    ];
    if (opts.placeholder) attrs.push(`placeholder="${esc(opts.placeholder)}"`);
    if (opts.list) attrs.push(`list="${esc(opts.list)}"`);
    if (opts.required) attrs.push('required');
    if (opts.maxlength) attrs.push(`maxlength="${opts.maxlength}"`);
    if (opts.min !== undefined) attrs.push(`min="${esc(opts.min)}"`);
    if (opts.step) attrs.push(`step="${esc(opts.step)}"`);
    return `<div class="field${opts.span ? ' span-2' : ''}">
      <label class="label" for="${id}">${esc(opts.label)}${opts.required ? '<span class="req">*</span>' : ''}</label>
      <input ${attrs.join(' ')}>
      ${opts.hint ? `<div class="hint">${esc(opts.hint)}</div>` : ''}
    </div>`;
  }

  function selectField(opts) {
    return `<div class="field${opts.span ? ' span-2' : ''}">
      <label class="label" for="${opts.id}">${esc(opts.label)}</label>
      <select id="${opts.id}" class="select">${Util.options(opts.options, opts.value)}</select>
      ${opts.hint ? `<div class="hint">${esc(opts.hint)}</div>` : ''}
    </div>`;
  }

  function datalist(id, list) {
    return `<datalist id="${id}">${list.map(item => `<option value="${esc(item)}"></option>`).join('')}</datalist>`;
  }

  function render(root) {
    App.setTitle('Trabajadores', 'Datos que se usan en todas las boletas');
    App.setActions([
      { label: 'Importar de boletas', icon: 'upload', variant: 'btn-outline', onClick: ({ button }) => importFlow(button) },
      { label: 'Nuevo trabajador', icon: 'user-plus', variant: 'btn-primary', onClick: () => openForm() }
    ]);

    root.innerHTML = `
      <div class="card">
        <div class="card-pad section-head">
          <div>
            <h2>Base de trabajadores</h2>
            <p id="worker-count" class="muted small">Completa los datos una sola vez y reutilízalos en todas las boletas.</p>
          </div>
          <div class="actions">
            <select id="worker-estado" class="select input-sm" style="width:auto">
              <option value="">Todos los estados</option>
              <option value="activos">Solo activos</option>
              <option value="cesados">Solo cesados</option>
            </select>
            <div class="search-box">
              ${icon('search')}
              <input id="worker-search" class="input" type="search" placeholder="Buscar por DNI, nombre o cargo" value="${esc(search)}">
            </div>
          </div>
        </div>
        <div id="workers-list"></div>
      </div>
    `;

    const searchEl = document.getElementById('worker-search');
    const estadoEl = document.getElementById('worker-estado');
    searchEl.addEventListener('input', () => {
      search = searchEl.value;
      renderList();
    });
    estadoEl.value = estado;
    estadoEl.addEventListener('change', () => {
      estado = estadoEl.value;
      renderList();
    });

    const list = document.getElementById('workers-list');
    list.addEventListener('click', (e) => {
      const edit = e.target.closest('[data-edit]');
      if (edit) {
        openForm(edit.dataset.edit);
        return;
      }
      const del = e.target.closest('[data-delete]');
      if (del) {
        removeWorker(del.dataset.delete);
        return;
      }
      if (e.target.closest('[data-new-worker]')) openForm();
    });

    renderList();
  }

  function renderList() {
    const list = document.getElementById('workers-list');
    if (!list) return;
    let workers = State.trabajadores({ search });
    if (estado === 'activos') workers = workers.filter(t => t.activo !== false);
    if (estado === 'cesados') workers = workers.filter(t => t.activo === false);

    const countEl = document.getElementById('worker-count');
    if (countEl) {
      const total = State.get().trabajadores.length;
      countEl.textContent = `${total} trabajador${total === 1 ? '' : 'es'} registrado${total === 1 ? '' : 's'} · ${workers.length} visible${workers.length === 1 ? '' : 's'}`;
    }

    if (!workers.length) {
      const noWorkers = State.get().trabajadores.length === 0;
      list.innerHTML = `<div class="empty">
        <div class="empty-ico">${icon('users')}</div>
        <h3>${noWorkers ? 'Aún no hay trabajadores' : 'Sin resultados'}</h3>
        <p>${noWorkers
          ? 'Registra a tu primer trabajador o importa los datos desde tu archivo de boletas de Excel.'
          : 'No se encontraron trabajadores con ese filtro. Prueba con otro nombre o DNI.'}</p>
        ${noWorkers ? `<div class="flex gap-2" style="justify-content:center">
          <button type="button" class="btn btn-primary" data-new-worker>${icon('user-plus')}Nuevo trabajador</button>
          <button type="button" class="btn btn-outline" id="empty-import-workers">${icon('upload')}Importar de boletas</button>
        </div>` : ''}
      </div>`;
      const importBtn = document.getElementById('empty-import-workers');
      if (importBtn) importBtn.addEventListener('click', () => importFlow(importBtn));
      return;
    }

    const rows = workers.map(t => {
      const usos = State.workerPlanillaCount(t.id);
      return `<tr>
        <td class="mono">${esc(t.dni || '—')}</td>
        <td>
          <div class="strong truncate" title="${esc(t.nombres)}">${esc(t.nombres || '(Sin nombre)')}</div>
          <div class="small muted">${usos ? `${usos} planilla${usos === 1 ? '' : 's'}` : 'Sin planillas'}</div>
        </td>
        <td>${esc(t.cargo || '—')}</td>
        <td>${esc(t.regimenPensionario || '—')}</td>
        <td>${esc(t.regimenLaboral || '—')}</td>
        <td class="mono">${esc(t.cussp || '—')}</td>
        <td>${badge(t.activo !== false ? 'Activo' : 'Cesado', t.activo !== false ? 'green' : 'gray')}</td>
        <td>
          <div class="actions">
            <button type="button" class="btn btn-outline btn-xs" data-edit="${esc(t.id)}">${icon('edit')} Editar</button>
            <button type="button" class="btn btn-danger btn-xs" data-delete="${esc(t.id)}" title="Eliminar trabajador">${icon('trash')}</button>
          </div>
        </td>
      </tr>`;
    }).join('');

    list.innerHTML = `<div class="table-wrap" style="border-left:0;border-right:0;border-bottom:0;border-radius:0">
      <table class="data">
        <thead><tr>
          <th>DNI</th><th>Apellidos y nombres</th><th>Cargo</th><th>Pensión</th><th>Régimen laboral</th><th>CUSSP</th><th>Estado</th><th></th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }

  function openForm(id) {
    const editing = id ? State.trabajador(id) : null;
    if (id && !editing) {
      Util.toast('El trabajador ya no existe.', 'error');
      return;
    }
    const t = editing || {
      dni: '', nombres: '', fechaIngreso: '', regimenPensionario: '', cussp: '',
      regimenLaboral: '', situacion: 'Activo', condicion: 'Domiciliado', cargo: '',
      jornadaLaboral: '176', condicionLaboral: '', unidadOrganica: '', activo: true
    };

    const body = `
      <form id="worker-form" autocomplete="off" novalidate>
        <div class="form-section-title">${icon('users')} Datos personales</div>
        <div class="form-grid">
          ${inputField({ id: 'wf-dni', label: 'DNI / Documento', value: t.dni, maxlength: 12, placeholder: 'Ej. 00485664', hint: 'Si el trabajador es extranjero, usa su documento de identidad.' })}
          ${inputField({ id: 'wf-fecha-ingreso', label: 'Fecha de ingreso', value: t.fechaIngreso, type: 'date' })}
          ${inputField({ id: 'wf-nombres', label: 'Apellidos y nombres', value: t.nombres, required: true, span: true, placeholder: 'Ej. PEÑAFIEL PAREDES HERNAN JOSE' })}
          ${inputField({ id: 'wf-cargo', label: 'Cargo', value: t.cargo, span: true, placeholder: 'Ej. GERENTE MUNICIPAL' })}
        </div>

        <div class="divider"></div>
        <div class="form-section-title">${icon('briefcase')} Datos laborales y de pensión</div>
        <div class="form-grid-3">
          ${inputField({ id: 'wf-regimen-laboral', label: 'Régimen laboral', value: t.regimenLaboral, list: 'dl-regimen-laboral', placeholder: 'Ej. D.LEG. N° 1057 (CAS)' })}
          ${inputField({ id: 'wf-regimen-pensionario', label: 'Régimen pensionario', value: t.regimenPensionario, list: 'dl-regimen-pensionario', placeholder: 'AFP PRIMA / ONP' })}
          ${inputField({ id: 'wf-cussp', label: 'CUSSP', value: t.cussp, placeholder: 'Código único del sistema privado' })}
          ${inputField({ id: 'wf-jornada', label: 'Jornada laboral (horas)', value: t.jornadaLaboral, type: 'number', min: '0', step: '0.5', placeholder: '176' })}
          ${selectField({ id: 'wf-situacion', label: 'Situación', options: SITUACIONES, value: t.situacion || 'Activo' })}
          ${selectField({ id: 'wf-condicion', label: 'Condición', options: CONDICIONES, value: t.condicion || 'Domiciliado' })}
          ${inputField({ id: 'wf-condicion-laboral', label: 'Condición laboral', value: t.condicionLaboral, placeholder: 'Ej. Nombrado / Contratado' })}
          ${inputField({ id: 'wf-unidad-organica', label: 'Unidad orgánica', value: t.unidadOrganica, span: true, placeholder: 'Ej. Gerencia Municipal' })}
        </div>
        <label class="checkline mt-1">
          <input type="checkbox" class="checkbox" id="wf-activo"${t.activo !== false ? ' checked' : ''}>
          Trabajador activo (aparece para agregar a nuevas planillas)
        </label>
        ${datalist('dl-regimen-laboral', REGIMENES_LABORALES)}
        ${datalist('dl-regimen-pensionario', REGIMENES_PENSIONARIOS)}
      </form>
    `;

    Util.modal({
      title: editing ? 'Editar trabajador' : 'Nuevo trabajador',
      subtitle: 'Estos datos se usarán en todas las boletas del trabajador.',
      size: 'lg',
      body,
      actions: [
        { label: 'Cancelar', variant: 'btn-ghost' },
        {
          label: editing ? 'Guardar cambios' : 'Registrar trabajador',
          icon: 'save',
          variant: 'btn-primary',
          onClick: async () => {
            const val = (fieldId) => {
              const el = document.getElementById(fieldId);
              return el ? String(el.value || '').trim() : '';
            };
            const payload = {
              dni: val('wf-dni'),
              nombres: val('wf-nombres'),
              fechaIngreso: val('wf-fecha-ingreso'),
              cargo: val('wf-cargo'),
              regimenLaboral: val('wf-regimen-laboral'),
              regimenPensionario: val('wf-regimen-pensionario'),
              cussp: val('wf-cussp'),
              jornadaLaboral: val('wf-jornada'),
              situacion: val('wf-situacion'),
              condicion: val('wf-condicion'),
              condicionLaboral: val('wf-condicion-laboral'),
              unidadOrganica: val('wf-unidad-organica'),
              activo: document.getElementById('wf-activo').checked
            };

            if (!payload.nombres) {
              Util.toast('Escribe los apellidos y nombres del trabajador.', 'warn');
              document.getElementById('wf-nombres').focus();
              return false;
            }

            if (payload.dni) {
              const duplicate = State.get().trabajadores.find(other =>
                other.id !== (editing && editing.id) &&
                String(other.dni || '').replace(/\D/g, '') === payload.dni.replace(/\D/g, '') &&
                payload.dni.replace(/\D/g, '')
              );
              if (duplicate) {
                const ok = await Util.confirm({
                  title: 'DNI ya registrado',
                  html: `<p class="modal-text">Ya existe un trabajador con el DNI <strong>${esc(payload.dni)}</strong>:<br><strong>${esc(duplicate.nombres)}</strong>.<br><br>¿Deseas guardarlo igualmente?</p>`,
                  confirmLabel: 'Guardar igualmente'
                });
                if (!ok) return false;
              }
            }

            if (editing) State.updateTrabajador(editing.id, payload);
            else State.addTrabajador(payload);

            await State.save();
            Util.toast(editing ? 'Trabajador actualizado.' : 'Trabajador registrado.', 'success');
            afterChange();
            return true;
          }
        }
      ]
    });
  }

  async function removeWorker(id) {
    const t = State.trabajador(id);
    if (!t) return;
    const usos = State.workerPlanillaCount(id);
    if (usos > 0) {
      Util.toast(`No se puede eliminar a ${t.nombres || 'este trabajador'} porque está incluido en ${usos} planilla${usos === 1 ? '' : 's'}. Quítalo primero de la planilla.`, 'error', 6000);
      return;
    }
    const ok = await Util.confirm({
      title: 'Eliminar trabajador',
      html: `<p class="modal-text">¿Deseas eliminar a <strong>${esc(t.nombres || 'este trabajador')}</strong>?<br><br>Esta acción no se puede deshacer.</p>`,
      confirmLabel: 'Eliminar',
      danger: true
    });
    if (!ok) return;
    State.removeTrabajador(id);
    await State.save();
    Util.toast('Trabajador eliminado.', 'success');
    afterChange();
  }

  async function importFlow(button) {
    if (button) button.disabled = true;
    let busy = null;
    try {
      busy = Util.blocking('Selecciona y leyendo el archivo de boletas…');
      const result = await window.api.importWorkers();
      if (busy) busy.close();
      busy = null;
      if (!result || result.canceled) return;

      let creados = 0;
      let actualizados = 0;
      let sinCambios = 0;
      (result.trabajadores || []).forEach(w => {
        const before = State.findTrabajador(w);
        const snapshot = before ? JSON.stringify(before) : '';
        const { trabajador, created } = State.upsertTrabajador(w, { overwrite: false });
        if (created) creados++;
        else if (trabajador && JSON.stringify(trabajador) !== snapshot) actualizados++;
        else sinCambios++;
      });

      await State.save();
      const partes = [`${creados} nuevo${creados === 1 ? '' : 's'}`, `${actualizados} actualizado${actualizados === 1 ? '' : 's'}`];
      if (sinCambios) partes.push(`${sinCambios} sin cambios`);
      Util.toast(`Importación completa: ${partes.join(', ')}.`, 'success', 6000);
      if (result.warnings && result.warnings.length) {
        Util.toast(result.warnings[0], 'warn', 7000);
      }
      afterChange();
    } catch (err) {
      console.error(err);
      Util.toast(err && err.message ? err.message : 'No se pudo importar el archivo de boletas.', 'error', 7000);
    } finally {
      if (busy) busy.close();
      if (button && button.isConnected) button.disabled = false;
    }
  }

  function afterChange() {
    if (App.getSection() === 'trabajadores' && document.getElementById('workers-list')) {
      renderList();
    } else {
      App.refresh();
    }
  }

  window.Views.Workers = {
    render,
    openForm,
    importFlow
  };
})();
