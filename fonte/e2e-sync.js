const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const dir = path.join(__dirname, 'dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const TESTCFG = 'window.FIREBASE_CONFIG={apiKey:"fake-key",authDomain:"demo-cifrario.firebaseapp.com",projectId:"demo-cifrario",appId:"1:1:web:1",emulator:true};';
const srv = http.createServer((q, r) => { let f = q.url.split('?')[0]; if (f === '/') f = '/index.html';
  if (f === '/config.js') { r.writeHead(200, {'Content-Type':'text/javascript'}); return r.end(TESTCFG); }
  const p = path.join(dir, f); if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'text/plain' }); r.end(fs.readFileSync(p)); }).listen(8766);
const wait = ms => new Promise(r => setTimeout(r, ms));
async function device(b, name) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage(); pg.on('pageerror', e => console.log(name, 'ERRO', e.message));
  await pg.goto('http://localhost:8766/'); await pg.waitForSelector('#list li');
  await pg.evaluate(() => Sync._testSignIn('usuario1', 'teste@exemplo.com'));
  await pg.waitForFunction(() => /sincronizado \(/.test(document.getElementById('lib-count').textContent));
  return { ctx, pg };
}
const titles = pg => pg.$$eval('#list li b', l => l.map(x => x.textContent).sort().join(' | '));
(async () => {
  const b = await chromium.launch();
  const pc = await device(b, 'PC'), cel = await device(b, 'CEL');
  // PC cadastra uma música
  await pc.pg.click('#b-new'); await pc.pg.fill('#e-title', 'Do PC');
  await pc.pg.fill('#e-body', 'Tom: D\nD    A\nLetra do pc'); await pc.pg.click('#b-save');
  await pc.pg.selectOption('#s-key', 'E'); await pc.pg.click('#b-back');
  await wait(2000);
  console.log('celular vê:', await titles(cel.pg));
  await cel.pg.click('text=Do PC');
  console.log('tom escolhido no PC aparece no celular:', await cel.pg.$eval('#s-key', e => e.value));
  // celular offline cadastra; depois volta a internet
  await cel.ctx.setOffline(true);
  await cel.pg.click('#b-back'); await cel.pg.click('#b-new'); await cel.pg.fill('#e-title', 'Do celular offline');
  await cel.pg.fill('#e-body', 'Am  G\nLetra'); await cel.pg.click('#b-save'); await cel.pg.click('#b-back');
  await wait(1500); console.log('PC antes da internet voltar:', await titles(pc.pg));
  await cel.ctx.setOffline(false); await wait(5000);
  console.log('PC depois:', await titles(pc.pg));
  // exclusão no PC some no celular
  await pc.pg.click('text=Do PC'); await pc.pg.click('#b-edit');
  pc.pg.once('dialog', d => d.accept()); await pc.pg.click('#b-del'); await wait(2500);
  console.log('celular após exclusão no PC:', await titles(cel.pg));
  // celular recarrega e continua logado
  await cel.pg.reload(); await cel.pg.waitForFunction(() => /sincronizado \(/.test(document.getElementById('lib-count').textContent));
  console.log('celular após recarregar:', await cel.pg.$eval('#lib-count', e => e.textContent));
  await cel.pg.screenshot({ path: 'shot-sync.png' });
  await b.close(); srv.close();
})();
