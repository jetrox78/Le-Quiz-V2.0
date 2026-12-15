/**
 * Detects touch / mobile devices where continuous 60fps canvas loops,
 * heavy GPU Gaussian blurs, and perpetual micro-animations cause lag and heat.
 */
export function isLowPowerDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const smallViewport = window.innerWidth < 768;
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const saveData = Boolean(
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
  );
  return smallViewport || coarsePointer || saveData;
}
