import { readFile } from 'node:fs/promises';
import { describe, expect, test } from 'vitest';
import SEAL from 'node-seal';
import { columns, conway, rows, seed } from '@/lib/life';
import { boardY, patternHash, readPattern, wallY } from '@/lib/pattern';
import { demoRuntime } from '@/scripts/lab/runtime';
import { ruleName } from '@/scripts/lab/rules';
import { coordinate, encryptFleet, lengths, placeShips, sector } from '@/scripts/lab/fleet';
import { linkBadge } from '@/scripts/lab/register';
import { indexArticles, matchedExcerpt } from '@/scripts/lab/articles';
import { comparePairs } from '@/scripts/lab/pitgama';
import { rooms, starter, solution, runRuby, rubyProgram, traceRoom } from '@/scripts/lab/microphone';
import { flight } from '@/scripts/lab/miles';
import { scoreText } from '@/scripts/lab/reading';
import { opponent } from '@/scripts/lab/dilemma';
import { price, service } from '@/scripts/lab/payment';
import { stops } from '@/data/stops';

// Exercise the actual checked-in binary that visitors get, including its ABI.
const { instance } = await WebAssembly.instantiate(await readFile('public/wasm/workshop.wasm'));
const wasm = demoRuntime(instance);
const local = demoRuntime();

test('Rust greets visitors through a directly linked, per-instance Go registry', async () => {
  const rust = await WebAssembly.compile(await readFile('public/wasm/hello.wasm'));
  const go = await WebAssembly.compile(await readFile('public/wasm/registry.wasm'));
  const imports = WebAssembly.Module.imports(rust);
  expect(imports.every(i => i.module === 'registry')).toBe(true);
  expect(imports.map(i => i.name).sort()).toEqual(['get', 'letter', 'put']);
  const list = linkBadge(rust, go);
  expect(list.visit('Ada')).toBe(1);
  expect(list.visit('טובה')).toBe(1);
  expect(list.visit('Ada ')).toBe(2);
  expect(list.visit('טובה')).toBe(2);
  expect(list.visit('Zoë')).toBe(1);
  expect(list.visit('Zoe\u0308')).toBe(2);
  expect(list.visit('')).toBe(0);
  expect(list.visit('x'.repeat(25))).toBe(0);
  expect(list.visit('😀'.repeat(24))).toBe(1);
  expect(linkBadge(rust, go).visit('Ada')).toBe(1);
  list.clear();
  for (let i = 0; i < 128; i++) expect(list.visit(String(i))).toBe(1);
  expect(list.visit('Ada')).toBe(0);
  expect(list.visit('127')).toBe(2);
  list.clear();
  expect(list.visit('Ada')).toBe(1);
});

