import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { geoArea, geoBounds, geoCentroid, geoContains } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon } from 'geojson';
import { haversineDistanceKm } from '../src/shared/franceCities.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const WORLD_TOPO_CANDIDATES = [
  path.resolve(__dirname, '..', 'public', 'assets', 'world-110m-v1.topo.json'),
  path.resolve(__dirname, '..', 'dist', 'assets', 'world-110m-v1.topo.json'),
];

interface CountryEntry {
  id: string;
  feature: Feature<Geometry>;
  sampleInsidePoint: { lat: number; lng: number };
}

let loadedCountriesById: Map<string, CountryEntry> | null = null;

function findPointInsideFeature(feat: Feature<Geometry>): { lat: number; lng: number } {
  const centroid = geoCentroid(feat);
  if (
    Number.isFinite(centroid[0]) &&
    Number.isFinite(centroid[1]) &&
    geoContains(feat, centroid)
  ) {
    return {
      lat: Number(centroid[1].toFixed(3)),
      lng: Number(centroid[0].toFixed(3)),
    };
  }

  // If MultiPolygon (e.g., France, USA, Indonesia), check largest polygon first
  if (feat.geometry?.type === 'MultiPolygon') {
    const polys = (feat.geometry as MultiPolygon).coordinates;
    let bestPolyFeature: Feature<Polygon> | null = null;
    let bestArea = -1;
    for (const coords of polys) {
      const polyFeat: Feature<Polygon> = {
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: coords },
      };
      const a = geoArea(polyFeat);
      if (a > bestArea) {
        bestArea = a;
        bestPolyFeature = polyFeat;
      }
    }
    if (bestPolyFeature) {
      const polyCentroid = geoCentroid(bestPolyFeature);
      if (
        Number.isFinite(polyCentroid[0]) &&
        Number.isFinite(polyCentroid[1]) &&
        geoContains(feat, polyCentroid)
      ) {
        return {
          lat: Number(polyCentroid[1].toFixed(3)),
          lng: Number(polyCentroid[0].toFixed(3)),
        };
      }
      const [[minLng, minLat], [maxLng, maxLat]] = geoBounds(bestPolyFeature);
      for (let i = 1; i <= 7; i++) {
        for (let j = 1; j <= 7; j++) {
          const lng = minLng + ((maxLng - minLng) * i) / 8;
          const lat = minLat + ((maxLat - minLat) * j) / 8;
          if (geoContains(feat, [lng, lat])) {
            return {
              lat: Number(lat.toFixed(3)),
              lng: Number(lng.toFixed(3)),
            };
          }
        }
      }
    }
  }

  // General bounding-box grid fallback
  const [[minLng, minLat], [maxLng, maxLat]] = geoBounds(feat);
  if (Number.isFinite(minLng) && Number.isFinite(maxLng)) {
    for (let i = 1; i <= 9; i++) {
      for (let j = 1; j <= 9; j++) {
        const lng = minLng + ((maxLng - minLng) * i) / 10;
        const lat = minLat + ((maxLat - minLat) * j) / 10;
        if (geoContains(feat, [lng, lat])) {
          return {
            lat: Number(lat.toFixed(3)),
            lng: Number(lng.toFixed(3)),
          };
        }
      }
    }
  }

  return {
    lat: Number.isFinite(centroid[1]) ? Number(centroid[1].toFixed(3)) : 0,
    lng: Number.isFinite(centroid[0]) ? Number(centroid[0].toFixed(3)) : 0,
  };
}

function ensureLoaded(): Map<string, CountryEntry> {
  if (loadedCountriesById) return loadedCountriesById;

  const map = new Map<string, CountryEntry>();
  const filePath = WORLD_TOPO_CANDIDATES.find((p) => fs.existsSync(p));
  if (!filePath) {
    console.warn('[mapGeo] world-110m-v1.topo.json not found on disk');
    loadedCountriesById = map;
    return map;
  }

  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Topology<{
      countries: GeometryCollection;
    }>;
    const fc = feature(raw, raw.objects.countries) as FeatureCollection<Geometry>;
    for (const feat of fc.features) {
      if (feat.id === undefined || feat.id === null) continue;
      const id = String(feat.id).trim();
      if (!id) continue;
      const entry: CountryEntry = {
        id,
        feature: feat,
        sampleInsidePoint: findPointInsideFeature(feat),
      };
      map.set(id, entry);
      if (/^\d+$/.test(id) && id.length < 3) {
        map.set(id.padStart(3, '0'), entry);
      }
    }
  } catch (err) {
    console.error('[mapGeo] Failed to parse world-110m-v1.topo.json:', err);
  }

  loadedCountriesById = map;
  return map;
}

