import { runRuby } from './microphone';

self.onmessage = async ({ data }: MessageEvent<string>) => {
  let instance;
  try {
    const response = await fetch('/wasm/microphone.wasm');
    if (!response.ok) throw Error();
    ({ instance } = await WebAssembly.instantiate(await response.arrayBuffer()));
  } catch {
    self.postMessage({ error: 'Ruby couldn’t load. Try again in a browser with WebAssembly support.' });
    return;
  }
  self.postMessage({ running: true });
  try {
    self.postMessage({ value: JSON.stringify(runRuby(instance, data)) });
  } catch (error) {
    const message = error instanceof WebAssembly.RuntimeError
      ? 'The Ruby VM stopped. Try a shorter loop or a smaller input.'
      : (error as Error).message;
    self.postMessage({ error: message });
  }
};
