// shaders.js — GLSL ES 3.00 Shader für Inselkronik Studio WebGL2 (11 Layer + Visual Polishes, Phase 2: Jahreszeiten, Auswahl-/Nationen-Umriss, Krisen-Aura, Handelspulse, Qualitätsstufen; Phase 3: weisse Winter-Schneedecke, Schneegrenze, Wolkenschicht, Belagerung/Seeschlacht, 3D-Pinselring)
export const COMMON = /* glsl */ `
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = r * p * 2.03; a *= 0.5; }
  return s;
}
float fbm3(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.07 + 3.1; a *= 0.5; }
  return s;
}
`;

// ---------------------------------------------------------------- Terrain
export const TERRAIN_VS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec2 aGrid; // Zellkoordinate 0..255
uniform mat4 uViewProj;
uniform sampler2D uHeight;
uniform float uVScale;
uniform float uSkirtDepth;
out vec3 vWorld;
out vec2 vUV;
void main() {
  float h = texelFetch(uHeight, ivec2(aGrid), 0).r;
  // Polish (a): weiche Randschürze, damit der 256x256-Plattenrand nahtlos im Tiefsee-Boden verschwindet
  float edgeCell = min(min(aGrid.x, 255.0 - aGrid.x), min(aGrid.y, 255.0 - aGrid.y));
  if (h < 0.0) {
    float edgeSink = 1.0 - smoothstep(0.0, 10.0, edgeCell);
    h = mix(h, min(h, uSkirtDepth * 0.65), edgeSink);
  }
  if (aGrid.x < 0.5 || aGrid.y < 0.5 || aGrid.x > 254.5 || aGrid.y > 254.5) {
    h = min(h, uSkirtDepth);
  }
  vec3 p = vec3(aGrid.x - 127.5, h * uVScale, aGrid.y - 127.5);
  vWorld = p;
  vUV = (aGrid + 0.5) / 256.0;
  gl_Position = uViewProj * vec4(p, 1.0);
}
`;

export const TERRAIN_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
in vec3 vWorld;
in vec2 vUV;
out vec4 fragColor;

uniform sampler2D uHeight;
uniform sampler2D uMoist;
uniform sampler2D uRiver;
uniform usampler2D uProv;
uniform sampler2D uProvData;   // 512x4 RGBA32F:
// Row 0: realmR, realmG, realmB, realmId
// Row 1: gdpNorm, popNorm, unrestNorm, tradeNorm
// Row 2: priceNorm, fertilityNorm, militaryNorm, supplyNorm
// Row 3: cultureId, ideologyId, crisisFlags, prosperityNorm
uniform float uVScale;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;
uniform float uTime;
uniform int uOverlay;
uniform int uHoverProv;
uniform int uSelProv;
uniform float uCloudAmount;
uniform float uCloudScale;
uniform vec2 uCloudWind;
uniform vec3 uTint;
uniform float uBorderStrength;
uniform float uSeaLevel;
uniform float uSkirtDepth;
uniform vec3 uDeepColor;
// ---- Phase 2
uniform float uSeason;             // 0 = Frühling, 1 = Sommer, 2 = Herbst, 3 = Winter (stetig, Übergang gemischt)
uniform float uCloudShadowStrength; // 0 = aus (low) .. 1 = voll (high/ultra)
uniform float uAOStrength;          // Skalierung der Kavitäts-AO
uniform int uSelRealm;              // Reich der gewählten Provinz (-1 = keine)
uniform int uNationHighlight;       // 1 = Reichs-Umriss der gewählten Provinz zeichnen
uniform int uCrisisEnabled;         // 1 = Krisen-Aura anzeigen
// ---- Phase 3
uniform float uSnowlineH;           // Schneegrenze in Hoeheneinheiten (Heightmap-Einheiten)
uniform float uWinterSnow;          // 0..1 Winteranteil (deckende Schneedecke auf Hochland/Huegeln)
uniform float uSnowCover;           // 1 = deckende Winterdecke, 0 = nur Gipfelschnee (Nicht-Terrain-Layer)
uniform float uLayerCloud;          // Staerke der driftenden Wolkenschicht (Schatten), 0 = aus
#define MAX_FX 12
uniform int uFxCount;
uniform vec4 uFx[MAX_FX];           // x, z, Typ (0 Belagerung, 1 Seeschlacht), Staerke
uniform float uFxScale;
uniform int uBrushActive;
uniform vec3 uBrush;                // x, z, Radius (Welt)
uniform vec3 uBrushColor;
uniform float uMoodSat;             // Phase 4: Saettigung der Lichtstimmung (1 = unveraendert)
uniform float uAtlasMode;           // Phase 9: 1 = strategischer Atlas-Modus (scharfe Grenzen, Hoehenlinien)
// ---- Phase 10
uniform sampler2D uP11;             // Phase 11: 512x1 RGBA8: Finanzen, Seehandel, Technologiestufe, Reserve
uniform sampler2D uP12;             // Phase 12: 512x1 RGBA8: Urbanisierung, Soziale Unruhe, Netto-Migration, Reserve
uniform sampler2D uP13;             // Phase 13: 512x1 RGBA8: Energiebilanz, Emissionen, Netzstress, Reserve
uniform sampler2D uP14;             // Phase 14: 512x1 RGBA8: Gefahrenrisiko, Katastrophenschaden, Resilienzindex, Reserve
uniform sampler2D uP15;             // Phase 15: 512x1 RGBA8: Institutionenvertrauen, Informationssicherheit, Medienreichweite, Reserve
uniform sampler2D uP16;             // Phase 16: 512x1 RGBA8: Gesundheitsindex, Epidemierisiko, Versorgungskapazitaet, Reserve
uniform sampler2D uP17;             // Phase 17: 512x1 RGBA8: Rechtsstaatlichkeit, Kriminalitaet, Korruption, Reserve
uniform sampler2D uP18;             // Phase 18: 512x1 RGBA8: Humankapital, Forschungsleistung, Orbitalabdeckung, Reserve
uniform sampler2D uEco10;           // 512x2 RGBA8: Zeile 0 = Kultur-Ausstrahlung, Alphabetisierung, Oekologie, Reserve; Zeile 1 = Wald, Bodenfruchtbarkeit, Verschmutzung, Zustand gesetzt
uniform float uEcologyFX;           // 1 = Oekologie-Relief-Modulation aktiv (Layer ecologyFX)

// Phase 7: Wetter-Atmosphaere je Provinz (x, z, Art 1 Duerrre.., Staerke) + Wirkradius
#define MAX_WX 32
uniform int uWxCount;
uniform vec4 uWx[MAX_WX];
uniform float uWxR[MAX_WX];
vec3 phase7Weather(vec3 lit, vec2 p, bool sea) {
  for (int i = 0; i < MAX_WX; i++) {
    if (i >= uWxCount) break;
    vec4 w = uWx[i];
    float rad = max(uWxR[i], 3.0);
    vec2 d = p - w.xy;
    float dist = length(d);
    float fall = 1.0 - smoothstep(rad * 0.70, rad * 1.12, dist);
    if (fall <= 0.001) continue;
    float inten = clamp(w.w, 0.0, 1.0) * fall;
    int kind = int(w.z + 0.5);
    if (kind == 2) {
      // Sturmflut: dunkle, rotierende Boeen-Schatten und wandernde Sturmringe
      float ang = atan(d.y, d.x);
      float swirl = 0.5 + 0.5 * sin(ang * 3.0 + dist * 0.42 - uTime * 1.3);
      float rings = 0.5 + 0.5 * sin(dist * 1.05 - uTime * 2.6);
      float band = smoothstep(0.30, 0.80, swirl) * (0.45 + 0.55 * rings);
      lit = mix(lit, lit * vec3(0.34, 0.40, 0.54) + vec3(0.02, 0.03, 0.05), inten * (0.42 + 0.40 * band));
      float ringLine = 1.0 - smoothstep(0.0, 0.9, abs(dist - rad * (0.35 + 0.55 * fract(uTime * 0.25))));
      lit = mix(lit, vec3(0.20, 0.24, 0.32), inten * ringLine * 0.45);
    } else if (sea) {
      continue;
    } else if (kind == 1) {
      // Duerre: warmer gold-bernsteinfarbener Hitzeschimmer
      float shim = 0.5 + 0.5 * sin(p.x * 1.6 + sin(p.y * 0.9 + uTime * 1.7) * 2.0 + uTime * 2.4);
      lit = mix(lit, vec3(0.93, 0.68, 0.24), inten * (0.46 + 0.14 * shim));
      lit += vec3(0.10, 0.06, 0.01) * inten * shim;
    } else if (kind == 3) {
      // Kaeltewelle: blasser eisblauer Frostschleier mit kristallinem Ring
      float cry = smoothstep(0.62, 0.96, abs(sin(p.x * 2.2 + p.y * 0.7) * sin(p.y * 2.2 - p.x * 0.5)));
      float ring = 1.0 - smoothstep(0.0, 1.3, abs(dist - rad * 0.66));
      lit = mix(lit, vec3(0.74, 0.87, 0.98), inten * (0.50 + 0.18 * cry));
      lit = mix(lit, vec3(0.90, 0.97, 1.0), inten * ring * 0.55);
    } else if (kind == 4) {
      // Rekordernte: sanfter warm gold-gruener Glanz
      float sheen = 0.5 + 0.5 * sin((p.x - p.y) * 0.55 - uTime * 1.1);
      lit = mix(lit, vec3(0.74, 0.80, 0.30), inten * (0.42 + 0.10 * sheen));
      lit += vec3(0.06, 0.06, 0.01) * inten * sheen;
    }
  }
  return lit;
}

${COMMON}

// Mischt vier Saisonwerte stetig entlang uSeason (zyklisch Winter -> Frühling).
vec3 seasonMix3(vec3 a, vec3 b, vec3 c, vec3 d) {
  float s = mod(uSeason, 4.0);
  if (s < 1.0) return mix(a, b, smoothstep(0.0, 1.0, s));
  if (s < 2.0) return mix(b, c, smoothstep(0.0, 1.0, s - 1.0));
  if (s < 3.0) return mix(c, d, smoothstep(0.0, 1.0, s - 2.0));
  return mix(d, a, smoothstep(0.0, 1.0, s - 3.0));
}
float seasonMix1(float a, float b, float c, float d) { return seasonMix3(vec3(a), vec3(b), vec3(c), vec3(d)).x; }

float H(ivec2 c) { c = clamp(c, ivec2(0), ivec2(255)); return texelFetch(uHeight, c, 0).r * uVScale; }
float HB(vec2 c) {
  vec2 i = floor(c), f = fract(c);
  ivec2 k = ivec2(i);
  return mix(mix(H(k), H(k + ivec2(1, 0)), f.x), mix(H(k + ivec2(0, 1)), H(k + ivec2(1, 1)), f.x), f.y);
}
uint P(ivec2 c) { c = clamp(c, ivec2(0), ivec2(255)); return texelFetch(uProv, c, 0).r; }
vec4 provRow(uint id, int row) { return texelFetch(uProvData, ivec2(int(min(id, 511u)), row), 0); }
int realmOf(uint id) { return int(provRow(id, 0).a + 0.5); }

vec3 borders(vec2 cell, uint id, int mark) {
  vec2 f = fract(cell);
  ivec2 c = ivec2(floor(cell));
  int myRealm = realmOf(id);
  float pw = 1e3, rw = 1e3, mw = 1e3;
  vec2 fw = max(fwidth(cell), vec2(1e-5));
  ivec2 offs[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
  for (int k = 0; k < 4; k++) {
    ivec2 nc = c + offs[k];
    if (nc.x < 0 || nc.y < 0 || nc.x > 255 || nc.y > 255) continue;
    uint q = P(nc);
    if (q == id) continue;
    float de = k == 0 ? 1.0 - f.x : k == 1 ? f.x : k == 2 ? 1.0 - f.y : f.y;
    float fwE = k < 2 ? fw.x : fw.y;
    float dpx = de / fwE;
    if (mark >= 0 && int(id) == mark) mw = min(mw, dpx);
    if (q == 65535u) continue;
    if (realmOf(q) != myRealm) rw = min(rw, dpx); else pw = min(pw, dpx);
  }
  for (int k = 0; k < 4; k++) {
    ivec2 o = ivec2((k & 1) == 0 ? 1 : -1, (k & 2) == 0 ? 1 : -1);
    ivec2 nc = c + o;
    if (nc.x < 0 || nc.y < 0 || nc.x > 255 || nc.y > 255) continue;
    uint q = P(nc);
    if (q == id) continue;
    uint qx = P(c + ivec2(o.x, 0)), qy = P(c + ivec2(0, o.y));
    if (qx == id && qy == id) {
      vec2 corner = vec2(o.x > 0 ? 1.0 - f.x : f.x, o.y > 0 ? 1.0 - f.y : f.y) / fw;
      float dpx = length(corner);
      if (mark >= 0 && int(id) == mark) mw = min(mw, dpx);
      if (q == 65535u) continue;
      if (realmOf(q) != myRealm) rw = min(rw, dpx); else pw = min(pw, dpx);
    }
  }
  float provLine = (1.0 - smoothstep(0.35, 1.05, pw)) * 0.85;
  float realmLine = 1.0 - smoothstep(0.9, 1.9, rw);
  float markLine = 1.0 - smoothstep(1.4, 3.4, mw);
  return vec3(provLine, realmLine, markLine);
}

vec3 ramp3(vec3 a, vec3 b, vec3 c, float t) {
  t = clamp(t, 0.0, 1.0);
  return t < 0.5 ? mix(a, b, t * 2.0) : mix(b, c, t * 2.0 - 1.0);
}

vec3 cultureColor(int cid) {
  int k = cid % 8;
  if (k == 0) return vec3(0.306, 0.475, 0.655); // #4E79A7
  if (k == 1) return vec3(0.949, 0.557, 0.169); // #F28E2B
  if (k == 2) return vec3(0.882, 0.341, 0.349); // #E15759
  if (k == 3) return vec3(0.463, 0.718, 0.698); // #76B7B2
  if (k == 4) return vec3(0.349, 0.631, 0.310); // #59A14F
  if (k == 5) return vec3(0.929, 0.788, 0.282); // #EDC948
  if (k == 6) return vec3(0.690, 0.478, 0.631); // #B07AA1
  return vec3(0.612, 0.459, 0.373);             // #9C755F
}

vec3 ideologyColor(int iid) {
  int k = iid % 5;
  if (k == 0) return vec3(0.24, 0.50, 0.78); // Maritime Republic / Liberal
  if (k == 1) return vec3(0.76, 0.30, 0.28); // Imperial Autocracy
  if (k == 2) return vec3(0.86, 0.66, 0.22); // Merchant Guilds
  if (k == 3) return vec3(0.28, 0.64, 0.44); // Agrarian Commonwealth
  return vec3(0.56, 0.36, 0.72);             // Technocratic / Reformist
}

// Phase 2: Abstand (in Bildschirm-Pixeln) zur Grenze der gewählten Provinz (selProv >= 0)
// bzw. des gewählten Reichs (selRealm >= 0). Innerhalb wie ausserhalb, inkl. Küste.
bool inTarget(uint q, int selProv, int selRealm) {
  if (q == 65535u) return false;
  if (selProv >= 0) return int(q) == selProv;
  return realmOf(q) == selRealm;
}

float edgeDist(vec2 cell, uint pid, int selProv, int selRealm) {
  bool here = pid != 65535u && inTarget(pid, selProv, selRealm);
  vec2 fw = max(fwidth(cell), vec2(1e-4));
  float best = 1e4;
  for (int j = -3; j <= 3; j++) {
    for (int i = -3; i <= 3; i++) {
      if (i == 0 && j == 0) continue;
      ivec2 nc = clamp(ivec2(floor(cell)) + ivec2(i, j), ivec2(0), ivec2(255));
      uint q = texelFetch(uProv, nc, 0).r;
      bool there = inTarget(q, selProv, selRealm);
      if (there == here) continue;
      vec2 mid = (cell + vec2(nc)) * 0.5;
      best = min(best, length((mid - cell) / fw));
    }
  }
  return best;
}

void main() {
  vec2 cell = vUV * 256.0 - 0.5;
  float h = vWorld.y / uVScale;
  ivec2 ci = ivec2(floor(cell + 0.5));

  float hl = HB(cell + vec2(-1.0, 0.0)), hr = HB(cell + vec2(1.0, 0.0));
  float hd = HB(cell + vec2(0.0, -1.0)), hu = HB(cell + vec2(0.0, 1.0));
  vec3 n = normalize(vec3(hl - hr, 2.0, hd - hu));
  float sl = HB(cell + vec2(-2.0, 0.0)), sr = HB(cell + vec2(2.0, 0.0));
  float sd = HB(cell + vec2(0.0, -2.0)), su = HB(cell + vec2(0.0, 2.0));
  vec3 ns = normalize(vec3(sl - sr, 4.0, sd - su));
  n = normalize(mix(n, ns, 0.45));
  float slope = 1.0 - n.y;
  float nvar = fbm(vWorld.xz * 0.35);
  float detFade = 1.0 - smoothstep(60.0, 260.0, length(uCamPos - vWorld));
  vec3 nd = normalize(n + vec3(fbm(vWorld.xz * 1.3) - 0.5, 0.0, fbm(vWorld.xz * 1.3 + 17.0) - 0.5) * 0.35 * smoothstep(0.0, 0.8, h) * mix(0.3, 1.0, detFade));

  float moist = texture(uMoist, vUV).r;
  float river = texture(uRiver, vUV).r;

  vec3 deepSea = uDeepColor * 0.85;
  vec3 shelf = vec3(0.11, 0.28, 0.35);
  vec3 shallow = vec3(0.28, 0.52, 0.50);
  vec3 sand = vec3(0.84, 0.76, 0.55);
  vec3 grass = vec3(0.50, 0.64, 0.29);
  vec3 grassDry = vec3(0.64, 0.63, 0.35);
  vec3 forest = vec3(0.20, 0.36, 0.19);
  vec3 hill = vec3(0.52, 0.51, 0.33);
  vec3 rock = vec3(0.47, 0.44, 0.40);
  vec3 mountain = vec3(0.47, 0.44, 0.40);
  vec3 snow = vec3(0.94, 0.95, 0.97);

  vec3 col;
  float snowCoverPost = 0.0;
  if (h < uSeaLevel) {
    float depth = -h;
    col = mix(shallow, shelf, smoothstep(0.0, 1.8, depth));
    col = mix(col, deepSea, smoothstep(1.6, 8.5, depth));
    col *= 0.92 + 0.16 * nvar;
  } else {
    vec3 lowland = mix(grass, forest, smoothstep(0.46, 0.66, moist + (nvar - 0.5) * 0.25));
    lowland = mix(lowland, grassDry, smoothstep(0.42, 0.2, moist) * 0.7);
    col = mix(sand, lowland, smoothstep(0.15, 0.7, h + (nvar - 0.5) * 0.25));
    col = mix(col, mix(hill, forest, smoothstep(0.5, 0.7, moist) * 0.6), smoothstep(3.2, 6.0, h));
    col = mix(col, mountain, smoothstep(7.0, 10.5, h + (nvar - 0.5) * 1.5));
    float rockiness = smoothstep(0.36, 0.66, slope) * smoothstep(1.2, 3.5, h);
    col = mix(col, rock * (0.85 + 0.3 * nvar), rockiness);
    // Phase 2: saisonale Gelände-Tönung (sanft) und saisonale Schneegrenze
    float forestM = smoothstep(0.46, 0.66, moist) * (1.0 - smoothstep(6.0, 8.5, h));
    // Phase 7: deutlichere, aber geschmackvolle Saison-Toenung (Fruehling frisch-gruen, Sommer satt, Herbst warm-ocker, Winter kuehl)
    vec3 sTint = seasonMix3(vec3(0.84, 1.18, 0.78), vec3(1.04, 1.05, 0.90), vec3(1.24, 0.94, 0.56), vec3(0.84, 0.91, 1.08));
    col *= sTint;
    float autumn = seasonMix1(0.0, 0.0, 1.0, 0.0);
    vec3 autumnLeaf = mix(vec3(0.80, 0.50, 0.17), vec3(0.70, 0.33, 0.12), nvar);
    col = mix(col, autumnLeaf, autumn * 0.64 * (0.45 + 0.55 * forestM) * (1.0 - smoothstep(8.0, 11.0, h)));
    float winter = seasonMix1(0.0, 0.0, 0.0, 1.0);
    col = mix(col, vec3(0.66, 0.69, 0.70), winter * 0.30 * (1.0 - smoothstep(5.0, 9.0, h)));
    float spring = seasonMix1(1.0, 0.0, 0.0, 0.0);
    col = mix(col, vec3(0.46, 0.74, 0.30), spring * 0.22 * (1.0 - smoothstep(5.0, 8.5, h)));
    // Phase 3 (H1): Schneegrenze in Hoeheneinheiten, weiche Uebergaenge nach Hoehe, Breite (Norden = -z) und Jahreszeit
    float snowLine = uSnowlineH + (nvar - 0.5) * 1.4 - slope * 1.6;
    float latN = clamp(-vWorld.z / 128.0, -1.0, 1.0);
    snowLine -= latN * (0.6 + 1.6 * uWinterSnow);
    float snowAmt = smoothstep(snowLine, snowLine + 1.3, h);
    // Winter: deckende, klar weisse Schneedecke auf Hochland, Huegeln und im Norden; steile Felswaende bleiben teilweise frei
    float covLine = snowLine - 1.3 - 1.3 * uWinterSnow;
    float cover = smoothstep(covLine, covLine + 1.9, h + (nvar - 0.5) * 1.2);
    cover *= 1.0 - smoothstep(0.55, 0.92, slope) * 0.55;
    cover *= uSnowCover;
    snowAmt = max(snowAmt, cover * uWinterSnow);
    float dust = uWinterSnow * smoothstep(covLine - 2.2, covLine + 0.2, h + (nvar - 0.5) * 1.4) * 0.22 * (1.0 - slope * 0.8) * uSnowCover;
    snowAmt = max(snowAmt, clamp(dust, 0.0, 0.35));
    vec3 snowWhite = vec3(0.97, 0.975, 0.985);
    col = mix(col, snowWhite, clamp(snowAmt, 0.0, 1.0));
    snowCoverPost = clamp(snowAmt, 0.0, 1.0);
    col *= 0.92 + 0.16 * fbm(vWorld.xz * 1.7);
    float forestMask = smoothstep(0.46, 0.66, moist) * (1.0 - smoothstep(6.0, 8.5, h)) * smoothstep(0.4, 1.0, h);
    col *= 1.0 - forestMask * 0.18 * smoothstep(0.45, 0.7, fbm(vWorld.xz * 2.6 + 5.0));
  }

  // Kavitäts-AO
  float avg = 0.0;
  for (int k = 1; k <= 2; k++) {
    float r = float(k) * 2.5;
    avg += HB(cell + vec2(r, 0.0)) + HB(cell - vec2(r, 0.0)) + HB(cell + vec2(0.0, r)) + HB(cell - vec2(0.0, r));
  }
  avg /= 8.0;
  float ao = clamp(1.0 - (avg - HB(cell)) * 0.10 * uAOStrength, 0.62, 1.06);

  float ndl = dot(nd, uSunDir);
  float diffuse = max(ndl, 0.0);
  float wrap = clamp((ndl + 0.35) / 1.35, 0.0, 1.0);
  vec3 hemi = mix(uGroundColor, uSkyColor, n.y * 0.5 + 0.5);
  vec3 lit = col * (hemi * 0.78 + uSunColor * mix(diffuse, wrap, 0.45) * 0.92 + 0.06) * ao;
  vec3 V = normalize(uCamPos - vWorld);
  vec3 Hv = normalize(V + uSunDir);
  lit += uSunColor * pow(max(dot(nd, Hv), 0.0), 40.0) * 0.12 * smoothstep(10.5, 13.5, h);

  // Phase 3: Schneedecke nach der Beleuchtung nachziehen -> klar weiss statt grau/ocker, leichte Schattierung bleibt
  if (h > uSeaLevel) {
    float snowPost = snowCoverPost * (uOverlay == 0 ? 0.88 : 0.36);
    float shadeS = 0.90 + 0.10 * clamp(dot(nd, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
    lit = mix(lit, vec3(0.965, 0.972, 0.99) * shadeS * (0.92 + 0.08 * ao), snowPost);
  }

  // Flüsse
  if (h > uSeaLevel - 0.1 && river > 0.01) {
    float flow = fbm3(vec2(vWorld.x * 0.7 + vWorld.z * 0.3, vWorld.z * 0.7 - uTime * 0.9));
    vec3 water = vec3(0.15, 0.38, 0.56) * (0.85 + 0.3 * flow);
    float rm = smoothstep(0.12, 0.55, river);
    lit = mix(lit, water * (hemi + uSunColor * 0.6), rm * 0.92);
    lit += vec3(0.5, 0.7, 0.8) * pow(max(dot(n, Hv), 0.0), 60.0) * rm * 0.4;
  }

  // ---- Provinzen, alle 11 Layer, Grenzen
  uint pid = P(ci);
  bool land = pid != 65535u && h > uSeaLevel - 0.05;
  if (land) {
    vec4 rd = provRow(pid, 0);
    vec4 met1 = provRow(pid, 1); // gdp, pop, unrest, trade
    vec4 met2 = provRow(pid, 2); // price, fertility, military, supply
    vec4 met3 = provRow(pid, 3); // cultureId, ideologyId, crisisFlags, prosperity
    vec3 realmCol = rd.rgb;
    float shade = clamp(dot(lit / max(col, vec3(0.05)), vec3(0.33)), 0.35, 1.4);

    if (uOverlay == 1) {
      // 1: Politik - Phase 20: Reichsfarben um ~28 % entsaettigt, staerker mit Relief (Schattierung, Hang, Hoehe) moduliert
      float lumR = dot(realmCol, vec3(0.299, 0.587, 0.114));
      vec3 calmRealm = mix(vec3(lumR), realmCol, 0.72);
      float reliefShade = clamp(shade, 0.40, 1.35);
      float slopeInk = 1.0 - smoothstep(0.15, 0.80, slope) * 0.40;
      float elevT = clamp((h - uSeaLevel) / 16.0, 0.0, 1.0);
      vec3 tinted = mix(lit, calmRealm * (0.55 + 0.55 * reliefShade), 0.50);
      tinted *= slopeInk * (0.93 + 0.12 * elevT);
      // Terrain-Lichtanteil bleibt erhalten, damit Taeler und Haenge plastisch wirken
      lit = mix(tinted, tinted * (0.70 + 0.42 * reliefShade), 0.45);
    } else if (uOverlay == 2) {
      // 2: Wirtschaft / BIP
      vec3 heat = ramp3(vec3(0.12, 0.10, 0.36), vec3(0.10, 0.58, 0.60), vec3(0.96, 0.80, 0.36), met1.x);
      lit = mix(lit * 0.4, heat * (0.5 + 0.55 * shade), 0.84);
    } else if (uOverlay == 3) {
      // 3: Handel (dunkle Karte für leuchtende Routen)
      float l = dot(lit, vec3(0.33));
      lit = vec3(0.09, 0.12, 0.16) + vec3(0.20, 0.23, 0.26) * l;
      lit = mix(lit, realmCol * 0.42, 0.12 + met1.w * 0.18);
    } else if (uOverlay == 4) {
      // 4: Preis-Heatmap (#3B4CC0 -> #DDDDDD -> #B40426)
      vec3 heat = ramp3(vec3(0.231, 0.298, 0.753), vec3(0.867, 0.867, 0.867), vec3(0.706, 0.016, 0.149), met2.x);
      lit = mix(lit * 0.4, heat * (0.52 + 0.52 * shade), 0.84);
    } else if (uOverlay == 5) {
      // 5: Bevölkerung
      vec3 heat = ramp3(vec3(0.98, 0.93, 0.78), vec3(0.93, 0.52, 0.24), vec3(0.55, 0.10, 0.16), met1.y);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.84);
    } else if (uOverlay == 6) {
      // 6: Kultur & Religion
      vec3 ccol = cultureColor(int(met3.x + 0.5));
      float hatch = smoothstep(0.45, 0.55, fract((vWorld.x + vWorld.z) * 0.25)) * 0.10;
      lit = mix(lit * 0.45, (ccol + hatch) * (0.48 + 0.58 * shade), 0.74);
    } else if (uOverlay == 7) {
      // 7: Unruhe & Krisen
      vec3 heat = ramp3(vec3(0.16, 0.62, 0.40), vec3(0.93, 0.70, 0.25), vec3(0.78, 0.16, 0.20), met1.z);
      if (met3.z > 0.5) {
        float warn = 0.5 + 0.5 * sin(uTime * 4.0 + vWorld.x * 0.4);
        heat = mix(heat, vec3(0.96, 0.15, 0.25), warn * 0.35);
      }
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.84);
    } else if (uOverlay == 8) {
      // 8: Militär & Versorgung (#F2F0E6 -> #7A8FB5 -> #2B3A67)
      vec3 heat = ramp3(vec3(0.949, 0.941, 0.902), vec3(0.478, 0.561, 0.710), vec3(0.169, 0.227, 0.404), met2.z);
      float stripe = smoothstep(0.4, 0.6, sin((vWorld.x - vWorld.z) * 1.4)) * (1.0 - met2.w) * 0.24;
      heat = mix(heat, vec3(0.85, 0.30, 0.22), stripe);
      lit = mix(lit * 0.4, heat * (0.52 + 0.52 * shade), 0.80);
    } else if (uOverlay == 9) {
      // 9: Ideologie
      vec3 icol = ideologyColor(int(met3.y + 0.5));
      float weave = smoothstep(0.42, 0.58, fract((vWorld.x - vWorld.z) * 0.22)) * 0.08;
      lit = mix(lit * 0.45, (icol + weave) * (0.48 + 0.58 * shade), 0.72);
    } else if (uOverlay == 10) {
      // 10: Klima & Fruchtbarkeit (#A6611A -> #F5F5F5 -> #018571)
      vec3 heat = ramp3(vec3(0.651, 0.380, 0.102), vec3(0.961, 0.961, 0.961), vec3(0.004, 0.522, 0.443), met2.y);
      lit = mix(lit * 0.4, heat * (0.52 + 0.52 * shade), 0.80);
    } else if (uOverlay == 11) {
      // 11: Phase 8 Infrastruktur-Ausbaustufe (Pfad -> Strasse -> Bahn -> Hochleistungsnetz)
      vec4 p8 = provRow(pid, 4);
      float lv = p8.x * 3.0;
      vec3 heat = lv < 0.5 ? vec3(0.36, 0.40, 0.30) : lv < 1.5 ? vec3(0.80, 0.64, 0.34) : lv < 2.5 ? vec3(0.36, 0.46, 0.70) : vec3(0.95, 0.86, 0.40);
      lit = mix(lit * 0.4, heat * (0.52 + 0.52 * shade), 0.84);
    } else if (uOverlay == 12) {
      // 12: Phase 8 Arbeitslosigkeit
      vec4 p8 = provRow(pid, 4);
      vec3 heat = ramp3(vec3(0.20, 0.55, 0.62), vec3(0.95, 0.88, 0.62), vec3(0.72, 0.12, 0.42), p8.y);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.84);
    } else if (uOverlay == 13) {
      // 13: Phase 8 Lieferengpass
      vec4 p8 = provRow(pid, 4);
      vec3 heat = ramp3(vec3(0.18, 0.42, 0.30), vec3(0.92, 0.62, 0.20), vec3(0.80, 0.10, 0.12), p8.z);
      float hatch = smoothstep(0.42, 0.58, fract((vWorld.x + vWorld.z) * 0.9)) * smoothstep(0.55, 0.9, p8.z) * 0.22;
      heat = mix(heat, vec3(0.08, 0.05, 0.05), hatch);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.84);
    } else if (uOverlay == 14) {
      // 14: Phase 9 Institutionen (Tiefindigo -> Goldgruen)
      vec4 p9 = provRow(pid, 4);
      vec3 heat = ramp3(vec3(0.13, 0.08, 0.38), vec3(0.36, 0.30, 0.62), vec3(0.72, 0.80, 0.26), p9.w);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.86);
    } else if (uOverlay == 15) {
      // 15: Phase 9 Korruption (kuehles Schieferblau -> Warn-Karminrot)
      vec4 p9 = provRow(pid, 5);
      vec3 heat = ramp3(vec3(0.36, 0.50, 0.66), vec3(0.62, 0.52, 0.62), vec3(0.80, 0.06, 0.20), p9.x);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.86);
    } else if (uOverlay == 16) {
      // 16: Phase 9 Nachschublinien (Rot/Amber -> sattes Tuerkis)
      vec4 p9 = provRow(pid, 5);
      vec3 heat = ramp3(vec3(0.78, 0.14, 0.12), vec3(0.95, 0.64, 0.18), vec3(0.04, 0.66, 0.64), p9.y);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.86);
    } else if (uOverlay == 17) {
      // 17: Phase 10 Kultur-Ausstrahlung (sanftes Violett -> leuchtendes Gold/Bernstein)
      vec4 e10 = texelFetch(uEco10, ivec2(int(min(pid, 511u)), 0), 0);
      vec3 heat = ramp3(vec3(0.40, 0.30, 0.62), vec3(0.72, 0.42, 0.70), vec3(1.00, 0.76, 0.22), e10.x);
      heat += vec3(0.16, 0.11, 0.02) * smoothstep(0.62, 1.0, e10.x);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 18) {
      // 18: Phase 10 Alphabetisierung (tiefes Mitternachtsblau -> helles Cyan/Elfenbein)
      vec4 e10 = texelFetch(uEco10, ivec2(int(min(pid, 511u)), 0), 0);
      vec3 heat = ramp3(vec3(0.03, 0.05, 0.26), vec3(0.08, 0.46, 0.72), vec3(0.80, 0.97, 0.98), e10.y);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 19) {
      // 19: Phase 10 Oekologie-Gesundheit (Karmin/Ocker -> sattes Smaragdgruen)
      vec4 e10 = texelFetch(uEco10, ivec2(int(min(pid, 511u)), 0), 0);
      vec3 heat = ramp3(vec3(0.66, 0.08, 0.14), vec3(0.84, 0.62, 0.22), vec3(0.02, 0.58, 0.30), e10.z);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 20) {
      // 20: Phase 11 Finanzen (sattes Smaragdgruen -> Bernstein -> Alarm-Karmin)
      vec4 f11 = texelFetch(uP11, ivec2(int(min(pid, 511u)), 0), 0);
      vec3 heat = ramp3(vec3(0.02, 0.62, 0.34), vec3(0.98, 0.72, 0.16), vec3(0.82, 0.04, 0.18), f11.x);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 21) {
      // 21: Phase 11 Seehandel (tiefes Ozeanblau -> leuchtendes Aquamarin/Gold)
      vec4 f11 = texelFetch(uP11, ivec2(int(min(pid, 511u)), 0), 0);
      vec3 heat = ramp3(vec3(0.02, 0.07, 0.34), vec3(0.04, 0.62, 0.74), vec3(0.98, 0.86, 0.36), f11.y);
      heat += vec3(0.10, 0.08, 0.0) * smoothstep(0.7, 1.0, f11.y);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 22) {
      // 22: Phase 11 Technologiestufe (tiefes Indigo -> elektrisches Cyan/Weissgold)
      vec4 f11 = texelFetch(uP11, ivec2(int(min(pid, 511u)), 0), 0);
      vec3 heat = ramp3(vec3(0.16, 0.05, 0.42), vec3(0.10, 0.72, 0.98), vec3(1.00, 0.96, 0.78), f11.z);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 23) {
      // 23: Phase 12 Urbanisierung (tiefes Schieferblau -> leuchtendes Bernstein/Gold)
      vec4 d12 = texelFetch(uP12, ivec2(int(min(pid, 511u)), 0), 0);
      vec3 heat = ramp3(vec3(0.10, 0.14, 0.26), vec3(0.36, 0.40, 0.62), vec3(1.00, 0.74, 0.20), d12.x);
      heat += vec3(0.12, 0.08, 0.0) * smoothstep(0.75, 1.0, d12.x);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 24) {
      // 24: Phase 12 Soziale Unruhe (ruhiges Gruenblau -> Warnorange -> Karmesinrot)
      vec4 d12 = texelFetch(uP12, ivec2(int(min(pid, 511u)), 0), 0);
      vec3 heat = ramp3(vec3(0.08, 0.52, 0.52), vec3(0.98, 0.58, 0.12), vec3(0.74, 0.04, 0.16), d12.y);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 25) {
      // 25: Phase 12 Netto-Migration (Abwanderung Rot/Orange <-> Neutral hell <-> Zuwanderung Cyan/Smaragd), 0.5 = neutral
      vec4 d12 = texelFetch(uP12, ivec2(int(min(pid, 511u)), 0), 0);
      float mv = clamp(d12.z, 0.0, 1.0);
      vec3 heat = mv < 0.5
        ? mix(vec3(0.80, 0.10, 0.12), vec3(0.93, 0.91, 0.84), smoothstep(0.0, 0.5, mv))
        : mix(vec3(0.93, 0.91, 0.84), vec3(0.02, 0.66, 0.56), smoothstep(0.5, 1.0, mv));
      if (mv < 0.25) heat = mix(heat, vec3(0.98, 0.45, 0.10), 0.35 * (1.0 - mv / 0.25));
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 26) {
      // 26: Phase 13 Energiebilanz (Defizit tiefes Rot/Amber <-> Neutral hell <-> Ueberschuss Cyan/Smaragd), 0.5 = neutral
      vec4 d13 = texelFetch(uP13, ivec2(int(min(pid, 511u)), 0), 0);
      float bv = clamp(d13.x, 0.0, 1.0);
      vec3 heat = bv < 0.5
        ? mix(vec3(0.72, 0.04, 0.08), vec3(0.94, 0.92, 0.84), smoothstep(0.0, 0.5, bv))
        : mix(vec3(0.94, 0.92, 0.84), vec3(0.02, 0.74, 0.70), smoothstep(0.5, 1.0, bv));
      if (bv < 0.3) heat = mix(heat, vec3(0.98, 0.52, 0.08), 0.45 * (1.0 - bv / 0.3));
      if (bv > 0.8) heat = mix(heat, vec3(0.10, 0.85, 0.40), 0.45 * (bv - 0.8) / 0.2);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 27) {
      // 27: Phase 13 Emissionen (sauberes Gruen/Tuerkis -> warmes Grau/Ocker -> tiefes Kohle-Karmesin)
      vec4 d13 = texelFetch(uP13, ivec2(int(min(pid, 511u)), 0), 0);
      vec3 heat = ramp3(vec3(0.10, 0.70, 0.55), vec3(0.72, 0.60, 0.36), vec3(0.50, 0.03, 0.12), d13.y);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 28) {
      // 28: Phase 13 Netzstress (ruhiges Blau -> Gelb -> pulsierendes Warn-Rot)
      vec4 d13 = texelFetch(uP13, ivec2(int(min(pid, 511u)), 0), 0);
      float gv = clamp(d13.z, 0.0, 1.0);
      vec3 heat = ramp3(vec3(0.12, 0.34, 0.82), vec3(0.98, 0.86, 0.18), vec3(0.92, 0.08, 0.08), gv);
      float pulse = 0.5 + 0.5 * sin(uTime * 4.5);
      heat = mix(heat, vec3(1.0, 0.22, 0.12) * (0.85 + 0.45 * pulse), smoothstep(0.62, 1.0, gv) * (0.35 + 0.5 * pulse));
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 29) {
      // 29: Phase 14 Gefahrenrisiko (ruhiges Schieferblau -> Bernstein -> intensives Alarm-Orange/Rot)
      vec4 d14 = texelFetch(uP14, ivec2(int(min(pid, 511u)), 0), 0);
      float hv = clamp(d14.x, 0.0, 1.0);
      vec3 heat = ramp3(vec3(0.30, 0.42, 0.60), vec3(0.96, 0.68, 0.14), vec3(0.96, 0.20, 0.06), hv);
      if (hv > 0.8) heat = mix(heat, vec3(1.0, 0.08, 0.04), 0.5 * (hv - 0.8) / 0.2);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 30) {
      // 30: Phase 14 Katastrophenschaden (unversehrtes Neutral-Gruen/Grau -> warmes Ocker -> tiefes Karmesin/Violett)
      vec4 d14 = texelFetch(uP14, ivec2(int(min(pid, 511u)), 0), 0);
      vec3 heat = ramp3(vec3(0.56, 0.66, 0.58), vec3(0.80, 0.56, 0.20), vec3(0.52, 0.03, 0.30), d14.y);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 31) {
      // 31: Phase 14 Resilienzindex (warmes Rot/Ocker -> klares Tuerkis -> leuchtendes Smaragdgruen)
      vec4 d14 = texelFetch(uP14, ivec2(int(min(pid, 511u)), 0), 0);
      float rv = clamp(d14.z, 0.0, 1.0);
      vec3 heat = ramp3(vec3(0.84, 0.24, 0.12), vec3(0.12, 0.78, 0.76), vec3(0.06, 0.94, 0.36), rv);
      if (rv > 0.8) heat = mix(heat, vec3(0.45, 1.0, 0.55), 0.35 * (rv - 0.8) / 0.2);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.88);
    } else if (uOverlay == 32) {
      // 32: Phase 15 Institutionenvertrauen (Schiefer/Rot bei Vertrauenskrise -> warmes Smaragd/Gold bei hohem Vertrauen)
      vec4 d15 = texelFetch(uP15, ivec2(int(min(pid, 511u)), 0), 0);
      float tv = clamp(d15.x, 0.0, 1.0);
      vec3 heat = ramp3(vec3(0.42, 0.02, 0.08), vec3(0.30, 0.34, 0.44), vec3(0.04, 0.98, 0.50), tv);
      if (tv > 0.75) heat = mix(heat, vec3(1.0, 0.88, 0.22), 0.7 * (tv - 0.75) / 0.25);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.97);
    } else if (uOverlay == 33) {
      // 33: Phase 15 Informationssicherheit (Bernstein/Rot bei Verwundbarkeit -> klares Cyan/Indigo bei starker Abschirmung)
      vec4 d15 = texelFetch(uP15, ivec2(int(min(pid, 511u)), 0), 0);
      float sv = clamp(d15.y, 0.0, 1.0);
      vec3 heat = ramp3(vec3(0.90, 0.16, 0.12), vec3(0.98, 0.66, 0.14), vec3(0.10, 0.86, 0.94), sv);
      if (sv > 0.75) heat = mix(heat, vec3(0.30, 0.30, 0.96), 0.6 * (sv - 0.75) / 0.25);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.97);
    } else if (uOverlay == 34) {
      // 34: Phase 15 Medien- und Datenreichweite (dunkles Grau bei Funkloechern -> helles Violett/Himmelblau bei hoher Vernetzung)
      vec4 d15 = texelFetch(uP15, ivec2(int(min(pid, 511u)), 0), 0);
      float mv = clamp(d15.z, 0.0, 1.0);
      vec3 heat = ramp3(vec3(0.07, 0.07, 0.09), vec3(0.40, 0.26, 0.76), vec3(0.78, 0.56, 1.0), mv);
      if (mv > 0.7) heat = mix(heat, vec3(0.50, 0.86, 1.0), 0.7 * (mv - 0.7) / 0.3);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.97);
    } else if (uOverlay == 35) {
      // 35: Phase 16 Gesundheitsindex (Tiefrot/Bernstein bei schlechter Versorgung -> Smaragd/Mint bei hoher Lebensqualitaet)
      vec4 d16 = texelFetch(uP16, ivec2(int(min(pid, 511u)), 0), 0);
      float gv = clamp(d16.x, 0.0, 1.0);
      vec3 heat = ramp3(vec3(0.52, 0.03, 0.06), vec3(0.96, 0.62, 0.16), vec3(0.06, 0.78, 0.46), gv);
      if (gv > 0.75) heat = mix(heat, vec3(0.55, 1.0, 0.80), 0.7 * (gv - 0.75) / 0.25);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.97);
    } else if (uOverlay == 36) {
      // 36: Phase 16 Epidemie- und Ausbruchsrisiko (ruhiges Schieferblau -> Warn-Orange -> Magenta-Rot)
      vec4 d16 = texelFetch(uP16, ivec2(int(min(pid, 511u)), 0), 0);
      float ev = clamp(d16.y, 0.0, 1.0);
      vec3 heat = ramp3(vec3(0.26, 0.36, 0.52), vec3(0.98, 0.56, 0.12), vec3(0.86, 0.08, 0.40), ev);
      if (ev > 0.8) heat = mix(heat, vec3(1.0, 0.10, 0.30), 0.5 * (ev - 0.8) / 0.2);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.97);
    } else if (uOverlay == 37) {
      // 37: Phase 16 Versorgungskapazitaet und Hygiene (Dunkelviolett/Grau -> Klinik-Tuerkis -> helles Weiss)
      vec4 d16 = texelFetch(uP16, ivec2(int(min(pid, 511u)), 0), 0);
      float cv = clamp(d16.z, 0.0, 1.0);
      vec3 heat = ramp3(vec3(0.17, 0.13, 0.26), vec3(0.36, 0.40, 0.48), vec3(0.20, 0.84, 0.84), cv);
      if (cv > 0.7) heat = mix(heat, vec3(0.94, 0.99, 1.0), 0.75 * (cv - 0.7) / 0.3);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.97);
    } else if (uOverlay >= 38 && uOverlay <= 40) {
      // Phase 17: Rechtsstaatlichkeit, Kriminalitaet, Korruption
      vec4 d17 = texelFetch(uP17, ivec2(int(min(pid, 511u)), 0), 0);
      vec3 heat;
      if (uOverlay == 38) heat = ramp3(vec3(0.16, 0.12, 0.43), vec3(0.16, 0.38, 0.76), vec3(1.0, 0.76, 0.25), d17.x);
      else if (uOverlay == 39) {
        heat = ramp3(vec3(0.27, 0.39, 0.51), vec3(0.98, 0.64, 0.16), vec3(0.80, 0.04, 0.16), d17.y);
      } else heat = ramp3(vec3(0.05, 0.76, 0.72), vec3(0.61, 0.39, 0.10), vec3(0.36, 0.10, 0.46), d17.z);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.94);
      float cf17 = h * 0.62;
      float fw17 = max(fwidth(cf17), 1e-4);
      float dc17 = abs(fract(cf17 + 0.5) - 0.5);
      float contour17 = (1.0 - smoothstep(fw17 * 0.55, fw17 * 1.35, dc17)) * (1.0 - smoothstep(0.35, 0.9, fw17));
      lit *= 1.0 - 0.16 * contour17;
    } else if (uOverlay >= 41 && uOverlay <= 43) {
      // Phase 18: Humankapital, Forschungsleistung, Orbitalabdeckung
      vec4 d18 = texelFetch(uP18, ivec2(int(min(pid, 511u)), 0), 0);
      vec3 heat;
      if (uOverlay == 41) heat = ramp3(vec3(0.04, 0.12, 0.40), vec3(0.05, 0.76, 0.76), vec3(1.0, 0.80, 0.25), d18.x);
      else if (uOverlay == 42) heat = ramp3(vec3(0.13, 0.12, 0.23), vec3(0.57, 0.16, 0.96), vec3(1.0, 0.95, 0.76), d18.y);
      else heat = ramp3(vec3(0.03, 0.07, 0.22), vec3(0.03, 0.62, 0.43), vec3(0.10, 0.95, 0.88), d18.z);
      lit = mix(lit * 0.4, heat * (0.55 + 0.5 * shade), 0.94);
      float cf18 = h * 0.62;
      float fw18 = max(fwidth(cf18), 1e-4);
      float dc18 = abs(fract(cf18 + 0.5) - 0.5);
      float contour18 = (1.0 - smoothstep(fw18 * 0.55, fw18 * 1.35, dc18)) * (1.0 - smoothstep(0.35, 0.9, fw18));
      lit *= 1.0 - 0.16 * contour18;
      if (uOverlay == 43) {
        float oc18 = d18.z * 4.0;
        float ow18 = max(fwidth(oc18), 1e-4);
        float od18 = abs(fract(oc18 + 0.5) - 0.5);
        float band18 = (1.0 - smoothstep(ow18 * 0.6, ow18 * 1.5, od18)) * (1.0 - smoothstep(0.5, 1.2, ow18));
        float local18 = abs(fract(h * 1.25 + 0.25) - 0.5);
        float lw18 = max(fwidth(h * 1.25), 1e-4);
        float coverage18 = (d18.z >= 0.55 ? 1.0 : 0.0) * (1.0 - smoothstep(lw18 * 0.5, lw18 * 1.4, local18)) * (1.0 - smoothstep(0.4, 1.0, lw18));
        lit = mix(lit, vec3(0.65, 1.0, 0.91), clamp(0.30 * band18 + 0.22 * coverage18, 0.0, 0.4));
      }
    }

    // Phase 10: Oekologie-Relief-Modulation (nur Terrain-Layer, vor den Grenzen -> Grenzen bleiben lesbar)
    if (uOverlay == 0 && uEcologyFX > 0.5) {
      vec4 es = texelFetch(uEco10, ivec2(int(min(pid, 511u)), 1), 0);
      if (es.w > 0.5) {
        float lum = dot(lit, vec3(0.33));
        float forest = es.x, fert = es.y, poll = es.z;
        // Hoher Wald: tiefes Smaragd-/Kieferngruen; wenig Wald: trockenes, helles Ocker
        vec3 canopy = vec3(0.07, 0.34, 0.15) * (0.55 + 0.75 * lum);
        vec3 dry = vec3(0.80, 0.68, 0.40) * (0.55 + 0.70 * lum);
        lit = mix(lit, canopy, smoothstep(0.45, 1.0, forest) * 0.62);
        lit = mix(lit, dry, (1.0 - smoothstep(0.0, 0.45, forest)) * 0.58);
        // Bodenfruchtbarkeit: dezente, warme Gruen-Anreicherung im Tiefland
        float lowland = 1.0 - smoothstep(uSeaLevel + 2.5, uSeaLevel + 9.0, h);
        lit = mix(lit, vec3(0.30, 0.52, 0.16) * (0.55 + 0.75 * lum), smoothstep(0.5, 1.0, fert) * lowland * 0.30);
        // Hohe Verschmutzung: braeunlich-grauer Industrie-Smog-Schleier mit leichter Drift
        float drift = 0.85 + 0.15 * fbm3(vec2(vWorld.x * 0.08 + uTime * 0.015, vWorld.z * 0.08));
        vec3 smog = mix(vec3(lum), vec3(0.46, 0.40, 0.33), 0.75) * drift + vec3(0.10, 0.09, 0.07);
        lit = mix(lit, smog, smoothstep(0.35, 1.0, poll) * 0.62);
      }
    }

    // Phase 7: Wetter-Atmosphaere vor den Grenzen, damit Grenzen lesbar bleiben
    if (uWxCount > 0) lit = phase7Weather(lit, vWorld.xz, false);
    int mark = int(pid) == uSelProv ? uSelProv : (int(pid) == uHoverProv ? uHoverProv : -1);
    vec3 b = borders(cell, pid, mark);
    float provA = b.x * (uOverlay == 0 ? 0.32 : 0.48);
    vec3 borderCol = uOverlay == 3 ? vec3(0.70, 0.66, 0.55) : vec3(0.10, 0.08, 0.06);
    vec3 realmBorderCol = uOverlay == 3 ? vec3(0.95, 0.85, 0.6) : (uOverlay == 1 ? vec3(0.97, 0.93, 0.82) : vec3(0.07, 0.05, 0.04));
    if (uOverlay == 1) {
      // Phase 20: weiche, duenne Provinzgrenzen gegen markante, dunkle Reichsgrenzen mit hellem Saum
      lit = mix(lit, vec3(0.20, 0.17, 0.13), b.x * 0.30 * uBorderStrength);
      float realmCore = smoothstep(0.30, 0.70, b.y);
      lit = mix(lit, vec3(0.97, 0.94, 0.84), b.y * 0.30 * uBorderStrength);
      lit = mix(lit, vec3(0.07, 0.05, 0.04), realmCore * 0.90 * uBorderStrength);
    } else {
      lit = mix(lit, borderCol, provA * uBorderStrength);
      lit = mix(lit, realmBorderCol, b.y * 0.92 * uBorderStrength);
    }

    // Phase 9: Atlas-Modus - geschaerfte Grenzen und dezente topografische Hoehenlinien
    if (uAtlasMode > 0.5) {
      float provSharp = smoothstep(0.18, 0.50, b.x / 0.85);
      float realmSharp = smoothstep(0.25, 0.60, b.y);
      lit = mix(lit, vec3(0.05, 0.04, 0.03), max(provSharp * 0.62, b.x * 0.30));
      lit = mix(lit, vec3(0.02, 0.015, 0.01), max(realmSharp * 0.95, b.y * 0.45));
      float cf = h * 0.62;                       // Hoehenlinie etwa alle 1.6 Hoeheneinheiten
      float fwC = max(fwidth(cf), 1e-4);
      float dC = abs(fract(cf + 0.5) - 0.5);
      float contour = 1.0 - smoothstep(fwC * 0.55, fwC * 1.35, dC);
      float idx = floor(cf + 0.5);
      float major = 1.0 - step(0.5, abs(mod(idx, 5.0)));
      float fade = 1.0 - smoothstep(0.35, 0.9, fwC); // bei sehr weitem Zoom ausblenden (kein Flimmern)
      lit = mix(lit, lit * 0.42 + vec3(0.10, 0.07, 0.04), contour * fade * (0.34 + 0.26 * major));
    }

    // Phase 2: pulsierende Krisen-Aura (1 = Hungersnot, 2 = Seuche)
    float crisis = met3.z;
    if (uCrisisEnabled == 1 && crisis > 0.5) {
      bool plague = crisis > 1.5;
      float pulse = 0.5 + 0.5 * sin(uTime * 3.4 + float(pid) * 1.7);
      vec3 cMain = plague ? vec3(0.62, 0.86, 0.20) : vec3(0.96, 0.40, 0.12);
      vec3 cAlt = plague ? vec3(0.56, 0.30, 0.80) : vec3(0.80, 0.16, 0.10);
      vec3 cc = mix(cMain, cAlt, plague ? pulse * 0.55 : pulse * 0.35);
      float edgeNear = max(b.x, b.y);
      float stripes = 0.5 + 0.5 * sin((vWorld.x + vWorld.z) * 1.6 - uTime * 2.2);
      lit = mix(lit, cc * (0.75 + 0.35 * shade), 0.24 + 0.16 * pulse + 0.06 * stripes);
      lit = mix(lit, mix(cc, vec3(1.0, 0.95, 0.8), 0.25) * (0.9 + 0.5 * pulse), edgeNear * (0.65 + 0.35 * pulse));
    }

    bool sel = int(pid) == uSelProv;
    bool hov = int(pid) == uHoverProv;
    if (sel || hov) {
      float pulse = 0.82 + 0.18 * sin(uTime * 3.0);
      if (sel) {
        lit = mix(lit, vec3(1.0, 0.86, 0.5), 0.18);
        lit = mix(lit, vec3(1.0, 0.82, 0.38) * pulse + 0.12, b.z);
      } else {
        lit = mix(lit, vec3(1.0, 0.95, 0.75), 0.09);
        lit = mix(lit, vec3(1.0, 0.92, 0.66), b.z * 0.7);
      }
    }
  }
  // Phase 20: dezente helle Kuesten-Kontur am Uebergang Wasser/Land (Politik-Layer)
  if (uOverlay == 1) {
    float coastD = abs(h - uSeaLevel);
    float coastW = max(fwidth(h) * 1.6, 0.10);
    float coastLine = 1.0 - smoothstep(coastW * 0.6, coastW * 2.2, coastD);
    lit = mix(lit, vec3(0.95, 0.96, 0.90), coastLine * (land ? 0.42 : 0.30));
  }
  if (!land) {
    // Polish (a): Rand-Meeresboden glatt in Tiefsee-Farbe überblenden
    float boxEdge = max(abs(vWorld.x), abs(vWorld.z));
    float edgeBlend = smoothstep(106.0, 126.0, boxEdge);
    lit = mix(lit, uDeepColor * 0.85, edgeBlend);
    if (uOverlay == 3) {
      lit = mix(lit, vec3(0.04, 0.07, 0.11), 0.55);
    }
  }

  // Wolkenschatten
  vec2 cuv = vWorld.xz * uCloudScale + uCloudWind * uTime;
  float cl = fbm(cuv) * 0.7 + fbm(cuv * 2.3 + 11.0) * 0.3;
  lit *= 1.0 - smoothstep(0.50, 0.68, cl) * uCloudAmount * 0.40 * uCloudShadowStrength;

  // Dunst
  float dist = length(uCamPos - vWorld);
  float fog = 1.0 - exp(-dist * uFogDensity);
  lit = mix(lit, uFogColor, fog * 0.85);
  // Phase 2: leuchtender Auswahl-Umriss (nach Wolkenschatten/Dunst, damit er immer klar leuchtet) mit Glow-Saum (beidseitig der Grenze) + optionaler Reichs-Umriss
  if (uSelProv >= 0) {
    float pulseS = 0.85 + 0.15 * sin(uTime * 3.0);
    float dSel = edgeDist(cell, pid, uSelProv, -1);
    float core = 1.0 - smoothstep(1.6, 3.4, dSel);
    float glow = exp(-dSel / 7.5) * (0.6 + 0.25 * pulseS);
    lit *= 1.0 - 0.35 * exp(-dSel / 9.0) * (1.0 - core);
    lit += vec3(1.0, 0.74, 0.22) * glow * 1.35;
    lit = mix(lit, vec3(1.0, 0.98, 0.86) * (1.0 + 0.2 * pulseS), core);
    if (uNationHighlight == 1 && uSelRealm >= 0) {
      float dN = edgeDist(cell, pid, -1, uSelRealm);
      float pulseN = 0.85 + 0.15 * sin(uTime * 2.2);
      float coreN = 1.0 - smoothstep(2.2, 4.4, dN);
      float glowN = exp(-dN / 9.0) * 0.75 * pulseN;
      lit *= 1.0 - 0.30 * exp(-dN / 10.0) * (1.0 - coreN);
      lit += vec3(0.12, 0.78, 1.0) * glowN * 1.4;
      lit = mix(lit, vec3(0.78, 0.97, 1.0) * pulseN, coreN);
    }
  }
  // Phase 3: driftende Wolkenschicht wirft weiche, ziehende Schatten
  if (uLayerCloud > 0.001) {
    vec2 lp = vWorld.xz * 0.0125 + vec2(uTime * 0.010, uTime * 0.004);
    float lc = fbm(lp) * 0.62 + fbm(lp * 2.2 + 3.7) * 0.38;
    float shade = smoothstep(0.50, 0.66, lc) * uLayerCloud;
    lit *= 1.0 - shade * 0.30;
  }

  // Phase 3: Belagerung (0) und Seeschlacht (1)
  for (int k = 0; k < MAX_FX; k++) {
    if (k >= uFxCount) break;
    vec4 fx = uFx[k];
    vec2 dv = vWorld.xz - fx.xy;
    float d = length(dv);
    float R = (fx.z < 0.5 ? 5.2 : 6.2) * uFxScale;
    if (d > R * 1.6) continue;
    float inten = clamp(fx.w, 0.0, 1.5);
    if (fx.z < 0.5) {
      // Belagerung: pulsierender Feuerring, Glut, Brandfleck
      float pulse = 0.5 + 0.5 * sin(uTime * 3.2 + fx.x * 0.7);
      float ring = 1.0 - smoothstep(0.0, 0.55, abs(d - R * (0.92 + 0.08 * pulse)));
      float inner = 1.0 - smoothstep(0.0, R, d);
      float flick = 0.6 + 0.4 * fbm(vWorld.xz * 0.9 + vec2(uTime * 1.7, -uTime * 1.1));
      lit = mix(lit, vec3(0.16, 0.09, 0.06), inner * 0.40 * inten);
      lit += vec3(1.0, 0.42, 0.08) * inner * flick * (0.35 + 0.25 * pulse) * inten;
      lit += vec3(1.0, 0.55, 0.15) * ring * (0.7 + 0.5 * pulse) * inten;
      lit = mix(lit, vec3(1.0, 0.22, 0.08), ring * 0.45 * inten);
    } else {
      // Seeschlacht: expandierende Ringe, gekreuzte Marker, Muendungsblitze
      float ph = fract(uTime * 0.55 + fx.x * 0.13);
      float r1 = R * (0.35 + 0.75 * ph);
      float ring = (1.0 - smoothstep(0.0, 0.45, abs(d - r1))) * (1.0 - ph);
      float ring2 = 1.0 - smoothstep(0.0, 0.4, abs(d - R));
      float ang = atan(dv.y, dv.x);
      float cross = max(1.0 - smoothstep(0.0, 0.10, abs(sin(ang - 0.7854))), 1.0 - smoothstep(0.0, 0.10, abs(sin(ang + 0.7854))));
      cross *= smoothstep(R * 0.35, R * 0.55, d) * (1.0 - smoothstep(R * 0.95, R * 1.15, d));
      float flash = pow(0.5 + 0.5 * sin(uTime * 9.0 + fx.x), 6.0);
      lit += vec3(0.85, 0.95, 1.0) * ring * 0.9 * inten;
      lit = mix(lit, vec3(0.95, 0.25, 0.18), (ring2 * 0.55 + cross * 0.8) * inten);
      lit += vec3(1.0, 0.85, 0.45) * flash * (1.0 - smoothstep(0.0, R * 0.5, d)) * 1.2 * inten;
    }
  }

  // Phase 3: 3D-Pinselring (folgt dem Relief, da im Terrain-Shader gezeichnet)
  if (uBrushActive == 1) {
    float db = length(vWorld.xz - uBrush.xy);
    float rB = uBrush.z;
    float wpx = max(fwidth(db), 0.001);
    float ringB = 1.0 - smoothstep(wpx * 1.2, wpx * 2.6, abs(db - rB));
    float inside = (1.0 - smoothstep(rB - wpx, rB, db));
    float crossB = (1.0 - smoothstep(wpx * 0.8, wpx * 1.8, min(abs(vWorld.x - uBrush.x), abs(vWorld.z - uBrush.y)))) * (1.0 - smoothstep(rB * 0.12, rB * 0.22, db));
    lit = mix(lit, uBrushColor, inside * 0.16);
    lit = mix(lit, vec3(0.02, 0.02, 0.03), (1.0 - smoothstep(wpx * 2.6, wpx * 4.5, abs(db - rB))) * 0.35);
    lit = mix(lit, uBrushColor * 1.15 + 0.1, max(ringB, crossB * 0.9));
  }

  lit *= uTint;
  if (uMoodSat > 0.0 && abs(uMoodSat - 1.0) > 0.001) lit = mix(vec3(dot(lit, vec3(0.299, 0.587, 0.114))), lit, uMoodSat);
  fragColor = vec4(lit, 1.0);
}
`;

