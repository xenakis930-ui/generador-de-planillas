/* Vista de inicio. */
window.Views = window.Views || {};
(function () {
  const { icon, esc, formatMoney, formatDateTime } = Util;

  function render(root) {
    const data = State.get();
    const planillas = State.sortedPlanillas();
    const latest = planillas[0] || null;
    const latestTotals = latest ? State.calcPlanilla(latest) : { neto: 0, count: 0 };
    const activos = data.trabajadores.filter(t => t.activo !== false).length;
    const totalTrabajadores = data.trabajadores.length;
    const totalBoletas = data.planillas.reduce((acc, p) => acc + p.trabajadores.length, 0);
    const emitidas = data.boletasEmitidas.length;
    const recientes = data.boletasEmitidas.slice(0, 5);

    App.setTitle('Inicio', 'Resumen general del sistema');
    App.setActions([]);

    const filasPlanillas = planillas.slice(0, 5).map(p => {
      const t = State.calcPlanilla(p);
      return `<tr>
        <td class="strong">${esc(p.numero || 'Sin número')}</td>
        <td>${esc(Util.periodLabel(p.periodoMes, p.periodoAnio))}</td>
        <td class="num">${t.count}</td>
        <td class="num strong">${esc(formatMoney(t.neto))}</td>
        <td>
          <div class="actions">
            <button type="button" class="btn btn-outline btn-xs" data-open-planilla="${esc(p.id)}" title="Abrir planilla">${icon('edit')} Editar</button>
            <button type="button" class="btn btn-outline btn-xs" data-open-boletas="${esc(p.id)}" title="Ver boletas">${icon('receipt')} Boletas</button>
          </div>
        </td>
      </tr>`;
    }).join('');

    const recientesHtml = recientes.length ? recientes.map(b => `
      <div class="recent-item">
        <div class="recent-ico">${icon('receipt')}</div>
        <div class="recent-main">
          <div class="recent-title truncate" title="${esc(b.nombres)}">${esc(b.nombres || 'Trabajador')}</div>
          <div class="recent-sub">Boleta ${esc(b.numeroBoleta || '-')} · ${esc(formatDateTime(b.generadoEn))}</div>
        </div>
        <div class="recent-amount">${esc(formatMoney(b.neto))}</div>
      </div>`).join('') : `<div class="mini-empty">${icon('receipt')}<span>Aún no se han generado boletas.</span></div>`;

    root.innerHTML = `
      <section class="hero">
        <div class="hero-content">
          <div class="hero-eyebrow">Municipalidad Distrital de Pachía</div>
          <h2>Planillas y boletas, sin complicaciones.</h2>
          <p>Importa tu planilla de Excel, revisa los montos y genera las boletas en PDF o Excel manteniendo el formato oficial de dos copias por hoja.</p>
        </div>
        <div class="hero-actions">
          <button type="button" class="btn btn-gold" id="hero-nueva-planilla">${icon('plus')} Nueva planilla</button>
          <button type="button" class="btn btn-outline" id="hero-importar">${icon('upload')} Importar planilla</button>
        </div>
      </section>

      <div class="stats-grid">
        <div class="card stat">
          <div class="stat-icon">${icon('users')}</div>
          <div>
            <div class="stat-value">${activos}</div>
            <div class="stat-label">Trabajadores activos</div>
          </div>
        </div>
        <div class="card stat">
          <div class="stat-icon gold">${icon('file-text')}</div>
          <div>
            <div class="stat-value">${planillas.length}</div>
            <div class="stat-label">Planillas registradas</div>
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
            <div class="stat-value">${esc(formatMoney(latestTotals.neto))}</div>
            <div class="stat-label">Neto última planilla</div>
          </div>
        </div>
      </div>

      <div class="quick-grid mt-2">
        <button type="button" class="quick-card" id="quick-nueva">
          <span class="quick-ico gold">${icon('file-text')}</span>
          <span class="quick-title">Crear una planilla</span>
          <span class="quick-text">Registra el período, agrega trabajadores y calcula automáticamente los totales.</span>
        </button>
        <button type="button" class="quick-card" id="quick-importar">
          <span class="quick-ico">${icon('upload')}</span>
          <span class="quick-title">Importar desde Excel</span>
          <span class="quick-text">Toma los datos de tu planilla actual y crea la planilla y los trabajadores en un solo paso.</span>
        </button>
        <button type="button" class="quick-card" id="quick-trabajador">
          <span class="quick-ico green">${icon('user-plus')}</span>
          <span class="quick-title">Registrar trabajador</span>
          <span class="quick-text">Completa una sola vez CUSSP, régimen laboral, cargo y demás datos de la boleta.</span>
        </button>
      </div>

      <div class="grid-main mt-2">
        <div class="card">
          <div class="card-pad section-head">
            <div>
              <h2>Planillas recientes</h2>
              <p>Las últimas planillas registradas en el sistema.</p>
            </div>
            <div class="actions">
              <button type="button" class="btn btn-ghost btn-sm" id="ver-planillas">Ver todas ${icon('chevron-right')}</button>
            </div>
          </div>
          ${planillas.length ? `
            <div class="table-wrap" style="border-left:0;border-right:0;border-radius:0;border-bottom:0">
              <table class="data">
                <thead><tr><th>Planilla</th><th>Período</th><th class="right">Trabajadores</th><th class="right">Neto</th><th></th></tr></thead>
                <tbody>${filasPlanillas}</tbody>
              </table>
            </div>` : `<div class="empty">
              <div class="empty-ico">${icon('file-text')}</div>
              <h3>Tu primera planilla te espera</h3>
              <p>Puedes crearla desde cero o importar tu archivo de Excel actual.</p>
              <button type="button" class="btn btn-primary" id="empty-nueva">${icon('plus')}Crear planilla</button>
            </div>`}
        </div>

        <div class="card card-pad">
          <div class="section-head">
            <div>
              <h2>Últimas boletas emitidas</h2>
              <p>${emitidas ? `${emitidas} registro${emitidas === 1 ? '' : 's'} en el historial.` : 'Sin emisiones todavía.'}</p>
            </div>
          </div>
          <div class="recent-list">${recientesHtml}</div>
          <button type="button" class="btn btn-outline btn-sm w-100 mt-2" id="ver-boletas">${icon('clock')} Ver historial de boletas</button>
        </div>
      </div>
    `;

    const abrirPlanilla = (id) => App.navigate(`planillas/${id}`);
    const abrirBoletas = (id) => App.navigate(`boletas/${id}`);

    const nueva = () => window.Views.Planillas.openCreate();
    const importar = () => window.Views.Planillas.importFlow();
    const nuevoTrabajador = () => window.Views.Workers.openForm();

    const bind = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };
    bind('hero-nueva-planilla', nueva);
    bind('quick-nueva', nueva);
    bind('empty-nueva', nueva);
    bind('hero-importar', importar);
    bind('quick-importar', importar);
    bind('quick-trabajador', nuevoTrabajador);
    bind('ver-planillas', () => App.navigate('planillas'));
    bind('ver-boletas', () => window.Views.Boletas.showHistory());

    root.querySelectorAll('[data-open-planilla]').forEach(btn => {
      btn.addEventListener('click', () => abrirPlanilla(btn.dataset.openPlanilla));
    });
    root.querySelectorAll('[data-open-boletas]').forEach(btn => {
      btn.addEventListener('click', () => abrirBoletas(btn.dataset.openBoletas));
    });
  }

  window.Views.Dashboard = { render };
})();