export function normalizeMapCountryId(countryId: string | undefined): string | null {
  if (typeof countryId !== 'string') return null;
  const trimmed = countryId.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed) && trimmed.length < 3) {
    return trimmed.padStart(3, '0');
  }
  return trimmed;
}

export function hasCountryGeometry(countryId: string | undefined): boolean {
  const norm = normalizeMapCountryId(countryId);
  if (!norm) return false;
  return ensureLoaded().has(norm);
}

export function isPointInsideCountry(
  countryId: string | undefined,
  lat: number,
  lng: number,
): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  const norm = normalizeMapCountryId(countryId);
  if (!norm) return false;
  const entry = ensureLoaded().get(norm);
  if (!entry) return false;
  return geoContains(entry.feature, [lng, lat]);
}

export function getCountryInsidePoint(
  countryId: string | undefined,
): { lat: number; lng: number } | null {
  const norm = normalizeMapCountryId(countryId);
  if (!norm) return null;
  const entry = ensureLoaded().get(norm);
  return entry ? { ...entry.sampleInsidePoint } : null;
}

export function getRandomWrongPinNearOrGlobal(
  countryId: string | undefined,
): { lat: number; lng: number } {
  const norm = normalizeMapCountryId(countryId);
  const map = ensureLoaded();
  const target = norm ? map.get(norm) : undefined;

  if (target) {
    // 65% chance: plausible near-miss around the target country (outside its borders!)
    const { lat: baseLat, lng: baseLng } = target.sampleInsidePoint;
    for (let attempt = 0; attempt < 10; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const distDeg = 6 + Math.random() * 18;
      const lat = Math.max(-72, Math.min(78, baseLat + Math.sin(angle) * distDeg));
      const lng = ((((baseLng + Math.cos(angle) * distDeg) + 180) % 360) + 360) % 360 - 180;
      if (!geoContains(target.feature, [lng, lat])) {
        return { lat: Number(lat.toFixed(3)), lng: Number(lng.toFixed(3)) };
      }
    }
  }

  // Fallback: another random country's inside point
  const entries = Array.from(map.values());
  if (entries.length > 0) {
    for (let i = 0; i < 6; i++) {
      const picked = entries[Math.floor(Math.random() * entries.length)];
      if (picked && picked.id !== norm) {
        return { ...picked.sampleInsidePoint };
      }
    }
  }
  return { lat: 0, lng: 0 };
}

const FRANCE_DEPARTS_CANDIDATES = [
  path.resolve(__dirname, '..', 'public', 'assets', 'france-departements.geo.json'),
  path.resolve(__dirname, '..', 'dist', 'assets', 'france-departements.geo.json'),
];

interface FranceDeptEntry {
  code: string;
  name: string;
  feature: Feature<Geometry>;
}

let loadedFranceDepts: FranceDeptEntry[] | null = null;

function ensureFranceLoaded(): FranceDeptEntry[] {
  if (loadedFranceDepts) return loadedFranceDepts;
  const filePath = FRANCE_DEPARTS_CANDIDATES.find((p) => fs.existsSync(p));
  if (!filePath) {
    loadedFranceDepts = [];
    return loadedFranceDepts;
  }
  try {
    const fc = JSON.parse(fs.readFileSync(filePath, 'utf8')) as FeatureCollection<Geometry>;
    const entries: FranceDeptEntry[] = [];
    for (const feat of Array.isArray(fc.features) ? fc.features : []) {
      const props = (feat.properties ?? {}) as Record<string, unknown>;
      const code = String(props['code'] ?? '').trim();
      const name = String(props['nom'] ?? '').trim();
      entries.push({ code, name, feature: feat });
    }
    loadedFranceDepts = entries;
  } catch (err) {
    console.error('[mapGeo] Failed to parse france-departements.geo.json:', err);
    loadedFranceDepts = [];
  }
  return loadedFranceDepts;
}

export function getFranceDepartmentAtPoint(
  lat: number,
  lng: number,
): { code: string; name: string } | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const entries = ensureFranceLoaded();
  const hit = entries.find((entry) => geoContains(entry.feature, [lng, lat]));
  return hit ? { code: hit.code, name: hit.name } : null;
}

export function isPointInsideFrance(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  const entries = ensureFranceLoaded();
  if (entries.length === 0) return lat >= 41.2 && lat <= 51.2 && lng >= -5.3 && lng <= 9.7;
  return entries.some((entry) => geoContains(entry.feature, [lng, lat]));
}

