/**
 * Browser / Node.js decoder for Trommelklang Schema v1.0 masked Chladni grids.
 * Works with both Node.js (Buffer) and browsers (atob).
 */
function b64ToBytes(b64) {
  if (typeof Buffer !== "undefined") {
    const buf = Buffer.from(b64, "base64");
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function unpackMask(maskB64, nx, ny) {
  const bytes = b64ToBytes(maskB64);
  const n = nx * ny;
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    mask[i] = (bytes[i >> 3] >> (i & 7)) & 1;
  }
  return mask;
}

export function decodeChladniGrid(chladni, mask) {
  const { grid_nx: nx, grid_ny: ny, dtype, scale, data_b64 } = chladni;
  const n = nx * ny;
  if (mask.length !== n) throw new Error(`mask length ${mask.length} != ${n}`);
  const bytes = b64ToBytes(data_b64);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Float64Array(n);
  let k = 0;
  if (dtype === "int8") {
    for (let i = 0; i < n; i++) {
      if (mask[i]) out[i] = dv.getInt8(k++) * scale;
    }
  } else if (dtype === "int16") {
    for (let i = 0; i < n; i++) {
      if (mask[i]) {
        out[i] = dv.getInt16(k * 2, true) * scale;
        k++;
      }
    }
  } else {
    throw new Error(`Unsupported dtype: ${dtype}`);
  }
  return out;
}