// ---------------------------------------------------------------- Meer
export const OCEAN_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos;
uniform mat4 uViewProj;
uniform float uPlaneY;
out vec3 vWorld;
void main() {
  vWorld = vec3(aPos.x, uPlaneY, aPos.y);
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}
`;

export const OCEAN_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
out vec4 fragColor;
uniform sampler2D uHeight;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;
uniform float uTime;
uniform int uOverlay;
uniform float uCloudAmount;
uniform float uCloudScale;
uniform vec2 uCloudWind;
uniform vec3 uTint;
uniform float uMoodSat; // Phase 4
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform float uWaterDetail; // Phase 2: 0 = einfache Wellen (low) .. 1 = volle Details (ultra)
uniform float uCloudShadowStrength;
uniform float uSeason;
uniform int uWxCount;
uniform vec4 uWx[32];
uniform float uWxR[32];

vec3 phase7WeatherSea(vec3 lit, vec2 p) {
  for (int i = 0; i < 32; i++) {
    if (i >= uWxCount) break;
    vec4 w = uWx[i];
    if (int(w.z + 0.5) != 2) continue;
    float rad = max(uWxR[i], 3.0) * 1.35;
    vec2 d = p - w.xy;
    float dist = length(d);
    float fall = 1.0 - smoothstep(rad * 0.55, rad * 1.1, dist);
    if (fall <= 0.001) continue;
    float inten = clamp(w.w, 0.0, 1.0) * fall;
    float ang = atan(d.y, d.x);
    float swirl = 0.5 + 0.5 * sin(ang * 3.0 + dist * 0.42 - uTime * 1.3);
    float rings = 0.5 + 0.5 * sin(dist * 1.05 - uTime * 2.6);
    lit = mix(lit, lit * vec3(0.36, 0.42, 0.56), inten * (0.45 + 0.40 * swirl * rings));
  }
  return lit;
}

${COMMON}

float heightB(vec2 xz) {
  vec2 p = clamp(xz + 127.5, vec2(0.0), vec2(255.0));
  vec2 i = floor(p), f = fract(p);
  ivec2 c = ivec2(i);
  ivec2 c1 = min(c + 1, ivec2(255));
  float a = texelFetch(uHeight, c, 0).r, b = texelFetch(uHeight, ivec2(c1.x, c.y), 0).r;
  float d = texelFetch(uHeight, ivec2(c.x, c1.y), 0).r, e = texelFetch(uHeight, c1, 0).r;
  float hh = mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
  // Polish (a): nahtloser radialer Übergang vom 256x256-Plattenrand in offene Tiefsee ohne jede rechteckige Kante
  float boxDist = max(abs(xz.x), abs(xz.y));
  float radDist = length(xz);
  float edgeFade = max(smoothstep(96.0, 124.0, boxDist), smoothstep(108.0, 138.0, radDist));
  float deepOut = -10.5 - max(0.0, radDist - 128.0) * 0.04;
  return mix(hh, min(hh, deepOut), edgeFade);
}

float waveH(vec2 p, float t, float amp, float fineFade) {
  float h = 0.0;
  h += sin(dot(p, vec2(0.80, 0.60)) * 0.55 + t * 1.1) * 0.35;
  h += sin(dot(p, vec2(-0.50, 0.86)) * 0.83 + t * 1.5) * 0.25;
  h += sin(dot(p, vec2(0.95, -0.30)) * 1.37 + t * 1.9) * 0.16 * mix(0.4, 1.0, fineFade) * mix(0.3, 1.0, uWaterDetail);
  h += sin(dot(p, vec2(-0.20, -0.98)) * 2.10 + t * 2.4) * 0.10 * fineFade * uWaterDetail;
  h += (fbm3(p * 0.9 + vec2(t * 0.25, -t * 0.18)) - 0.5) * 0.9 * mix(0.35, 1.0, fineFade) * mix(0.25, 1.0, uWaterDetail);
  h += (vnoise(p * 3.1 + vec2(-t * 0.6, t * 0.4)) - 0.5) * 0.25 * fineFade * uWaterDetail;
  h += (vnoise(p * 6.3 + vec2(t * 0.9, t * 0.7)) - 0.5) * 0.10 * fineFade * smoothstep(0.75, 1.0, uWaterDetail);
  return h * amp;
}

void main() {
  vec2 p = vWorld.xz;
  float terrainH = heightB(p);
  float depth = max(0.0, -terrainH);
  float camDist = length(uCamPos - vWorld);
  float detail = clamp(1.0 - camDist / 900.0, 0.2, 1.0);
  float amp = mix(0.35, 1.0, smoothstep(0.2, 3.0, depth)) * detail;

  float footprint = camDist * 0.0022;
  float eps = 0.22 + footprint * 1.5;
  float fineFade = 1.0 - smoothstep(0.12, 0.7, footprint);
  float w0 = waveH(p, uTime, amp, fineFade);
  float wx = waveH(p + vec2(eps, 0.0), uTime, amp, fineFade);
  float wz = waveH(p + vec2(0.0, eps), uTime, amp, fineFade);
  float strength = 0.34;
  vec3 n = normalize(vec3(-(wx - w0) / eps * strength, 1.0, -(wz - w0) / eps * strength));

  vec3 shallow = uShallowColor;
  vec3 mid = vec3(0.07, 0.34, 0.46);
  vec3 deep = uDeepColor;
  vec3 water = mix(shallow, mid, smoothstep(0.10, 1.35, depth));
  water = mix(water, deep, smoothstep(1.15, 4.2, depth));
  float sandBank = smoothstep(1.2, 0.1, depth) * (0.5 + 0.5 * fbm(p * 0.2));
  water = mix(water, vec3(0.42, 0.60, 0.52), sandBank * 0.22);

  vec3 V = normalize(uCamPos - vWorld);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  vec3 R = reflect(-V, n);
  vec3 refl = mix(uFogColor * 0.9, uSkyColor * 1.10, clamp(R.y, 0.0, 1.0));
  vec3 col = mix(water, refl, clamp(fres * 0.68, 0.0, 0.48));

  // Polish (b): weicher, natürlicher Sonnenglanz auf dem Meer ohne breiten harten Streifen
  vec3 nSpec = normalize(mix(vec3(0.0, 1.0, 0.0), n, 0.52));
  vec3 Hv = normalize(V + uSunDir);
  float ndh = max(dot(nSpec, Hv), 0.0);
  float distAtten = 1.0 - smoothstep(150.0, 520.0, camDist) * 0.45;
  float spec = (pow(ndh, 190.0) * 0.38 + pow(ndh, 52.0) * 0.055) * distAtten;
  float sparkle = smoothstep(0.90, 1.0, vnoise(p * 2.0 + vec2(uTime * 1.0, -uTime * 0.8))) * pow(ndh, 160.0) * distAtten;
  float sparkleAmt = uWaterDetail * mix(1.0, 1.35, smoothstep(0.85, 1.0, uWaterDetail));
  col += uSunColor * (spec * mix(0.7, 1.0, uWaterDetail) + sparkle * 0.24 * sparkleAmt);
  // Phase 2: Winter lässt das Meer etwas kühler wirken
  float winterSea = clamp(1.0 - abs(mod(uSeason, 4.0) - 3.0), 0.0, 1.0);
  // Phase 7: Winter macht das Meer spuerbar kuehler
  col = mix(col, vec3(dot(col, vec3(0.33))) * vec3(0.76, 0.93, 1.20), winterSea * 0.50);
  col *= 0.88 + 0.18 * max(dot(n, uSunDir), 0.0);

  // Küstenschaum (unterdrückt am äusseren Kartenrand)
  float boxEdge = max(abs(p.x), abs(p.y));
  float innerMask = 1.0 - smoothstep(110.0, 124.0, boxEdge);
  float shore = (1.0 - smoothstep(0.0, 1.3, depth)) * innerMask;
  float bands = sin(depth * 8.5 - uTime * 2.2 + fbm(p * 0.35) * 6.0);
  float bandMask = smoothstep(0.2, 0.85, bands);
  float foamNoise = mix(0.5, fbm(p * 1.3 + vec2(uTime * 0.15, -uTime * 0.1)), mix(0.35, 1.0, uWaterDetail));
  float foam = shore * (0.3 + 0.7 * bandMask) * smoothstep(0.22, 0.68, foamNoise + shore * 0.35);
  foam += (1.0 - smoothstep(0.0, 0.22, depth)) * (0.45 + 0.35 * foamNoise) * innerMask;
  foam += smoothstep(0.82, 0.98, w0 / max(amp, 0.01) * 0.5 + 0.5) * 0.08 * smoothstep(2.0, 5.0, depth) * detail;
  foam = clamp(foam, 0.0, 1.0);
  col = mix(col, vec3(0.94, 0.97, 0.98), foam * 0.88);

  // Polish (a): Alpha wird in tiefer See und am Rand glatt 1.0, damit der Plattenrand nie durchscheint
  float alpha = mix(0.64, 1.0, smoothstep(0.0, 3.2, depth));
  alpha = mix(alpha, 1.0, smoothstep(104.0, 122.0, boxEdge));
  alpha = max(alpha, foam * 0.95);

  if (uOverlay == 3) { col = mix(col, vec3(0.03, 0.06, 0.10), 0.60); }
  else if (uOverlay >= 2) { col = mix(col, col * 0.58 + vec3(0.03, 0.05, 0.08), 0.42); }
  else if (uOverlay == 1) { col *= 0.86; }

  vec2 cuv = p * uCloudScale + uCloudWind * uTime;
  float cl = fbm(cuv) * 0.7 + fbm(cuv * 2.3 + 11.0) * 0.3;
  col *= 1.0 - smoothstep(0.50, 0.68, cl) * uCloudAmount * 0.38 * uCloudShadowStrength;

  if (uWxCount > 0) col = phase7WeatherSea(col, p); // Phase 7: Sturmflut ueber See
  float fog = 1.0 - exp(-camDist * uFogDensity);
  col = mix(col, uFogColor, fog * 0.9);
  float edge = length(p);
  col = mix(col, uFogColor, smoothstep(420.0, 860.0, edge));
  col *= uTint;
  if (uMoodSat > 0.0 && abs(uMoodSat - 1.0) > 0.001) col = mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, uMoodSat);
  fragColor = vec4(col, alpha);
}
`;

