import React from 'react';

interface CountryFlagProps {
  code?: string;
  colors?: string[];
  className?: string;
}

function Horiz3(a: string, b: string, c: string) {
  return (
    <>
      <rect width="36" height="8" y="0" fill={a} />
      <rect width="36" height="8" y="8" fill={b} />
      <rect width="36" height="8" y="16" fill={c} />
    </>
  );
}

function Vert3(a: string, b: string, c: string) {
  return (
    <>
      <rect width="12" height="24" x="0" fill={a} />
      <rect width="12" height="24" x="12" fill={b} />
      <rect width="12" height="24" x="24" fill={c} />
    </>
  );
}

function Horiz2(a: string, b: string) {
  return (
    <>
      <rect width="36" height="12" y="0" fill={a} />
      <rect width="36" height="12" y="12" fill={b} />
    </>
  );
}

function Vert2(a: string, b: string) {
  return (
    <>
      <rect width="18" height="24" x="0" fill={a} />
      <rect width="18" height="24" x="18" fill={b} />
    </>
  );
}

function NordicCross(bg: string, cross: string, innerCross?: string) {
  return (
    <>
      <rect width="36" height="24" fill={bg} />
      <rect x="9.5" y="0" width="5" height="24" fill={cross} />
      <rect x="0" y="9.5" width="36" height="5" fill={cross} />
      {innerCross && (
        <>
          <rect x="10.75" y="0" width="2.5" height="24" fill={innerCross} />
          <rect x="0" y="10.75" width="36" height="2.5" fill={innerCross} />
        </>
      )}
    </>
  );
}

