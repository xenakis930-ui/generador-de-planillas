/* Recorrido de integración de la interfaz usando CDP sobre la app en ejecución. */
const fs = require('fs');
const path = require('path');
const { connect } = require('./cdp');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const c = await connect(9223);
  await c.send('Runtime.enable');
  await c.send('Log.enable');
  await c.send('Page.enable');

  const errors = [];
  c.ws.addEventListener('message', ev => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push('[console.error] ' + msg.params.args.map(a => a.value || a.description).join(' '));
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push('[exception] ' + msg.params.exceptionDetails.text + ' ' +
        (msg.params.exceptionDetails.exception ? msg.params.exceptionDetails.exception.description : ''));
    }
  });

  const evaluate = expr => c.evaluate(expr);

  async function waitFor(expr, label, timeout = 12000) {
    const start = Date.now();
    let last = null;
    while (Date.now() - start < timeout) {
      try {
        const value = await evaluate(expr);
        if (value) return value;
        last = value;
      } catch (err) {
        last = err.message;
      }
      await sleep(200);
    }
    throw new Error(`Tiempo de espera agotado: ${label}. Último valor: ${JSON.stringify(last)}`);
  }

  function page(fn, ...args) {
    return evaluate(`(${fn.toString()})(${args.map(a => JSON.stringify(a)).join(',')})`);
  }

  async function shot(name) {
    const file = path.join(__dirname, name);
    await c.screenshot(file);
    console.log('  captura:', file);
  }

  // Guardia: no borrar datos reales si ya hubiera información.
  const counts = await page(() => {
    const d = State.get();
    return { planillas: d.planillas.length, trabajadores: d.trabajadores.length };
  });
  console.log('Datos iniciales:', counts);
  if (counts.planillas || counts.trabajadores) {
    throw new Error('La base ya contiene datos. Se aborta para no modificarla.');
  }

  // ---------- 1. Alta de trabajadores ----------
  console.log('\n1. Alta de trabajadores');
  await evaluate(`App.navigate('trabajadores')`);
  await waitFor(`!!document.querySelector('#workers-list')`, 'vista de trabajadores');

  const workers = [
    {
      dni: '00485664', nombres: 'PEÑAFIEL PAREDES HERNAN JOSE', cargo: 'GERENTE MUNICIPAL',
      regimenLaboral: 'D.LEG. N° 1057 (CAS)', regimenPensionario: 'AFP PRIMA', cussp: '123456PPHHJ',
      jornada: '176', condicionLaboral: 'Contratado', unidad: 'GERENCIA MUNICIPAL', fecha: '2023-01-01'
    },
    {
      dni: '73146593', nombres: 'SUCSO GALLARDO ROSSMERIE MILAGROS', cargo: 'ASISTENTE ADMINISTRATIVO',
      regimenLaboral: 'D.LEG. N° 276', regimenPensionario: 'AFP INTEGRA', cussp: '657190RSGSL7',
      jornada: '176', condicionLaboral: 'Nombrado', unidad: 'GERENCIA DE ASESORIA JURIDICA', fecha: '2024-01-01'
    }
  ];

  for (const [index, w] of workers.entries()) {
    await page(() => {
      const btn = Array.from(document.querySelectorAll('#topbar-actions button'))
        .find(b => b.textContent.includes('Nuevo trabajador'));
      if (!btn) throw new Error('No se encontró el botón Nuevo trabajador');
      btn.click();
    });
    await waitFor(`!!document.querySelector('#worker-form')`, 'formulario de trabajador');

    await page((data) => {
      const set = (sel, value) => {
        const el = document.querySelector(sel);
        if (!el) throw new Error('Campo no encontrado: ' + sel);
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      set('#wf-dni', data.dni);
      set('#wf-nombres', data.nombres);
      set('#wf-cargo', data.cargo);
      set('#wf-fecha-ingreso', data.fecha);
      set('#wf-regimen-laboral', data.regimenLaboral);
      set('#wf-regimen-pensionario', data.regimenPensionario);
      set('#wf-cussp', data.cussp);
      set('#wf-jornada', data.jornada);
      set('#wf-condicion-laboral', data.condicionLaboral);
      set('#wf-unidad-organica', data.unidad);
    }, w);

    await page(() => {
      const btn = Array.from(document.querySelectorAll('#modal-root .modal-foot button'))
        .find(b => b.textContent.includes('Registrar trabajador'));
      if (!btn) throw new Error('No se encontró Registrar trabajador');
      btn.click();
    });
    await waitFor(`!document.querySelector('#worker-form')`, 'cierre del formulario de trabajador');
    const total = await page(() => State.get().trabajadores.length);
    console.log(`  trabajador ${index + 1} registrado (total: ${total})`);
  }

  const createdWorkers = await page(() => State.get().trabajadores.map(t => ({ id: t.id, nombres: t.nombres, dni: t.dni })));
  console.log('  trabajadores:', createdWorkers.map(t => `${t.dni} ${t.nombres}`).join(' | '));
  await shot('ui-01-trabajadores.png');

  // ---------- 2. Crear planilla ----------
  console.log('\n2. Crear planilla');
  await evaluate(`App.navigate('planillas')`);
  await waitFor(`!!document.querySelector('#planillas-list')`, 'vista de planillas');

  await page(() => {
    const btn = Array.from(document.querySelectorAll('#topbar-actions button'))
      .find(b => b.textContent.includes('Nueva planilla'));
    if (!btn) throw new Error('No se encontró Nueva planilla');
    btn.click();
  });
  await waitFor(`!!document.querySelector('#planilla-form')`, 'formulario de planilla');

  await page(() => {
    const set = (sel, value) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error('Campo no encontrado: ' + sel);
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('#pf-numero', '0177-2026');
    set('#pf-mes', '6');
    set('#pf-anio', '2026');
    set('#pf-fecha', '2026-06-30');
    set('#pf-tipo-gasto', 'CAS FUNCIONAMIENTO');
    set('#pf-regimen', 'D.LEG. N° 1057 (CAS)');
    set('#pf-meta', '11');
    set('#pf-unidad', 'GERENCIA MUNICIPAL');
    set('#pf-rubro', '07-A FONDO DE COMPENSACIÓN MUNICIPAL');
  });
  await page(() => {
    const btn = Array.from(document.querySelectorAll('#modal-root .modal-foot button'))
      .find(b => b.textContent.includes('Crear planilla'));
    if (!btn) throw new Error('No se encontró Crear planilla');
    btn.click();
  });
  await waitFor(`/^#\\/planillas\\/plan_/.test(location.hash)`, 'editor de planilla');
  await waitFor(`!!document.querySelector('#planilla-editor')`, 'editor visible');
  const planillaId = await page(() => State.get().planillas[0].id);
  console.log('  planilla creada:', planillaId);

  // ---------- 3. Agregar trabajadores a la planilla ----------
  console.log('\n3. Agregar trabajadores a la planilla');
  await page(() => document.querySelector('#add-workers-btn').click());
  await waitFor(`document.querySelectorAll('#picker-list .pick-row input[type="checkbox"]').length === 2`, 'selector de trabajadores');
  await page(() => {
    document.querySelectorAll('#picker-list .pick-row input[type="checkbox"]').forEach(cb => { cb.checked = true; });
  });
  await shot('ui-02-agregar-trabajadores.png');
  await page(() => {
    const btn = Array.from(document.querySelectorAll('#modal-root .modal-foot button'))
      .find(b => b.textContent.includes('Agregar seleccionados'));
    if (!btn) throw new Error('No se encontró Agregar seleccionados');
    btn.click();
  });
  await waitFor(`document.querySelectorAll('#worker-cards [data-entry-id]').length === 2`, 'dos tarjetas de trabajador');
  console.log('  2 trabajadores agregados');

  // ---------- 4. Editar montos y verificar autoguardado ----------
  console.log('\n4. Edición y autoguardado');
  await page(() => {
    const set = (el, value) => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const cards = Array.from(document.querySelectorAll('#worker-cards [data-entry-id]'));
    const first = cards[0];
    set(first.querySelector('[data-entry-field="numeroBoleta"]'), '0001-2026');
    set(first.querySelector('[data-entry-field="diasLaborados"]'), '30');
    set(first.querySelector('[data-block="ingresos"] [data-item-field="importe"]'), '4700');
    const second = cards[1];
    set(second.querySelector('[data-entry-field="numeroBoleta"]'), '0002-2026');
    set(second.querySelector('[data-entry-field="diasLaborados"]'), '30');
    set(second.querySelector('[data-block="ingresos"] [data-item-field="importe"]'), '3500');
    // Conceptos de descuento al primer trabajador
    const addDesc = first.querySelector('[data-add-concept="descuentos"]');
    addDesc.click();
  });
  await waitFor(`document.querySelectorAll('#worker-cards [data-block="descuentos"] .concept-row').length === 1`, 'fila de descuento');
  await page(() => {
    const set = (el, value) => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const first = document.querySelectorAll('#worker-cards [data-entry-id]')[0];
    set(first.querySelector('[data-block="descuentos"] [data-item-field="concepto"]'), 'AFP PRIMA');
    set(first.querySelector('[data-block="descuentos"] [data-item-field="importe"]'), '985.59');
    const addAporte = first.querySelector('[data-add-concept="aportes"]');
    addAporte.click();
  });
  await waitFor(`document.querySelectorAll('#worker-cards [data-block="aportes"] .concept-row').length === 1`, 'fila de aporte');
  await page(() => {
    const set = (el, value) => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const first = document.querySelectorAll('#worker-cards [data-entry-id]')[0];
    set(first.querySelector('[data-block="aportes"] [data-item-field="concepto"]'), 'ESSALUD');
    set(first.querySelector('[data-block="aportes"] [data-item-field="importe"]'), '222.75');
  });

  await waitFor(`document.querySelector('[data-save-text]') && document.querySelector('[data-save-text]').textContent === 'Guardado'`, 'autoguardado', 15000);
  console.log('  autoguardado confirmado');

  const totals = await page(() => {
    const p = State.get().planillas[0];
    return {
      trabajadores: p.trabajadores.length,
      numeros: p.trabajadores.map(e => e.numeroBoleta),
      totales: State.calcPlanilla(p),
      summary: Array.from(document.querySelectorAll('[data-summary-total]')).map(el => `${el.dataset.summaryTotal}=${el.textContent}`)
    };
  });
  console.log('  totales:', JSON.stringify(totals));
  await shot('ui-03-editor-planilla.png');

  // Persistencia real en disco
  const info = await evaluate(`window.api.appInfo()`);
  const dataFile = path.join(info.dataDir, 'data.json');
  const saved = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  const savedPlanilla = saved.planillas[0];
  console.log('  data.json:', dataFile);
  console.log('  guardado en disco:', savedPlanilla.numero, savedPlanilla.trabajadores.length, 'trabajadores',
    'primer neto =', savedPlanilla.trabajadores[0].ingresos.reduce((s, i) => s + Number(i.importe || 0), 0) - savedPlanilla.trabajadores[0].descuentos.reduce((s, i) => s + Number(i.importe || 0), 0));

  // ---------- 5. Vista previa ----------
  console.log('\n5. Vista previa');
  await page(() => {
    const btn = Array.from(document.querySelectorAll('#topbar-actions button'))
      .find(b => b.textContent.includes('Vista previa'));
    if (!btn) throw new Error('No se encontró Vista previa');
    btn.click();
  });
  await waitFor(`!!document.querySelector('.preview-modal-frame')`, 'iframe de vista previa', 20000);
  await sleep(800);
  const previewInfo = await page(() => {
    const frame = document.querySelector('.preview-modal-frame');
    return { hasFrame: !!frame, title: document.querySelector('#modal-root .modal-head h3').textContent, srcdocLength: frame ? frame.srcdoc.length : 0 };
  });
  console.log('  vista previa:', JSON.stringify(previewInfo));
  await shot('ui-04-vista-previa.png');
  await page(() => {
    const btn = Array.from(document.querySelectorAll('#modal-root .modal-foot button'))
      .find(b => b.textContent.trim() === 'Cerrar');
    if (btn) btn.click();
  });
  await waitFor(`!document.querySelector('.preview-modal-frame')`, 'cierre de vista previa');

  // ---------- 6. Vista de boletas y conflicto de numeración ----------
  console.log('\n6. Vista de boletas y numeración');
  await page(() => {
    const btn = Array.from(document.querySelectorAll('#topbar-actions button'))
      .find(b => b.textContent.includes('Generar boletas'));
    btn.click();
  });
  await waitFor(`!!document.querySelector('#boletas-content table')`, 'tabla de boletas');
  console.log('  filas:', await page(() => document.querySelectorAll('#boletas-content tbody tr').length));

  // Numeración duplicada a propósito
  await page(() => {
    const input = document.querySelectorAll('[data-numero-entry]')[1];
    input.value = '0001-2026';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await waitFor(`!!document.querySelector('#boleta-conflicts .alert-warn')`, 'alerta de numeración duplicada');
  const conflictText = await page(() => document.querySelector('#boleta-conflicts').textContent.replace(/\s+/g, ' ').trim());
  console.log('  conflicto detectado:', conflictText.slice(0, 100));
  await shot('ui-05-conflicto-numeracion.png');

  // Corrección del número
  await page(() => {
    const input = document.querySelectorAll('[data-numero-entry]')[1];
    input.value = '0002-2026';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await waitFor(`!document.querySelector('#boleta-conflicts .alert-warn')`, 'alerta de conflicto resuelta');
  console.log('  conflicto resuelto');

  // ---------- 7. Modal de generación de PDF ----------
  console.log('\n7. Modal de PDF');
  await page(() => {
    const btn = Array.from(document.querySelectorAll('#topbar-actions button'))
      .find(b => b.textContent.includes('Generar PDF'));
    btn.click();
  });
  await waitFor(`!!document.querySelector('.pdf-options')`, 'opciones de PDF');
  const pdfModal = await page(() => ({
    title: document.querySelector('#modal-root .modal-head h3').textContent,
    options: Array.from(document.querySelectorAll('input[name="pdf-mode"]')).map(r => r.value),
    hint: document.querySelector('#modal-root .modal-body .hint').textContent.replace(/\s+/g, ' ').trim()
  }));
  console.log('  modal:', JSON.stringify(pdfModal));
  await shot('ui-06-modal-pdf.png');
  await page(() => {
    const btn = Array.from(document.querySelectorAll('#modal-root .modal-foot button'))
      .find(b => b.textContent.trim() === 'Cancelar');
    if (btn) btn.click();
  });
  await waitFor(`!document.querySelector('.pdf-options')`, 'cierre del modal PDF');

  // ---------- 8. Historial ----------
  console.log('\n8. Historial');
  await page(() => document.querySelector('[data-tab="historial"]').click());
  await waitFor(`!!document.querySelector('#boletas-content')`, 'tab historial');
  const historyText = await page(() => document.querySelector('#boletas-content').textContent.replace(/\s+/g, ' ').trim());
  console.log('  historial:', historyText.slice(0, 120));
  await shot('ui-07-historial.png');
  await page(() => document.querySelector('[data-tab="boletas"]').click());
  await waitFor(`!!document.querySelector('#boletas-content table')`, 'regreso a boletas');

  // ---------- 9. Configuración ----------
  console.log('\n9. Guardar configuración');
  await evaluate(`App.navigate('configuracion')`);
  await waitFor(`!!document.querySelector('#cfg-empresa-nombre')`, 'vista de configuración');
  const cfgBefore = await page(() => JSON.stringify(State.config()));
  await page(() => {
    // Cambio temporal para comprobar que persiste y que el botón guarda.
    const el = document.querySelector('#cfg-firma-cargo');
    el.value = el.value || 'Jefe de Recursos Humanos';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    const btn = Array.from(document.querySelectorAll('#topbar-actions button'))
      .find(b => b.textContent.includes('Guardar configuración'));
    btn.click();
  });
  await waitFor(`Array.from(document.querySelectorAll('.toast')).some(t => t.textContent.includes('Configuración guardada'))`, 'toast de configuración guardada');
  console.log('  configuración guardada');
  await shot('ui-08-configuracion.png');

  // ---------- Resultado ----------
  const finalState = await page(() => {
    const d = State.get();
    return {
      planillas: d.planillas.length,
      trabajadores: d.trabajadores.length,
      boletasEmitidas: d.boletasEmitidas.length,
      firmaCargo: d.config.firma.cargo,
      hash: location.hash
    };
  });
  console.log('\nEstado final:', JSON.stringify(finalState));
  console.log('Errores de consola:', errors.length);
  errors.forEach(e => console.log(' ', e));
  c.close();

  if (errors.length) process.exitCode = 2;
})().catch(err => {
  console.error('\nFALLO:', err && err.stack ? err.stack : err);
  process.exit(1);
});
