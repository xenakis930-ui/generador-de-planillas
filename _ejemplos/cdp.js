/* Cliente mínimo de Chrome DevTools Protocol para probar la app en ejecución. */
async function getPage(port = 9222) {
  const res = await fetch(`http://127.0.0.1:${port}/json`);
  const pages = await res.json();
  const page = pages.find(p => p.type === 'page' && p.url.includes('index.html'));
  if (!page) throw new Error('No se encontró la ventana de la aplicación.');
  return page;
}

async function connect(port = 9222) {
  const page = await getPage(port);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let seq = 0;
  const pending = new Map();
  const events = [];
  ws.addEventListener('message', ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method) {
      events.push(msg);
    }
  });
  function send(method, params = {}) {
    const id = ++seq;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true
    });
    if (result.exceptionDetails) {
      const text = result.exceptionDetails.exception && result.exceptionDetails.exception.description
        ? result.exceptionDetails.exception.description
        : result.exceptionDetails.text;
      throw new Error(text);
    }
    return result.result ? result.result.value : undefined;
  }
  async function screenshot(filePath) {
    const result = await send('Page.captureScreenshot', { format: 'png' });
    require('fs').writeFileSync(filePath, Buffer.from(result.data, 'base64'));
  }
  function close() {
    try { ws.close(); } catch {}
  }
  return { ws, send, evaluate, screenshot, events, close };
}

module.exports = { connect };