// ---------------------------------------------------------------- Bänder (Strassen, Handelsrouten, Kielwasser)
export const RIBBON_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aData; // x=seitlich (-1..1), y=Distanz entlang, z=Parameter
uniform mat4 uViewProj;
out vec3 vData;
out vec3 vWorld;
void main() {
  vData = aData; vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const RIBBON_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vData;
in vec3 vWorld;
out vec4 fragColor;
uniform int uMode; // 0=Strasse, 1=Handelsroute (See), 2=Kielwasser, 3=Handelsroute (Land)
uniform float uTime;
uniform vec3 uColor;
uniform float uOpacity;
uniform vec3 uFogColor;
uniform vec3 uCamPos;
uniform float uFogDensity;
uniform float uPulseDetail; // Phase 2: 0 = wenige, ruhige Pulse (low) .. 1 = dichte, helle Lichtpulse
uniform float uPulseGain;   // Helligkeit der Handelspulse (Trade-Layer hell, sonst dezent)
${COMMON}
void main() {
  float s = abs(vData.x);
  float aa = fwidth(s) * 1.2;
  float alpha = 1.0 - smoothstep(1.0 - aa - 0.3, 1.0, s);
  vec3 col = uColor;
  if (uMode == 0) {
    col *= 0.9 + 0.2 * vnoise(vWorld.xz * 3.0);
    col *= 1.0 - smoothstep(0.55, 1.0, s) * 0.4;
  } else if (uMode == 1 || uMode == 3) {
    // Polish (c): deutlich stärkerer Handelsrouten-Glow mit klarem Kern + animierten Lichtimpulsen
    float core = 1.0 - smoothstep(0.0, 0.55, s);
    float halo = pow(max(0.0, 1.0 - s), 1.6);
    // Phase 2: klar abgegrenzte, laufende Lichtpulse (heller Kopf, auslaufender Schweif)
    float freq = mix(0.045, 0.075, uPulseDetail);
    float flow = fract(vData.y * freq - uTime * 0.42 + vData.z);
    float head = smoothstep(0.0, 0.06, flow) * (1.0 - smoothstep(0.06, 0.34, flow));
    float pulse = pow(head, 0.8) * mix(0.55, 1.0, uPulseDetail);
    vec3 pulseCol = uMode == 1 ? mix(uColor, vec3(0.80, 1.0, 1.0), 0.45) : mix(uColor, vec3(1.0, 0.97, 0.78), 0.5);
    col = mix(uColor * 1.15, mix(uColor, vec3(1.0, 0.96, 0.80), 0.55), core * 0.55);
    col = mix(col, pulseCol * 1.6, pulse * (0.55 + 0.45 * core) * uPulseGain);
    alpha = clamp((halo * 0.52 + core * 0.68 + pulse * 0.75 * uPulseGain), 0.0, 0.98);
  } else if (uMode == 2) {
    // Phase 2: Kielwasser mit V-Kanten, Heckschaum und wandernden Wellen
    float fy = clamp(vData.y, 0.0, 1.0);
    float arms = smoothstep(0.30, 0.78, s) * (1.0 - smoothstep(0.86, 1.0, s));
    float stern = (1.0 - smoothstep(0.0, 0.45, s)) * (1.0 - smoothstep(0.0, 0.35, fy));
    float ripple = 0.70 + 0.30 * sin(fy * 26.0 - uTime * 5.0 + vData.z);
    float body = mix(0.18, 0.42, uPulseDetail) * (1.0 - s * 0.6);
    alpha *= (1.0 - fy) * (1.0 - fy * 0.3);
    alpha *= clamp(arms * 1.15 * ripple + stern * 0.9 + body, 0.0, 1.0) * mix(0.6, 1.0, uPulseDetail);
    col = vec3(0.93, 0.97, 0.99);
  } else if (uMode == 5) {
    // Phase 8: Pflasterstrasse (warmes Stein-/Ockerband, Pflasterfugen)
    float joint = smoothstep(0.86, 0.98, fract(vData.y * 1.6)) * 0.18;
    col = uColor * (0.88 + 0.22 * vnoise(vWorld.xz * 5.0)) * (1.0 - joint);
    col *= 1.0 - smoothstep(0.62, 1.0, s) * 0.45;
    alpha = 1.0 - smoothstep(1.0 - aa - 0.25, 1.0, s);
  } else if (uMode == 6) {
    // Phase 8: Eisenbahn (dunkles Schotterbett, metallische Doppelspur)
    float rail = (1.0 - smoothstep(0.07, 0.07 + aa, abs(s - 0.36))) + (1.0 - smoothstep(0.07, 0.07 + aa, abs(s + 0.36)));
    float tie = smoothstep(0.55, 0.75, fract(vData.y * 2.2)) * (1.0 - smoothstep(0.62, 0.8, s)) * 0.35;
    col = uColor * (0.85 + 0.3 * vnoise(vWorld.xz * 6.0)) + vec3(0.10) * tie;
    col = mix(col, vec3(0.78, 0.80, 0.84), clamp(rail, 0.0, 1.0) * 0.92);
    alpha = 1.0 - smoothstep(1.0 - aa - 0.2, 1.0, s);
  } else if (uMode == 7) {
    // Phase 8: Hochleistungsnetz (markante Haupttrasse, heller Mittelstreifen, dezenter Lichtlauf)
    float core = 1.0 - smoothstep(0.10, 0.10 + aa, s);
    float edge = smoothstep(0.74, 0.86, s);
    float run = pow(0.5 + 0.5 * sin(vData.y * 0.9 - uTime * 3.0), 6.0);
    col = uColor * (1.0 - edge * 0.35);
    col = mix(col, vec3(0.98, 0.90, 0.55), core * (0.65 + 0.35 * run));
    alpha = 1.0 - smoothstep(1.0 - aa - 0.15, 1.0, s);
  } else if (uMode == 4) {
    // Phase 2: Formationssockel unter Armee-Bannern (Fraktionsfarbe, heller Ring)
    float ring = smoothstep(0.62, 0.78, s) * (1.0 - smoothstep(0.86, 1.0, s));
    float pulseR = 0.8 + 0.2 * sin(uTime * 3.0 + vData.z);
    col = mix(uColor * 0.55, vec3(1.0, 0.95, 0.80), ring * pulseR);
    alpha = clamp((1.0 - smoothstep(0.86, 1.0, s)) * (0.42 + ring * 0.55), 0.0, 0.95);
  }
  alpha *= uOpacity;
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  col = mix(col, uFogColor, fog * 0.75);
  if (alpha < 0.01) discard;
  fragColor = vec4(col, alpha);
}
`;

// ---------------------------------------------------------------- Instanzierte 3D-Objekte
export const INST_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aPart;
layout(location=3) in vec4 aInst0;
layout(location=4) in vec4 aInst1;
layout(location=5) in vec4 aInst2;
uniform mat4 uViewProj;
uniform float uTime;
out vec3 vWorld;
out vec3 vNormal;
out float vPart;
out vec4 vColor;
out vec4 vInst1;
void main() {
  float c = cos(aInst0.w), s = sin(aInst0.w);
  vec3 lp = aPos * aInst1.xyz;
  vec3 rp = vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z);
  vec3 nn = aNormal / max(aInst1.xyz, vec3(1e-3));
  vec3 rn = normalize(vec3(c * nn.x + s * nn.z, nn.y, -s * nn.x + c * nn.z));
  vec3 wp = rp + aInst0.xyz;
  if (aPart > 5.5) {
    wp.z += sin(uTime * 7.0 + aInst0.x * 0.9 + aPos.x * 5.0) * 0.10 * clamp(aPos.x, 0.0, 1.0);
  } else if (aPart > 3.5 && aPart < 4.5) {
    wp += rn * sin(uTime * 2.0 + aInst0.z * 0.3) * 0.05;
  }
  vWorld = wp; vNormal = rn; vPart = aPart; vColor = aInst2; vInst1 = aInst1;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const INST_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in float vPart;
in vec4 vColor;
in vec4 vInst1;
out vec4 fragColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;
uniform vec3 uWallColor;
uniform vec3 uRoofColor;
uniform vec3 uAccentColor;
uniform int uOverlay;
uniform float uCityGlow; // Phase 4: warm leuchtende Stadt-/Hafen-Akzente (Daemmerung)
uniform float uMonumentGlow; // Phase 7: warmer Glanz fertiger Monumente (nur beim Monument-Draw > 0)
void main() {
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  int part = int(vPart + 0.5);
  vec3 base;
  if (part == 0) base = uWallColor * (0.88 + 0.22 * vColor.r);
  else if (part == 1) base = mix(uRoofColor, vColor.rgb, 0.30) * (0.9 + 0.2 * vColor.g);
  else if (part == 2) base = uAccentColor;
  else if (part == 3) base = vColor.a > 0.5 ? vColor.rgb : vec3(0.42, 0.30, 0.19);
  else if (part == 4) base = mix(vec3(0.93, 0.90, 0.82), vColor.rgb, 0.40);
  else if (part == 5) base = vec3(0.56, 0.54, 0.50);
  else base = vColor.rgb;

  float ndl = dot(n, uSunDir);
  float diff = max(ndl, 0.0);
  float wrap = clamp((ndl + 0.4) / 1.4, 0.0, 1.0);
  vec3 hemi = mix(uGroundColor, uSkyColor, n.y * 0.5 + 0.5);
  vec3 col = base * (hemi * 0.55 + uSunColor * mix(diff, wrap, 0.3) * 0.95 + 0.06);
  vec3 V = normalize(uCamPos - vWorld);
  if (part == 1) col += uSunColor * pow(max(dot(n, normalize(V + uSunDir)), 0.0), 24.0) * 0.10;
  if (uCityGlow > 0.0 && part != 6) {
    float win = step(0.55, fract(vWorld.x * 2.7 + vWorld.z * 1.9 + vWorld.y * 3.1));
    col += vec3(1.0, 0.66, 0.30) * uCityGlow * (part == 2 ? 0.55 : 0.16 + 0.30 * win * (1.0 - max(n.y, 0.0)));
  }
  if (part == 7 && vInst1.w > 0.5) col = mix(col, vColor.rgb, 0.35) + vColor.rgb * (0.08 + 0.42 * uMonumentGlow); // Phase 7: Monument-Glanz (nur fertig)
  if (uOverlay == 3) col = mix(col, vec3(dot(col, vec3(0.33))) * vec3(0.9, 0.95, 1.05), 0.45);
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  col = mix(col, uFogColor, fog * 0.85);
  fragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------- Hohe Wolkenschicht am Horizont
export const CLOUD_VS = OCEAN_VS;
export const CLOUD_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
out vec4 fragColor;
uniform float uTime;
uniform float uCloudAmount;
uniform float uCloudScale;
uniform vec2 uCloudWind;
uniform vec3 uSunColor;
${COMMON}
void main() {
  vec2 p = vWorld.xz;
  float farMask = smoothstep(170.0, 360.0, length(p));
  vec2 cuv = p * uCloudScale * 0.8 + uCloudWind * uTime * 0.7;
  float cl = fbm(cuv) * 0.65 + fbm(cuv * 2.1 + 7.0) * 0.35;
  float a = smoothstep(0.50, 0.70, cl) * farMask * uCloudAmount * 0.58;
  a *= 1.0 - smoothstep(620.0, 900.0, length(p));
  vec3 col = mix(vec3(0.96, 0.97, 0.99), uSunColor, 0.22);
  fragColor = vec4(col, a);
}
`;

// ---------------------------------------------------------------- Phase 3: driftende Wolkenschicht ueber der Insel (Ebene ueber den Gipfeln)
export const CLOUD_LAYER_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
out vec4 fragColor;
uniform float uTime;
uniform float uStrength;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform vec3 uCamPos;
uniform vec3 uFogColor;
${COMMON}
void main() {
  vec2 p = vWorld.xz;
  vec2 lp = p * 0.0125 + vec2(uTime * 0.010, uTime * 0.004);
  float lc = fbm(lp) * 0.62 + fbm(lp * 2.2 + 3.7) * 0.38;
  float det = fbm(p * 0.05 + vec2(uTime * 0.03, 0.0));
  float dens = smoothstep(0.53, 0.70, lc);
  vec2 toSun = normalize(uSunDir.xz + vec2(1e-4)) * 6.0;
  vec2 lp2 = (p + toSun) * 0.0125 + vec2(uTime * 0.010, uTime * 0.004);
  float lc2 = fbm(lp2) * 0.62 + fbm(lp2 * 2.2 + 3.7) * 0.38;
  float litSide = clamp((lc - lc2) * 4.0 + 0.5, 0.0, 1.0);
  vec3 col = mix(vec3(0.70, 0.73, 0.78), vec3(1.0, 0.99, 0.96) * mix(vec3(1.0), uSunColor, 0.25), litSide);
  col *= 0.94 + 0.08 * det;
  float edge = 1.0 - smoothstep(150.0, 330.0, length(p));
  float a = dens * (0.34 + 0.10 * det) * uStrength * edge;
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * 0.0006);
  col = mix(col, uFogColor, fog * 0.6);
  fragColor = vec4(col, a);
}
`;

// ---------------------------------------------------------------- Phase 3: Effekt-Sprites (Rauch, Feuer, Muendungsfeuer, Gischt)
export const FX_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;   // x -1..1, y 0..1
layout(location=1) in vec4 aI0;       // Weltposition xyz, Groesse
layout(location=2) in vec4 aI1;       // Typ, Alter 0..1, Seed, Deckkraft
uniform mat4 uViewProj;
uniform vec3 uCamRight;
out vec2 vC;
out vec4 vI;
void main() {
  int type = int(aI1.x + 0.5);
  float size = aI0.w * (1.0 + aI1.y * 1.2);
  vec3 wp = aI0.xyz + uCamRight * aCorner.x * size * 0.5 + vec3(0.0, aCorner.y * size, 0.0);
  if (type == 2) wp.y -= size * 0.5;
  vC = vec2(aCorner.x, aCorner.y * 2.0 - 1.0);
  vI = aI1;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const FX_FS = /* glsl */ `#version 300 es
