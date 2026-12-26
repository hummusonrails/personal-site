// A worker belongs to one run only. Terminate it on completion or on timeout,
// including VM failures or code which doesn't reach an interrupt check.
export async function evaluate(program: string, engine: 'QuickJS' | 'Ruby' = 'QuickJS'): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const worker = engine === 'Ruby'
      ? new Worker(new URL('./ruby.worker.ts', import.meta.url), { type: 'module' })
      : new Worker(new URL('./quick.worker.ts', import.meta.url), { type: 'module' });
    let timer = window.setTimeout(() => fail('Download timed out. Check your connection and run again.'), 30000);
    function close() {
      window.clearTimeout(timer);
      worker.terminate();
    }
    function fail(message: string) {
      close();
      reject(new Error(message));
    }
    worker.onmessage = ({ data }) => {
      if (data.running) {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => fail('Execution time limit reached.'), 1500);
        return;
      }
      if (data.error) return fail(data.error);
      close();
      try {
        resolve(JSON.parse(data.value));
      } catch {
        fail('Could not read the result.');
      }
    };
    worker.onerror = worker.onmessageerror = () => fail(engine + ' needs WebAssembly. Try the GitHub version.');
    worker.postMessage(program);
  });
}
