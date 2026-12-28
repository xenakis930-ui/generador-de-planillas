/* Vista de reporte PLAME (Control de pagos). */
window.Views = window.Views || {};
(function () {
  const { icon, esc, formatMoney, periodLabel } = Util;

  function render(root, params) {
    App.setTitle('PLAME', 'Control de pagos por período');
    App.setActions([
      { label: 'Vista previa', icon: 'eye', variant: 'btn-outline', onClick: () => previewPlame() },
      { label: 'Imprimir', icon: 'printer', variant: 'btn-outline', onClick: () => printPlame() },
      { label: 'Exportar PDF', icon: 'file-text', variant: 'btn-outline', onClick: () => exportPdfPlame() },
      { label: 'Exportar PLAME', icon: 'download', variant: 'btn-primary', onClick: () => exportPlameFlow() }
    ]);

    const planillas = State.sortedPlanillas();
    const regimenFilter = (window._plameRegimenFilter || '');
    const filteredPlanillas = regimenFilter ? planillas.filter(p => p.regimenLaboral === regimenFilter) : planillas;

    const regimenes = Array.from(new Set(planillas.map(p => p.regimenLaboral).filter(Boolean)));
    const filterHtml = `<div class="card card-pad" style="margin-bottom:12px">
      <div class="inline">
        <label class="small muted nowrap">Régimen:</label>
        <select id="plame-filter-regimen" class="select input-sm" style="width:auto">
          <option value="">Todos</option>
          ${regimenes.map(r => `<option value="${esc(r)}"${regimenFilter === r ? ' selected' : ''}>${esc(r)}</option>`).join('')}
        </select>
      </div>
    </div>`;
    const groups = new Map();
    filteredPlanillas.forEach(p => {
      const key = `${p.periodoMes}-${p.periodoAnio}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    });

    const sortedKeys = Array.from(groups.keys()).sort((a, b) => {
      const [ma, ya] = a.split('-').map(Number);
      const [mb, yb] = b.split('-').map(Number);
      return (yb * 100 + mb) - (ya * 100 + ma);
    });

    let html = '';
    sortedKeys.forEach(key => {
      const [mes, anio] = key.split('-').map(Number);
      const ps = groups.get(key);
      const rows = ps.map(p => (p.trabajadores || []).map(e => {
        const t = State.trabajador(e.trabajadorId);
        const calc = State.calcEntry(e);
        return `<tr>
          <td class="num muted">${esc(p.numero || '')}</td>
          <td class="num muted">${esc(e.numeroBoleta || p.numero || '')}</td>
          <td class="truncate">${esc(t ? t.nombres : '')}</td>
          <td>${esc(p.regimenLaboral || '')}</td>
          <td class="num">${esc(formatMoney(calc.neto))}</td>
          <td><input class="input input-sm" data-plame-entry="${esc(e.id)}" data-planilla-id="${esc(p.id)}" data-field="fechaPagoAFP" type="date" value="${esc(e.fechaPagoAFP || '')}"></td>
          <td><input class="input input-sm" data-plame-entry="${esc(e.id)}" data-planilla-id="${esc(p.id)}" data-field="fechaPagoEssalud" type="date" value="${esc(e.fechaPagoEssalud || '')}"></td>
          <td><input class="input input-sm" data-plame-entry="${esc(e.id)}" data-planilla-id="${esc(p.id)}" data-field="fechaPagoOnp" type="date" value="${esc(e.fechaPagoOnp || '')}"></td>
          <td><input class="input input-sm" data-plame-entry="${esc(e.id)}" data-planilla-id="${esc(p.id)}" data-field="fechaPagoRenta" type="date" value="${esc(e.fechaPagoRenta || '')}"></td>
        </tr>`;
      }).join('')).join('');
      html += `<div class="card card-pad mt-2">
        <div class="section-head">
          <div>
            <h2>${esc(periodLabel(mes, anio))}</h2>
            <p>${ps.length} planilla(s)</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Planilla</th><th>Boleta</th><th>Trabajador</th><th>Régimen</th><th class="right">Neto</th><th>AFP</th><th>EsSalud</th><th>ONP</th><th>Renta</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="9" class="muted">Sin trabajadores</td></tr>'}</tbody>
          </table>
        </div>
      </div>`;
    });

    if (!filteredPlanillas.length) {
      root.innerHTML = `<div class="card"><div class="empty"><div class="empty-ico">${icon('file-text')}</div><h3>Sin planillas</h3><p>Importa o crea planillas para ver el reporte PLAME.</p></div></div>`;
      return;
    }

    root.innerHTML = filterHtml + html;

    const filterEl = document.getElementById('plame-filter-regimen');
    if (filterEl) filterEl.addEventListener('change', () => {
      window._plameRegimenFilter = filterEl.value;
      App.refresh();
    });

    if (!root._plameBound) {
      root.addEventListener('change', (e) => {
      const inp = e.target.closest('[data-plame-entry]');
      if (!inp) return;
      const planilla = State.planilla(inp.dataset.planillaId);
      if (!planilla) return;
      const entry = (planilla.trabajadores || []).find(en => en.id === inp.dataset.plameEntry);
      if (!entry) return;
      entry[inp.dataset.field] = inp.value;
      planilla.actualizadoEn = new Date().toISOString();
      State.save().catch(err => console.error(err));
    });
    root._plameBound = true;
  }
  }

  async function exportPlameFlow() {
    const now = new Date();
    const body = `<div class="form-grid">
      <div class="field"><label class="label">Mes</label><select id="plame-mes" class="select">${Util.monthOptions(now.getMonth() + 1)}</select></div>
      <div class="field"><label class="label">Año</label><input id="plame-anio" class="input" type="number" min="2000" max="2100" value="${now.getFullYear()}"></div>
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
            const planillas = State.sortedPlanillas().filter(p => Number(p.periodoMes) === mes && Number(p.periodoAnio) === anio);
            if (!planillas.length) { Util.toast('No hay planillas para ese período.', 'warn'); return false; }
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
              setTimeout(() => { if (result.filePath) window.api.openPath(result.filePath); }, 60);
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

  function previewPlame() {
    const now = new Date();
    const body = `<div class="form-grid">
      <div class="field"><label class="label">Mes</label><select id="pv-mes" class="select">${Util.monthOptions(now.getMonth() + 1)}</select></div>
      <div class="field"><label class="label">Año</label><input id="pv-anio" class="input" type="number" min="2000" max="2100" value="${now.getFullYear()}"></div>
      <div class="field span-2"><label class="label">Régimen laboral</label><select id="pv-regimen" class="select">
        <option value="">Todos los regímenes</option>
        ${Array.from(new Set(State.sortedPlanillas().map(p => p.regimenLaboral).filter(Boolean))).map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('')}
      </select></div>
    </div>
    <div id="pv-table" class="mt-2"></div>`;
    const modalRef = Util.modal({
      title: 'Vista previa PLAME',
      size: 'xl',
      body,
      actions: [{ label: 'Cerrar', variant: 'btn-ghost' }]
    });
    if (!modalRef) return;
    const update = () => {
      const mes = Number(document.getElementById('pv-mes').value);
      const anio = Number(document.getElementById('pv-anio').value);
      const regimen = document.getElementById('pv-regimen').value;
      let planillas = State.sortedPlanillas().filter(p => Number(p.periodoMes) === mes && Number(p.periodoAnio) === anio);
      if (regimen) planillas = planillas.filter(p => p.regimenLaboral === regimen);
      const container = modalRef.body.querySelector('#pv-table');
      if (!planillas.length) { container.innerHTML = '<div class="empty"><h3>Sin planillas</h3></div>'; return; }
      const rows = planillas.map(p => (p.trabajadores || []).map(e => {
        const t = State.trabajador(e.trabajadorId);
        const calc = State.calcEntry(e);
        return `<tr>
          <td class="num muted">${esc(p.numero || '')}</td>
          <td class="num muted">${esc(e.numeroBoleta || p.numero || '')}</td>
          <td class="truncate">${esc(t ? t.nombres : '')}</td>
          <td>${esc(p.regimenLaboral || '')}</td>
          <td class="num">${esc(formatMoney(calc.neto))}</td>
          <td>${esc(e.fechaPagoAFP || '-')}</td>
          <td>${esc(e.fechaPagoEssalud || '-')}</td>
          <td>${esc(e.fechaPagoOnp || '-')}</td>
          <td>${esc(e.fechaPagoRenta || '-')}</td>
        </tr>`;
      }).join('')).join('');
      container.innerHTML = `<div class="table-wrap"><table class="data">
        <thead><tr><th>Planilla</th><th>Boleta</th><th>Trabajador</th><th>Régimen</th><th class="right">Neto</th><th>AFP</th><th>EsSalud</th><th>ONP</th><th>Renta</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>`;
    };
    document.getElementById('pv-mes').addEventListener('change', update);
    document.getElementById('pv-anio').addEventListener('change', update);
    document.getElementById('pv-regimen').addEventListener('change', update);
    update();
  }

  function printPlame() {
    const now = new Date();
    const mes = now.getMonth() + 1;
    const anio = now.getFullYear();
    const planillas = State.sortedPlanillas().filter(p => Number(p.periodoMes) === mes && Number(p.periodoAnio) === anio);
    if (!planillas.length) { Util.toast('No hay planillas para este período.', 'warn'); return; }
    let rows = '';
    planillas.forEach(p => {
      (p.trabajadores || []).forEach(e => {
        const t = State.trabajador(e.trabajadorId);
        const calc = State.calcEntry(e);
        rows += `<tr>
          <td>${esc(p.numero || '')}</td>
          <td>${esc(e.numeroBoleta || p.numero || '')}</td>
          <td>${esc(t ? t.nombres : '')}</td>
          <td>${esc(p.regimenLaboral || '')}</td>
          <td style="text-align:right">${esc(formatMoney(calc.neto))}</td>
          <td>${esc(e.fechaPagoAFP || '-')}</td>
          <td>${esc(e.fechaPagoEssalud || '-')}</td>
          <td>${esc(e.fechaPagoOnp || '-')}</td>
          <td>${esc(e.fechaPagoRenta || '-')}</td>
        </tr>`;
      });
    });
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>PLAME</title>
      <style>body{font-family:Arial,sans-serif;font-size:11px} table{border-collapse:collapse;width:100%} th,td{border:1px solid #ccc;padding:4px} th{background:#1f3864;color:#fff}</style>
      </head><body><h2>CONTROL DE PAGOS - PLAME</h2><p>MUNICIPALIDAD DISTRITAL DE PACHÍA</p>
      <table><thead><tr><th>Planilla</th><th>Boleta</th><th>Trabajador</th><th>Régimen</th><th>Neto</th><th>AFP</th><th>EsSalud</th><th>ONP</th><th>Renta</th></tr></thead><tbody>${rows}</tbody></table></body></html>`;
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed'; iframe.style.right = '0'; iframe.style.bottom = '0';
    iframe.style.width = '0'; iframe.style.height = '0'; iframe.style.border = '0';
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      try { iframe.contentWindow.focus(); iframe.contentWindow.print(); } catch (e) { console.error(e); }
      setTimeout(() => { if (iframe.parentNode) iframe.parentNode.removeChild(iframe); }, 1000);
    };
  }

  async function exportPdfPlame() {
    const now = new Date();
    const mes = now.getMonth() + 1;
    const anio = now.getFullYear();
    const planillas = State.sortedPlanillas().filter(p => Number(p.periodoMes) === mes && Number(p.periodoAnio) === anio);
    if (!planillas.length) { Util.toast('No hay planillas para este período.', 'warn'); return; }
    let rows = '';
    planillas.forEach(p => {
      (p.trabajadores || []).forEach(e => {
        const t = State.trabajador(e.trabajadorId);
        const calc = State.calcEntry(e);
        rows += `<tr>
          <td>${esc(p.numero || '')}</td>
          <td>${esc(e.numeroBoleta || p.numero || '')}</td>
          <td>${esc(t ? t.nombres : '')}</td>
          <td>${esc(p.regimenLaboral || '')}</td>
          <td style="text-align:right">${esc(formatMoney(calc.neto))}</td>
          <td>${esc(e.fechaPagoAFP || '-')}</td>
          <td>${esc(e.fechaPagoEssalud || '-')}</td>
          <td>${esc(e.fechaPagoOnp || '-')}</td>
          <td>${esc(e.fechaPagoRenta || '-')}</td>
        </tr>`;
      });
    });
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>PLAME</title>
      <style>body{font-family:Arial,sans-serif;font-size:11px} table{border-collapse:collapse;width:100%} th,td{border:1px solid #ccc;padding:4px} th{background:#1f3864;color:#fff}</style>
      </head><body><h2>CONTROL DE PAGOS - PLAME</h2><p>MUNICIPALIDAD DISTRITAL DE PACHÍA</p>
      <table><thead><tr><th>Planilla</th><th>Boleta</th><th>Trabajador</th><th>Régimen</th><th>Neto</th><th>AFP</th><th>EsSalud</th><th>ONP</th><th>Renta</th></tr></thead><tbody>${rows}</tbody></table></body></html>`;
    const busy = Util.blocking('Generando PDF…');
    try {
      const result = await window.api.pdfFromHtml({ html, defaultFileName: `Reporte_PLAME_${mes}_${anio}.pdf` });
      busy.close();
      if (!result || result.canceled) return;
      Util.toast('Reporte PDF generado.', 'success');
      if (result.filePath) setTimeout(() => window.api.openPath(result.filePath), 60);
    } catch (err) {
      busy.close();
      Util.toast(err && err.message ? err.message : 'No se pudo generar el PDF.', 'error');
    }
  }

  window.Views.Plame = { render, exportPlameFlow, previewPlame, printPlame, exportPdfPlame };
})();
