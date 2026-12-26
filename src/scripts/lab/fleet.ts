import type { MainModule, ClassHandle } from 'node-seal';

export const lengths = [4, 3, 3, 2] as const;
export const sector = (index: number) => Number(index % 8 >= 4) + Number(index >= 32) * 2;
export const coordinate = (index: number) => 'ABCDEFGH'[index >> 3] + (index % 8 + 1);

export function placeShips() {
  const cells = new BigInt64Array(64);
  lengths.forEach((length, i) => {
    const vertical = Math.random() < .5;
    const base = (i % 2) * 4 + (i >> 1) * 32;
    const line = Math.floor(Math.random() * 4);
    const offset = Math.floor(Math.random() * (5 - length));
    for (let j = 0; j < length; j++) {
      cells[base + (vertical ? line + (j + offset) * 8 : line * 8 + offset + j)] = 1n;
    }
  });
  return cells;
}

// All key material stays in the dedicated worker. This is a same-device teaching
// example, with no security boundary between the person playing and the dealer.
export function encryptFleet(seal: MainModule, cells: BigInt64Array) {
  const resources: ClassHandle[] = [];
  const keep = <T extends ClassHandle>(value: T) => { resources.push(value); return value; };
  const dispose = () => { while (resources.length) resources.pop()!.delete(); };
  try {
    const degree = 4096;
    const security = seal.SecLevelType.tc128;
    const params = keep(new seal.EncryptionParameters(seal.SchemeType.bfv));
    params.setPolyModulusDegree(degree);
    params.setCoeffModulus(keep(seal.CoeffModulus.BFVDefault(degree, security)));
    params.setPlainModulus(keep(seal.PlainModulus.Batching(degree, 20)));
    const context = keep(new seal.SEALContext(params, true, security));
    if (!context.parametersSet()) throw new Error(context.parameterErrorMessage());

    const keygen = keep(new seal.KeyGenerator(context));
    const encryptor = keep(new seal.Encryptor(context, keep(keygen.createPublicKey())));
    const decryptor = keep(new seal.Decryptor(context, keep(keygen.secretKey())));
    const encoder = keep(new seal.BatchEncoder(context));
    const evaluator = keep(new seal.Evaluator(context));
    const plain = keep(new seal.Plaintext());
    const fleet = keep(new seal.Ciphertext());
    const selected = keep(new seal.Ciphertext());
    encoder.encode(cells, plain);
    encryptor.encrypt(plain, fleet);
    cells.fill(0n);
    const mask = new BigInt64Array(64);
    encoder.encode(mask, plain);

    function fire(cell: number) {
      if (!Number.isInteger(cell) || cell < 0 || cell >= 64) throw new RangeError('Invalid cell');
      mask.fill(0n);
      mask[cell] = 1n;
      encoder.encode(mask, plain);
      evaluator.multiplyPlain(fleet, plain, selected);
      decryptor.decrypt(selected, plain);
      return encoder.decodeBigInt64(plain)[cell] === 1n;
    }
    return { fire, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
