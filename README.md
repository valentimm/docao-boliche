# Docão Boliche 🎳🐷

Boliche do Docão no estilo Wii Sports Bowling, direto no navegador (desktop e celular).
Three.js + cannon-es, tudo procedural (o Docão é o mesmo do `docao-kart`, sem glTF).

**Ao vivo:** https://docao-boliche.valentimm.workers.dev

## Como jogar
1. **Posição:** arraste pros lados (ou ← →) e toque **OK** (ou Enter).
2. **Mira:** arraste pros lados (ou ← →) e toque **OK**.
3. **Arremesso:** segure, puxe pra **baixo** (balanço pra trás) e jogue pra **cima** soltando.
   A velocidade do gesto define a força; curvar o gesto pro lado dá efeito (a bola curva no fim da pista).

1 a 4 jogadores locais (hot-seat), cada um com nome, skin do Docão e cor de bola.
Placar oficial: 10 frames, strike, spare e 10º frame com bônus. Strike tem replay em câmera lenta e comemoração.

## Dev
```bash
npm install
npm run dev        # http://localhost:5173
npm test           # testes do placar
npm run build && node scripts/make-worker.mjs /tmp/deploy.js   # gera o deploy do Worker
```
O deploy sobe um Worker `docao-boliche` com HTML/CSS/JS embutidos no script (rodar a saída no `execute` da API da Cloudflare).
`scripts/smoke.mjs` e `scripts/strike-check.mjs` fazem uma checagem rápida com Playwright contra `npm run preview`.

## Fica pra depois
- Multiplayer online.
- Óleo/padrão de pista realista, modos extras (desafios de spare, power throw).
