/* Detecta textos recortados en la plantilla PDF. */
const fs = require('fs');
const path = require('path');
const { app, BrowserWindow } = require('electron');
const { renderBoletasHTML } = require('../electron/templates/boleta-html');

app.whenReady().then(async () => {
  try {
    const payload = JSON.parse(fs.readFileSync(path.join(__dirname, 'boletas-ui.json'), 'utf8'));
    const html = renderBoletasHTML(payload.boletas, payload.config, { preview: false });
    const tmp = path.join(app.getPath('temp'), 'medir-boletas.html');
    fs.writeFileSync(tmp, html, 'utf8');
    const win = new BrowserWindow({ show: false, width: 1500, height: 1000 });
    await win.loadFile(tmp);
    await new Promise(r => setTimeout(r, 400));
    const out = await win.webContents.executeJavaScript(`(() => {
      const seen = new Set();
      const rows = [];
      document.querySelectorAll('.boleta').forEach(b => {
        b.querySelectorAll('.val, .concept, .subtitle').forEach(el => {
          if (el.scrollWidth > el.clientWidth + 1) {
            const key = el.className + '|' + el.textContent;
            if (seen.has(key)) return;
            seen.add(key);
            rows.push({
              cls: el.className,
              text: el.textContent,
              len: el.textContent.length,
              clientWidth: el.clientWidth,
              scrollWidth: el.scrollWidth,
              fontSize: getComputedStyle(el).fontSize
            });
          }
        });
      });
      return { overflows: rows, pages: Array.from(document.querySelectorAll('.boleta')).map(b => ({ scrollHeight: b.scrollHeight, clientHeight: b.clientHeight, overflowY: b.scrollHeight > b.clientHeight + 1 })) };
    })()`);
    console.log('Desbordamientos horizontales:', out.overflows.length);
    console.log(JSON.stringify(out.overflows, null, 2));
    console.log('Alturas:', JSON.stringify(out.pages));
    win.destroy();
    app.quit();
  } catch (err) {
    console.error('ERROR', err);
    app.exit(1);
  }
});
