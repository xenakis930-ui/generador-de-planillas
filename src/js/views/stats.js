/* Vista de estadísticas. */
window.Views = window.Views || {};
(function () {
  const { icon, esc, formatMoney, periodLabel } = Util;

  function render(root) {
    App.setTitle('Estadísticas', 'Resumen por período y totales del sistema');
    App.setActions([]);

    const planillas = State.sortedPlanillas();
    const data = State.get();
    const totalTrabajadores = data.trabajadores.length;
    const activos = data.trabajadores.filter(t => t.activo !== false).length;
    const totalBoletas = planillas.reduce((a, p) => a + (p.trabajadores || []).length, 0);
    const emitidas = data.boletasEmitidas.length;

    let totalIngresos = 0, totalDescuentos = 0, totalNeto = 0;
    const byMonth = new Map();
    planillas.forEach(p => {
      const t = State.calcPlanilla(p);
      totalIngresos += t.ingresos;
      totalDescuentos += t.descuentos;
      totalNeto += t.neto;
      const key = `${p.periodoMes}-${p.periodoAnio}`;
      if (!byMonth.has(key)) byMonth.set(key, { mes: p.periodoMes, anio: p.periodoAnio, planillas: 0, trabajadores: 0, ingresos: 0, descuentos: 0, neto: 0 });
      const m = byMonth.get(key);
      m.planillas++;
      m.trabajadores += t.count;
      m.ingresos += t.ingresos;
      m.descuentos += t.descuentos;
      m.neto += t.neto;
    });

    const monthRows = Array.from(byMonth.values())
      .sort((a, b) => (b.anio * 100 + b.mes) - (a.anio * 100 + a.mes))
      .map(m => `<tr>
        <td class="strong">${esc(periodLabel(m.mes, m.anio))}</td>
        <td class="num">${m.planillas}</td>
        <td class="num">${m.trabajadores}</td>
        <td class="num">${esc(formatMoney(m.ingresos))}</td>
        <td class="num">${esc(formatMoney(m.descuentos))}</td>
        <td class="num strong">${esc(formatMoney(m.neto))}</td>
      </tr>`).join('');

    const maxNeto = Math.max(1, ...Array.from(byMonth.values()).map(m => m.neto));

    const bars = Array.from(byMonth.values())
      .sort((a, b) => (a.anio * 100 + a.mes) - (b.anio * 100 + b.mes))
      .map(m => {
        const h = Math.round((m.neto / maxNeto) * 100);
        return `<div class="stat-bar">
          <div class="stat-bar-fill" style="height:${h}%"></div>
          <div class="stat-bar-label">${esc(periodLabel(m.mes, m.anio).split(' - ')[0].slice(0,3))}</div>
        </div>`;
      }).join('');

    root.innerHTML = `
      <div class="stats-grid">
        <div class="card stat">
          <div class="stat-icon">${icon('file-text')}</div>
          <div>
            <div class="stat-value">${planillas.length}</div>
            <div class="stat-label">Planillas</div>
          </div>
        </div>
        <div class="card stat">
          <div class="stat-icon gold">${icon('users')}</div>
          <div>
            <div class="stat-value">${totalTrabajadores}</div>
            <div class="stat-label">Trabajadores (${activos} activos)</div>
          </div>
        </div>
        <div class="card stat">
          <div class="stat-icon blue">${icon('receipt')}</div>
          <div>
            <div class="stat-value">${totalBoletas}</div>
            <div class="stat-label">Boletas en planillas</div>
          </div>
        </div>
        <div class="card stat">
          <div class="stat-icon green">${icon('calculator')}</div>
          <div>
            <div class="stat-value">${esc(formatMoney(totalNeto))}</div>
            <div class="stat-label">Neto total</div>
          </div>
        </div>
      </div>

      <div class="grid-main mt-2">
        <div class="card">
          <div class="card-pad section-head">
            <div>
              <h2>Resumen por mes</h2>
              <p>Totales de ingresos, descuentos y neto por período.</p>
            </div>
          </div>
          ${byMonth.size ? `<div class="table-wrap" style="border-left:0;border-right:0;border-radius:0;border-bottom:0">
            <table class="data">
              <thead><tr><th>Período</th><th class="right">Planillas</th><th class="right">Trabajadores</th><th class="right">Ingresos</th><th class="right">Descuentos</th><th class="right">Neto</th></tr></thead>
              <tbody>${monthRows}</tbody>
              <tfoot><tr>
                <td>TOTALES</td>
                <td class="right">${planillas.length}</td>
                <td class="right">${totalBoletas}</td>
                <td class="right">${esc(formatMoney(totalIngresos))}</td>
                <td class="right">${esc(formatMoney(totalDescuentos))}</td>
                <td class="right">${esc(formatMoney(totalNeto))}</td>
              </tr></tfoot>
            </table>
          </div>` : `<div class="empty"><div class="empty-ico">${icon('file-text')}</div><h3>Sin datos</h3><p>Importa o crea planillas para ver estadísticas.</p></div>`}
        </div>

        <div class="card card-pad">
          <div class="section-head">
            <div>
              <h2>Neto por mes</h2>
              <p>Comparativo visual.</p>
            </div>
          </div>
          <div class="stat-bars">${bars || `<div class="mini-empty">${icon('info')}<span>Sin datos.</span></div>`}</div>
          <div class="hint mt-2">Boletas emitidas: ${emitidas}</div>
        </div>
      </div>
    `;
  }

  window.Views.Stats = { render };
})();
