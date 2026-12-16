import { Check, Compass, LocateFixed, MapPin, Minus, Plus, Route, Send, ZoomIn } from 'lucide-react';
import { geoBounds, geoContains, geoGraticule10, geoNaturalEarth1, geoPath } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon, Position } from 'geojson';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { getFrenchCountryName } from '../shared/countryNamesFr.ts';
import type { MapPinCoords, PlayerRoundResult, RoomPhase } from '../shared/types.ts';
import { isLowPowerDevice } from '../utils/perfMode.ts';

interface CountryShape {
  id: string;
  rawName: string;
  d: string;
  feature: Feature<Geometry>;
  svgBounds: [[number, number], [number, number]];
}

interface WorldAtlasData {
  spherePath: string;
  sphereBounds: [[number, number], [number, number]];
  graticulePath: string;
  countries: CountryShape[];
  byId: Map<string, CountryShape>;
  project: (lngLat: [number, number]) => [number, number] | null;
  invert: (xy: [number, number]) => [number, number] | null;
  getSphereXSpan: (y: number) => [number, number] | null;
}

const MAP_W = 960;
const MAP_H = 500;
const MIN_ZOOM = 1;
const MAX_ZOOM = 16;

let cachedAtlasPromise: Promise<WorldAtlasData> | null = null;
let cachedAtlasSync: WorldAtlasData | null = null;

function normalizeGeoId(raw: string | number | undefined | null): string {
  if (raw === undefined || raw === null) return '';
  const s = String(raw).trim();
  if (/^\d+$/.test(s) && s.length < 3) return s.padStart(3, '0');
  return s;
}

function loadWorldAtlas(): Promise<WorldAtlasData> {
  if (cachedAtlasSync) return Promise.resolve(cachedAtlasSync);
  if (cachedAtlasPromise) return cachedAtlasPromise;

  cachedAtlasPromise = fetch('/assets/world-110m-v1.topo.json')
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<Topology<{ countries: GeometryCollection }>>;
    })
    .then((topo) => {
      const fc = feature(topo, topo.objects.countries) as FeatureCollection<Geometry>;
      const projection = geoNaturalEarth1().fitExtent(
        [
          [14, 14],
          [MAP_W - 14, MAP_H - 14],
        ],
        fc,
      );
      const pathGen = geoPath(projection);
      const sphereObj = { type: 'Sphere' as const };
      const spherePath = pathGen(sphereObj) || '';
      const rawSphereBounds = pathGen.bounds(sphereObj);
      const sphereBounds: [[number, number], [number, number]] = [
        [
          Number.isFinite(rawSphereBounds[0][0]) ? rawSphereBounds[0][0] : 14,
          Number.isFinite(rawSphereBounds[0][1]) ? rawSphereBounds[0][1] : 14,
        ],
        [
          Number.isFinite(rawSphereBounds[1][0]) ? rawSphereBounds[1][0] : MAP_W - 14,
          Number.isFinite(rawSphereBounds[1][1]) ? rawSphereBounds[1][1] : MAP_H - 14,
        ],
      ];
      const sphereCx = (sphereBounds[0][0] + sphereBounds[1][0]) / 2;
      const graticulePath = pathGen(geoGraticule10()) || '';

      const countries: CountryShape[] = [];
      const byId = new Map<string, CountryShape>();

      for (const feat of fc.features) {
        const d = pathGen(feat);
        if (!d) continue;
        const id = normalizeGeoId(feat.id);
        const props = feat.properties as { name?: unknown } | null | undefined;
        const rawName = typeof props?.name === 'string' ? props.name.trim() : '';
        const svgBounds = pathGen.bounds(feat);
        const shape: CountryShape = { id, rawName, d, feature: feat, svgBounds };
        countries.push(shape);
        if (id) {
          byId.set(id, shape);
        }
      }

      const atlas: WorldAtlasData = {
        spherePath,
        sphereBounds,
        graticulePath,
        countries,
        byId,
        project: (lngLat) => {
          const res = projection(lngLat);
          return res ? [res[0], res[1]] : null;
        },
        invert: (xy) => {
          if (!projection.invert) return null;
          const res = projection.invert(xy);
          return res ? [res[0], res[1]] : null;
        },
        getSphereXSpan: (y) => {
          if (!projection.invert) return null;
          if (y < sphereBounds[0][1] || y > sphereBounds[1][1]) return null;
          const centerLL = projection.invert([sphereCx, y]);
          if (!centerLL || !Number.isFinite(centerLL[1])) return null;
          const lat = Math.max(-89.9, Math.min(89.9, centerLL[1]));
          const left = projection([-180, lat]);
          const right = projection([180, lat]);
          if (!left || !right) return null;
          return left[0] <= right[0] ? [left[0], right[0]] : [right[0], left[0]];
        },
      };
      cachedAtlasSync = atlas;
      return atlas;
    })
    .catch((err) => {
      cachedAtlasPromise = null;
      throw err;
    });

  return cachedAtlasPromise;
}

interface ViewTransform {
  k: number;
  tx: number;
  ty: number;
}

function clampTransform(k: number, tx: number, ty: number): ViewTransform {
  const clampedK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, k));
  if (clampedK <= 1.001) {
    return { k: 1, tx: 0, ty: 0 };
  }
  const padX = 36;
  const padY = 24;
  const minTx = MAP_W * (1 - clampedK) - padX;
  const maxTx = padX;
  const minTy = MAP_H * (1 - clampedK) - padY;
  const maxTy = padY;
  return {
    k: clampedK,
    tx: Math.max(minTx, Math.min(maxTx, tx)),
    ty: Math.max(minTy, Math.min(maxTy, ty)),
  };
}

function computeTargetCountryTransform(
  atlas: WorldAtlasData,
  countryId: string | undefined,
): ViewTransform {
  const norm = normalizeGeoId(countryId);
  if (!norm) return { k: 1, tx: 0, ty: 0 };
  const shape = atlas.byId.get(norm);
  if (!shape) return { k: 1, tx: 0, ty: 0 };

  const [[x0, y0], [x1, y1]] = shape.svgBounds;
  if (
    !Number.isFinite(x0) ||
    !Number.isFinite(y0) ||
    !Number.isFinite(x1) ||
    !Number.isFinite(y1)
  ) {
    const [[lng0, lat0], [lng1, lat1]] = geoBounds(shape.feature);
    const p = atlas.project([(lng0 + lng1) / 2, (lat0 + lat1) / 2]);
    if (!p) return { k: 1, tx: 0, ty: 0 };
    return clampTransform(2.5, MAP_W / 2 - p[0] * 2.5, MAP_H / 2 - p[1] * 2.5);
  }

  const bw = Math.max(8, x1 - x0);
  const bh = Math.max(8, y1 - y0);
  // If country wraps across antimeridian (e.g. Fiji / Russia), path bounds span nearly the full width
  if (bw > MAP_W * 0.72) {
    return { k: 1, tx: 0, ty: 0 };
  }
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const desiredScale = Math.min((MAP_W * 0.44) / bw, (MAP_H * 0.48) / bh);
  const k = Math.max(1.45, Math.min(8.5, desiredScale));
  return clampTransform(k, MAP_W / 2 - cx * k, MAP_H / 2 - cy * k);
}

function computeRevealTrajectoryTransform(
  atlas: WorldAtlasData,
  countryId: string | undefined,
  pin: MapPinCoords | null,
  isCorrect: boolean,
  arc?: MapArcGeometry | null,
): ViewTransform {
  if (isCorrect || !pin) {
    return computeTargetCountryTransform(atlas, countryId);
  }
  const norm = normalizeGeoId(countryId);
  const shape = norm ? atlas.byId.get(norm) : undefined;
  const pinSvg = atlas.project([pin.lng, pin.lat]);
  if (!shape || !pinSvg) {
    return computeTargetCountryTransform(atlas, countryId);
  }

  const [[x0, y0], [x1, y1]] = shape.svgBounds;
  if (
    !Number.isFinite(x0) ||
    !Number.isFinite(y0) ||
    !Number.isFinite(x1) ||
    !Number.isFinite(y1)
  ) {
    return { k: 1, tx: 0, ty: 0 };
  }

  // For antimeridian-crossing countries (e.g. Russia, Fiji), frame the actual arc when compact
  const wrapsGlobe = x1 - x0 > MAP_W * 0.72;
  if (wrapsGlobe && !arc) {
    return { k: 1, tx: 0, ty: 0 };
  }

  let ux0 = wrapsGlobe ? Math.min(pinSvg[0], arc!.to[0]) : Math.min(x0, pinSvg[0]);
  let ux1 = wrapsGlobe ? Math.max(pinSvg[0], arc!.to[0]) : Math.max(x1, pinSvg[0]);
  let uy0 = wrapsGlobe ? Math.min(pinSvg[1], arc!.to[1]) : Math.min(y0, pinSvg[1]);
  let uy1 = wrapsGlobe ? Math.max(pinSvg[1], arc!.to[1]) : Math.max(y1, pinSvg[1]);

  if (arc) {
    ux0 = Math.min(ux0, arc.apex[0] - 18, arc.to[0]);
    ux1 = Math.max(ux1, arc.apex[0] + 18, arc.to[0]);
    uy0 = Math.min(uy0, arc.apex[1] - 20, arc.to[1]);
    uy1 = Math.max(uy1, arc.apex[1] + 12, arc.to[1]);
  }

  const bw = Math.max(28, ux1 - ux0);
  const bh = Math.max(28, uy1 - uy0);

  if (bw > MAP_W * 0.74 || bh > MAP_H * 0.76) {
    return { k: 1, tx: 0, ty: 0 };
  }

  const cx = (ux0 + ux1) / 2;
  const cy = (uy0 + uy1) / 2 - 4;
  const desiredScale = Math.min((MAP_W * 0.64) / bw, (MAP_H * 0.58) / bh);
  if (desiredScale < 1.15) {
    return { k: 1, tx: 0, ty: 0 };
  }
  const k = Math.min(6.5, desiredScale);
  return clampTransform(k, MAP_W / 2 - cx * k, MAP_H / 2 - cy * k);
}

const EARTH_RADIUS_KM = 6371;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

type Vec3 = [number, number, number];

function lngLatToVec3(lng: number, lat: number): Vec3 {
  const lambda = lng * DEG_TO_RAD;
  const phi = lat * DEG_TO_RAD;
  const cosPhi = Math.cos(phi);
  return [cosPhi * Math.cos(lambda), cosPhi * Math.sin(lambda), Math.sin(phi)];
}

function vec3ToLngLat(v: Vec3): [number, number] {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  const x = v[0] / len;
  const y = v[1] / len;
  const z = Math.max(-1, Math.min(1, v[2] / len));
  return [Math.atan2(y, x) * RAD_TO_DEG, Math.asin(z) * RAD_TO_DEG];
}

