/* Vista de planillas y editor de trabajadores/conceptos. */
window.Views = window.Views || {};
(function () {
  const { icon, esc, formatMoney, periodLabel } = Util;

  let search = '';
  let sortMode = 'periodo-desc';
  let filterMes = '';
  let filterAnio = '';
  let editorFlush = null;

  function render(root, params) {
    if (params && params[0]) {
      renderEditor(root, params[0]);
    } else {
      renderList(root);
    }
  }

  function unmount() {
    if (editorFlush) {
      const flush = editorFlush;
      editorFlush = null;
      try { flush(); } catch (err) { console.error(err); }
    }
  }

  function renderList(root) {
    App.setTitle('Planillas', 'Crea, importa y administra las planillas de remuneraciones');
    App.setActions([
      { label: 'Boletas del mes', icon: 'receipt', variant: 'btn-outline', onClick: () => generateMonthBoletasFlow() },
      { label: 'Reporte PLAME', icon: 'spreadsheet', variant: 'btn-outline', onClick: () => exportPlameFlow() },
      { label: 'Importar carpeta', icon: 'upload', variant: 'btn-outline', onClick: ({ button }) => importFolderFlow(button) },
      { label: 'Importar planilla', icon: 'upload', variant: 'btn-outline', onClick: ({ button }) => importFlow(button) },
      { label: 'Nueva planilla', icon: 'plus', variant: 'btn-primary', onClick: () => openCreate() }
    ]);

    root.innerHTML = `
      <div class="card">
        <div class="card-pad section-head">
          <div>
            <h2>Planillas de remuneraciones</h2>
            <p id="planillas-count" class="small muted">Administra los períodos y genera las boletas de cada trabajador.</p>
          </div>
          <div class="actions">
            <div class="search-box">
              ${icon('search')}
              <input id="planilla-search" class="input" type="search" placeholder="Buscar por número o período" value="${esc(search)}">
            </div>
            <select id="planilla-sort" class="select input-sm" style="width:auto">
              <option value="periodo-desc"${sortMode === 'periodo-desc' ? ' selected' : ''}>Más recientes</option>
              <option value="periodo-asc"${sortMode === 'periodo-asc' ? ' selected' : ''}>Más antiguos</option>
              <option value="numero-asc"${sortMode === 'numero-asc' ? ' selected' : ''}>N° ascendente</option>
              <option value="numero-desc"${sortMode === 'numero-desc' ? ' selected' : ''}>N° descendente</option>
              <option value="neto-desc"${sortMode === 'neto-desc' ? ' selected' : ''}>Mayor neto</option>
              <option value="trab-desc"${sortMode === 'trab-desc' ? ' selected' : ''}>Más trabajadores</option>
            </select>
            <select id="planilla-filter-mes" class="select input-sm" style="width:auto">
              <option value="">Todos los meses</option>
              ${Util.MESES.map((m, i) => `<option value="${i + 1}"${String(filterMes) === String(i + 1) ? ' selected' : ''}>${m.charAt(0)}${m.slice(1).toLowerCase()}</option>`).join('')}
            </select>
            <select id="planilla-filter-anio" class="select input-sm" style="width:auto">
              <option value="">Todos los años</option>
              ${Array.from(new Set(State.sortedPlanillas().map(p => p.periodoAnio))).sort((a,b)=>b-a).map(y => `<option value="${y}"${String(filterAnio) === String(y) ? ' selected' : ''}>${y}</option>`).join('')}
            </select>
          </div>
        </div>
        <div id="planillas-list"></div>
      </div>
    `;

    const searchEl = document.getElementById('planilla-search');
    searchEl.addEventListener('input', () => {
      search = searchEl.value;
      renderRows();
    });
    const sortEl = document.getElementById('planilla-sort');
    if (sortEl) sortEl.addEventListener('change', () => {
      sortMode = sortEl.value;
      renderRows();
    });
    const filterMesEl = document.getElementById('planilla-filter-mes');
    if (filterMesEl) filterMesEl.addEventListener('change', () => {
      filterMes = filterMesEl.value;
      renderRows();
    });
    const filterAnioEl = document.getElementById('planilla-filter-anio');
    if (filterAnioEl) filterAnioEl.addEventListener('change', () => {
      filterAnio = filterAnioEl.value;
      renderRows();
    });

    const list = document.getElementById('planillas-list');
    list.addEventListener('click', (e) => {
      const editMeta = e.target.closest('[data-edit-meta]');
      if (editMeta) { openEditMeta(editMeta.dataset.editMeta); return; }
      const edit = e.target.closest('[data-edit-planilla]');
      if (edit) { App.navigate(`planillas/${edit.dataset.editPlanilla}`); return; }
      const boletas = e.target.closest('[data-boletas-planilla]');
      if (boletas) { App.navigate(`boletas/${boletas.dataset.boletasPlanilla}`); return; }
      const del = e.target.closest('[data-delete-planilla]');
      if (del) { removePlanilla(del.dataset.deletePlanilla); return; }
      if (e.target.closest('[data-new-planilla]')) openCreate();
      if (e.target.closest('[data-import-planilla]')) importFlow(e.target.closest('[data-import-planilla]'));
      if (e.target.closest('[data-import-folder]')) importFolderFlow(e.target.closest('[data-import-folder]'));
    });

    renderRows();
  }

  function renderRows() {
    const list = document.getElementById('planillas-list');
    if (!list) return;
    const all = State.sortedPlanillas();
    const q = Util.normalizeText(search);
    let planillas = q
      ? all.filter(p => Util.normalizeText(`${p.numero} ${periodLabel(p.periodoMes, p.periodoAnio)} ${p.tipoGasto}`).includes(q))
      : all.slice();
    if (filterMes) planillas = planillas.filter(p => String(p.periodoMes) === String(filterMes));
    if (filterAnio) planillas = planillas.filter(p => String(p.periodoAnio) === String(filterAnio));
    planillas = planillas.sort((a, b) => {
      const ta = State.calcPlanilla(a), tb = State.calcPlanilla(b);
      switch (sortMode) {
        case 'periodo-asc': {
          const pa = (Number(a.periodoAnio) || 0) * 100 + (Number(a.periodoMes) || 0);
          const pb = (Number(b.periodoAnio) || 0) * 100 + (Number(b.periodoMes) || 0);
          return pa - pb;
        }
        case 'numero-asc': return String(a.numero || '').localeCompare(String(b.numero || ''), 'es', { numeric: true });
        case 'numero-desc': return String(b.numero || '').localeCompare(String(a.numero || ''), 'es', { numeric: true });
        case 'neto-desc': return tb.neto - ta.neto;
        case 'trab-desc': return tb.count - ta.count;
        default: {
          const pa = (Number(a.periodoAnio) || 0) * 100 + (Number(a.periodoMes) || 0);
          const pb = (Number(b.periodoAnio) || 0) * 100 + (Number(b.periodoMes) || 0);
          if (pb !== pa) return pb - pa;
          return String(b.creadoEn || '').localeCompare(String(a.creadoEn || ''));
        }
      }
    });

    const countEl = document.getElementById('planillas-count');
    if (countEl) countEl.textContent = `${all.length} planilla${all.length === 1 ? '' : 's'} registrada${all.length === 1 ? '' : 's'} · ${planillas.length} visible${planillas.length === 1 ? '' : 's'}`;

    if (!planillas.length) {
      list.innerHTML = `<div class="empty">
        <div class="empty-ico">${icon('file-text')}</div>
        <h3>${all.length ? 'Sin resultados' : 'Aún no hay planillas'}</h3>
        <p>${all.length
          ? 'No hay planillas que coincidan con la búsqueda.'
          : 'Crea una planilla desde cero o importa tu archivo de Excel para empezar.'}</p>
        <div class="flex gap-2" style="justify-content:center">
          <button type="button" class="btn btn-primary" data-new-planilla>${icon('plus')}Nueva planilla</button>
          <button type="button" class="btn btn-outline" data-import-planilla>${icon('upload')}Importar planilla</button>
          <button type="button" class="btn btn-outline" data-import-folder>${icon('folder')}Importar carpeta</button>
        </div>
      </div>`;
      return;
    }

    const rows = planillas.map((p, index) => {
      const t = State.calcPlanilla(p);
      return `<tr>
        <td class="num muted">${index + 1}</td>
        <td>
          <div class="strong">${esc(p.numero || 'Sin número')}</div>
          <div class="small muted">${esc(p.tipoGasto || 'Planilla de remuneraciones')}</div>
        </td>
        <td>${esc(periodLabel(p.periodoMes, p.periodoAnio))}</td>
        <td class="num">${t.count}</td>
        <td class="num">${esc(formatMoney(t.ingresos))}</td>
        <td class="num">${esc(formatMoney(t.descuentos))}</td>
        <td class="num strong">${esc(formatMoney(t.neto))}</td>
        <td>
          <div class="actions">
            <button type="button" class="btn btn-outline btn-xs" data-edit-planilla="${esc(p.id)}">${icon('edit')} Editar</button>
            <button type="button" class="btn btn-ghost btn-xs" data-edit-meta="${esc(p.id)}" title="Editar datos generales">${icon('settings')} Datos</button>
            <button type="button" class="btn btn-outline btn-xs" data-boletas-planilla="${esc(p.id)}">${icon('receipt')} Boletas</button>
            <button type="button" class="btn btn-danger btn-xs" data-delete-planilla="${esc(p.id)}" title="Eliminar planilla">${icon('trash')}</button>
          </div>
        </td>
      </tr>`;
    }).join('');

    list.innerHTML = `<div class="table-wrap" style="border-left:0;border-right:0;border-bottom:0;border-radius:0">
      <table class="data">
        <thead><tr>
          <th>#</th><th>N° Planilla</th><th>Período</th><th class="right">Trabajadores</th><th class="right">Ingresos</th><th class="right">Descuentos</th><th class="right">Neto</th><th></th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }

  function input(opts) {
    return `<div class="field${opts.span ? ' span-2' : ''}">
      <label class="label" for="${opts.id}">${esc(opts.label)}${opts.required ? '<span class="req">*</span>' : ''}</label>
      <input id="${opts.id}" class="input" type="${opts.type || 'text'}" value="${esc(opts.value === null || opts.value === undefined ? '' : opts.value)}"
        ${opts.placeholder ? `placeholder="${esc(opts.placeholder)}"` : ''}
        ${opts.min !== undefined ? `min="${esc(opts.min)}"` : ''}
        ${opts.max !== undefined ? `max="${esc(opts.max)}"` : ''}
        ${opts.step ? `step="${esc(opts.step)}"` : ''}>
      ${opts.hint ? `<div class="hint">${esc(opts.hint)}</div>` : ''}
    </div>`;
  }

  function select(opts) {
    return `<div class="field${opts.span ? ' span-2' : ''}">
      <label class="label" for="${opts.id}">${esc(opts.label)}</label>
      <select id="${opts.id}" class="select">${opts.optionsHtml}</select>
      ${opts.hint ? `<div class="hint">${esc(opts.hint)}</div>` : ''}
    </div>`;
  }

  function openCreate() {
    const now = new Date();
    const mes = now.getMonth() + 1;
    const anio = now.getFullYear();
    const cfg = State.config();
    const defaults = cfg.planillaDefaults || {};
    const sugerido = State.suggestPlanillaNumber(mes, anio);

    const body = `<form id="planilla-form" autocomplete="off" novalidate>
      <div class="form-section-title">${icon('file-text')} Datos de la nueva planilla</div>
      <div class="form-grid-3">
        ${input({ id: 'pf-numero', label: 'N° de planilla', value: sugerido, required: true, hint: 'Puedes cambiarlo si tu numeración es distinta.' })}
        ${select({ id: 'pf-mes', label: 'Mes', optionsHtml: Util.monthOptions(mes) })}
        ${input({ id: 'pf-anio', label: 'Año', value: anio, type: 'number', min: '2000', max: '2100' })}
        ${input({ id: 'pf-fecha', label: 'Fecha de emisión', value: Util.todayISO(), type: 'date' })}
        ${input({ id: 'pf-tipo-gasto', label: 'Tipo de gasto', value: defaults.tipoGasto || 'CAS FUNCIONAMIENTO' })}
        ${input({ id: 'pf-regimen', label: 'Régimen laboral', value: defaults.regimenLaboral || 'D.LEG. N° 1057 (CAS)' })}
        ${input({ id: 'pf-meta', label: 'Meta presupuestal', value: defaults.meta || '11' })}
        ${input({ id: 'pf-unidad', label: 'Unidad orgánica', value: defaults.unidadOrganica || '' })}
        ${input({ id: 'pf-rubro', label: 'Rubro de financiamiento', value: defaults.rubro || '07-A FONDO DE COMPENSACIÓN MUNICIPAL', span: true })}
      </div>
      <div class="hint mt-1">Después de crearla podrás agregar trabajadores y editar todos los montos.</div>
    </form>`;

    Util.modal({
      title: 'Nueva planilla',
      subtitle: 'Registra el período y los datos generales de la planilla.',
      size: 'lg',
      body,
      actions: [
        { label: 'Cancelar', variant: 'btn-ghost' },
        {
          label: 'Crear planilla',
          icon: 'plus',
          variant: 'btn-primary',
          onClick: async () => {
            const val = (id) => {
              const el = document.getElementById(id);
              return el ? String(el.value || '').trim() : '';
            };
            const numero = val('pf-numero');
            const periodoMes = Number(val('pf-mes'));
            const periodoAnio = Number(val('pf-anio'));
            if (!numero) {
              Util.toast('Escribe el número de planilla.', 'warn');
              document.getElementById('pf-numero').focus();
              return false;
            }
            if (!periodoMes || !periodoAnio || periodoAnio < 2000 || periodoAnio > 2100) {
              Util.toast('Revisa el mes y el año de la planilla.', 'warn');
              return false;
            }
            if (State.planillaNumberExists(numero)) {
              const ok = await Util.confirm({
                title: 'Número de planilla repetido',
                html: `<p class="modal-text">Ya existe una planilla con el número <strong>${esc(numero)}</strong>.<br><br>¿Deseas crearla de todos modos?</p>`,
                confirmLabel: 'Crear igualmente'
              });
              if (!ok) return false;
            }

            const planilla = State.createPlanilla({
              numero,
              periodoMes,
              periodoAnio,
              fechaEmision: val('pf-fecha') || Util.todayISO(),
              tipoGasto: val('pf-tipo-gasto'),
              regimenLaboral: val('pf-regimen'),
              meta: val('pf-meta'),
              unidadOrganica: val('pf-unidad'),
              rubro: val('pf-rubro')
            });
            State.addPlanilla(planilla);
            await State.save();
            Util.toast('Planilla creada. Ahora agrega a los trabajadores.', 'success');
            App.navigate(`planillas/${planilla.id}`);
            return true;
          }
        }
      ]
    });
  }

  async function importFlow(button) {
    if (button) button.disabled = true;
    let busy = null;
    try {
      busy = Util.blocking('Selecciona y leyendo la planilla de Excel…');
      const result = await window.api.importPlanilla();
      if (busy) busy.close();
      busy = null;
      if (!result || result.canceled) return;

      const dataPlanilla = result.planilla || {};
      const workers = result.trabajadores || [];
      if (!workers.length) {
        Util.toast('La planilla no contiene trabajadores para importar.', 'warn');
        return;
      }

      if (State.planillaNumberExists(dataPlanilla.numero)) {
        const ok = await Util.confirm({
          title: 'Número de planilla repetido',
          html: `<p class="modal-text">Ya existe una planilla con el número <strong>${esc(dataPlanilla.numero)}</strong>.<br><br>¿Deseas importarla de todos modos? Puedes cambiar el número después.</p>`,
          confirmLabel: 'Importar igualmente'
        });
        if (!ok) return;
      }

      const entries = workers.map((item, index) => {
        const { trabajador } = State.upsertTrabajador(item.trabajador || {}, { overwrite: true });
        const pw = item.planillaWorker || {};
        return {
          id: State.uid('item'),
          trabajadorId: trabajador.id,
          numeroBoleta: String(dataPlanilla.numero || ''),
          diasLaborados: pw.diasLaborados === undefined || pw.diasLaborados === null ? '' : pw.diasLaborados,
          diasNoLaborados: pw.diasNoLaborados === undefined || pw.diasNoLaborados === null ? '' : pw.diasNoLaborados,
          periodoVacacional: pw.periodoVacacional || '',
          diasSubsidiados: pw.diasSubsidiados === undefined || pw.diasSubsidiados === null ? '' : pw.diasSubsidiados,
          ingresos: Array.isArray(pw.ingresos) && pw.ingresos.length ? Util.clone(pw.ingresos) : [{ concepto: 'REMUNERACIÓN', importe: 0 }],
          descuentos: Array.isArray(pw.descuentos) ? Util.clone(pw.descuentos) : [],
          aportes: Array.isArray(pw.aportes) ? Util.clone(pw.aportes) : [],
          observaciones: pw.observaciones || ''
        };
      });

      const planilla = State.createPlanilla({
        numero: dataPlanilla.numero,
        periodoMes: dataPlanilla.periodoMes,
        periodoAnio: dataPlanilla.periodoAnio,
        fechaEmision: dataPlanilla.fechaEmision,
        tipoGasto: dataPlanilla.tipoGasto,
        regimenLaboral: dataPlanilla.regimenLaboral,
        meta: dataPlanilla.meta,
        rubro: dataPlanilla.rubro,
        unidadOrganica: dataPlanilla.unidadOrganica,
        observaciones: dataPlanilla.observaciones,
        trabajadores: entries
      });
      State.addPlanilla(planilla);
      await State.save();

      Util.toast(`Planilla ${planilla.numero} importada con ${entries.length} trabajador${entries.length === 1 ? '' : 'es'}.`, 'success', 6000);
      if (result.warnings && result.warnings.length) {
        Util.toast(result.warnings[0], 'warn', 8000);
      }
      App.navigate(`planillas/${planilla.id}`);
    } catch (err) {
      console.error(err);
      Util.toast(err && err.message ? err.message : 'No se pudo importar la planilla.', 'error', 8000);
    } finally {
      if (busy) busy.close();
      if (button && button.isConnected) button.disabled = false;
    }
  }



  async function importFolderFlow(button) {
    if (button) button.disabled = true;
    let busy = null;
    try {
      busy = Util.blocking('Selecciona la carpeta con las planillas…');
      const result = await window.api.importFolder();
      if (busy) { busy.close(); busy = null; }
      if (!result || result.canceled) return;
      const parsed = Array.isArray(result.parsed) ? result.parsed : [];
      if (!parsed.length) {
        Util.toast('No se encontraron archivos Excel en la carpeta.', 'warn');
        return;
      }

      // Agrupar por mes para evitar mezclar períodos.
      const groups = new Map();
      parsed.forEach(r => {
        const key = r && r.ok && r.planilla ? `${r.planilla.periodoMes}-${r.planilla.periodoAnio}` : 'sin-periodo';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(r);
      });

      // Modal de selección de meses.
      const groupEntries = Array.from(groups.entries()).sort((a, b) => {
        const [ma, ya] = a[0].split('-').map(Number);
        const [mb, yb] = b[0].split('-').map(Number);
        return (yb * 100 + (mb || 0)) - (ya * 100 + (ma || 0));
      });

      const body = `<p class="modal-text">Se encontraron ${parsed.length} archivo(s) en ${groups.size} período(s). Selecciona los meses que deseas importar.</p>
        <div class="pick-list" style="max-height:260px">
          ${groupEntries.map(([key, items]) => {
            const okCount = items.filter(r => r && r.ok).length;
            const label = key === 'sin-periodo' ? 'Sin período detectado' : Util.periodLabel(Number(key.split('-')[0]), Number(key.split('-')[1]));
            return `<label class="pick-row">
              <input type="checkbox" class="checkbox" data-month-key="${esc(key)}" checked>
              <span class="pick-main">
                <span class="pick-name">${esc(label)}</span>
                <span class="pick-meta">${items.length} archivo(s) · ${okCount} válido(s)</span>
              </span>
            </label>`;
          }).join('')}
        </div>`;

      const modalRef = Util.modal({
        title: 'Seleccionar meses a importar',
        size: 'lg',
        body,
        actions: [
          { label: 'Cancelar', variant: 'btn-ghost' },
          {
            label: 'Importar seleccionados', icon: 'upload', variant: 'btn-primary',
            onClick: async () => {
              const checkedKeys = Array.from(document.querySelectorAll('[data-month-key]:checked')).map(el => el.dataset.monthKey);
              if (!checkedKeys.length) {
                Util.toast('Selecciona al menos un mes.', 'warn');
                return false;
              }
              modalRef.close();
              await processImport(parsed.filter(r => {
                const key = r && r.ok && r.planilla ? `${r.planilla.periodoMes}-${r.planilla.periodoAnio}` : 'sin-periodo';
                return checkedKeys.includes(key);
              }));
              return true;
            }
          }
        ]
      });
      if (!modalRef) return;
    } catch (err) {
      console.error(err);
      Util.toast(err && err.message ? err.message : 'No se pudo importar la carpeta.', 'error', 8000);
    } finally {
      if (button && button.isConnected) button.disabled = false;
    }
  }

  async function processImport(selected) {
    let busy = Util.blocking('Importando planillas…');
    let imported = 0, failed = 0, skipped = 0;
    let firstError = '';
    const failedNames = [];
    const importedNumbers = [];
    for (const r of selected) {
      if (!r || !r.ok) { failed++; failedNames.push(`${(r && r.file ? r.file.split(/[\\/]/).pop() : 'archivo')}: ${r && r.error ? r.error : 'Error desconocido'}`); if (!firstError) firstError = r && r.error ? r.error : 'Error desconocido'; continue; }
      const dataPlanilla = r.planilla || {};
      const workers = r.trabajadores || [];
      if (!workers.length) { skipped++; failedNames.push(`${(r.file || '').split(/[\\/]/).pop()}: sin trabajadores detectados`); continue; }

      const entries = workers.map(item => {
        const { trabajador } = State.upsertTrabajador(item.trabajador || {}, { overwrite: true });
        const pw = item.planillaWorker || {};
        return {
          id: State.uid('item'),
          trabajadorId: trabajador.id,
          numeroBoleta: String(dataPlanilla.numero || ''),
          diasLaborados: pw.diasLaborados === undefined || pw.diasLaborados === null ? '' : pw.diasLaborados,
          diasNoLaborados: pw.diasNoLaborados === undefined || pw.diasNoLaborados === null ? '' : pw.diasNoLaborados,
          periodoVacacional: pw.periodoVacacional || '',
          diasSubsidiados: pw.diasSubsidiados === undefined || pw.diasSubsidiados === null ? '' : pw.diasSubsidiados,
          ingresos: Array.isArray(pw.ingresos) && pw.ingresos.length ? Util.clone(pw.ingresos) : [{ concepto: 'REMUNERACIÓN', importe: 0 }],
          descuentos: Array.isArray(pw.descuentos) ? Util.clone(pw.descuentos) : [],
          aportes: Array.isArray(pw.aportes) ? Util.clone(pw.aportes) : [],
          observaciones: pw.observaciones || ''
        };
      });

      const planilla = State.createPlanilla({
        numero: dataPlanilla.numero,
        periodoMes: dataPlanilla.periodoMes,
        periodoAnio: dataPlanilla.periodoAnio,
        fechaEmision: dataPlanilla.fechaEmision,
        tipoGasto: dataPlanilla.tipoGasto,
        regimenLaboral: dataPlanilla.regimenLaboral,
        meta: dataPlanilla.meta,
        rubro: dataPlanilla.rubro,
        unidadOrganica: dataPlanilla.unidadOrganica,
        observaciones: dataPlanilla.observaciones,
        trabajadores: entries
      });
      State.addPlanilla(planilla);
      importedNumbers.push(planilla.numero || '(sin número)');
      imported++;
    }

    await State.save();
    busy.close(); busy = null;
    const totalProblems = failed + skipped;
    Util.toast(`Importación terminada: ${imported} planilla(s) importada(s)${totalProblems ? `, ${totalProblems} con problemas` : ''}.`, imported ? 'success' : 'warn', 6000);
    if (importedNumbers.length) {
      Util.modal({
        title: `Planillas importadas (${importedNumbers.length})`,
        size: 'lg',
        body: `<p class="modal-text">Se importaron ${importedNumbers.length} planilla(s).</p>
          <ul class="file-list" style="max-height:260px;overflow:auto">${importedNumbers.map(n => `<li>${esc(n)}</li>`).join('')}</ul>`,
        actions: [{ label: 'Cerrar', variant: 'btn-ghost' }]
      });
    }
    if (failedNames.length) {
      Util.modal({
        title: 'Archivos con problemas',
        size: 'lg',
        body: `<ul class="file-list">${failedNames.map(n => `<li>${esc(n)}</li>`).join('')}</ul>`,
        actions: [{ label: 'Cerrar', variant: 'btn-ghost' }]
      });
    }
    App.refresh();
  }


  async function exportPlameFlow() {
    const now = new Date();
    const body = `<div class="form-grid">
      <div class="field"><label class="label">Mes</label><select id="plame-mes" class="select">${Util.monthOptions(now.getMonth() + 1)}</select></div>
      <div class="field"><label class="label">Año</label><input id="plame-anio" class="input" type="number" min="2000" max="2100" value="${now.getFullYear()}"></div>
      <div class="field span-2"><label class="label">Régimen laboral</label><select id="plame-regimen" class="select">
        <option value="">Todos los regímenes</option>
        ${Array.from(new Set(State.sortedPlanillas().map(p => p.regimenLaboral).filter(Boolean))).map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('')}
      </select></div>
    </div>`;
    const modalRef = Util.modal({
      title: 'Reporte PLAME (Control de pagos)',
      subtitle: 'Genera un Excel con el formato de control de pagos para el mes seleccionado.',
      size: 'md',
      body,
      actions: [
        { label: 'Cancelar', variant: 'btn-ghost' },
        {
          label: 'Generar reporte', icon: 'download', variant: 'btn-primary',
          onClick: async () => {
            const mes = Number(document.getElementById('plame-mes').value);
            const anio = Number(document.getElementById('plame-anio').value);
            const regimen = document.getElementById('plame-regimen').value;
            let planillas = State.sortedPlanillas().filter(p => Number(p.periodoMes) === mes && Number(p.periodoAnio) === anio);
            if (regimen) planillas = planillas.filter(p => p.regimenLaboral === regimen);
            if (!planillas.length) { Util.toast('No hay planillas para ese período.', 'warn'); return false; }
            // Enriquecer entries con cálculos y nombres.
            planillas.forEach(p => {
              (p.trabajadores || []).forEach(e => {
                e._calc = State.calcEntry(e);
                const t = State.trabajador(e.trabajadorId);
                e._nombre = t ? t.nombres : '';
              });
            });
            const busy = Util.blocking('Generando reporte PLAME…');
            try {
              const result = await window.api.exportPlame({ planillas, mes, anio, defaultFileName: `Reporte_PLAME_${mes}_${anio}.xlsx` });
              busy.close();
              if (!result || result.canceled) return false;
              Util.toast('Reporte PLAME generado.', 'success');
              setTimeout(() => {
                const list = result.filePath ? [result.filePath] : [];
                if (list.length) window.api.openPath(list[0]);
              }, 60);
              return true;
            } catch (err) {
              busy.close();
              Util.toast(err && err.message ? err.message : 'No se pudo generar el reporte.', 'error');
              return false;
            }
          }
        }
      ]
    });
  }


  async function generateMonthBoletasFlow() {
    const now = new Date();
    const body = `<div class="form-grid">
      <div class="field"><label class="label">Mes</label><select id="mb-mes" class="select">${Util.monthOptions(now.getMonth() + 1)}</select></div>
      <div class="field"><label class="label">Año</label><input id="mb-anio" class="input" type="number" min="2000" max="2100" value="${now.getFullYear()}"></div>
    </div>
    <p class="hint mt-2">Se generarán las boletas de todas las planillas del período seleccionado en un solo PDF.</p>`;
    const modalRef = Util.modal({
      title: 'Generar boletas del mes',
      size: 'md',
      body,
      actions: [
        { label: 'Cancelar', variant: 'btn-ghost' },
        {
          label: 'Generar', icon: 'download', variant: 'btn-primary',
          onClick: async () => {
            const mes = Number(document.getElementById('mb-mes').value);
            const anio = Number(document.getElementById('mb-anio').value);
            const planillas = State.sortedPlanillas().filter(p => Number(p.periodoMes) === mes && Number(p.periodoAnio) === anio);
            if (!planillas.length) { Util.toast('No hay planillas para ese período.', 'warn'); return false; }
            // Validar numeración.
            for (const p of planillas) {
              if (!p.trabajadores.length) continue;
              const missing = State.missingNumbers(p);
              if (missing.length) { Util.toast(`Falta N° de boleta en planilla ${p.numero}.`, 'warn'); return false; }
              const conflicts = State.numberConflicts(p);
              if (conflicts.length) { Util.toast(`Numeración repetida en planilla ${p.numero}.`, 'error'); return false; }
            }
            await flush();
            let allBoletas = [];
            planillas.forEach(p => {
              const workerTid = (window.Auth && Auth.isWorker()) ? (Auth.currentUser().trabajadorId || '') : '';
              const vp = workerTid ? Object.assign({}, p, { trabajadores: (p.trabajadores || []).filter(e => e.trabajadorId === workerTid) }) : p;
              allBoletas = allBoletas.concat(State.buildBoletas(vp));
            });
            if (!allBoletas.length) { Util.toast('No hay boletas para generar.', 'warn'); return false; }
            const busy = Util.blocking('Generando boletas del mes…');
            try {
              const result = await window.api.generatePdf({
                boletas: allBoletas,
                config: State.config(),
                mode: 'combined',
                defaultFileName: `Boletas_${mes}_${anio}.pdf`
              });
              busy.close();
              if (!result || result.canceled) return false;
              Util.toast(`${allBoletas.length} boleta(s) generada(s).`, 'success', 5000);
              if (result.files && result.files.length) setTimeout(() => window.api.openPath(result.files[0]), 60);
              return true;
            } catch (err) {
              busy.close();
              Util.toast(err && err.message ? err.message : 'No se pudo generar el PDF.', 'error');
              return false;
            }
          }
        }
      ]
    });
  }


  async function openEditMeta(planillaId) {
    const planilla = State.planilla(planillaId);
    if (!planilla) return;
    const body = `<form id="meta-form" autocomplete="off">
      <div class="form-grid">
        <div class="field"><label class="label">N° de planilla</label><input class="input" id="m-numero" value="${esc(planilla.numero)}"></div>
        <div class="field"><label class="label">Régimen laboral</label><input class="input" id="m-regimen" value="${esc(planilla.regimenLaboral || '')}"></div>
        <div class="field"><label class="label">Meta presupuestal</label><input class="input" id="m-meta" value="${esc(planilla.meta || '')}"></div>
        <div class="field"><label class="label">Unidad orgánica</label><input class="input" id="m-unidad" value="${esc(planilla.unidadOrganica || '')}"></div>
        <div class="field span-2"><label class="label">Rubro de financiamiento</label><input class="input" id="m-rubro" value="${esc(planilla.rubro || '')}"></div>
        <div class="field span-2"><label class="label">Tipo de gasto</label><input class="input" id="m-tipo" value="${esc(planilla.tipoGasto || '')}"></div>
      </div>
    </form>`;
    const modalRef = Util.modal({
      title: 'Editar datos generales',
      subtitle: `Planilla ${planilla.numero}`,
      size: 'lg',
      body,
      actions: [
        { label: 'Cancelar', variant: 'btn-ghost' },
        {
          label: 'Guardar', icon: 'save', variant: 'btn-primary',
          onClick: async () => {
            planilla.numero = String(document.getElementById('m-numero').value || '').trim() || planilla.numero;
            planilla.regimenLaboral = String(document.getElementById('m-regimen').value || '').trim();
            planilla.meta = String(document.getElementById('m-meta').value || '').trim();
            planilla.unidadOrganica = String(document.getElementById('m-unidad').value || '').trim();
            planilla.rubro = String(document.getElementById('m-rubro').value || '').trim();
            planilla.tipoGasto = String(document.getElementById('m-tipo').value || '').trim();
            planilla.actualizadoEn = new Date().toISOString();
            await State.save();
            Util.toast('Datos actualizados.', 'success');
            App.refresh();
            return true;
          }
        }
      ]
    });
  }

  function entryField(entry, field, label, opts = {}) {
    const value = entry[field] === null || entry[field] === undefined ? '' : entry[field];
    return `<div class="field">
      <label class="label">${esc(label)}</label>
      <input class="input input-sm" data-entry-field="${field}" type="${opts.type || 'text'}"
        value="${esc(value)}"${opts.step ? ` step="${esc(opts.step)}"` : ''}${opts.min !== undefined ? ` min="${esc(opts.min)}"` : ''}
        ${opts.placeholder ? ` placeholder="${esc(opts.placeholder)}"` : ''}>
    </div>`;
  }

  function conceptRow(item, block, index) {
    return `<div class="concept-row" data-index="${index}">
      <input class="input" data-item-field="concepto" value="${esc(item.concepto || '')}" placeholder="Concepto">
      <input class="input" data-item-field="importe" type="number" step="0.01" min="0" value="${item.importe ? Number(item.importe).toFixed(2) : ''}" placeholder="0.00">
      <button type="button" class="btn-del" data-del-concept="${block}" title="Quitar concepto">${icon('x')}</button>
    </div>`;
  }

  function conceptBlock(entry, block, title) {
    const items = entry[block] || [];
    const total = Util.sum(items);
    return `<div class="concept-block" data-block="${block}">
      <div class="concept-title">
        <span>${esc(title)}</span>
        <span class="total" data-block-total="${block}">${esc(formatMoney(total))}</span>
      </div>
      <div class="concept-rows">
        ${items.length ? items.map((item, i) => conceptRow(item, block, i)).join('') : '<div class="concept-empty">Sin conceptos</div>'}
      </div>
      <button type="button" class="add-concept" data-add-concept="${block}">${icon('plus')} Agregar concepto</button>
    </div>`;
  }

  function workerCard(entry, index) {
    const t = State.trabajador(entry.trabajadorId);
    const missing = !t;
    const name = t ? (t.nombres || '(Sin nombre)') : '(Trabajador no encontrado)';
    const totals = State.calcEntry(entry);
    const meta = t
      ? [t.dni ? `DNI ${t.dni}` : '', t.cargo || '', t.regimenPensionario || ''].filter(Boolean).join(' · ')
      : 'Este trabajador ya no existe en la base de datos.';
    return `<article class="worker-card card${missing ? ' worker-missing' : ''}" data-entry-id="${esc(entry.id)}">
      <div class="worker-card-head">
        <div style="min-width:0">
          <div class="worker-name">${index + 1}. ${esc(name)}</div>
          <div class="worker-meta">${esc(meta)}</div>
        </div>
        <div class="worker-tools">
          <button type="button" class="btn btn-danger btn-xs" data-remove-entry="${esc(entry.id)}">${icon('trash')} Quitar</button>
        </div>
      </div>

      <div class="worker-fields">
        ${entryField(entry, 'numeroBoleta', 'N° de boleta', { placeholder: '0001-2026' })}
        ${entryField(entry, 'diasLaborados', 'Días laborados', { type: 'number', min: '0', step: '0.5' })}
        ${entryField(entry, 'diasNoLaborados', 'Días no laborados', { type: 'number', min: '0', step: '0.5' })}
        ${entryField(entry, 'periodoVacacional', 'Período vacacional', { placeholder: 'Opcional' })}
        ${entryField(entry, 'diasSubsidiados', 'Días subsidiados', { type: 'number', min: '0', step: '0.5' })}
      </div>

      <div class="concept-grid">
        ${conceptBlock(entry, 'ingresos', 'INGRESOS')}
        ${conceptBlock(entry, 'descuentos', 'DESCUENTOS')}
        ${conceptBlock(entry, 'aportes', 'APORTES')}
      </div>

      <div class="worker-foot">
        <span>Ingresos: <strong data-card-total="ingresos">${esc(formatMoney(totals.ingresos))}</strong></span>
        <span>Descuentos: <strong data-card-total="descuentos">${esc(formatMoney(totals.descuentos))}</strong></span>
        <span>Aportes: <strong data-card-total="aportes">${esc(formatMoney(totals.aportes))}</strong></span>
        <span class="worker-neto">Neto: <strong data-card-total="neto">${esc(formatMoney(totals.neto))}</strong></span>
      </div>
    </article>`;
  }

  function renderEditor(root, id) {
    const planilla = State.planilla(id);
    if (!planilla) {
      Util.toast('La planilla ya no existe.', 'error');
      App.navigate('planillas');
      return;
    }

    App.setTitle(`Planilla N° ${planilla.numero}`, `${periodLabel(planilla.periodoMes, planilla.periodoAnio)} · ${planilla.trabajadores.length} trabajador${planilla.trabajadores.length === 1 ? '' : 'es'}`);

    const save = () => flush();
    App.setActions([
      {
        label: 'Volver', icon: 'chevron-left', variant: 'btn-outline',
        onClick: async () => { await save(); App.navigate('planillas'); }
      },
      {
        label: 'Vista previa', icon: 'eye', variant: 'btn-outline',
        onClick: async () => { await save(); window.Views.Boletas.openPreview(planilla.id); }
      },
      {
        label: 'Generar boletas', icon: 'receipt', variant: 'btn-primary',
        onClick: async () => { await save(); App.navigate(`boletas/${planilla.id}`); }
      }
    ]);

    const totals = State.calcPlanilla(planilla);
    root.innerHTML = `<div id="planilla-editor">
      <div class="planilla-layout">
        <div class="stack">
          <div class="card card-pad">
            <div class="section-head">
              <div>
                <h2>Datos de la planilla</h2>
                <p>La numeración y el período se pueden modificar en cualquier momento.</p>
              </div>
            </div>
            <div class="form-grid-4">
              <div class="field">
                <label class="label">N° de planilla</label>
                <input class="input" data-planilla-field="numero" value="${esc(planilla.numero)}">
              </div>
              <div class="field">
                <label class="label">Mes</label>
                <select class="select" data-planilla-field="periodoMes">${Util.monthOptions(planilla.periodoMes)}</select>
              </div>
              <div class="field">
                <label class="label">Año</label>
                <input class="input" data-planilla-field="periodoAnio" type="number" min="2000" max="2100" value="${esc(planilla.periodoAnio)}">
              </div>
              <div class="field">
                <label class="label">Fecha de emisión</label>
                <input class="input" data-planilla-field="fechaEmision" type="date" value="${esc(planilla.fechaEmision || '')}">
              </div>
              <div class="field">
                <label class="label">Tipo de gasto</label>
                <input class="input" data-planilla-field="tipoGasto" value="${esc(planilla.tipoGasto || '')}">
              </div>
              <div class="field">
                <label class="label">Régimen laboral</label>
                <input class="input" data-planilla-field="regimenLaboral" value="${esc(planilla.regimenLaboral || '')}">
              </div>
              <div class="field">
                <label class="label">Meta presupuestal</label>
                <input class="input" data-planilla-field="meta" value="${esc(planilla.meta || '')}">
              </div>
              <div class="field">
                <label class="label">Unidad orgánica</label>
                <input class="input" data-planilla-field="unidadOrganica" value="${esc(planilla.unidadOrganica || '')}">
              </div>
              <div class="field span-2">
                <label class="label">Rubro de financiamiento</label>
                <input class="input" data-planilla-field="rubro" value="${esc(planilla.rubro || '')}">
              </div>
              <div class="field span-2">
                <label class="label">Observaciones</label>
                <input class="input" data-planilla-field="observaciones" value="${esc(planilla.observaciones || '')}" placeholder="Opcional">
              </div>
            </div>
          </div>

          <div class="card card-pad">
            <div class="section-head">
              <div>
                <h2>Trabajadores de la planilla</h2>
                <p><span data-worker-count>${planilla.trabajadores.length}</span> trabajador${planilla.trabajadores.length === 1 ? '' : 'es'} incluido${planilla.trabajadores.length === 1 ? '' : 's'}.</p>
              </div>
              <button type="button" class="btn btn-outline btn-sm" id="add-workers-btn">${icon('user-plus')} Agregar trabajadores</button>
            </div>
            <div id="worker-cards" class="stack">
              ${planilla.trabajadores.length
                ? planilla.trabajadores.map((entry, i) => workerCard(entry, i)).join('')
                : `<div class="empty">
                    <div class="empty-ico">${icon('users')}</div>
                    <h3>Esta planilla aún no tiene trabajadores</h3>
                    <p>Agrega a los trabajadores registrados. Si ya estuvieron en una planilla anterior, se copiarán sus conceptos automáticamente.</p>
                    <button type="button" class="btn btn-primary" data-add-workers-empty>${icon('user-plus')}Agregar trabajadores</button>
                  </div>`}
            </div>
          </div>
        </div>

        <div class="stack">
        <div class="card summary-card" id="planilla-summary">
          <div class="summary-title">Resumen de la planilla</div>
          <div class="save-indicator" data-save-badge="saved">
            <span class="save-dot"></span><span data-save-text>Guardado</span>
          </div>
          <div class="summary-row"><span>Período</span><span class="val" data-summary-periodo>${esc(periodLabel(planilla.periodoMes, planilla.periodoAnio))}</span></div>
          <div class="summary-row"><span>Trabajadores</span><span class="val" data-summary-workers>${totals.count}</span></div>
          <div class="summary-row"><span>Total ingresos</span><span class="val" data-summary-total="ingresos">${esc(formatMoney(totals.ingresos))}</span></div>
          <div class="summary-row"><span>Total descuentos</span><span class="val" data-summary-total="descuentos">${esc(formatMoney(totals.descuentos))}</span></div>
          <div class="summary-row"><span>Total aportes</span><span class="val" data-summary-total="aportes">${esc(formatMoney(totals.aportes))}</span></div>
          <div class="summary-total">
            <div class="lbl">Neto a pagar</div>
            <div class="amount" data-summary-total="neto">${esc(formatMoney(totals.neto))}</div>
          </div>
          <div class="summary-actions">
            <button type="button" class="btn btn-primary" id="summary-add">${icon('user-plus')} Agregar trabajadores</button>
            <button type="button" class="btn btn-outline" id="summary-generate">${icon('receipt')} Generar boletas</button>
            <button type="button" class="btn btn-outline" id="summary-excel">${icon('spreadsheet')} Exportar Excel</button>
          </div>
          <div class="hint mt-2">Los cambios se guardan automáticamente en esta computadora.</div>
        </div>
         <div class="card card-pad" id="plame-panel">
           <div class="section-head">
             <div>
               <h2>Reporte PLAME</h2>
               <p>Control de pagos del período (editable).</p>
             </div>
           </div>
           <div class="table-wrap" style="max-height:260px">
             <table class="data">
               <thead><tr><th>Trabajador</th><th class="right">Neto</th><th>AFP (fecha)</th></tr></thead>
               <tbody>
                 ${planilla.trabajadores.map(e => {
                   const t = State.trabajador(e.trabajadorId);
                   const calc = State.calcEntry(e);
                   return `<tr>
                     <td class="truncate">${esc(t ? t.nombres : '')}</td>
                     <td class="num">${esc(formatMoney(calc.neto))}</td>
                     <td><input class="input input-sm" data-plame-field="fechaPagoAFP" data-entry-id="${esc(e.id)}" type="date" value="${esc(e.fechaPagoAFP || '')}"></td>
                   </tr>`;
                 }).join('')}
               </tbody>
             </table>
           </div>
           <div class="actions mt-2">
             <button type="button" class="btn btn-outline btn-sm" id="plame-export">${icon('download')} Exportar PLAME</button>
           </div>
         </div>
      </div>
    </div>`;

    const editor = document.getElementById('planilla-editor');

    const cardFor = (target) => {
      const card = target.closest('[data-entry-id]');
      if (!card) return null;
      const entry = planilla.trabajadores.find(e => e.id === card.dataset.entryId);
      return entry ? { card, entry } : null;
    };

    editor.addEventListener('input', (e) => {
      const planillaField = e.target.closest('[data-planilla-field]');
      if (planillaField) {
        const field = planillaField.dataset.planillaField;
        if (field === 'numero') {
          const oldNumero = String(planilla.numero || '').trim();
          const newNumero = String(planillaField.value || '').trim();
          planilla.numero = newNumero;
          // Mantener el N° de boleta igual al N° de planilla cuando no se editó manualmente.
          if (oldNumero && oldNumero !== newNumero) {
            planilla.trabajadores.forEach(entry => {
              if (String(entry.numeroBoleta || '').trim() === oldNumero) {
                entry.numeroBoleta = newNumero;
              }
            });
            // Actualizar los inputs visibles.
            document.querySelectorAll('[data-entry-field="numeroBoleta"]').forEach(inp => {
              if (String(inp.value || '').trim() === oldNumero) inp.value = newNumero;
            });
          }
        } else if (field === 'periodoMes' || field === 'periodoAnio') {
          planilla[field] = Number(planillaField.value) || (field === 'periodoMes' ? new Date().getMonth() + 1 : new Date().getFullYear());
        } else {
          planilla[field] = planillaField.value;
        }
        planilla.actualizadoEn = new Date().toISOString();
        refreshHeader();
        refreshTotals();
        scheduleSave();
        return;
      }

      const entryFieldEl = e.target.closest('[data-entry-field]');
      if (entryFieldEl) {
        const found = cardFor(entryFieldEl);
        if (!found) return;
        found.entry[entryFieldEl.dataset.entryField] = entryFieldEl.value;
        planilla.actualizadoEn = new Date().toISOString();
        scheduleSave();
        return;
      }

      const plameFieldEl = e.target.closest('[data-plame-field]');
      if (plameFieldEl) {
        const entry = planilla.trabajadores.find(en => en.id === plameFieldEl.dataset.entryId);
        if (!entry) return;
        entry[plameFieldEl.dataset.plameField] = plameFieldEl.value;
        planilla.actualizadoEn = new Date().toISOString();
        scheduleSave();
        return;
      }

      const itemFieldEl = e.target.closest('[data-item-field]');
      if (itemFieldEl) {
        const found = cardFor(itemFieldEl);
        if (!found) return;
        const block = itemFieldEl.closest('[data-block]');
        const row = itemFieldEl.closest('.concept-row');
        if (!block || !row) return;
        const list = found.entry[block.dataset.block];
        const item = list && list[Number(row.dataset.index)];
        if (!item) return;
        const field = itemFieldEl.dataset.itemField;
        item[field] = field === 'importe' ? Util.toNumber(itemFieldEl.value) : itemFieldEl.value;
        planilla.actualizadoEn = new Date().toISOString();
        refreshCard(found.card, found.entry);
        refreshTotals();
        scheduleSave();
      }
    });

    editor.addEventListener('click', async (e) => {
      const add = e.target.closest('[data-add-concept]');
      if (add) {
        const found = cardFor(add);
        if (!found) return;
        const block = add.dataset.addConcept;
        found.entry[block] = found.entry[block] || [];
        found.entry[block].push({ concepto: '', importe: 0 });
        rerenderCard(found.entry.id, block);
        scheduleSave();
        return;
      }

      const del = e.target.closest('[data-del-concept]');
      if (del) {
        const found = cardFor(del);
        if (!found) return;
        const row = del.closest('.concept-row');
        const block = del.dataset.delConcept;
        found.entry[block].splice(Number(row.dataset.index), 1);
        rerenderCard(found.entry.id, null);
        scheduleSave();
        return;
      }

      const remove = e.target.closest('[data-remove-entry]');
      if (remove) {
        const entry = planilla.trabajadores.find(en => en.id === remove.dataset.removeEntry);
        if (!entry) return;
        const t = State.trabajador(entry.trabajadorId);
        const ok = await Util.confirm({
          title: 'Quitar trabajador de la planilla',
          html: `<p class="modal-text">¿Deseas quitar a <strong>${esc(t ? t.nombres : 'este trabajador')}</strong> de la planilla?<br><br>Sus montos se eliminarán de esta planilla.</p>`,
          confirmLabel: 'Quitar',
          danger: true
        });
        if (!ok) return;
        const idx = planilla.trabajadores.findIndex(en => en.id === entry.id);
        if (idx !== -1) planilla.trabajadores.splice(idx, 1);
        planilla.actualizadoEn = new Date().toISOString();
        await State.save();
        App.refresh();
        return;
      }

      if (e.target.closest('#add-workers-btn') || e.target.closest('#summary-add') || e.target.closest('[data-add-workers-empty]')) {
        openAddWorkers(planilla);
        return;
      }
      if (e.target.closest('#summary-generate')) {
        await flush();
        App.navigate(`boletas/${planilla.id}`);
        return;
      }
      if (e.target.closest('#summary-excel')) {
        await flush();
        window.Views.Boletas.exportExcel(planilla.id);
      }
      if (e.target.closest('#plame-export')) {
        await flush();
        exportPlameFlow();
      }
    });

    function refreshHeader() {
      App.setTitle(`Planilla N° ${planilla.numero || 'sin número'}`, `${periodLabel(planilla.periodoMes, planilla.periodoAnio)} · ${planilla.trabajadores.length} trabajador${planilla.trabajadores.length === 1 ? '' : 'es'}`);
      const periodEl = document.querySelector('[data-summary-periodo]');
      if (periodEl) periodEl.textContent = periodLabel(planilla.periodoMes, planilla.periodoAnio);
      const countEl = document.querySelector('[data-worker-count]');
      if (countEl) countEl.textContent = planilla.trabajadores.length;
      const summaryWorkers = document.querySelector('[data-summary-workers]');
      if (summaryWorkers) summaryWorkers.textContent = planilla.trabajadores.length;
    }

    function refreshCard(cardEl, entry) {
      if (!cardEl || !cardEl.isConnected) return;
      const t = State.calcEntry(entry);
      cardEl.querySelectorAll('[data-card-total]').forEach(el => {
        el.textContent = formatMoney(t[el.dataset.cardTotal]);
      });
      cardEl.querySelectorAll('[data-block-total]').forEach(el => {
        el.textContent = formatMoney(Util.sum(entry[el.dataset.blockTotal]));
      });
    }

    function refreshTotals() {
      const t = State.calcPlanilla(planilla);
      document.querySelectorAll('[data-summary-total]').forEach(el => {
        el.textContent = formatMoney(t[el.dataset.summaryTotal]);
      });
      const summaryWorkers = document.querySelector('[data-summary-workers]');
      if (summaryWorkers) summaryWorkers.textContent = t.count;
      const countEl = document.querySelector('[data-worker-count]');
      if (countEl) countEl.textContent = planilla.trabajadores.length;
    }

    function rerenderCard(entryId, focusBlock) {
      const entry = planilla.trabajadores.find(e => e.id === entryId);
      if (!entry) return;
      const index = planilla.trabajadores.indexOf(entry);
      const old = editor.querySelector(`[data-entry-id="${entryId}"]`);
      if (!old) return;
      old.outerHTML = workerCard(entry, index);
      refreshTotals();
      if (focusBlock) {
        const newCard = editor.querySelector(`[data-entry-id="${entryId}"]`);
        if (newCard) {
          const rows = newCard.querySelectorAll(`[data-block="${focusBlock}"] .concept-row`);
          const last = rows[rows.length - 1];
          if (last) {
            const inputEl = last.querySelector('[data-item-field="concepto"]');
            if (inputEl) inputEl.focus();
          }
        }
      }
    }

    let dirty = false;
    let saving = false;
    let saveTimer = null;
    let savePromise = null;

    function setSaveStatus(kind, text) {
      const el = document.querySelector('[data-save-badge]');
      if (!el) return;
      el.className = `save-indicator ${kind}`;
      const txt = el.querySelector('[data-save-text]');
      if (txt) txt.textContent = text;
    }

    function scheduleSave() {
      dirty = true;
      setSaveStatus('dirty', 'Cambios sin guardar');
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => saveNow(), 900);
    }

    async function saveNow() {
      clearTimeout(saveTimer);
      if (!dirty || saving) return;
      dirty = false;
      saving = true;
      setSaveStatus('saving', 'Guardando…');
      try {
        savePromise = State.save();
        await savePromise;
        if (dirty) setSaveStatus('dirty', 'Cambios sin guardar');
        else setSaveStatus('saved', 'Guardado');
      } catch (err) {
        console.error(err);
        dirty = true;
        setSaveStatus('error', 'No se pudo guardar');
        Util.toast(err && err.message ? err.message : 'No se pudo guardar la planilla.', 'error');
      } finally {
        saving = false;
        savePromise = null;
        if (dirty) {
          clearTimeout(saveTimer);
          saveTimer = setTimeout(() => saveNow(), 600);
        }
      }
    }

    async function flush() {
      clearTimeout(saveTimer);
      if (dirty) {
        await saveNow();
      } else if (savePromise) {
        try { await savePromise; } catch { /* ya se notificó */ }
      }
    }

    editorFlush = flush;
    setSaveStatus('saved', 'Guardado');
  }

  function openAddWorkers(planilla) {
    const included = new Set(planilla.trabajadores.map(e => e.trabajadorId));
    const candidates = State.trabajadores({ activeOnly: true }).filter(t => !included.has(t.id));
    if (!candidates.length) {
      Util.toast('Todos los trabajadores activos ya están en esta planilla. Registra o activa otro trabajador en la sección Trabajadores.', 'info', 6000);
      return;
    }

    const body = `<div class="pick-modal">
      <div class="inline mb-2" style="gap:10px">
        <div class="search-box flex-1">${icon('search')}<input id="picker-search" class="input" type="search" placeholder="Buscar trabajador por nombre, DNI o cargo"></div>
        <label class="checkline nowrap"><input type="checkbox" class="checkbox" id="picker-all"> Todos</label>
      </div>
      <div class="hint mb-2">Si el trabajador estuvo en una planilla anterior, se copiarán automáticamente sus días y conceptos. Luego podrás ajustarlos.</div>
      <div id="picker-list" class="pick-list"></div>
    </div>`;

    const m = Util.modal({
      title: 'Agregar trabajadores',
      subtitle: `Planilla ${planilla.numero} · ${periodLabel(planilla.periodoMes, planilla.periodoAnio)}`,
      size: 'lg',
      body,
      actions: [
        { label: 'Cancelar', variant: 'btn-ghost' },
        {
          label: 'Agregar seleccionados',
          icon: 'user-plus',
          variant: 'btn-primary',
          onClick: async () => {
            const checked = Array.from(document.querySelectorAll('#picker-list input[type="checkbox"]:checked')).map(el => el.value);
            if (!checked.length) {
              Util.toast('Selecciona al menos un trabajador.', 'warn');
              return false;
            }
            checked.forEach((trabajadorId, i) => {
              const last = State.lastEntryForWorker(trabajadorId, planilla.id);
              const entry = State.createEntry(trabajadorId, String(planilla.numero || ''), last ? last.entry : null);
              planilla.trabajadores.push(entry);
            });
            planilla.actualizadoEn = new Date().toISOString();
            await State.save();
            Util.toast(`${checked.length} trabajador${checked.length === 1 ? '' : 'es'} agregado${checked.length === 1 ? '' : 's'} a la planilla.`, 'success');
            App.refresh();
            return true;
          }
        }
      ]
    });
    if (!m) return;

    const listEl = document.getElementById('picker-list');
    const searchEl = document.getElementById('picker-search');
    const allEl = document.getElementById('picker-all');

    function renderPicker() {
      const q = Util.normalizeText(searchEl.value);
      const filtered = candidates.filter(t => Util.normalizeText(`${t.nombres} ${t.dni} ${t.cargo}`).includes(q));
      if (!filtered.length) {
        listEl.innerHTML = `<div class="mini-empty">${icon('users')}<span>No se encontraron trabajadores.</span></div>`;
        return;
      }
      listEl.innerHTML = filtered.map(t => {
        const last = State.lastEntryForWorker(t.id, planilla.id);
        return `<label class="pick-row">
          <input type="checkbox" class="checkbox" value="${esc(t.id)}">
          <span class="pick-main">
            <span class="pick-name">${esc(t.nombres)}</span>
            <span class="pick-meta">${esc([t.dni ? `DNI ${t.dni}` : '', t.cargo || '', t.regimenPensionario || ''].filter(Boolean).join(' · '))}</span>
          </span>
          ${last ? Util.badge(`Con datos de ${last.planilla.numero}`, 'blue') : Util.badge('Sin datos previos', 'gray')}
        </label>`;
      }).join('');
    }

    searchEl.addEventListener('input', renderPicker);
    allEl.addEventListener('change', () => {
      listEl.querySelectorAll('input[type="checkbox"]').forEach(cb => { cb.checked = allEl.checked; });
    });
    renderPicker();
  }

  async function removePlanilla(id) {
    const planilla = State.planilla(id);
    if (!planilla) return;
    const emitted = State.get().boletasEmitidas.filter(b => b.planillaId === id).length;
    const ok = await Util.confirm({
      title: 'Eliminar planilla',
      html: `<p class="modal-text">¿Deseas eliminar la planilla <strong>${esc(planilla.numero || 'sin número')}</strong> del período <strong>${esc(periodLabel(planilla.periodoMes, planilla.periodoAnio))}</strong>?<br><br>${emitted ? `Se conservarán ${emitted} boleta${emitted === 1 ? '' : 's'} en el historial de emisiones, pero ya no podrás generarlas desde esta planilla.<br><br>` : ''}Esta acción no se puede deshacer.</p>`,
      confirmLabel: 'Eliminar planilla',
      danger: true
    });
    if (!ok) return;
    State.removePlanilla(id);
    await State.save();
    Util.toast('Planilla eliminada.', 'success');
    App.refresh();
  }

  window.Views.Planillas = {
    render,
    unmount,
    openCreate,
    importFlow,
    openAddWorkers
  };
})();