precision highp float;
in vec2 vC;
in vec4 vI;
out vec4 fragColor;
uniform float uTime;
${COMMON}
void main() {
  float r = length(vC);
  float n = fbm(vC * 2.2 + vI.z * 7.0 + vec2(0.0, -uTime * 0.6));
  float disc = 1.0 - smoothstep(0.55 + 0.25 * n, 1.0, r);
  int type = int(vI.x + 0.5);
  vec3 col; float a;
  if (type == 0) {
    col = mix(vec3(0.20, 0.19, 0.18), vec3(0.55, 0.54, 0.52), n);
    a = disc * (1.0 - vI.y) * 0.62;
  } else if (type == 1) {
    float core = 1.0 - smoothstep(0.0, 0.7, r);
    col = mix(vec3(1.0, 0.30, 0.05), vec3(1.0, 0.88, 0.45), core * (1.0 - vI.y));
    a = disc * (1.0 - vI.y) * 0.95;
  } else if (type == 2) {
    float star = max(1.0 - abs(vC.x) * 3.0, 1.0 - abs(vC.y) * 3.0) * (1.0 - smoothstep(0.2, 1.0, r));
    col = vec3(1.0, 0.86, 0.45);
    a = clamp(disc * 0.8 + star, 0.0, 1.0) * (1.0 - vI.y);
  } else {
    col = mix(vec3(0.80, 0.90, 0.96), vec3(1.0), n);
    a = disc * (1.0 - vI.y) * 0.8;
  }
  a *= vI.w;
  if (a < 0.01) discard;
  fragColor = vec4(col, a);
}
`;

// ---------------------------------------------------------------- Phase 4: animierte 3D-Handelsfluss-Boegen
export const FLOW_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aData; // x=seitlich (-1..1), y=t 0..1 entlang Bogen, z=Art (0=Land, 1=See), w=Hervorhebung (-1=gedimmt, 0=normal, 1=hervorgehoben)
uniform mat4 uViewProj;
out vec4 vData;
out vec3 vWorld;
void main() {
  vData = aData; vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const FLOW_FS = /* glsl */ `#version 300 es
precision highp float;
in vec4 vData;
in vec3 vWorld;
out vec4 fragColor;
uniform float uTime;
uniform float uOpacity;
uniform vec3 uFogColor;
uniform vec3 uCamPos;
uniform float uFogDensity;
void main() {
  float s = abs(vData.x);
  float t = clamp(vData.y, 0.0, 1.0);
  bool sea = vData.z > 0.5;
  float hl = vData.w;
  vec3 base = sea ? vec3(0.30, 0.86, 1.0) : vec3(1.0, 0.74, 0.28);
  if (hl > 0.5) base = mix(base, vec3(1.0), 0.22);
  float core = 1.0 - smoothstep(0.0, 0.62, s);
  float halo = 1.0 - smoothstep(0.30, 1.0, s);
  // Richtungs-Puls: laeuft von der Quelle (t=0) zum Ziel (t=1)
  float flow = fract(t * 2.2 - uTime * 0.55 + vData.z * 0.37);
  float head = smoothstep(0.0, 0.05, flow) * (1.0 - smoothstep(0.05, 0.30, flow));
  float ends = smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.96, 1.0, t));
  vec3 col = mix(base * 0.95, mix(base, vec3(1.0), 0.55), core * 0.6);
  col = mix(col, mix(base, vec3(1.0), 0.75) * 1.7, head * (0.55 + 0.45 * core));
  float alpha = (halo * 0.34 + core * 0.52 + head * 0.62) * ends;
  alpha *= hl < -0.5 ? 0.22 : (hl > 0.5 ? 1.25 : 1.0);
  alpha = clamp(alpha * uOpacity, 0.0, 0.98);
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  col = mix(col, uFogColor, fog * 0.6);
  if (alpha < 0.01) discard;
  fragColor = vec4(col, alpha);
}
`;


// ---------------------------------------------------------------- Phase 5: Blockade-Sperrzonen, Frontlinien/Nachschub, Migrationsstrom-Pfeile
// Ein gemeinsames Programm, drei Modi (aInfo.x): 0 = Blockade-Sperrzone, 1 = Frontlinie, 2 = Migrationspfeil
export const STRAT_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aUV;   // Modus 0: lokal x/z in Zoneneinheiten; 1/2: u seitlich (Welt-Einh.), v laengs (Welt-Einh.)
layout(location=2) in vec4 aInfo; // x = Modus, y = Parameter (0: Radius, 1: Halbbreite, 2: Halbbreite), z = Wert (Intensitaet/Menge), w = Flag
uniform mat4 uViewProj;
out vec4 vUV;
out vec4 vInfo;
out vec3 vWorld;
void main() {
  vUV = aUV; vInfo = aInfo; vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const STRAT_FS = /* glsl */ `#version 300 es
