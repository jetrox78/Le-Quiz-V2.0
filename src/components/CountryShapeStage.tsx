import { geoBounds, geoCentroid, geoGraticule, geoMercator, geoNaturalEarth1, geoPath } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry, MultiPolygon } from 'geojson';
import React, { useEffect, useId, useMemo, useState } from 'react';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { haversineDistanceKm } from '../shared/franceCities.ts';
import type { RoomPhase } from '../shared/types.ts';
import { isLowPowerDevice } from '../utils/perfMode.ts';

const MAP_W = 960;
const MAP_H = 440;

interface CountryShapeAtlas {
  features: Feature<Geometry>[];
  byId: Map<string, Feature<Geometry>>;
}

let cachedShapeAtlasPromise: Promise<CountryShapeAtlas> | null = null;

function normalizeGeoId(raw: string | number | undefined | null): string {
  if (raw === undefined || raw === null) return '';
  const s = String(raw).trim();
  if (/^\d+$/.test(s) && s.length < 3) return s.padStart(3, '0');
  return s;
}

function loadCountryShapeAtlas(): Promise<CountryShapeAtlas> {
  if (cachedShapeAtlasPromise) return cachedShapeAtlasPromise;

  const promise: Promise<CountryShapeAtlas> = fetch('/assets/world-110m-v1.topo.json')
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<Topology<{ countries: GeometryCollection }>>;
    })
    .then((topo): CountryShapeAtlas => {
      const fc = feature(topo, topo.objects.countries) as FeatureCollection<Geometry>;
      const byId = new Map<string, Feature<Geometry>>();
      for (const feat of fc.features) {
        const id = normalizeGeoId(feat.id);
        if (id) byId.set(id, feat);
      }
      return { features: fc.features, byId };
    })
    .catch((err) => {
      cachedShapeAtlasPromise = null;
      throw err;
    });

  cachedShapeAtlasPromise = promise;
  return promise;
}

/**
 * Strip far-flung overseas territories on a few countries so their recognizable
 * homeland silhouette fills the frame cleanly instead of shrinking into a corner.
 */
function filterMainTerritory(id: string, feat: Feature<Geometry>): Feature<Geometry> {
  if (feat.geometry.type !== 'MultiPolygon') return feat;
  const polys = (feat.geometry as MultiPolygon).coordinates;
  if (polys.length <= 1) return feat;

  let predicate: ((lng: number, lat: number) => boolean) | null = null;
  if (id === '250') {
    // France: keep Metropolitan France + Corsica (exclude French Guiana)
    predicate = (_lng, lat) => lat >= 35;
  } else if (id === '840') {
    // USA: keep contiguous 48 states for an unmistakable crisp silhouette
    predicate = (lng, lat) => lng >= -130 && lat >= 24 && lat <= 52;
  } else if (id === '578') {
    // Norway: keep mainland Norway (exclude Svalbard)
    predicate = (_lng, lat) => lat <= 72;
  }

  if (!predicate) return feat;

  const kept = polys.filter((coords) => {
    const polyFeat: Feature<Geometry> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: coords },
    };
    const [lng, lat] = geoCentroid(polyFeat);
    return Number.isFinite(lng) && Number.isFinite(lat) && predicate!(lng, lat);
  });

  if (kept.length === 0) return feat;
  return {
    type: 'Feature',
    id: feat.id,
    properties: feat.properties,
    geometry:
      kept.length === 1
        ? { type: 'Polygon', coordinates: kept[0] }
        : { type: 'MultiPolygon', coordinates: kept },
  };
}

function getSafeRotationLng(id: string, feat: Feature<Geometry>): number {
  if (id === '643') return -100; // Russia across antimeridian
  if (id === '242') return -179; // Fiji across antimeridian
  const [cLng] = geoCentroid(feat);
  return Number.isFinite(cLng) ? -cLng : 0;
}

function pickScaleBarKm(kmPerSvgUnit: number): { km: number; widthSvg: number } {
  const targetPx = 105;
  const rawKm = kmPerSvgUnit * targetPx;
  const steps = [25, 50, 100, 200, 250, 500, 1000, 1500, 2000, 3000];
  let best = steps[0];
  for (const s of steps) {
    if (Math.abs(s - rawKm) < Math.abs(best - rawKm)) {
      best = s;
    }
  }
  return { km: best, widthSvg: best / kmPerSvgUnit };
}