function closestPointOnFeature(
  feat: Feature<Geometry>,
  pinLngLat: [number, number],
): { nearestLngLat: [number, number]; distanceKm: number } | null {
  const geom = feat.geometry;
  if (!geom) return null;

  const ringsList: Position[][] = [];
  if (geom.type === 'Polygon') {
    for (const ring of (geom as Polygon).coordinates) {
      ringsList.push(ring);
    }
  } else if (geom.type === 'MultiPolygon') {
    for (const poly of (geom as MultiPolygon).coordinates) {
      for (const ring of poly) {
        ringsList.push(ring);
      }
    }
  } else {
    return null;
  }

  const p = lngLatToVec3(pinLngLat[0], pinLngLat[1]);
  let bestDot = -2;
  let bestVec: Vec3 | null = null;

  const considerVec = (v: Vec3) => {
    const d = p[0] * v[0] + p[1] * v[1] + p[2] * v[2];
    if (d > bestDot) {
      bestDot = d;
      bestVec = v;
    }
  };

  for (const ring of ringsList) {
    const nPts = ring.length;
    if (nPts === 0) continue;
    for (let i = 0; i < nPts; i++) {
      const aCoord = ring[i];
      const bCoord = ring[(i + 1) % nPts];
      const a = lngLatToVec3(aCoord[0], aCoord[1]);
      const b = lngLatToVec3(bCoord[0], bCoord[1]);

      const nx = a[1] * b[2] - a[2] * b[1];
      const ny = a[2] * b[0] - a[0] * b[2];
      const nz = a[0] * b[1] - a[1] * b[0];
      const nLen = Math.hypot(nx, ny, nz);

      if (nLen < 1e-10) {
        considerVec(a);
        continue;
      }

      const invN = 1 / nLen;
      const nhx = nx * invN;
      const nhy = ny * invN;
      const nhz = nz * invN;

      const pDotN = p[0] * nhx + p[1] * nhy + p[2] * nhz;
      const qx = p[0] - pDotN * nhx;
      const qy = p[1] - pDotN * nhy;
      const qz = p[2] - pDotN * nhz;
      const qLen = Math.hypot(qx, qy, qz);

      if (qLen > 1e-10) {
        const invQ = 1 / qLen;
        const qux = qx * invQ;
        const quy = qy * invQ;
        const quz = qz * invQ;

        // Check if projected point q lies on minor arc a -> b
        const axqX = a[1] * quz - a[2] * quy;
        const axqY = a[2] * qux - a[0] * quz;
        const axqZ = a[0] * quy - a[1] * qux;
        const c1 = axqX * nhx + axqY * nhy + axqZ * nhz;

        const qxbX = quy * b[2] - quz * b[1];
        const qxbY = quz * b[0] - qux * b[2];
        const qxbZ = qux * b[1] - quy * b[0];
        const c2 = qxbX * nhx + qxbY * nhy + qxbZ * nhz;

        if (c1 >= 0 && c2 >= 0) {
          considerVec([qux, quy, quz]);
          continue;
        }
      }

      considerVec(a);
      considerVec(b);
    }
  }

  if (!bestVec) return null;
  const clampedDot = Math.max(-1, Math.min(1, bestDot));
  return {
    nearestLngLat: vec3ToLngLat(bestVec),
    distanceKm: Math.acos(clampedDot) * EARTH_RADIUS_KM,
  };
}

/**
 * For antimeridian-crossing countries (e.g. Russia, Fiji), picks the visually closest
 * point on the projected 2D border so the drawn curve stays on the same side of the map
 * when a pin sits right next to an edge polygon, while skipping ±180° jump segments.
 */
function closestProjectedPointOnFeature(
  feat: Feature<Geometry>,
  pinSvg: [number, number],
  project: (lngLat: [number, number]) => [number, number] | null,
): { svg: [number, number]; lngLat: [number, number] } | null {
  const geom = feat.geometry;
  if (!geom) return null;
  const ringsList: Position[][] = [];
  if (geom.type === 'Polygon') {
    for (const ring of (geom as Polygon).coordinates) ringsList.push(ring);
  } else if (geom.type === 'MultiPolygon') {
    for (const poly of (geom as MultiPolygon).coordinates) {
      for (const ring of poly) ringsList.push(ring);
    }
  } else {
    return null;
  }

  const [px, py] = pinSvg;
  let bestDistSq = Infinity;
  let bestSvg: [number, number] | null = null;
  let bestLngLat: [number, number] | null = null;

  for (const ring of ringsList) {
    const nPts = ring.length;
    if (nPts === 0) continue;
    for (let i = 0; i < nPts; i++) {
      const aLL = ring[i];
      const bLL = ring[(i + 1) % nPts];
      const a = project([aLL[0], aLL[1]]);
      const b = project([bLL[0], bLL[1]]);
      if (!a || !b) continue;
      // Skip segments that leap across the ±180° seam
      if (Math.abs(a[0] - b[0]) > MAP_W * 0.45) {
        const dA = (px - a[0]) ** 2 + (py - a[1]) ** 2;
        if (dA < bestDistSq) {
          bestDistSq = dA;
          bestSvg = a;
          bestLngLat = [aLL[0], aLL[1]];
        }
        continue;
      }
      const abx = b[0] - a[0];
      const aby = b[1] - a[1];
      const lenSq = abx * abx + aby * aby;
      const t = lenSq > 1e-8 ? Math.max(0, Math.min(1, ((px - a[0]) * abx + (py - a[1]) * aby) / lenSq)) : 0;
      const qx = a[0] + abx * t;
      const qy = a[1] + aby * t;
      const dSq = (px - qx) ** 2 + (py - qy) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestSvg = [qx, qy];
        bestLngLat = [aLL[0] + (bLL[0] - aLL[0]) * t, aLL[1] + (bLL[1] - aLL[1]) * t];
      }
    }
  }

  return bestSvg && bestLngLat ? { svg: bestSvg, lngLat: bestLngLat } : null;
}

interface ArcSample {
  t: number;
  s: number;
  x: number;
  y: number;
}

interface MapArcGeometry {
  from: [number, number];
  to: [number, number];
  ctrl: [number, number];
  pathD: string;
  shadowPathD: string;
  apex: [number, number];
  outwardNormal: [number, number];
  startAngleDeg: number;
  endAngleDeg: number;
  chordDist: number;
  length: number;
  samples: ArcSample[];
  milestones: Array<{ p: number; x: number; y: number }>;
}

function evalQuad(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  t: number,
): [number, number] {
  const mt = 1 - t;
  return [
    mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
    mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1],
  ];
}

function fmtSvg(n: number): string {
  return n.toFixed(1);
}

function isPointInsidePaddedSphere(
  atlas: WorldAtlasData,
  x: number,
  y: number,
  padX: number,
  padY: number,
): boolean {
  const [[, minY], [, maxY]] = atlas.sphereBounds;
  if (y < minY + padY || y > maxY - padY) return false;
  const span = atlas.getSphereXSpan(y);
  if (!span) return false;
  return x >= span[0] + padX && x <= span[1] - padX;
}

function maxSafeArchLift(
  atlas: WorldAtlasData,
  from: [number, number],
  to: [number, number],
  normal: [number, number],
  desiredLift: number,
  padX: number,
  padY: number,
): number {
  const mx = (from[0] + to[0]) / 2;
  const my = (from[1] + to[1]) / 2;

  const fits = (lift: number): boolean => {
    const ctrl: [number, number] = [mx + normal[0] * lift * 2, my + normal[1] * lift * 2];
    for (let i = 1; i <= 7; i++) {
      const t = i / 8;
      // Relax padding smoothly near endpoints if a pin sits right along the map border
      const edgeWeight = Math.min(1, Math.min(t, 1 - t) * 4);
      const pt = evalQuad(from, ctrl, to, t);
      if (!isPointInsidePaddedSphere(atlas, pt[0], pt[1], padX * edgeWeight, padY * edgeWeight)) {
        return false;
      }
    }
    return true;
  };

  if (fits(desiredLift)) return desiredLift;
  let lo = 0;
  let hi = desiredLift;
  for (let iter = 0; iter < 8; iter++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

function sampleArcAtFraction(
  arc: MapArcGeometry,
  fraction: number,
): { x: number; y: number; angleDeg: number } {
  const f = Math.max(0, Math.min(1, fraction));
  const targetS = f * arc.length;
  const { samples, from, ctrl, to } = arc;

  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].s <= targetS) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const seg = b.s - a.s;
  const alpha = seg > 1e-6 ? (targetS - a.s) / seg : 0;
  const t = a.t + (b.t - a.t) * alpha;
  const [x, y] = evalQuad(from, ctrl, to, t);
  const dxdt = 2 * (1 - t) * (ctrl[0] - from[0]) + 2 * t * (to[0] - ctrl[0]);
  const dydt = 2 * (1 - t) * (ctrl[1] - from[1]) + 2 * t * (to[1] - ctrl[1]);
  const angleDeg =
    Math.hypot(dxdt, dydt) > 1e-6
      ? Math.atan2(dydt, dxdt) * RAD_TO_DEG
      : arc.endAngleDeg;
  return { x, y, angleDeg };
}

/**
 * Builds a single continuous quadratic Bézier trajectory strictly inside the flat
 * projected NaturalEarth1 map (never wrapping across the ±180° antimeridian),
 * paired with a subtle flattened ground shadow for a lifted paper-atlas feel.
 */
