/* Extrae de la instancia de prueba las boletas ya construidas por la UI. */
const fs = require('fs');
const path = require('path');
const { connect } = require('./cdp');

(async () => {
  const c = await connect(9223);
  const payload = await c.evaluate(`(() => {
    const p = State.get().planillas[0];
    return {
      planilla: { id: p.id, numero: p.numero, periodoMes: p.periodoMes, periodoAnio: p.periodoAnio, periodo: Util.periodLabel(p.periodoMes, p.periodoAnio) },
      boletas: State.buildBoletas(p),
      config: State.config()
    };
  })()`);
  const out = path.join(__dirname, 'boletas-ui.json');
  fs.writeFileSync(out, JSON.stringify(payload, null, 2));
  console.log('Escrito:', out);
  console.log('Planilla:', payload.planilla.numero, '| boletas:', payload.boletas.length);
  console.log('Primera boleta:', payload.boletas[0].trabajador.nombres, '| neto:', payload.boletas[0].totales.neto);
  c.close();
})().catch(err => {
  console.error('ERROR', err);
  process.exit(1);
});
