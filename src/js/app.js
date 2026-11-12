/* Arranque, navegación y barra superior. */
window.App = (() => {
  const ROUTES = {
    inicio: { title: 'Inicio', subtitle: 'Resumen general del sistema', view: () => window.Views.Dashboard },
    planillas: { title: 'Planillas', subtitle: 'Crea, importa y administra las planillas de remuneraciones', view: () => window.Views.Planillas },
    trabajadores: { title: 'Trabajadores', subtitle: 'Datos que se usan en todas las boletas', view: () => window.Views.Workers },
    boletas: { title: 'Boletas de pago', subtitle: 'Revisa, genera y descarga las boletas', view: () => window.Views.Boletas },
    plame: { title: 'PLAME', subtitle: 'Control de pagos por período', view: () => window.Views.Plame },
    estadisticas: { title: 'Estadísticas', subtitle: 'Resumen por período y totales del sistema', view: () => window.Views.Stats },
    configuracion: { title: 'Configuración', subtitle: 'Empresa, numeración, respaldos y preferencias', view: () => window.Views.Settings }
  };

  let currentView = null;
  let currentSection = 'inicio';

  function parseHash() {
    const raw = String(location.hash || '').replace(/^#\/?/, '');
    const parts = raw.split('/').filter(Boolean).map(part => {
      try { return decodeURIComponent(part); } catch { return part; }
    });
    const name = parts.shift() || 'inicio';
    return { name, params: parts };
  }

  function setTitle(title, subtitle) {
    const titleEl = document.getElementById('page-title');
    const subEl = document.getElementById('page-subtitle');
    if (titleEl) titleEl.textContent = title || '';
    if (subEl) subEl.textContent = subtitle || '';
  }

  function setActions(actions = []) {
    const root = document.getElementById('topbar-actions');
    if (!root) return;
    root.innerHTML = '';
    actions.forEach(action => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn ${action.variant || 'btn-outline'}`;
      if (action.id) btn.id = action.id;
      if (action.title) btn.title = action.title;
      btn.innerHTML = `${action.icon ? Util.icon(action.icon) : ''}${action.label ? `<span>${Util.esc(action.label)}</span>` : ''}`;
      btn.addEventListener('click', async () => {
        if (btn.disabled || typeof action.onClick !== 'function') return;
        try {
          const result = action.onClick({ button: btn });
          if (result && typeof result.then === 'function') {
            btn.disabled = true;
            await result;
          }
        } catch (err) {
          console.error(err);
          Util.toast(err && err.message ? err.message : 'Ocurrió un error inesperado.', 'error');
        } finally {
          if (btn.isConnected) btn.disabled = false;
        }
      });
      root.appendChild(btn);
    });
  }

  function setActiveNav(section) {
    currentSection = section || 'inicio';
    document.querySelectorAll('.nav-item').forEach(btn => {
      const active = btn.dataset.route === currentSection;
      btn.classList.toggle('active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
  }

  function applyBranding() {
    try {
      const cfg = State.config() || {};
      const empresa = cfg.empresa || {};
      const logo = document.getElementById('brand-logo');
      if (logo) logo.src = empresa.logo || '../assets/logo.png';
      const sub = document.getElementById('brand-sub');
      if (sub) sub.textContent = empresa.nombre || 'Municipalidad Distrital de Pachía';
      document.title = `${empresa.nombre || 'Generador de Planillas'} · Planillas y Boletas`;
    } catch {
      // la marca no es crítica
    }
  }

  async function renderCurrent(options = {}) {
    const { name, params } = parseHash();
    const route = ROUTES[name];
    if (!route) {
      location.replace('#/inicio');
      return;
    }
    if (window.Auth && Auth.isWorker() && name !== 'boletas') {
      location.replace('#/boletas');
      return;
    }

    if (currentView && typeof currentView.unmount === 'function') {
      try { currentView.unmount(); } catch (err) { console.error(err); }
    }

    currentView = route.view();
    setActiveNav(name);
    setTitle(route.title, route.subtitle);
    setActions([]);

    const viewEl = document.getElementById('view');
    if (!viewEl) return;
    viewEl.innerHTML = '';
    if (options.resetScroll !== false) viewEl.scrollTop = 0;

    try {
      await currentView.render(viewEl, params);
    } catch (err) {
      console.error(err);
      viewEl.innerHTML = `<div class="card card-pad">
        <div class="empty">
          <div class="empty-ico">${Util.icon('alert-triangle')}</div>
          <h3>No se pudo mostrar esta sección</h3>
          <p>${Util.esc(err && err.message ? err.message : 'Ocurrió un error inesperado.')}</p>
          <button type="button" class="btn btn-primary" id="retry-view">${Util.icon('refresh')}Reintentar</button>
        </div>
      </div>`;
      const retry = document.getElementById('retry-view');
      if (retry) retry.addEventListener('click', () => refresh());
      Util.toast(err && err.message ? err.message : 'Ocurrió un error inesperado.', 'error');
    }
  }

  function refresh() {
    return renderCurrent({ resetScroll: false });
  }

  function navigate(path) {
    const clean = String(path || 'inicio').replace(/^#?\/?/, '');
    const target = `#/${clean}`;
    if (location.hash === target) {
      refresh();
      return;
    }
    location.hash = target;
  }

  async function boot() {
    document.querySelectorAll('[data-icon]').forEach(el => {
      el.innerHTML = Util.icon(el.dataset.icon);
    });

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => navigate(btn.dataset.route));
    });

    window.addEventListener('hashchange', () => renderCurrent());

    try {
      await State.load();
    } catch (err) {
      console.error(err);
      const viewEl = document.getElementById('view');
      if (viewEl) {
        viewEl.innerHTML = `<div class="card card-pad">
          <div class="empty">
            <div class="empty-ico">${Util.icon('alert-triangle')}</div>
            <h3>No se pudieron cargar los datos</h3>
            <p>${Util.esc(err && err.message ? err.message : 'Error desconocido.')}</p>
          </div>
        </div>`;
      }
      return;
    }

    applyBranding();

    const continueBoot = async () => {
      window.api.appInfo().then(info => {
        const el = document.getElementById('sidebar-version');
        if (el && info) el.textContent = `Versión ${info.version}`;
      }).catch(() => {});

      // Adaptar la navegación al rol del usuario.
      if (window.Auth && Auth.isWorker()) {
        document.querySelectorAll('.nav-item').forEach(btn => {
          const route = btn.dataset.route;
          if (route !== 'boletas') btn.style.display = 'none';
        });
        const sub = document.getElementById('brand-sub');
        if (sub) sub.textContent = `Trabajador: ${Auth.currentUser().username}`;
      }

      if (!location.hash) {
        location.replace(Auth.isWorker() ? '#/boletas' : '#/inicio');
      } else {
        await renderCurrent();
      }
    };

    Auth.requireAuth(() => { continueBoot(); });
  }

  window.addEventListener('unhandledrejection', event => {
    console.error(event.reason);
    const msg = event.reason && event.reason.message ? event.reason.message : 'Ocurrió un error inesperado.';
    Util.toast(msg, 'error');
  });

  document.addEventListener('DOMContentLoaded', boot);

  return {
    navigate,
    refresh,
    setTitle,
    setActions,
    applyBranding,
    getSection: () => currentSection
  };
})();