function buildInMapTrajectory(
  atlas: WorldAtlasData,
  from: [number, number],
  to: [number, number],
): MapArcGeometry | null {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const chordDist = Math.hypot(dx, dy);
  if (!Number.isFinite(chordDist) || chordDist < 1.5) return null;

  const invD = 1 / chordDist;
  // Two unit normals perpendicular to the chord
  const nA: [number, number] = [dy * invD, -dx * invD];
  const nB: [number, number] = [-dy * invD, dx * invD];

  const mx = (from[0] + to[0]) / 2;
  const my = (from[1] + to[1]) / 2;
  const centerX = (atlas.sphereBounds[0][0] + atlas.sphereBounds[1][0]) / 2;
  const isNearlyVertical = Math.abs(dx) < Math.abs(dy) * 0.45;

  // Prefer arching upward on horizontal routes, or inward toward the map center on vertical routes
  let primary: [number, number];
  let secondary: [number, number];
  if (isNearlyVertical) {
    const inwardSign = mx <= centerX ? 1 : -1;
    if (nA[0] * inwardSign >= nB[0] * inwardSign) {
      primary = nA;
      secondary = nB;
    } else {
      primary = nB;
      secondary = nA;
    }
  } else if (nA[1] <= nB[1]) {
    primary = nA;
    secondary = nB;
  } else {
    primary = nB;
    secondary = nA;
  }

  const desiredLift =
    chordDist < 22
      ? Math.min(9, chordDist * 0.4)
      : Math.max(11, Math.min(94, chordDist * 0.195));

  const padX = Math.min(20, 6 + chordDist * 0.05);
  const padY = Math.min(20, 6 + chordDist * 0.05);

  const primaryLift = maxSafeArchLift(atlas, from, to, primary, desiredLift, padX, padY);
  let chosenNormal = primary;
  let chosenLift = primaryLift;

  // Flip inward only if the preferred direction is heavily squeezed against the map perimeter
  if (primaryLift < desiredLift * 0.42) {
    const secondaryLift = maxSafeArchLift(atlas, from, to, secondary, desiredLift, padX, padY);
    if (secondaryLift > primaryLift * 1.25) {
      chosenNormal = secondary;
      chosenLift = secondaryLift;
    }
  }

  const ctrl: [number, number] = [
    mx + chosenNormal[0] * chosenLift * 2,
    my + chosenNormal[1] * chosenLift * 2,
  ];

  // Ground projection stays nearly flat on the parchment, slightly offset south-east
  const shadowLift = Math.min(10, chosenLift * 0.14);
  const shadowCtrl: [number, number] = [
    mx + chosenNormal[0] * shadowLift * 2 + Math.min(4, chordDist * 0.015),
    my + chosenNormal[1] * shadowLift * 2 + Math.min(8, chosenLift * 0.12),
  ];

  const SAMPLES = 24;
  const samples: ArcSample[] = [];
  let accum = 0;
  let prev = from;
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES;
    const pt = evalQuad(from, ctrl, to, t);
    if (i > 0) accum += Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
    samples.push({ t, s: accum, x: pt[0], y: pt[1] });
    prev = pt;
  }

  const length = Math.max(accum, chordDist);
  const apex = evalQuad(from, ctrl, to, 0.5);
  const startAngleDeg = Math.atan2(ctrl[1] - from[1], ctrl[0] - from[0]) * RAD_TO_DEG;
  const endAngleDeg = Math.atan2(to[1] - ctrl[1], to[0] - ctrl[0]) * RAD_TO_DEG;

  const arc: MapArcGeometry = {
    from,
    to,
    ctrl,
    pathD: `M ${fmtSvg(from[0])} ${fmtSvg(from[1])} Q ${fmtSvg(ctrl[0])} ${fmtSvg(ctrl[1])} ${fmtSvg(to[0])} ${fmtSvg(to[1])}`,
    shadowPathD: `M ${fmtSvg(from[0])} ${fmtSvg(from[1])} Q ${fmtSvg(shadowCtrl[0])} ${fmtSvg(shadowCtrl[1])} ${fmtSvg(to[0])} ${fmtSvg(to[1])}`,
    apex,
    outwardNormal: chosenNormal,
    startAngleDeg,
    endAngleDeg,
    chordDist,
    length,
    samples,
    milestones: [],
  };

  if (length >= 135) {
    for (const p of [0.25, 0.75]) {
      const m = sampleArcAtFraction(arc, p);
      arc.milestones.push({ p, x: m.x, y: m.y });
    }
  }

  return arc;
}

function formatDistanceKm(km: number): string {
  if (km < 1) return '< 1 km';
  const rounded = km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
  return `${rounded.toLocaleString('fr-FR')} km`;
}

interface PinGeoTelemetry {
  isInsideTarget: boolean;
  landedCountryKey: string;
  landedCountryName: string | null;
  distanceKm: number | null;
  distanceLabel: string | null;
  nearestTargetLngLat: [number, number] | null;
  nearestTargetSvg: [number, number] | null;
  arc: MapArcGeometry | null;
}

function analyzePinAgainstAtlas(
  atlas: WorldAtlasData,
  pin: MapPinCoords,
  targetNormId: string,
  targetNameFallback: string | undefined,
  knownCorrect?: boolean,
): PinGeoTelemetry {
  const targetShape = targetNormId ? atlas.byId.get(targetNormId) : undefined;
  const pinPt: [number, number] = [pin.lng, pin.lat];
  const insideTarget =
    typeof knownCorrect === 'boolean'
      ? knownCorrect
      : Boolean(targetShape && geoContains(targetShape.feature, pinPt));

  let landedShape: CountryShape | undefined;
  if (insideTarget && targetShape) {
    landedShape = targetShape;
  } else {
    for (const c of atlas.countries) {
      if (geoContains(c.feature, pinPt)) {
        landedShape = c;
        break;
      }
    }
  }

  const landedCountryKey = landedShape ? landedShape.id || landedShape.rawName : '';
  const landedCountryName = landedShape
    ? insideTarget && targetNameFallback
      ? targetNameFallback
      : getFrenchCountryName(landedShape.id, landedShape.rawName)
    : null;

  if (insideTarget) {
    return {
      isInsideTarget: true,
      landedCountryKey,
      landedCountryName: landedCountryName ?? targetNameFallback ?? null,
      distanceKm: 0,
      distanceLabel: '0 km',
      nearestTargetLngLat: null,
      nearestTargetSvg: null,
      arc: null,
    };
  }

  const pinSvg = atlas.project(pinPt);
  const closest = targetShape ? closestPointOnFeature(targetShape.feature, pinPt) : null;
  let nearestTargetLngLat = closest?.nearestLngLat ?? null;
  let nearestTargetSvg = nearestTargetLngLat ? atlas.project(nearestTargetLngLat) : null;

  // Keep true spherical distanceKm, but anchor antimeridian-crossing countries on their visually closest edge
  if (
    targetShape &&
    pinSvg &&
    nearestTargetSvg &&
    targetShape.svgBounds[1][0] - targetShape.svgBounds[0][0] > MAP_W * 0.72
  ) {
    const projectedClosest = closestProjectedPointOnFeature(
      targetShape.feature,
      pinSvg,
      atlas.project,
    );
    if (projectedClosest) {
      nearestTargetSvg = projectedClosest.svg;
      nearestTargetLngLat = projectedClosest.lngLat;
    }
  }

  const arc =
    pinSvg && nearestTargetSvg ? buildInMapTrajectory(atlas, pinSvg, nearestTargetSvg) : null;

  return {
    isInsideTarget: false,
    landedCountryKey,
    landedCountryName,
    distanceKm: closest ? closest.distanceKm : null,
    distanceLabel: closest ? formatDistanceKm(closest.distanceKm) : null,
    nearestTargetLngLat,
    nearestTargetSvg,
    arc,
  };
}

function easeFlight(u: number): number {
  const s = Math.max(0, Math.min(1, 1 - u));
  return 1 - s * s * Math.sqrt(s);
}

function invEaseFlight(p: number): number {
  const c = Math.max(0, Math.min(1, 1 - p));
  return 1 - Math.pow(c, 0.4);
}

function buildDashRevealSpec(arcLength: number, dash: number, gap: number): {
  dashArray: string;
  visibleSpan: number;
  period: number;
  d: number;
  g: number;
} {
  let d = dash;
  let g = gap;
  let period = d + g;
  const maxSegments = 88;
  let count = Math.max(1, Math.ceil(arcLength / Math.max(0.2, period)));
  if (count > maxSegments) {
    const scale = arcLength / (maxSegments * period);
    d *= scale;
    g *= scale;
    period = d + g;
    count = maxSegments;
  }
  const dStr = d.toFixed(2);
  const gStr = g.toFixed(2);
  const parts: string[] = [];
  for (let i = 0; i < count - 1; i++) {
    parts.push(dStr, gStr);
  }
  const visibleSpan = count * period - g;
  // Append a single long off-gap (no zero-length round-cap dot) covering the full arc
  parts.push(dStr, (g + arcLength + period).toFixed(2));
  return { dashArray: parts.join(' '), visibleSpan, period, d, g };
}

function computeSmartBadgePosition(
  arc: MapArcGeometry,
  view: ViewTransform,
  badgeW: number,
  badgeH: number,
): { bx: number; by: number; stemToX: number; stemToY: number; showStem: boolean } {
  const invK = 1 / view.k;
  const axScreen = arc.apex[0] * view.k + view.tx;
  const ayScreen = arc.apex[1] * view.k + view.ty;
  const nx = arc.outwardNormal[0];
  const ny = arc.outwardNormal[1];
  const offsetPx = 25;

  const overlapsHud = (sx: number, sy: number): boolean => {
    const left = sx - badgeW / 2;
    const right = sx + badgeW / 2;
    const top = sy - badgeH / 2;
    const bottom = sy + badgeH / 2;
    if (top < 14 || bottom > MAP_H - 12 || left < 12 || right > MAP_W - 12) return true;
    // Top-left zoom + target country pill
    if (left < 270 && top < 54) return true;
    // Top-right +, -, recenter buttons
    if (right > MAP_W - 68 && top < 176) return true;
    return false;
  };

  let candX = axScreen + nx * offsetPx;
  let candY = ayScreen + ny * offsetPx;
  if (overlapsHud(candX, candY)) {
    const altX = axScreen - nx * offsetPx;
    const altY = ayScreen - ny * offsetPx;
    if (!overlapsHud(altX, altY) || altY > candY) {
      candX = altX;
      candY = altY;
    }
  }

  const clampedX = Math.max(badgeW / 2 + 12, Math.min(MAP_W - badgeW / 2 - 12, candX));
  const clampedY = Math.max(badgeH / 2 + 14, Math.min(MAP_H - badgeH / 2 - 12, candY));
  const drift = Math.hypot(clampedX - candX, clampedY - candY);

  return {
    bx: (clampedX - view.tx) * invK,
    by: (clampedY - view.ty) * invK,
    stemToX: (axScreen - clampedX),
    stemToY: (ayScreen - clampedY),
    showStem: drift < 18 && Math.hypot(axScreen - clampedX, ayScreen - clampedY) >= 14,
  };
}

