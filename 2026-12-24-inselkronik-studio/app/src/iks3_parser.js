// iks3_parser.js — Pure ESM binary parser for Inselkronik Studio IKS3 v1 snapshots
export function parseIKS3(buffer, byteOffset = 0, byteLength = buffer.byteLength) {
  const dv = new DataView(buffer, byteOffset, byteLength);
  if (byteLength < 64) {
    throw new Error(`IKS3 buffer too small: ${byteLength} bytes`);
  }
  const magic = String.fromCharCode(
    dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)
  );
  if (magic !== "IKS3") {
    throw new Error(`Invalid IKS3 magic: "${magic}"`);
  }

  const version = dv.getUint16(4, true);
  if (version !== 1) {
    throw new Error(`Unsupported IKS3 version: ${version}`);
  }
  const flags = dv.getUint16(6, true);
  const tick = dv.getUint32(8, true);
  const year = dv.getUint32(12, true);
  const mapW = dv.getUint16(16, true);
  const mapH = dv.getUint16(18, true);
  const provCount = dv.getUint16(20, true);
  const nationCount = dv.getUint16(22, true);
  const cityCount = dv.getUint16(24, true);
  const routeCount = dv.getUint16(26, true);
  const armyCount = dv.getUint16(28, true);
  const fleetCount = dv.getUint16(30, true);

  const worldPop = dv.getFloat32(32, true);
  const worldGdp = dv.getFloat32(36, true);
  const tradeVol = dv.getFloat32(40, true);
  const gini = dv.getFloat32(44, true);
  const inflation = dv.getFloat32(48, true);
  const avgUnrest = dv.getFloat32(52, true);

  const cells = mapW * mapH;
  const expectedLen =
    64 +
    cells * 5 +
    provCount * 32 +
    cityCount * 16 +
    routeCount * 16 +
    armyCount * 16 +
    fleetCount * 16 +
    nationCount * 32;

  if (byteLength < expectedLen) {
    throw new Error(`IKS3 truncated: got ${byteLength}, expected ${expectedLen}`);
  }

  let off = 64;
  const heightmap = new Uint8Array(cells);
  heightmap.set(new Uint8Array(buffer, byteOffset + off, cells));
  off += cells;

  const biomemap = new Uint8Array(cells);
  biomemap.set(new Uint8Array(buffer, byteOffset + off, cells));
  off += cells;

  const provinceIdMap = new Uint16Array(cells);
  for (let i = 0; i < cells; i++) {
    provinceIdMap[i] = dv.getUint16(off + i * 2, true);
  }
  off += cells * 2;

  const borderMask = new Uint8Array(cells);
  borderMask.set(new Uint8Array(buffer, byteOffset + off, cells));
  off += cells;

  const provinces = new Array(provCount);
  for (let i = 0; i < provCount; i++) {
    const pFlags = dv.getUint8(off + 9);
    provinces[i] = {
      id: dv.getUint16(off, true),
      owner: dv.getUint16(off + 2, true),
      cx: dv.getUint16(off + 4, true),
      cy: dv.getUint16(off + 6, true),
      biome: dv.getUint8(off + 8),
      flags: pFlags,
      isCoastal: (pFlags & 1) !== 0,
      hasCity: (pFlags & 2) !== 0,
      hasFamine: (pFlags & 4) !== 0,
      hasPlague: (pFlags & 8) !== 0,
      cityLevel: dv.getUint8(off + 10),
      cultureId: dv.getUint8(off + 11),
      pop: dv.getFloat32(off + 12, true),
      gdp: dv.getFloat32(off + 16, true),
      unrest: dv.getFloat32(off + 20, true),
      foodPrice: dv.getFloat32(off + 24, true),
      prosperity: dv.getFloat32(off + 28, true),
    };
    off += 32;
  }

  const cities = new Array(cityCount);
  for (let i = 0; i < cityCount; i++) {
    cities[i] = {
      provId: dv.getUint16(off, true),
      owner: dv.getUint16(off + 2, true),
      cx: dv.getUint16(off + 4, true),
      cy: dv.getUint16(off + 6, true),
      level: dv.getUint8(off + 8),
      districtsMask: dv.getUint8(off + 9),
      epoch: dv.getUint8(off + 10),
      pop: dv.getFloat32(off + 12, true),
    };
    off += 16;
  }

  const routes = new Array(routeCount);
  for (let i = 0; i < routeCount; i++) {
    routes[i] = {
      fromProv: dv.getUint16(off, true),
      toProv: dv.getUint16(off + 2, true),
      goodId: dv.getUint8(off + 4),
      isSea: dv.getUint8(off + 5) === 1,
      volume: dv.getFloat32(off + 8, true),
      value: dv.getFloat32(off + 12, true),
    };
    off += 16;
  }

  const armies = new Array(armyCount);
  for (let i = 0; i < armyCount; i++) {
    armies[i] = {
      id: dv.getUint16(off, true),
      owner: dv.getUint16(off + 2, true),
      provId: dv.getUint16(off + 4, true),
      targetProv: dv.getUint16(off + 6, true),
      cx: dv.getUint16(off + 8, true),
      cy: dv.getUint16(off + 10, true),
      strength: dv.getUint16(off + 12, true),
      supplyPct: dv.getUint8(off + 14),
      state: dv.getUint8(off + 15),
    };
    off += 16;
  }

  const fleets = new Array(fleetCount);
  for (let i = 0; i < fleetCount; i++) {
    fleets[i] = {
      id: dv.getUint16(off, true),
      owner: dv.getUint16(off + 2, true),
      provId: dv.getUint16(off + 4, true),
      targetProv: dv.getUint16(off + 6, true),
      cx: dv.getUint16(off + 8, true),
      cy: dv.getUint16(off + 10, true),
      ships: dv.getUint16(off + 12, true),
      supplyPct: dv.getUint8(off + 14),
      state: dv.getUint8(off + 15),
    };
    off += 16;
  }

  const nations = new Array(nationCount);
  for (let i = 0; i < nationCount; i++) {
    nations[i] = {
      id: dv.getUint16(off, true),
      color: [dv.getUint8(off + 2), dv.getUint8(off + 3), dv.getUint8(off + 4)],
      epoch: dv.getUint8(off + 5),
      techCount: dv.getUint8(off + 6),
      crisisMask: dv.getUint8(off + 7),
      pop: dv.getFloat32(off + 8, true),
      gdp: dv.getFloat32(off + 12, true),
      treasury: dv.getFloat32(off + 16, true),
      debt: dv.getFloat32(off + 20, true),
      inflation: dv.getFloat32(off + 24, true),
      gini: dv.getFloat32(off + 28, true),
    };
    off += 32;
  }

  return {
    magic,
    version,
    deterministic: (flags & 1) !== 0,
    tick,
    year,
    mapW,
    mapH,
    provCount,
    nationCount,
    cityCount,
    routeCount,
    armyCount,
    fleetCount,
    worldPop,
    worldGdp,
    tradeVol,
    gini,
    inflation,
    avgUnrest,
    heightmap,
    biomemap,
    provinceIdMap,
    borderMask,
    provinces,
    cities,
    routes,
    armies,
    fleets,
    nations,
    byteLength: expectedLen,
  };
}