export interface FrancePinEvaluation {
  isCorrect: boolean;
  inRadius: boolean;
  deptMatched: boolean;
  tier: 'both' | 'radius' | 'dept' | 'none';
  distanceKm: number;
  landedDeptCode: string | null;
  landedDeptName: string | null;
}

export function evaluateFranceCityPin(
  targetLat: number | undefined,
  targetLng: number | undefined,
  toleranceKm: number,
  pinLat: number,
  pinLng: number,
  targetDeptCode?: string,
): FrancePinEvaluation {
  if (
    typeof targetLat !== 'number' ||
    typeof targetLng !== 'number' ||
    !Number.isFinite(targetLat) ||
    !Number.isFinite(targetLng) ||
    !Number.isFinite(pinLat) ||
    !Number.isFinite(pinLng)
  ) {
    return {
      isCorrect: false,
      inRadius: false,
      deptMatched: false,
      tier: 'none',
      distanceKm: 9999,
      landedDeptCode: null,
      landedDeptName: null,
    };
  }
  const distanceKm = haversineDistanceKm(targetLat, targetLng, pinLat, pinLng);
  const inRadius = distanceKm <= toleranceKm;
  const landedDept = getFranceDepartmentAtPoint(pinLat, pinLng);
  const normalizedTargetDept = (targetDeptCode ?? '').trim().toUpperCase();
  const normalizedLandedDept = (landedDept?.code ?? '').trim().toUpperCase();
  const deptMatched =
    normalizedTargetDept.length > 0
      ? normalizedLandedDept === normalizedTargetDept
      : (() => {
          const fallbackTarget = getFranceDepartmentAtPoint(targetLat, targetLng);
          return Boolean(
            fallbackTarget &&
              normalizedLandedDept &&
              fallbackTarget.code.trim().toUpperCase() === normalizedLandedDept,
          );
        })();
  const tier: FrancePinEvaluation['tier'] =
    inRadius && deptMatched
      ? 'both'
      : inRadius
        ? 'radius'
        : deptMatched
          ? 'dept'
          : 'none';
  return {
    isCorrect: tier === 'both',
    inRadius,
    deptMatched,
    tier,
    distanceKm: Math.round(distanceKm * 10) / 10,
    landedDeptCode: landedDept?.code ?? null,
    landedDeptName: landedDept?.name ?? null,
  };
}

function offsetLatLngKm(
  lat: number,
  lng: number,
  distKm: number,
  bearingRad: number,
): { lat: number; lng: number } {
  const latDeg = (distKm * Math.cos(bearingRad)) / 111.32;
  const lngScale = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const lngDeg = (distKm * Math.sin(bearingRad)) / (111.32 * lngScale);
  return {
    lat: Number((lat + latDeg).toFixed(3)),
    lng: Number((lng + lngDeg).toFixed(3)),
  };
}

export function getRandomBotPinInFranceRadius(
  targetLat: number,
  targetLng: number,
  toleranceKm: number,
): { lat: number; lng: number } {
  for (let i = 0; i < 12; i++) {
    const dist = Math.sqrt(Math.random()) * Math.max(4, toleranceKm * 0.82);
    const angle = Math.random() * Math.PI * 2;
    const candidate = offsetLatLngKm(targetLat, targetLng, dist, angle);
    if (
      isPointInsideFrance(candidate.lat, candidate.lng) &&
      haversineDistanceKm(targetLat, targetLng, candidate.lat, candidate.lng) <= toleranceKm
    ) {
      return candidate;
    }
  }
  return { lat: Number(targetLat.toFixed(3)), lng: Number(targetLng.toFixed(3)) };
}

export function getRandomWrongBotPinInFrance(
  targetLat: number,
  targetLng: number,
  toleranceKm: number,
): { lat: number; lng: number } {
  for (let i = 0; i < 18; i++) {
    const dist = toleranceKm + 25 + Math.random() * 240;
    const angle = Math.random() * Math.PI * 2;
    const candidate = offsetLatLngKm(targetLat, targetLng, dist, angle);
    if (isPointInsideFrance(candidate.lat, candidate.lng)) {
      return candidate;
    }
  }
  // Fallback near central France
  const fallback = { lat: 46.603, lng: 2.439 };
  if (haversineDistanceKm(targetLat, targetLng, fallback.lat, fallback.lng) > toleranceKm) {
    return fallback;
  }
  return { lat: 44.838, lng: -0.579 };
}
