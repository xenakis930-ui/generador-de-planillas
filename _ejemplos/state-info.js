const { connect } = require('./cdp');

(async () => {
  const c = await connect();
  const out = await c.evaluate(`(() => {
    const d = State.get();
    return {
      planillas: d.planillas.map(p => ({ id: p.id, numero: p.numero, mes: p.periodoMes, anio: p.periodoAnio, trabajadores: p.trabajadores.length })),
      trabajadores: d.trabajadores.map(t => ({ id: t.id, dni: t.dni, nombres: t.nombres, cargo: t.cargo })),
      emitidas: d.boletasEmitidas.length,
      numeracion: d.config && d.config.numeracion,
      empresa: d.config && d.config.empresa && { nombre: d.config.empresa.nombre, ruc: d.config.empresa.ruc },
      hash: location.hash
    };
  })()`);
  console.log(JSON.stringify(out, null, 2));
  c.close();
})().catch(err => {
  console.error('ERROR', err);
  process.exit(1);
});
