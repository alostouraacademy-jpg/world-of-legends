import React from 'react';
import type { EnglishKubraWordItem } from '../data/englishKubraCurriculum';

interface EnglishKubraWordIconProps {
  item: EnglishKubraWordItem;
  className?: string;
}

/**
 * Displays the verified local SVG asset when available (`cat`, `bag`, `dog`, `fan`)
 * and clean, child-friendly inline SVG illustrations for the remaining 26 CVC words.
 */
export const EnglishKubraWordIcon: React.FC<EnglishKubraWordIconProps> = ({
  item,
  className = 'w-28 h-28 sm:w-32 sm:h-32',
}) => {
  if (item.imageUrl) {
    return (
      <img
        src={item.imageUrl}
        alt={item.word}
        className={`${className} object-contain select-none pointer-events-none`}
        draggable={false}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 120 120"
      className={`${className} select-none`}
      role="img"
      aria-label={item.word}
      data-kubra-svg={item.id}
    >
      {renderWordVector(item.id)}
    </svg>
  );
};

function renderWordVector(id: EnglishKubraWordItem['id']): React.ReactNode {
  switch (id) {
    case 'map':
      return (
        <g>
          <polygon points="16,28 46,20 74,30 104,22 104,92 74,100 46,90 16,98" fill="#FEF3C7" stroke="#92400E" strokeWidth="3.5" strokeLinejoin="round" />
          <line x1="46" y1="20" x2="46" y2="90" stroke="#D97706" strokeWidth="2.5" />
          <line x1="74" y1="30" x2="74" y2="100" stroke="#D97706" strokeWidth="2.5" />
          <path d="M26 70 Q44 48 60 66 T92 48" fill="none" stroke="#EF4444" strokeWidth="4" strokeDasharray="6 5" strokeLinecap="round" />
          <circle cx="92" cy="46" r="7" fill="#DC2626" />
          <circle cx="92" cy="46" r="3" fill="#FFF" />
          <path d="M24 38 Q36 32 42 42 Q32 50 24 38Z" fill="#60A5FA" />
        </g>
      );
    case 'bed':
      return (
        <g>
          <rect x="14" y="34" width="12" height="58" rx="4" fill="#92400E" />
          <rect x="94" y="52" width="12" height="40" rx="4" fill="#92400E" />
          <rect x="14" y="68" width="92" height="16" rx="4" fill="#B45309" />
          <rect x="26" y="48" width="24" height="14" rx="6" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="3" />
          <path d="M26 60 H94 V72 H26 Z" fill="#60A5FA" stroke="#2563EB" strokeWidth="3" strokeLinejoin="round" />
          <rect x="44" y="58" width="50" height="14" rx="5" fill="#93C5FD" />
        </g>
      );
    case 'hen':
      return (
        <g>
          <ellipse cx="60" cy="68" rx="30" ry="24" fill="#FFFFFF" stroke="#475569" strokeWidth="3.5" />
          <circle cx="44" cy="44" r="16" fill="#FFFFFF" stroke="#475569" strokeWidth="3.5" />
          <path d="M36 28 C36 18 46 18 46 28 C48 19 57 20 55 30" fill="#EF4444" stroke="#B91C1C" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="28,44 16,49 28,53" fill="#F59E0B" stroke="#B45309" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="39" cy="42" r="3" fill="#0F172A" />
          <path d="M52 66 Q66 56 76 68 Q64 82 52 72 Z" fill="#E2E8F0" stroke="#64748B" strokeWidth="2.5" />
          <line x1="52" y1="90" x2="50" y2="104" stroke="#F59E0B" strokeWidth="4" strokeLinecap="round" />
          <line x1="68" y1="90" x2="70" y2="104" stroke="#F59E0B" strokeWidth="4" strokeLinecap="round" />
          <path d="M88 60 Q100 44 96 70 Q92 66 88 60Z" fill="#FEF08A" stroke="#CA8A04" strokeWidth="2.5" />
        </g>
      );
    case 'pen':
      return (
        <g transform="rotate(-38 60 60)">
          <rect x="24" y="48" width="64" height="22" rx="8" fill="#2563EB" stroke="#1E3A8A" strokeWidth="3.5" />
          <rect x="30" y="53" width="38" height="6" rx="3" fill="#93C5FD" />
          <polygon points="88,48 108,59 88,70" fill="#FEF3C7" stroke="#1E3A8A" strokeWidth="3" strokeLinejoin="round" />
          <polygon points="101,55 109,59 101,63" fill="#0F172A" />
          <rect x="14" y="50" width="12" height="18" rx="4" fill="#60A5FA" stroke="#1E3A8A" strokeWidth="3" />
        </g>
      );
    case 'big':
      return (
        <g>
          <circle cx="30" cy="76" r="14" fill="#CBD5E1" stroke="#475569" strokeWidth="3" />
          <circle cx="76" cy="58" r="32" fill="#3B82F6" stroke="#1D4ED8" strokeWidth="4" />
          <path d="M64 46 L76 34 L88 46" fill="none" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M76 36 V78" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M64 68 L76 80 L88 68" fill="none" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    case 'pin':
      return (
        <g transform="rotate(30 60 60)">
          <circle cx="60" cy="30" r="18" fill="#EF4444" stroke="#991B1B" strokeWidth="3.5" />
          <circle cx="53" cy="24" r="5" fill="#FCA5A5" />
          <rect x="55" y="48" width="10" height="44" rx="4" fill="#94A3B8" stroke="#475569" strokeWidth="3" />
          <polygon points="55,90 65,90 60,108" fill="#64748B" stroke="#334155" strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      );
    case 'sit':
      return (
        <g>
          <rect x="26" y="34" width="10" height="58" rx="4" fill="#92400E" />
          <rect x="26" y="64" width="46" height="10" rx="4" fill="#B45309" />
          <rect x="62" y="64" width="10" height="32" rx="4" fill="#92400E" />
          <circle cx="52" cy="28" r="12" fill="#FDBA74" stroke="#9A3412" strokeWidth="3" />
          <path d="M46 40 H60 L66 64 H44 Z" fill="#3B82F6" stroke="#1D4ED8" strokeWidth="3" strokeLinejoin="round" />
          <path d="M60 64 H82 L88 92" fill="none" stroke="#1E3A8A" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
          <ellipse cx="90" cy="96" rx="9" ry="5" fill="#EF4444" />
        </g>
      );
    case 'pot':
      return (
        <g>
          <rect x="12" y="54" width="14" height="10" rx="4" fill="#64748B" />
          <rect x="94" y="54" width="14" height="10" rx="4" fill="#64748B" />
          <path d="M24 46 H96 V82 A18 18 0 0 1 78 100 H42 A18 18 0 0 1 24 82 Z" fill="#94A3B8" stroke="#334155" strokeWidth="4" />
          <path d="M26 44 Q60 28 94 44 Z" fill="#64748B" stroke="#334155" strokeWidth="3.5" strokeLinejoin="round" />
          <circle cx="60" cy="30" r="6" fill="#EF4444" stroke="#991B1B" strokeWidth="2.5" />
          <path d="M46 20 Q42 12 48 8" fill="none" stroke="#CBD5E1" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M74 20 Q70 12 76 8" fill="none" stroke="#CBD5E1" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      );
    case 'hot':
      return (
        <g>
          <path d="M60 18 C74 36 88 50 88 70 A28 28 0 1 1 32 70 C32 54 44 40 50 32 C50 42 56 46 56 38 C56 28 58 22 60 18 Z" fill="#F97316" stroke="#C2410C" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M60 48 C70 58 74 68 74 78 A14 14 0 1 1 46 78 C46 66 54 58 60 48 Z" fill="#FACC15" />
        </g>
      );
    case 'sun':
      return (
        <g>
          {Array.from({ length: 8 }, (_, i) => {
            const ang = (i * Math.PI) / 4;
            const x1 = 60 + Math.cos(ang) * 34;
            const y1 = 60 + Math.sin(ang) * 34;
            const x2 = 60 + Math.cos(ang) * 48;
            const y2 = 60 + Math.sin(ang) * 48;
            return (
              <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#F59E0B" strokeWidth="6" strokeLinecap="round" />
            );
          })}
          <circle cx="60" cy="60" r="26" fill="#FDE047" stroke="#F59E0B" strokeWidth="4" />
          <circle cx="51" cy="56" r="3" fill="#78350F" />
          <circle cx="69" cy="56" r="3" fill="#78350F" />
          <path d="M50 67 Q60 75 70 67" fill="none" stroke="#78350F" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      );
    case 'cup':
      return (
        <g>
          <path d="M84 48 H94 A12 12 0 0 1 94 74 H82" fill="none" stroke="#0284C7" strokeWidth="7" strokeLinecap="round" />
          <path d="M26 38 H86 V72 A24 24 0 0 1 62 96 H50 A24 24 0 0 1 26 72 Z" fill="#38BDF8" stroke="#0284C7" strokeWidth="4" />
          <rect x="34" y="46" width="10" height="30" rx="5" fill="#BAE6FD" opacity="0.8" />
          <path d="M44 26 Q48 18 44 12" fill="none" stroke="#94A3B8" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M62 26 Q66 18 62 12" fill="none" stroke="#94A3B8" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      );
    case 'bus':
      return (
        <g>
          <rect x="14" y="34" width="92" height="50" rx="12" fill="#FACC15" stroke="#A16207" strokeWidth="3.5" />
          <rect x="22" y="44" width="20" height="18" rx="4" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2.5" />
          <rect x="48" y="44" width="20" height="18" rx="4" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2.5" />
          <rect x="74" y="44" width="24" height="18" rx="4" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2.5" />
          <rect x="14" y="68" width="92" height="6" fill="#EAB308" />
          <circle cx="34" cy="86" r="11" fill="#1E293B" />
          <circle cx="34" cy="86" r="4.5" fill="#CBD5E1" />
          <circle cx="86" cy="86" r="11" fill="#1E293B" />
          <circle cx="86" cy="86" r="4.5" fill="#CBD5E1" />
        </g>
      );
    case 'jam':
      return (
        <g>
          <rect x="34" y="20" width="52" height="14" rx="5" fill="#DC2626" stroke="#991B1B" strokeWidth="3" />
          <rect x="28" y="34" width="64" height="66" rx="14" fill="#F43F5E" stroke="#9F1239" strokeWidth="3.5" />
          <rect x="34" y="54" width="52" height="28" rx="6" fill="#FFF7ED" stroke="#FDBA74" strokeWidth="2.5" />
          <circle cx="60" cy="68" r="8" fill="#E11D48" />
          <path d="M56 59 L60 54 L64 59" fill="#16A34A" />
        </g>
      );
    case 'red':
      return (
        <g>
          <circle cx="60" cy="60" r="38" fill="#EF4444" stroke="#991B1B" strokeWidth="4" />
          <ellipse cx="46" cy="44" rx="10" ry="6" transform="rotate(-30 46 44)" fill="#FCA5A5" />
        </g>
      );
    case 'fin':
      return (
        <g>
          <path d="M18 82 Q60 72 102 82" fill="none" stroke="#0EA5E9" strokeWidth="6" strokeLinecap="round" />
          <path d="M24 94 Q60 84 96 94" fill="none" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" />
          <path d="M36 78 C36 44 58 26 86 24 C74 44 76 62 84 78 Z" fill="#0284C7" stroke="#075985" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M52 72 C52 54 60 44 70 40" fill="none" stroke="#BAE6FD" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      );
    case 'cap':
      return (
        <g>
          <path d="M22 68 C22 36 44 28 60 28 C78 28 94 40 94 68 Z" fill="#2563EB" stroke="#1E3A8A" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M20 68 H102 C108 68 108 78 96 78 H20 Z" fill="#1D4ED8" stroke="#1E3A8A" strokeWidth="3.5" strokeLinejoin="round" />
          <circle cx="60" cy="26" r="5" fill="#FACC15" stroke="#1E3A8A" strokeWidth="2.5" />
        </g>
      );
    case 'net':
      return (
        <g>
          <rect x="20" y="24" width="80" height="72" rx="10" fill="#F8FAFC" stroke="#0F766E" strokeWidth="4" />
          {[40, 60, 80].map((x) => (
            <line key={`v${x}`} x1={x} y1="24" x2={x} y2="96" stroke="#14B8A6" strokeWidth="3" />
          ))}
          {[42, 60, 78].map((y) => (
            <line key={`h${y}`} x1="20" y1={y} x2="100" y2={y} stroke="#14B8A6" strokeWidth="3" />
          ))}
        </g>
      );
    case 'lip':
      return (
        <g>
          <path d="M16 60 Q38 36 52 46 Q60 52 68 46 Q82 36 104 60 Q60 66 16 60 Z" fill="#F43F5E" stroke="#9F1239" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M16 60 Q60 94 104 60 Q60 66 16 60 Z" fill="#E11D48" stroke="#9F1239" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M40 70 Q60 76 76 70" fill="none" stroke="#FDA4AF" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      );
    case 'van':
      return (
        <g>
          <path d="M14 40 H74 L92 58 H106 V84 H14 Z" fill="#6366F1" stroke="#312E81" strokeWidth="3.5" strokeLinejoin="round" />
          <rect x="22" y="48" width="24" height="18" rx="3" fill="#E0E7FF" stroke="#312E81" strokeWidth="2.5" />
          <polygon points="54,48 70,48 82,60 54,60" fill="#E0E7FF" stroke="#312E81" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="34" cy="86" r="11" fill="#1E293B" />
          <circle cx="34" cy="86" r="4.5" fill="#CBD5E1" />
          <circle cx="84" cy="86" r="11" fill="#1E293B" />
          <circle cx="84" cy="86" r="4.5" fill="#CBD5E1" />
        </g>
      );
    case 'leg':
      return (
        <g>
          <path d="M46 18 H66 V76 L88 86 C96 90 94 102 82 102 H46 Z" fill="#FDBA74" stroke="#9A3412" strokeWidth="3.5" strokeLinejoin="round" />
          <rect x="44" y="18" width="24" height="22" rx="4" fill="#3B82F6" stroke="#1D4ED8" strokeWidth="3" />
          <path d="M44 82 H68 L88 90 C94 92 92 102 82 102 H44 Z" fill="#EF4444" stroke="#991B1B" strokeWidth="3" />
        </g>
      );
    case 'log':
      return (
        <g>
          <rect x="18" y="44" width="76" height="36" rx="10" fill="#92400E" stroke="#451A03" strokeWidth="3.5" />
          <ellipse cx="90" cy="62" rx="14" ry="18" fill="#FDE68A" stroke="#451A03" strokeWidth="3.5" />
          <ellipse cx="90" cy="62" rx="7" ry="9" fill="none" stroke="#B45309" strokeWidth="2.5" />
          <path d="M30 56 H64 M38 68 H72" stroke="#78350F" strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case 'wet':
      return (
        <g>
          <path d="M60 16 C40 44 26 60 26 78 A34 34 0 0 0 94 78 C94 60 80 44 60 16 Z" fill="#38BDF8" stroke="#0369A1" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M44 74 A18 18 0 0 0 60 92" fill="none" stroke="#E0F2FE" strokeWidth="5" strokeLinecap="round" />
        </g>
      );
    case 'mop':
      return (
        <g>
          <rect x="55" y="12" width="10" height="58" rx="4" fill="#B45309" stroke="#78350F" strokeWidth="2.5" />
          <rect x="34" y="66" width="52" height="10" rx="5" fill="#0284C7" stroke="#075985" strokeWidth="2.5" />
          {[36, 46, 56, 66, 76].map((x) => (
            <path key={x} d={`M${x} 76 L${x - 4} 102 Q${x} 108 ${x + 6} 102 L${x + 6} 76`} fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" strokeLinejoin="round" />
          ))}
        </g>
      );
    case 'rag':
      return (
        <g>
          <path d="M24 30 C44 22 72 34 94 26 L98 86 C76 96 48 80 22 92 Z" fill="#A78BFA" stroke="#5B21B6" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M36 48 Q60 40 82 50" fill="none" stroke="#EDE9FE" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M36 66 Q60 58 82 68" fill="none" stroke="#EDE9FE" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      );
    case 'ten':
      return (
        <g>
          <rect x="14" y="22" width="92" height="76" rx="18" fill="#10B981" stroke="#047857" strokeWidth="4" />
          <text x="60" y="79" textAnchor="middle" fill="#FFFFFF" fontSize="52" fontWeight="900" fontFamily="system-ui, sans-serif">
            10
          </text>
        </g>
      );
    case 'hut':
      return (
        <g>
          <polygon points="14,58 60,20 106,58" fill="#D97706" stroke="#78350F" strokeWidth="3.5" strokeLinejoin="round" />
          <rect x="26" y="58" width="68" height="42" rx="4" fill="#FEF3C7" stroke="#78350F" strokeWidth="3.5" />
          <path d="M50 100 V74 A10 10 0 0 1 70 74 V100 Z" fill="#92400E" stroke="#451A03" strokeWidth="3" />
          <line x1="36" y1="38" x2="84" y2="38" stroke="#92400E" strokeWidth="2.5" />
        </g>
      );
    default:
      return null;
  }
}
