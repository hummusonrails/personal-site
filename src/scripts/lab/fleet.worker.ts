import SEAL from 'node-seal';
import { encryptFleet, placeShips } from './fleet';

// Let Emscripten resolve the static Wasm URL that Vite fingerprints for us.
async function start() {
  const seal = await SEAL({ locateFile: undefined });
  let game = encryptFleet(seal, placeShips());
  self.onmessage = ({ data }: MessageEvent<number | 'reset'>) => {
    try {
      if (data === 'reset') {
        game.dispose();
        game = encryptFleet(seal, placeShips());
        self.postMessage({ ready: true });
      } else {
        const hit = game.fire(data);
        self.postMessage({ cell: data, hit });
      }
    } catch {
      self.postMessage({ failed: true });
    }
  };
  self.postMessage({ ready: true });
}
void start().catch(() => self.postMessage({ failed: true }));