function renderFlagArtwork(code: string, colors: string[]): React.ReactNode {
  switch (code) {
    case 'FR':
      return Vert3('#0055A4', '#FFFFFF', '#EF4135');
    case 'IT':
      return Vert3('#009246', '#FFFFFF', '#CE2B37');
    case 'BE':
      return Vert3('#111111', '#FAE042', '#ED2939');
    case 'IE':
      return Vert3('#169B62', '#FFFFFF', '#FF883E');
    case 'CI':
      return Vert3('#F77F00', '#FFFFFF', '#009E60');
    case 'RO':
      return Vert3('#002B7F', '#FCD116', '#CE1126');
    case 'NG':
      return Vert3('#008751', '#FFFFFF', '#008751');
    case 'PE':
      return Vert3('#D91023', '#FFFFFF', '#D91023');
    case 'SN':
      return (
        <>
          {Vert3('#00853F', '#FDEF42', '#E31B23')}
          <polygon points="18,8.8 18.8,11.1 21.2,11.1 19.3,12.5 20,14.8 18,13.4 16,14.8 16.7,12.5 14.8,11.1 17.2,11.1" fill="#00853F" />
        </>
      );
    case 'MX':
      return (
        <>
          {Vert3('#006847', '#FFFFFF', '#CE1126')}
          <circle cx="18" cy="12" r="2.8" fill="#8B5A2B" />
        </>
      );
    case 'CA':
      return (
        <>
          <rect width="9" height="24" x="0" fill="#FF0000" />
          <rect width="18" height="24" x="9" fill="#FFFFFF" />
          <rect width="9" height="24" x="27" fill="#FF0000" />
          <polygon points="18,6 19.3,9.8 22.5,8.6 21,12.2 23.2,13.6 18.8,14.4 18.8,18 17.2,18 17.2,14.4 12.8,13.6 15,12.2 13.5,8.6 16.7,9.8" fill="#FF0000" />
        </>
      );
    case 'DE':
      return Horiz3('#111111', '#DD0000', '#FFCE00');
    case 'NL':
      return Horiz3('#AE1C28', '#FFFFFF', '#21468B');
    case 'RU':
      return Horiz3('#FFFFFF', '#0039A6', '#D52B1E');
    case 'LU':
      return Horiz3('#EA1E24', '#FFFFFF', '#00A1DE');
    case 'HU':
      return Horiz3('#CD2A3E', '#FFFFFF', '#436F4D');
    case 'AT':
      return Horiz3('#ED2939', '#FFFFFF', '#ED2939');
    case 'LT':
      return Horiz3('#FDB913', '#006A44', '#C1272D');
    case 'EE':
      return Horiz3('#0072CE', '#111111', '#FFFFFF');
    case 'EG':
      return (
        <>
          {Horiz3('#CE1126', '#FFFFFF', '#111111')}
          <circle cx="18" cy="12" r="2.1" fill="#C09300" />
        </>
      );
    case 'IQ':
      return (
        <>
          {Horiz3('#CE1126', '#FFFFFF', '#111111')}
          <rect x="13" y="10.8" width="10" height="2.4" rx="0.8" fill="#007A3D" />
        </>
      );
    case 'IR':
      return (
        <>
          {Horiz3('#239F40', '#FFFFFF', '#DA0000')}
          <circle cx="18" cy="12" r="2.2" fill="#DA0000" />
        </>
      );
    case 'IN':
      return (
        <>
          {Horiz3('#FF9933', '#FFFFFF', '#138808')}
          <circle cx="18" cy="12" r="2.8" fill="none" stroke="#000080" strokeWidth="1.1" />
          <circle cx="18" cy="12" r="0.9" fill="#000080" />
        </>
      );
    case 'ET':
      return (
        <>
          {Horiz3('#078930', '#FCDD09', '#DA121A')}
          <circle cx="18" cy="12" r="3.4" fill="#0F47AF" />
          <circle cx="18" cy="12" r="1.8" fill="none" stroke="#FCDD09" strokeWidth="0.9" />
        </>
      );
    case 'AR':
      return (
        <>
          {Horiz3('#74ACDF', '#FFFFFF', '#74ACDF')}
          <circle cx="18" cy="12" r="2.6" fill="#F6B40E" />
        </>
      );
    case 'HR':
      return (
        <>
          {Horiz3('#FF0000', '#FFFFFF', '#171796')}
          <rect x="15.4" y="8.2" width="5.2" height="6.2" rx="1" fill="#D52B1E" stroke="#FFFFFF" strokeWidth="0.7" />
        </>
      );
    case 'CO':
      return (
        <>
          <rect width="36" height="12" y="0" fill="#FCD116" />
          <rect width="36" height="6" y="12" fill="#003893" />
          <rect width="36" height="6" y="18" fill="#CE1126" />
        </>
      );
    case 'ES':
      return (
        <>
          <rect width="36" height="6" y="0" fill="#AA151B" />
          <rect width="36" height="12" y="6" fill="#F1BF00" />
          <rect width="36" height="6" y="18" fill="#AA151B" />
          <rect x="8.5" y="9" width="4" height="6" rx="1" fill="#AA151B" />
        </>
      );
    case 'ID':
      return Horiz2('#CE1126', '#FFFFFF');
    case 'MC':
      return Horiz2('#CE1126', '#FFFFFF');
    case 'PL':
      return Horiz2('#FFFFFF', '#DC143C');
    case 'UA':
      return Horiz2('#005BBB', '#FFD500');
    case 'SG':
      return (
        <>
          {Horiz2('#EF3340', '#FFFFFF')}
          <circle cx="8" cy="6" r="3.2" fill="#FFFFFF" />
          <circle cx="9.2" cy="6" r="2.7" fill="#EF3340" />
          <circle cx="11.2" cy="4.8" r="0.65" fill="#FFFFFF" />
          <circle cx="12.4" cy="6" r="0.65" fill="#FFFFFF" />
          <circle cx="11.2" cy="7.3" r="0.65" fill="#FFFFFF" />
        </>
      );
    case 'VA':
      return (
        <>
          {Vert2('#FFE000', '#FFFFFF')}
          <circle cx="27" cy="12" r="3.1" fill="#D4AF37" />
          <circle cx="27" cy="12" r="1.4" fill="#FFFFFF" />
        </>
      );
    case 'PT':
      return (
        <>
          <rect width="14" height="24" x="0" fill="#006600" />
          <rect width="22" height="24" x="14" fill="#FF0000" />
          <circle cx="14" cy="12" r="4.2" fill="#FFCC00" />
          <rect x="12.5" y="10.2" width="3" height="3.8" rx="0.6" fill="#FFFFFF" stroke="#003399" strokeWidth="0.7" />
        </>
      );
    case 'DZ':
      return (
        <>
          {Vert2('#006233', '#FFFFFF')}
          <circle cx="18.2" cy="12" r="4.5" fill="#D21034" />
          <circle cx="19.8" cy="12" r="3.6" fill="#FFFFFF" />
          <polygon points="19.5,10 20.1,11.5 21.7,11.5 20.4,12.4 20.9,13.9 19.5,13 18.1,13.9 18.6,12.4 17.3,11.5 18.9,11.5" fill="#D21034" />
        </>
      );
    case 'PK':
      return (
        <>
          <rect width="9" height="24" x="0" fill="#FFFFFF" />
          <rect width="27" height="24" x="9" fill="#01411C" />
          <circle cx="22.5" cy="12" r="5" fill="#FFFFFF" />
          <circle cx="24" cy="11" r="4.3" fill="#01411C" />
          <circle cx="24.5" cy="10.5" r="1.1" fill="#FFFFFF" />
        </>
      );
    case 'JP':
      return (
        <>
          <rect width="36" height="24" fill="#FFFFFF" />
          <circle cx="18" cy="12" r="6.2" fill="#BC002D" />
        </>
      );
    case 'BD':
      return (
        <>
          <rect width="36" height="24" fill="#006A4E" />
          <circle cx="16" cy="12" r="6.2" fill="#F42A41" />
        </>
      );
    case 'CH':
      return (
        <>
          <rect width="36" height="24" fill="#FF0000" />
          <rect x="15.5" y="5.5" width="5" height="13" fill="#FFFFFF" />
          <rect x="11.5" y="9.5" width="13" height="5" fill="#FFFFFF" />
        </>
      );
    case 'DK':
      return NordicCross('#C60C30', '#FFFFFF');
    case 'SE':
      return NordicCross('#006AA7', '#FECC00');
    case 'FI':
      return NordicCross('#FFFFFF', '#003580');
    case 'NO':
      return NordicCross('#BA0C2F', '#FFFFFF', '#00205B');
    case 'IS':
      return NordicCross('#02529C', '#FFFFFF', '#DC1E35');
    case 'CN':
      return (
        <>
          <rect width="36" height="24" fill="#DE2910" />
          <polygon points="6.5,4.2 7.3,6.6 9.8,6.6 7.8,8.1 8.5,10.5 6.5,9 4.5,10.5 5.2,8.1 3.2,6.6 5.7,6.6" fill="#FFDE00" />
          <circle cx="12.2" cy="4.2" r="0.8" fill="#FFDE00" />
          <circle cx="13.8" cy="6.2" r="0.8" fill="#FFDE00" />
          <circle cx="13.6" cy="8.7" r="0.8" fill="#FFDE00" />
          <circle cx="11.8" cy="10.4" r="0.8" fill="#FFDE00" />
        </>
      );
    case 'VN':
      return (
        <>
          <rect width="36" height="24" fill="#DA251D" />
          <polygon points="18,5.6 19.6,10.4 24.6,10.4 20.6,13.3 22.1,18.1 18,15.2 13.9,18.1 15.4,13.3 11.4,10.4 16.4,10.4" fill="#FFFF00" />
        </>
      );
    case 'MA':
      return (
        <>
          <rect width="36" height="24" fill="#C1272D" />
          <polygon
            points="18,6.6 19.4,10.6 23.6,10.6 20.2,13.1 21.5,17.1 18,14.6 14.5,17.1 15.8,13.1 12.4,10.6 16.6,10.6"
            fill="none"
            stroke="#006233"
            strokeWidth="1.4"
          />
        </>
      );
    case 'TR':
      return (
        <>
          <rect width="36" height="24" fill="#E30A17" />
          <circle cx="14.5" cy="12" r="5.3" fill="#FFFFFF" />
          <circle cx="16" cy="12" r="4.2" fill="#E30A17" />
          <polygon points="21.5,9.5 22.1,11.2 23.8,11.2 22.4,12.2 22.9,13.9 21.5,12.9 20.1,13.9 20.6,12.2 19.2,11.2 20.9,11.2" fill="#FFFFFF" />
        </>
      );
    case 'BR':
      return (
        <>
          <rect width="36" height="24" fill="#009C3B" />
          <polygon points="18,3 32,12 18,21 4,12" fill="#FFDF00" />
          <circle cx="18" cy="12" r="4.8" fill="#002776" />
          <path d="M13.5 11.2 Q18 9.8 22.5 12.6" fill="none" stroke="#FFFFFF" strokeWidth="1" />
        </>
      );
    case 'KR':
      return (
        <>
          <rect width="36" height="24" fill="#FFFFFF" />
          <circle cx="18" cy="12" r="5" fill="#CD2E3A" />
          <path d="M13,12 A5,5 0 0,0 23,12 A2.5,2.5 0 0,0 18,12 A2.5,2.5 0 0,1 13,12 Z" fill="#0047A0" />
          <rect x="8.5" y="5" width="3.5" height="1" transform="rotate(-34 10 5.5)" fill="#111111" />
          <rect x="24" y="18" width="3.5" height="1" transform="rotate(-34 25.5 18.5)" fill="#111111" />
          <rect x="24" y="5" width="3.5" height="1" transform="rotate(34 25.5 5.5)" fill="#111111" />
          <rect x="8.5" y="18" width="3.5" height="1" transform="rotate(34 10 18.5)" fill="#111111" />
        </>
      );
    case 'US':
      return (
        <>
          <rect width="36" height="24" fill="#FFFFFF" />
          {[0, 3.69, 7.38, 11.07, 14.76, 18.45, 22.14].map((y, i) => (
            <rect key={i} x="0" y={y} width="36" height="1.9" fill="#B22234" />
          ))}
          <rect width="16" height="12.9" fill="#3C3B6E" />
          {[3, 6.5, 10, 13].map((x) =>
            [2.6, 5.8, 9.2].map((y) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="0.6" fill="#FFFFFF" />
            )),
          )}
        </>
      );
    case 'MY':
      return (
        <>
          <rect width="36" height="24" fill="#FFFFFF" />
          {[0, 3.69, 7.38, 11.07, 14.76, 18.45, 22.14].map((y, i) => (
            <rect key={i} x="0" y={y} width="36" height="1.9" fill="#CC0001" />
          ))}
          <rect width="17" height="13" fill="#010066" />
          <circle cx="7.5" cy="6.5" r="3.4" fill="#FFCC00" />
          <circle cx="8.7" cy="6.5" r="2.8" fill="#010066" />
          <circle cx="11.2" cy="6.5" r="1.4" fill="#FFCC00" />
        </>
      );
    case 'GB':
      return (
        <>
          <rect width="36" height="24" fill="#012169" />
          <line x1="0" y1="0" x2="36" y2="24" stroke="#FFFFFF" strokeWidth="4.2" />
          <line x1="36" y1="0" x2="0" y2="24" stroke="#FFFFFF" strokeWidth="4.2" />
          <line x1="0" y1="0" x2="36" y2="24" stroke="#C8102E" strokeWidth="2" />
          <line x1="36" y1="0" x2="0" y2="24" stroke="#C8102E" strokeWidth="2" />
          <rect x="14.5" y="0" width="7" height="24" fill="#FFFFFF" />
          <rect x="0" y="8.5" width="36" height="7" fill="#FFFFFF" />
          <rect x="16" y="0" width="4" height="24" fill="#C8102E" />
          <rect x="0" y="10" width="36" height="4" fill="#C8102E" />
        </>
      );
    case 'AU':
      return (
        <>
          <rect width="36" height="24" fill="#012169" />
          <rect width="16" height="11" fill="#012169" />
          <line x1="0" y1="0" x2="16" y2="11" stroke="#FFFFFF" strokeWidth="2.2" />
          <line x1="16" y1="0" x2="0" y2="11" stroke="#FFFFFF" strokeWidth="2.2" />
          <rect x="6.5" y="0" width="3" height="11" fill="#FFFFFF" />
          <rect x="0" y="4" width="16" height="3" fill="#FFFFFF" />
          <rect x="7.1" y="0" width="1.8" height="11" fill="#E4002B" />
          <rect x="0" y="4.6" width="16" height="1.8" fill="#E4002B" />
          <circle cx="8" cy="17.5" r="2.1" fill="#FFFFFF" />
          <circle cx="27" cy="6" r="1.1" fill="#FFFFFF" />
          <circle cx="30.5" cy="10.5" r="1.1" fill="#FFFFFF" />
          <circle cx="24" cy="11.5" r="1.1" fill="#FFFFFF" />
          <circle cx="27" cy="17" r="1.2" fill="#FFFFFF" />
        </>
      );
    case 'NZ':
      return (
        <>
          <rect width="36" height="24" fill="#012169" />
          <line x1="0" y1="0" x2="16" y2="11" stroke="#FFFFFF" strokeWidth="2.2" />
          <line x1="16" y1="0" x2="0" y2="11" stroke="#FFFFFF" strokeWidth="2.2" />
          <rect x="6.5" y="0" width="3" height="11" fill="#FFFFFF" />
          <rect x="0" y="4" width="16" height="3" fill="#FFFFFF" />
          <rect x="7.1" y="0" width="1.8" height="11" fill="#C8102E" />
          <rect x="0" y="4.6" width="16" height="1.8" fill="#C8102E" />
          <circle cx="27" cy="5.5" r="1.2" fill="#C8102E" stroke="#FFFFFF" strokeWidth="0.5" />
          <circle cx="31" cy="10" r="1.1" fill="#C8102E" stroke="#FFFFFF" strokeWidth="0.5" />
          <circle cx="23.5" cy="11" r="1.1" fill="#C8102E" stroke="#FFFFFF" strokeWidth="0.5" />
          <circle cx="27" cy="17.5" r="1.3" fill="#C8102E" stroke="#FFFFFF" strokeWidth="0.5" />
        </>
      );
    case 'GR':
      return (
        <>
          <rect width="36" height="24" fill="#0D5EAF" />
          {[2.66, 8, 13.33, 18.66].map((y, i) => (
            <rect key={i} x="0" y={y} width="36" height="2.66" fill="#FFFFFF" />
          ))}
          <rect width="13.33" height="13.33" fill="#0D5EAF" />
          <rect x="5.3" y="0" width="2.7" height="13.33" fill="#FFFFFF" />
          <rect x="0" y="5.3" width="13.33" height="2.7" fill="#FFFFFF" />
        </>
      );
    case 'TH':
      return (
        <>
          <rect width="36" height="4" y="0" fill="#A51931" />
          <rect width="36" height="4" y="4" fill="#FFFFFF" />
          <rect width="36" height="8" y="8" fill="#2D2A4A" />
          <rect width="36" height="4" y="16" fill="#FFFFFF" />
          <rect width="36" height="4" y="20" fill="#A51931" />
        </>
      );
    case 'PH':
      return (
        <>
          {Horiz2('#0038A8', '#CE1126')}
          <polygon points="0,0 16,12 0,24" fill="#FFFFFF" />
          <circle cx="5.6" cy="12" r="2.3" fill="#FCD116" />
        </>
      );
    case 'CZ':
      return (
        <>
          {Horiz2('#FFFFFF', '#D7141A')}
          <polygon points="0,0 16,12 0,24" fill="#11457E" />
        </>
      );
    case 'CL':
      return (
        <>
          {Horiz2('#FFFFFF', '#D52B1E')}
          <rect width="13" height="12" fill="#0039A6" />
          <polygon points="6.5,3.2 7.2,5.3 9.4,5.3 7.6,6.6 8.3,8.7 6.5,7.4 4.7,8.7 5.4,6.6 3.6,5.3 5.8,5.3" fill="#FFFFFF" />
        </>
      );
    case 'UY':
      return (
        <>
          <rect width="36" height="24" fill="#FFFFFF" />
          {[2.66, 8, 13.33, 18.66].map((y, i) => (
            <rect key={i} x="0" y={y} width="36" height="2.66" fill="#0038A8" />
          ))}
          <rect width="13.5" height="13.33" fill="#FFFFFF" />
          <circle cx="6.75" cy="6.66" r="3.1" fill="#FCD116" />
        </>
      );
    case 'ZA':
      return (
        <>
          <rect width="36" height="8" y="0" fill="#DE3831" />
          <rect width="36" height="8" y="8" fill="#FFFFFF" />
          <rect width="36" height="8" y="16" fill="#002395" />
          <polygon points="0,0 15,12 0,24" fill="#007749" />
          <rect x="13" y="9.5" width="23" height="5" fill="#007749" />
          <polygon points="0,2.5 11.5,12 0,21.5" fill="#111111" stroke="#FFB81C" strokeWidth="1.5" />
        </>
      );
    case 'CD':
      return (
        <>
          <rect width="36" height="24" fill="#007FFF" />
          <line x1="-2" y1="25" x2="38" y2="-1" stroke="#F7D618" strokeWidth="6" />
          <line x1="-2" y1="25" x2="38" y2="-1" stroke="#CE1021" strokeWidth="3.6" />
          <polygon points="6.5,3.2 7.2,5.4 9.5,5.4 7.7,6.7 8.4,8.9 6.5,7.5 4.6,8.9 5.3,6.7 3.5,5.4 5.8,5.4" fill="#F7D618" />
        </>
      );
    case 'SA':
      return (
        <>
          <rect width="36" height="24" fill="#006C35" />
          <rect x="8" y="9.2" width="20" height="2.4" rx="1.1" fill="#FFFFFF" />
          <rect x="9" y="14.2" width="18" height="1.4" rx="0.7" fill="#FFFFFF" />
        </>
      );
    case 'AE':
      return (
        <>
          {Horiz3('#00732F', '#FFFFFF', '#111111')}
          <rect width="9.5" height="24" x="0" fill="#FF0000" />
        </>
      );
    case 'OM':
      return (
        <>
          {Horiz3('#FFFFFF', '#DB161B', '#008000')}
          <rect width="10" height="24" x="0" fill="#DB161B" />
          <circle cx="5" cy="5.5" r="2.1" fill="none" stroke="#FFFFFF" strokeWidth="1" />
        </>
      );
    case 'QA':
      return (
        <>
          <rect width="36" height="24" fill="#8A1538" />
          <polygon
            points="0,0 11,0 13.5,1.5 11,3 13.5,4.5 11,6 13.5,7.5 11,9 13.5,10.5 11,12 13.5,13.5 11,15 13.5,16.5 11,18 13.5,19.5 11,21 13.5,22.5 11,24 0,24"
            fill="#FFFFFF"
          />
        </>
      );
    case 'MN':
      return (
        <>
          {Vert3('#DA2032', '#0066B3', '#DA2032')}
          <circle cx="6" cy="11" r="2.2" fill="#FFD900" />
          <rect x="4.6" y="13.8" width="2.8" height="4" rx="0.6" fill="#FFD900" />
        </>
      );
    default: {
      const c1 = colors[0] || '#3B82F6';
      const c2 = colors[1] || '#F8FAFC';
      const c3 = colors[2] || c1;
      return Horiz3(c1, c2, c3);
    }
  }
}

export function CountryFlag({
  code,
  colors = ['#3B82F6', '#F8FAFC', '#1E293B'],
  className = 'h-7 w-10',
}: CountryFlagProps) {
  const upperCode = (code || '').trim().toUpperCase();
  return (
    <span
      className={`relative inline-flex shrink-0 overflow-hidden rounded-[6px] border border-white/15 bg-[#0A0E17] shadow-[0_2px_6px_rgba(0,0,0,0.35)] ${className}`}
    >
      <svg
        viewBox="0 0 36 24"
        preserveAspectRatio="none"
        className="block h-full w-full"
        aria-hidden="true"
      >
        {renderFlagArtwork(upperCode, colors)}
      </svg>
      {/* Subtle matte fabric finish */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(145deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0) 52%, rgba(0,0,0,0.12) 100%)',
        }}
      />
    </span>
  );
}
