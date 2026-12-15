import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { geoArea, geoBounds, geoCentroid, geoContains } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon } from 'geojson';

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
