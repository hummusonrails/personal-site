import { columns, rows, conway, localSimulation } from '@/lib/life';

export const terms = 4096;
type Kernels = {
  memory: WebAssembly.Memory;
  cells(): number;
  tick(rule: number): void;
  weights(): number;
  phrases(): number;
  edits(left: number, right: number): number;
  check_in(current: bigint, miles: bigint): bigint;
  cosine_squared(count: number): number;
  payoff(defect: number, other: number): number;
  posterior(prior: number, likelihood: number, falseAlarm: number): number;
  reading_ease(length: number, syllables: number): number;
  grade_level(length: number, syllables: number): number;
};

export function distance(left: string, right: string) {
  const a = [...left], b = [...right];
  let costs = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (const x of a) {
    const next = [costs[0] + 1];
    b.forEach((y, j) => {
      next.push(Math.min(next[j] + 1, costs[j + 1] + 1, costs[j] + Number(x !== y)));
    });
    costs = next;
  }
  return costs[b.length];
}

export function demoRuntime(instance?: WebAssembly.Instance) {
  const wasm = instance?.exports as Kernels | undefined;
  const weights = wasm ? new Float32Array(wasm.memory.buffer, wasm.weights(), terms * 2) : new Float32Array(terms * 2);
  return {
    life: wasm ? {
      board: new Uint8Array(wasm.memory.buffer, wasm.cells(), columns * rows),
      tick: (rule = conway) => wasm.tick(rule),
      runtime: 'Rust / Wasm',
    } : localSimulation(),
    weights,
    distance(left: string, right: string) {
      const a = Array.from(left, c => c.codePointAt(0)!);
      const b = Array.from(right, c => c.codePointAt(0)!);
      if (!wasm || a.length > 64 || b.length > 64) return distance(left, right);
      const text = new Uint32Array(wasm.memory.buffer, wasm.phrases(), 128);
      text.set(a);
      text.set(b, 64);
      return wasm.edits(a.length, b.length);
    },
    checkIn(balance: number, miles: number) {
      return wasm ? Number(wasm.check_in(BigInt(balance), BigInt(miles))) : balance + miles;
    },
    cosine(count: number) {
      if (wasm) return Math.sqrt(wasm.cosine_squared(count));
      let dot = 0, a = 0, b = 0;
      for (let i = 0; i < count * 2; i += 2) {
        const x = weights[i], y = weights[i + 1];
        dot += x * y;
        a += x * x;
        b += y * y;
      }
      return a * b ? dot / Math.sqrt(a * b) : 0;
    },
    payoff: wasm?.payoff ?? ((defect: number, other: number) => other ? 1 : 2 + defect),
    posterior: wasm?.posterior ?? ((prior: number, likelihood: number, falseAlarm: number) =>
      prior * likelihood / (prior * likelihood + (1 - prior) * falseAlarm)),
    readingEase: wasm?.reading_ease ?? ((length: number, syllables: number) => 206.835 - 1.015 * length - 84.6 * syllables),
    grade: wasm?.grade_level ?? ((length: number, syllables: number) => .39 * length + 11.8 * syllables - 15.59),
  };
}
export type Runtime = ReturnType<typeof demoRuntime>;

export async function loadRuntime() {
  try {
    const response = await fetch('/wasm/workshop.wasm', { signal: AbortSignal.timeout?.(5000) });
    if (response.ok) {
      const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
      return demoRuntime(instance);
    }
  } catch {
    // Content policies and older browsers may disable WebAssembly.
  }
  return demoRuntime();
}