test('only cell states and a rule table travel in a projection link', () => {
  const board = new Uint8Array(columns * rows);
  for (let i = 0; i < board.length; i++) board[i] = Number(i % 7 === 0);
  board[board.length - 1] = 1;
  for (const rule of [0, conway, 1, 0x2ff00, 2 ** 18 - 1]) {
    const hash = patternHash({ board, rule });
    expect(hash).toMatch(/^#lights=[A-Za-z0-9_-]{163}$/);
    expect(readPattern(hash)).toEqual({ board, rule });
    for (const bad of [hash + 'A', hash.slice(0, -1), hash.slice(0, -1) + '!', '#x' + hash.slice(2)]) {
      expect(readPattern(bad)).toBeUndefined();
    }
  }
});

for (const runtime of [wasm, local]) describe(runtime.life.runtime, () => {
  test('a blinker wraps, and a custom rule can replace Conway', () => {
    const { board, tick } = runtime.life;
    board.fill(0);
    for (const i of [columns - 1, 0, 1]) board[i] = 1;
    const original = board.slice();
    tick();
    expect([...board.keys()].filter(i => board[i])).toEqual([0, columns, (rows - 1) * columns]);
    tick();
    expect(board).toEqual(original);
    tick(0);
    expect(board.some(Boolean)).toBe(false);
    tick(1);
    expect(board.every(v => v === 1)).toBe(true);
    expect(ruleName(conway)).toBe('B3/S23');
  });

  test('the twin pulsars repeat every three generations', () => {
    const { board, tick } = runtime.life;
    seed(board, 0);
    const original = board.slice();
    tick();
    expect(board).not.toEqual(original);
    tick();
    tick();
    expect(board).toEqual(original);
  });

  test('article matching ranks exact terms first and ignores unknown terms', () => {
    const search = indexArticles(['AI agents', 'Agents and Ruby', 'Ruby'].map(terms => ({
      title: terms, id: terms, terms,
    })), runtime);
    expect(search('ai AGENTS').map(x => x.article.title)).toEqual(['AI agents', 'Agents and Ruby']);
    expect(search('AI agents')[0].score).toBeCloseTo(1);
    expect(search('other words')).toEqual([]);
    expect(search('')).toEqual([]);
  });

  test('a snippet shows the whole matched word only when it is missing from the title', () => {
    const article = { id: 'practice', title: 'Learning to code', terms: 'Learning to code I studied Ruby and JavaScript.' };
    expect(matchedExcerpt(article, 'ruby')).toEqual({ before: 'I studied ', match: 'Ruby', after: ' and JavaScript.' });
    expect(matchedExcerpt(article, 'CODE')).toBeUndefined();
    expect(matchedExcerpt(article, 'Java')).toBeUndefined();
    expect(matchedExcerpt(article, 'שלום')).toBeUndefined();
  });

  test('pairs of phrases and edit distances work with Hebrew and Unicode', () => {
    const phrases = comparePairs(runtime);
    expect(phrases).toHaveLength(14);
    expect(phrases.every(pair => pair.phrases.length === 2 && pair.edits > 0)).toBe(true);
    expect(phrases[13].phrases).toEqual(['מלחמה', 'שלום']);
    expect(runtime.distance('אב', 'אבן')).toBe(1);
    expect(runtime.distance('a🛰', 'ab')).toBe(1);
    expect(runtime.distance('', 'ab')).toBe(2);
    expect(runtime.distance('kitten', 'sitting')).toBe(3);
  });

  test('flight rewards add once, including a return trip', () => {
    const first = flight(0, 1);
    expect(first).toMatchObject({ origin: 'Amsterdam', destination: 'Denver', miles: 4817 });
    expect(runtime.checkIn(first.miles, flight(1, 0).miles)).toBe(9634);
    for (const a of stops.keys()) for (const b of stops.keys()) {
      const leg = flight(a, b);
      expect(leg.miles).toBe(flight(b, a).miles);
      expect(leg.path).not.toMatch(/NaN|Infinity/);
      if (a === b) continue;
      expect(leg.path).toMatch(/^M/);
      const crossesPacific = Math.abs(stops[a].lon - stops[b].lon) > 180;
      expect(leg.path.split('M').length - 1).toBe(crossesPacific ? 2 : 1);
    }
  });

  test('probability, reading scores and payouts match the examples', () => {
    expect(runtime.posterior(.05, .94, .1)).toBeCloseTo(.330986);
    expect(scoreText('   ', runtime)).toBeUndefined();
    const short = scoreText('I write. You read.', runtime)!;
    const long = scoreText('I write you read.', runtime)!;
    expect(short.ease).toBeGreaterThan(long.ease);
    expect(short.grade).toBeLessThan(long.grade);
    expect([runtime.payoff(0, 0), runtime.payoff(1, 0), runtime.payoff(0, 1), runtime.payoff(1, 1)])
      .toEqual([2, 3, 1, 1]);
  });
});

test('both cell engines agree on every possible rule bit', () => {
  for (let i = 0; i < 18; i++) {
    seed(local.life.board, 3);
    wasm.life.board.set(local.life.board);
    local.life.tick(1 << i);
    wasm.life.tick(1 << i);
    expect(wasm.life.board).toEqual(local.life.board);
  }
});

test('opponents see previous moves only', () => {
  expect(opponent('mirror', [])).toBe(0);
  expect(opponent('mirror', [1, 0])).toBe(0);
  expect(opponent('grudge', [1, 0])).toBe(1);
});

test('the local 402 example quotes its price and accepts a demo-only retry', () => {
  const url = 'https://example.invalid/';
  const quote = service(new Request(url));
  expect(quote.status).toBe(402);
  expect(JSON.parse(atob(quote.headers.get('Payment-Required')!))).toEqual({ price });
  const paid = service(new Request(url, { headers: { 'Payment-Signature': 'demo-only' } }));
  expect(paid.status).toBe(200);
  expect(paid.headers.has('Payment-Response')).toBe(true);
});

test('the encrypted fleet returns the expected result for all 64 shots', async () => {
  const seal = await SEAL({ locateFile: undefined });
  const cells = placeShips();
  const expected = [...cells].map(Boolean);
  const positions = [...cells.keys()].filter(i => expected[i]);
  expect([coordinate(0), coordinate(63)]).toEqual(['A1', 'H8']);
  for (const [ship, length] of lengths.entries()) {
    const group = positions.filter(i => sector(i) === ship);
    expect(group).toHaveLength(length);
    const step = group[1] - group[0];
    expect([1, 8]).toContain(step);
    expect(group.every((n, i) => n === group[0] + i * step)).toBe(true);
  }
  const fleet = encryptFleet(seal, cells);
  try {
    expect(cells.some(Boolean)).toBe(false);
    expect([...cells.keys()].map(fleet.fire)).toEqual(expected);
    expect(() => fleet.fire(64)).toThrow(RangeError);
  } finally {
    fleet.dispose();
  }
});

test('every light on the curved screen maps back to the same workshop cell', () => {
  for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
    const x = (i + .5) / columns;
    const v = wallY(x, (j + .5) / rows);
    expect(Math.floor(boardY(x, v) * rows)).toBe(j);
  }
});

describe('the shipped Ruby interpreter', () => {
  test('runs without host functions and evaluates one move at a time', async () => {
    const ruby = await WebAssembly.compile(await readFile('public/wasm/microphone.wasm'));
    expect(WebAssembly.Module.imports(ruby)).toEqual([]);
    function run(source: string, i: number) {
      const { seats } = rooms[i];
      const directions = runRuby(new WebAssembly.Instance(ruby), rubyProgram(source, seats));
      return traceRoom(seats, directions);
    }
    expect(run(starter, 0).message).toEqual('One question answered in 9 moves.');
    expect(run(starter, 2).message).toMatch(/left the room/);
    expect(run(solution, 1).trail.at(-1)?.reached).toEqual(2);
    expect(run(solution, 2).message).toEqual('All 4 questions answered in 31 moves.');
    expect(() => run('def move(', 0)).toThrow(/SyntaxError/);
    expect(() => run('File.open("index")', 0)).toThrow(/NameError/);
    expect(() => run('def move(*args); :oops; end', 0)).toThrow(/Return :up/);
    expect(() => run('x'.repeat(8192), 0)).toThrow(/shorter/);
  });
});
