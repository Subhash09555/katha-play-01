import React, { useState } from 'react';
import { Film } from 'lucide-react';

interface PosterImageProps {
  src: string;
  alt: string;
  className?: string;
  title?: string;
}

export const PosterImage: React.FC<PosterImageProps> = ({
  src,
  alt,
  className = '',
  title,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1F1F2B] via-[#16161E] to-[#0B0B0F] text-zinc-400 p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Film className="w-8 h-8 text-[#F59E0B]/70 mb-2" strokeWidth={1.5} />
        {title && (
          <span className="font-display text-sm font-semibold text-zinc-200 line-clamp-2">
            {title}
          </span>
        )}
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
      loading="lazy"
    />
  );
};
