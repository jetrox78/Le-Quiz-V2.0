import {
  Check,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  Route,
  Send,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  geoCircle,
  geoConicConformal,
  geoContains,
  geoGraticule,
  geoPath,
} from 'd3-geo';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatDistanceKm,
  getFranceCityTierPoints,
  haversineDistanceKm,
} from '../shared/franceCities.ts';
import type {
  MapPinCoords,
  PlayerRoundResult,
  QuestionDifficulty,
  RoomPhase,
} from '../shared/types.ts';
import { isLowPowerDevice } from '../utils/perfMode.ts';

const MAP_W = 960;
const MAP_H = 600;
const MIN_ZOOM = 1;
const MAX_ZOOM = 6;
const DRAG_THRESHOLD_PX = 5;
const EARTH_RADIUS_KM = 6371;

interface DeptEntry {
  code: string;
  name: string;
  d: string;
  feature: Feature<Geometry>;
}

interface FranceAtlas {
  departments: DeptEntry[];
  regionsPath: string;
  graticulePath: string;
  projection: ReturnType<typeof geoConicConformal>;
  pathGen: ReturnType<typeof geoPath>;
  project: (lngLat: [number, number]) => [number, number] | null;
  invert: (xy: [number, number]) => [number, number] | null;
  kmPerPxBase: number;
}

let cachedFranceAtlasPromise: Promise<FranceAtlas> | null = null;

