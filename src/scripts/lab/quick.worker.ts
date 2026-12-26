import variant from '@jitl/quickjs-wasmfile-release-sync';
import { newQuickJSWASMModuleFromVariant, shouldInterruptAfterDeadline } from 'quickjs-emscripten-core';

// User source runs only inside a fresh QuickJS VM. No JS host bindings, DOM,
// network, filesystem or module loader are provided to guest programs.
const vm = newQuickJSWASMModuleFromVariant(variant);
self.onmessage = async ({ data: program }: MessageEvent<string>) => {
  try {
    const engine = await vm;
    self.postMessage({ running: true });
    const value = engine.evalCode(program, {
      memoryLimitBytes: 4 * 1024 * 1024,
      maxStackSizeBytes: 256 * 1024,
      shouldInterrupt: shouldInterruptAfterDeadline(Date.now() + 400),
    });
    if (typeof value !== 'string' || value.length > 100000) throw new Error('Return a smaller result.');
    self.postMessage({ value });
  } catch (error) {
    const message = (error as Error)?.message || 'Couldn’t run that code in WebAssembly.';
    self.postMessage({ error: String(message).slice(0, 300) });
  }
};
