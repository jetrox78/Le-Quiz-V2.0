import {
  COUNTRY_SHAPE_CATEGORY,
  FOOTBALL_CLUBS_CATEGORY,
  FUT_CARD_CATEGORY,
  GUESS_LANGUAGE_CATEGORY,
  GUESS_SCORE_CATEGORY,
  MOVIE_FRAMES_CATEGORY,
  ORDER_MOVIE_CATEGORY,
  SERIES_FRAMES_CATEGORY,
  HISTORY_ORDER_CATEGORY,
  MAP_COUNTRY_CATEGORY,
  MAP_FRANCE_CATEGORY,
  MATH_CATEGORY,
  ORDER_GENERAL_CATEGORY,
  ORDER_MUSIC_CATEGORY,
} from '../shared/types.ts';

interface CategoryIllustrationProps {
  category: string;
  className?: string;
}

export function CategoryIllustration({
  category,
  className = 'h-6 w-6',
}: CategoryIllustrationProps) {
  switch (category) {
    case 'Culture générale':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Open book base cover */}
          <path
            d="M4 9.5C4 8.4 4.9 7.5 6 7.5H14.5C15.3 7.5 16 8.2 16 9V24.5C15.2 23.8 14.1 23.5 13 23.5H5.5C4.7 23.5 4 22.8 4 22V9.5Z"
            fill="#D97706"
          />
          <path
            d="M28 9.5C28 8.4 27.1 7.5 26 7.5H17.5C16.7 7.5 16 8.2 16 9V24.5C16.8 23.8 17.9 23.5 19 23.5H26.5C27.3 23.5 28 22.8 28 22V9.5Z"
            fill="#B45309"
          />
          {/* Pages */}
          <path
            d="M5.8 9.5C5.8 9 6.2 8.6 6.7 8.6H14C15.1 8.6 16 9.5 16 10.6V23C15.1 22.2 14 21.8 12.8 21.8H6.7C6.2 21.8 5.8 21.4 5.8 20.9V9.5Z"
            fill="#FEF3C7"
          />
          <path
            d="M26.2 9.5C26.2 9 25.8 8.6 25.3 8.6H18C16.9 8.6 16 9.5 16 10.6V23C16.9 22.2 18 21.8 19.2 21.8H25.3C25.8 21.8 26.2 21.4 26.2 20.9V9.5Z"
            fill="#FDE68A"
          />
          {/* Text lines */}
          <path d="M8.5 12.5H13.2M8.5 15.5H13.2M8.5 18.5H11.8" stroke="#D97706" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.6" />
          <path d="M18.8 12.5H23.5M18.8 15.5H23.5M18.8 18.5H22.2" stroke="#B45309" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.6" />
          {/* Crimson bookmark */}
          <path d="M20.5 8.6H23.2V16.8L21.85 15.4L20.5 16.8V8.6Z" fill="#EF4444" />
          {/* Spark of knowledge */}
          <path
            d="M16 2.2L17.1 5L19.9 6.1L17.1 7.2L16 10L14.9 7.2L12.1 6.1L14.9 5L16 2.2Z"
            fill="#FBBF24"
          />
        </svg>
      );

    case 'Sciences':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Orbit ring behind */}
          <ellipse
            cx="16"
            cy="18"
            rx="12.5"
            ry="4.5"
            transform="rotate(-24 16 18)"
            stroke="#38BDF8"
            strokeWidth="1.4"
            strokeOpacity="0.7"
          />
          {/* Flask neck & body */}
          <path
            d="M12.5 5H19.5V10.5L25.2 22.4C26 24.1 24.8 26 22.9 26H9.1C7.2 26 6 24.1 6.8 22.4L12.5 10.5V5Z"
            fill="#0F172A"
            fillOpacity="0.75"
            stroke="#BAE6FD"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Flask rim */}
          <rect x="11" y="4" width="10" height="2.4" rx="1.2" fill="#E0F2FE" />
          {/* Emerald liquid */}
          <path
            d="M9.6 17.5H22.4L24.5 22C25 23.2 24.1 24.6 22.8 24.6H9.2C7.9 24.6 7 23.2 7.5 22L9.6 17.5Z"
            fill="#10B981"
          />
          <path d="M9.8 17.5C11.5 16.6 14 18.4 16.5 17.5C18.8 16.7 20.8 17 22.2 17.5" stroke="#6EE7B7" strokeWidth="1.5" strokeLinecap="round" />
          {/* Bubbles */}
          <circle cx="13.2" cy="21.4" r="1.3" fill="#A7F3D0" />
          <circle cx="18.2" cy="20.2" r="1.6" fill="#A7F3D0" />
          <circle cx="16" cy="14" r="1.1" fill="#34D399" />
          {/* Electron dot */}
          <circle cx="26.2" cy="13.4" r="1.7" fill="#38BDF8" />
        </svg>
      );

    case 'Histoire':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Pediment / temple roof */}
          <path d="M4.5 10.5L16 4L27.5 10.5H4.5Z" fill="#D97706" />
          <path d="M7.5 9.5L16 5.4L24.5 9.5H7.5Z" fill="#FDE68A" />
          <rect x="5.5" y="10.5" width="21" height="2.5" rx="0.8" fill="#F59E0B" />
          {/* Ionic column shaft */}
          <rect x="8" y="13" width="16" height="11.5" fill="#FEF3C7" />
          {/* Fluted grooves */}
          <path d="M11 14.5V23M14.3 14.5V23M17.7 14.5V23M21 14.5V23" stroke="#D97706" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.65" />
          {/* Volute curls */}
          <circle cx="8" cy="13.8" r="2" fill="#FDE68A" stroke="#B45309" strokeWidth="1.2" />
          <circle cx="24" cy="13.8" r="2" fill="#FDE68A" stroke="#B45309" strokeWidth="1.2" />
          {/* Base steps */}
          <rect x="6" y="24.5" width="20" height="2.2" rx="0.7" fill="#D97706" />
          <rect x="4" y="26.7" width="24" height="2.3" rx="0.8" fill="#B45309" />
        </svg>
      );

    case 'Géographie':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Brass stand */}
          <path d="M11 27.5H21M16 24V27.5" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M22.8 7.2C26.5 11.2 26.5 17.8 22.8 21.8C19.2 25.5 13 25.8 9.2 22.2" stroke="#D97706" strokeWidth="2" strokeLinecap="round" />
          {/* Ocean sphere */}
          <circle cx="15.2" cy="14.5" r="9.2" fill="#0284C7" />
          <circle cx="13" cy="11.8" r="6.2" fill="#38BDF8" fillOpacity="0.32" />
          {/* Continents */}
          <path
            d="M9.2 10.8C10.5 9.2 12.8 8.8 14.2 9.8C15.1 10.5 14.5 12.2 13.5 13C12.7 13.6 13.5 15 12.5 16.5C11.7 17.8 10 17.5 9.1 16.2C8.3 14.9 8.2 12.1 9.2 10.8Z"
            fill="#34D399"
          />
          <path
            d="M17.2 11.2C18.7 10.6 21 11.5 21.7 13.3C22.4 15.1 21.2 18.2 19.6 19.2C18.4 20 17.4 18.6 17.6 17C17.8 15.6 16.2 14.8 16.3 13.3C16.4 12.2 16.6 11.5 17.2 11.2Z"
            fill="#10B981"
          />
          {/* Subtle sphere rim */}
          <circle cx="15.2" cy="14.5" r="9.2" stroke="#BAE6FD" strokeWidth="1.2" strokeOpacity="0.6" />
        </svg>
      );

    case MAP_COUNTRY_CATEGORY:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Folded paper atlas panels */}
          <path d="M4 8.5L11.5 6V23.5L4 26V8.5Z" fill="#EFE4CC" stroke="#6E5A43" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M11.5 6L20.5 8.5V26L11.5 23.5V6Z" fill="#DFD1B4" stroke="#6E5A43" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M20.5 8.5L28 6V23.5L20.5 26V8.5Z" fill="#F6EEDC" stroke="#6E5A43" strokeWidth="1.2" strokeLinejoin="round" />
          {/* Continent patches */}
          <path d="M6.2 12.2C7.8 11.4 9.5 12.2 9.8 13.8C10.1 15.2 8.6 17.5 7 17.2C5.8 16.9 5.3 13.1 6.2 12.2Z" fill="#34D399" />
          <path d="M14 11.5C16.2 11 18.2 12.5 18.5 14.5C18.8 16.3 16.5 19.2 14.5 18.5C13.2 18 12.7 12.4 14 11.5Z" fill="#10B981" />
          <path d="M22.2 13.2C24 12.5 25.8 13.6 26 15.2C26.2 16.9 24.4 18.4 22.8 17.6C21.6 17 21.3 13.8 22.2 13.2Z" fill="#34D399" />
          {/* Red tactile pushpin */}
          <line x1="16" y1="15.5" x2="16" y2="9.5" stroke="#3B2F23" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="16" cy="8.2" r="3.2" fill="#EF4444" stroke="#FFFBEB" strokeWidth="1.2" />
        </svg>
      );

    case MAP_FRANCE_CATEGORY:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Stylized metropolitan France hexagon */}
          <path
            d="M15.2 4.5L21 7.8L25.6 10.6L24.5 16L25.4 20.6L21.8 24.4L16.5 25.5L11.2 26.2L7.5 23.2L8.4 16.5L5.2 12.6L10.6 9.8L12.6 6.2L15.2 4.5Z"
            fill="#F3EBD8"
            stroke="#5F4D38"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Subtle tricolor wash bands */}
          <path
            d="M12.6 6.2L10.6 9.8L5.2 12.6L8.4 16.5L7.5 23.2L11.2 26.2L12.5 26V6.3L12.6 6.2Z"
            fill="#1D4ED8"
            fillOpacity="0.18"
          />
          <path
            d="M19.8 7.1V24.9L21.8 24.4L25.4 20.6L24.5 16L25.6 10.6L21 7.8L19.8 7.1Z"
            fill="#DC2626"
            fillOpacity="0.18"
          />
          {/* Subtle department divider hairlines */}
          <path
            d="M8.5 15.8L24.6 14.5M16 5.2L15.2 25.4M10.4 10.4L22.5 19.8"
            stroke="#7A654A"
            strokeOpacity="0.45"
            strokeWidth="0.7"
            strokeLinecap="round"
          />
          {/* Corsica */}
          <path
            d="M27.6 22.8L28.8 24.2L28.4 27.3L26.8 26.8L26.9 24.3L27.6 22.8Z"
            fill="#F3EBD8"
            stroke="#5F4D38"
            strokeWidth="1"
            strokeLinejoin="round"
          />
          {/* Tactile red pushpin on Paris */}
          <line x1="15.8" y1="12.6" x2="15.8" y2="7.2" stroke="#3B2F23" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="15.8" cy="6.2" r="2.9" fill="#EF4444" stroke="#FFFBEB" strokeWidth="1.1" />
        </svg>
      );

    case COUNTRY_SHAPE_CATEGORY:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Warm archival atlas plate */}
          <rect x="3.5" y="4.5" width="25" height="23" rx="3" fill="#EFE4CC" stroke="#6E5A43" strokeWidth="1.2" />
          {/* Faint graticule hairlines */}
          <path d="M4.2 12H27.8M4.2 20H27.8M11.5 5.2V26.8M20.5 5.2V26.8" stroke="#A69378" strokeWidth="0.6" strokeOpacity="0.55" />
          {/* Stylized recognizable boot silhouette */}
          <path
            d="M11.2 8.2L15.4 7.8L16.2 10.6L18.4 13.8L21.8 17.6L23.4 19.6L22.2 20.6L20.4 19.4L20.2 22.8L18.6 24.4L17.4 23.6L18.2 20.8L15.6 17.2L13.2 13.6L10.8 11.4L11.2 8.2Z"
            fill="#235B4C"
            stroke="#0F2D26"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Small island */}
          <ellipse cx="13.8" cy="23.2" rx="2.1" ry="1.2" fill="#235B4C" stroke="#0F2D26" strokeWidth="0.9" />
          {/* Subtle compass dot top-right */}
          <circle cx="24" cy="9" r="1.4" fill="#DC2626" fillOpacity="0.82" />
        </svg>
      );

    case FUT_CARD_CATEGORY:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Metallic gold FUT shield card */}
          <defs>
            <linearGradient id="fut-icon-gold" x1="6" y1="3" x2="26" y2="29" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FBF0C4" />
              <stop offset="50%" stopColor="#DFB958" />
              <stop offset="100%" stopColor="#A67620" />
            </linearGradient>
          </defs>
          <path
            d="M16 3 L26 5.8 L27.5 8.2 V24.5 L22.5 27.2 L16 29.5 L9.5 27.2 L4.5 24.5 V8.2 L6 5.8 Z"
            fill="url(#fut-icon-gold)"
            stroke="#6B4A10"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Silhouette + subtle question mark */}
          <circle cx="19.5" cy="11.2" r="3" fill="#2F1E05" fillOpacity="0.88" />
          <path d="M13.8 18.2 C14.2 15.2 16.4 14.3 19.5 14.3 C22.6 14.3 24.4 15.2 24.8 18.2 Z" fill="#2F1E05" fillOpacity="0.88" />
          {/* Left ? rating glyph */}
          <text
            x="9.5"
            y="14.5"
            textAnchor="middle"
            fill="#231604"
            fontSize="8.5"
            fontWeight="900"
            fontFamily="ui-sans-serif, system-ui, sans-serif"
          >
            ?
          </text>
          {/* Stat bars */}
          <path d="M8.5 20.5 H23.5" stroke="#4D3309" strokeOpacity="0.45" strokeWidth="0.9" />
          <path d="M9.5 23 H14.5 M17.5 23 H22.5 M9.5 25.5 H14.5 M17.5 25.5 H22.5" stroke="#2D1C05" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );

    case MOVIE_FRAMES_CATEGORY:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <rect x="2.5" y="6.5" width="27" height="19" rx="2.5" fill="#0F1422" stroke="#64748B" strokeWidth="1.2" />
          {/* Sprocket holes top & bottom */}
          <rect x="5.2" y="8.6" width="2.2" height="1.6" rx="0.4" fill="#94A3B8" fillOpacity="0.65" />
          <rect x="10.4" y="8.6" width="2.2" height="1.6" rx="0.4" fill="#94A3B8" fillOpacity="0.65" />
          <rect x="15.6" y="8.6" width="2.2" height="1.6" rx="0.4" fill="#94A3B8" fillOpacity="0.65" />
          <rect x="20.8" y="8.6" width="2.2" height="1.6" rx="0.4" fill="#94A3B8" fillOpacity="0.65" />
          <rect x="25.1" y="8.6" width="1.7" height="1.6" rx="0.4" fill="#94A3B8" fillOpacity="0.65" />
          <rect x="5.2" y="21.8" width="2.2" height="1.6" rx="0.4" fill="#94A3B8" fillOpacity="0.65" />
          <rect x="10.4" y="21.8" width="2.2" height="1.6" rx="0.4" fill="#94A3B8" fillOpacity="0.65" />
          <rect x="15.6" y="21.8" width="2.2" height="1.6" rx="0.4" fill="#94A3B8" fillOpacity="0.65" />
          <rect x="20.8" y="21.8" width="2.2" height="1.6" rx="0.4" fill="#94A3B8" fillOpacity="0.65" />
          <rect x="25.1" y="21.8" width="1.7" height="1.6" rx="0.4" fill="#94A3B8" fillOpacity="0.65" />
          {/* Active widescreen frame */}
          <rect x="5" y="11.6" width="14.2" height="8.8" rx="1.1" fill="#182034" stroke="#F59E0B" strokeWidth="1.2" />
          <path d="M6.8 18.8L10.3 15.1L12.8 17.5L15 15.7L17.4 18.8H6.8Z" fill="#F59E0B" fillOpacity="0.72" />
          {/* Locked next frame */}
          <rect x="20.8" y="11.6" width="6.2" height="8.8" rx="1.1" fill="#0B0F1A" stroke="#475569" strokeWidth="1" strokeDasharray="1.8 1.5" />
        </svg>
      );

    case SERIES_FRAMES_CATEGORY:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* TV antenna */}
          <path d="M12.2 4.5L16 8.3L19.8 4.5" stroke="#94A3B8" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
          {/* Matte TV chassis */}
          <rect x="3" y="8.5" width="26" height="17.5" rx="3" fill="#0F1422" stroke="#64748B" strokeWidth="1.2" />
          {/* Inner cropped screen */}
          <rect x="5.8" y="11.3" width="16.2" height="11.9" rx="1.8" fill="#182034" stroke="#F59E0B" strokeWidth="1.2" />
          {/* Progressive corner zoom bracket */}
          <path d="M8.5 15V13.6H9.9M19.3 15V13.6H17.9M8.5 19.5V20.9H9.9M19.3 19.5V20.9H17.9" stroke="#F59E0B" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
          {/* Small dial knobs */}
          <circle cx="25.3" cy="14" r="1.4" fill="#334155" stroke="#94A3B8" strokeWidth="0.9" />
          <circle cx="25.3" cy="18.2" r="1.4" fill="#334155" stroke="#94A3B8" strokeWidth="0.9" />
          <path d="M24 21.8H26.6" stroke="#64748B" strokeWidth="1.1" strokeLinecap="round" />
          {/* TV stand feet */}
          <path d="M8.5 26L7.2 28M23.5 26L24.8 28" stroke="#64748B" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case ORDER_MOVIE_CATEGORY:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Stacked matte cinema tickets showing ordering */}
          <rect x="4" y="6" width="24" height="6" rx="1.6" fill="#182034" stroke="#F59E0B" strokeWidth="1.15" />
          <circle cx="4" cy="9" r="1.4" fill="#090C15" />
          <circle cx="28" cy="9" r="1.4" fill="#090C15" />
          <path d="M8.5 9H17.5" stroke="#FDE68A" strokeWidth="1.3" strokeLinecap="round" />
          <text x="23" y="10.8" textAnchor="middle" fill="#F59E0B" fontSize="5.2" fontWeight="800" fontFamily="ui-monospace, monospace">1</text>

          <rect x="4" y="13.2" width="24" height="6" rx="1.6" fill="#111727" stroke="#64748B" strokeWidth="1.1" />
          <circle cx="4" cy="16.2" r="1.4" fill="#090C15" />
          <circle cx="28" cy="16.2" r="1.4" fill="#090C15" />
          <path d="M8.5 16.2H15.5" stroke="#CBD5E1" strokeWidth="1.2" strokeLinecap="round" />
          <text x="23" y="18" textAnchor="middle" fill="#94A3B8" fontSize="5.2" fontWeight="700" fontFamily="ui-monospace, monospace">2</text>

          <rect x="4" y="20.4" width="24" height="6" rx="1.6" fill="#0C111E" stroke="#475569" strokeWidth="1.05" />
          <circle cx="4" cy="23.4" r="1.4" fill="#090C15" />
          <circle cx="28" cy="23.4" r="1.4" fill="#090C15" />
          <path d="M8.5 23.4H19" stroke="#64748B" strokeWidth="1.2" strokeLinecap="round" />
          <text x="23" y="25.2" textAnchor="middle" fill="#64748B" fontSize="5.2" fontWeight="700" fontFamily="ui-monospace, monospace">3</text>
        </svg>
      );

    case GUESS_SCORE_CATEGORY:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Matte broadcast scoreboard chassis */}
          <rect x="2.5" y="7" width="27" height="18" rx="3" fill="#0F172A" stroke="#475569" strokeWidth="1.2" />
          {/* Split team-color top accent */}
          <path d="M3.5 9.5C3.5 8.1 4.6 7.5 5.8 7.5H16V9.2H3.5V9.5Z" fill="#3B82F6" />
          <path d="M28.5 9.5C28.5 8.1 27.4 7.5 26.2 7.5H16V9.2H28.5V9.5Z" fill="#EF4444" />
          {/* Left & right score slots */}
          <rect x="5.5" y="12" width="8.2" height="9.8" rx="1.6" fill="#020617" stroke="#FBBF24" strokeOpacity="0.7" strokeWidth="1" />
          <rect x="18.3" y="12" width="8.2" height="9.8" rx="1.6" fill="#020617" stroke="#FBBF24" strokeOpacity="0.7" strokeWidth="1" />
          {/* Dash divider */}
          <path d="M14.7 16.9H17.3" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />
          {/* Crisp ? glyphs inside score slots */}
          <text
            x="9.6"
            y="19.8"
            textAnchor="middle"
            fill="#FDE68A"
            fontSize="8.8"
            fontWeight="800"
            fontFamily="ui-monospace, SFMono-Regular, monospace"
          >
            ?
          </text>
          <text
            x="22.4"
            y="19.8"
            textAnchor="middle"
            fill="#FDE68A"
            fontSize="8.8"
            fontWeight="800"
            fontFamily="ui-monospace, SFMono-Regular, monospace"
          >
            ?
          </text>
        </svg>
      );

    case HISTORY_ORDER_CATEGORY:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Cream gridded school notebook sheet */}
          <rect x="5" y="4.5" width="19" height="23" rx="2.4" fill="#FCF9F0" stroke="#94A3B8" strokeWidth="1.2" />
          {/* Blue school grid hairlines & red margin */}
          <line x1="9.5" y1="5" x2="9.5" y2="27" stroke="#E11D48" strokeOpacity="0.65" strokeWidth="1.1" />
          <path d="M12 10H21.5M12 14.5H21.5M12 19H21.5M12 23.5H19" stroke="#1D4ED8" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.78" />
          {/* Spiral rings on left */}
          <circle cx="5.2" cy="9.5" r="1.2" fill="#475569" />
          <circle cx="5.2" cy="16" r="1.2" fill="#475569" />
          <circle cx="5.2" cy="22.5" r="1.2" fill="#475569" />
          {/* 3D Amber school pencil resting on right */}
          <g transform="rotate(14 25 17)">
            <rect x="23" y="7" width="4" height="16.5" rx="0.8" fill="#F59E0B" stroke="#92400E" strokeWidth="0.8" />
            <rect x="23" y="6" width="4" height="2.4" rx="0.8" fill="#F472B6" />
            <polygon points="23,23.5 27,23.5 25,28" fill="#E6B87D" />
            <polygon points="24.2,26.2 25.8,26.2 25,28" fill="#1E293B" />
          </g>
        </svg>
      );

    case MATH_CATEGORY:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Set-square triangle */}
          <path
            d="M5 26V6L25 26H5Z"
            fill="#F59E0B"
            fillOpacity="0.22"
            stroke="#FBBF24"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M9.5 21.5V14.5L16.5 21.5H9.5Z" fill="#0F172A" stroke="#FBBF24" strokeWidth="1.3" strokeLinejoin="round" />
          {/* Ruler markings */}
          <path d="M8 26V24M12 26V24M16 26V24M20 26V24" stroke="#FDE68A" strokeWidth="1.3" strokeLinecap="round" />
          {/* Crisp Pi emblem in upper right */}
          <path
            d="M17.5 8.5H27.5M20 8.5V16.5M24.8 8.5V15.2C24.8 16.1 25.4 16.6 26.4 16.4"
            stroke="#38BDF8"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'Cinéma':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Clapper slate body */}
          <rect x="4.5" y="13" width="23" height="14" rx="2.5" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.4" />
          {/* Scene grid lines */}
          <path d="M8 18H24M8 22H18" stroke="#475569" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="22.5" cy="22" r="2" fill="#F59E0B" />
          {/* Hinged top clapper arm */}
          <g transform="rotate(-11 5 12)">
            <rect x="4.5" y="7" width="23" height="4.8" rx="1.2" fill="#F8FAFC" />
            <path d="M7.5 7L10.5 11.8H14L11 7H7.5Z" fill="#0F172A" />
            <path d="M15.5 7L18.5 11.8H22L19 7H15.5Z" fill="#F59E0B" />
            <path d="M23.5 7L26.5 11.8H27.5V7H23.5Z" fill="#0F172A" />
          </g>
          {/* Hinge pin */}
          <circle cx="6.2" cy="13.4" r="1.4" fill="#E2E8F0" />
        </svg>
      );

    case 'Séries':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Antennas */}
          <path d="M16 10L10.5 4.5M16 10L21.5 4.5" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="10.2" cy="4.2" r="1.3" fill="#F43F5E" />
          <circle cx="21.8" cy="4.2" r="1.3" fill="#38BDF8" />
          {/* TV cabinet */}
          <rect x="4" y="9.5" width="24" height="17" rx="3.2" fill="#334155" stroke="#64748B" strokeWidth="1.4" />
          {/* Screen */}
          <rect x="6.5" y="12" width="14.5" height="12" rx="2" fill="#312E81" />
          <path d="M8.5 14.5L13 14.5L9.5 21.5" stroke="#818CF8" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.65" />
          <polygon points="12.5,15.5 12.5,20.5 17,18" fill="#F8FAFC" />
          {/* Dials */}
          <circle cx="24.2" cy="14.5" r="1.7" fill="#FBBF24" />
          <circle cx="24.2" cy="19.5" r="1.7" fill="#94A3B8" />
          <path d="M22.8 23.2H25.6" stroke="#64748B" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case 'Jeux-Vidéos':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Gamepad body */}
          <path
            d="M9.5 10.5H22.5C25.5 10.5 28 13 28.4 16.5L29 21.2C29.3 23.4 27.6 25 25.7 25C24.4 25 23.3 24.2 22.5 23L20.8 20.5H11.2L9.5 23C8.7 24.2 7.6 25 6.3 25C4.4 25 2.7 23.4 3 21.2L3.6 16.5C4 13 6.5 10.5 9.5 10.5Z"
            fill="#334155"
            stroke="#94A3B8"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Cord stub */}
          <path d="M16 10.5V7.2" stroke="#64748B" strokeWidth="1.8" strokeLinecap="round" />
          {/* D-pad */}
          <path d="M9.5 13.3V18.3M7 15.8H12" stroke="#E2E8F0" strokeWidth="2.1" strokeLinecap="round" />
          {/* Face buttons */}
          <circle cx="22.5" cy="13.7" r="1.25" fill="#FBBF24" />
          <circle cx="24.9" cy="15.9" r="1.25" fill="#EF4444" />
          <circle cx="22.5" cy="18.1" r="1.25" fill="#10B981" />
          <circle cx="20.1" cy="15.9" r="1.25" fill="#38BDF8" />
        </svg>
      );

    case 'Musique':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Soundwave accents */}
          <path d="M5.5 11.5C4.5 13.8 4.5 16.5 5.5 18.8" stroke="#FBBF24" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.85" />
          <path d="M26.5 9C27.8 12 27.8 15.6 26.5 18.6" stroke="#FB7185" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.85" />
          {/* Beamed notes */}
          <path d="M13 21.5V8.5L23.5 6.2V19.2" stroke="#F43F5E" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13 11.8L23.5 9.5" stroke="#FDA4AF" strokeWidth="2.2" strokeLinecap="round" />
          <ellipse cx="10.2" cy="22.4" rx="3.4" ry="2.6" transform="rotate(-18 10.2 22.4)" fill="#FB7185" />
          <ellipse cx="20.7" cy="20.1" rx="3.4" ry="2.6" transform="rotate(-18 20.7 20.1)" fill="#FBBF24" />
        </svg>
      );

    case 'Blindtest':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Equalizer bars inside */}
          <rect x="12" y="17.5" width="2" height="5.5" rx="1" fill="#FBBF24" />
          <rect x="15" y="13.5" width="2" height="9.5" rx="1" fill="#34D399" />
          <rect x="18" y="16" width="2" height="7" rx="1" fill="#38BDF8" />
          {/* Headband */}
          <path d="M6.5 18.5V15.5C6.5 10.2 10.7 6 16 6C21.3 6 25.5 10.2 25.5 15.5V18.5" stroke="#E2E8F0" strokeWidth="2.6" strokeLinecap="round" />
          {/* Earcups */}
          <rect x="4.2" y="15.5" width="4.8" height="9.5" rx="2.4" fill="#0284C7" stroke="#7DD3FC" strokeWidth="1.3" />
          <rect x="23" y="15.5" width="4.8" height="9.5" rx="2.4" fill="#0284C7" stroke="#7DD3FC" strokeWidth="1.3" />
        </svg>
      );

    case 'Blindtest V2 (Bêta)':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Vinyl record emerging right */}
          <circle cx="19.5" cy="16" r="9" fill="#0F172A" stroke="#64748B" strokeWidth="1.2" />
          <circle cx="19.5" cy="16" r="6.3" stroke="#334155" strokeWidth="1.1" />
          <circle cx="19.5" cy="16" r="3.4" fill="#F59E0B" />
          <circle cx="19.5" cy="16" r="1.2" fill="#0F172A" />
          {/* Album sleeve left */}
          <rect x="3.8" y="6.5" width="15" height="19" rx="2" fill="#7C3AED" stroke="#C4B5FD" strokeWidth="1.2" />
          <path d="M7 11.5H15.5M7 15H12.5" stroke="#EDE9FE" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="11.3" cy="20.5" r="2.1" fill="#38BDF8" />
        </svg>
      );

    case ORDER_MUSIC_CATEGORY:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Console plate */}
          <rect x="4" y="5" width="24" height="22" rx="3" fill="#1E293B" stroke="#475569" strokeWidth="1.3" />
          {/* Tracks */}
          <path d="M10 9V23M16 9V23M22 9V23" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M10 9V23M16 9V23M22 9V23" stroke="#475569" strokeWidth="1" strokeLinecap="round" />
          {/* Staggered fader caps */}
          <rect x="7.5" y="17" width="5" height="3.2" rx="1" fill="#38BDF8" />
          <rect x="13.5" y="10.5" width="5" height="3.2" rx="1" fill="#FBBF24" />
          <rect x="19.5" y="14.5" width="5" height="3.2" rx="1" fill="#FB7185" />
        </svg>
      );

    case 'Sport':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Handles */}
          <path d="M9.5 8.5H6.5C5.4 8.5 4.8 9.4 5 10.6C5.4 13 7.2 14.6 9.8 14.8" stroke="#D97706" strokeWidth="2" strokeLinecap="round" />
          <path d="M22.5 8.5H25.5C26.6 8.5 27.2 9.4 27 10.6C26.6 13 24.8 14.6 22.2 14.8" stroke="#D97706" strokeWidth="2" strokeLinecap="round" />
          {/* Cup */}
          <path
            d="M9.5 6H22.5V12.5C22.5 16.5 19.6 19.5 16 19.5C12.4 19.5 9.5 16.5 9.5 12.5V6Z"
            fill="#FBBF24"
          />
          <path d="M11.5 7.8H14.5V13.5C14.5 15.2 15 16.5 15.5 17.5C13 17 11.5 14.8 11.5 12.5V7.8Z" fill="#FEF08A" fillOpacity="0.65" />
          {/* Stem & pedestal */}
          <rect x="14.2" y="19.2" width="3.6" height="4.8" fill="#D97706" />
          <rect x="10" y="23.8" width="12" height="3.2" rx="1" fill="#B45309" />
          {/* Star crest */}
          <path d="M16 9.2L16.9 11.1L19 11.4L17.5 12.8L17.9 14.9L16 13.9L14.1 14.9L14.5 12.8L13 11.4L15.1 11.1L16 9.2Z" fill="#92400E" />
        </svg>
      );

    case 'Football':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Turf arc */}
          <path d="M6.5 26.5C10.5 25 21.5 25 25.5 26.5" stroke="#10B981" strokeWidth="2.4" strokeLinecap="round" />
          {/* Ball sphere */}
          <circle cx="16" cy="15" r="9.8" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.2" />
          {/* Center pentagon */}
          <polygon points="16,10.8 19.8,13.6 18.3,18 13.7,18 12.2,13.6" fill="#1E293B" />
          {/* Seam lines */}
          <path d="M16 10.8V5.5M19.8 13.6L24.8 11.8M18.3 18L21.5 22.8M13.7 18L10.5 22.8M12.2 13.6L7.2 11.8" stroke="#334155" strokeWidth="1.3" />
          {/* Outer patches */}
          <path d="M13.3 5.7L16 7.5L18.7 5.7" fill="#1E293B" />
          <path d="M6.5 13.2L8.4 11.8L7.5 9.6" fill="#1E293B" />
          <path d="M25.5 13.2L23.6 11.8L24.5 9.6" fill="#1E293B" />
          <path d="M9.6 22.4L11.5 22L12.5 24.2" fill="#1E293B" />
          <path d="M22.4 22.4L20.5 22L19.5 24.2" fill="#1E293B" />
        </svg>
      );

    case FOOTBALL_CLUBS_CATEGORY:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Jersey body & sleeves */}
          <path
            d="M11.5 6.5L6.5 9.2L4.2 14.2L8.4 16.4L9.8 13.6V25.5C9.8 26.1 10.3 26.5 10.8 26.5H21.2C21.7 26.5 22.2 26.1 22.2 25.5V13.6L23.6 16.4L27.8 14.2L25.5 9.2L20.5 6.5H18.4C18 7.8 17.1 8.6 16 8.6C14.9 8.6 14 7.8 13.6 6.5H11.5Z"
            fill="#10B981"
            stroke="#047857"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Collar trim */}
          <path d="M13.5 6.5C13.9 8 14.8 8.8 16 8.8C17.2 8.8 18.1 8 18.5 6.5" stroke="#ECFDF5" strokeWidth="1.6" strokeLinecap="round" />
          {/* Sleeve stripes */}
          <path d="M5.4 11.7L9.3 13.7" stroke="#ECFDF5" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M26.6 11.7L22.7 13.7" stroke="#ECFDF5" strokeWidth="1.4" strokeLinecap="round" />
          {/* Question mark emblem */}
          <path
            d="M13.6 14.6C13.6 13.1 14.7 12.1 16 12.1C17.4 12.1 18.5 13 18.5 14.3C18.5 15.5 17.6 16.1 16.7 16.6C16.2 16.9 16 17.3 16 18"
            stroke="#090C15"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="16" cy="21" r="1.25" fill="#090C15" />
        </svg>
      );

    case 'Cuisine':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Steam wisps */}
          <path d="M12.5 8.5C11.7 7 13.3 5.8 12.5 4.2" stroke="#FDE68A" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M19.5 8.5C18.7 7 20.3 5.8 19.5 4.2" stroke="#FDE68A" strokeWidth="1.5" strokeLinecap="round" />
          {/* Top knob */}
          <circle cx="16" cy="10.2" r="2" fill="#F59E0B" />
          {/* Cloche dome */}
          <path d="M6 21.5C6 15.9 10.5 11.5 16 11.5C21.5 11.5 26 15.9 26 21.5H6Z" fill="#CBD5E1" />
          <path d="M9.2 19.5C9.5 16 11.8 13.8 14.5 13.3" stroke="#F8FAFC" strokeWidth="1.8" strokeLinecap="round" />
          {/* Serving tray */}
          <rect x="3.5" y="21.5" width="25" height="2.8" rx="1.4" fill="#F59E0B" />
          <path d="M8.5 26H23.5" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'Animaux':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Fox ears */}
          <path d="M6.5 15L7.2 5.8L13.6 10.5L6.5 15Z" fill="#EA580C" />
          <path d="M25.5 15L24.8 5.8L18.4 10.5L25.5 15Z" fill="#EA580C" />
          <path d="M8.2 12.5L8.6 8L11.8 10.5L8.2 12.5Z" fill="#FEF3C7" />
          <path d="M23.8 12.5L23.4 8L20.2 10.5L23.8 12.5Z" fill="#FEF3C7" />
          {/* Fox face */}
          <path d="M5.5 15.5C5.5 11.5 10.2 9.5 16 9.5C21.8 9.5 26.5 11.5 26.5 15.5C26.5 20.5 20.5 26 16 26C11.5 26 5.5 20.5 5.5 15.5Z" fill="#F97316" />
          {/* Cream cheeks */}
          <path d="M6 17.2C9.5 17.5 12.8 20.2 16 25.8C11.8 25.8 7.4 22.4 6 17.2Z" fill="#FEF3C7" />
          <path d="M26 17.2C22.5 17.5 19.2 20.2 16 25.8C20.2 25.8 24.6 22.4 26 17.2Z" fill="#FEF3C7" />
          {/* Eyes & nose */}
          <circle cx="12" cy="15.8" r="1.4" fill="#1E293B" />
          <circle cx="20" cy="15.8" r="1.4" fill="#1E293B" />
          <circle cx="12.4" cy="15.4" r="0.45" fill="#FFFFFF" />
          <circle cx="20.4" cy="15.4" r="0.45" fill="#FFFFFF" />
          <path d="M14.2 21.6H17.8L16 23.8L14.2 21.6Z" fill="#1E293B" />
        </svg>
      );

    case 'Drapeaux':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Pole */}
          <path d="M7.5 27V5.5" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="7.5" cy="5.2" r="1.6" fill="#FBBF24" />
          {/* Waving tricolor banner */}
          <path d="M9 7.2C12.5 5.8 16 8.8 20.5 7.4C22.5 6.8 24.5 6.5 26 7V19C24.5 18.5 22.5 18.8 20.5 19.4C16 20.8 12.5 17.8 9 19.2V7.2Z" fill="#F8FAFC" />
          <path d="M9 7.2C11.2 6.4 13.3 6.8 15 7.4V19.4C13.3 18.8 11.2 18.4 9 19.2V7.2Z" fill="#2563EB" />
          <path d="M20.5 7.4C22.5 6.8 24.5 6.5 26 7V19C24.5 18.5 22.5 18.8 20.5 19.4V7.4Z" fill="#EF4444" />
        </svg>
      );

    case GUESS_LANGUAGE_CATEGORY:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Back bubble */}
          <path
            d="M14 5.5H25.5C27.2 5.5 28.5 6.8 28.5 8.5V16.5C28.5 18.2 27.2 19.5 25.5 19.5H23.5L25 23L20.2 19.5H14C12.3 19.5 11 18.2 11 16.5V8.5C11 6.8 12.3 5.5 14 5.5Z"
            fill="#F59E0B"
          />
          {/* Front bubble */}
          <path
            d="M6.5 11.5H18C19.7 11.5 21 12.8 21 14.5V22.5C21 24.2 19.7 25.5 18 25.5H11.8L7 29L8.5 25.5H6.5C4.8 25.5 3.5 24.2 3.5 22.5V14.5C3.5 12.8 4.8 11.5 6.5 11.5Z"
            fill="#14B8A6"
            stroke="#0F172A"
            strokeWidth="1.2"
          />
          {/* Stylized speech glyphs */}
          <path d="M9 21.2L11.5 15.2L14 21.2M9.8 19.3H13.2" stroke="#F8FAFC" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="16.4" cy="18.2" r="1.2" fill="#CCFBF1" />
          <path d="M18.5 10.5H24.5M21.5 9V10.5M20 14C21.2 13 22.5 11.8 23.2 10.5" stroke="#78350F" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case ORDER_GENERAL_CATEGORY:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Ascending order blocks */}
          <rect x="4.5" y="18" width="6.2" height="9" rx="1.5" fill="#38BDF8" />
          <rect x="12.9" y="12.5" width="6.2" height="14.5" rx="1.5" fill="#A78BFA" />
          <rect x="21.3" y="7" width="6.2" height="20" rx="1.5" fill="#FBBF24" />
          {/* Rank dots / step arrow */}
          <path d="M6.5 12.5L15 5.5L19.5 5.5" stroke="#E2E8F0" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M17.2 3.8L19.8 5.5L17.2 7.2" stroke="#E2E8F0" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'RAVUS':
      return (
        <img
          src="/assets/aistudio/ravus_bw_compact.webp"
          alt=""
          referrerPolicy="no-referrer"
          aria-hidden="true"
          className={`${className} rounded-md object-cover object-top grayscale contrast-125 select-none`}
        />
      );

    case 'Meme':
      return (
        <img
          src="/assets/aistudio/meme_compact.webp"
          alt=""
          referrerPolicy="no-referrer"
          aria-hidden="true"
          className={`${className} rounded-md object-cover object-top select-none`}
        />
      );

    case 'Twitch / Youtube':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Twitch-purple broadcast window behind */}
          <path
            d="M5 6.5H21.5V18L17.5 22H13.5L10.5 25V22H5V6.5Z"
            fill="#9146FF"
          />
          <rect x="9.8" y="10.2" width="2.1" height="5.2" rx="0.8" fill="#FFFFFF" />
          <rect x="14.6" y="10.2" width="2.1" height="5.2" rx="0.8" fill="#FFFFFF" />
          {/* YouTube-crimson play card foreground */}
          <rect x="14" y="15.5" width="14.2" height="10.5" rx="2.6" fill="#EF4444" stroke="#0F172A" strokeWidth="1.4" />
          <polygon points="19.5,18.2 19.5,23.3 24.2,20.75" fill="#FFFFFF" />
        </svg>
      );

    case 'Énigmes':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Left puzzle piece */}
          <path
            d="M5.5 9.5H14.5V12.2C15.8 11.8 17 12.6 17 14C17 15.4 15.8 16.2 14.5 15.8V24.5H5.5V9.5Z"
            fill="#38BDF8"
          />
          {/* Right interlocking puzzle piece */}
          <path
            d="M15.5 9.5H26.5V24.5H15.5V16.2C17.2 16.5 18.4 15.4 18.4 14C18.4 12.6 17.2 11.5 15.5 11.8V9.5Z"
            fill="#F59E0B"
            fillOpacity="0.95"
          />
          {/* Keyhole question hint */}
          <circle cx="21.5" cy="15.5" r="2" fill="#0F172A" />
          <path d="M20.6 17L22.4 17L22.9 20.5H20.1L20.6 17Z" fill="#0F172A" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <rect x="7" y="5" width="18" height="22" rx="3" fill="#334155" stroke="#94A3B8" strokeWidth="1.3" />
          <path
            d="M16 10.5L17.6 13.8L21.2 14.3L18.6 16.8L19.2 20.4L16 18.7L12.8 20.4L13.4 16.8L10.8 14.3L14.4 13.8L16 10.5Z"
            fill="#FBBF24"
          />
        </svg>
      );
  }
}
