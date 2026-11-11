const { connect } = require('./cdp');

(async () => {
  const c = await connect();
  await c.send('Runtime.enable');
  await c.send('Log.enable');
  c.ws.addEventListener('message', ev => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Runtime.consoleAPICalled') {
      console.log('[console]', msg.params.type, msg.params.args.map(a => a.value || a.description).join(' '));
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      console.log('[exception]', msg.params.exceptionDetails.text, msg.params.exceptionDetails.exception && msg.params.exceptionDetails.exception.description);
    }
  });
  const out = await c.evaluate(`(() => ({
    url: location.href,
    title: document.title,
    state: typeof State,
    util: typeof Util,
    app: typeof App,
    views: typeof Views,
    keys: Object.keys(window).filter(k => /^(State|Util|App|Views)$/.test(k)),
    scripts: Array.from(document.scripts).map(s => s.src),
    body: document.body.innerHTML.slice(0, 300)
  }))()`);
  console.log(JSON.stringify(out, null, 2));
  c.close();
})().catch(err => {
  console.error('ERROR', err);
  process.exit(1);
});
