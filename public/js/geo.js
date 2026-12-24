// Delade geouträkningar för server och klient. Inga DOM-beroenden.

const EARTH_RADIUS_M = 6371000;
const toRad = (deg) => (deg * Math.PI) / 180;
const toDeg = (rad) => (rad * 180) / Math.PI;

export function haversineMeters(lat1, lon1, lat2, lon2) {
  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const Δφ = toRad(lat2 - lat1);
  const Δλ = toRad(lon2 - lon1);
  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

/**
 * Initial bäring från punkt 1 till punkt 2, i grader 0–360 (0 = norr).
 */
export function bearingDegrees(lat1, lon1, lat2, lon2) {
  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const Δλ = toRad(lon2 - lon1);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  const θ = Math.atan2(y, x);
  return (toDeg(θ) + 360) % 360;
}

export function angularDifference(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

const COMPASS_SV = ['norr', 'nordost', 'öst', 'sydost', 'söder', 'sydväst', 'väst', 'nordväst'];

export function compassLabel(deg) {
  if (!Number.isFinite(deg)) return '';
  const normalized = ((deg % 360) + 360) % 360;
  return COMPASS_SV[Math.round(normalized / 45) % 8];
}

/**
 * Kort avståndssträng på svenska: "80 m", "1,2 km", "14 km".
 */
export function formatDistanceMeters(meters) {
  if (!Number.isFinite(meters) || meters < 0) return '';
  if (meters < 10) return 'under 10 m';
  if (meters < 1000) {
    const rounded = Math.max(10, Math.round(meters / 10) * 10);
    return `${rounded} m`;
  }
  const km = meters / 1000;
  const digits = km < 10 ? 1 : 0;
  return `${new Intl.NumberFormat('sv-SE', { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(km)} km`;
}