precision highp float;
in vec4 vUV;
in vec4 vInfo;
in vec3 vWorld;
out vec4 fragColor;
uniform float uTime;
uniform float uOpacity;
uniform float uWarnBlink;
uniform vec3 uFogColor;
uniform vec3 uCamPos;
uniform float uFogDensity;

void main() {
  int mode = int(vInfo.x + 0.5);
  vec3 col = vec3(1.0);
  float alpha = 0.0;
  if (mode == 0) {
    // Blockade-Sperrzone: pulsierende Ringe, Diagonalschraffur, rotierender Radar-Sweep
    float R = max(vInfo.y, 0.5);
    vec2 q = vUV.xy / R;
    float r = length(q);
    if (r > 1.0) discard;
    float inten = clamp(vInfo.z, 0.0, 1.0);
    vec3 amber = vec3(1.0, 0.62, 0.14);
    vec3 red = vec3(1.0, 0.13, 0.08);
    col = mix(amber, red, inten);
    float ringOuter = 1.0 - smoothstep(0.028, 0.075, abs(r - 0.94));
    float ringInner = 1.0 - smoothstep(0.018, 0.05, abs(r - 0.62));
    float ph = fract(r * 2.0 - uTime * 0.55);
    float pulseRing = smoothstep(0.0, 0.08, ph) * (1.0 - smoothstep(0.08, 0.34, ph)) * (1.0 - smoothstep(0.55, 0.95, r)) * smoothstep(0.05, 0.2, r);
    float hs = fract((q.x + q.y) * 5.5 + uTime * 0.25);
    float hatch = (1.0 - smoothstep(0.10, 0.20, abs(hs - 0.5))) * smoothstep(0.08, 0.25, r) * (1.0 - smoothstep(0.84, 0.94, r));
    float ang = atan(q.y, q.x);
    float sweepD = fract((ang / 6.2831853) - uTime * 0.18);
    float sweep = (1.0 - smoothstep(0.0, 0.22, sweepD)) * (1.0 - smoothstep(0.6, 0.94, r));
    float fill = 0.10 * (1.0 - smoothstep(0.7, 1.0, r));
    float breathe = 0.82 + 0.18 * sin(uTime * 2.4 + vInfo.w);
    float edgeFade = 1.0 - smoothstep(0.96, 1.0, r);
    alpha = (fill + ringOuter * 0.95 + ringInner * 0.55 + hatch * 0.42 + pulseRing * 0.55 + sweep * 0.30) * breathe * edgeFade;
    col = mix(col, vec3(1.0, 0.92, 0.75), ringOuter * 0.35);
    // Sperr-Kreuz in der Zonenmitte
    float cross = max((1.0 - smoothstep(0.02, 0.05, abs(abs(q.x) - abs(q.y)))) * (1.0 - smoothstep(0.10, 0.14, r)), 0.0);
    alpha = max(alpha, cross * 0.9);
  } else if (mode == 1) {
    // Frontlinie: gezackte, pulsierende Kampflinie; Nachschub-Engpass = blinkend bernstein/rot
    float hw = max(vInfo.y, 0.05);
    float s = abs(vUV.x) / hw;
    if (s > 1.0) discard;
    float v = vUV.y;
    bool warn = vInfo.w > 0.5;
    float inten = clamp(vInfo.z, 0.0, 1.0);
    float zig = abs(fract(v / 2.4) - 0.5) * 2.0;            // 0..1 Zickzack
    float center = (zig - 0.5) * 0.55;                         // Versatz der Linie quer
    float d = abs(vUV.x / hw - center);
    float line = 1.0 - smoothstep(0.10, 0.26, d);
    float halo = 1.0 - smoothstep(0.25, 1.0, s);
    float pulse = 0.65 + 0.35 * sin(uTime * 3.2 - v * 0.35);
    vec3 base = mix(vec3(1.0, 0.30, 0.18), vec3(1.0, 0.12, 0.10), inten);
    col = mix(base, vec3(1.0, 0.85, 0.6), line * 0.45);
    alpha = (halo * 0.38 + line * 0.95) * pulse;
    if (warn) {
      float blink = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 7.0));
      blink = mix(1.0, blink, uWarnBlink);
      // Warnstreifen quer zur Linie
      float stripe = step(0.5, fract(v / 1.6 - uTime * 0.6));
      vec3 wc = mix(vec3(1.0, 0.78, 0.10), vec3(1.0, 0.20, 0.05), stripe);
      col = mix(wc, vec3(1.0), line * 0.3);
      alpha = (halo * 0.55 + line * 1.0) * blink;
    }
    // Dunkle Kontur aussen, damit die Frontlinie auch auf orangerotem Terrain klar lesbar bleibt
    float outline = smoothstep(0.62, 0.78, s) * (1.0 - smoothstep(0.86, 1.0, s));
    col = mix(col, vec3(0.06, 0.02, 0.02), outline * 0.9);
    alpha = max(alpha, outline * 0.85 * (warn ? mix(1.0, 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 7.0)), uWarnBlink) : 1.0));
    alpha = max(alpha, line * 0.9);
    alpha *= 1.0 - smoothstep(0.9, 1.0, s);
  } else {
    // Migrationspfeil: flaches, bodennahes Band mit laufenden Winkel-Chevrons (klar anders als hohe Handelsboegen)
    float hw = max(vInfo.y, 0.05);
    float s = abs(vUV.x) / hw;
    if (s > 1.0) discard;
    float v = vUV.y;
    col = vec3(vUV.z, vUV.w, vInfo.z);
    float body = 1.0 - smoothstep(0.80, 1.0, s);
    float rim = smoothstep(0.70, 0.86, s) * body;
    float period = hw * 2.6;
    float c = fract((v - abs(vUV.x) * 0.9) / period - uTime * 0.9);
    float chev = smoothstep(0.0, 0.06, c) * (1.0 - smoothstep(0.30, 0.40, c)) * (1.0 - smoothstep(0.55, 0.8, s));
    vec3 dark = col * 0.35;
    vec3 outc = mix(dark, col, 0.55);
    outc = mix(outc, mix(col, vec3(1.0), 0.55), chev);
    outc = mix(outc, col * 0.15, rim);
    col = outc;
    alpha = body * (0.62 + 0.30 * chev);
  }
  alpha = clamp(alpha * uOpacity, 0.0, 0.97);
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  col = mix(col, uFogColor, fog * 0.5);
  if (alpha < 0.012) discard;
  fragColor = vec4(col, alpha);
}
`;

// ================================================================ Phase 9: Kriegsfronten & Pakt-Boegen
export const P9_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aUV;   // x = seitlich -1..1, y = laengs (Welt-Einh.), z = Typ, w = Staerke
uniform mat4 uViewProj;
out vec4 vUV;
out vec3 vWorld;
void main() {
  vUV = aUV; vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const P9_FS = /* glsl */ `#version 300 es
precision highp float;
in vec4 vUV;
in vec3 vWorld;
out vec4 fragColor;
uniform float uTime;
uniform int uKind;      // 0 = Kriegsfront, 1 = Diplomatie-Paktbogen
uniform vec3 uFogColor;
uniform vec3 uCamPos;
uniform float uFogDensity;
void main() {
  float s = abs(vUV.x);
  if (s > 1.0) discard;
  float v = vUV.y;
  float strength = clamp(vUV.w, 0.0, 1.0);
  vec3 col; float alpha;
  if (uKind == 0) {
    // Kriegsfront: breites karmesinrotes Band mit dunkler Kontur, oranger Laufpuls, Zacken
    float pulse = 0.5 + 0.5 * sin(uTime * 4.2 - v * 0.55);
    float run = fract(v / 6.0 - uTime * 0.9);
    float head = smoothstep(0.0, 0.12, run) * (1.0 - smoothstep(0.12, 0.42, run));
    float zig = abs(fract(v / 1.8) - 0.5) * 2.0;
    float teeth = (1.0 - smoothstep(0.55, 0.95, s)) * step(0.55, zig) * 0.35;
    vec3 crimson = vec3(0.86, 0.05, 0.12);
    vec3 orange = vec3(1.0, 0.52, 0.08);
    col = mix(crimson, orange, 0.25 + 0.55 * pulse * strength + 0.35 * head);
    col = mix(col, vec3(1.0, 0.86, 0.55), head * 0.45);
    float core = 1.0 - smoothstep(0.62, 0.80, s);
    float outline = smoothstep(0.70, 0.82, s) * (1.0 - smoothstep(0.92, 1.0, s));
    col = mix(col, vec3(0.10, 0.0, 0.02), outline);
    alpha = max(core * (0.86 + 0.12 * pulse), outline * 0.95);
    alpha = max(alpha, teeth * 0.6);
    alpha *= 1.0 - smoothstep(0.94, 1.0, s);
  } else {
    // Pakt-Bogen: kraeftige Typfarbe mit dunklem Saum und wanderndem Lichtpuls
    int t = int(vUV.z + 0.5);
    if (t == 1) col = vec3(0.16, 0.62, 1.0);        // Verteidigungsbuendnis: blau/cyan
    else if (t == 2) col = vec3(0.05, 0.80, 0.42);   // Zollunion: smaragdgruen
    else if (t == 3) col = vec3(1.0, 0.70, 0.12);    // Vasall/Tribut: gold/amber
    else col = vec3(0.90, 0.93, 0.98);               // Waffenstillstand: silberweiss
    float run = fract(v / 7.0 - uTime * 0.55);
    float head = smoothstep(0.0, 0.10, run) * (1.0 - smoothstep(0.10, 0.45, run));
    float body = 1.0 - smoothstep(0.55, 0.72, s);
    float rim = smoothstep(0.62, 0.76, s) * (1.0 - smoothstep(0.90, 1.0, s));
    col = mix(col, vec3(1.0), head * 0.55);
    col = mix(col, col * 0.18, rim);
    alpha = max(body * (0.80 + 0.18 * strength + 0.15 * head), rim * 0.9);
    alpha *= 1.0 - smoothstep(0.95, 1.0, s);
  }
  alpha *= 0.82; // Phase 20: Fronten und Pakt-Boegen etwas ruhiger
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  col = mix(col, uFogColor, fog * 0.35);
  if (alpha < 0.012) discard;
  fragColor = vec4(col, clamp(alpha, 0.0, 0.98));
}
`;

// ---------------------------------------------------------------- Phase 11: Seehandelsrouten
export const P11_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aUV;    // x = seitlich -1..1, y = laengs (Welt-Einh.), z = blockiert 0/1, w = Volumen
layout(location=2) in vec4 aCol;   // Routenfarbe
uniform mat4 uViewProj;
out vec4 vUV;
out vec4 vCol;
out vec3 vWorld;
void main() {
  vUV = aUV; vCol = aCol; vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const P11_FS = /* glsl */ `#version 300 es
precision highp float;
in vec4 vUV;
in vec4 vCol;
in vec3 vWorld;
out vec4 fragColor;
uniform float uTime;
uniform vec3 uFogColor;
uniform vec3 uCamPos;
uniform float uFogDensity;
void main() {
  float s = abs(vUV.x);
  float v = vUV.y;
  float vol = clamp(vUV.w, 0.0, 1.0);
  bool blocked = vUV.z > 0.5;
  float core = 1.0 - smoothstep(0.45, 0.95, s);
  float edge = 1.0 - smoothstep(0.85, 1.0, s);
  vec3 col; float alpha;
  if (!blocked) {
    vec3 base = mix(vCol.rgb, vec3(0.20, 0.92, 0.84), 0.55);
    vec3 gold = vec3(1.0, 0.84, 0.38);
    col = mix(base * 0.55, base, core);
    float sp = 11.0;
    float ph = fract(v / sp - uTime * (0.10 + 0.06 * vol));
    float head = smoothstep(0.80, 0.97, ph) * (1.0 - smoothstep(0.97, 1.0, ph));
    float tail = smoothstep(0.45, 0.95, ph) * 0.35;
    float ship = (head + tail) * (1.0 - smoothstep(0.25, 0.85, s));
    col = mix(col, gold, 0.18 * core);
    col = mix(col, vec3(1.0, 0.98, 0.86), clamp(ship * 1.4, 0.0, 1.0));
    float flow = 0.5 + 0.5 * sin(v * 0.9 - uTime * 2.2);
    alpha = edge * (0.62 + 0.22 * vol + 0.08 * flow) + ship * 0.5;
    alpha = min(alpha, 0.98);
    if (s > 0.7) col = mix(col, base * 0.25, smoothstep(0.7, 0.95, s));
  } else {
    float dash = step(0.42, fract(v / 4.2 - uTime * 0.35));
    float pulse = 0.5 + 0.5 * sin(uTime * 5.0 - v * 0.25);
    vec3 red = vec3(0.92, 0.08, 0.10);
    vec3 amber = vec3(1.0, 0.58, 0.10);
    col = mix(red, amber, 0.25 + 0.6 * pulse);
    if (s > 0.62) col = mix(col, vec3(0.18, 0.02, 0.02), smoothstep(0.62, 0.9, s));
    alpha = edge * (0.55 + 0.4 * pulse) * mix(0.12, 1.0, dash);
  }
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  col = mix(col, uFogColor, fog * 0.3);
  if (alpha < 0.012) discard;
  fragColor = vec4(col, clamp(alpha, 0.0, 0.98));
}
`;

// ---------------------------------------------------------------- Phase 12: Demografie-Stadtcluster & Stressringe
export const P12_CITY_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;     // Einheitsquader x,z -0.5..0.5, y 0..1
layout(location=1) in vec3 aNormal;
layout(location=2) in float aPart;   // 0 = Wand, 1 = Dach, 2 = Ring
layout(location=3) in vec4 aInst0;   // x, y, z, Rotation
layout(location=4) in vec4 aInst1;   // sx, sy, sz, Stadtstufe
layout(location=5) in vec4 aInst2;   // Farbe rgb, Stress 0..1
uniform mat4 uViewProj;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;
out float vPart;
out vec4 vInst1;
out vec4 vCol;
void main() {
  float c = cos(aInst0.w), s = sin(aInst0.w);
  vec3 lp = aPos * aInst1.xyz;
  vec3 rp = vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z);
  vec3 rn = normalize(vec3(c * aNormal.x + s * aNormal.z, aNormal.y, -s * aNormal.x + c * aNormal.z));
  vec3 wp = rp + aInst0.xyz;
  vWorld = wp; vNormal = rn; vLocal = aPos; vPart = aPart; vInst1 = aInst1; vCol = aInst2;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const P12_CITY_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vLocal;
in float vPart;
in vec4 vInst1;
in vec4 vCol;
out vec4 fragColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;
uniform float uGlow;     // Daemmerung/Nacht-Anteil 0..1
uniform float uTime;
void main() {
  int part = int(vPart + 0.5);
  if (part == 2) {
    // Ueberlastungs-Ring: pulsierender orange-roter Rand
    float pulse = 0.5 + 0.5 * sin(uTime * 3.2);
    float stress = clamp(vCol.a, 0.0, 1.0);
    vec3 rc = mix(vec3(1.0, 0.55, 0.12), vec3(0.95, 0.12, 0.10), smoothstep(0.55, 1.0, stress));
    float a = (0.70 + 0.28 * stress) * (0.80 + 0.20 * pulse);
    fragColor = vec4(rc * (1.0 + 0.3 * pulse), a);
    return;
  }
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 base = part == 1 ? vCol.rgb * 0.72 : vCol.rgb;
  float ndl = dot(n, uSunDir);
  float diff = max(ndl, 0.0);
  float wrap = clamp((ndl + 0.4) / 1.4, 0.0, 1.0);
  vec3 hemi = mix(uGroundColor, uSkyColor, n.y * 0.5 + 0.5);
  vec3 col = base * (hemi * 0.55 + uSunColor * mix(diff, wrap, 0.3) * 0.95 + 0.06);
  // Fensterreihen auf den Waenden, Kronenlicht auf dem Dach
  if (part == 0) {
    float horiz = abs(n.x) > 0.5 ? vLocal.z : vLocal.x;
    float cols = step(0.42, fract(horiz * 3.0 + 0.5));
    float rows = step(0.38, fract(vWorld.y * 1.35));
    float lit = step(0.30, fract(sin(floor(horiz * 3.0 + 0.5) * 12.9 + floor(vWorld.y * 1.35) * 78.2 + vInst1.w * 3.7) * 4375.5));
    float win = cols * rows * lit * (1.0 - smoothstep(0.86, 0.98, vLocal.y));
    col += vec3(1.0, 0.76, 0.38) * uGlow * win * 2.2;
  } else {
    float crown = 1.0 - smoothstep(0.25, 0.5, max(abs(vLocal.x), abs(vLocal.z)));
    col += vec3(1.0, 0.66, 0.28) * uGlow * (0.25 + 0.75 * crown) * (0.35 + 0.16 * vInst1.w);
  }
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  col = mix(col, uFogColor, fog * 0.85);
  fragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------- Phase 12: animierte Migrationsboegen
export const P12_ARC_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aUV;    // x = seitlich -1..1, y = laengs 0..1, z = Art (0 economic, 1 refugee, 2 urban_pull), w = Volumen
layout(location=2) in vec4 aCol;   // Farbe, w = grenzueberschreitend
uniform mat4 uViewProj;
out vec4 vUV;
out vec4 vCol;
out vec3 vWorld;
void main() {
  vUV = aUV; vCol = aCol; vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const P12_ARC_FS = /* glsl */ `#version 300 es
