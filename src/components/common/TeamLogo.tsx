import { useState } from 'react';
import { getOfficialTeamLogoPath } from '../../data/teams';
import { cn } from '../../utils/cn';

export type TeamLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<TeamLogoSize, string> = {
  xs: 'w-7 h-7 rounded-md',
  sm: 'w-10 h-10 rounded-lg',
  md: 'w-14 h-14 rounded-xl',
  lg: 'w-16 h-16 rounded-xl',
  xl: 'w-24 h-24 rounded-2xl',
};

interface TeamLogoProps {
  teamId?: string;
  src?: string;
  fallbackSrc?: string;
  alt: string;
  size?: TeamLogoSize;
  framed?: boolean;
  className?: string;
}

/**
 * Reusable TeamLogo component preserving exact 1:1 proportions and original
 * STROOM franchise crest artwork with automatic local asset fallback.
 */
export function TeamLogo({
  teamId,
  src,
  fallbackSrc,
  alt,
  size = 'md',
  framed = true,
  className,
}: TeamLogoProps) {
  const canonicalFallback =
    fallbackSrc || (teamId ? getOfficialTeamLogoPath(teamId) : '');
  const primarySrc = src || canonicalFallback;
  const [failedPrimary, setFailedPrimary] = useState(false);

  const resolvedSrc = failedPrimary && canonicalFallback ? canonicalFallback : primarySrc;

  return (
    <div
      className={cn(
        'relative aspect-square shrink-0 overflow-hidden bg-[#0B0C10] select-none',
        framed && 'border border-white/15 shadow-sm',
        SIZE_CLASSES[size],
        className
      )}
    >
      <img
        src={resolvedSrc}
        alt={`${alt} Official STROOM Crest`}
        loading="lazy"
        decoding="async"
        onError={() => {
          if (!failedPrimary && canonicalFallback && resolvedSrc !== canonicalFallback) {
            setFailedPrimary(true);
          }
        }}
        className="w-full h-full object-contain block"
      />
    </div>
  );
}
