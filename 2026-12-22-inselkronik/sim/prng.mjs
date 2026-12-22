// Pure 32-bit deterministic PRNG (sfc32 + splitmix32). Zero BigInt, zero Math.random().

export function splitmix32(seed) {
  let a = seed >>> 0;
  return function nextUint32() {
    a = (a + 0x9e3779b9) >>> 0;
    let t = a ^ (a >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t = t ^ (t >>> 15);
    t = Math.imul(t, 0x735a2d97);
    return (t ^ (t >>> 15)) >>> 0;
  };
}

const INV_2P32 = 2.3283064365386963e-10;

export function createRng(seed) {
  const sm = splitmix32(seed >>> 0);
  let a = sm();
  let b = sm();
  let c = sm();
  let d = sm();
  for (let i = 0; i < 12; i++) {
    const t = (a + b + d) >>> 0;
    d = (d + 1) >>> 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) >>> 0;
    c = ((c << 21) | (c >>> 11)) >>> 0;
    c = (c + t) >>> 0;
  }

  function nextU32() {
    const t = (a + b + d) >>> 0;
    d = (d + 1) >>> 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) >>> 0;
    c = ((c << 21) | (c >>> 11)) >>> 0;
    c = (c + t) >>> 0;
    return t;
  }

  function next() {
    return nextU32() * INV_2P32;
  }

  function int(maxExclusive) {
    return (nextU32() * INV_2P32 * maxExclusive) | 0;
  }

  function shuffleInPlace(arr, len = arr.length) {
    for (let i = len - 1; i > 0; i--) {
      const t = (a + b + d) >>> 0;
      d = (d + 1) >>> 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) >>> 0;
      c = ((c << 21) | (c >>> 11)) >>> 0;
      c = (c + t) >>> 0;
      const j = (t * INV_2P32 * (i + 1)) | 0;
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  return { next, nextU32, int, shuffleInPlace };
}
