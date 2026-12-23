'use client';

import React, { useState } from 'react';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  logoUrl?: string;
  companyName: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  showFrame?: boolean;
}

export function BrandLogo({
  logoUrl,
  companyName,
  size = 'md',
  className,
  showFrame = true,
}: BrandLogoProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imgFailed = Boolean(logoUrl && failedUrl === logoUrl);

  const sizeClass =
    size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-16 w-16' : 'h-11 w-11';

  return (
    <div
      className={cn(
        'shrink-0 flex items-center justify-center overflow-hidden rounded-lg',
        showFrame ? 'bg-white border border-slate-200/80 p-1' : '',
        sizeClass,
        className
      )}
      aria-label={companyName}
    >
      {logoUrl && !imgFailed ? (
        <img
          src={logoUrl}
          alt={`${companyName} logo`}
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain"
          onError={() => setFailedUrl(logoUrl || null)}
        />
      ) : (
        <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
          <polygon points="50,12 82,72 64,72 50,42 36,72 18,72" fill="var(--brand-accent, #EBA321)" />
          <polygon points="14,74 86,38 86,52 32,78 82,78 82,88 14,88" fill="var(--brand-primary, #1B2464)" />
        </svg>
      )}
    </div>
  );
}
