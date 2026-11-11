/* Verificaciones adicionales sobre la instancia aislada (puerto 9223). */
const path = require('path');
const { connect } = require('./cdp');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const c = await connect(9223);
  await c.send('Runtime.enable');
  await c.send('Page.enable');
  const errors = [];
  c.ws.addEventListener('message', ev => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(msg.params.args.map(a => a.value || a.description).join(' '));
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails.text);
    }
  });
  const evaluate = expr => c.evaluate(expr);
  async function waitFor(expr, label, timeout = 10000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await evaluate(expr)) return true;
      await sleep(150);
    }
    throw new Error('Timeout: ' + label);
  }

  console.log('1. Clases de validación al corregir numeración');
  await evaluate(`App.navigate('boletas')`);
  await waitFor(`!!document.querySelector('#boletas-content table')`, 'tabla de boletas');
  await sleep(400);
  const initial = await evaluate(`Array.from(document.querySelectorAll('[data-numero-entry]')).map(i => ({ value: i.value, invalid: i.classList.contains('input-invalid') }))`);
  console.log('  inicial:', JSON.stringify(initial));
  await evaluate(`(() => { const i = document.querySelectorAll('[data-numero-entry]')[1]; i.value='0001-2026'; i.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await waitFor(`!!document.querySelector('#boleta-conflicts .alert-warn')`, 'conflicto');
  const duplicated = await evaluate(`Array.from(document.querySelectorAll('[data-numero-entry]')).map(i => ({ value: i.value, invalid: i.classList.contains('input-invalid') }))`);
  console.log('  duplicado:', JSON.stringify(duplicated));
  await evaluate(`(() => { const i = document.querySelectorAll('[data-numero-entry]')[1]; i.value='0002-2026'; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  await sleep(500);
  const fixed = await evaluate(`({ alert: !!document.querySelector('#boleta-conflicts .alert-warn'), inputs: Array.from(document.querySelectorAll('[data-numero-entry]')).map(i => ({ value: i.value, invalid: i.classList.contains('input-invalid') })) })`);
  console.log('  corregido:', JSON.stringify(fixed));

  console.log('2. Modal PDF con animación terminada');
  await evaluate(`(() => { Array.from(document.querySelectorAll('#topbar-actions button')).find(b => b.textContent.includes('Generar PDF')).click(); })()`);
  await waitFor(`!!document.querySelector('.pdf-options')`, 'modal PDF');
  await sleep(600);
  await c.screenshot(path.join(__dirname, 'ui-06b-modal-pdf.png'));
  await evaluate(`(() => { const b = Array.from(document.querySelectorAll('#modal-root .modal-foot button')).find(x => x.textContent.trim() === 'Cancelar'); if (b) b.click(); })()`);
  await waitFor(`!document.querySelector('.pdf-options')`, 'cierre modal PDF');

  console.log('3. Registro de emisión en historial');
  const recorded = await evaluate(`(async () => {
    const p = State.get().planillas[0];
    const boletas = State.buildBoletas(p);
    const file = ${JSON.stringify(path.join(__dirname, 'test-boletas.pdf'))};
    await State.recordEmission(p, boletas, { files: [file] });
    await State.save();
    return { emitidas: State.get().boletasEmitidas.length, boletas: boletas.length };
  })()`);
  console.log('  registros:', JSON.stringify(recorded));
  await evaluate(`(() => document.querySelector('[data-tab="historial"]').click())()`);
  await waitFor(`!!document.querySelector('#boletas-content table')`, 'tabla de historial');
  const history = await evaluate(`({
    rows: document.querySelectorAll('#boletas-content tbody tr').length,
    first: document.querySelector('#boletas-content tbody tr') ? document.querySelector('#boletas-content tbody tr').textContent.replace(/\\s+/g,' ').trim().slice(0, 140) : '',
    hasOpen: !!document.querySelector('[data-open-file]'),
    hasShow: !!document.querySelector('[data-show-file]')
  })`);
  console.log('  historial:', JSON.stringify(history));
  await sleep(300);
  await c.screenshot(path.join(__dirname, 'ui-07b-historial.png'));

  console.log('4. Limpiar historial');
  await evaluate(`document.querySelector('#clear-history').click()`);
  await waitFor(`!!document.querySelector('#modal-root .modal-foot')`, 'confirmación');
  const confirmText = await evaluate(`document.querySelector('#modal-root .modal').textContent.replace(/\\s+/g, ' ').trim().slice(0, 120)`);
  console.log('  confirmación:', confirmText);
  await evaluate(`(() => { const b = Array.from(document.querySelectorAll('#modal-root .modal-foot button')).find(x => x.textContent.includes('Limpiar historial')); b.click(); })()`);
  await waitFor(`document.querySelector('#boletas-content').textContent.includes('Todavía no hay boletas emitidas')`, 'historial vacío');
  console.log('  historial limpiado, estado:', await evaluate(`State.get().boletasEmitidas.length`));

  console.log('5. Navegación por todas las secciones');
  for (const route of ['inicio', 'planillas', 'trabajadores', 'boletas', 'configuracion']) {
    await evaluate(`App.navigate('${route}')`);
    await sleep(250);
    const ok = await evaluate(`({ hash: location.hash, title: document.getElementById('page-title').textContent, view: !!document.querySelector('#view > *') })`);
    console.log(' ', JSON.stringify(ok));
  }

  console.log('\nErrores de consola:', errors.length);
  errors.forEach(e => console.log(' ', e));
  c.close();
  if (errors.length) process.exitCode = 2;
})().catch(err => {
  console.error('FALLO:', err);
  process.exit(1);
});