interface CountryShapeStageProps {
  countryId: string;
  phase: RoomPhase;
  compact?: boolean;
  isCorrect?: boolean;
  hasAnswered?: boolean;
}

export const CountryShapeStage = React.memo(function CountryShapeStage({
  countryId,
  phase,
  compact = false,
  isCorrect,
  hasAnswered = false,
}: CountryShapeStageProps) {
  const [atlas, setAtlas] = useState<CountryShapeAtlas | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const isReveal = phase === 'REVEAL';
  const isLowPower = useMemo(() => isLowPowerDevice(), []);
  const normalizedId = useMemo(() => normalizeGeoId(countryId), [countryId]);
  const rawReactId = useId();
  const svgId = useMemo(() => rawReactId.replace(/[^a-zA-Z0-9_-]/g, ''), [rawReactId]);

  useEffect(() => {
    let alive = true;
    loadCountryShapeAtlas()
      .then((loaded) => {
        if (alive) setAtlas(loaded);
      })
      .catch((err) => {
        if (alive) setLoadError(err instanceof Error ? err.message : 'Erreur de chargement de la forme');
      });
    return () => {
      alive = false;
    };
  }, []);

  const rendered = useMemo(() => {
    if (!atlas || !normalizedId) return null;
    const rawFeat = atlas.byId.get(normalizedId);
    if (!rawFeat) return null;

    const mainFeat = filterMainTerritory(normalizedId, rawFeat);
    const rotLng = getSafeRotationLng(normalizedId, mainFeat);
    const [[minLng, minLat], [maxLng, maxLat]] = geoBounds(mainFeat);
    const latSpan = Math.abs(maxLat - minLat);
    const lngSpan = Math.abs(maxLng - minLng);

    // Use Mercator for compact / mid-latitude shapes (zero perceived tilt, straight north),
    // and Natural Earth for very wide or high-latitude countries so Russia/Canada/Norway stay natural.
    const useNaturalEarth =
      normalizedId === '643' ||
      normalizedId === '124' ||
      normalizedId === '578' ||
      normalizedId === '752' ||
      normalizedId === '246' ||
      normalizedId === '352' ||
      latSpan > 35 ||
      lngSpan > 55 ||
      Math.max(Math.abs(minLat), Math.abs(maxLat)) > 68;

    const padX = isReveal ? 120 : 110;
    const padY = isReveal ? 66 : 58;

    const projection = (useNaturalEarth ? geoNaturalEarth1() : geoMercator())
      .rotate([rotLng, 0])
      .fitExtent(
        [
          [padX, padY],
          [MAP_W - padX, MAP_H - padY],
        ],
        mainFeat,
      );

    // Zoom out so neighboring borders give geographic context and sense of scale:
    // wide enough during QUESTION (veiled at outer edges by fog of war), wider during REVEAL.
    const currentScale = projection.scale();
    const [tx, ty] = projection.translate();
    const zoomOut = isReveal ? 0.62 : 0.66;
    const cx = MAP_W / 2;
    const cy = MAP_H / 2;
    projection
      .scale(currentScale * zoomOut)
      .translate([cx + (tx - cx) * zoomOut, cy + (ty - cy) * zoomOut]);

    const pathGen = geoPath(projection);
    const targetPath = pathGen(mainFeat) ?? '';
    if (!targetPath) return null;

    // Also include full country overseas paths dimly in reveal mode if filtered
    const fullTargetPath = pathGen(rawFeat) ?? targetPath;

    // Graticule grid scaled roughly to the visible viewport
    const stepDeg = lngSpan > 45 ? 10 : lngSpan > 18 ? 5 : lngSpan > 8 ? 2 : 1;
    const graticule = geoGraticule().step([stepDeg, stepDeg]);
    const graticulePath = pathGen(graticule()) ?? '';

    // Neighbor context paths (veiled by graduated fog of war during QUESTION, sharp during REVEAL)
    const contextPaths: Array<{ id: string; d: string }> = [];
    for (const feat of atlas.features) {
      const fid = normalizeGeoId(feat.id);
      if (!fid || fid === normalizedId) continue;
      const b = pathGen.bounds(feat);
      if (
        !Number.isFinite(b[0][0]) ||
        !Number.isFinite(b[0][1]) ||
        !Number.isFinite(b[1][0]) ||
        !Number.isFinite(b[1][1])
      ) {
        continue;
      }
      // Quick viewport cull so SVG stays super lightweight
      if (b[1][0] < -40 || b[0][0] > MAP_W + 40 || b[1][1] < -40 || b[0][1] > MAP_H + 40) {
        continue;
      }
      const d = pathGen(feat);
      if (d) contextPaths.push({ id: fid, d });
    }

    // Scale bar around centroid latitude
    const [cLng, cLat] = geoCentroid(mainFeat);
    const safeLat = Number.isFinite(cLat) ? Math.max(-65, Math.min(65, cLat)) : 0;
    const safeLng = Number.isFinite(cLng) ? cLng : 0;
    const pA = projection([safeLng - 0.5, safeLat]);
    const pB = projection([safeLng + 0.5, safeLat]);
    const pxDist = pA && pB ? Math.hypot(pB[0] - pA[0], pB[1] - pA[1]) : 0;
    const kmDist = haversineDistanceKm(safeLat, safeLng - 0.5, safeLat, safeLng + 0.5);
    const scaleBar = pxDist > 0 ? pickScaleBarKm(kmDist / pxDist) : null;

    const targetBounds = pathGen.bounds(mainFeat);
    const rawCenterX = (targetBounds[0][0] + targetBounds[1][0]) / 2;
    const rawCenterY = (targetBounds[0][1] + targetBounds[1][1]) / 2;

    return {
      targetPath,
      fullTargetPath,
      graticulePath,
      contextPaths,
      scaleBar,
      fogCenterX: Number.isFinite(rawCenterX) ? rawCenterX : MAP_W / 2,
      fogCenterY: Number.isFinite(rawCenterY) ? rawCenterY : MAP_H / 2,
    };
  }, [atlas, normalizedId, isReveal]);

  if (loadError) {
    return (
      <div className="mt-4 flex h-[280px] flex-col items-center justify-center rounded-xl border border-rose-500/30 bg-[#1B1612] px-6 text-center text-sm text-rose-200">
        <p className="font-semibold">Impossible de charger la forme du pays</p>
        <p className="mt-1 text-xs text-rose-300/80">{loadError}</p>
      </div>
    );
  }

  const targetFill = isReveal
    ? '#10B981'
    : hasAnswered
      ? '#D97706'
      : '#235B4C';
  const targetStroke = isReveal
    ? '#047857'
    : hasAnswered
      ? '#78350F'
      : '#0F2D26';

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-[#6B563E]/60 bg-[#DFD7C2] shadow-[0_10px_30px_rgba(0,0,0,0.45)] ${
        compact ? 'mt-2' : 'mt-3 sm:mt-4'
      }`}
    >
      <div
        className={`w-full select-none ${
          compact
            ? 'aspect-[16/10] max-h-[260px] sm:aspect-[2.3/1] sm:max-h-[290px]'
            : 'aspect-[4/3] max-h-[360px] sm:aspect-[16/8.2] sm:max-h-[380px]'
        }`}
      >
        {!rendered ? (
          <div className="flex h-full w-full items-center justify-center text-sm font-medium text-[#5B4935]">
            Chargement de la silhouette…
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            role="img"
            aria-label={isReveal ? 'Pays replacé dans son contexte géographique' : 'Silhouette de pays à deviner'}
            className="h-full w-full"
          >
            {!isReveal && (
              <defs>
                {isLowPower ? (
                  <filter
                    id={`${svgId}-blur-mobile`}
                    filterUnits="userSpaceOnUse"
                    x={0}
                    y={0}
                    width={MAP_W}
                    height={MAP_H}
                  >
                    <feGaussianBlur stdDeviation="1.6" />
                  </filter>
                ) : (
                  <>
                    {/* Blur levels for the neighboring countries themselves */}
                    <filter
                      id={`${svgId}-blur-near`}
                      filterUnits="userSpaceOnUse"
                      x={0}
                      y={0}
                      width={MAP_W}
                      height={MAP_H}
                    >
                      <feGaussianBlur stdDeviation="0.45" />
                    </filter>
                    <filter
                      id={`${svgId}-blur-far`}
                      filterUnits="userSpaceOnUse"
                      x={0}
                      y={0}
                      width={MAP_W}
                      height={MAP_H}
                    >
                      <feGaussianBlur stdDeviation="2.8" />
                    </filter>

                    {/* Soft feathering filters for the border-hugging fog-of-war masks */}
                    <filter
                      id={`${svgId}-mask-blur-near`}
                      filterUnits="userSpaceOnUse"
                      x={0}
                      y={0}
                      width={MAP_W}
                      height={MAP_H}
                    >
                      <feGaussianBlur stdDeviation="22" />
                    </filter>
                    <filter
                      id={`${svgId}-mask-blur-far`}
                      filterUnits="userSpaceOnUse"
                      x={0}
                      y={0}
                      width={MAP_W}
                      height={MAP_H}
                    >
                      <feGaussianBlur stdDeviation="40" />
                    </filter>

                    {/* Border-hugging masks pushed outward so neighboring countries stay clearly readable */}
                    <mask
                      id={`${svgId}-fog-far`}
                      maskUnits="userSpaceOnUse"
                      x={0}
                      y={0}
                      width={MAP_W}
                      height={MAP_H}
                    >
                      <rect x={0} y={0} width={MAP_W} height={MAP_H} fill="black" />
                      <g filter={`url(#${svgId}-mask-blur-far)`}>
                        <path
                          d={rendered.targetPath}
                          fill="white"
                          stroke="white"
                          strokeWidth={280}
                          strokeLinejoin="round"
                        />
                      </g>
                    </mask>
                    <mask
                      id={`${svgId}-fog-near`}
                      maskUnits="userSpaceOnUse"
                      x={0}
                      y={0}
                      width={MAP_W}
                      height={MAP_H}
                    >
                      <rect x={0} y={0} width={MAP_W} height={MAP_H} fill="black" />
                      <g filter={`url(#${svgId}-mask-blur-near)`}>
                        <path
                          d={rendered.targetPath}
                          fill="white"
                          stroke="white"
                          strokeWidth={135}
                          strokeLinejoin="round"
                        />
                      </g>
                    </mask>
                  </>
                )}

                {/* Parchment mist gradient kept clear near the target and fading outward */}
                <radialGradient
                  id={`${svgId}-mist`}
                  gradientUnits="userSpaceOnUse"
                  cx={rendered.fogCenterX}
                  cy={rendered.fogCenterY}
                  r={Math.max(MAP_W, MAP_H) * 0.62}
                >
                  <stop offset="0%" stopColor="#DFD7C2" stopOpacity={0} />
                  <stop offset="46%" stopColor="#DFD7C2" stopOpacity={0} />
                  <stop offset="70%" stopColor="#DFD7C2" stopOpacity={0.22} />
                  <stop offset="88%" stopColor="#DFD7C2" stopOpacity={0.54} />
                  <stop offset="100%" stopColor="#DFD7C2" stopOpacity={0.8} />
                </radialGradient>
              </defs>
            )}

            {/* Warm archival parchment backdrop */}
            <rect x={0} y={0} width={MAP_W} height={MAP_H} fill="#DFD7C2" />

            {/* Subtle latitude / longitude engraving lines */}
            {rendered.graticulePath && (
              <path
                d={rendered.graticulePath}
                fill="none"
                stroke="#9E8B70"
                strokeOpacity={isReveal ? 0.28 : 0.22}
                strokeWidth={0.7}
                vectorEffect="non-scaling-stroke"
              />
            )}

            {/* Neighboring countries: crisp during REVEAL, graduated fog-of-war blur during QUESTION */}
            {rendered.contextPaths.length > 0 && isReveal && (
              <g pointerEvents="none">
                {rendered.contextPaths.map((c) => (
                  <path
                    key={c.id}
                    d={c.d}
                    fill="#F3EBD8"
                    stroke="#A39074"
                    strokeWidth={0.85}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </g>
            )}

            {rendered.contextPaths.length > 0 && !isReveal && (
              <g pointerEvents="none" aria-hidden="true">
                {isLowPower ? (
                  <g filter={`url(#${svgId}-blur-mobile)`} opacity={0.88}>
                    {rendered.contextPaths.map((c) => (
                      <path
                        key={`mob-${c.id}`}
                        d={c.d}
                        fill="#ECE3CE"
                        stroke="#7B6950"
                        strokeWidth={0.95}
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                  </g>
                ) : (
                  <>
                    {/* Outer zone: softly blurred neighbors fading into the parchment fog */}
                    <g mask={`url(#${svgId}-fog-far)`} opacity={0.78}>
                      <g filter={`url(#${svgId}-blur-far)`}>
                        {rendered.contextPaths.map((c) => (
                          <path
                            key={`far-${c.id}`}
                            d={c.d}
                            fill="#E3D9C3"
                            stroke="#7D6B51"
                            strokeWidth={1.0}
                            vectorEffect="non-scaling-stroke"
                          />
                        ))}
                      </g>
                    </g>

                    {/* Immediate border zone: nearly sharp neighbors showing clear borders & scale */}
                    <g mask={`url(#${svgId}-fog-near)`} opacity={0.94}>
                      <g filter={`url(#${svgId}-blur-near)`}>
                        {rendered.contextPaths.map((c) => (
                          <path
                            key={`near-${c.id}`}
                            d={c.d}
                            fill="#F1E9D6"
                            stroke="#7A684F"
                            strokeWidth={0.95}
                            vectorEffect="non-scaling-stroke"
                          />
                        ))}
                      </g>
                    </g>
                  </>
                )}

                {/* Parchment fog-of-war mist veil above neighbors, underneath the crisp target country */}
                <rect x={0} y={0} width={MAP_W} height={MAP_H} fill={`url(#${svgId}-mist)`} />
              </g>
            )}

            {/* Soft coastal shadow underneath the target country */}
            <path
              d={rendered.targetPath}
              transform="translate(2.5, 4)"
              fill="#3F3222"
              fillOpacity={0.22}
              pointerEvents="none"
            />

            {/* Overseas territories faintly rendered on reveal when filtered */}
            {isReveal && rendered.fullTargetPath !== rendered.targetPath && (
              <path
                d={rendered.fullTargetPath}
                fill={targetFill}
                fillOpacity={0.35}
                stroke={targetStroke}
                strokeWidth={0.8}
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            )}

            {/* Primary country silhouette */}
            <path
              d={rendered.targetPath}
              fill={targetFill}
              stroke={targetStroke}
              strokeWidth={isReveal ? 1.8 : 2}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              style={{ transition: 'fill 220ms ease, stroke 220ms ease' }}
            />

            {/* Engraved Compass Rose (Bottom-Left) */}
            <g transform={`translate(56, ${MAP_H - 52})`} opacity={0.62} pointerEvents="none" aria-hidden="true">
              <circle cx={0} cy={0} r={18} fill="none" stroke="#6B5943" strokeWidth={0.8} />
              <circle cx={0} cy={0} r={13} fill="none" stroke="#6B5943" strokeWidth={0.5} strokeDasharray="2 2" />
              <path
                d="M0 -16 L3.2 -3.2 L16 0 L3.2 3.2 L0 16 L-3.2 3.2 L-16 0 L-3.2 -3.2 Z"
                fill="#8C765A"
                fillOpacity={0.28}
                stroke="#6B5943"
                strokeWidth={0.8}
              />
              <path d="M0 -16 L3.2 -3.2 L0 0 L-3.2 -3.2 Z" fill="#B91C1C" fillOpacity={0.75} />
              <text x={0} y={-20} textAnchor="middle" fontSize="8" fontWeight="700" fill="#5A4935" fontFamily="serif">
                N
              </text>
            </g>

            {/* True-to-scale bar (REVEAL only so players rely on shape recognition during QUESTION) */}
            {isReveal && rendered.scaleBar && (
              <g
                transform={`translate(${MAP_W - 34 - Math.min(220, rendered.scaleBar.widthSvg)}, ${MAP_H - 28})`}
                pointerEvents="none"
              >
                <rect
                  x={-8}
                  y={-18}
                  width={Math.min(220, rendered.scaleBar.widthSvg) + 16}
                  height={26}
                  rx={4}
                  fill="#F8F3E6"
                  fillOpacity={0.88}
                  stroke="#6B5943"
                  strokeOpacity={0.35}
                  strokeWidth={0.8}
                />
                <line
                  x1={0}
                  y1={0}
                  x2={Math.min(220, rendered.scaleBar.widthSvg)}
                  y2={0}
                  stroke="#3C3022"
                  strokeWidth={2}
                />
                <line x1={0} y1={-5} x2={0} y2={2} stroke="#3C3022" strokeWidth={1.6} />
                <line
                  x1={Math.min(220, rendered.scaleBar.widthSvg)}
                  y1={-5}
                  x2={Math.min(220, rendered.scaleBar.widthSvg)}
                  y2={2}
                  stroke="#3C3022"
                  strokeWidth={1.6}
                />
                <text
                  x={Math.min(220, rendered.scaleBar.widthSvg) / 2}
                  y={-5}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="#3C3022"
                  fontFamily="monospace"
                >
                  {rendered.scaleBar.km} km
                </text>
              </g>
            )}
          </svg>
        )}
      </div>
    </div>
  );
});
