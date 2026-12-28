'use client'
import { FC } from 'react';
import Image from 'next/image';
import { getSchoolName, resolveSchoolLogo, resolveSchoolMark } from '@/lib/schoolUtils';

interface SchoolLogoProps {
  /** School enum code (e.g. "ALHAADIACADEMY"). Null renders a neutral fallback. */
  schoolCode: string | null;
  /** A logo uploaded in Observe → Schools (absolute URL); wins over the built-in file. */
  logoUrl?: string | null;
  /** The school's name when the caller knows it (alt text and the initial). */
  name?: string | null;
  /** Rendered square size in px. Defaults to 40. */
  size?: number;
  /** The emblem without the logo's own words, for a small place beside the school's name. */
  mark?: boolean;
  /** Extra classes for the outer container. */
  className?: string;
}

/**
 * Tenant brand mark. Renders the school's configured logo when one exists,
 * otherwise an initial-letter avatar in the SchoolMule teal so
 * every tenant still looks intentional. Reusable across header, login, etc.
 */
const SchoolLogo: FC<SchoolLogoProps> = ({ schoolCode, logoUrl, name, size = 40, mark = false, className = '' }) => {
  const logoSrc = (mark ? resolveSchoolMark : resolveSchoolLogo)(schoolCode, logoUrl);
  const schoolName = name?.trim() || (schoolCode ? getSchoolName(schoolCode) : null);
  const dimensions = { width: size, height: size };

  if (logoSrc) {
    return (
      <div
        style={dimensions}
        className={`flex-shrink-0 flex items-center justify-center rounded-xl bg-white ring-1 ring-line overflow-hidden ${className}`}
      >
        <Image
          src={logoSrc}
          alt={schoolName ?? 'School logo'}
          width={size}
          height={size}
          unoptimized
          className={`w-full h-full object-contain ${mark ? 'p-1' : 'p-0.5'}`}
        />
      </div>
    );
  }

  const initial = (schoolName ?? 'S').charAt(0).toUpperCase();

  return (
    <div
      style={dimensions}
      className={`flex-shrink-0 flex items-center justify-center rounded-xl bg-accent text-white font-semibold ${className}`}
    >
      {initial}
    </div>
  );
};

export default SchoolLogo;
