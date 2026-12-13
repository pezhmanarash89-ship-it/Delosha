import React, { useState } from 'react';
import { CakeSlice } from 'lucide-react';

export const DeloshaWordmark: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <span className="inline-flex items-center gap-2 select-none whitespace-nowrap shrink-0" dir="ltr">
    <span className="inline-flex flex-col items-center leading-none">
      <span
        className={`font-brand-serif italic font-bold tracking-tight text-[#42200E] ${
          compact ? 'text-xl' : 'text-2xl md:text-[28px]'
        }`}
      >
        Delosha
      </span>
      {!compact && (
        <span className="text-[9px] tracking-[0.26em] text-[#9A632D] font-semibold mt-0.5">
          PATISSERIE
        </span>
      )}
    </span>
    <span className="text-[#C8833D]" aria-hidden="true">
      <svg width={compact ? 18 : 22} height={compact ? 18 : 22} viewBox="0 0 24 24" fill="none">
        <path
          d="M12 20.2C12 20.2 4.5 15.1 4.5 9.4C4.5 6.8 6.5 4.8 9 4.8C10.5 4.8 11.5 5.6 12 6.5C12.5 5.6 13.5 4.8 15 4.8C17.5 4.8 19.5 6.8 19.5 9.4C19.5 15.1 12 20.2 12 20.2Z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  </span>
);

export const SafeImage: React.FC<{
  src?: string | null;
  alt: string;
  className?: string;
}> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F4E6D2] to-[#EAD2B5] text-[#6E3C12] p-4 ${className}`}
        role="img"
        aria-label={alt}
      >
        <CakeSlice className="w-8 h-8 opacity-70 mb-1.5" />
        <span className="text-xs font-medium text-center line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
