/** Placar oficial de boliche (10 frames, strike, spare e 10º frame com bônus). Funções puras. */

export function scoreGame(rolls) {
  const frames = [];
  let i = 0;
  let total = 0;
  for (let f = 0; f < 10; f++) {
    if (i >= rolls.length) {
      frames.push({ rolls: [], marks: [], total: null });
      continue;
    }
    if (f < 9) {
      const a = rolls[i];
      if (a === 10) {
        const b = rolls[i + 1];
        const c = rolls[i + 2];
        const done = b !== undefined && c !== undefined;
        if (done) total += 10 + b + c;
        frames.push({ rolls: [10], marks: ['', 'X'], total: done ? total : null });
        i += 1;
        continue;
      }
      const b = rolls[i + 1];
      if (b === undefined) {
        frames.push({ rolls: [a], marks: [mark(a), ''], total: null });
        i += 1;
        continue;
      }
      const spare = a + b === 10;
      const c = rolls[i + 2];
      const done = !spare || c !== undefined;
      if (done) total += a + b + (spare ? c : 0);
      frames.push({ rolls: [a, b], marks: [mark(a), spare ? '/' : mark(b)], total: done ? total : null });
      i += 2;
      continue;
    }
    const r = rolls.slice(i, i + 3);
    const marks = tenthMarks(r);
    const need = r[0] === 10 || r[0] + r[1] === 10 ? 3 : 2;
    const done = r.length >= need;
    if (done) total += r.slice(0, need).reduce((s, x) => s + x, 0);
    frames.push({ rolls: r, marks, total: done ? total : null });
    i += r.length;
  }
  const running = frames.reduce((last, fr) => (fr.total != null ? fr.total : last), 0);
  return { frames, total: running, finished: frames[9].total != null };
}

function mark(n) {
  if (n === 0) return '-';
  return String(n);
}

function tenthMarks(r) {
  const out = ['', '', ''];
  if (r[0] === undefined) return out;
  out[0] = r[0] === 10 ? 'X' : mark(r[0]);
  if (r[1] === undefined) return out;
  if (r[0] === 10) out[1] = r[1] === 10 ? 'X' : mark(r[1]);
  else out[1] = r[0] + r[1] === 10 ? '/' : mark(r[1]);
  if (r[2] === undefined) return out;
  if (r[0] === 10 && r[1] === 10) out[2] = r[2] === 10 ? 'X' : mark(r[2]);
  else if (r[0] === 10) out[2] = r[1] + r[2] === 10 ? '/' : mark(r[2]);
  else out[2] = r[2] === 10 ? 'X' : mark(r[2]);
  return out;
}

/**
 * Onde o jogador está: frame (0..9), bola no frame (0..2), quantos pinos de pé,
 * se o próximo arremesso começa com rack novo, e se o jogo acabou.
 */
export function frameState(rolls) {
  let i = 0;
  for (let f = 0; f < 9; f++) {
    if (i >= rolls.length) return { frame: f, ball: 0, standing: 10, freshRack: true, done: false };
    if (rolls[i] === 10) { i += 1; continue; }
    if (i + 1 >= rolls.length) return { frame: f, ball: 1, standing: 10 - rolls[i], freshRack: false, done: false };
    i += 2;
  }
  const r = rolls.slice(i);
  if (r.length === 0) return { frame: 9, ball: 0, standing: 10, freshRack: true, done: false };
  if (r.length === 1) {
    return r[0] === 10
      ? { frame: 9, ball: 1, standing: 10, freshRack: true, done: false }
      : { frame: 9, ball: 1, standing: 10 - r[0], freshRack: false, done: false };
  }
  if (r.length === 2) {
    if (r[0] === 10) {
      return r[1] === 10
        ? { frame: 9, ball: 2, standing: 10, freshRack: true, done: false }
        : { frame: 9, ball: 2, standing: 10 - r[1], freshRack: false, done: false };
    }
    if (r[0] + r[1] === 10) return { frame: 9, ball: 2, standing: 10, freshRack: true, done: false };
  }
  return { frame: 9, ball: r.length, standing: 0, freshRack: false, done: true };
}