precision highp float;
in vec4 vUV;
in vec4 vCol;
in vec3 vWorld;
out vec4 fragColor;
uniform float uTime;
uniform vec3 uFogColor;
uniform vec3 uCamPos;
uniform float uFogDensity;
void main() {
  float s = abs(vUV.x);
  float t = vUV.y;
  float vol = clamp(vUV.w, 0.0, 1.0);
  float core = 1.0 - smoothstep(0.35, 0.9, s);
  float edge = 1.0 - smoothstep(0.8, 1.0, s);
  vec3 base = vCol.rgb;
  vec3 col = mix(base * 0.6, base, core);
  // wandernde Lichtpartikel in Flussrichtung (von -> nach)
  float sp = 0.16;
  float speed = 0.16 + 0.10 * vol;
  float ph = fract(t / sp - uTime * speed);
  float head = smoothstep(0.72, 0.95, ph) * (1.0 - smoothstep(0.95, 1.0, ph));
  float tail = smoothstep(0.30, 0.90, ph) * 0.30;
  float part = (head + tail) * (1.0 - smoothstep(0.2, 0.8, s));
  col = mix(col, vec3(1.0, 0.99, 0.94), clamp(part * 1.5, 0.0, 1.0));
  float alpha = edge * (0.50 + 0.25 * vol) + part * 0.55;
  if (vCol.a > 0.5 && s > 0.62) col = mix(col, vec3(1.0), 0.35 * smoothstep(0.62, 0.8, s)); // grenzueberschreitend: heller Saum
  // Enden weich ausblenden
  alpha *= smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.96, 1.0, t)) + 0.0 + 0.0;
  alpha = min(alpha, 0.98);
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  col = mix(col, uFogColor, fog * 0.3);
  if (alpha < 0.012) discard;
  fragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`;

// ---------------------------------------------------------------- Phase 13: Kraftwerke, Warnringe, Megaprojekte, Masten
export const P13_OBJ_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aPart;   // Teil-Kennung (siehe Fragment-Shader)
layout(location=3) in vec4 aInst0;   // x, y, z, Rotation
layout(location=4) in vec4 aInst1;   // sx, sy, sz, Typ-Code
layout(location=5) in vec4 aInst2;   // Zusatzdaten (Risiko/Fortschritt, Status, Phase, cleanShare)
uniform mat4 uViewProj;
uniform float uTime;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;
out float vPart;
out vec4 vInst1;
out vec4 vData;
void main() {
  int part = int(aPart + 0.5);
  int code = int(aInst1.w + 0.5);
  bool keep = false;
  if (code <= 4) keep = part / 10 == code;
  else if (code == 5) keep = part == 50;
  else if (code == 6) keep = part == 51;
  else if (code >= 10 && code <= 13) keep = part / 10 == code - 4;
  else if (code == 14) keep = part == 52;
  vInst1 = aInst1; vData = aInst2; vPart = aPart; vLocal = aPos;
  if (!keep) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vWorld = aInst0.xyz; vNormal = vec3(0.0, 1.0, 0.0); return; }
  vec3 lp = aPos;
  vec3 ln = aNormal;
  if (part == 23) {
    // Windrad-Fluegel drehen um die Nabenachse (lokales Z)
    float ang = uTime * 1.7 + aInst0.w * 2.0;
    float c = cos(ang), s = sin(ang);
    lp = vec3(c * lp.x - s * lp.y, s * lp.x + c * lp.y, lp.z);
    ln = vec3(c * ln.x - s * ln.y, s * ln.x + c * ln.y, ln.z);
  }
  lp *= aInst1.xyz;
  float rot = aInst0.w;
  float c = cos(rot), s = sin(rot);
  vec3 rp = vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z);
  vec3 rn = normalize(vec3(c * ln.x + s * ln.z, ln.y, -s * ln.x + c * ln.z));
  vec3 wp = rp + aInst0.xyz;
  vWorld = wp; vNormal = rn;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const P13_OBJ_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vLocal;
in float vPart;
in vec4 vInst1;
in vec4 vData;
out vec4 fragColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uGlow;
void main() {
  int part = int(vPart + 0.5);
  int code = int(vInst1.w + 0.5);
  if (part == 50) {
    // Blackout-Warnring: pulsierend orange-rot
    float pulse = 0.5 + 0.5 * sin(uTime * 4.0 + vData.z);
    float risk = clamp(vData.x, 0.0, 1.0);
    vec3 rc = mix(vec3(1.0, 0.62, 0.08), vec3(1.0, 0.10, 0.06), smoothstep(0.35, 1.0, risk));
    float a = (0.55 + 0.35 * risk) * (0.45 + 0.55 * pulse);
    fragColor = vec4(rc * (1.0 + 0.45 * pulse), a);
    return;
  }
  if (part == 52) {
    // Fortschrittsring: Bogenanteil = Fortschritt, Rest als blasser Grundring
    float ang = atan(vLocal.x, vLocal.z);           // 0 vorne, im Uhrzeigersinn
    float t = fract(ang / 6.2831853 + 1.0);
    float prog = clamp(vData.x, 0.0, 1.0);
    float done = step(t, prog + 0.0001);
    float pulse = 0.5 + 0.5 * sin(uTime * 3.0);
    vec3 c = mix(vec3(0.30, 0.34, 0.40), mix(vec3(1.0, 0.78, 0.18), vec3(1.0, 0.92, 0.45), 0.3 * pulse), done);
    fragColor = vec4(c * (done > 0.5 ? 1.25 : 0.9), done > 0.5 ? 0.95 : 0.55);
    return;
  }
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 base = vec3(0.7);
  vec3 emis = vec3(0.0);
  float clean = clamp(vData.w, 0.0, 1.0);
  // ---- Kraftwerke
  if (part < 10) {            // Kohle: dunkles Kesselhaus, schwarzer Schlot
    base = part == 0 ? vec3(0.30, 0.27, 0.25) : (part == 2 ? vec3(0.13, 0.12, 0.12) : vec3(0.20, 0.18, 0.17));
    if (part == 3) { base = vec3(0.08, 0.08, 0.08); emis = vec3(1.0, 0.38, 0.08) * 0.9; }
    if (part == 1 && vLocal.y > 0.25 && vLocal.y < 0.6) emis = vec3(1.0, 0.42, 0.10) * 0.55 * step(0.5, fract(vLocal.x * 3.0 + 0.25));
  } else if (part < 20) {     // Wasserkraft: blaugruene Staumauer
    base = part == 11 ? vec3(0.10, 0.55, 0.62) : (part == 12 ? vec3(0.16, 0.42, 0.72) : vec3(0.30, 0.40, 0.44));
    if (part == 11) base *= 0.85 + 0.15 * sin(vLocal.y * 6.0);
  } else if (part < 30) {     // Wind/Solar: weisser Turm, drehende Fluegel, Solarfelder
    base = part == 24 ? vec3(0.08, 0.16, 0.42) : vec3(0.95, 0.96, 0.97);
    if (part == 22) base = vec3(0.80, 0.82, 0.86);
    if (part == 24) emis = vec3(0.10, 0.25, 0.65) * 0.35;
  } else if (part < 40) {     // Oel/Gas: metallischer Tank, oranger Fackelschlot
    base = part == 30 ? vec3(0.74, 0.76, 0.78) : (part == 31 ? vec3(0.55, 0.57, 0.60) : vec3(0.42, 0.40, 0.38));
    if (part == 33) { base = vec3(1.0, 0.55, 0.10); emis = vec3(1.0, 0.50, 0.08) * (1.2 + 0.4 * sin(uTime * 9.0 + vData.z)); }
    if (part == 30) base *= 0.9 + 0.1 * sin(vLocal.y * 9.0);
  } else if (part < 50) {     // Kernkraft: heller Kuehlturm, cyanfarbener Kern
    base = part == 41 ? vec3(0.86, 0.87, 0.84) : vec3(0.62, 0.64, 0.66);
    if (part == 42) { base = vec3(0.25, 0.95, 1.0); emis = vec3(0.20, 0.90, 1.0) * (1.1 + 0.25 * sin(uTime * 2.5)); }
    if (part == 41) base *= 0.92 + 0.08 * step(0.5, fract(vLocal.y * 4.0));
  } else if (part == 51) {    // Freileitungsmast
    base = vec3(0.55, 0.57, 0.60);
  } else if (part < 70) {     // Nationales Verbundnetz: Umspannwerk mit Masten
    base = part == 62 ? vec3(0.30, 0.85, 0.95) : (part == 61 ? vec3(0.62, 0.64, 0.68) : vec3(0.45, 0.48, 0.52));
    if (part == 62) emis = vec3(0.2, 0.8, 1.0) * 0.8;
  } else if (part < 80) {     // Grossstaudamm
    base = part == 71 ? vec3(0.12, 0.50, 0.78) : (part == 72 ? vec3(0.85, 0.88, 0.90) : vec3(0.55, 0.58, 0.60));
  } else if (part < 90) {     // Tiefsee-Hub: Kaianlage mit Kraenen
    base = part == 81 ? vec3(0.95, 0.72, 0.12) : (part == 82 ? vec3(0.20, 0.45, 0.70) : vec3(0.50, 0.50, 0.52));
  } else {                    // Fusionslabor: Kuppel mit leuchtendem Ring
    base = part == 91 ? vec3(0.80, 0.84, 0.92) : vec3(0.40, 0.42, 0.52);
    if (part == 92) { base = vec3(0.75, 0.35, 1.0); emis = vec3(0.70, 0.30, 1.0) * (1.2 + 0.35 * sin(uTime * 3.5)); }
    if (part == 93) { base = vec3(0.55, 0.95, 1.0); emis = vec3(0.4, 0.9, 1.0) * 1.0; }
  }
  bool mega = part >= 60;
  bool building = mega && vData.y < 0.5;
  if (building) {
    // Baustellen-Silhouette: entsaettigt, Gerueststreifen, orange Baukran-Akzente
    float l = dot(base, vec3(0.33));
    base = mix(vec3(0.78 + 0.18 * l), vec3(1.0, 0.66, 0.22), 0.38);
    emis = vec3(0.10, 0.07, 0.02);
    float stripe = step(0.5, fract((vWorld.y + vWorld.x * 0.3) * 0.9));
    base *= 0.8 + 0.2 * stripe;
    emis = base * 0.55;
  } else if (mega) {
    emis += base * (0.35 + 0.12 * sin(uTime * 2.0));
  }
  if (!mega && part < 50) {
    // sauberer Anteil: leichter gruener Schimmer an der Basis
    base = mix(base, base * vec3(0.85, 1.08, 0.9), clean * 0.5);
  }
  float ndl = dot(n, uSunDir);
  float diff = max(ndl, 0.0);
  float wrap = clamp((ndl + 0.45) / 1.45, 0.0, 1.0);
  vec3 hemi = mix(uGroundColor, uSkyColor, n.y * 0.5 + 0.5);
  vec3 col = base * (hemi * 0.6 + uSunColor * mix(diff, wrap, 0.35) * 1.0 + 0.10) + emis;
  col += base * uGlow * 0.12;
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  col = mix(col, uFogColor, fog * 0.8);
  fragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------- Phase 13: Hochspannungs-Verbundlinien
export const P13_LINE_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aUV;    // x = seitlich -1..1, y = laengs 0..1, z = Stress, w = Fluss
layout(location=2) in vec4 aCol;   // Farbe, w = vertikal
uniform mat4 uViewProj;
out vec4 vUV;
out vec4 vCol;
out vec3 vWorld;
void main() {
  vUV = aUV; vCol = aCol; vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const P13_LINE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec4 vUV;
in vec4 vCol;
in vec3 vWorld;
out vec4 fragColor;
uniform float uTime;
void main() {
  float s = abs(vUV.x);
  float t = vUV.y;
  float stress = clamp(vUV.z, 0.0, 1.0);
  float flow = clamp(vUV.w, 0.0, 1.0);
  vec3 stable = vec3(0.15, 0.95, 0.85);
  vec3 warn = vec3(1.0, 0.72, 0.12);
  vec3 crit = vec3(1.0, 0.16, 0.10);
  vec3 base = stress < 0.5 ? mix(stable, warn, stress * 2.0) : mix(warn, crit, (stress - 0.5) * 2.0);
  float core = 1.0 - smoothstep(0.25, 0.95, s);
  // Energiefluss-Pulse
  float ph = fract(t * 7.0 - uTime * (0.55 + 0.5 * flow) );
  float pulse = smoothstep(0.55, 0.92, ph) * (1.0 - smoothstep(0.92, 1.0, ph));
  float flick = stress > 0.6 ? (0.65 + 0.35 * sin(uTime * 11.0 + t * 20.0)) : 1.0;
  vec3 col = base * (0.75 + 0.35 * core) * flick + vec3(1.0) * pulse * (0.55 + 0.45 * core);
  float alpha = (0.70 + 0.25 * core) * (1.0 - smoothstep(0.85, 1.0, s)) + pulse * 0.2;
  if (vCol.a > 0.5) alpha *= 0.55;
  fragColor = vec4(col, clamp(alpha, 0.0, 0.98));
}
`;

// ---------------------------------------------------------------- Phase 14: Katastrophenherde, Zivilschutz-Marker, Leuchtfeuer
export const P14_OBJ_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aPart;
layout(location=3) in vec4 aInst0;   // x, y, z, Rotation
layout(location=4) in vec4 aInst1;   // sx, sy, sz, Code
layout(location=5) in vec4 aInst2;   // Staerke/Fortschritt, Zusatz, Phase, Reserve
uniform mat4 uViewProj;
uniform float uTime;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;
out float vPart;
out vec4 vInst1;
out vec4 vData;
void main() {
  int part = int(aPart + 0.5);
  int code = int(aInst1.w + 0.5);
  bool keep = false;
  if (code >= 0 && code <= 4) keep = part / 10 == code;
  else if (code == 10) keep = part / 10 == 5;
  else if (code == 11) keep = part / 10 == 6;
  else if (code == 12) keep = part / 10 == 7;
  else if (code == 13) keep = part / 10 == 8;
  else if (code == 20) keep = part / 10 == 9;
  vInst1 = aInst1; vData = aInst2; vPart = aPart;
  if (!keep) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vWorld = aInst0.xyz; vNormal = vec3(0.0, 1.0, 0.0); vLocal = aPos; return; }
  vec3 lp = aPos;
  vec3 ln = aNormal;
  float spin = 0.0;
  if (part <= 4) spin = uTime * (0.9 + 0.8 * aInst2.x) + aInst2.z;          // Zyklon dreht
  else if (part == 61) spin = uTime * 1.1 + aInst2.z;                        // Radarschuessel dreht
  if (spin != 0.0) {
    float c = cos(spin), s = sin(spin);
    lp = vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z);
    ln = vec3(c * ln.x + s * ln.z, ln.y, -s * ln.x + c * ln.z);
  }
  if (part == 20 || part == 21) {
    // Flammen flackern
    float f = 0.85 + 0.15 * sin(uTime * 11.0 + aInst2.z * 3.0 + lp.x) + 0.08 * sin(uTime * 17.0 + lp.z * 2.0);
    lp.y *= f;
    lp.x *= 1.0 + 0.08 * sin(uTime * 13.0 + aInst2.z);
  }
  if (part == 23) {
    // Rauch steigt auf
    float rise = fract(uTime * 0.25 + aInst2.z * 0.37 + lp.y * 0.05);
    lp.y += rise * 2.2;
    lp.x += sin(uTime * 0.8 + lp.y) * 0.35;
  }
  vLocal = lp;
  lp *= aInst1.xyz;
  float rot = aInst0.w;
  float c = cos(rot), s = sin(rot);
  vec3 rp = vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z);
  vec3 rn = normalize(vec3(c * ln.x + s * ln.z, ln.y, -s * ln.x + c * ln.z));
  vec3 wp = rp + aInst0.xyz;
  vWorld = wp; vNormal = rn;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const P14_OBJ_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vLocal;
in float vPart;
in vec4 vInst1;
in vec4 vData;
out vec4 fragColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uGlow;
void main() {
  int part = int(vPart + 0.5);
  float sev = clamp(vData.x, 0.0, 1.0);
  float ph = vData.z;
  float r = length(vLocal.xz);
  vec3 emis = vec3(0.0);
  vec3 base = vec3(0.7);
  float alpha = 1.0;
  bool flatFx = false;
  if (part <= 4) {
    // Zyklon: kuehles Sturmblau/Weiss
    flatFx = part != 3;
    float band = 0.5 + 0.5 * sin(atan(vLocal.z, vLocal.x) * 3.0 + r * 1.2);
    base = mix(vec3(0.30, 0.55, 0.92), vec3(0.92, 0.97, 1.0), band * 0.7);
    if (part == 3) base = mix(vec3(0.55, 0.75, 0.98), vec3(0.95, 0.98, 1.0), clamp(vLocal.y / 8.4, 0.0, 1.0));
    if (part == 4) base = vec3(0.85, 0.93, 1.0);
    emis = base * (0.35 + 0.45 * sev);
    alpha = part == 3 ? 0.55 : (0.75 + 0.2 * sev);
    if (part == 4) alpha = 0.45 + 0.25 * (0.5 + 0.5 * sin(uTime * 2.0 + ph));
  } else if (part >= 10 && part <= 12) {
    // Duerre: gluehende Hitze-Scheibe, schimmernder Ocker-Halo
    flatFx = true;
    float shimmer = 0.5 + 0.5 * sin(uTime * 3.0 + r * 2.5 + ph);
    base = mix(vec3(0.95, 0.62, 0.12), vec3(1.0, 0.86, 0.35), shimmer);
    if (part == 10) base = mix(vec3(1.0, 0.78, 0.25), vec3(0.92, 0.48, 0.08), smoothstep(0.0, 4.2, r));
    emis = base * (0.5 + 0.4 * sev + 0.2 * shimmer);
    alpha = part == 10 ? (0.55 + 0.25 * sev) * (1.0 - 0.35 * smoothstep(2.5, 4.2, r)) : 0.7 + 0.25 * shimmer;
    if (part == 12) alpha = 0.5 + 0.4 * shimmer;
  } else if (part >= 20 && part <= 23) {
    // Waldbrand: flackernde Glut/Flammen, dunkle Rauchsaeule
    float fl = 0.5 + 0.5 * sin(uTime * 12.0 + ph * 2.0 + vLocal.y * 1.5);
    if (part == 23) {
      base = vec3(0.16, 0.15, 0.15);
      alpha = 0.72 * (1.0 - 0.35 * clamp((vLocal.y - 4.6) / 8.0, 0.0, 1.0));
    } else if (part == 22) {
      flatFx = true;
      base = vec3(1.0, 0.35, 0.05);
      emis = vec3(1.0, 0.30, 0.04) * (0.8 + 0.5 * fl);
      alpha = 0.8;
    } else {
      float h = clamp(vLocal.y / 5.0, 0.0, 1.0);
      base = mix(vec3(1.0, 0.85, 0.25), vec3(1.0, 0.22, 0.04), h);
      if (part == 21) base = mix(base, vec3(1.0, 0.45, 0.05), 0.4);
      emis = base * (0.9 + 0.5 * fl) * (0.7 + 0.5 * sev);
      alpha = 0.95;
    }
  } else if (part >= 30 && part <= 32) {
    // Beben: pulsierende seismische Schockwellen, gezackte Bruchlinie
    flatFx = true;
    float pulse = 0.5 + 0.5 * sin(uTime * 5.0 - r * 1.5 + ph);
    if (part == 32) {
      base = vec3(0.85, 0.10, 0.18);
      emis = vec3(0.9, 0.12, 0.15) * (0.6 + 0.6 * pulse);
      alpha = 0.95;
    } else {
      base = mix(vec3(1.0, 0.68, 0.12), vec3(0.90, 0.18, 0.16), part == 31 ? 0.6 : 0.15);
      emis = base * (0.4 + 0.7 * pulse);
      alpha = (0.45 + 0.5 * pulse) * (0.7 + 0.3 * sev);
    }
  } else if (part >= 40 && part <= 42) {
    // Flut: pulsierende konzentrische Wasser-Wellenringe, tiefes Cyanblau
    flatFx = true;
    float wave = 0.5 + 0.5 * sin(uTime * 3.2 - r * 1.8 + ph);
    base = mix(vec3(0.02, 0.32, 0.62), vec3(0.10, 0.72, 0.90), wave);
    emis = base * (0.35 + 0.4 * wave);
    if (part == 42) alpha = 0.45 + 0.15 * sev;
    else alpha = 0.55 + 0.4 * wave;
  } else if (part >= 50 && part <= 51) {
    // Deich: blauer Kuestenwall
    base = part == 51 ? vec3(0.55, 0.78, 1.0) : vec3(0.12, 0.38, 0.88);
    emis = vec3(0.05, 0.2, 0.6) * 0.35;
  } else if (part >= 60 && part <= 62) {
    // Radar: Mast, drehende Schuessel, Kuppel
    base = part == 61 ? vec3(0.92, 0.95, 0.98) : (part == 62 ? vec3(0.70, 0.86, 0.95) : vec3(0.40, 0.44, 0.50));
    if (part == 62) emis = vec3(0.3, 0.7, 0.9) * (0.3 + 0.3 * (0.5 + 0.5 * sin(uTime * 2.5 + ph)));
    if (part == 61) emis = vec3(0.4, 0.6, 0.8) * 0.25;
  } else if (part >= 70 && part <= 72) {
    // Schutzraum: gruener Bunker mit Schild
    base = part == 72 ? vec3(0.20, 0.90, 0.38) : (part == 71 ? vec3(0.30, 0.55, 0.34) : vec3(0.22, 0.46, 0.28));
    if (part == 72) emis = vec3(0.15, 0.85, 0.3) * 0.55;
  } else if (part >= 80 && part <= 82) {
    // Speicher: tuerkises Becken
    base = part == 82 ? vec3(0.08, 0.70, 0.72) : (part == 81 ? vec3(0.55, 0.85, 0.84) : vec3(0.16, 0.52, 0.56));
    if (part == 82) { emis = vec3(0.05, 0.6, 0.65) * (0.4 + 0.15 * sin(uTime * 2.0 + ph)); flatFx = true; }
  } else {
    // Rettungs-Leuchtfeuer
    float pulse = 0.5 + 0.5 * sin(uTime * 4.0 + ph);
    int kind = int(vData.y + 0.5);
    vec3 kc = kind == 1 ? vec3(1.0, 1.0, 0.95) : (kind == 2 ? vec3(1.0, 0.80, 0.25) : vec3(0.15, 0.95, 0.55));
    if (part == 90) {
      base = kc;
      float up = fract(vLocal.y * 0.18 - uTime * 0.6);
      emis = kc * (0.7 + 0.6 * pulse) + vec3(1.0) * smoothstep(0.7, 1.0, up) * 0.6;
      alpha = 0.55 + 0.3 * (1.0 - clamp(vLocal.y / 11.0, 0.0, 1.0));
    } else {
      flatFx = true;
      base = kc;
      emis = kc * (0.5 + 0.8 * pulse);
      alpha = 0.35 + 0.55 * (part == 91 ? pulse : 1.0 - pulse);
    }
  }
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 col;
  if (flatFx) {
    col = base * 0.85 + emis;
  } else {
    float ndl = dot(n, uSunDir);
    float diff = max(ndl, 0.0);
    float wrap = clamp((ndl + 0.45) / 1.45, 0.0, 1.0);
    vec3 hemi = mix(uGroundColor, uSkyColor, n.y * 0.5 + 0.5);
    col = base * (hemi * 0.6 + uSunColor * mix(diff, wrap, 0.35) + 0.10) + emis;
    col += base * uGlow * 0.12;
  }
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  col = mix(col, uFogColor, fog * 0.7);
  fragColor = vec4(col, alpha);
}
`;

// ---------------------------------------------------------------- Phase 14: Hilfskonvoi-Boegen
export const P14_ARC_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aUV;    // x = seitlich -1..1, y = laengs 0..1, z = Fortschritt 0..1, w = Art
uniform mat4 uViewProj;
out vec4 vUV;
out vec3 vWorld;
void main() {
  vUV = aUV; vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const P14_ARC_FS = /* glsl */ `#version 300 es
