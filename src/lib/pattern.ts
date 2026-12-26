import { columns, rows } from './life';

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const bits = columns * rows;
const prefix = '#lights=';

// Vertical curvature in lights.vert.glsl, in normalized board coordinates.
// The light wall, the keyboard cursor and a pen stroke must agree at the edges.
export function wallY(x: number, y: number) {
  const bend = (x - .5) ** 2;
  return (y - .5) * (.9 + .35 * bend) + .22 * bend + .475;
}
export function boardY(x: number, y: number) {
  const bend = (x - .5) ** 2;
  return (y - .475 - .22 * bend) / (.9 + .35 * bend) + .5;
}
export type Pattern = { board: Uint8Array; rule: number };

// Each character packs six light switches. The last three carry the complete
// 18-bit transition table. Links never contain source, even for custom rules.
export function patternHash({ board, rule }: Pattern) {
  let value = prefix;
  for (let i = 0; i < bits; i += 6) {
    let word = 0;
    for (let j = 0; j < 6; j++) word |= board[i + j] << j;
    value += alphabet[word];
  }
  for (let i = 0; i < 18; i += 6) value += alphabet[(rule >> i) & 63];
  return value;
}

export function readPattern(hash: string): Pattern | undefined {
  if (hash.length !== prefix.length + bits / 6 + 3 || !hash.startsWith(prefix)) return;
  const board = new Uint8Array(bits);
  let rule = 0;
  for (let i = 0; i < bits + 18; i += 6) {
    const word = alphabet.indexOf(hash[prefix.length + i / 6]);
    if (word < 0) return;
    if (i < bits) {
      for (let j = 0; j < 6; j++) board[i + j] = (word >> j) & 1;
    } else rule |= word << (i - bits);
  }
  return { board, rule };
}
