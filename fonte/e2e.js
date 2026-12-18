const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const C = require('./core.js');
const dir = path.join(__dirname, 'dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { let f = q.url.split('?')[0]; if (f === '/') f = '/index.html';
  const p = path.join(dir, f); if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'text/plain' }); r.end(fs.readFileSync(p)); }).listen(8765);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type()==='error' && errs.push(m.text()));
  await pg.goto('http://localhost:8765/');
  await pg.evaluate(() => navigator.serviceWorker.ready);
  await pg.reload(); await pg.waitForTimeout(500);
  srv.close(); await ctx.setOffline(true);           // sem internet
  await pg.reload(); await pg.waitForSelector('#list li');
  await pg.screenshot({ path: 'shot-lib.png' });
  await pg.click('#list li');
  const sample = C.normalize(fs.readFileSync('sample.txt', 'utf8')).body;
  let fail = 0;
  for (const k of C.MAJOR_KEYS) {
    await pg.selectOption('#s-key', k);
    const got = await pg.$eval('#sheet', e => e.textContent);
    const exp = C.render(sample, 'G', k).map(l => l.text).join('\n');
    if (got !== exp) { fail++; console.log('diferente em', k); }
  }
  // +½ roda os 12 e volta
  await pg.selectOption('#s-key', 'G');
  for (let i = 0; i < 12; i++) await pg.click('#b-up');
  console.log('após 12x +½:', await pg.$eval('#s-key', e => e.value));
  await pg.selectOption('#s-key', 'Bb'); await pg.click('#b-field');
  await pg.screenshot({ path: 'shot-song.png' });
  // nova música colada (ChordPro) offline
  await pg.click('#b-back'); await pg.click('#b-new');
  await pg.fill('#e-title', 'Teste colado');
  await pg.fill('#e-body', 'Tom: Am\n\nAm        F\nLetra de teste\nC         G/B\nOutra linha');
  console.log('tom detectado:', await pg.$eval('#e-key', e => e.value));
  await pg.click('#b-save'); await pg.selectOption('#s-key', 'Dm');
  console.log(await pg.$eval('#sheet', e => e.textContent));
  await pg.reload(); console.log('músicas salvas após recarregar offline:', await pg.$$eval('#list li', l => l.length));
  console.log('erros:', errs.length ? errs : 'nenhum', '| falhas tons:', fail);
  await b.close();
})();
