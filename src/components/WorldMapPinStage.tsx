import { Check, Compass, LocateFixed, MapPin, Minus, Plus, Route, Send, ZoomIn } from 'lucide-react';
import { geoBounds, geoContains, geoGraticule10, geoInterpolate, geoNaturalEarth1, geoPath } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon, Position } from 'geojson';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { getFrenchCountryName } from '../shared/countryNamesFr.ts';
import type { MapPinCoords, PlayerRoundResult, RoomPhase } from '../shared/types.ts';

interface CountryShape {
  id: string;
  rawName: string;
  d: string;
  feature: Feature<Geometry>;
  svgBounds: [[number, number], [number, number]];
}

interface WorldAtlasData {
  spherePath: string;
  graticulePath: string;
  countries: CountryShape[];
  byId: Map<string, CountryShape>;
  project: (lngLat: [number, number]) => [number, number] | null;
  invert: (xy: [number, number]) => [number, number] | null;
  renderGeodesicLine: (from: [number, number], to: [number, number]) => string;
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
      const spherePath = pathGen({ type: 'Sphere' }) || '';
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
        renderGeodesicLine: (from, to) =>
          pathGen({
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [from, to],
            },
          }) || '',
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
    !Number.isFinite(y1) ||
    x1 - x0 > MAP_W * 0.72
  ) {
    return { k: 1, tx: 0, ty: 0 };
  }

  const ux0 = Math.min(x0, pinSvg[0]);
  const ux1 = Math.max(x1, pinSvg[0]);
  const uy0 = Math.min(y0, pinSvg[1]);
  const uy1 = Math.max(y1, pinSvg[1]);
  const bw = Math.max(24, ux1 - ux0);
  const bh = Math.max(24, uy1 - uy0);

  if (bw > MAP_W * 0.76 || bh > MAP_H * 0.78) {
    return { k: 1, tx: 0, ty: 0 };
  }

  const cx = (ux0 + ux1) / 2;
  const cy = (uy0 + uy1) / 2 - 5;
  const desiredScale = Math.min((MAP_W * 0.62) / bw, (MAP_H * 0.58) / bh);
  const k = Math.max(1, Math.min(6.5, desiredScale));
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
  geodesicPathD: string;
  midpointSvg: [number, number] | null;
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
      geodesicPathD: '',
      midpointSvg: null,
    };
  }

  const closest = targetShape ? closestPointOnFeature(targetShape.feature, pinPt) : null;
  const nearestTargetLngLat = closest?.nearestLngLat ?? null;
  const nearestTargetSvg = nearestTargetLngLat ? atlas.project(nearestTargetLngLat) : null;
  const geodesicPathD = nearestTargetLngLat
    ? atlas.renderGeodesicLine(pinPt, nearestTargetLngLat)
    : '';
  const midpointLngLat = nearestTargetLngLat
    ? geoInterpolate(pinPt, nearestTargetLngLat)(0.5)
    : null;
  const midpointSvg = midpointLngLat ? atlas.project(midpointLngLat) : null;

  return {
    isInsideTarget: false,
    landedCountryKey,
    landedCountryName,
    distanceKm: closest ? closest.distanceKm : null,
    distanceLabel: closest ? formatDistanceKm(closest.distanceKm) : null,
    nearestTargetLngLat,
    nearestTargetSvg,
    geodesicPathD,
    midpointSvg,
  };
}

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

  // Auto-focus reveal camera once when entering REVEAL (frames pin + target if missed)
  useEffect(() => {
    if (phase !== 'REVEAL' || !atlas || !revealTargetCountryId) return;
    const frameKey = `${questionId}:${revealTargetCountryId}:${activePin ? `${activePin.lat},${activePin.lng}` : 'none'}:${myRevealResult?.isCorrect ? '1' : '0'}`;
    if (revealAutoFramedKeyRef.current === frameKey) return;
    revealAutoFramedKeyRef.current = frameKey;
    setLoupeState(null);
    setView(
      computeRevealTrajectoryTransform(
        atlas,
        revealTargetCountryId,
        activePin,
        Boolean(myRevealResult?.isCorrect),
      ),
    );
  }, [phase, atlas, questionId, revealTargetCountryId, activePin, myRevealResult?.isCorrect]);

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

  const showMapMidpointBadge = useMemo(() => {
    if (!revealPinTelemetry?.midpointSvg || !activePinSvg || !revealPinTelemetry.nearestTargetSvg) {
      return false;
    }
    const screenDist = Math.hypot(
      (activePinSvg[0] - revealPinTelemetry.nearestTargetSvg[0]) * view.k,
      (activePinSvg[1] - revealPinTelemetry.nearestTargetSvg[1]) * view.k,
    );
    return screenDist >= 82;
  }, [revealPinTelemetry, activePinSvg, view.k]);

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

              {/* Geodesic Distance Line between Pin and Nearest Target Border (Reveal Mode) */}
              {phase === 'REVEAL' &&
                revealPinTelemetry &&
                !revealPinTelemetry.isInsideTarget &&
                revealPinTelemetry.geodesicPathD && (
                  <g pointerEvents="none">
                    <g clipPath={`url(#world-sphere-clip-${questionId})`}>
                      <path
                        d={revealPinTelemetry.geodesicPathD}
                        fill="none"
                        stroke="#FFFDF7"
                        strokeOpacity={0.78}
                        strokeWidth={3.2}
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                      />
                      <path
                        d={revealPinTelemetry.geodesicPathD}
                        fill="none"
                        stroke="#B91C1C"
                        strokeWidth={1.8}
                        strokeDasharray="5 4"
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    </g>
                    {revealPinTelemetry.nearestTargetSvg && (
                      <g
                        transform={`translate(${revealPinTelemetry.nearestTargetSvg[0]}, ${revealPinTelemetry.nearestTargetSvg[1]}) scale(${1 / view.k})`}
                      >
                        <circle
                          cx={0}
                          cy={0}
                          r={4.2}
                          fill="#10B981"
                          stroke="#FFFDF7"
                          strokeWidth={1.6}
                        />
                      </g>
                    )}
                    {showMapMidpointBadge &&
                      revealPinTelemetry.midpointSvg &&
                      revealPinTelemetry.distanceLabel && (() => {
                        const text =
                          revealPinTelemetry.distanceLabel.length <= 10
                            ? revealPinTelemetry.distanceLabel
                            : revealPinTelemetry.distanceLabel;
                        const badgeW = Math.max(72, text.length * 9.5 + 20);
                        return (
                          <g
                            transform={`translate(${revealPinTelemetry.midpointSvg[0]}, ${revealPinTelemetry.midpointSvg[1]}) scale(${1 / view.k})`}
                          >
                            <rect
                              x={-badgeW / 2}
                              y={-14}
                              width={badgeW}
                              height={26}
                              rx={5}
                              fill="rgba(16, 13, 10, 0.94)"
                              stroke="#F59E0B"
                              strokeWidth={1.3}
                            />
                            <text
                              x={0}
                              y={3.5}
                              textAnchor="middle"
                              fontSize="14.5"
                              fontWeight="800"
                              fill="#FEF3C7"
                              fontFamily="var(--font-sans), system-ui, sans-serif"
                            >
                              {text}
                            </text>
                          </g>
                        );
                      })()}
                  </g>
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
