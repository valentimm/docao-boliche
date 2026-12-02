// Força um strike (derruba os pinos via debug) pra checar banner, replay, comemoração e placar.
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173/';
const out = process.argv[3] || '/workspace/docao-boliche-shots';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(url);
await page.evaluate(() => window.__boliche.start(['Matheus', 'Paulo']));
await page.waitForTimeout(1000);
await page.evaluate(() => window.__boliche.throwBall({ speed: 8.5, spin: 0.3, pos: 0.1, angle: -0.01 }));
const seen = new Set();
let shotCheer = false;
for (let i = 0; i < 200; i++) {
  await page.waitForTimeout(200);
  const st = await page.evaluate(() => {
    const b = window.__boliche;
    const z = b.debug.ballBody.position.z;
    if (b.state.phase === 'rolling' && z < -17.6 && !window.__forced) {
      window.__forced = true;
      b.debug.pins.forEach((p, k) => { p.body.position.set(-0.4 + k * 0.09, -0.4, -20.3); p.body.velocity.set(0, 0, 0); });
    }
    return { ph: b.state.phase, sc: b.score() };
  });
  seen.add(st.ph);
  if (st.ph === 'cheer' && !shotCheer) { await page.waitForTimeout(600); await page.screenshot({ path: `${out}/desktop-strike.png` }); shotCheer = true; }
  if (st.ph === 'position' && st.sc[0].rolls.length) { console.log('fases', [...seen].join(' > ')); console.log(JSON.stringify(st.sc)); break; }
}
console.log('erros', errors);
await browser.close();