precision highp float;
in vec4 vUV;
in vec3 vWorld;
out vec4 fragColor;
uniform float uTime;
void main() {
  float s = abs(vUV.x);
  float t = vUV.y;
  float prog = clamp(vUV.z, 0.0, 1.0);
  int kind = int(vUV.w + 0.5);
  vec3 kc = kind == 1 ? vec3(0.96, 0.97, 1.0) : (kind == 2 ? vec3(1.0, 0.80, 0.22) : vec3(0.12, 0.92, 0.52));
  float core = 1.0 - smoothstep(0.2, 0.95, s);
  // wandernde Lichtpulse
  float ph = fract(t * 5.0 - uTime * 0.7);
  float pulse = smoothstep(0.6, 0.9, ph) * (1.0 - smoothstep(0.9, 1.0, ph));
  // Fortschritt: erledigter Teil heller
  float done = 1.0 - smoothstep(prog - 0.01, prog + 0.01, t);
  vec3 col = kc * (0.7 + 0.35 * core) * (0.75 + 0.35 * done) + vec3(1.0) * pulse * (0.7 + 0.3 * core);
  // Fortschrittsmarke
  float mark = 1.0 - smoothstep(0.0, 0.035, abs(t - prog));
  col += vec3(1.0) * mark * 0.8;
  float alpha = (0.72 + 0.22 * core) * (1.0 - smoothstep(0.8, 1.0, s)) + pulse * 0.15;
  fragColor = vec4(col, clamp(alpha, 0.0, 0.98));
}
`;

// ---------------------------------------------------------------- Phase 15: Relais, Cyber-Schilde, Signal-Spires, Medien-Pulse
export const P15_OBJ_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aPart;
layout(location=3) in vec4 aInst0;   // x, y, z, Rotation
layout(location=4) in vec4 aInst1;   // sx, sy, sz, Code
layout(location=5) in vec4 aInst2;   // Stufe/Intensitaet, Zusatz (Art/Desinfo), Phase, Warnung
uniform mat4 uViewProj;
uniform float uTime;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;
out float vPart;
out vec4 vInst1;
out vec4 vData;
void main() {
  int part = int(aPart + 0.5);
  int code = int(aInst1.w + 0.5);
  bool keep = false;
  if (code >= 0 && code <= 3) keep = part / 10 == code;
  else if (code == 10) keep = part / 10 == 4;
  else if (code == 11) keep = part / 10 == 5;
  vInst1 = aInst1; vData = aInst2; vPart = aPart;
  if (!keep) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vWorld = aInst0.xyz; vNormal = vec3(0.0, 1.0, 0.0); vLocal = aPos; return; }
  vec3 lp = aPos;
  vec3 ln = aNormal;
  if (part == 4) {
    // Signalringe des Sendemasts breiten sich aus
    float ph = fract(uTime * 0.45 + aInst2.z * 0.31 + (aPos.y > 13.5 ? 0.5 : 0.0));
    float s = 0.55 + ph * 1.9;
    lp.xz *= s;
  }
  if (part == 33) {
    float spin = uTime * 1.3 + aInst2.z;
    float c = cos(spin), s = sin(spin);
    lp = vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z);
  }
  if (part == 41 || part == 42) {
    float ph = fract(uTime * 0.55 + aInst2.z * 0.27 + (part == 42 ? 0.5 : 0.0));
    lp.xz *= 0.6 + ph * 1.3;
  }
  if (part == 50 || part == 51) {
    float ph = fract(uTime * 0.38 + aInst2.z * 0.23 + (part == 51 ? 0.5 : 0.0));
    lp.xz *= 0.65 + ph * 0.9;
  }
  vLocal = lp;
  lp *= aInst1.xyz;
  float rot = aInst0.w;
  float c = cos(rot), s = sin(rot);
  vec3 rp = vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z);
  vec3 rn = normalize(vec3(c * ln.x + s * ln.z, ln.y, -s * ln.x + c * ln.z));
  vec3 wp = rp + aInst0.xyz;
  vWorld = wp; vNormal = rn;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const P15_OBJ_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vLocal;
in float vPart;
in vec4 vInst1;
in vec4 vData;
out vec4 fragColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uGlow;
vec3 opColor(int kind) {
  if (kind == 1) return vec3(0.72, 0.36, 1.0);   // tech_espionage: Violett
  if (kind == 2) return vec3(0.30, 0.72, 1.0);   // media_diplomacy: Himmelblau
  if (kind == 3) return vec3(1.0, 0.22, 0.16);   // cyber_disruption: Karmesin
  return vec3(0.10, 0.92, 0.62);                 // counter_intel: Smaragd
}
void main() {
  int part = int(vPart + 0.5);
  float lvl = clamp(vData.x, 0.0, 1.0);
  float ph = vData.z;
  float warn = vData.w;
  float r = length(vLocal.xz);
  vec3 n = normalize(vNormal);
  vec3 emis = vec3(0.0);
  vec3 base = vec3(0.7);
  float alpha = 1.0;
  bool flatFx = false;
  if (part <= 4) {
    // Sendemast: Himmelblau/Violett
    if (part == 0) { base = vec3(0.42, 0.46, 0.58); }
    else if (part == 1) { base = mix(vec3(0.55, 0.72, 1.0), vec3(0.70, 0.52, 1.0), clamp(vLocal.y / 17.0, 0.0, 1.0)); emis = base * 0.25; }
    else if (part == 2) { base = vec3(0.78, 0.84, 1.0); emis = base * 0.2; }
    else if (part == 3) { float bl = 0.5 + 0.5 * sin(uTime * 4.0 + ph); base = vec3(0.85, 0.70, 1.0); emis = vec3(0.75, 0.55, 1.0) * (0.8 + 0.8 * bl); }
    else {
      flatFx = true;
      float ring = fract(uTime * 0.45 + ph * 0.31);
      base = mix(vec3(0.35, 0.75, 1.0), vec3(0.72, 0.45, 1.0), 0.5 + 0.5 * sin(uTime * 1.5 + ph));
      emis = base * 0.9;
      alpha = 0.85 * (1.0 - smoothstep(3.0, 9.5, r));
    }
  } else if (part >= 10 && part <= 13) {
    // Medien-Pavillon: warmes Smaragd/Gold
    if (part == 10) base = vec3(0.86, 0.84, 0.74);
    else if (part == 11) { base = vec3(0.16, 0.70, 0.48); emis = base * 0.25; }
    else if (part == 12) { base = vec3(0.95, 0.76, 0.26); emis = base * 0.35; }
    else { float bl = 0.5 + 0.5 * sin(uTime * 3.0 + ph); base = vec3(1.0, 0.86, 0.35); emis = mix(vec3(0.2, 0.95, 0.55), vec3(1.0, 0.82, 0.25), 0.5) * (0.9 + 0.7 * bl); }
  } else if (part >= 20 && part <= 23) {
    // Cyber-Schild: Cyan/Indigo, schimmernd
    float sh = 0.5 + 0.5 * sin(uTime * 2.4 + vLocal.y * 1.6 + atan(vLocal.z, vLocal.x) * 3.0 + ph);
    if (part == 22) {
      base = mix(vec3(0.10, 0.85, 0.95), vec3(0.30, 0.28, 0.95), sh);
      emis = base * (0.45 + 0.35 * sh);
      float grid = step(0.86, fract(atan(vLocal.z, vLocal.x) * 6.0 / 6.2831 * 6.0)) + step(0.88, fract(vLocal.y * 0.9));
      emis += vec3(0.5, 0.9, 1.0) * clamp(grid, 0.0, 1.0) * 0.35;
      alpha = 0.42 + 0.18 * sh;
    } else if (part == 23) { base = vec3(0.55, 0.95, 1.0); emis = base * (0.6 + 0.4 * sh); }
    else { base = mix(vec3(0.12, 0.80, 0.92), vec3(0.36, 0.32, 0.98), part == 21 ? 0.8 : 0.25); emis = base * (0.5 + 0.45 * sh); alpha = 0.95; }
  } else if (part >= 30 && part <= 33) {
    // Aufklaerungsstation: tiefes Indigo/Silber mit Sweep
    if (part == 33) { flatFx = true; base = vec3(0.62, 0.60, 0.98); emis = base * 0.7; alpha = 0.55 * (1.0 - 0.5 * smoothstep(1.0, 6.4, r)); }
    else if (part == 32) { base = vec3(0.82, 0.84, 0.92); emis = vec3(0.35, 0.32, 0.85) * 0.35; }
    else if (part == 31) { base = vec3(0.30, 0.26, 0.70); emis = base * 0.35; }
    else { base = vec3(0.36, 0.36, 0.52); }
  } else if (part >= 40 && part <= 42) {
    // Lokale Signal-Spire
    int kind = int(vData.y + 0.5);
    vec3 kc = opColor(kind);
    if (warn > 0.5) kc = mix(kc, vec3(1.0, 0.15, 0.12), 0.55 + 0.35 * (0.5 + 0.5 * sin(uTime * 6.0 + ph)));
    if (part == 40) {
      float up = fract(vLocal.y * 0.25 - uTime * 0.8 + ph);
      base = kc; emis = kc * (0.6 + 0.5 * lvl + 0.5 * smoothstep(0.7, 1.0, up));
      alpha = 0.9;
    } else {
      flatFx = true;
      base = kc; emis = kc * 0.9;
      alpha = 0.85 * (1.0 - smoothstep(2.5, 6.5, r));
    }
  } else {
    // Medien-Pulse: Vertrauen (Smaragd/Gold) vs. Desinformation (Karmesin/Bernstein)
    flatFx = true;
    float trust = clamp(vData.x, 0.0, 1.0);
    float dis = clamp(vData.y, 0.0, 1.0);
    vec3 tc = mix(vec3(0.10, 0.85, 0.50), vec3(1.0, 0.82, 0.28), 0.35);
    vec3 dc = mix(vec3(0.95, 0.18, 0.22), vec3(1.0, 0.62, 0.15), 0.35);
    float w = dis / max(trust + dis, 1e-3);
    vec3 kc = mix(tc, dc, w);
    float pulse = 0.5 + 0.5 * sin(uTime * 2.6 + ph);
    base = kc; emis = kc * (0.6 + 0.4 * pulse);
    alpha = (0.55 + 0.35 * max(trust, dis)) * (1.0 - smoothstep(4.0, 9.5, r)) * (part == 51 ? 0.75 : 1.0);
  }
  vec3 col;
  if (flatFx) {
    col = base * 0.85 + emis;
  } else {
    float ndl = dot(n, uSunDir);
    float diff = max(ndl, 0.0);
    float wrap = clamp((ndl + 0.45) / 1.45, 0.0, 1.0);
    vec3 hemi = mix(uGroundColor, uSkyColor, n.y * 0.5 + 0.5);
    col = base * (hemi * 0.6 + uSunColor * mix(diff, wrap, 0.35) + 0.10) + emis;
    col += base * uGlow * 0.12;
  }
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  col = mix(col, uFogColor, fog * 0.7);
  fragColor = vec4(col, clamp(alpha, 0.0, 0.98));
}
`;

// ---------------------------------------------------------------- Phase 15: Signalboegen
export const P15_ARC_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aUV;    // x = seitlich -1..1, y = laengs 0..1, z = Intensitaet, w = Art + 4 * Warnung
uniform mat4 uViewProj;
out vec4 vUV;
out vec3 vWorld;
void main() {
  vUV = aUV; vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const P15_ARC_FS = /* glsl */ `#version 300 es
precision highp float;
in vec4 vUV;
in vec3 vWorld;
out vec4 fragColor;
uniform float uTime;
void main() {
  float s = abs(vUV.x);
  float t = vUV.y;
  float inten = clamp(vUV.z, 0.0, 1.0);
  float kw = vUV.w;
  int kind = int(mod(kw, 4.0) + 0.5);
  bool warn = kw >= 3.5;
  vec3 kc = kind == 1 ? vec3(0.70, 0.36, 1.0) : (kind == 2 ? vec3(0.32, 0.74, 1.0) : (kind == 3 ? vec3(1.0, 0.24, 0.16) : vec3(0.10, 0.92, 0.62)));
  vec3 ac = kind == 1 ? vec3(1.0, 0.74, 0.25) : (kind == 2 ? vec3(1.0, 0.84, 0.32) : (kind == 3 ? vec3(1.0, 0.55, 0.18) : vec3(0.35, 0.95, 1.0)));
  float core = 1.0 - smoothstep(0.15, 0.95, s);
  // wandernde Datenpulse von Quelle zu Ziel
  float ph = fract(t * 6.0 - uTime * 0.85);
  float pulse = smoothstep(0.62, 0.9, ph) * (1.0 - smoothstep(0.9, 1.0, ph));
  // gestrichelte Datenpakete
  float dash = 0.75 + 0.25 * step(0.5, fract(t * 14.0 - uTime * 0.5));
  vec3 col = kc * (0.65 + 0.4 * core) * dash * (0.75 + 0.35 * inten) + ac * pulse * (0.8 + 0.3 * core);
  float alpha = (0.68 + 0.25 * core) * (1.0 - smoothstep(0.8, 1.0, s)) + pulse * 0.15;
  if (warn) {
    float blink = 0.5 + 0.5 * sin(uTime * 7.0 + t * 10.0);
    float edge = smoothstep(0.45, 0.95, s);
    col = mix(col, vec3(1.0, 0.12, 0.10), 0.35 * edge + 0.25 * blink * edge);
    alpha = min(0.98, alpha + 0.1 * edge);
  }
  fragColor = vec4(col, clamp(alpha, 0.0, 0.98));
}
`;

// ---------------------------------------------------------------- Phase 16: Kliniken, Spitaeler, Hygienewerke, Biotech-Kuppeln, Epidemie-Ringe, Fokus-Spires
export const P16_OBJ_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aPart;
layout(location=3) in vec4 aInst0;   // x, y, z, Rotation
layout(location=4) in vec4 aInst1;   // sx, sy, sz, Code
layout(location=5) in vec4 aInst2;   // Stufe/Schwere, Art, Phase, Zusatz
uniform mat4 uViewProj;
uniform float uTime;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;
out float vPart;
out vec4 vInst1;
out vec4 vData;
void main() {
  int part = int(aPart + 0.5);
  int code = int(aInst1.w + 0.5);
  bool keep = false;
  if (code >= 0 && code <= 3) keep = part / 10 == code;
  else if (code == 10) keep = part / 10 == 4;
  else if (code == 11) keep = part / 10 == 5;
  vInst1 = aInst1; vData = aInst2; vPart = aPart;
  if (!keep) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vWorld = aInst0.xyz; vNormal = vec3(0.0, 1.0, 0.0); vLocal = aPos; return; }
  vec3 lp = aPos;
  vec3 ln = aNormal;
  if (part == 14) {
    // Bake-Halo des Universitaetsspitals pulsiert
    float s = 1.0 + 0.12 * sin(uTime * 2.2 + aInst2.z);
    lp.xz *= s;
  }
  if (part == 41 || part == 42) {
    // Epidemie-Ringe breiten sich aus; Tempo steigt mit der Schwere
    float sev = clamp(aInst2.x, 0.0, 1.0);
    float ph = fract(uTime * (0.28 + 0.55 * sev) + aInst2.z * 0.29 + (part == 42 ? 0.5 : 0.0));
    lp.xz *= 0.55 + ph * 0.75;
  }
  if (part == 51) {
    float ph = fract(uTime * 0.5 + aInst2.z * 0.27);
    lp.xz *= 0.6 + ph * 1.2;
  }
  vLocal = lp;
  lp *= aInst1.xyz;
  float rot = aInst0.w;
  float c = cos(rot), s = sin(rot);
  vec3 rp = vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z);
  vec3 rn = normalize(vec3(c * ln.x + s * ln.z, ln.y, -s * ln.x + c * ln.z));
  vec3 wp = rp + aInst0.xyz;
  vWorld = wp; vNormal = rn;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const P16_OBJ_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vLocal;
in float vPart;
in vec4 vInst1;
in vec4 vData;
out vec4 fragColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uGlow;
vec3 campColor(int kind) {
  if (kind == 1) return vec3(1.0, 0.62, 0.16);   // quarantine_protocol: Bernstein
  if (kind == 2) return vec3(1.0, 0.36, 0.40);   // medical_aid: Korallrot
  if (kind == 3) return vec3(0.20, 0.92, 0.78);   // biotech_grant: Tuerkis
  return vec3(0.55, 1.0, 0.72);                  // vaccination_drive: Mint
}
void main() {
  int part = int(vPart + 0.5);
  float lvl = clamp(vData.x, 0.0, 1.0);
  float ph = vData.z;
  float r = length(vLocal.xz);
  vec3 n = normalize(vNormal);
  vec3 emis = vec3(0.0);
  vec3 base = vec3(0.8);
  float alpha = 1.0;
  bool flatFx = false;
  if (part <= 4) {
    // Regionalklinik: weiss, rotes Leuchtkreuz
    float bl = 0.5 + 0.5 * sin(uTime * 2.6 + ph);
    if (part == 0) base = vec3(0.78, 0.80, 0.82);
    else if (part == 1) base = vec3(0.96, 0.97, 0.98);
    else if (part == 2) base = vec3(0.62, 0.70, 0.76);
    else { base = vec3(1.0, 0.16, 0.14); emis = vec3(1.0, 0.22, 0.18) * (0.9 + 0.7 * bl) + vec3(0.35); }
  } else if (part >= 10 && part <= 14) {
    // Universitaetsspital: Turm/Campus, Kreuz-Signet, Bake-Halo
    float bl = 0.5 + 0.5 * sin(uTime * 2.2 + ph);
    if (part == 10) base = vec3(0.80, 0.82, 0.84);
    else if (part == 11) { base = vec3(0.93, 0.95, 0.97); emis = vec3(0.10, 0.55, 0.40) * 0.12; }
    else if (part == 12) base = vec3(0.55, 0.72, 0.80);
    else if (part == 13) { base = vec3(0.10, 0.92, 0.55); emis = vec3(0.15, 1.0, 0.62) * (0.9 + 0.6 * bl) + vec3(0.3); }
    else { flatFx = true; base = vec3(0.45, 1.0, 0.78); emis = base * (0.7 + 0.4 * bl); alpha = 0.8 * (1.0 - smoothstep(2.2, 4.6, r)); }
  } else if (part >= 20 && part <= 23) {
    // Wasser-/Hygienewerk: Cyan/Blau
    float sh = 0.5 + 0.5 * sin(uTime * 1.6 + vLocal.y * 0.8 + ph);
    if (part == 20) base = vec3(0.62, 0.70, 0.76);
    else if (part == 21) { base = mix(vec3(0.10, 0.62, 0.95), vec3(0.25, 0.88, 1.0), sh); emis = base * 0.35; }
    else if (part == 22) { base = vec3(0.18, 0.78, 1.0); emis = base * (0.45 + 0.3 * sh); }
    else { base = vec3(0.55, 0.92, 1.0); emis = base * 0.4; }
  } else if (part >= 30 && part <= 32) {
    // Biotech-Kuppel: Smaragd/Tuerkis, schimmernd, dezenter Puls
    float shim = 0.5 + 0.5 * sin(uTime * 2.0 + vLocal.y * 1.4 + atan(vLocal.z, vLocal.x) * 4.0 + ph);
    float pulse = 0.5 + 0.5 * sin(uTime * 1.3 + ph);
    if (part == 31) {
      base = mix(vec3(0.06, 0.72, 0.52), vec3(0.16, 0.86, 0.84), shim);
      float facet = 0.85 + 0.15 * shim;
      base *= facet;
      emis = base * (0.35 + 0.3 * pulse + 0.2 * shim);
      float grid = step(0.9, fract(atan(vLocal.z, vLocal.x) * 8.0 / 6.2831)) + step(0.92, fract(vLocal.y * 0.8));
      emis += vec3(0.6, 1.0, 0.9) * clamp(grid, 0.0, 1.0) * 0.3;
      alpha = 0.86;
    } else if (part == 32) { base = vec3(0.55, 1.0, 0.85); emis = base * (0.6 + 0.5 * pulse); }
    else { base = vec3(0.70, 0.76, 0.78); }
  } else if (part >= 40 && part <= 42) {
    // Epidemie-/Quarantaene-Ringe: Warn-Orange -> Magenta-Rot nach Schwere
    flatFx = true;
    float sev = clamp(vData.x, 0.0, 1.0);
    vec3 kc = mix(vec3(1.0, 0.58, 0.12), vec3(0.95, 0.10, 0.42), sev);
    float pulse = 0.5 + 0.5 * sin(uTime * (2.0 + 4.0 * sev) + ph);
    if (part == 40) {
      base = kc; emis = kc * (0.35 + 0.25 * pulse);
      alpha = 0.55 + 0.25 * sev;
    } else {
      base = kc; emis = kc * (0.6 + 0.5 * pulse + 0.3 * sev);
      alpha = (0.5 + 0.4 * sev) * (1.0 - smoothstep(0.6, 1.0, fract(uTime * (0.28 + 0.55 * sev) + ph * 0.29 + (part == 42 ? 0.5 : 0.0))));
    }
  } else {
    // Fokus-Spire (keine eigene Ursprungsprovinz): Saeule + Ring in Kampagnenfarbe
    int kind = int(vData.y + 0.5);
    vec3 kc = campColor(kind);
    float prog = clamp(vData.w, 0.0, 1.0);
    if (part == 50) {
      float up = fract(vLocal.y * 0.22 - uTime * (0.5 + 0.8 * prog) + ph);
      base = kc; emis = kc * (0.55 + 0.5 * prog + 0.5 * smoothstep(0.7, 1.0, up));
      alpha = 0.9;
    } else {
      flatFx = true;
      base = kc; emis = kc * 0.9;
      alpha = 0.85 * (1.0 - smoothstep(2.0, 6.0, r));
    }
  }
  vec3 col;
  if (flatFx) {
    col = base * 0.85 + emis;
  } else {
    float ndl = dot(n, uSunDir);
    float diff = max(ndl, 0.0);
    float wrap = clamp((ndl + 0.45) / 1.45, 0.0, 1.0);
    vec3 hemi = mix(uGroundColor, uSkyColor, n.y * 0.5 + 0.5);
    col = base * (hemi * 0.6 + uSunColor * mix(diff, wrap, 0.35) + 0.10) + emis;
    col += base * uGlow * 0.12;
  }
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  col = mix(col, uFogColor, fog * 0.7);
  fragColor = vec4(col, clamp(alpha, 0.0, 0.98));
}
`;

// ---------------------------------------------------------------- Phase 16: Versorgungs-/Impf-Boegen
export const P16_ARC_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aUV;    // x = seitlich -1..1, y = laengs 0..1, z = Fortschritt, w = Kampagnenart
uniform mat4 uViewProj;
out vec4 vUV;
out vec3 vWorld;
void main() {
  vUV = aUV; vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const P16_ARC_FS = /* glsl */ `#version 300 es
