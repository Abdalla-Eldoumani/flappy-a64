// Draws one frame of a --render-out stream twice, side by side: the screen after it, and the same
// screen with every cell the frame did not send dimmed.
// usage, from build/: node ../tests/sent.mjs STREAM IDX TICK COLS ROWS OUT.ppm
import { readFileSync, writeFileSync } from 'node:fs';
import xterm from '@xterm/headless';
import { halves } from './cells.mjs';
const { Terminal } = xterm;

const [stream, idxPath, tick, colsArg, rowsArg, out] = process.argv.slice(2);
const cols = Number(colsArg), rows = Number(rowsArg);
const data = readFileSync(stream);
const ends = new Map(readFileSync(idxPath, 'utf8').trim().split('\n').map((l) => l.split(' ').map(Number)));
const from = ends.get(Number(tick) - 1), to = ends.get(Number(tick));

const replay = async (...parts) => {
  const term = new Terminal({ cols, rows, scrollback: 0, allowProposedApi: true });
  for (const p of parts) await new Promise((done) => term.write(p, done));
  return (r, c) => term.buffer.active.getLine(r).getCell(c);
};
const screen = await replay(data.subarray(0, to));
// a clear just before the frame empties every cell, so the ones that hold a character after it
// are the ones it wrote
const written = await replay(data.subarray(0, from), '\x1b[2J', data.subarray(from, to));

const gap = 4, width = 2 * cols + gap;
const px = Buffer.alloc(width * rows * 2 * 3, 255);
let sent = 0;
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    const lit = written(r, c).getChars() !== '';
    if (lit) sent++;
    halves(screen(r, c)).forEach((rgb, half) => {
      const i = ((2 * r + half) * width + c) * 3, j = i + (cols + gap) * 3;
      [rgb >> 16, (rgb >> 8) & 255, rgb & 255].forEach((v, k) => {
        px[i + k] = v;
        px[j + k] = lit ? v : v >> 2;
      });
    });
  }
}
writeFileSync(out, Buffer.concat([Buffer.from(`P6\n${width} ${rows * 2}\n255\n`), px]));
const n = (v) => v.toLocaleString('en');
console.log(`tick ${tick}: ${n(sent)} of ${n(cols * rows)} cells sent, in ${n(to - from)} bytes`);
