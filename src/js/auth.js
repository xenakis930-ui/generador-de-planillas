/* Autenticación local: administrador (llave maestra) y trabajador. */
window.Auth = (() => {
  let currentUser = null;

  async function hashPassword(password) {
    const enc = new TextEncoder().encode(String(password || ''));
    const buf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function currentUserFn() { return currentUser; }

  async function login(username, password) {
    const u = State.findUsuario(username);
    if (!u || u.activo === false) throw new Error('Usuario no encontrado o inactivo.');
    const hash = await hashPassword(password);
    if (hash !== u.passwordHash) throw new Error('Contraseña incorrecta.');
    currentUser = u;
    State.setCurrentUser(u);
    State.audit('login', `Inicio de sesión`, u);
    try { await State.save(); } catch {}
    return u;
  }

  function logout() {
    if (currentUser) {
      State.audit('logout', `Cierre de sesión`, currentUser);
      State.save().catch(() => {});
    }
    currentUser = null;
    State.setCurrentUser(null);
  }

  function isAdmin() { return !!currentUser && currentUser.role === 'admin'; }
  function isWorker() { return !!currentUser && currentUser.role === 'worker'; }

  function overlay() { return document.getElementById('auth-overlay'); }

  function showSetup(onDone) {
    const box = overlay();
    if (!box) { onDone && onDone(); return; }
    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="auth-card">
        <div class="auth-title">Crear cuenta de administrador</div>
        <p class="auth-sub">Es la primera vez que se usa el sistema. Define tu llave maestra (administrador).</p>
        <div class="field"><label class="label">Usuario administrador</label><input id="auth-su-user" class="input" value="admin" autocomplete="username"></div>
        <div class="field"><label class="label">Contraseña (llave maestra)</label><input id="auth-su-pass" class="input" type="password" autocomplete="new-password"></div>
        <div class="field"><label class="label">Repetir contraseña</label><input id="auth-su-pass2" class="input" type="password" autocomplete="new-password"></div>
        <button type="button" class="btn btn-primary btn-block" id="auth-su-btn">${Util.icon('check')} Crear administrador</button>
      </div>`;
    const btn = document.getElementById('auth-su-btn');
    btn.addEventListener('click', async () => {
      const username = String(document.getElementById('auth-su-user').value || '').trim();
      const p1 = String(document.getElementById('auth-su-pass').value || '');
      const p2 = String(document.getElementById('auth-su-pass2').value || '');
      if (!username) { Util.toast('Escribe un nombre de usuario.', 'warn'); return; }
      if (p1.length < 4) { Util.toast('La contraseña debe tener al menos 4 caracteres.', 'warn'); return; }
      if (p1 !== p2) { Util.toast('Las contraseñas no coinciden.', 'warn'); return; }
      try {
        const hash = await hashPassword(p1);
        const u = State.addUsuario({ username, passwordHash: hash, role: 'admin', activo: true });
        currentUser = u;
        State.setCurrentUser(u);
        State.audit('setup', 'Creación de administrador inicial', u);
        await State.save();
        box.classList.add('hidden');
        box.innerHTML = '';
        if (typeof onDone === 'function') onDone();
      } catch (err) {
        Util.toast(err && err.message ? err.message : 'No se pudo crear el administrador.', 'error');
      }
    });
  }

  function showLogin(onDone) {
    const box = overlay();
    if (!box) { onDone && onDone(); return; }
    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="auth-card">
        <div class="auth-title">Iniciar sesión</div>
        <p class="auth-sub">Ingresa tu usuario y contraseña para acceder.</p>
        <div class="field"><label class="label">Usuario</label><input id="auth-li-user" class="input" autocomplete="username"></div>
        <div class="field"><label class="label">Contraseña</label><input id="auth-li-pass" class="input" type="password" autocomplete="current-password"></div>
        <button type="button" class="btn btn-primary btn-block" id="auth-li-btn">${Util.icon('check')} Entrar</button>
        <p class="auth-hint">Solo el administrador puede crear cuentas de trabajadores.</p>
      </div>`;
    const submit = async () => {
      const username = String(document.getElementById('auth-li-user').value || '').trim();
      const password = String(document.getElementById('auth-li-pass').value || '');
      try {
        await login(username, password);
        box.classList.add('hidden');
        box.innerHTML = '';
        if (typeof onDone === 'function') onDone();
      } catch (err) {
        Util.toast(err && err.message ? err.message : 'No se pudo iniciar sesión.', 'error');
      }
    };
    document.getElementById('auth-li-btn').addEventListener('click', submit);
    document.getElementById('auth-li-pass').addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  }

  function requireAuth(onDone) {
    const admins = State.usuarios({ role: 'admin' });
    if (!admins.length) {
      showSetup(onDone);
    } else if (!currentUser) {
      showLogin(onDone);
    } else {
      if (typeof onDone === 'function') onDone();
    }
  }

  return {
    hashPassword,
    login,
    logout,
    currentUser: currentUserFn,
    isAdmin,
    isWorker,
    showSetup,
    showLogin,
    requireAuth
  };
})();