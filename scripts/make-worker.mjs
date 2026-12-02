// Gera o código de deploy do Worker `docao-boliche` (HTML + CSS + JS embutidos no script).
// Uso: npm run build && node scripts/make-worker.mjs [saida]  -> rodar a saída no `execute` da API da Cloudflare.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const out = process.argv[2] || '/tmp/deploy-docao-boliche.js';
const js = readFileSync('dist/app.js', 'utf8');
let html = readFileSync('dist/index.html', 'utf8');
for (const f of readdirSync('dist/assets').filter((f) => f.endsWith('.css'))) {
  const css = readFileSync(`dist/assets/${f}`, 'utf8');
  html = html.replace(new RegExp(`<link rel="stylesheet"[^>]*href="/assets/${f.replace('.', '\\.')}"[^>]*>`), `<style>${css}</style>`);
}
const v = createHash('sha256').update(js + html).digest('hex').slice(0, 10);
html = html.replace('src="/app.js"', `src="/app.js?v=${v}"`);
const worker = `const HTML = ${JSON.stringify(html)};
const JS = ${JSON.stringify(js)};
export default { async fetch(req) {
  const u = new URL(req.url);
  if (u.pathname === '/app.js') return new Response(JS, { headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable' } });
  if (u.pathname === '/health') return new Response('ok boliche ${v}');
  return new Response(HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' } });
} };`;
writeFileSync('dist/worker.js', worker);
const code = `async () => {
const script = ${JSON.stringify(worker)};
const metadata = { main_module: "index.js", compatibility_date: "2026-10-01" };
const form = new FormData();
form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
form.append("index.js", new Blob([script], { type: "application/javascript+module" }), "index.js");
const r = await cloudflare.request({ method: "PUT", path: \`/accounts/\${accountId}/workers/scripts/docao-boliche\`, body: form });
let sub = null; try { sub = await cloudflare.request({ method: "POST", path: \`/accounts/\${accountId}/workers/scripts/docao-boliche/subdomain\`, body: { enabled: true } }); } catch (e) { sub = String(e.message || e); }
return { ok: r.success, errors: r.errors, etag: r.result && r.result.etag, sub: sub && sub.success !== undefined ? sub.success : sub, v: "${v}" };
}`;
writeFileSync(out, code);
console.log(out, 'versão', v, code.length, 'bytes');
