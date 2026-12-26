// Only the WASI calls the synchronous Go reactor needs at startup.
// Empty command line and environment. No filesystem, sockets or timers.
function goReactor(module: WebAssembly.Module) {
  let memory: WebAssembly.Memory;
  const empty = (n: number, bytes: number) => {
    const view = new DataView(memory.buffer);
    view.setUint32(n, 0, true);
    view.setUint32(bytes, 0, true);
    return 0;
  };
  const wasi = {
    args_sizes_get: empty, environ_sizes_get: empty,
    args_get: () => 0, environ_get: () => 0, sched_yield: () => 0,
    fd_write: () => 8, poll_oneoff: () => 52,
    proc_exit: () => { throw Error('Go stopped'); },
    random_get(offset: number, length: number) {
      crypto.getRandomValues(new Uint8Array(memory.buffer, offset, length));
      return 0;
    },
    clock_time_get(id: number, _precision: bigint, offset: number) {
      const ms = id === 0 ? Date.now() : performance.now();
      new DataView(memory.buffer).setBigUint64(offset, BigInt(Math.trunc(ms * 1e6)), true);
      return 0;
    },
  };
  const { exports } = new WebAssembly.Instance(module, { wasi_snapshot_preview1: wasi });
  memory = exports.memory as WebAssembly.Memory;
  (exports._initialize as () => void)();
  return exports;
}

export function linkBadge(rust: WebAssembly.Module, go: WebAssembly.Module) {
  // Bind the Go exports directly to the Rust imports. No JS callbacks between guests.
  const registry = goReactor(go);
  const { exports } = new WebAssembly.Instance(rust, { registry });
  const memory = exports.memory as WebAssembly.Memory;
  const address = (exports.name as () => number)();
  const greet = exports.greet as (bytes: number) => number;
  const encoder = new TextEncoder();
  return {
    clear: registry.clear as () => void,
    visit(name: string) {
      const bytes = encoder.encode(name.normalize('NFC').trim());
      if (bytes.length > 96) return 0;
      new Uint8Array(memory.buffer, address, bytes.length).set(bytes);
      return greet(bytes.length);
    },
  };
}