function loadFranceAtlas(): Promise<FranceAtlas> {
  if (cachedFranceAtlasPromise) return cachedFranceAtlasPromise;

  const promise: Promise<FranceAtlas> = Promise.all([
    fetch('/assets/france-departements.geo.json').then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} loading France departments`);
      return r.json() as Promise<FeatureCollection<Geometry>>;
    }),
    fetch('/assets/france-regions.geo.json')
      .then((r) => (r.ok ? (r.json() as Promise<FeatureCollection<Geometry>>) : null))
      .catch(() => null),
  ])
    .then(([deptsFc, regionsFc]): FranceAtlas => {
      // Lambert Conformal Conic tuned to metropolitan France (similar to Lambert-93)
      const projection = geoConicConformal()
        .parallels([44, 49])
        .rotate([-3, 0])
        .fitExtent(
          [
            [52, 26],
            [MAP_W - 52, MAP_H - 26],
          ],
          deptsFc,
        );

      const pathGen = geoPath(projection);
      const departments: DeptEntry[] = [];
      for (const feat of deptsFc.features) {
        const d = pathGen(feat);
        if (!d) continue;
        const props = (feat.properties ?? {}) as Record<string, unknown>;
        const code = String(props['code'] ?? '').trim();
        const name = String(props['nom'] ?? '').trim();
        departments.push({ code, name, d, feature: feat });
      }

      const regionsPath = regionsFc ? pathGen(regionsFc) ?? '' : '';
      const graticule = geoGraticule()
        .extent([
          [-10, 39],
          [15, 53],
        ])
        .step([2, 2]);
      const graticulePath = pathGen(graticule()) ?? '';

      // Compute baseline km per SVG unit around central France (46.5°N, 2.5°E)
      const pA = projection([2.0, 46.5]);
      const pB = projection([3.0, 46.5]);
      const pxDist = pA && pB ? Math.hypot(pB[0] - pA[0], pB[1] - pA[1]) : 1;
      const kmDist = haversineDistanceKm(46.5, 2.0, 46.5, 3.0);
      const kmPerPxBase = pxDist > 0 ? kmDist / pxDist : 1.9;

      return {
        departments,
        regionsPath,
        graticulePath,
        projection,
        pathGen,
        project: (lngLat: [number, number]): [number, number] | null => {
          const out = projection(lngLat);
          if (!out || !Number.isFinite(out[0]) || !Number.isFinite(out[1])) return null;
          return [out[0], out[1]];
        },
        invert: (xy: [number, number]): [number, number] | null => {
          const out = projection.invert?.(xy);
          if (!out || !Number.isFinite(out[0]) || !Number.isFinite(out[1])) return null;
          return [out[0], out[1]];
        },
        kmPerPxBase,
      };
    })
    .catch((err) => {
      cachedFranceAtlasPromise = null;
      throw err;
    });

  cachedFranceAtlasPromise = promise;
  return promise;
}

interface ViewTransform {
  scale: number;
  tx: number;
  ty: number;
}

function clampView(scaleRaw: number, txRaw: number, tyRaw: number): ViewTransform {
  const scale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, scaleRaw));
  if (scale <= 1.001) {
    return { scale: 1, tx: 0, ty: 0 };
  }
  const minTx = MAP_W - MAP_W * scale;
  const minTy = MAP_H - MAP_H * scale;
  const tx = Math.max(minTx, Math.min(0, txRaw));
  const ty = Math.max(minTy, Math.min(0, tyRaw));
  return { scale, tx, ty };
}

function zoomAroundPoint(
  prev: ViewTransform,
  factor: number,
  svgX: number,
  svgY: number,
): ViewTransform {
  const nextScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.scale * factor));
  const ratio = nextScale / prev.scale;
  const nextTx = svgX - (svgX - prev.tx) * ratio;
  const nextTy = svgY - (svgY - prev.ty) * ratio;
  return clampView(nextScale, nextTx, nextTy);
}

function focusViewOnBounds(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  maxZoom = 4.2,
  padPx = 76,
): ViewTransform {
  const spanX = Math.max(24, maxX - minX + padPx * 2);
  const spanY = Math.max(24, maxY - minY + padPx * 2);
  const scale = Math.max(MIN_ZOOM, Math.min(maxZoom, Math.min(MAP_W / spanX, MAP_H / spanY)));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return clampView(scale, MAP_W / 2 - cx * scale, MAP_H / 2 - cy * scale);
}

function pickScaleBarKm(kmPerSvgUnit: number): { km: number; widthSvg: number } {
  const targetPx = 105;
  const rawKm = kmPerSvgUnit * targetPx;
  const steps = [10, 20, 25, 50, 100, 150, 200, 250];
  let best = steps[0];
  for (const s of steps) {
    if (Math.abs(s - rawKm) < Math.abs(best - rawKm)) {
      best = s;
    }
  }
  return { km: best, widthSvg: best / kmPerSvgUnit };
}

function formatCoords(pin: MapPinCoords): string {
  const latStr = `${Math.abs(pin.lat).toFixed(2)}°${pin.lat >= 0 ? 'N' : 'S'}`;
  const lngStr = `${Math.abs(pin.lng).toFixed(2)}°${pin.lng >= 0 ? 'E' : 'O'}`;
  return `${latStr}, ${lngStr}`;
}

interface FranceMapDepartmentsLayerProps {
  departments: DeptEntry[];
  regionsPath: string;
  canInteract: boolean;
  hoveredCode: string;
  landedDeptCode: string;
  targetDeptCode: string;
  isReveal: boolean;
  onHoverCode: (code: string) => void;
}

const FranceMapDepartmentsLayer = React.memo(function FranceMapDepartmentsLayer({
  departments,
  regionsPath,
  canInteract,
  hoveredCode,
  landedDeptCode,
  targetDeptCode,
  isReveal,
  onHoverCode,
}: FranceMapDepartmentsLayerProps) {
  return (
    <g>
      {departments.map((dept) => {
        const isHovered = canInteract && hoveredCode === dept.code;
        const isTargetDept = isReveal && targetDeptCode === dept.code;
        const isLandedDept = isReveal && landedDeptCode === dept.code && landedDeptCode !== targetDeptCode;

        let fill = '#F3EBD8';
        if (isTargetDept) {
          fill = '#CBE8D4';
        } else if (isLandedDept) {
          fill = '#F2D0CE';
        } else if (isHovered) {
          fill = '#E8DAB8';
        }

        return (
          <path
            key={dept.code}
            d={dept.d}
            fill={fill}
            stroke={isTargetDept ? '#15803D' : isLandedDept ? '#B91C1C' : '#9B876C'}
            strokeWidth={isTargetDept || isLandedDept ? 1.1 : 0.65}
            vectorEffect="non-scaling-stroke"
            onPointerEnter={canInteract ? () => onHoverCode(dept.code) : undefined}
            onPointerLeave={canInteract ? () => onHoverCode('') : undefined}
            style={{
              transition: 'fill 110ms ease',
            }}
          />
        );
      })}

      {/* Slightly stronger regional boundaries for instant geographic legibility */}
      {regionsPath && (
        <path
          d={regionsPath}
          fill="none"
          stroke="#5F4D38"
          strokeWidth={1.15}
          strokeOpacity={0.78}
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
        />
      )}
    </g>
  );
});

interface FranceMapPinStageProps {
  questionId: string;
  phase: RoomPhase;
  hasAnswered: boolean;
  streamerMode?: boolean;
  submittedPin?: MapPinCoords | null;
  toleranceKm?: number;
  difficulty?: QuestionDifficulty;
  isClosingSoon?: boolean;
  revealTargetLat?: number;
  revealTargetLng?: number;
  revealTargetDeptCode?: string;
  revealTargetCityName?: string;
  revealPlayerResults?: PlayerRoundResult[];
  currentPlayerId?: string;
  myRevealResult?: PlayerRoundResult | null;
  onUpdateMapDraft?: (questionId: string, pin: MapPinCoords | null) => void;
  onSubmitMapPin?: (pin: MapPinCoords) => void;
}

export const FranceMapPinStage = React.memo(function FranceMapPinStage({
  questionId,
  phase,
  hasAnswered,
  streamerMode = false,
  submittedPin = null,
  toleranceKm = 40,
  difficulty,
  isClosingSoon = false,
  revealTargetLat,
  revealTargetLng,
  revealTargetDeptCode,
  revealTargetCityName,
  revealPlayerResults,
  currentPlayerId,
  myRevealResult,
  onUpdateMapDraft,
  onSubmitMapPin,
}: FranceMapPinStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [atlas, setAtlas] = useState<FranceAtlas | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draftPin, setDraftPin] = useState<MapPinCoords | null>(submittedPin ?? null);
  const [hoveredCode, setHoveredCode] = useState('');
  const [hoveredOpponentId, setHoveredOpponentId] = useState<string | null>(null);
  const [view, setView] = useState<ViewTransform>({ scale: 1, tx: 0, ty: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [outsideWarning, setOutsideWarning] = useState(false);
  const outsideTimerRef = useRef<number | null>(null);
  const isLowPower = useMemo(() => isLowPowerDevice(), []);
  const viewRef = useRef<ViewTransform>(view);
  viewRef.current = view;

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragModeRef = useRef<'none' | 'pan' | 'pinch'>('none');
  const dragRef = useRef<{
    startClientX: number;
    startClientY: number;
    startTx: number;
    startTy: number;
    startScale: number;
    moved: boolean;
    pinchDist: number;
    pinchMidX: number;
    pinchMidY: number;
  }>({
    startClientX: 0,
    startClientY: 0,
    startTx: 0,
    startTy: 0,
    startScale: 1,
    moved: false,
    pinchDist: 0,
    pinchMidX: 0,
    pinchMidY: 0,
  });

  const isReveal = phase === 'REVEAL';
  const canInteract = phase === 'QUESTION' && !hasAnswered;
  const activePin: MapPinCoords | null = isReveal
    ? (myRevealResult?.mapPin ?? submittedPin ?? draftPin)
    : (submittedPin ?? draftPin);

  const hasTargetCoords =
    typeof revealTargetLat === 'number' &&
    typeof revealTargetLng === 'number' &&
    Number.isFinite(revealTargetLat) &&
    Number.isFinite(revealTargetLng);

  useEffect(() => {
    let alive = true;
    loadFranceAtlas()
      .then((loaded) => {
        if (alive) setAtlas(loaded);
      })
      .catch((err) => {
        if (alive) setLoadError(err instanceof Error ? err.message : 'Erreur de chargement de la carte');
      });
    return () => {
      alive = false;
    };
  }, []);

  // Reset per question
  useEffect(() => {
    setDraftPin(submittedPin ?? null);
    setView({ scale: 1, tx: 0, ty: 0 });
    setHoveredCode('');
    setHoveredOpponentId(null);
    setOutsideWarning(false);
  }, [questionId]);

  useEffect(() => {
    return () => {
      if (outsideTimerRef.current !== null) {
        window.clearTimeout(outsideTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (submittedPin) {
      setDraftPin(submittedPin);
    }
  }, [submittedPin]);

  const targetDept = useMemo(() => {
    if (!atlas) return null;
    if (revealTargetDeptCode) {
      const byCode = atlas.departments.find(
        (d) => d.code.toUpperCase() === revealTargetDeptCode.trim().toUpperCase(),
      );
      if (byCode) return byCode;
    }
    if (!hasTargetCoords) return null;
    return (
      atlas.departments.find((d) => geoContains(d.feature, [revealTargetLng!, revealTargetLat!])) ??
      null
    );
  }, [atlas, revealTargetDeptCode, hasTargetCoords, revealTargetLat, revealTargetLng]);

  const landedDept = useMemo(() => {
    if (!atlas || !activePin) return null;
    return atlas.departments.find((d) => geoContains(d.feature, [activePin.lng, activePin.lat])) ?? null;
  }, [atlas, activePin]);

  const targetXY = useMemo(() => {
    if (!atlas || !hasTargetCoords) return null;
    return atlas.project([revealTargetLng!, revealTargetLat!]);
  }, [atlas, hasTargetCoords, revealTargetLat, revealTargetLng]);

  const activePinXY = useMemo(() => {
    if (!atlas || !activePin) return null;
    return atlas.project([activePin.lng, activePin.lat]);
  }, [atlas, activePin]);

  const toleranceCirclePath = useMemo(() => {
    if (!atlas || !isReveal || !hasTargetCoords) return '';
    const radiusDeg = (toleranceKm / EARTH_RADIUS_KM) * (180 / Math.PI);
    const circle = geoCircle().center([revealTargetLng!, revealTargetLat!]).radius(radiusDeg).precision(2)();
    return atlas.pathGen(circle) ?? '';
  }, [atlas, isReveal, hasTargetCoords, revealTargetLat, revealTargetLng, toleranceKm]);

  const revealDistanceKm = useMemo(() => {
    if (typeof myRevealResult?.mapDistanceKm === 'number' && Number.isFinite(myRevealResult.mapDistanceKm)) {
      return myRevealResult.mapDistanceKm;
    }
    if (!activePin || !hasTargetCoords) return null;
    return haversineDistanceKm(revealTargetLat!, revealTargetLng!, activePin.lat, activePin.lng);
  }, [myRevealResult?.mapDistanceKm, activePin, hasTargetCoords, revealTargetLat, revealTargetLng]);

  const isInsideTolerance = useMemo(() => {
    if (typeof myRevealResult?.mapInRadius === 'boolean') return myRevealResult.mapInRadius;
    if (revealDistanceKm !== null) return revealDistanceKm <= toleranceKm;
    return Boolean(myRevealResult?.isCorrect);
  }, [myRevealResult?.mapInRadius, myRevealResult?.isCorrect, revealDistanceKm, toleranceKm]);

  const isDeptMatched = useMemo(() => {
    if (typeof myRevealResult?.mapDeptMatched === 'boolean') return myRevealResult.mapDeptMatched;
    if (targetDept && landedDept) {
      return targetDept.code.toUpperCase() === landedDept.code.toUpperCase();
    }
    return false;
  }, [myRevealResult?.mapDeptMatched, targetDept, landedDept]);

  const scoreTier =
    isInsideTolerance && isDeptMatched
      ? 'both'
      : isInsideTolerance
        ? 'radius'
        : isDeptMatched
          ? 'dept'
          : 'none';

  // Smooth auto-focus during reveal on target city & user's pin
  useEffect(() => {
    if (!isReveal || !atlas || !targetXY) return;
    if (activePinXY) {
      const distPx = Math.hypot(activePinXY[0] - targetXY[0], activePinXY[1] - targetXY[1]);
      if (distPx < 240) {
        setView(
          focusViewOnBounds(
            Math.min(targetXY[0], activePinXY[0]),
            Math.min(targetXY[1], activePinXY[1]),
            Math.max(targetXY[0], activePinXY[0]),
            Math.max(targetXY[1], activePinXY[1]),
            3.2,
            95,
          ),
        );
      } else {
        setView({ scale: 1, tx: 0, ty: 0 });
      }
    } else {
      setView(focusViewOnBounds(targetXY[0] - 48, targetXY[1] - 48, targetXY[0] + 48, targetXY[1] + 48, 2.8, 90));
    }
  }, [isReveal, atlas, targetXY, activePinXY, questionId]);

  const clientToSvg = useCallback((clientX: number, clientY: number): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const scale = Math.min(rect.width / MAP_W, rect.height / MAP_H);
    const renderedW = MAP_W * scale;
    const renderedH = MAP_H * scale;
    const offsetX = (rect.width - renderedW) / 2;
    const offsetY = (rect.height - renderedH) / 2;
    return [(clientX - rect.left - offsetX) / scale, (clientY - rect.top - offsetY) / scale];
  }, []);

  const svgToGeo = useCallback(
    (svgX: number, svgY: number): MapPinCoords | null => {
      if (!atlas) return null;
      const mapX = (svgX - view.tx) / view.scale;
      const mapY = (svgY - view.ty) / view.scale;
      const inv = atlas.invert([mapX, mapY]);
      if (!inv) return null;
      const [lng, lat] = inv;
      if (lat < 40 || lat > 52.5 || lng < -6.5 || lng > 11.5) return null;
      return {
        lat: Math.round(lat * 1000) / 1000,
        lng: Math.round(lng * 1000) / 1000,
      };
    },
    [atlas, view],
  );

  const triggerOutsideWarning = useCallback(() => {
    setOutsideWarning(true);
    if (outsideTimerRef.current !== null) {
      window.clearTimeout(outsideTimerRef.current);
    }
    outsideTimerRef.current = window.setTimeout(() => {
      setOutsideWarning(false);
      outsideTimerRef.current = null;
    }, 1800);
  }, []);

  const placePinAtClient = useCallback(
    (clientX: number, clientY: number) => {
      if (!canInteract || !atlas) return;
      const svgPt = clientToSvg(clientX, clientY);
      if (!svgPt) return;
      const geo = svgToGeo(svgPt[0], svgPt[1]);
      if (!geo) {
        triggerOutsideWarning();
        return;
      }
      const insideFrance = atlas.departments.some((d) => geoContains(d.feature, [geo.lng, geo.lat]));
      if (!insideFrance) {
        triggerOutsideWarning();
        return;
      }
      setOutsideWarning(false);
      if (outsideTimerRef.current !== null) {
        window.clearTimeout(outsideTimerRef.current);
        outsideTimerRef.current = null;
      }
      setDraftPin(geo);
      onUpdateMapDraft?.(questionId, geo);
    },
    [canInteract, atlas, clientToSvg, svgToGeo, questionId, onUpdateMapDraft, triggerOutsideWarning],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }

      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pointers = Array.from(pointersRef.current.values());
      const cur = viewRef.current;

      if (pointers.length >= 2) {
        dragModeRef.current = 'pinch';
        setIsDragging(true);
        const dx = pointers[1].x - pointers[0].x;
        const dy = pointers[1].y - pointers[0].y;
        const midClientX = (pointers[0].x + pointers[1].x) / 2;
        const midClientY = (pointers[0].y + pointers[1].y) / 2;
        const svgMid = clientToSvg(midClientX, midClientY) ?? [MAP_W / 2, MAP_H / 2];
        dragRef.current = {
          startClientX: midClientX,
          startClientY: midClientY,
          startTx: cur.tx,
          startTy: cur.ty,
          startScale: cur.scale,
          moved: true,
          pinchDist: Math.max(10, Math.hypot(dx, dy)),
          pinchMidX: svgMid[0],
          pinchMidY: svgMid[1],
        };
        return;
      }

      dragModeRef.current = 'pan';
      dragRef.current = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        startTx: cur.tx,
        startTy: cur.ty,
        startScale: cur.scale,
        moved: false,
        pinchDist: 0,
        pinchMidX: 0,
        pinchMidY: 0,
      };
    },
    [clientToSvg],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!pointersRef.current.has(e.pointerId)) return;
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pointers = Array.from(pointersRef.current.values());

      if (dragModeRef.current === 'pinch' && pointers.length >= 2) {
        const dx = pointers[1].x - pointers[0].x;
        const dy = pointers[1].y - pointers[0].y;
        const dist = Math.max(10, Math.hypot(dx, dy));
        const midClientX = (pointers[0].x + pointers[1].x) / 2;
        const midClientY = (pointers[0].y + pointers[1].y) / 2;
        const svgMid = clientToSvg(midClientX, midClientY);
        if (!svgMid) return;

        const d = dragRef.current;
        const scaleFactor = dist / d.pinchDist;
        const nextScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, d.startScale * scaleFactor));
        const startMapX = (d.pinchMidX - d.startTx) / d.startScale;
        const startMapY = (d.pinchMidY - d.startTy) / d.startScale;
        const next = clampView(nextScale, svgMid[0] - startMapX * nextScale, svgMid[1] - startMapY * nextScale);
        viewRef.current = next;
        setView(next);
        return;
      }

      if (dragModeRef.current !== 'pan') return;
      const drag = dragRef.current;
      const dxClient = e.clientX - drag.startClientX;
      const dyClient = e.clientY - drag.startClientY;
      if (!drag.moved && Math.hypot(dxClient, dyClient) < DRAG_THRESHOLD_PX) return;
      drag.moved = true;
      setIsDragging(true);

      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const fitScale = Math.min(rect.width / MAP_W, rect.height / MAP_H) || 1;
      const next = clampView(drag.startScale, drag.startTx + dxClient / fitScale, drag.startTy + dyClient / fitScale);
      viewRef.current = next;
      setView(next);
    },
    [clientToSvg],
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const mode = dragModeRef.current;
      const moved = dragRef.current.moved;
      pointersRef.current.delete(e.pointerId);
      try {
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }

      if (mode === 'pan' && !moved && e.type === 'pointerup' && canInteract) {
        placePinAtClient(e.clientX, e.clientY);
      }

      if (pointersRef.current.size === 0) {
        dragModeRef.current = 'none';
        setIsDragging(false);
      } else if (pointersRef.current.size === 1) {
        const remaining = Array.from(pointersRef.current.values())[0];
        const cur = viewRef.current;
        dragModeRef.current = 'pan';
        dragRef.current = {
          startClientX: remaining.x,
          startClientY: remaining.y,
          startTx: cur.tx,
          startTy: cur.ty,
          startScale: cur.scale,
          moved: true,
          pinchDist: 0,
          pinchMidX: 0,
          pinchMidY: 0,
        };
      }
    },
    [canInteract, placePinAtClient],
  );

  // Native non-passive wheel listener so scrolling over the map zooms smoothly
  // without scrolling the browser page/tab (React's synthetic onWheel is passive).
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !atlas) return;

    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const svgPt = clientToSvg(e.clientX, e.clientY);
      if (!svgPt) return;

      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 16;
      else if (e.deltaMode === 2) dy *= 240;
      if (dy === 0) return;

      const clampedDy = Math.max(-180, Math.min(180, dy));
      const factor = Math.exp(-clampedDy * 0.0022);
      setView((prev) => zoomAroundPoint(prev, factor, svgPt[0], svgPt[1]));
    };

    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onNativeWheel);
    };
  }, [atlas, clientToSvg]);

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const svgPt = clientToSvg(e.clientX, e.clientY);
      if (!svgPt) return;
      setView((prev) => zoomAroundPoint(prev, 1.85, svgPt[0], svgPt[1]));
    },
    [clientToSvg],
  );

  const handleZoomIn = useCallback(() => {
    setView((prev) => zoomAroundPoint(prev, 1.5, MAP_W / 2, MAP_H / 2));
  }, []);

  const handleZoomOut = useCallback(() => {
    setView((prev) => zoomAroundPoint(prev, 1 / 1.5, MAP_W / 2, MAP_H / 2));
  }, []);

  const handleResetView = useCallback(() => {
    setView({ scale: 1, tx: 0, ty: 0 });
  }, []);

  const handleSubmit = useCallback(() => {
    if (!canInteract || !draftPin || !onSubmitMapPin) return;
    onSubmitMapPin(draftPin);
  }, [canInteract, draftPin, onSubmitMapPin]);

  const opponentPins = useMemo(() => {
    if (!isReveal || !atlas || !revealPlayerResults) return [];
    return revealPlayerResults
      .filter((r) => r.playerId !== currentPlayerId && r.mapPin)
      .slice(0, 60)
      .map((r) => {
        const xy = atlas.project([r.mapPin!.lng, r.mapPin!.lat]);
        if (!xy) return null;
        return { result: r, x: xy[0], y: xy[1] };
      })
      .filter((item): item is { result: PlayerRoundResult; x: number; y: number } => item !== null);
  }, [isReveal, atlas, revealPlayerResults, currentPlayerId]);

  const hoveredOpponent = useMemo(() => {
    if (!hoveredOpponentId) return null;
    return opponentPins.find((p) => p.result.playerId === hoveredOpponentId) ?? null;
  }, [hoveredOpponentId, opponentPins]);

  const scaleBar = useMemo(() => {
    if (!atlas) return null;
    return pickScaleBarKm(atlas.kmPerPxBase / view.scale);
  }, [atlas, view.scale]);

  const handleHoverCode = useCallback((code: string) => {
    setHoveredCode(code);
  }, []);

  if (loadError) {
    return (
      <div className="mt-4 flex h-[340px] flex-col items-center justify-center rounded-xl border border-rose-500/30 bg-[#1B1612] px-6 text-center text-sm text-rose-200">
        <MapPin className="mb-2 h-6 w-6 text-rose-400" />
        <p className="font-semibold">Impossible de charger la carte de France</p>
        <p className="mt-1 text-xs text-rose-300/80">{loadError}</p>
      </div>
    );
  }

  return (
    <div className="mt-3 space-y-2.5 sm:mt-4">
      <div className="relative overflow-hidden rounded-xl border border-[#6B563E]/60 bg-[#DFD7C2] shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
        {/* Top-left Precision Rule Tag */}
        <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 flex max-w-[calc(100%-68px)] items-center gap-1.5 rounded-lg border border-[#5B4935]/40 bg-[#F8F3E6]/92 px-2.5 py-1 text-[11px] font-semibold text-[#3C3022] shadow-[0_1px_2px_rgba(0,0,0,0.18)] sm:left-3 sm:top-3 sm:gap-2">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#B91C1C]" />
          <span className="shrink-0 font-mono tabular-nums">≤ {toleranceKm} km</span>
          <span className="shrink-0 text-[#8D7A61]" aria-hidden="true">·</span>
          <span className="truncate">Dépt. = bonus max</span>
        </div>

        {/* Zoom Controls */}
        <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5 sm:gap-1">
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoomer"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-[#5B4935]/40 bg-[#F8F3E6]/92 text-[#3C3022] shadow-[0_1px_2px_rgba(0,0,0,0.2)] transition-colors hover:bg-white active:translate-y-px sm:h-8 sm:w-8"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Dézoomer"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-[#5B4935]/40 bg-[#F8F3E6]/92 text-[#3C3022] shadow-[0_1px_2px_rgba(0,0,0,0.2)] transition-colors hover:bg-white active:translate-y-px sm:h-8 sm:w-8"
          >
            <Minus className="h-4 w-4" />
          </button>
          {view.scale > 1.05 && (
            <button
              type="button"
              onClick={handleResetView}
              aria-label="Réinitialiser la vue"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-[#5B4935]/40 bg-[#F8F3E6]/92 text-[#3C3022] shadow-[0_1px_2px_rgba(0,0,0,0.2)] transition-colors hover:bg-white active:translate-y-px sm:h-8 sm:w-8"
            >
              <LocateFixed className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            </button>
          )}
        </div>

        {/* Interactive SVG Atlas */}
        <div
          ref={containerRef}
          className="aspect-[16/10] w-full max-h-[520px] select-none touch-none overscroll-contain"
        >
          {!atlas ? (
            <div className="flex h-full w-full items-center justify-center text-sm font-medium text-[#5B4935]">
              Chargement de la carte de France…
            </div>
          ) : (
            <svg
              ref={svgRef}
              viewBox={`0 0 ${MAP_W} ${MAP_H}`}
              role="img"
              aria-label="Carte des villes de France interactive"
              className={`h-full w-full ${
                isDragging
                  ? 'cursor-grabbing'
                  : canInteract && hoveredCode
                    ? 'cursor-crosshair'
                    : 'cursor-grab'
              }`}
              style={{ touchAction: 'none' }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onDoubleClick={handleDoubleClick}
            >
              {/* Warm archival sea backdrop */}
              <rect x={0} y={0} width={MAP_W} height={MAP_H} fill="#DFD7C2" />

              {/* Zoomable / Pannable Map Group */}
              <g transform={`translate(${view.tx}, ${view.ty}) scale(${view.scale})`}>
                {/* Graticule lines */}
                <path
                  d={atlas.graticulePath}
                  fill="none"
                  stroke="#9E8B70"
                  strokeOpacity={0.32}
                  strokeWidth={0.55}
                  vectorEffect="non-scaling-stroke"
                />

                {/* Soft coastal drop shadow halo underneath France (desktop only to keep mobile pinch 60fps) */}
                {!isLowPower && (
                  <g transform="translate(1.5, 2.5)" opacity={0.18} pointerEvents="none">
                    {atlas.departments.map((dept) => (
                      <path key={`sh-${dept.code}`} d={dept.d} fill="#4D3E2B" />
                    ))}
                  </g>
                )}

                {/* All 96 Metropolitan Departments + Region borders */}
                <FranceMapDepartmentsLayer
                  departments={atlas.departments}
                  regionsPath={atlas.regionsPath}
                  canInteract={canInteract}
                  hoveredCode={hoveredCode}
                  landedDeptCode={landedDept?.code ?? ''}
                  targetDeptCode={targetDept?.code ?? ''}
                  isReveal={isReveal}
                  onHoverCode={handleHoverCode}
                />

                {/* Reveal: True-to-scale tolerance radius ring */}
                {isReveal && toleranceCirclePath && (
                  <path
                    d={toleranceCirclePath}
                    fill="#10B981"
                    fillOpacity={0.22}
                    stroke="#047857"
                    strokeWidth={1.6}
                    strokeDasharray="5 3"
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="none"
                  />
                )}

                {/* Reveal: Distance trajectory line between player pin and target city */}
                {isReveal && targetXY && activePinXY && (
                  <line
                    x1={activePinXY[0]}
                    y1={activePinXY[1]}
                    x2={targetXY[0]}
                    y2={targetXY[1]}
                    stroke={isInsideTolerance ? '#047857' : '#B91C1C'}
                    strokeWidth={1.8}
                    strokeDasharray={isInsideTolerance ? '3 3' : '6 4'}
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="none"
                  />
                )}

                {/* Opponent Pins (Reveal mode) */}
                {isReveal &&
                  opponentPins.map(({ result, x, y }) => {
                    const isHovered = hoveredOpponentId === result.playerId;
                    const invScale = 1 / view.scale;
                    return (
                      <g
                        key={result.playerId}
                        transform={`translate(${x}, ${y}) scale(${invScale})`}
                        onPointerEnter={() => setHoveredOpponentId(result.playerId)}
                        onPointerLeave={() => setHoveredOpponentId(null)}
                        style={{ cursor: 'pointer' }}
                      >
                        <circle
                          cx={0}
                          cy={0}
                          r={isHovered ? 6 : 4.2}
                          fill={result.isCorrect ? '#10B981' : '#E11D48'}
                          stroke="#FFFFFF"
                          strokeWidth={1.3}
                          fillOpacity={0.92}
                        />
                      </g>
                    );
                  })}

                {/* Target City Pin & Label (Reveal mode) */}
                {isReveal && targetXY && (
                  <g
                    transform={`translate(${targetXY[0]}, ${targetXY[1]}) scale(${1 / view.scale})`}
                    pointerEvents="none"
                  >
                    <circle
                      cx={0}
                      cy={0}
                      r={7}
                      fill="#059669"
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    />
                    <circle cx={0} cy={0} r={2.2} fill="#FFFFFF" />
                    {revealTargetCityName && (
                      <g transform="translate(0, -16)">
                        <rect
                          x={-Math.max(36, revealTargetCityName.length * 4 + 14)}
                          y={-15}
                          width={Math.max(72, revealTargetCityName.length * 8 + 28)}
                          height={21}
                          rx={5}
                          fill="#064E3B"
                          fillOpacity={0.94}
                          stroke="#A7F3D0"
                          strokeWidth={1}
                        />
                        <text
                          x={0}
                          y={-1}
                          textAnchor="middle"
                          fontSize="11.5"
                          fontWeight="700"
                          fill="#ECFDF5"
                          fontFamily="system-ui, sans-serif"
                        >
                          {revealTargetCityName}
                        </text>
                      </g>
                    )}
                  </g>
                )}

                {/* Player's Own Tactile Pushpin */}
                {activePinXY && (
                  <g
                    transform={`translate(${activePinXY[0]}, ${activePinXY[1]}) scale(${1 / view.scale})`}
                    pointerEvents="none"
                  >
                    <ellipse cx={0} cy={0} rx={5.5} ry={2.4} fill="rgba(0,0,0,0.28)" />
                    <line
                      x1={0}
                      y1={0}
                      x2={0}
                      y2={-18}
                      stroke="#2B2118"
                      strokeWidth={2.2}
                      strokeLinecap="round"
                    />
                    <circle
                      cx={0}
                      cy={-21}
                      r={7.5}
                      fill={
                        isReveal
                          ? scoreTier === 'both'
                            ? '#10B981'
                            : scoreTier === 'radius' || scoreTier === 'dept'
                              ? '#F59E0B'
                              : '#DC2626'
                          : hasAnswered
                            ? '#F59E0B'
                            : '#DC2626'
                      }
                      stroke="#FFFBEB"
                      strokeWidth={2}
                    />
                    <circle cx={-2.2} cy={-23.2} r={1.8} fill="#FFFFFF" fillOpacity={0.65} />
                  </g>
                )}

                {/* Hovered Opponent Tooltip (Reveal mode) */}
                {isReveal && hoveredOpponent && (
                  <g
                    transform={`translate(${hoveredOpponent.x}, ${hoveredOpponent.y - 16 / view.scale}) scale(${1 / view.scale})`}
                    pointerEvents="none"
                  >
                    <rect
                      x={-68}
                      y={-22}
                      width={136}
                      height={22}
                      rx={5}
                      fill="#090C15"
                      fillOpacity={0.94}
                      stroke="rgba(255,255,255,0.2)"
                      strokeWidth={1}
                    />
                    <text
                      x={0}
                      y={-7.5}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="600"
                      fill="#F8FAFC"
                      fontFamily="system-ui, sans-serif"
                    >
                      {hoveredOpponent.result.nickname.slice(0, 14)}
                      {typeof hoveredOpponent.result.mapDistanceKm === 'number'
                        ? ` · ${Math.round(hoveredOpponent.result.mapDistanceKm)} km`
                        : ''}
                    </text>
                  </g>
                )}
              </g>

              {/* Engraved Compass Rose (Bottom-Left) */}
              <g transform="translate(64, 536)" opacity={0.58} pointerEvents="none" aria-hidden="true">
                <circle cx={0} cy={0} r={18} fill="none" stroke="#6B5943" strokeWidth={0.8} />
                <circle cx={0} cy={0} r={13} fill="none" stroke="#6B5943" strokeWidth={0.5} strokeDasharray="2 2" />
                <path
                  d="M0 -16 L3.2 -3.2 L16 0 L3.2 3.2 L0 16 L-3.2 3.2 L-16 0 L-3.2 -3.2 Z"
                  fill="#8C765A"
                  fillOpacity={0.28}
                  stroke="#6B5943"
                  strokeWidth={0.8}
                />
                <path d="M0 -16 L3.2 -3.2 L0 0 L-3.2 -3.2 Z" fill="#B91C1C" fillOpacity={0.7} />
                <text x={0} y={-20} textAnchor="middle" fontSize="8" fontWeight="700" fill="#5A4935" fontFamily="serif">
                  N
                </text>
              </g>

              {/* Dynamic Geographic Scale Bar (Bottom-Right) */}
              {scaleBar && (
                <g transform={`translate(${MAP_W - 36 - scaleBar.widthSvg}, ${MAP_H - 28})`} pointerEvents="none">
                  <rect
                    x={-8}
                    y={-18}
                    width={scaleBar.widthSvg + 16}
                    height={26}
                    rx={4}
                    fill="#F8F3E6"
                    fillOpacity={0.86}
                    stroke="#6B5943"
                    strokeOpacity={0.32}
                    strokeWidth={0.8}
                  />
                  <line x1={0} y1={0} x2={scaleBar.widthSvg} y2={0} stroke="#3C3022" strokeWidth={2} />
                  <line x1={0} y1={-5} x2={0} y2={2} stroke="#3C3022" strokeWidth={1.6} />
                  <line
                    x1={scaleBar.widthSvg}
                    y1={-5}
                    x2={scaleBar.widthSvg}
                    y2={2}
                    stroke="#3C3022"
                    strokeWidth={1.6}
                  />
                  <text
                    x={scaleBar.widthSvg / 2}
                    y={-5}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="#3C3022"
                    fontFamily="monospace"
                  >
                    {scaleBar.km} km
                  </text>
                </g>
              )}

              {/* Subtle Closing-Soon Border Cue */}
              {isClosingSoon && phase === 'QUESTION' && !hasAnswered && (
                <rect
                  x={1.5}
                  y={1.5}
                  width={MAP_W - 3}
                  height={MAP_H - 3}
                  rx={4}
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth={3}
                  strokeOpacity={0.75}
                  pointerEvents="none"
                />
              )}
            </svg>
          )}
        </div>
      </div>

      {/* Bottom Reveal Telemetry Banner */}
      {isReveal && (
        <div className="flex flex-col gap-3 rounded-xl border border-white/15 bg-[#080B14]/92 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
          {activePin ? (
            <div className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                    scoreTier === 'both'
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                      : scoreTier === 'radius' || scoreTier === 'dept'
                        ? 'border-amber-400/40 bg-amber-500/15 text-amber-300'
                        : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                  }`}
                >
                  <MapPin className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <span className="block text-[11px] font-semibold text-slate-400">
                    Département pointé
                  </span>
                  <span
                    className={`block truncate text-sm font-extrabold sm:text-base ${
                      isDeptMatched ? 'text-emerald-300' : 'text-rose-200'
                    }`}
                  >
                    {landedDept ? `${landedDept.name} (${landedDept.code})` : 'En mer / hors frontières'}
                  </span>
                </div>
              </div>

              <div
                className={`rounded-lg border px-3.5 py-1.5 ${
                  isInsideTolerance
                    ? 'border-emerald-400/35 bg-emerald-500/12'
                    : 'border-white/12 bg-white/[0.04]'
                }`}
              >
                <span
                  className={`block text-[11px] font-semibold ${
                    isInsideTolerance ? 'text-emerald-200/85' : 'text-slate-400'
                  }`}
                >
                  Distance (zone : {toleranceKm} km)
                </span>
                <span
                  className={`font-mono text-lg font-extrabold tabular-nums leading-tight sm:text-xl ${
                    isInsideTolerance ? 'text-emerald-300' : 'text-slate-100'
                  }`}
                >
                  {revealDistanceKm !== null ? formatDistanceKm(revealDistanceKm) : '—'}
                </span>
              </div>

              {(() => {
                const tierPts = getFranceCityTierPoints(difficulty);
                const earnedPts = myRevealResult?.pointsEarned ?? 0;
                const displayPts =
                  scoreTier === 'both'
                    ? earnedPts > 0
                      ? earnedPts
                      : tierPts.fullBase
                    : scoreTier === 'radius'
                      ? earnedPts > 0
                        ? earnedPts
                        : tierPts.radiusOnly
                      : scoreTier === 'dept'
                        ? earnedPts > 0
                          ? earnedPts
                          : tierPts.deptOnly
                        : 0;
                return (
                  <div className="flex items-center gap-3">
                    <div className="flex flex-col gap-1 text-xs font-semibold">
                      <span
                        className={`inline-flex items-center gap-1.5 ${
                          isInsideTolerance ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        {isInsideTolerance ? (
                          <Check className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <X className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>Périmètre ≤ {toleranceKm} km</span>
                        {scoreTier === 'radius' && (
                          <span className="font-mono tabular-nums text-amber-300">
                            (+{displayPts} points)
                          </span>
                        )}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 ${
                          isDeptMatched ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        {isDeptMatched ? (
                          <Check className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <X className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>
                          Bon département
                          {targetDept ? ` (${targetDept.code})` : ''}
                        </span>
                        {scoreTier === 'dept' && (
                          <span className="font-mono tabular-nums text-amber-300">
                            (+{displayPts} points)
                          </span>
                        )}
                      </span>
                    </div>

                    {scoreTier === 'both' && (
                      <div className="flex items-center border-l border-emerald-400/35 pl-3">
                        <span className="font-mono text-sm font-extrabold tabular-nums text-emerald-300 whitespace-nowrap">
                          +{displayPts} points
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          ) : (
            <div className="flex items-center gap-2.5 text-sm text-slate-300">
              <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
              <span>Aucune épingle posée sur cette manche.</span>
            </div>
          )}

          {atlas && targetXY && (
            <div className="flex shrink-0 items-center gap-2">
              {activePinXY && scoreTier !== 'both' && (
                <button
                  type="button"
                  onClick={() =>
                    setView(
                      focusViewOnBounds(
                        Math.min(targetXY[0], activePinXY[0]),
                        Math.min(targetXY[1], activePinXY[1]),
                        Math.max(targetXY[0], activePinXY[0]),
                        Math.max(targetXY[1], activePinXY[1]),
                        3.5,
                        88,
                      ),
                    )
                  }
                  className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.07] px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 text-slate-100 transition-colors hover:border-amber-400/55 hover:text-white sm:min-h-[38px]"
                >
                  <Route className="h-3.5 w-3.5 text-amber-300" />
                  <span>Voir trajet</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setView(
                    focusViewOnBounds(
                      targetXY[0] - 42,
                      targetXY[1] - 42,
                      targetXY[0] + 42,
                      targetXY[1] + 42,
                      3.8,
                      85,
                    ),
                  )
                }
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/12 px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 text-emerald-200 transition-colors hover:border-emerald-400/60 hover:text-white sm:min-h-[38px]"
              >
                <LocateFixed className="h-3.5 w-3.5 text-emerald-300" />
                <span>Ville cible</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Bottom Action & Precision Guide Bar (QUESTION phase) */}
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
                  <span className="font-mono tabular-nums text-slate-400">
                    ({formatCoords(activePin)})
                  </span>
                )}{' '}
                · en attente des autres joueurs...
              </span>
            ) : outsideWarning ? (
              <span className="text-amber-300 font-medium">
                <span className="sm:hidden">Touche à l’intérieur de la France pour poser ton épingle.</span>
                <span className="hidden sm:inline">Clique à l’intérieur de la France pour poser ton épingle.</span>
              </span>
            ) : activePin ? (
              <span>
                Épingle placée{' '}
                <span className="font-mono tabular-nums text-slate-400">
                  ({formatCoords(activePin)})
                </span>{' '}
                <span className="sm:hidden">· touche ailleurs pour ajuster</span>
                <span className="hidden sm:inline">· clique ailleurs en France pour ajuster</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <ZoomIn className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="sm:hidden">Pince pour zoomer, puis touche la France pour placer ton épingle.</span>
                <span className="hidden sm:inline">Clique en France pour placer ton épingle (molette pour zoomer).</span>
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!canInteract || !draftPin}
            onClick={handleSubmit}
            className={`inline-flex min-h-[48px] w-full shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:min-h-[42px] sm:w-auto ${
              hasAnswered
                ? 'cursor-default border border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                : !draftPin
                  ? 'cursor-not-allowed border border-white/10 bg-white/[0.04] text-slate-500'
                  : streamerMode
                    ? 'launch-btn-twitch cursor-pointer'
                    : 'launch-btn-amber cursor-pointer'
            }`}
          >
            {hasAnswered ? (
              <>
                <Check className="h-4 w-4" />
                <span>Position envoyée</span>
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                <span>Valider l&apos;épingle</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
});