precision highp float;
in vec4 vUV;
in vec3 vWorld;
out vec4 fragColor;
uniform float uTime;
void main() {
  float s = abs(vUV.x);
  float t = vUV.y;
  float prog = clamp(vUV.z, 0.0, 1.0);
  int kind = int(mod(vUV.w, 4.0) + 0.5);
  vec3 kc = kind == 1 ? vec3(1.0, 0.62, 0.16) : (kind == 2 ? vec3(1.0, 0.38, 0.42) : (kind == 3 ? vec3(0.20, 0.92, 0.78) : vec3(0.50, 1.0, 0.70)));
  float core = 1.0 - smoothstep(0.15, 0.95, s);
  // wandernde Versorgungspulse; Anzahl und Tempo steigen mit dem Fortschritt
  float ph = fract(t * (3.0 + 5.0 * prog) - uTime * (0.35 + 0.75 * prog));
  float pulse = smoothstep(0.66, 0.9, ph) * (1.0 - smoothstep(0.9, 1.0, ph));
  // Fortschrittsfront: bis t = Fortschritt kraeftiger
  float done = 1.0 - smoothstep(prog - 0.03, prog + 0.03, t);
  vec3 col = kc * (0.5 + 0.35 * core) * (0.55 + 0.45 * done) + vec3(1.0) * pulse * (0.55 + 0.45 * prog) * (0.7 + 0.3 * core);
  float alpha = (0.42 + 0.22 * core + 0.18 * done) * (1.0 - smoothstep(0.75, 1.0, s)) + pulse * 0.12;
  fragColor = vec4(col, clamp(alpha, 0.0, 0.95));
}
`;

// ---------------------------------------------------------------- Phase 17: Justiz
export const P17_OBJ_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aPart;
layout(location=3) in vec4 aInst0;
layout(location=4) in vec4 aInst1;
layout(location=5) in vec4 aInst2;
uniform mat4 uViewProj;
uniform float uTime;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;
flat out int vPart;
out vec4 vData;
void main() {
  int part = int(aPart + 0.5);
  int code = int(aInst1.w + 0.5);
  bool keep = false;
  if (code >= 0 && code <= 3) keep = part / 10 == code;
  else if (code == 10) keep = part / 10 == 4;
  else if (code == 11) keep = part / 10 == 5;
  else if (code == 12) keep = part == 51;
  if (part == 24 && aInst2.w < 0.5) keep = false;
  vData = aInst2; vPart = part;
  if (!keep) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vWorld = aInst0.xyz; vNormal = vec3(0.0, 1.0, 0.0); vLocal = aPos; return; }
  vec3 lp = aPos;
  if (part == 15) lp.xz *= 1.0 + 0.15 * sin(uTime * 1.8 + aInst2.z);
  if (part == 41 || part == 42) {
    float sev = clamp(aInst2.x, 0.0, 1.0);
    float ph = fract(uTime * (0.30 + 0.35 * sev) + aInst2.z * 0.29 + (part == 42 ? 0.5 : 0.0));
    lp.xz *= 0.45 + ph * 0.85;
  }
  if (part == 51) lp.xz *= 0.9 + 0.12 * sin(uTime * 2.0 + aInst2.z);
  vLocal = lp;
  lp *= aInst1.xyz;
  float c = cos(aInst0.w), s = sin(aInst0.w);
  vec3 wp = vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z) + aInst0.xyz;
  vWorld = wp;
  vNormal = normalize(vec3(c * aNormal.x + s * aNormal.z, aNormal.y, -s * aNormal.x + c * aNormal.z));
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const P17_OBJ_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vLocal;
flat in int vPart;
in vec4 vData;
out vec4 fragColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uGlow;
void main() {
  int part = vPart;
  float ph = vData.z;
  vec3 base = vec3(0.8);
  vec3 col = vec3(0.0);
  float alpha = 1.0;
  bool fx = false;
  if (part < 10) {
    if (part == 0) base = vec3(0.80, 0.77, 0.69);
    else if (part == 1) base = vec3(0.57, 0.53, 0.46);
    else if (part == 2) base = vec3(0.98, 0.95, 0.86);
    else if (part == 3) base = vec3(0.84, 0.75, 0.57);
    else if (part == 4) base = vec3(0.25, 0.22, 0.32);
    else base = vec3(0.95, 0.70, 0.22);
  } else if (part < 20) {
    float pulse = 0.5 + 0.5 * sin(uTime * 1.8 + ph);
    if (part == 10) base = vec3(0.38, 0.43, 0.50);
    else if (part == 11) base = vec3(0.76, 0.81, 0.87);
    else if (part == 12) base = vec3(0.10, 0.24, 0.55);
    else if (part == 13) base = vec3(0.12, 0.20, 0.32);
    else if (part == 14) { fx = true; col = mix(vec3(0.08, 0.32, 0.95), vec3(0.30, 0.65, 1.0), pulse); }
    else { fx = true; col = vec3(0.15, 0.48, 1.0); alpha = 0.35 + 0.35 * pulse; }
  } else if (part < 30) {
    if (part == 20) base = vec3(0.48, 0.45, 0.40);
    else if (part == 21) base = vec3(0.78, 0.70, 0.55);
    else if (part == 22) base = vec3(0.20, 0.30, 0.38);
    else if (part == 23) base = vec3(0.88, 0.66, 0.25);
    else {
      fx = true;
      float t = clamp((vLocal.y - 8.15) / 9.35, 0.0, 1.0);
      float pulse = 0.5 + 0.5 * sin(vLocal.y * 0.9 - uTime * 3.0 + ph);
      col = mix(vec3(1.0, 0.72, 0.16), vec3(1.0, 0.93, 0.55), pulse * 0.65);
      alpha = (0.62 + 0.18 * pulse) * (1.0 - smoothstep(0.35, 1.0, t));
    }
  } else if (part < 40) {
    if (part == 30) base = vec3(0.67, 0.55, 0.40);
    else if (part == 31) base = vec3(0.91, 0.72, 0.49);
    else if (part == 32) base = vec3(0.25, 0.62, 0.22);
    else if (part == 33) base = vec3(0.40, 0.29, 0.19);
    else base = vec3(0.12, 0.43, 0.16);
  } else if (part < 50) {
    fx = true;
    float sev = clamp(vData.x, 0.0, 1.0);
    vec3 warn = vData.y > 0.5 ? mix(vec3(0.72, 0.30, 1.0), vec3(1.0, 0.66, 0.18), 0.5 + 0.5 * sin(uTime * 1.5 + ph)) : mix(vec3(1.0, 0.65, 0.12), vec3(0.94, 0.08, 0.20), sev);
    float pulse = 0.5 + 0.5 * sin(uTime * (2.0 + 2.0 * sev) + ph);
    col = warn * (0.85 + 0.25 * pulse);
    alpha = 0.48 + 0.25 * sev + 0.12 * pulse;
    if (part != 40) {
      float cycle = fract(uTime * (0.30 + 0.35 * sev) + ph * 0.29 + (part == 42 ? 0.5 : 0.0));
      alpha *= 1.0 - smoothstep(0.45, 1.0, cycle);
    }
  } else {
    fx = true;
    int kind = int(vData.y + 0.5);
    vec3 kc = kind == 1 ? vec3(0.20, 0.45, 1.0) : (kind == 2 ? vec3(1.0, 0.62, 0.20) : (kind == 3 ? vec3(0.12, 0.88, 0.78) : vec3(1.0, 0.78, 0.22)));
    float pulse = 0.5 + 0.5 * sin(vLocal.y * 0.8 - uTime * (2.0 + 2.0 * vData.w) + ph);
    col = kc * (0.85 + 0.25 * pulse);
    if (part == 50) alpha = (0.40 + 0.15 * pulse) * (1.0 - smoothstep(3.0, 12.0, vLocal.y));
    else alpha = 0.55 + 0.20 * pulse;
  }
  if (!fx) {
    vec3 n = normalize(vNormal);
    float ndl = dot(n, uSunDir);
    vec3 hemi = mix(uGroundColor, uSkyColor, n.y * 0.5 + 0.5);
    col = base * (hemi * 0.6 + uSunColor * mix(max(ndl, 0.0), clamp((ndl + 0.45) / 1.45, 0.0, 1.0), 0.35) + 0.10);
    col += base * uGlow * 0.12;
  }
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  col = mix(col, uFogColor, fog * 0.7);
  fragColor = vec4(col, alpha);
}
`;

export const P17_ARC_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aUV;
uniform mat4 uViewProj;
out vec4 vUV;
void main() {
  vUV = aUV;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const P17_ARC_FS = /* glsl */ `#version 300 es
precision highp float;
in vec4 vUV;
out vec4 fragColor;
uniform float uTime;
void main() {
  int kind = int(vUV.w + 0.5);
  vec3 kc = kind == 1 ? vec3(0.20, 0.45, 1.0) : (kind == 2 ? vec3(1.0, 0.62, 0.20) : (kind == 3 ? vec3(0.12, 0.88, 0.78) : vec3(1.0, 0.78, 0.22)));
  float core = 1.0 - smoothstep(0.15, 1.0, abs(vUV.x));
  float ph = fract(vUV.y * 3.0 - uTime * (0.35 + 0.5 * vUV.z));
  float pulse = smoothstep(0.65, 0.9, ph) * (1.0 - smoothstep(0.9, 1.0, ph));
  float ends = smoothstep(0.0, 0.06, vUV.y) * (1.0 - smoothstep(0.94, 1.0, vUV.y));
  fragColor = vec4(kc + vec3(0.25) * pulse, (0.22 + 0.30 * core + 0.30 * pulse) * ends * (0.35 + 0.65 * core));
}
`;

export const P18_OBJ_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aPart;
layout(location=3) in vec4 aInst0;
layout(location=4) in vec4 aInst1;
layout(location=5) in vec4 aInst2;
uniform mat4 uViewProj;
uniform float uTime;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;
flat out int vPart;
out vec4 vData;
void main() {
  int part = int(aPart + 0.5);
  int code = int(aInst1.w + 0.5);
  bool keep = false;
  if (code >= 0 && code <= 3) keep = part / 10 == code;
  else if (code == 10) keep = part == 40;
  if ((part == 38 || part == 39) && aInst2.w < 0.5) keep = false;
  vData = aInst2; vPart = part;
  if (!keep) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vWorld = aInst0.xyz; vNormal = vec3(0.0, 1.0, 0.0); vLocal = aPos; return; }
  vec3 lp = aPos;
  if (part == 28) lp.y += 0.45 + 0.35 * sin(lp.x * 0.9) + 0.18 * sin(uTime * 1.4 + aInst2.z);
  if (part == 39) {
    float ph = fract(uTime * 0.45 + aInst2.z * 0.17);
    lp.y += ph * 11.0;
    lp.xz *= 1.0 - 0.35 * ph;
  }
  if (part == 40) lp.xz *= 0.96 + 0.04 * sin(uTime * 1.6 + aInst2.z);
  vLocal = lp;
  lp *= aInst1.xyz;
  float c = cos(aInst0.w), s = sin(aInst0.w);
  vec3 wp = vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z) + aInst0.xyz;
  vWorld = wp;
  vNormal = normalize(vec3(c * aNormal.x + s * aNormal.z, aNormal.y, -s * aNormal.x + c * aNormal.z));
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const P18_OBJ_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vLocal;
flat in int vPart;
in vec4 vData;
out vec4 fragColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uGlow;
void main() {
  int part = vPart;
  float ph = vData.z;
  vec3 base = vec3(0.8);
  vec3 col = vec3(0.0);
  float alpha = 1.0;
  bool fx = false;
  if (part < 10) {
    if (part == 0) base = vec3(0.78, 0.75, 0.65);
    else if (part == 1) base = vec3(0.98, 0.95, 0.84);
    else if (part == 2) base = vec3(0.10, 0.65, 0.66);
    else if (part == 3) base = vec3(0.16, 0.36, 0.48);
    else if (part == 4) base = vec3(0.48, 0.72, 0.30);
    else if (part == 5) base = vec3(0.16, 0.46, 0.20);
    else base = vec3(0.98, 0.76, 0.30);
  } else if (part < 20) {
    if (part == 10) base = vec3(0.65, 0.57, 0.46);
    else if (part == 11) base = vec3(0.94, 0.85, 0.67);
    else if (part == 12) base = vec3(0.16, 0.27, 0.57);
    else if (part == 13) base = vec3(0.20, 0.62, 0.55);
    else if (part == 14) base = vec3(1.0, 0.96, 0.78);
    else if (part == 15) base = vec3(0.18, 0.20, 0.29);
    else base = vec3(0.25, 0.62, 0.82);
  } else if (part < 30) {
    if (part == 20) base = vec3(0.30, 0.29, 0.40);
    else if (part == 21) base = vec3(0.48, 0.36, 0.76);
    else if (part == 22) base = vec3(0.88, 0.86, 0.98);
    else if (part == 23) base = vec3(0.76, 0.75, 0.84);
    else if (part == 24) base = vec3(0.43, 0.42, 0.54);
    else {
      fx = true;
      float a = atan(vLocal.z, vLocal.x);
      float pulse = 0.5 + 0.5 * sin(a * 3.0 - uTime * 2.4 + ph);
      col = mix(vec3(0.62, 0.30, 1.0), vec3(0.45, 0.95, 1.0), pulse * 0.55);
      alpha = 0.55 + 0.30 * pulse;
    }
  } else if (part < 40) {
    if (part == 30) base = vec3(0.55, 0.57, 0.58);
    else if (part == 31) base = vec3(0.97, 0.97, 0.94);
    else if (part == 32) base = vec3(0.91, 0.32, 0.16);
    else if (part == 33) base = vec3(0.82, 0.48, 0.20);
    else if (part == 34) base = vec3(0.23, 0.26, 0.30);
    else if (part == 35) base = vec3(0.72, 0.80, 0.84);
    else if (part == 38) {
      fx = true;
      float t = clamp((vLocal.y - 0.9) / 22.1, 0.0, 1.0);
      float pulse = 0.5 + 0.5 * sin(vLocal.y * 0.65 - uTime * 3.2 + ph);
      vec3 low = vData.y > 0.5 ? vec3(0.72, 0.52, 1.0) : vec3(1.0, 0.78, 0.38);
      col = mix(low, vec3(0.45, 0.95, 1.0), smoothstep(0.25, 0.85, t));
      alpha = (0.25 + 0.16 * pulse) * (1.0 - smoothstep(0.30, 1.0, t));
    } else {
      fx = true;
      float cycle = fract(uTime * 0.45 + ph * 0.17);
      col = vec3(0.55, 0.95, 1.0);
      alpha = 0.48 * sin(3.14159265 * cycle);
    }
  } else {
    fx = true;
    int kind = int(vData.y + 0.5);
    col = kind == 0 ? vec3(1.0, 0.82, 0.32) : (kind == 1 ? vec3(0.70, 0.45, 1.0) : (kind == 2 ? vec3(0.20, 0.90, 0.85) : vec3(0.55, 0.65, 1.0)));
    float a = atan(vLocal.z, vLocal.x);
    float pulse = 0.5 + 0.5 * sin(a * 2.0 - uTime * 1.5 + ph);
    alpha = (0.25 + 0.20 * clamp(vData.x, 0.0, 1.0)) * (0.65 + 0.35 * pulse);
  }
  if (!fx) {
    vec3 n = normalize(vNormal);
    float ndl = dot(n, uSunDir);
    vec3 hemi = mix(uGroundColor, uSkyColor, n.y * 0.5 + 0.5);
    col = base * (hemi * 0.6 + uSunColor * mix(max(ndl, 0.0), clamp((ndl + 0.45) / 1.45, 0.0, 1.0), 0.35) + 0.10);
    col += base * uGlow * 0.12;
  }
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  col = mix(col, uFogColor, fog * 0.7);
  fragColor = vec4(col, alpha);
}
`;

export const P18_ARC_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aUV;
uniform mat4 uViewProj;
out vec4 vUV;
void main() {
  vUV = aUV;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;


export const P18_ARC_FS = /* glsl */ `#version 300 es
precision highp float;
in vec4 vUV;
out vec4 fragColor;
uniform float uTime;
void main() {
  float core = 1.0 - smoothstep(0.15, 1.0, abs(vUV.x));
  float ph = fract(vUV.y * 2.0 - uTime * 0.28);
  float pulse = smoothstep(0.60, 0.88, ph) * (1.0 - smoothstep(0.88, 1.0, ph));
  float ends = smoothstep(0.0, 0.10, vUV.y) * (1.0 - smoothstep(0.90, 1.0, vUV.y));
  vec3 kc = mix(vec3(0.12, 0.72, 0.62), vec3(0.30, 0.88, 0.94), vUV.y);
  float alpha = (0.16 + 0.20 * core + 0.16 * pulse) * ends * (0.35 + 0.65 * core) * (0.65 + 0.35 * clamp(vUV.z, 0.0, 1.0));
  fragColor = vec4(kc + vec3(0.12) * pulse, alpha);
}
`;

// ---------------------------------------------------------------- Phase 19: einheitliche Siedlungen und Zoom-LOD
export const P19_SETTLEMENT_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aPart;
layout(location=3) in vec4 aInst0;
layout(location=4) in vec4 aInst1;
layout(location=5) in vec4 aInst2;
uniform mat4 uViewProj;
uniform float uTime;
uniform vec3 uLod;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vLocal;
out vec3 vLocalNormal;
out float vPart;
out vec4 vColor;
out float vAlpha;
void main() {
  float part = aPart;
  float fine = 0.0;
  if (part > 31.5) { fine = 1.0; part -= 32.0; }
  float lod = aInst1.w;
  float fade = 1.0;
  if (lod > 0.5 && lod < 1.5) fade = uLod.x;
  else if (lod > 1.5 && lod < 2.5) fade = uLod.y;
  else if (lod > 2.5 && lod < 3.5) fade = mix(0.68, 1.0, uLod.x);
  else if (lod > 3.5) fade = uLod.y;
  if (fine > 0.5) fade *= uLod.y;
  float alpha = 1.0;
  vec3 local = aPos;
  vec3 origin = aInst0.xyz;
  float rot = aInst0.w;
  if (lod > 3.5) {
    float u = fract(aInst2.r + uTime * 0.16);
    float grow = 0.45 + u * 1.15;
    local *= grow;
    origin += vec3(u * 0.65 + sin(uTime * 0.8 + aInst2.g * 6.28) * 0.06 * u, u * 1.65, u * 0.25);
    alpha = sin(u * 3.14159265) * 0.34 * uLod.y;
  }
  vec3 lp = local * aInst1.xyz * fade;
  float c = cos(rot), s = sin(rot);
  vec3 wp = vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z) + origin;
  vec3 nn = aNormal / max(aInst1.xyz, vec3(1e-3));
  vNormal = normalize(vec3(c * nn.x + s * nn.z, nn.y, -s * nn.x + c * nn.z));
  vWorld = wp;
  vLocal = aPos * aInst1.xyz;
  vLocalNormal = aNormal;
  vPart = part;
  vColor = aInst2;
  vAlpha = alpha;
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

export const P19_SETTLEMENT_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vLocal;
in vec3 vLocalNormal;
in float vPart;
in vec4 vColor;
in float vAlpha;
out vec4 fragColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;
uniform float uCityGlow;
uniform vec3 uLod;
uniform int uOverlay;

float hash19(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  int part = int(vPart + 0.5);
  int meta = int(vColor.a + 0.5);
  int ep = meta - (meta / 4) * 4;
  int tier = meta / 4;
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity);
  if (part == 10) {
    vec3 sm = ep == 2 ? vec3(0.48, 0.47, 0.46) : vec3(0.83, 0.81, 0.77);
    sm *= 0.65 + 0.35 * (uSkyColor + uSunColor * 0.5);
    fragColor = vec4(mix(sm, uFogColor, fog * 0.85), vAlpha);
    return;
  }
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 wall = ep == 0 ? vec3(0.91, 0.85, 0.70) : ep == 1 ? vec3(0.85, 0.77, 0.61) : ep == 2 ? vec3(0.65, 0.43, 0.33) : vec3(0.77, 0.80, 0.81);
  if (tier == 0) wall = mix(wall, vec3(0.91, 0.82, 0.64), 0.65);
  vec3 base;
  if (part == 0) base = wall;
  else if (part == 1) base = vColor.rgb;
  else if (part == 2) base = ep == 0 ? vec3(0.96, 0.92, 0.80) : ep == 1 ? vec3(0.48, 0.39, 0.30) : ep == 2 ? vec3(0.79, 0.70, 0.56) : vec3(0.88, 0.90, 0.89);
  else if (part == 3) base = vec3(0.34, 0.23, 0.15);
  else if (part == 4) base = ep == 0 ? vec3(0.76, 0.70, 0.57) : ep == 1 ? vec3(0.57, 0.54, 0.47) : ep == 2 ? vec3(0.48, 0.43, 0.39) : vec3(0.59, 0.61, 0.61);
  else if (part == 5) base = ep == 3 ? vec3(0.25, 0.43, 0.54) : vec3(0.20, 0.25, 0.27);
  else if (part == 6) base = vec3(0.88, 0.67, 0.29);
  else if (part == 7) base = ep == 3 ? vec3(0.65, 0.65, 0.61) : vec3(0.72, 0.64, 0.49);
  else if (part == 8) base = vec3(0.25, 0.55, 0.62);
  else if (part == 9) base = vec3(0.30, 0.46, 0.23);
  else if (part == 11) base = vec3(0.72, 0.22, 0.17);
  else if (part == 12) base = ep == 3 ? vec3(0.37, 0.43, 0.48) : ep == 2 ? vec3(0.25, 0.27, 0.30) : vec3(0.40, 0.32, 0.27);
  else if (part == 13) base = ep == 3 ? vec3(0.38, 0.40, 0.42) : vec3(0.59, 0.52, 0.42);
  else if (part == 14) base = vec3(0.94, 0.89, 0.72);
  else base = wall;

  float detail = uLod.z;
  float closeD = uLod.y;
  vec3 emission = vec3(0.0);
  bool vertical = abs(vLocalNormal.y) < 0.45;
  float across = abs(vLocalNormal.x) > abs(vLocalNormal.z) ? vLocal.z : vLocal.x;

  if ((part == 0 || part == 5) && vertical && vLocal.y > 0.16) {
    vec2 cell = vec2(across / (ep == 3 ? 0.30 : 0.34), (vLocal.y - 0.16) / 0.43);
    vec2 f = fract(cell);
    vec2 id = floor(cell);
    float win = step(0.30, f.x) * step(f.x, 0.70) * step(0.28, f.y) * step(f.y, 0.76);
    if (part == 5 && ep == 3) win = step(0.10, f.x) * step(f.x, 0.90) * step(0.12, f.y) * step(f.y, 0.88);
    float rnd = hash19(id + floor(vWorld.xz * 0.35) + vec2(float(tier) * 3.1, 1.7));
    float visible = mix(0.30, 1.0, smoothstep(0.0, 0.65, detail));
    vec3 glass = ep == 3 ? mix(vec3(0.20, 0.36, 0.47), vec3(0.38, 0.57, 0.66), rnd) : vec3(0.22, 0.24, 0.24);
    base = mix(base, glass, win * visible * 0.88);
    float lit = step(tier >= 2 ? 0.48 : 0.70, rnd);
    float warm = (tier == 3 ? 0.30 : tier == 2 ? 0.18 : 0.08) + uCityGlow * 0.85;
    emission += vec3(1.0, 0.68, 0.32) * win * lit * warm * mix(0.45, 1.0, detail);
  }
  if (part == 14) emission += vec3(1.0, 0.72, 0.36) * (0.18 + uCityGlow * 0.8);
  if (part == 1 && closeD > 0.0) {
    float tile = sin((vLocal.x + vLocal.z * 0.35) * 30.0) * sin(vLocal.y * 38.0 + vLocal.z * 8.0);
    base *= 1.0 - closeD * 0.055 * (0.5 + 0.5 * tile);
  }
  if (part == 0 && ep == 1 && tier < 2 && vertical && closeD > 0.0) {
    float beam = 1.0 - step(0.07, abs(fract(across / 0.46) - 0.5) * 0.46);
    float horizontal = 1.0 - step(0.035, abs(vLocal.y - 0.48));
    base = mix(base, vec3(0.39, 0.27, 0.17), max(beam, horizontal) * 0.55 * closeD);
  }
  if ((part == 7 || part == 13) && closeD > 0.0) {
    vec2 p = vWorld.xz * 5.0;
    vec2 f = abs(fract(p + vec2(floor(p.y) * 0.5, 0.0)) - 0.5);
    base *= 1.0 - closeD * 0.10 * step(0.43, max(f.x, f.y));
  }

  float ndl = dot(n, uSunDir);
  float diff = max(ndl, 0.0);
  float wrap = clamp((ndl + 0.4) / 1.4, 0.0, 1.0);
  vec3 hemi = mix(uGroundColor, uSkyColor, n.y * 0.5 + 0.5);
  vec3 col = base * (hemi * 0.55 + uSunColor * mix(diff, wrap, 0.3) * 0.95 + 0.06);
  float ao = 1.0 - (0.10 + 0.20 * detail) * (1.0 - smoothstep(0.0, 0.65, vLocal.y)) * (vertical ? 1.0 : 0.25);
  col *= ao;
  vec3 V = normalize(uCamPos - vWorld);
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  col += vec3(1.0, 0.78, 0.50) * rim * (0.035 + 0.13 * closeD) * (0.45 + 0.55 * max(n.y + 0.5, 0.0));
  if (part == 5 || part == 8) col += uSunColor * pow(max(dot(n, normalize(V + uSunDir)), 0.0), 32.0) * 0.16;
  col += emission;
  if (uOverlay == 3) col = mix(col, vec3(dot(col, vec3(0.33))) * vec3(0.9, 0.95, 1.05), 0.45);
  col = mix(col, uFogColor, fog * 0.85);
  fragColor = vec4(col, 1.0);
}
`;
