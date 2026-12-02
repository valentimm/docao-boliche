// Checagem rápida: carrega, joga 1 frame, confere o placar e tira screenshots.
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const out = process.argv[3] || '/workspace/docao-boliche-shots';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
async function run(viewport, prefix, isMobile) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, isMobile, hasTouch: isMobile });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${prefix}-menu.png` });
  await page.evaluate(() => window.__boliche.start(['Matheus', 'Paulo']));
  await page.waitForTimeout(isMobile ? 4000 : 1500);
  await page.screenshot({ path: `${out}/${prefix}-mira.png` });
  return page;
}
const page = await run({ width: 1280, height: 720 }, 'desktop', false);
// gesto real de mouse: posição -> OK -> mira -> OK -> arrasta pra baixo e pra cima
await page.click('#next'); await page.click('#next');
await page.mouse.move(640, 380); await page.mouse.down();
for (let y = 380; y <= 560; y += 20) { await page.mouse.move(640, y); await page.waitForTimeout(16); }
for (let y = 560; y >= 200; y -= 60) { await page.mouse.move(640, y); await page.waitForTimeout(16); }
await page.mouse.up();
let shot = false;
for (let i = 0; i < 140; i++) {
  await page.waitForTimeout(250);
  const s = await page.evaluate(() => ({ ph: window.__boliche.state.phase, z: window.__boliche.state.players && 0 }));
  if (!shot && ['settle', 'result', 'celebrate', 'replay'].includes(s.ph)) { await page.waitForTimeout(300); await page.screenshot({ path: `${out}/desktop-pinos.png` }); shot = true; }
  const sc = await page.evaluate(() => window.__boliche.score());
  if (sc[0].rolls.length >= 1 && s.ph === 'position') break;
}
let sc = await page.evaluate(() => window.__boliche.score());
console.log('após bola 1', JSON.stringify(sc));
// completa o frame 1 se não foi strike
if (sc[0].rolls.length === 1 && sc[0].rolls[0] < 10) {
  await page.evaluate(() => window.__boliche.throwBall({ speed: 8, spin: 0, pos: 0.15, angle: -0.01 }));
  for (let i = 0; i < 140; i++) { await page.waitForTimeout(250); const ph = await page.evaluate(() => window.__boliche.state.phase); sc = await page.evaluate(() => window.__boliche.score()); if (ph === 'position' && (sc[0].rolls.length >= 2)) break; }
}
sc = await page.evaluate(() => window.__boliche.score());
console.log('frame 1', JSON.stringify(sc));
await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/desktop-placar.png` });
const mob = await run({ width: 390, height: 844 }, 'celular', true);
console.log('erros', errors);
await browser.close();
