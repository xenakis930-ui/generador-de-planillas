/* Vista de boletas, vista previa, PDF, Excel e historial. */
window.Views = window.Views || {};
(function () {
  const { icon, esc, formatMoney, formatDate, formatDateTime, periodLabel } = Util;

  let activeTab = 'boletas';
  let numberDirty = false;
  let numberTimer = null;

  function render(root, params) {
    const allPlanillas = State.sortedPlanillas();
    const workerTid = (window.Auth && Auth.isWorker()) ? (Auth.currentUser().trabajadorId || '') : '';
    const planillas = workerTid
      ? allPlanillas.filter(p => p.trabajadores.some(e => e.trabajadorId === workerTid))
      : allPlanillas;
    let planilla = params && params[0] ? State.planilla(params[0]) : null;
    if (planilla && workerTid && !planilla.trabajadores.some(e => e.trabajadorId === workerTid)) planilla = null;
    if (params && params[0] && !planilla) {
      Util.toast('La planilla seleccionada ya no existe.', 'error');
    }
    if (!planilla) planilla = planillas[0] || null;

    if (planilla) {
      const targetHash = `#/boletas/${planilla.id}`;
      if (location.hash !== targetHash) {
        try { history.replaceState(null, '', targetHash); } catch { /* no crítico */ }
      }
    }

    App.setTitle('Boletas de pago', planilla
      ? `Planilla ${planilla.numero || 'sin número'} · ${periodLabel(planilla.periodoMes, planilla.periodoAnio)}`
      : 'Revisa y genera las boletas de pago');

    if (activeTab === 'boletas' && planilla) {
      App.setActions([
        { label: 'Editar planilla', icon: 'edit', variant: 'btn-outline', onClick: () => App.navigate(`planillas/${planilla.id}`) },
        { label: 'Exportar Excel', icon: 'spreadsheet', variant: 'btn-outline', onClick: () => exportExcel(planilla.id) },
        { label: 'Vista previa', icon: 'eye', variant: 'btn-outline', onClick: () => openPreview(planilla.id) },
        { label: 'Imprimir', icon: 'printer', variant: 'btn-outline', onClick: () => printBoletas(planilla.id) },
        { label: 'Generar PDF', icon: 'download', variant: 'btn-primary', onClick: () => openPdfModal(planilla.id) }
      ]);
    } else {
      App.setActions([]);
    }

    const history = State.get().boletasEmitidas.slice().sort((a, b) => String(b.generadoEn || '').localeCompare(String(a.generadoEn || '')));

    root.innerHTML = `
      <div class="tabs-bar">
        <div class="tabs">
          <button type="button" class="tab${activeTab === 'boletas' ? ' active' : ''}" data-tab="boletas">${icon('receipt')} Boletas</button>
          <button type="button" class="tab${activeTab === 'historial' ? ' active' : ''}" data-tab="historial">${icon('clock')} Historial <span class="tab-count">${history.length}</span></button>
        </div>
      </div>
      <div id="boletas-content"></div>
    `;

    root.querySelector('.tabs-bar').addEventListener('click', (e) => {
      const tab = e.target.closest('[data-tab]');
      if (!tab || tab.dataset.tab === activeTab) return;
      activeTab = tab.dataset.tab;
      App.refresh();
    });

    if (activeTab === 'historial') {
      renderHistory(history);
    } else if (!planilla) {
      const content = document.getElementById('boletas-content');
      content.innerHTML = `<div class="card">
        <div class="empty">
          <div class="empty-ico">${icon('file-text')}</div>
          <h3>Primero crea una planilla</h3>
          <p>Las boletas se generan a partir de los trabajadores de una planilla. Crea una o importa tu archivo de Excel.</p>
          <button type="button" class="btn btn-primary" id="empty-create-planilla">${icon('plus')}Crear planilla</button>
        </div>
      </div>`;
      const btn = document.getElementById('empty-create-planilla');
      if (btn) btn.addEventListener('click', () => window.Views.Planillas.openCreate());
    } else {
      renderBoletas(planilla, planillas);
    }
  }

  function renderBoletas(planilla, planillas) {
    const content = document.getElementById('boletas-content');
    if (!content) return;
    const workerTid = (window.Auth && Auth.isWorker()) ? (Auth.currentUser().trabajadorId || '') : '';
    if (workerTid) {
      planilla = Object.assign({}, planilla, {
        trabajadores: (planilla.trabajadores || []).filter(e => e.trabajadorId === workerTid)
      });
    }
    const totals = State.calcPlanilla(planilla);
    const cfg = State.config();
    const copies = cfg.pdf && Number(cfg.pdf.copiasPorHoja) === 1 ? 1 : 2;
    const options = planillas.map(p => `<option value="${esc(p.id)}"${p.id === planilla.id ? ' selected' : ''}>${esc(p.numero || 'Sin número')} · ${esc(periodLabel(p.periodoMes, p.periodoAnio))}</option>`).join('');

    const rows = planilla.trabajadores.map((entry, index) => {
      const t = State.trabajador(entry.trabajadorId) || {};
      const tEntry = State.calcEntry(entry);
      return `<tr data-row="${esc(entry.id)}">
        <td class="num muted">${index + 1}</td>
        <td><input class="input input-sm boleta-num-input" data-numero-entry="${esc(entry.id)}" value="${esc(entry.numeroBoleta || '')}" placeholder="0001-2026"></td>
        <td class="mono">${esc(t.dni || '—')}</td>
        <td>
          <div class="strong truncate" title="${esc(t.nombres)}">${esc(t.nombres || '(Trabajador no encontrado)')}</div>
          <div class="small muted truncate">${esc(t.cargo || '')}</div>
        </td>
        <td class="num">${esc(entry.diasLaborados === '' || entry.diasLaborados === undefined ? '—' : entry.diasLaborados)}</td>
        <td class="num">${esc(formatMoney(tEntry.ingresos))}</td>
        <td class="num">${esc(formatMoney(tEntry.descuentos))}</td>
        <td class="num">${esc(formatMoney(tEntry.aportes))}</td>
        <td class="num strong">${esc(formatMoney(tEntry.neto))}</td>
        <td><button type="button" class="btn btn-outline btn-xs" data-edit-boleta="${esc(entry.id)}">${icon('edit')} Editar</button></td>
      </tr>`;
    }).join('');

    content.innerHTML = `
      <div class="card card-pad">
        <div class="section-head">
          <div>
            <h2>Boletas de la planilla</h2>
            <p>Revisa los números de boleta y los montos antes de generar los archivos.</p>
          </div>
          <div class="actions">
            <label class="small muted nowrap" for="planilla-select">Planilla:</label>
            <select id="planilla-select" class="select input-sm" style="width:auto;max-width:320px">${options}</select>
            <button type="button" class="btn btn-outline btn-sm" id="btn-use-planilla-number">${icon('copy')} Usar N° de planilla</button>
          </div>
        </div>

        <div class="boleta-summary-strip">
          <div><span class="lbl">Período</span><strong>${esc(periodLabel(planilla.periodoMes, planilla.periodoAnio))}</strong></div>
          <div><span class="lbl">Trabajadores</span><strong>${totals.count}</strong></div>
          <div><span class="lbl">Neto a pagar</span><strong>${esc(formatMoney(totals.neto))}</strong></div>
          <div><span class="lbl">Copias por hoja</span><strong>${copies}</strong></div>
        </div>

        <div id="boleta-conflicts"></div>

        ${planilla.trabajadores.length ? `<div class="table-wrap mt-2">
          <table class="data">
            <thead><tr>
              <th>#</th><th>N° Boleta</th><th>DNI</th><th>Apellidos y nombres</th><th class="right">Días</th>
              <th class="right">Ingresos</th><th class="right">Descuentos</th><th class="right">Aportes</th><th class="right">Neto</th>
              <th></th>
            </tr></thead>
            <tbody>${rows}</tbody>
            <tfoot><tr>
              <td colspan="5">TOTALES</td>
              <td class="right">${esc(formatMoney(totals.ingresos))}</td>
              <td class="right">${esc(formatMoney(totals.descuentos))}</td>
              <td class="right">${esc(formatMoney(totals.aportes))}</td>
              <td class="right">${esc(formatMoney(totals.neto))}</td>
            </tr></tfoot>
          </table>
        </div>` : `<div class="empty">
          <div class="empty-ico">${icon('users')}</div>
          <h3>La planilla no tiene trabajadores</h3>
          <p>Agrega trabajadores desde el editor de la planilla para poder generar las boletas.</p>
          <button type="button" class="btn btn-primary" id="empty-edit-planilla">${icon('edit')}Editar planilla</button>
        </div>`}

        <div class="hint mt-2">Los números de boleta se guardan automáticamente. Cada hoja A4 horizontal llevará ${copies} copia${copies === 1 ? '' : 's'} de la boleta.</div>
      </div>
    `;

    const selectEl = document.getElementById('planilla-select');
    selectEl.addEventListener('change', () => {
      if (selectEl.value) App.navigate(`boletas/${selectEl.value}`);
    });

    const useBtn = document.getElementById('btn-use-planilla-number');
    if (useBtn) useBtn.addEventListener('click', async () => {
      planilla.trabajadores.forEach(e => { e.numeroBoleta = String(planilla.numero || ''); });
      planilla.actualizadoEn = new Date().toISOString();
      numberDirty = true;
      document.querySelectorAll('[data-numero-entry]').forEach(inp => { inp.value = String(planilla.numero || ''); });
      refreshConflicts(planilla);
      await persistNumbers();
      Util.toast('Números de boleta igualados al N° de planilla.', 'success');
    });

    const editBtn = document.getElementById('empty-edit-planilla');
    if (editBtn) editBtn.addEventListener('click', () => App.navigate(`planillas/${planilla.id}`));

    content.addEventListener('input', (e) => {
      const input = e.target.closest('[data-numero-entry]');
      if (!input) return;
      const entry = planilla.trabajadores.find(en => en.id === input.dataset.numeroEntry);
      if (!entry) return;
      entry.numeroBoleta = input.value;
      planilla.actualizadoEn = new Date().toISOString();
      numberDirty = true;
      clearTimeout(numberTimer);
      numberTimer = setTimeout(() => persistNumbers(), 700);
      refreshConflicts(planilla);
    });

    content.addEventListener('change', (e) => {
      const input = e.target.closest('[data-numero-entry]');
      if (input) {
        clearTimeout(numberTimer);
        persistNumbers();
        refreshConflicts(planilla);
      }
    });

    content.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-edit-boleta]');
      if (btn) openEditBoleta(planilla, btn.dataset.editBoleta);
    });

    refreshConflicts(planilla);
  }

  function refreshConflicts(planilla) {
    const box = document.getElementById('boleta-conflicts');
    if (!box) return;
    const conflicts = State.numberConflicts(planilla);
    const numbers = new Set(conflicts.map(c => c.numero));

    document.querySelectorAll('[data-numero-entry]').forEach(input => {
      const entry = planilla.trabajadores.find(en => en.id === input.dataset.numeroEntry);
      input.classList.toggle('input-invalid', !!entry && numbers.has(String(entry.numeroBoleta || '').trim()));
    });

    if (!conflicts.length) {
      box.innerHTML = '';
      return;
    }
    const items = conflicts.slice(0, 4).map(c => `<li><strong>${esc(c.numero)}</strong> ${esc(c.motivo)}.</li>`).join('');
    box.innerHTML = `<div class="alert alert-warn mt-2">${icon('alert-triangle')}<div>
      <strong>Revisa la numeración de las boletas</strong>
      <ul>${items}</ul>
      ${conflicts.length > 4 ? `<div class="small">Y ${conflicts.length - 4} conflicto${conflicts.length - 4 === 1 ? '' : 's'} más.</div>` : ''}
    </div></div>`;
  }

  function persistNumbers() {
    clearTimeout(numberTimer);
    if (!numberDirty) return Promise.resolve();
    numberDirty = false;
    return State.save().catch(err => {
      numberDirty = true;
      console.error(err);
      Util.toast('No se pudieron guardar los números de boleta.', 'error');
    });
  }

  async function flushNumberSave() {
    clearTimeout(numberTimer);
    if (numberDirty) {
      numberDirty = false;
      try { await State.save(); }
      catch (err) { numberDirty = true; console.error(err); Util.toast('No se pudieron guardar los números de boleta.', 'error'); }
    }
  }

  function safeNumber(numero) {
    return String(numero || 'planilla').replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '_');
  }

  function validateForPdf(planilla) {
    if (!planilla.trabajadores.length) {
      Util.toast('La planilla no tiene trabajadores. Agrega al menos uno.', 'warn');
      return false;
    }
    const missing = State.missingNumbers(planilla);
    if (missing.length) {
      Util.toast(`Falta el número de boleta de ${missing.length} trabajador${missing.length === 1 ? '' : 'es'}. Completa la numeración en la tabla.`, 'warn', 6500);
      return false;
    }
    const conflicts = State.numberConflicts(planilla);
    if (conflicts.length) {
      Util.toast(`Hay numeración repetida (${conflicts[0].numero}). Corrige los números marcados en rojo.`, 'error', 6500);
      return false;
    }
    const missingWorkers = State.missingWorkers(planilla);
    if (missingWorkers.length) {
      Util.toast('Hay trabajadores que ya no existen en la base de datos. Corrige la planilla antes de generar.', 'error', 6500);
      return false;
    }
    return true;
  }

  async function openPreview(planillaId) {
    const planilla = State.planilla(planillaId);
    if (!planilla) {
      Util.toast('La planilla ya no existe.', 'error');
      return;
    }
    if (!planilla.trabajadores.length) {
      Util.toast('La planilla no tiene trabajadores.', 'warn');
      return;
    }
    await flushNumberSave();

    const workerTid = (window.Auth && Auth.isWorker()) ? (Auth.currentUser().trabajadorId || '') : '';
    const viewPlanilla = workerTid ? Object.assign({}, planilla, { trabajadores: (planilla.trabajadores || []).filter(e => e.trabajadorId === workerTid) }) : planilla;
    const boletas = State.buildBoletas(viewPlanilla);
    let modalRef = null;
    modalRef = Util.modal({
      title: 'Vista previa de boletas',
      subtitle: `Planilla ${planilla.numero} · ${periodLabel(planilla.periodoMes, planilla.periodoAnio)} · ${boletas.length} boleta${boletas.length === 1 ? '' : 's'}`,
      size: 'xl',
      body: `<div class="preview-toolbar">
        <button type="button" class="btn btn-outline btn-sm" id="pv-zoom-out">−</button>
        <span class="preview-zoom-label" id="pv-zoom-label">60%</span>
        <button type="button" class="btn btn-outline btn-sm" id="pv-zoom-in">${icon('plus')}</button>
        <button type="button" class="btn btn-ghost btn-sm" id="pv-zoom-fit">Ajustar</button>
      </div>
      <div class="preview-shell">${Util.spinner('Generando vista previa…')}</div>`,
      actions: [
        { label: 'Cerrar', variant: 'btn-ghost' },
        {
          label: 'Generar PDF', icon: 'download', variant: 'btn-primary',
          onClick: ({ close }) => {
            close();
            setTimeout(() => openPdfModal(planilla.id), 20);
          }
        }
      ]
    });
    if (!modalRef) return;

    try {
      const html = await window.api.previewPdf({ boletas, config: State.config(), zoom: 1 });
      if (!modalRef.body.isConnected) return;
      const shell = modalRef.body.querySelector('.preview-shell');
      if (!shell) return;
      shell.innerHTML = '';
      const iframe = document.createElement('iframe');
      iframe.className = 'preview-frame preview-modal-frame';
      iframe.title = 'Vista previa de boletas';
      iframe.srcdoc = html;
      iframe.style.zoom = '0.6';
      shell.appendChild(iframe);

      let zoom = 0.6;
      const label = modalRef.body.querySelector('#pv-zoom-label');
      const updateLabel = () => { if (label) label.textContent = Math.round(zoom * 100) + '%'; };
      const apply = () => { iframe.style.zoom = String(zoom); updateLabel(); };
      const outBtn = modalRef.body.querySelector('#pv-zoom-out');
      const inBtn = modalRef.body.querySelector('#pv-zoom-in');
      const fitBtn = modalRef.body.querySelector('#pv-zoom-fit');
      if (outBtn) outBtn.addEventListener('click', () => { zoom = Math.max(0.25, Math.round((zoom - 0.1) * 100) / 100); apply(); });
      if (inBtn) inBtn.addEventListener('click', () => { zoom = Math.min(2, Math.round((zoom + 0.1) * 100) / 100); apply(); });
      if (fitBtn) fitBtn.addEventListener('click', () => { zoom = 0.6; apply(); });
      updateLabel();
    } catch (err) {
      console.error(err);
      if (modalRef.body.isConnected) {
        modalRef.body.innerHTML = `<div class="alert alert-error">${icon('x-circle')}<div>${esc(err && err.message ? err.message : 'No se pudo generar la vista previa.')}</div></div>`;
      }
    }
  }


  async function printBoletas(planillaId) {
    const planilla = State.planilla(planillaId);
    if (!planilla) { Util.toast('La planilla ya no existe.', 'error'); return; }
    if (!planilla.trabajadores.length) { Util.toast('La planilla no tiene trabajadores.', 'warn'); return; }
    await flushNumberSave();
    const workerTid = (window.Auth && Auth.isWorker()) ? (Auth.currentUser().trabajadorId || '') : '';
    const viewPlanilla = workerTid ? Object.assign({}, planilla, { trabajadores: (planilla.trabajadores || []).filter(e => e.trabajadorId === workerTid) }) : planilla;
    const boletas = State.buildBoletas(viewPlanilla);
    try {
      const html = await window.api.previewPdf({ boletas, config: State.config(), zoom: 1 });
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.srcdoc = html;
      document.body.appendChild(iframe);
      iframe.onload = () => {
        try { iframe.contentWindow.focus(); iframe.contentWindow.print(); } catch (e) { console.error(e); }
        setTimeout(() => { if (iframe.parentNode) iframe.parentNode.removeChild(iframe); }, 1000);
      };
    } catch (err) {
      Util.toast(err && err.message ? err.message : 'No se pudo imprimir.', 'error');
    }
  }

  async function openPdfModal(planillaId) {
    const planilla = State.planilla(planillaId);
    if (!planilla) {
      Util.toast('La planilla ya no existe.', 'error');
      return;
    }
    if (!validateForPdf(planilla)) return;
    await flushNumberSave();
    const workerTid = (window.Auth && Auth.isWorker()) ? (Auth.currentUser().trabajadorId || '') : '';
    const viewPlanilla = workerTid ? Object.assign({}, planilla, { trabajadores: (planilla.trabajadores || []).filter(e => e.trabajadorId === workerTid) }) : planilla;
    const boletas = State.buildBoletas(viewPlanilla);

    const body = `<div class="pdf-options">
      <label class="option-card">
        <input type="radio" name="pdf-mode" value="combined" checked>
        <span class="option-main">
          <span class="option-title">${icon('file-text')} Un solo archivo PDF</span>
          <span class="option-text">Todas las boletas en un mismo documento, listas para imprimir. Es la opción más práctica.</span>
        </span>
        <span class="badge badge-gold">Recomendado</span>
      </label>
      <label class="option-card">
        <input type="radio" name="pdf-mode" value="individual">
        <span class="option-main">
          <span class="option-title">${icon('folder')} Un PDF por trabajador</span>
          <span class="option-text">Se creará un archivo por boleta dentro de la carpeta que elijas.</span>
        </span>
      </label>
    </div>
    <p class="hint mt-2">Cada hoja A4 horizontal incluirá ${Number(State.config().pdf && State.config().pdf.copiasPorHoja) === 1 ? '1 copia' : '2 copias'} de la boleta. El formato y los datos de la empresa se toman de la configuración.</p>`;

    Util.modal({
      title: 'Generar boletas en PDF',
      subtitle: `Planilla ${planilla.numero} · ${boletas.length} boleta${boletas.length === 1 ? '' : 's'}`,
      size: 'lg',
      body,
      actions: [
        { label: 'Cancelar', variant: 'btn-ghost' },
        {
          label: 'Generar PDF', icon: 'download', variant: 'btn-primary',
          onClick: async () => {
            const selected = document.querySelector('input[name="pdf-mode"]:checked');
            const mode = selected ? selected.value : 'combined';
            const busy = Util.blocking(mode === 'individual' ? 'Generando un PDF por trabajador…' : 'Generando el PDF de las boletas…');
            try {
              const result = await window.api.generatePdf({
                boletas,
                config: State.config(),
                mode,
                defaultFileName: `Boletas_${safeNumber(planilla.numero)}.pdf`
              });
              busy.close();
              if (!result || result.canceled) return false;

              try {
                await State.recordEmission(planilla, boletas, result);
              } catch (err) {
                console.error(err);
                Util.toast('El PDF se generó, pero no se pudo registrar en el historial.', 'warn', 6000);
              }
              const files = result.files || [];
              Util.toast(`${boletas.length} boleta${boletas.length === 1 ? '' : 's'} generada${boletas.length === 1 ? '' : 's'} en PDF.`, 'success', 5000);
              setTimeout(() => showFilesModal({
                title: 'Boletas generadas',
                message: 'El PDF se guardó correctamente.',
                files,
                openLabel: 'Abrir PDF'
              }), 60);
              return true;
            } catch (err) {
              busy.close();
              console.error(err);
              Util.toast(err && err.message ? err.message : 'No se pudo generar el PDF.', 'error', 7000);
              return false;
            }
          }
        }
      ]
    });
  }

  async function exportExcel(planillaId) {
    const planilla = State.planilla(planillaId);
    if (!planilla) {
      Util.toast('La planilla ya no existe.', 'error');
      return;
    }
    if (!planilla.trabajadores.length) {
      Util.toast('La planilla no tiene trabajadores.', 'warn');
      return;
    }
    const conflicts = State.numberConflicts(planilla);
    if (conflicts.length) {
      Util.toast(`Hay numeración repetida (${conflicts[0].numero}). Corrige los números antes de exportar.`, 'error', 6000);
      return;
    }
    await flushNumberSave();
    const workerTid = (window.Auth && Auth.isWorker()) ? (Auth.currentUser().trabajadorId || '') : '';
    const viewPlanilla = workerTid ? Object.assign({}, planilla, { trabajadores: (planilla.trabajadores || []).filter(e => e.trabajadorId === workerTid) }) : planilla;
    const boletas = State.buildBoletas(viewPlanilla);
    const busy = Util.blocking('Generando el archivo de Excel…');
    try {
      const result = await window.api.exportExcel({
        boletas,
        config: State.config(),
        planilla,
        defaultFileName: `Boletas_${safeNumber(planilla.numero)}.xlsx`
      });
      busy.close();
      if (!result || result.canceled) return;
      Util.toast('Archivo de Excel generado.', 'success');
      setTimeout(() => showFilesModal({
        title: 'Excel generado',
        message: 'El archivo incluye la planilla, el resumen de boletas y una hoja por cada boleta.',
        files: result.filePath ? [result.filePath] : [],
        openLabel: 'Abrir Excel'
      }), 60);
    } catch (err) {
      busy.close();
      console.error(err);
      Util.toast(err && err.message ? err.message : 'No se pudo generar el Excel.', 'error', 7000);
    }
  }

  function renderHistory(history) {
    const content = document.getElementById('boletas-content');
    if (!content) return;

    if (!history.length) {
      content.innerHTML = `<div class="card">
        <div class="empty">
          <div class="empty-ico">${icon('clock')}</div>
          <h3>Todavía no hay boletas emitidas</h3>
          <p>Cuando generes un PDF, cada boleta quedará registrada aquí con la fecha y el archivo generado.</p>
          <button type="button" class="btn btn-primary" id="history-goto-boletas">${icon('receipt')}Ir a las boletas</button>
        </div>
      </div>`;
      document.getElementById('history-goto-boletas').addEventListener('click', () => {
        activeTab = 'boletas';
        App.refresh();
      });
      return;
    }

    const rows = history.map((b, index) => {
      const file = b.filePath ? String(b.filePath).split(/[\\/]/).pop() : '';
      return `<tr>
        <td class="num muted">${index + 1}</td>
        <td>${esc(formatDateTime(b.generadoEn))}</td>
        <td class="strong">${esc(b.planillaNumero || '—')}</td>
        <td class="mono">${esc(b.numeroBoleta || '—')}</td>
        <td>
          <div class="strong truncate" title="${esc(b.nombres)}">${esc(b.nombres || '—')}</div>
          <div class="small muted">${esc(b.dni || '')}</div>
        </td>
        <td class="num">${esc(formatMoney(b.neto))}</td>
        <td>
          ${file ? `<div class="history-file truncate" title="${esc(b.filePath)}">${esc(file)}</div>` : '<span class="muted small">Sin archivo</span>'}
        </td>
        <td>
          <div class="actions">
            ${b.filePath ? `<button type="button" class="btn btn-outline btn-xs" data-show-file="${esc(b.filePath)}" title="Mostrar en la carpeta">${icon('folder')}</button>
            <button type="button" class="btn btn-outline btn-xs" data-open-file="${esc(b.filePath)}">${icon('eye')} Abrir</button>` : ''}
          </div>
        </td>
      </tr>`;
    }).join('');

    content.innerHTML = `<div class="card card-pad">
      <div class="section-head">
        <div>
          <h2>Historial de emisiones</h2>
          <p>${history.length} boleta${history.length === 1 ? '' : 's'} emitida${history.length === 1 ? '' : 's'} · los archivos permanecen en la carpeta donde los guardaste.</p>
        </div>
        <div class="actions">
          <button type="button" class="btn btn-danger btn-sm" id="clear-history">${icon('trash')} Limpiar historial</button>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>#</th><th>Fecha de emisión</th><th>Planilla</th><th>N° Boleta</th><th>Trabajador</th><th class="right">Neto</th><th>Archivo</th><th></th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="hint mt-2">Si el archivo se movió o eliminó, el historial conservará el registro pero no podrá abrirlo.</div>
    </div>`;

    content.addEventListener('click', async (e) => {
      const open = e.target.closest('[data-open-file]');
      if (open) {
        const res = await window.api.openPath(open.dataset.openFile);
        if (res && res.ok === false) Util.toast(res.error || 'No se pudo abrir el archivo.', 'error');
        return;
      }
      const show = e.target.closest('[data-show-file]');
      if (show) {
        const res = await window.api.showItem(show.dataset.showFile);
        if (res && res.ok === false) Util.toast('El archivo ya no existe en esa ubicación.', 'warn');
        return;
      }
      if (e.target.closest('#clear-history')) {
        const ok = await Util.confirm({
          title: 'Limpiar historial',
          html: '<p class="modal-text">Se eliminarán los registros del historial, pero <strong>no</strong> los archivos PDF o Excel que ya guardaste.<br><br>¿Deseas continuar?</p>',
          confirmLabel: 'Limpiar historial',
          danger: true
        });
        if (!ok) return;
        State.get().boletasEmitidas = [];
        await State.save();
        Util.toast('Historial limpiado.', 'success');
        App.refresh();
      }
    });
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

  function openEditBoleta(planilla, entryId) {
    const entry = planilla.trabajadores.find(e => e.id === entryId);
    if (!entry) return;
    const worker = State.trabajador(entry.trabajadorId) || {};

    const modalRef = Util.modal({
      title: 'Editar boleta y trabajador',
      subtitle: `${worker.nombres || ''} · Planilla ${planilla.numero}`,
      size: 'xl',
      body: '<div id="eb-body"></div>',
      actions: [
        { label: 'Cancelar', variant: 'btn-ghost' },
        {
          label: 'Guardar cambios', icon: 'save', variant: 'btn-primary',
          onClick: async () => {
            try {
              await State.save();
              planilla.actualizadoEn = new Date().toISOString();
              Util.toast('Cambios guardados.', 'success');
              App.refresh();
              return true;
            } catch (err) {
              Util.toast(err && err.message ? err.message : 'No se pudo guardar.', 'error');
              return false;
            }
          }
        }
      ]
    });
    if (!modalRef) return;
    const body = modalRef.body;
    const container = body.querySelector('#eb-body');

    function renderBody() {
      const w = State.trabajador(entry.trabajadorId) || worker;
      container.innerHTML = `
        <div class="form-section-title">${icon('users')} Datos del trabajador</div>
        <div class="form-grid">
          <div class="field"><label class="label">DNI</label><input class="input" data-wfield="dni" value="${esc(w.dni || '')}"></div>
          <div class="field"><label class="label">Nombres</label><input class="input" data-wfield="nombres" value="${esc(w.nombres || '')}"></div>
          <div class="field"><label class="label">Cargo</label><input class="input" data-wfield="cargo" value="${esc(w.cargo || '')}"></div>
          <div class="field"><label class="label">Condición laboral</label><input class="input" data-wfield="condicionLaboral" value="${esc(w.condicionLaboral || '')}" placeholder="Ej. Contratado"></div>
          <div class="field"><label class="label">Régimen laboral</label><input class="input" data-wfield="regimenLaboral" value="${esc(w.regimenLaboral || '')}"></div>
          <div class="field"><label class="label">Situación</label><input class="input" data-wfield="situacion" value="${esc(w.situacion || '')}"></div>
          <div class="field"><label class="label">Unidad orgánica</label><input class="input" data-wfield="unidadOrganica" value="${esc(w.unidadOrganica || '')}"></div>
          <div class="field"><label class="label">Jornada laboral</label><input class="input" data-wfield="jornadaLaboral" value="${esc(w.jornadaLaboral || '')}"></div>
        </div>

        <div class="form-section-title mt-2">${icon('receipt')} Datos de la boleta</div>
        <div class="form-grid">
          <div class="field"><label class="label">N° de boleta</label><input class="input" data-efield="numeroBoleta" value="${esc(entry.numeroBoleta || '')}"></div>
          <div class="field"><label class="label">Días laborados</label><input class="input" data-efield="diasLaborados" type="number" step="0.5" min="0" value="${esc(entry.diasLaborados === '' || entry.diasLaborados === undefined ? '' : entry.diasLaborados)}"></div>
          <div class="field"><label class="label">Días no laborados</label><input class="input" data-efield="diasNoLaborados" type="number" step="0.5" min="0" value="${esc(entry.diasNoLaborados === '' || entry.diasNoLaborados === undefined ? '' : entry.diasNoLaborados)}"></div>
          <div class="field"><label class="label">Período vacacional</label><input class="input" data-efield="periodoVacacional" value="${esc(entry.periodoVacacional || '')}"></div>
          <div class="field"><label class="label">Días subsidiados</label><input class="input" data-efield="diasSubsidiados" type="number" step="0.5" min="0" value="${esc(entry.diasSubsidiados === '' || entry.diasSubsidiados === undefined ? '' : entry.diasSubsidiados)}"></div>
          <div class="field span-2"><label class="label">Observaciones</label><input class="input" data-efield="observaciones" value="${esc(entry.observaciones || '')}"></div>
        </div>

        <div class="form-section-title mt-2">${icon('file-text')} Conceptos</div>
        <div class="concept-grid">
          ${conceptBlock(entry, 'ingresos', 'INGRESOS')}
          ${conceptBlock(entry, 'descuentos', 'DESCUENTOS')}
          ${conceptBlock(entry, 'aportes', 'APORTES')}
        </div>
      `;
    }

    renderBody();

    body.addEventListener('input', (e) => {
      const wField = e.target.closest('[data-wfield]');
      if (wField) {
        try { State.updateTrabajador(entry.trabajadorId, { [wField.dataset.wfield]: wField.value }); } catch {}
        return;
      }
      const eField = e.target.closest('[data-efield]');
      if (eField) {
        entry[eField.dataset.efield] = eField.value;
        planilla.actualizadoEn = new Date().toISOString();
        return;
      }
      const itemField = e.target.closest('[data-item-field]');
      if (itemField) {
        const blockEl = itemField.closest('[data-block]');
        const row = itemField.closest('.concept-row');
        if (!blockEl || !row) return;
        const list = entry[blockEl.dataset.block];
        const item = list && list[Number(row.dataset.index)];
        if (!item) return;
        const field = itemField.dataset.itemField;
        item[field] = field === 'importe' ? Util.toNumber(itemField.value) : itemField.value;
        planilla.actualizadoEn = new Date().toISOString();
        const totalEl = container.querySelector(`[data-block-total="${blockEl.dataset.block}"]`);
        if (totalEl) totalEl.textContent = formatMoney(Util.sum(list));
        return;
      }
    });

    body.addEventListener('click', (e) => {
      const add = e.target.closest('[data-add-concept]');
      if (add) {
        const block = add.dataset.addConcept;
        entry[block] = entry[block] || [];
        entry[block].push({ concepto: '', importe: 0 });
        renderBody();
        return;
      }
      const del = e.target.closest('[data-del-concept]');
      if (del) {
        const row = del.closest('.concept-row');
        const block = del.dataset.delConcept;
        if (!row) return;
        entry[block].splice(Number(row.dataset.index), 1);
        renderBody();
        return;
      }
    });
  }

  function showFilesModal({ title, message, files, openLabel = 'Abrir archivo' }) {
    const list = (files || []).filter(Boolean);
    const visibles = list.slice(0, 5);
    const body = `<div class="success-panel">
      <div class="success-icon">${icon('check-circle')}</div>
      <p>${esc(message || 'El archivo se generó correctamente.')}</p>
      ${visibles.length ? `<ul class="file-list">
        ${visibles.map(f => `<li title="${esc(f)}">${icon('folder')}<span>${esc(String(f).split(/[\\/]/).pop())}</span></li>`).join('')}
        ${list.length > visibles.length ? `<li class="muted">y ${list.length - visibles.length} archivo${list.length - visibles.length === 1 ? '' : 's'} más…</li>` : ''}
      </ul>` : ''}
    </div>`;

    const actions = [{ label: 'Cerrar', variant: 'btn-ghost' }];
    if (list.length) {
      actions.push({
        label: list.length > 1 ? 'Abrir carpeta' : 'Mostrar en carpeta',
        icon: 'folder',
        variant: 'btn-outline',
        onClick: async () => {
          const res = await window.api.showItem(list[0]);
          if (res && res.ok === false) Util.toast('El archivo ya no existe en esa ubicación.', 'warn');
        }
      });
      actions.push({
        label: openLabel,
        icon: 'eye',
        variant: 'btn-primary',
        onClick: async () => {
          const res = await window.api.openPath(list[0]);
          if (res && res.ok === false) Util.toast(res.error || 'No se pudo abrir el archivo.', 'error');
        }
      });
    }

    Util.modal({ title, subtitle: '', size: 'lg', body, actions });
  }

  function unmount() {
    clearTimeout(numberTimer);
    if (numberDirty) {
      numberDirty = false;
      State.save().catch(err => console.error(err));
    }
  }

  function showHistory() {
    activeTab = 'historial';
    App.navigate('boletas');
  }

  window.Views.Boletas = {
    render,
    unmount,
    openPreview,
    openPdfModal,
    exportExcel,
    showHistory
  };
})();
