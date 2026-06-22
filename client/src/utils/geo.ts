/**
 * Georeferencing utilities for Vietnam VN-2000 coordinate system
 */

export interface ProjectedCoords {
  easting: number;
  northing: number;
}

/**
 * Transforms WGS84 coordinates to VN-2000 geodetic coordinates using the Bursa-Wolf 7-parameter model
 */
export function wgs84ToVN2000Geodetic(lat: number, lon: number, height: number = 0): { lat: number; lon: number } {
  const a = 6378137.0;
  const f = 1 / 298.257223563;
  const b = a * (1 - f);
  const e2 = (a * a - b * b) / (a * a);
  const ep2 = (a * a - b * b) / (b * b);

  const phi = (lat * Math.PI) / 180;
  const lambda = (lon * Math.PI) / 180;

  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) * Math.sin(phi));
  const X = (N + height) * Math.cos(phi) * Math.cos(lambda);
  const Y = (N + height) * Math.cos(phi) * Math.sin(lambda);
  const Z = (N * (1 - e2) + height) * Math.sin(phi);

  // Bursa-Wolf 7 parameters from WGS84 to VN-2000 
  // (Inverted from standard towgs84 parameters which are VN-2000 -> WGS84)
  const dx = 191.90441429;
  const dy = 39.30318279;
  const dz = 111.45032835;
  const wx = (-0.00928836 * Math.PI) / (180 * 3600); // to radians
  const wy = (0.01975479 * Math.PI) / (180 * 3600);
  const wz = (-0.00427372 * Math.PI) / (180 * 3600);
  const scale = -0.252906278e-6;

  // Apply transformation
  const X_vn = X + dx + scale * X - wz * Y + wy * Z;
  const Y_vn = Y + dy + scale * Y + wz * X - wx * Z;
  const Z_vn = Z + dz + scale * Z - wy * X + wx * Y;

  // Convert back to geodetic
  const p = Math.sqrt(X_vn * X_vn + Y_vn * Y_vn);
  const theta = Math.atan2(Z_vn * a, p * b);
  const lat_vn =
    Math.atan2(
      Z_vn + ep2 * b * Math.pow(Math.sin(theta), 3),
      p - e2 * a * Math.pow(Math.cos(theta), 3)
    ) *
    (180 / Math.PI);
  const lon_vn = Math.atan2(Y_vn, X_vn) * (180 / Math.PI);

  return { lat: lat_vn, lon: lon_vn };
}

/**
 * Projects WGS84 Latitude and Longitude to VN-2000 (Transverse Mercator)
 */
export function projectVN2000(lat: number, lon: number, centralMeridianDeg: number, scaleFactor: number): ProjectedCoords {
  // 1. Transform WGS84 to VN-2000 ellipsoid geodetic
  const vn2000Geodetic = wgs84ToVN2000Geodetic(lat, lon);

  // 2. Project using Transverse Mercator
  const lambda0 = (centralMeridianDeg * Math.PI) / 180;

  const a = 6378137.0; // WGS84 / VN-2000 semi-major axis
  const f = 1 / 298.257223563; // Flattening
  const b = a * (1 - f);
  const e2 = (a * a - b * b) / (a * a);
  const ep2 = (a * a - b * b) / (b * b);
  const k0 = scaleFactor;

  const phi = (vn2000Geodetic.lat * Math.PI) / 180;
  const lambda = (vn2000Geodetic.lon * Math.PI) / 180;

  const nu = a / Math.sqrt(1 - e2 * Math.sin(phi) * Math.sin(phi));
  const A = (lambda - lambda0) * Math.cos(phi);

  const n = (a - b) / (a + b);
  const alpha = ((a + b) / 2) * (1 + (1 / 4) * n * n + (1 / 16) * n * n * n * n);
  const beta = (3 / 2) * n - (9 / 16) * n * n * n;
  const gamma = (15 / 16) * n * n - (15 / 32) * n * n * n;
  const delta = (35 / 48) * n * n * n;

  const s = alpha * (phi - beta * Math.sin(2 * phi) + gamma * Math.sin(4 * phi) - delta * Math.sin(6 * phi));

  const T = Math.tan(phi) * Math.tan(phi);
  const C = ep2 * Math.cos(phi) * Math.cos(phi);

  const x =
    k0 *
      nu *
      (A +
        ((1 - T + C) * A * A * A) / 6 +
        ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * A * A * A * A * A) / 120) +
    500000.0; // False Easting

  const y =
    k0 *
    (s +
      nu *
        Math.tan(phi) *
        ((A * A) / 2 +
          ((5 - T + 9 * C + 4 * C * C) * A * A * A * A) / 24 +
          ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * A * A * A * A * A * A) / 720));

  return { easting: x, northing: y };
}

/**
 * Automatically searches for the central meridian and scale factor in VN-2000
 * that makes the projection of the project center closest to the model's local origin.
 */
export function findBestProjection(
  lat: number,
  lon: number,
  localEasting: number,
  localNorthing: number
): { meridian: number; scale: number; easting: number; northing: number } {
  // Common VN-2000 central meridians in Vietnam
  const meridians = [
    102.0, 102.5, 103.0, 103.5, 104.0, 104.5, 104.75, 105.0, 105.5, 106.0,
    106.5, 107.0, 107.5, 107.75, 108.0, 108.25, 108.5, 109.0, 109.5, 110.0, 111.0
  ];
  const scales = [0.9999, 0.9996];

  let bestM = 108.25;
  let bestS = 0.9999;
  let bestCoords = { easting: 0, northing: 0 };
  let minDiff = Infinity;

  for (const m of meridians) {
    for (const s of scales) {
      const res = projectVN2000(lat, lon, m, s);
      const dx = res.easting - localEasting;
      const dy = res.northing - localNorthing;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < minDiff) {
        minDiff = dist;
        bestM = m;
        bestS = s;
        bestCoords = res;
      }
    }
  }

  // Fallback to UTM Zone 48N or 49N if no good match is found
  if (minDiff > 200000) {
    const utmZone = Math.floor((lon + 180) / 6) + 1;
    const utmMeridian = (utmZone - 1) * 6 - 180 + 3;
    const utmScale = 0.9996;
    const res = projectVN2000(lat, lon, utmMeridian, utmScale);
    return { meridian: utmMeridian, scale: utmScale, ...res };
  }

  return { meridian: bestM, scale: bestS, ...bestCoords };
}

/**
 * Slippy map tile calculations
 */
export function lon2tile(lon: number, zoom: number): number {
  return Math.floor(((lon + 180) / 360) * Math.pow(2, zoom));
}

export function lat2tile(lat: number, zoom: number): number {
  return Math.floor(
    ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) *
      Math.pow(2, zoom)
  );
}

export function getTileSizeMeters(lat: number, zoom: number): number {
  const equatorialCircumference = 40075016.686;
  return (equatorialCircumference * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
}