const MapTrajectoryOverlay = React.memo(function MapTrajectoryOverlay({
  arc,
  nearestTargetSvg,
  distanceLabel,
  clipPathId,
  view,
  animKey,
  reducedMotion,
  lowPower,
}: {
  arc: MapArcGeometry | null;
  nearestTargetSvg: [number, number] | null;
  distanceLabel: string | null;
  clipPathId: string;
  view: ViewTransform;
  animKey: string;
  reducedMotion: boolean;
  lowPower: boolean;
}) {
  const shadowRef = useRef<SVGPathElement | null>(null);
  const casingRef = useRef<SVGPathElement | null>(null);
  const spineRef = useRef<SVGPathElement | null>(null);
  const dashRef = useRef<SVGPathElement | null>(null);
  const dartRef = useRef<SVGGElement | null>(null);
  const viewKRef = useRef(view.k);
  viewKRef.current = view.k;

  const [settled, setSettled] = useState(reducedMotion || !arc);
  const invK = 1 / view.k;
  const screenLen = arc ? arc.length * view.k : 0;

  // Compute draw duration once per trajectory so CSS milestones stay locked to the dart flight
  const drawTiming = useMemo(() => {
    if (!arc || reducedMotion) {
      return { delayMs: 0, durMs: 0, arrivalMs: 0, midMs: 0 };
    }
    const approxScreen = arc.length * Math.max(1, viewKRef.current);
    const durMs = lowPower
      ? Math.round(Math.max(460, Math.min(680, 420 + approxScreen * 0.42)))
      : Math.round(Math.max(540, Math.min(920, 480 + approxScreen * 0.62)));
    const delayMs = 70;
    const midMs = delayMs + Math.round(durMs * invEaseFlight(0.5));
    const arrivalMs = delayMs + Math.round(durMs * invEaseFlight(0.94));
    return { delayMs, durMs, arrivalMs, midMs };
  }, [animKey, arc, reducedMotion, lowPower]);

  // Single imperative rAF per reveal (zero React re-renders during flight, 0% CPU once settled)
  useEffect(() => {
    if (!arc || reducedMotion) {
      setSettled(true);
      return;
    }

    setSettled(false);
    let rafId = 0;
    let cancelled = false;
    let startTime = 0;
    let cachedK = -1;
    let dashSpec = buildDashRevealSpec(arc.length, 7.6 / viewKRef.current, 4.9 / viewKRef.current);
    const { delayMs, durMs } = drawTiming;

    const applyProgress = (p: number) => {
      const k = viewKRef.current;
      const curInv = 1 / k;
      const unitOffset = ((1 - p) * 1000).toFixed(2);
      const visOpacity = p > 0.004 ? '1' : '0';

      if (shadowRef.current) {
        shadowRef.current.setAttribute('stroke-dashoffset', unitOffset);
        shadowRef.current.style.opacity = visOpacity;
      }
      if (casingRef.current) {
        casingRef.current.setAttribute('stroke-dashoffset', unitOffset);
        casingRef.current.style.opacity = visOpacity;
      }
      if (spineRef.current) {
        spineRef.current.setAttribute('stroke-dashoffset', unitOffset);
        spineRef.current.style.opacity = visOpacity;
      }

      if (dashRef.current) {
        if (Math.abs(k - cachedK) > 0.02) {
          cachedK = k;
          dashSpec = buildDashRevealSpec(arc.length, 7.6 * curInv, 4.9 * curInv);
          dashRef.current.setAttribute('stroke-dasharray', dashSpec.dashArray);
        }
        const offset = dashSpec.visibleSpan - p * arc.length;
        dashRef.current.setAttribute('stroke-dashoffset', offset.toFixed(2));
        dashRef.current.style.opacity = visOpacity;
      }

      if (dartRef.current) {
        if (arc.length * k < 30 || p < 0.006) {
          dartRef.current.style.opacity = '0';
        } else {
          // Stop the dart tip neatly against the edge of the emerald target ring
          const tipBackoffFrac = Math.min(0.22, (11.5 * curInv) / arc.length);
          const sampleFrac = p * (1 - tipBackoffFrac * p);
          const pt = sampleArcAtFraction(arc, sampleFrac);
          // Subtle altitude swell near the apex of the arch
          const liftScale = 1 + 0.16 * Math.sin(p * Math.PI) * Math.min(1, (arc.length * k) / 140);
          const s = curInv * liftScale;
          dartRef.current.setAttribute(
            'transform',
            `translate(${pt.x.toFixed(2)}, ${pt.y.toFixed(2)}) rotate(${pt.angleDeg.toFixed(1)}) scale(${s.toFixed(4)})`,
          );
          const fadeIn = Math.min(1, p * 12);
          dartRef.current.style.opacity = fadeIn.toFixed(2);
        }
      }
    };

    applyProgress(0);

    const tick = (now: number) => {
      if (cancelled) return;
      if (!startTime) startTime = now;
      const elapsed = now - startTime - delayMs;
      if (elapsed <= 0) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const u = Math.min(1, elapsed / durMs);
      applyProgress(easeFlight(u));
      if (u < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setSettled(true);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [animKey, arc, reducedMotion, drawTiming]);

  const restingDart = useMemo(() => {
    if (!arc || screenLen < 30) return null;
    const tipBackoffFrac = Math.min(0.22, (11.5 * invK) / arc.length);
    return sampleArcAtFraction(arc, Math.max(0, 1 - tipBackoffFrac));
  }, [arc, screenLen, invK]);

  const restingDashOffset = useMemo(() => {
    if (!arc) return 0;
    const spec = buildDashRevealSpec(arc.length, 7.6 * invK, 4.9 * invK);
    const raw = spec.visibleSpan - arc.length;
    return ((raw % spec.period) + spec.period) % spec.period;
  }, [arc, invK]);

  const dashD = (7.6 * invK).toFixed(2);
  const dashG = (4.9 * invK).toFixed(2);
  const showMilestones = Boolean(arc && arc.milestones.length > 0 && screenLen >= 165);
  const showGlint = Boolean(arc && settled && !reducedMotion && !lowPower && screenLen >= 88);
  const showBadge = Boolean(arc && distanceLabel && screenLen >= 62);
  const badgeW = distanceLabel ? Math.max(84, distanceLabel.length * 8.6 + 34) : 0;
  const badgeH = 26;
  const badgePos =
    showBadge && arc ? computeSmartBadgePosition(arc, view, badgeW, badgeH) : null;

  return (
    <g key={animKey} pointerEvents="none">
      {/* One-shot departure compass ring at the player's pin */}
      {arc && !reducedMotion && (
        <g transform={`translate(${fmtSvg(arc.from[0])}, ${fmtSvg(arc.from[1])}) scale(${invK})`}>
          <circle
            cx={0}
            cy={0}
            r={6.5}
            fill="none"
            stroke="#B91C1C"
            strokeWidth={1.6}
            className="lequiz-map-ring-out"
            style={{ animationDelay: `${drawTiming.delayMs}ms`, animationDuration: '520ms' }}
          />
        </g>
      )}

      {/* Clipped Elevated Trajectory Curve + Paper Shadow */}
      {arc && (
        <g clipPath={`url(#${clipPathId})`}>
          {/* Flat ground projection shadow on parchment (no blur filter) */}
          <path
            ref={shadowRef}
            d={arc.shadowPathD}
            pathLength={1000}
            fill="none"
            stroke="#3B2F23"
            strokeOpacity={0.2}
            strokeWidth={2.3 * invK}
            strokeLinecap="round"
            strokeDasharray={settled ? undefined : '1000'}
            strokeDashoffset={settled ? 0 : 1000}
            style={{ opacity: settled ? 1 : 0 }}
          />
          {/* Crisp parchment halo casing for contrast over borders and tinted countries */}
          <path
            ref={casingRef}
            d={arc.pathD}
            pathLength={1000}
            fill="none"
            stroke="#FFFDF7"
            strokeOpacity={0.9}
            strokeWidth={4.8 * invK}
            strokeLinecap="round"
            strokeDasharray={settled ? undefined : '1000'}
            strokeDashoffset={settled ? 0 : 1000}
            style={{ opacity: settled ? 1 : 0 }}
          />
          {/* Faint continuous ink spine anchoring the dashes */}
          <path
            ref={spineRef}
            d={arc.pathD}
            pathLength={1000}
            fill="none"
            stroke="#9F1239"
            strokeOpacity={0.2}
            strokeWidth={1.7 * invK}
            strokeLinecap="round"
            strokeDasharray={settled ? undefined : '1000'}
            strokeDashoffset={settled ? 0 : 1000}
            style={{ opacity: settled ? 1 : 0 }}
          />
          {/* Primary cartographic crimson dashed ink route */}
          <path
            ref={dashRef}
            d={arc.pathD}
            fill="none"
            stroke="#B91C1C"
            strokeWidth={2.25 * invK}
            strokeLinecap="round"
            strokeDasharray={settled ? `${dashD} ${dashG}` : undefined}
            strokeDashoffset={settled ? restingDashOffset : undefined}
            style={settled ? { opacity: 1 } : { opacity: 0 }}
          />
          {/* Subtle periodic brass courier glint (desktop resting state only) */}
          {showGlint && (
            <path
              d={arc.pathD}
              pathLength={1000}
              fill="none"
              stroke="#F59E0B"
              strokeWidth={2.5 * invK}
              strokeLinecap="round"
              className="lequiz-map-arc-glint"
            />
          )}
        </g>
      )}

      {/* Engraved brass/crimson milestone diamonds at 25% and 75% on longer routes */}
      {arc &&
        showMilestones &&
        arc.milestones.map((m) => {
          const popDelay = reducedMotion
            ? 0
            : drawTiming.delayMs + Math.round(drawTiming.durMs * invEaseFlight(m.p));
          return (
            <g
              key={m.p}
              transform={`translate(${fmtSvg(m.x)}, ${fmtSvg(m.y)}) scale(${invK})`}
            >
              <g
                className={reducedMotion ? undefined : 'lequiz-map-pop'}
                style={reducedMotion ? undefined : { animationDelay: `${popDelay}ms` }}
              >
                <polygon
                  points="0,-3.2 3.2,0 0,3.2 -3.2,0"
                  fill="#FFFDF7"
                  stroke="#991B1B"
                  strokeWidth={1.35}
                />
              </g>
            </g>
          );
        })}

      {/* Target Border Anchor, Crosshair Ticks & One-Shot Arrival Ripples */}
      {nearestTargetSvg && (
        <g
          transform={`translate(${fmtSvg(nearestTargetSvg[0])}, ${fmtSvg(nearestTargetSvg[1])}) scale(${invK})`}
        >
          {!reducedMotion && (
            <>
              <circle
                cx={0}
                cy={0}
                r={5.8}
                fill="none"
                stroke="#10B981"
                strokeWidth={1.9}
                className="lequiz-map-ring-out"
                style={{ animationDelay: `${drawTiming.arrivalMs}ms` }}
              />
              {!lowPower && (
                <circle
                  cx={0}
                  cy={0}
                  r={5.2}
                  fill="none"
                  stroke="#D97706"
                  strokeWidth={1.2}
                  className="lequiz-map-ring-out"
                  style={{
                    animationDelay: `${drawTiming.arrivalMs + 130}ms`,
                    animationDuration: '700ms',
                  }}
                />
              )}
            </>
          )}
          <g
            className={reducedMotion ? undefined : 'lequiz-map-pop'}
            style={
              reducedMotion
                ? undefined
                : { animationDelay: `${Math.max(0, drawTiming.arrivalMs - 30)}ms` }
            }
          >
            {/* Precision engraved border ticks */}
            <g stroke="#065F46" strokeOpacity={0.75} strokeWidth={1.2} strokeLinecap="round">
              <line x1={0} y1={-8.8} x2={0} y2={-6.4} />
              <line x1={0} y1={6.4} x2={0} y2={8.8} />
              <line x1={-8.8} y1={0} x2={-6.4} y2={0} />
              <line x1={6.4} y1={0} x2={8.8} y2={0} />
            </g>
            <circle cx={0} cy={0} r={4.8} fill="#10B981" stroke="#FFFDF7" strokeWidth={1.8} />
            <circle cx={0} cy={0} r={1.35} fill="#064E3B" />
          </g>
        </g>
      )}

      {/* Traveling Folded Compass-Dart (settles as directional arrowhead at target) */}
      {arc && (
        <g
          ref={dartRef}
          transform={
            settled && restingDart
              ? `translate(${restingDart.x.toFixed(2)}, ${restingDart.y.toFixed(2)}) rotate(${restingDart.angleDeg.toFixed(1)}) scale(${invK.toFixed(4)})`
              : undefined
          }
          style={{ opacity: settled && restingDart ? 1 : 0 }}
        >
          {/* Crisp flat ink offset shadow */}
          <path
            d="M 7.2 1.3 L -5.6 5.4 L -2.6 1.3 L -5.6 -2.8 Z"
            fill="#24190F"
            fillOpacity={0.28}
          />
          {/* Upper lit crimson wing */}
          <path
            d="M 7.8 0 L -5.8 -4.7 L -2.7 0 Z"
            fill="#DC2626"
            stroke="#FFFDF7"
            strokeWidth={1.05}
            strokeLinejoin="round"
          />
          {/* Lower shaded crimson wing */}
          <path
            d="M 7.8 0 L -2.7 0 L -5.8 4.7 Z"
            fill="#881337"
            stroke="#FFFDF7"
            strokeWidth={1.05}
            strokeLinejoin="round"
          />
          {/* Brass rivet center */}
          <circle cx={-0.3} cy={0} r={1.25} fill="#FDE68A" />
        </g>
      )}

      {/* Engraved Distance Cartouche Plaque */}
      {showBadge && distanceLabel && badgePos && (
        <g transform={`translate(${fmtSvg(badgePos.bx)}, ${fmtSvg(badgePos.by)}) scale(${invK})`}>
          <g
            className={reducedMotion ? undefined : 'lequiz-map-pop'}
            style={reducedMotion ? undefined : { animationDelay: `${drawTiming.midMs}ms` }}
          >
            {badgePos.showStem && (
              <>
                <line
                  x1={0}
                  y1={0}
                  x2={badgePos.stemToX}
                  y2={badgePos.stemToY}
                  stroke="#FFFDF7"
                  strokeOpacity={0.85}
                  strokeWidth={2.4}
                  strokeLinecap="round"
                />
                <line
                  x1={0}
                  y1={0}
                  x2={badgePos.stemToX}
                  y2={badgePos.stemToY}
                  stroke="#B45309"
                  strokeWidth={1.15}
                  strokeDasharray="2 2"
                  strokeLinecap="round"
                />
                <circle
                  cx={badgePos.stemToX}
                  cy={badgePos.stemToY}
                  r={2.2}
                  fill="#F59E0B"
                  stroke="#FFFDF7"
                  strokeWidth={1}
                />
              </>
            )}
            {/* Flat neutral offset card shadow */}
            <rect
              x={-badgeW / 2 + 1.5}
              y={-badgeH / 2 + 2}
              width={badgeW}
              height={badgeH}
              rx={5}
              fill="#140E09"
              fillOpacity={0.34}
            />
            {/* Main matte sepia-ink plaque */}
            <rect
              x={-badgeW / 2}
              y={-badgeH / 2}
              width={badgeW}
              height={badgeH}
              rx={5}
              fill="#17110B"
              fillOpacity={0.96}
              stroke="#E5A328"
              strokeWidth={1.3}
            />
            {/* Flanking brass compass pips */}
            <polygon
              points={`${-badgeW / 2 + 8.5},0 ${-badgeW / 2 + 11},-2.5 ${-badgeW / 2 + 13.5},0 ${-badgeW / 2 + 11},2.5`}
              fill="#F59E0B"
            />
            <polygon
              points={`${badgeW / 2 - 13.5},0 ${badgeW / 2 - 11},-2.5 ${badgeW / 2 - 8.5},0 ${badgeW / 2 - 11},2.5`}
              fill="#F59E0B"
            />
            <text
              x={0}
              y={4.5}
              textAnchor="middle"
              fontSize="12.5"
              fontWeight="700"
              letterSpacing="0.01em"
              fill="#FEF3C7"
              fontFamily="var(--font-mono), ui-monospace, monospace"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {distanceLabel}
            </text>
          </g>
        </g>
      )}
    </g>
  );
});

function formatCoords(pin: MapPinCoords): string {
  const latDir = pin.lat >= 0 ? 'N' : 'S';
  const lngDir = pin.lng >= 0 ? 'E' : 'O';
  return `${Math.abs(pin.lat).toFixed(2)}° ${latDir}, ${Math.abs(pin.lng).toFixed(2)}° ${lngDir}`;
}

const MapCountriesLayer = React.memo(function MapCountriesLayer({
  countries,
  clipPathId,
  canInteract,
  hoveredCountryId,
  revealTargetId,
  revealPinCountryKey,
  onHoverCountry,
}: {
  countries: CountryShape[];
  clipPathId: string;
  canInteract: boolean;
  hoveredCountryId: string | null;
  revealTargetId: string;
  revealPinCountryKey: string;
  onHoverCountry: (id: string) => void;
}) {
  return (
    <g clipPath={`url(#${clipPathId})`}>
      {countries.map((c, idx) => {
        const isTarget = revealTargetId !== '' && c.id === revealTargetId;
        const countryKey = c.id || c.rawName;
        const isPinLanded =
          !isTarget && revealPinCountryKey !== '' && countryKey === revealPinCountryKey;
        const isHovered = canInteract && c.id !== '' && c.id === hoveredCountryId;
        const fill = isTarget
          ? '#10B981'
          : isPinLanded
            ? '#FB7185'
            : isHovered
              ? '#EEE1BE'
              : '#F7F0DF';
        const stroke = isTarget ? '#065F46' : isPinLanded ? '#9F1239' : '#6D5C46';
        const strokeW = isTarget ? 1.8 : isPinLanded ? 1.35 : 0.75;

        return (
          <path
            key={c.id || `c-${idx}`}
            d={c.d}
            fill={fill}
            fillOpacity={isTarget ? 0.68 : isPinLanded ? 0.36 : 1}
            stroke={stroke}
            strokeWidth={strokeW}
            vectorEffect="non-scaling-stroke"
            onPointerEnter={canInteract && c.id ? () => onHoverCountry(c.id) : undefined}
          />
        );
      })}
    </g>
  );
});

interface WorldMapPinStageProps {
  questionId: string;
  phase: RoomPhase;
  hasAnswered: boolean;
  streamerMode?: boolean;
  submittedPin?: MapPinCoords | null;
  revealTargetCountryId?: string;
  revealTargetCountryName?: string;
  revealPlayerResults?: PlayerRoundResult[];
  currentPlayerId?: string;
  myRevealResult?: PlayerRoundResult | null;
  isClosingSoon?: boolean;
  onUpdateMapDraft?: (questionId: string, pin: MapPinCoords | null) => void;
  onSubmitMapPin?: (pin: MapPinCoords) => void;
}

export const WorldMapPinStage = React.memo(function WorldMapPinStage({
  questionId,
  phase,
  hasAnswered,
  submittedPin,
  revealTargetCountryId,
  revealTargetCountryName,
  revealPlayerResults,
  currentPlayerId,
  myRevealResult,
  isClosingSoon = false,
  onUpdateMapDraft,
  onSubmitMapPin,
}: WorldMapPinStageProps) {
  const [atlas, setAtlas] = useState<WorldAtlasData | null>(() => cachedAtlasSync);
  const [loadError, setLoadError] = useState(false);

  const [view, setView] = useState<ViewTransform>({ k: 1, tx: 0, ty: 0 });
  const [draftPin, setDraftPin] = useState<MapPinCoords | null>(submittedPin ?? null);
  const [hoveredCountryId, setHoveredCountryId] = useState<string | null>(null);
  const [hoveredRevealResult, setHoveredRevealResult] = useState<PlayerRoundResult | null>(null);
  const [loupeState, setLoupeState] = useState<{
    active: boolean;
    clientX: number;
    clientY: number;
    mapX: number;
    mapY: number;
    pin: MapPinCoords;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragModeRef = useRef<'none' | 'pan' | 'pin' | 'pinch'>('none');
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    tx: number;
    ty: number;
    k: number;
    moved: boolean;
    pinchDist: number;
    pinchMidX: number;
    pinchMidY: number;
  }>({
    clientX: 0,
    clientY: 0,
    tx: 0,
    ty: 0,
    k: 1,
    moved: false,
    pinchDist: 0,
    pinchMidX: 0,
    pinchMidY: 0,
  });

  const viewRef = useRef(view);
  viewRef.current = view;
  const lastDraftSentRef = useRef<string>('');
  const revealAutoFramedKeyRef = useRef<string>('');

  useEffect(() => {
    let cancelled = false;
    loadWorldAtlas()
      .then((data) => {
        if (!cancelled) setAtlas(data);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Reset local state when question changes
  useEffect(() => {
    setDraftPin(submittedPin ?? null);
    setLoupeState(null);
    setHoveredRevealResult(null);
    lastDraftSentRef.current = '';
    revealAutoFramedKeyRef.current = '';
    if (phase === 'QUESTION') {
      setView({ k: 1, tx: 0, ty: 0 });
    }
  }, [questionId]);

  // Sync submittedPin if updated externally
  useEffect(() => {
    if (submittedPin) {
      setDraftPin(submittedPin);
    }
  }, [submittedPin]);

  const canInteract = phase === 'QUESTION' && !hasAnswered;
  const activePin: MapPinCoords | null =
    phase === 'REVEAL'
      ? (myRevealResult?.mapPin ?? submittedPin ?? draftPin)
      : (submittedPin ?? draftPin);

  const activePinSvg = useMemo(() => {
    if (!atlas || !activePin) return null;
    return atlas.project([activePin.lng, activePin.lat]);
  }, [atlas, activePin]);

  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  const lowPower = useMemo(() => isLowPowerDevice(), []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    setReducedMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Auto-focus reveal camera once when entering REVEAL (frames pin + target + arc apex if missed)
  useEffect(() => {
    if (phase !== 'REVEAL' || !atlas || !revealTargetCountryId) return;
    const frameKey = `${questionId}:${revealTargetCountryId}:${activePin ? `${activePin.lat},${activePin.lng}` : 'none'}:${myRevealResult?.isCorrect ? '1' : '0'}`;
    if (revealAutoFramedKeyRef.current === frameKey) return;
    revealAutoFramedKeyRef.current = frameKey;
    setLoupeState(null);
    const previewArc =
      activePin && !myRevealResult?.isCorrect
        ? analyzePinAgainstAtlas(
            atlas,
            activePin,
            normalizeGeoId(revealTargetCountryId),
            revealTargetCountryName,
            false,
          ).arc
        : null;
    setView(
      computeRevealTrajectoryTransform(
        atlas,
        revealTargetCountryId,
        activePin,
        Boolean(myRevealResult?.isCorrect),
        previewArc,
      ),
    );
  }, [
    phase,
    atlas,
    questionId,
    revealTargetCountryId,
    revealTargetCountryName,
    activePin,
    myRevealResult?.isCorrect,
  ]);

  // Debounced map draft sync so pin auto-submits if timer expires
  useEffect(() => {
    if (phase !== 'QUESTION' || hasAnswered || !onUpdateMapDraft || !draftPin) return;
    const key = `${questionId}:${draftPin.lat}:${draftPin.lng}`;
    if (lastDraftSentRef.current === key) return;

    if (isClosingSoon) {
      lastDraftSentRef.current = key;
      onUpdateMapDraft(questionId, draftPin);
      return;
    }

    const timer = setTimeout(() => {
      lastDraftSentRef.current = key;
      onUpdateMapDraft(questionId, draftPin);
    }, 650);
    return () => clearTimeout(timer);
  }, [phase, hasAnswered, questionId, draftPin, isClosingSoon, onUpdateMapDraft]);

  // Convert client pointer position to base SVG coordinates [0..MAP_W, 0..MAP_H] (untransformed map coords)
  const clientToSvgViewBox = useCallback((clientX: number, clientY: number): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const vbX = ((clientX - rect.left) / rect.width) * MAP_W;
    const vbY = ((clientY - rect.top) / rect.height) * MAP_H;
    return [vbX, vbY];
  }, []);

  const viewBoxToMapCoords = useCallback((vbX: number, vbY: number, v: ViewTransform): [number, number] => {
    return [(vbX - v.tx) / v.k, (vbY - v.ty) / v.k];
  }, []);

  const invertMapToPin = useCallback(
    (mapX: number, mapY: number): MapPinCoords | null => {
      if (!atlas) return null;
      const clampedX = Math.max(14, Math.min(MAP_W - 14, mapX));
      const clampedY = Math.max(14, Math.min(MAP_H - 14, mapY));
      const lngLat = atlas.invert([clampedX, clampedY]);
      if (!lngLat) return null;
      const [lng, lat] = lngLat;
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -86 || lat > 86 || lng < -180 || lng > 180) {
        return null;
      }
      return {
        lat: Math.round(lat * 1000) / 1000,
        lng: Math.round(lng * 1000) / 1000,
      };
    },
    [atlas],
  );

  const zoomAtSvgPoint = useCallback((factor: number, vbX: number, vbY: number) => {
    setView((prev) => {
      const nextK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.k * factor));
      const ratio = nextK / prev.k;
      const nextTx = vbX - (vbX - prev.tx) * ratio;
      const nextTy = vbY - (vbY - prev.ty) * ratio;
      return clampTransform(nextK, nextTx, nextTy);
    });
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !atlas) return;

    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const vb = clientToSvgViewBox(e.clientX, e.clientY);
      if (!vb) return;

      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 16;
      else if (e.deltaMode === 2) dy *= 240;
      if (dy === 0) return;

      const clampedDy = Math.max(-180, Math.min(180, dy));
      const factor = Math.exp(-clampedDy * 0.0022);
      zoomAtSvgPoint(factor, vb[0], vb[1]);
    };

    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onNativeWheel);
    };
  }, [atlas, clientToSvgViewBox, zoomAtSvgPoint]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const svg = svgRef.current;
      if (!svg) return;
      try {
        svg.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pointers = Array.from(pointersRef.current.values());

      if (pointers.length >= 2) {
        dragModeRef.current = 'pinch';
        setLoupeState(null);
        const dx = pointers[1].x - pointers[0].x;
        const dy = pointers[1].y - pointers[0].y;
        const midClientX = (pointers[0].x + pointers[1].x) / 2;
        const midClientY = (pointers[0].y + pointers[1].y) / 2;
        const vbMid = clientToSvgViewBox(midClientX, midClientY) ?? [MAP_W / 2, MAP_H / 2];
        dragStartRef.current = {
          clientX: midClientX,
          clientY: midClientY,
          tx: viewRef.current.tx,
          ty: viewRef.current.ty,
          k: viewRef.current.k,
          moved: true,
          pinchDist: Math.max(10, Math.hypot(dx, dy)),
          pinchMidX: vbMid[0],
          pinchMidY: vbMid[1],
        };
        return;
      }

      // Check if pointer grabbed the existing draft pin handle (for precision loupe drag!)
      const vb = clientToSvgViewBox(e.clientX, e.clientY);
      const rect = svg.getBoundingClientRect();
      if (canInteract && vb && activePinSvg && rect.width > 0) {
        const pinScreenVbX = activePinSvg[0] * viewRef.current.k + viewRef.current.tx;
        const pinScreenVbY = activePinSvg[1] * viewRef.current.k + viewRef.current.ty;
        const pxPerVb = rect.width / MAP_W;
        const distPx = Math.hypot((vb[0] - pinScreenVbX) * pxPerVb, (vb[1] - pinScreenVbY) * pxPerVb);
        const grabRadius = e.pointerType === 'touch' ? 38 : 26;
        if (distPx <= grabRadius) {
          dragModeRef.current = 'pin';
          const [mx, my] = viewBoxToMapCoords(vb[0], vb[1], viewRef.current);
          const nextPin = invertMapToPin(mx, my);
          if (nextPin) {
            setDraftPin(nextPin);
            const proj = atlas?.project([nextPin.lng, nextPin.lat]);
            if (proj) {
              setLoupeState({
                active: true,
                clientX: e.clientX,
                clientY: e.clientY,
                mapX: proj[0],
                mapY: proj[1],
                pin: nextPin,
              });
            }
          }
          return;
        }
      }

      dragModeRef.current = 'pan';
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        tx: viewRef.current.tx,
        ty: viewRef.current.ty,
        k: viewRef.current.k,
        moved: false,
        pinchDist: 0,
        pinchMidX: 0,
        pinchMidY: 0,
      };
    },
    [activePinSvg, atlas, canInteract, clientToSvgViewBox, invertMapToPin, viewBoxToMapCoords],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!pointersRef.current.has(e.pointerId)) return;
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pointers = Array.from(pointersRef.current.values());
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      if (dragModeRef.current === 'pinch' && pointers.length >= 2) {
        const dx = pointers[1].x - pointers[0].x;
        const dy = pointers[1].y - pointers[0].y;
        const dist = Math.max(10, Math.hypot(dx, dy));
        const midClientX = (pointers[0].x + pointers[1].x) / 2;
        const midClientY = (pointers[0].y + pointers[1].y) / 2;
        const vbMid = clientToSvgViewBox(midClientX, midClientY);
        if (!vbMid) return;

        const scaleFactor = dist / dragStartRef.current.pinchDist;
        const nextK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, dragStartRef.current.k * scaleFactor));
        const startMapX =
          (dragStartRef.current.pinchMidX - dragStartRef.current.tx) / dragStartRef.current.k;
        const startMapY =
          (dragStartRef.current.pinchMidY - dragStartRef.current.ty) / dragStartRef.current.k;
        const nextTx = vbMid[0] - startMapX * nextK;
        const nextTy = vbMid[1] - startMapY * nextK;
        setView(clampTransform(nextK, nextTx, nextTy));
        return;
      }

      if (dragModeRef.current === 'pin' && canInteract) {
        const vb = clientToSvgViewBox(e.clientX, e.clientY);
        if (!vb) return;
        const [mx, my] = viewBoxToMapCoords(vb[0], vb[1], viewRef.current);
        const nextPin = invertMapToPin(mx, my);
        if (nextPin && atlas) {
          setDraftPin(nextPin);
          const proj = atlas.project([nextPin.lng, nextPin.lat]);
          if (proj) {
            setLoupeState({
              active: true,
              clientX: e.clientX,
              clientY: e.clientY,
              mapX: proj[0],
              mapY: proj[1],
              pin: nextPin,
            });
          }
        }
        return;
      }

      if (dragModeRef.current === 'pan') {
        const dxPx = e.clientX - dragStartRef.current.clientX;
        const dyPx = e.clientY - dragStartRef.current.clientY;
        if (Math.hypot(dxPx, dyPx) >= 5) {
          dragStartRef.current.moved = true;
        }
        if (dragStartRef.current.moved) {
          const dxVb = (dxPx / rect.width) * MAP_W;
          const dyVb = (dyPx / rect.height) * MAP_H;
          setView(
            clampTransform(
              dragStartRef.current.k,
              dragStartRef.current.tx + dxVb,
              dragStartRef.current.ty + dyVb,
            ),
          );
        }
      }
    },
    [atlas, canInteract, clientToSvgViewBox, invertMapToPin, viewBoxToMapCoords],
  );

  const handlePointerUpOrCancel = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const mode = dragModeRef.current;
      const moved = dragStartRef.current.moved;
      pointersRef.current.delete(e.pointerId);

      try {
        svgRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      if (mode === 'pin') {
        setLoupeState(null);
      } else if (mode === 'pan' && !moved && e.type === 'pointerup') {
        if (canInteract) {
          // Clean tap/click: place/move pin!
          const vb = clientToSvgViewBox(e.clientX, e.clientY);
          if (vb) {
            const [mx, my] = viewBoxToMapCoords(vb[0], vb[1], viewRef.current);
            const nextPin = invertMapToPin(mx, my);
            if (nextPin) {
              setDraftPin(nextPin);
            }
          }
        } else if (phase === 'REVEAL') {
          setHoveredRevealResult(null);
        }
      }

      if (pointersRef.current.size === 0) {
        dragModeRef.current = 'none';
      } else if (pointersRef.current.size === 1) {
        const remaining = Array.from(pointersRef.current.values())[0];
        dragModeRef.current = 'pan';
        dragStartRef.current = {
          clientX: remaining.x,
          clientY: remaining.y,
          tx: viewRef.current.tx,
          ty: viewRef.current.ty,
          k: viewRef.current.k,
          moved: true,
          pinchDist: 0,
          pinchMidX: 0,
          pinchMidY: 0,
        };
      }
    },
    [canInteract, clientToSvgViewBox, invertMapToPin, viewBoxToMapCoords],
  );

  const handleConfirmPin = () => {
    if (!canInteract || !draftPin || !onSubmitMapPin) return;
    onSubmitMapPin(draftPin);
  };

  const targetNormId = normalizeGeoId(revealTargetCountryId);
  const handleHoverCountry = useCallback((id: string) => {
    setHoveredCountryId(id);
  }, []);

  const revealPinTelemetry = useMemo(() => {
    if (phase !== 'REVEAL' || !atlas || !activePin) return null;
    return analyzePinAgainstAtlas(
      atlas,
      activePin,
      targetNormId,
      revealTargetCountryName,
      myRevealResult ? myRevealResult.isCorrect : undefined,
    );
  }, [phase, atlas, activePin, targetNormId, revealTargetCountryName, myRevealResult]);

  const hoveredPinTelemetry = useMemo(() => {
    if (phase !== 'REVEAL' || !atlas || !hoveredRevealResult?.mapPin) return null;
    return analyzePinAgainstAtlas(
      atlas,
      hoveredRevealResult.mapPin,
      targetNormId,
      revealTargetCountryName,
      hoveredRevealResult.isCorrect,
    );
  }, [phase, atlas, hoveredRevealResult, targetNormId, revealTargetCountryName]);

  const revealArcAnimKey = useMemo(() => {
    if (!activePin || !revealPinTelemetry || revealPinTelemetry.isInsideTarget) return '';
    return `${questionId}:${targetNormId}:${activePin.lat},${activePin.lng}`;
  }, [questionId, targetNormId, activePin, revealPinTelemetry]);

  const otherRevealPins = useMemo(() => {
    if (phase !== 'REVEAL' || !atlas || !revealPlayerResults) return [];
    return revealPlayerResults
      .filter((r) => r.playerId !== currentPlayerId && r.mapPin)
      .slice(0, 15)
      .map((r) => {
        const xy = atlas.project([r.mapPin!.lng, r.mapPin!.lat]);
        if (!xy) return null;
        return { result: r, x: xy[0], y: xy[1] };
      })
      .filter((item): item is { result: PlayerRoundResult; x: number; y: number } => item !== null);
  }, [phase, atlas, revealPlayerResults, currentPlayerId]);

  // Loupe positioning relative to container (switches to unclipped corner HUD on short mobile viewports)
  const loupeBox = useMemo(() => {
    if (!loupeState || !containerRef.current) return null;
    const rect = containerRef.current.getBoundingClientRect();
    const relX = loupeState.clientX - rect.left;
    const relY = loupeState.clientY - rect.top;
    const isShortViewport = rect.height < 260;
    const size = isShortViewport ? 104 : rect.width < 480 ? 108 : 124;

    let left: number;
    let top: number;

    if (isShortViewport) {
      // Dock cleanly on the side opposite the user's finger, clearing top-right zoom buttons
      left = relX > rect.width * 0.45 ? 8 : Math.max(8, rect.width - size - 58);
      top = 8;
    } else {
      const verticalClearance = rect.width < 480 ? 44 : 34;
      left = Math.max(8, Math.min(rect.width - size - 8, relX - size / 2));
      const placeBelow = relY < size + 26;
      top = placeBelow
        ? Math.min(rect.height - size - 8, relY + verticalClearance)
        : Math.max(8, relY - size - verticalClearance);
    }

    const loupeZoom = Math.max(3.6, view.k * 2.6);
    const loupeTx = size / 2 - loupeState.mapX * loupeZoom;
    const loupeTy = size / 2 - loupeState.mapY * loupeZoom;
    return { left, top, size, loupeZoom, loupeTx, loupeTy };
  }, [loupeState, view.k]);

  if (loadError) {
    return (
      <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 p-5 text-center text-sm text-rose-200">
        Impossible de charger la carte du monde. Vérifiez votre connexion et réessayez.
      </div>
    );
  }

  if (!atlas) {
    return (
      <div className="mt-4 flex h-[300px] items-center justify-center rounded-xl border border-[#7C674F]/45 bg-[#2A2118] text-sm font-medium text-[#E5D7BC] sm:h-[380px]">
        Dépliage de l’atlas papier...
      </div>
    );
  }

  return (
    <div className="mt-3.5 space-y-3 sm:mt-4">
      {/* Archival Paper Atlas Frame */}
      <div
        ref={containerRef}
        className="relative overflow-hidden overscroll-contain rounded-xl border-2 border-[#6B563E] bg-[#251D15] p-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.45)] sm:p-2"
      >
        {/* Inner brass rule */}
        <div className="relative overflow-hidden rounded-lg border border-[#A68B61]/45 bg-[#CFC3A8]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            onPointerLeave={() => setHoveredCountryId(null)}
            style={{ touchAction: 'none' }}
            className={`block h-auto w-full select-none ${
              canInteract ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
            }`}
            role="img"
            aria-label="Carte du monde en papier interactive"
          >
            <defs>
              <clipPath id={`world-sphere-clip-${questionId}`}>
                <path d={atlas.spherePath} />
              </clipPath>
            </defs>

            {/* Aged Chart Margin */}
            <rect x={0} y={0} width={MAP_W} height={MAP_H} fill="#CFC3A8" />

            {/* Map Pan/Zoom Group */}
            <g transform={`translate(${view.tx}, ${view.ty}) scale(${view.k})`}>
              {/* Ocean Parchment */}
              <path d={atlas.spherePath} fill="#DFD7C2" />

              {/* Latitude / Longitude Graticule */}
              <path
                d={atlas.graticulePath}
                fill="none"
                stroke="#9E8B70"
                strokeOpacity={0.34}
                strokeWidth={0.6}
                vectorEffect="non-scaling-stroke"
                clipPath={`url(#world-sphere-clip-${questionId})`}
              />

              {/* Countries Layer */}
              <MapCountriesLayer
                countries={atlas.countries}
                clipPathId={`world-sphere-clip-${questionId}`}
                canInteract={canInteract}
                hoveredCountryId={hoveredCountryId}
                revealTargetId={phase === 'REVEAL' ? targetNormId : ''}
                revealPinCountryKey={
                  phase === 'REVEAL' && revealPinTelemetry && !revealPinTelemetry.isInsideTarget
                    ? revealPinTelemetry.landedCountryKey
                    : ''
                }
                onHoverCountry={handleHoverCountry}
              />

              {/* Globe Ink Perimeter */}
              <path
                d={atlas.spherePath}
                fill="none"
                stroke="#76634B"
                strokeWidth={1.35}
                vectorEffect="non-scaling-stroke"
              />

              {/* Minimalist Engraved Compass Rose in Bottom-Left Ocean */}
              <g
                transform="translate(88, 422)"
                opacity={0.55}
                pointerEvents="none"
                aria-hidden="true"
              >
                <circle cx={0} cy={0} r={19} fill="none" stroke="#6B5943" strokeWidth={0.8} />
                <circle cx={0} cy={0} r={14} fill="none" stroke="#6B5943" strokeWidth={0.5} strokeDasharray="2 2" />
                <path d="M0 -17 L3.5 -3.5 L17 0 L3.5 3.5 L0 17 L-3.5 3.5 L-17 0 L-3.5 -3.5 Z" fill="#8C765A" fillOpacity={0.28} stroke="#6B5943" strokeWidth={0.8} />
                <path d="M0 -17 L3.5 -3.5 L0 0 L-3.5 -3.5 Z" fill="#B91C1C" fillOpacity={0.65} />
                <text x={0} y={-21} textAnchor="middle" fontSize="8" fontWeight="700" fill="#5A4935" fontFamily="serif">N</text>
              </g>

              {/* Subtle Paper Fold Crease Lines (non-intrusive) */}
              <g pointerEvents="none" opacity={0.12}>
                <line x1={MAP_W / 2} y1={0} x2={MAP_W / 2} y2={MAP_H} stroke="#5B4935" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                <line x1={0} y1={MAP_H / 2} x2={MAP_W} y2={MAP_H / 2} stroke="#5B4935" strokeWidth={1} vectorEffect="non-scaling-stroke" />
              </g>

              {/* Subtle In-Map Trajectory for Hovered Opponent Pin (Reveal Mode) */}
              {phase === 'REVEAL' &&
                hoveredPinTelemetry &&
                !hoveredPinTelemetry.isInsideTarget &&
                hoveredPinTelemetry.arc && (
                  <g
                    key={`hover-arc-${hoveredRevealResult?.playerId ?? 'p'}`}
                    pointerEvents="none"
                    className="lequiz-map-hover-fade"
                    clipPath={`url(#world-sphere-clip-${questionId})`}
                  >
                    <path
                      d={hoveredPinTelemetry.arc.pathD}
                      fill="none"
                      stroke="#FFFDF7"
                      strokeOpacity={0.72}
                      strokeWidth={3 / view.k}
                      strokeLinecap="round"
                    />
                    <path
                      d={hoveredPinTelemetry.arc.pathD}
                      fill="none"
                      stroke="#6B4F3B"
                      strokeOpacity={0.78}
                      strokeWidth={1.45 / view.k}
                      strokeDasharray={`${4.5 / view.k} ${3.8 / view.k}`}
                      strokeLinecap="round"
                    />
                  </g>
                )}

              {/* Animated In-Map Trajectory between Player Pin and Nearest Target Border */}
              {phase === 'REVEAL' &&
                revealPinTelemetry &&
                !revealPinTelemetry.isInsideTarget &&
                (revealPinTelemetry.arc || revealPinTelemetry.nearestTargetSvg) && (
                  <MapTrajectoryOverlay
                    arc={revealPinTelemetry.arc}
                    nearestTargetSvg={revealPinTelemetry.nearestTargetSvg}
                    distanceLabel={revealPinTelemetry.distanceLabel}
                    clipPathId={`world-sphere-clip-${questionId}`}
                    view={view}
                    animKey={revealArcAnimKey}
                    reducedMotion={reducedMotion}
                    lowPower={lowPower}
                  />
                )}

              {/* Other Players' Pins (Reveal Mode) */}
              {phase === 'REVEAL' &&
                otherRevealPins.map(({ result, x, y }) => {
                  const inv = 1 / view.k;
                  return (
                    <g
                      key={result.playerId}
                      transform={`translate(${x}, ${y}) scale(${inv})`}
                      onPointerEnter={() => setHoveredRevealResult(result)}
                      onPointerLeave={() => setHoveredRevealResult((prev) => (prev?.playerId === result.playerId ? null : prev))}
                      onClick={(e) => {
                        e.stopPropagation();
                        setHoveredRevealResult(result);
                      }}
                      className="cursor-pointer"
                    >
                      <circle cx={0} cy={0} r={16} fill="transparent" />
                      <circle
                        cx={0}
                        cy={0}
                        r={4.2}
                        fill={result.isCorrect ? '#10B981' : '#F43F5E'}
                        stroke="#FFFFFF"
                        strokeWidth={1.4}
                      />
                    </g>
                  );
                })}

              {/* Active Player Pushpin (Constant screen-size via inverse scale!) */}
              {activePinSvg && (
                <g
                  transform={`translate(${activePinSvg[0]}, ${activePinSvg[1]}) scale(${1 / view.k})`}
                  pointerEvents="none"
                >
                  {/* Pin ground shadow */}
                  <ellipse cx={0} cy={1} rx={5.5} ry={2.4} fill="rgba(25,18,12,0.34)" />
                  {/* Precision crosshair ring */}
                  <circle
                    cx={0}
                    cy={0}
                    r={10}
                    fill="none"
                    stroke={
                      phase === 'REVEAL'
                        ? myRevealResult?.isCorrect
                          ? '#059669'
                          : '#E11D48'
                        : hasAnswered
                          ? '#D97706'
                          : '#DC2626'
                    }
                    strokeOpacity={0.45}
                    strokeWidth={1.25}
                    strokeDasharray="2.5 2"
                  />
                  {/* Tactile pin needle & head */}
                  <line x1={0} y1={0} x2={0} y2={-16} stroke="#3B2F23" strokeWidth={2} strokeLinecap="round" />
                  <circle
                    cx={0}
                    cy={-18}
                    r={7.5}
                    fill={
                      phase === 'REVEAL'
                        ? myRevealResult?.isCorrect
                          ? '#10B981'
                          : '#F43F5E'
                        : hasAnswered
                          ? '#F59E0B'
                          : '#EF4444'
                    }
                    stroke="#FFFDF7"
                    strokeWidth={2}
                  />
                  <circle cx={-2.2} cy={-20.2} r={2} fill="#FFFFFF" fillOpacity={0.7} />
                  {phase === 'REVEAL' && (
                    <g transform="translate(0, -33)">
                      <rect
                        x={-24}
                        y={-11}
                        width={48}
                        height={18}
                        rx={4.5}
                        fill="#16110C"
                        stroke={myRevealResult?.isCorrect ? '#34D399' : '#FB7185'}
                        strokeWidth={1.15}
                      />
                      <text
                        x={0}
                        y={1.5}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="800"
                        fill="#FFFBEB"
                        fontFamily="var(--font-sans), system-ui, sans-serif"
                      >
                        Vous
                      </text>
                    </g>
                  )}
                </g>
              )}
            </g>
          </svg>

          {/* Precision x3 Circular Loupe Overlay (active while dragging pin!) */}
          {loupeState?.active && loupeBox && (
            <div
              aria-hidden="true"
              style={{
                left: `${loupeBox.left}px`,
                top: `${loupeBox.top}px`,
                width: `${loupeBox.size}px`,
                height: `${loupeBox.size}px`,
              }}
              className="pointer-events-none absolute z-30 overflow-hidden rounded-full border-4 border-[#3B2F23] bg-[#DFD7C2] shadow-[0_12px_28px_rgba(0,0,0,0.55)] ring-2 ring-[#F7F0DF]"
            >
              <svg
                viewBox={`0 0 ${loupeBox.size} ${loupeBox.size}`}
                className="h-full w-full"
              >
                <rect x={0} y={0} width={loupeBox.size} height={loupeBox.size} fill="#DFD7C2" />
                <g transform={`translate(${loupeBox.loupeTx}, ${loupeBox.loupeTy}) scale(${loupeBox.loupeZoom})`}>
                  <path
                    d={atlas.graticulePath}
                    fill="none"
                    stroke="#9E8B70"
                    strokeOpacity={0.35}
                    strokeWidth={0.5}
                    vectorEffect="non-scaling-stroke"
                  />
                  {atlas.countries.map((c, idx) => (
                    <path
                      key={c.id || `lc-${idx}`}
                      d={c.d}
                      fill="#F7F0DF"
                      stroke="#6D5C46"
                      strokeWidth={0.95}
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                </g>
                {/* Loupe Crosshair */}
                <line
                  x1={loupeBox.size / 2}
                  y1={12}
                  x2={loupeBox.size / 2}
                  y2={loupeBox.size - 12}
                  stroke="#DC2626"
                  strokeOpacity={0.55}
                  strokeWidth={1}
                />
                <line
                  x1={12}
                  y1={loupeBox.size / 2}
                  x2={loupeBox.size - 12}
                  y2={loupeBox.size / 2}
                  stroke="#DC2626"
                  strokeOpacity={0.55}
                  strokeWidth={1}
                />
                <circle
                  cx={loupeBox.size / 2}
                  cy={loupeBox.size / 2}
                  r={4.5}
                  fill="#EF4444"
                  stroke="#FFFDF7"
                  strokeWidth={1.5}
                />
              </svg>
              <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-[#251D15]/85 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#F7F0DF]">
                ×{(loupeBox.loupeZoom / Math.max(1, view.k)).toFixed(1)}
              </span>
            </div>
          )}

          {/* Top-Left Subtle Paper Tag (Zoom Level or Reveal Country) */}
          <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-md border border-[#6B563E]/50 bg-[#F7F0DF]/92 px-2 py-1 font-mono text-[11px] font-bold text-[#3B2F23] shadow-sm">
              <Compass className="h-3 w-3 text-[#7C5A33]" />
              <span>{view.k.toFixed(1)}×</span>
            </span>
            {phase === 'REVEAL' && revealTargetCountryName && (
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-700/45 bg-emerald-50/95 px-2.5 py-1 text-xs font-extrabold text-emerald-900 shadow-sm">
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span>{revealTargetCountryName}</span>
              </span>
            )}
          </div>

          {/* Top-Right Accessible Zoom & Recenter Controls (>= 44px touch targets on mobile) */}
          <div className="absolute right-2 top-2 z-20 flex flex-col gap-1.5 sm:right-2.5 sm:top-2.5">
            <button
              type="button"
              onClick={() => zoomAtSvgPoint(1.65, MAP_W / 2, MAP_H / 2)}
              aria-label="Zoomer sur la carte"
              title="Zoomer"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#6B563E]/55 bg-[#F7F0DF]/95 text-[#3B2F23] shadow-sm transition-colors hover:bg-[#FFF9EB] active:scale-95 cursor-pointer sm:h-10 sm:w-10"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => zoomAtSvgPoint(1 / 1.65, MAP_W / 2, MAP_H / 2)}
              disabled={view.k <= 1.02}
              aria-label="Dézoomer la carte"
              title="Dézoomer"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#6B563E]/55 bg-[#F7F0DF]/95 text-[#3B2F23] shadow-sm transition-colors hover:bg-[#FFF9EB] active:scale-95 disabled:opacity-45 cursor-pointer disabled:cursor-default sm:h-10 sm:w-10"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (phase === 'REVEAL' && revealTargetCountryId) {
                  setView(computeTargetCountryTransform(atlas, revealTargetCountryId));
                } else {
                  setView({ k: 1, tx: 0, ty: 0 });
                }
              }}
              aria-label={phase === 'REVEAL' ? 'Recentrer sur le pays cible' : 'Vue monde entière'}
              title={phase === 'REVEAL' ? 'Pays cible' : 'Vue monde'}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#6B563E]/55 bg-[#F7F0DF]/95 text-[#3B2F23] shadow-sm transition-colors hover:bg-[#FFF9EB] active:scale-95 cursor-pointer sm:h-10 sm:w-10"
            >
              <LocateFixed className="h-4 w-4" />
            </button>
          </div>

          {/* Hovered Player Pin Callout in REVEAL */}
          {phase === 'REVEAL' && hoveredRevealResult && (
            <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-20 flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-white/15 bg-[#0D111B]/92 px-3 py-1.5 text-xs text-white shadow-lg">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  hoveredRevealResult.isCorrect ? 'bg-emerald-400' : 'bg-rose-400'
                }`}
              />
              <span className="font-semibold">{hoveredRevealResult.nickname}</span>
              <span className="text-slate-500">·</span>
              <span className={hoveredRevealResult.isCorrect ? 'text-emerald-300' : 'text-rose-200'}>
                {hoveredPinTelemetry
                  ? (hoveredPinTelemetry.landedCountryName ?? 'En mer')
                  : hoveredRevealResult.answerText}
              </span>
              {hoveredPinTelemetry && !hoveredPinTelemetry.isInsideTarget && hoveredPinTelemetry.distanceLabel && (
                <>
                  <span className="text-slate-500">·</span>
                  <span className="font-mono font-semibold tabular-nums text-amber-200">
                    {hoveredPinTelemetry.distanceLabel}
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Reveal Telemetry Banner (Zero extra bandwidth — computed locally from loaded atlas) */}
      {phase === 'REVEAL' && (
        <div className="flex flex-col gap-3 rounded-xl border border-white/15 bg-[#080B14]/92 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
          {activePin && revealPinTelemetry ? (
            <div className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                    revealPinTelemetry.isInsideTarget
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                  }`}
                >
                  <MapPin className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <span className="block text-[11px] font-semibold text-slate-400">
                    Votre épingle est tombée ici
                  </span>
                  <span
                    className={`block truncate text-sm font-extrabold sm:text-base ${
                      revealPinTelemetry.isInsideTarget ? 'text-emerald-300' : 'text-rose-200'
                    }`}
                  >
                    {revealPinTelemetry.landedCountryName ?? 'En mer (hors terres)'}
                  </span>
                </div>
              </div>

              <div
                className={`rounded-lg border px-3.5 py-1.5 ${
                  revealPinTelemetry.isInsideTarget
                    ? 'border-emerald-400/35 bg-emerald-500/12'
                    : 'border-amber-400/40 bg-amber-400/12'
                }`}
              >
                <span
                  className={`block text-[11px] font-semibold ${
                    revealPinTelemetry.isInsideTarget ? 'text-emerald-200/85' : 'text-amber-200/90'
                  }`}
                >
                  Distance au pays cible
                </span>
                <span
                  className={`font-display text-lg font-extrabold tabular-nums leading-tight sm:text-xl ${
                    revealPinTelemetry.isInsideTarget ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {revealPinTelemetry.isInsideTarget
                    ? '0 km'
                    : (revealPinTelemetry.distanceLabel ?? '—')}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 text-sm text-slate-300">
              <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
              <span>Aucune épingle posée sur cette manche.</span>
            </div>
          )}

          {activePin && revealPinTelemetry && !revealPinTelemetry.isInsideTarget && (
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setView(
                    computeRevealTrajectoryTransform(
                      atlas,
                      revealTargetCountryId,
                      activePin,
                      false,
                      revealPinTelemetry.arc,
                    ),
                  )
                }
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.07] px-3.5 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-400/55 hover:text-white whitespace-nowrap shrink-0 cursor-pointer sm:min-h-[38px]"
              >
                <Route className="h-3.5 w-3.5 text-amber-300" />
                <span>Voir trajet</span>
              </button>
              <button
                type="button"
                onClick={() => setView(computeTargetCountryTransform(atlas, revealTargetCountryId))}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/12 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 transition-colors hover:border-emerald-400/60 hover:text-white whitespace-nowrap shrink-0 cursor-pointer sm:min-h-[38px]"
              >
                <LocateFixed className="h-3.5 w-3.5 text-emerald-300" />
                <span>Pays cible</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Bottom Action & Precision Guide Bar */}
      {phase === 'QUESTION' && (
        <div className="flex flex-col gap-2.5 rounded-xl border border-white/10 bg-[#080B14]/85 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5 text-xs text-slate-300">
            <MapPin
              className={`h-4 w-4 shrink-0 ${
                hasAnswered
                  ? 'text-amber-400'
                  : activePin
                    ? 'text-rose-400'
                    : 'text-slate-400'
              }`}
            />
            {hasAnswered ? (
              <span>
                Épingle verrouillée{' '}
                {activePin && (
                  <span className="font-mono text-slate-400">({formatCoords(activePin)})</span>
                )}{' '}
                — en attente des autres joueurs...
              </span>
            ) : activePin ? (
              <span className="leading-snug">
                Épingle posée (<span className="font-mono text-amber-200">{formatCoords(activePin)}</span>)
                <span className="text-slate-400">
                  {' '}· Glissez l’épingle pour la loupe ×3 ou validez
                </span>
              </span>
            ) : (
              <span className="leading-snug text-slate-300">
                Touchez ou pincez pour zoomer, puis posez votre épingle avant de valider.
              </span>
            )}
          </div>

          {!hasAnswered && (
            <div className="flex shrink-0 items-center gap-2">
              {activePin && (
                <button
                  type="button"
                  onClick={() => {
                    if (activePin && atlas) {
                      const p = atlas.project([activePin.lng, activePin.lat]);
                      if (p) {
                        const targetK = Math.max(view.k, 4.5);
                        setView(clampTransform(targetK, MAP_W / 2 - p[0] * targetK, MAP_H / 2 - p[1] * targetK));
                      }
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-400/50 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5 text-amber-300" />
                  <span>Zoom épingle</span>
                </button>
              )}

              <button
                type="button"
                disabled={!draftPin}
                onClick={handleConfirmPin}
                className="arcade-btn-amber inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer sm:flex-initial"
              >
                <Send className="h-4 w-4" />
                <span>Valider la position</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
