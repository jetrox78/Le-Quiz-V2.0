import type { ReportClientMeta, RoomPhase } from '../shared/types.ts';

function matchFirst(ua: string, regex: RegExp): string | undefined {
  const m = ua.match(regex);
  return m?.[1]?.replace(/_/g, '.');
}

export function parseUserAgent(rawUa: string): Pick<
  ReportClientMeta,
  'browserName' | 'browserVersion' | 'osName' | 'osVersion' | 'deviceType'
> {
  const ua = rawUa || '';
  let browserName: string | undefined;
  let browserVersion: string | undefined;

  if (/EdgA?\/([\d.]+)/.test(ua)) {
    browserName = 'Edge';
    browserVersion = matchFirst(ua, /EdgA?\/([\d.]+)/);
  } else if (/OPR\/([\d.]+)/.test(ua) || /Opera\/([\d.]+)/.test(ua)) {
    browserName = 'Opera';
    browserVersion = matchFirst(ua, /(?:OPR|Opera)\/([\d.]+)/);
  } else if (/SamsungBrowser\/([\d.]+)/.test(ua)) {
    browserName = 'Samsung Internet';
    browserVersion = matchFirst(ua, /SamsungBrowser\/([\d.]+)/);
  } else if (/Firefox\/([\d.]+)/.test(ua) || /FxiOS\/([\d.]+)/.test(ua)) {
    browserName = 'Firefox';
    browserVersion = matchFirst(ua, /(?:Firefox|FxiOS)\/([\d.]+)/);
  } else if (/CriOS\/([\d.]+)/.test(ua)) {
    browserName = 'Chrome iOS';
    browserVersion = matchFirst(ua, /CriOS\/([\d.]+)/);
  } else if (/Chrome\/([\d.]+)/.test(ua) && !/Chromium\//.test(ua)) {
    browserName = 'Chrome';
    browserVersion = matchFirst(ua, /Chrome\/([\d.]+)/);
  } else if (/Version\/([\d.]+).*Safari\//.test(ua)) {
    browserName = 'Safari';
    browserVersion = matchFirst(ua, /Version\/([\d.]+)/);
  } else if (/Chromium\/([\d.]+)/.test(ua)) {
    browserName = 'Chromium';
    browserVersion = matchFirst(ua, /Chromium\/([\d.]+)/);
  }

  let osName: string | undefined;
  let osVersion: string | undefined;

  if (/Windows NT 10\.0/.test(ua)) {
    osName = 'Windows';
    osVersion = '10/11';
  } else if (/Windows NT ([\d.]+)/.test(ua)) {
    osName = 'Windows';
    osVersion = matchFirst(ua, /Windows NT ([\d.]+)/);
  } else if (/iPhone OS ([\d_]+)/.test(ua)) {
    osName = 'iOS';
    osVersion = matchFirst(ua, /iPhone OS ([\d_]+)/);
  } else if (/iPad; CPU OS ([\d_]+)/.test(ua)) {
    osName = 'iPadOS';
    osVersion = matchFirst(ua, /iPad; CPU OS ([\d_]+)/);
  } else if (/Android ([\d.]+)/.test(ua)) {
    osName = 'Android';
    osVersion = matchFirst(ua, /Android ([\d.]+)/);
  } else if (/Mac OS X ([\d_]+)/.test(ua)) {
    osName = 'macOS';
    osVersion = matchFirst(ua, /Mac OS X ([\d_]+)/);
  } else if (/CrOS/.test(ua)) {
    osName = 'ChromeOS';
  } else if (/Linux/.test(ua)) {
    osName = 'Linux';
  }

  let deviceType: ReportClientMeta['deviceType'] = 'desktop';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    deviceType = 'tablet';
  } else if (/Mobi|iPhone|iPod|Android.*Mobile|Windows Phone/i.test(ua)) {
    deviceType = 'mobile';
  }

  return { browserName, browserVersion, osName, osVersion, deviceType };
}

export function collectClientDiagnostics(gamePhase?: RoomPhase): ReportClientMeta {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return gamePhase ? { gamePhase } : {};
  }

  const rawUa = (navigator.userAgent || '').slice(0, 320);
  const parsed = parseUserAgent(rawUa);

  const hasTouch =
    (typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 0) ||
    'ontouchstart' in window;

  // Modern iPadOS reports Macintosh UA; distinguish using touch support
  let osName = parsed.osName;
  let deviceType = parsed.deviceType;
  if (osName === 'macOS' && hasTouch && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1) {
    osName = 'iPadOS';
    deviceType = 'tablet';
  }

  let timezone: string | undefined;
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone?.slice(0, 60);
  } catch {
    timezone = undefined;
  }

  const dpr =
    typeof window.devicePixelRatio === 'number' && Number.isFinite(window.devicePixelRatio)
      ? Math.round(window.devicePixelRatio * 100) / 100
      : undefined;

  return {
    browserName: parsed.browserName,
    browserVersion: parsed.browserVersion ? parsed.browserVersion.split('.').slice(0, 2).join('.') : undefined,
    osName,
    osVersion: parsed.osVersion ? parsed.osVersion.split('.').slice(0, 2).join('.') : undefined,
    deviceType,
    viewport: `${window.innerWidth}×${window.innerHeight}`,
    screen:
      window.screen?.width && window.screen?.height
        ? `${window.screen.width}×${window.screen.height}`
        : undefined,
    dpr,
    touch: hasTouch,
    online: typeof navigator.onLine === 'boolean' ? navigator.onLine : undefined,
    language: navigator.language?.slice(0, 20),
    timezone,
    gamePhase,
    userAgent: rawUa || undefined,
  };
}

export function formatClientMetaSummary(meta?: ReportClientMeta | null): string {
  if (!meta) return '';
  const browser = [meta.browserName, meta.browserVersion].filter(Boolean).join(' ');
  const os = [meta.osName, meta.osVersion].filter(Boolean).join(' ');
  const device =
    meta.deviceType === 'mobile'
      ? 'Mobile'
      : meta.deviceType === 'tablet'
        ? 'Tablette'
        : meta.deviceType === 'desktop'
          ? 'Ordinateur'
          : '';
  return [browser, os, device, meta.viewport].filter(Boolean).join(' · ');
}

export const DEVICE_TYPE_LABELS: Record<NonNullable<ReportClientMeta['deviceType']>, string> = {
  mobile: 'Mobile',
  tablet: 'Tablette',
  desktop: 'Ordinateur',
};
