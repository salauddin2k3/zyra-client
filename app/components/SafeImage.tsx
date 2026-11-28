'use client';

import React, { useState, useEffect } from 'react';
import { resolveImageUrl, PLACEHOLDER_PRODUCT_IMAGE } from '../lib/imageUrl';

interface SafeImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  fallbackSrc?: string | null;
  alt: string;
}

export function SafeImage({
  src,
  fallbackSrc,
  alt,
  className,
  style,
  ...props
}: SafeImageProps) {
  const primaryResolved = resolveImageUrl(src);
  const fallbackResolved = resolveImageUrl(fallbackSrc);

  const initialSrc = primaryResolved || fallbackResolved || PLACEHOLDER_PRODUCT_IMAGE;
  const [currentSrc, setCurrentSrc] = useState<string>(initialSrc);
  const [failedAttempts, setFailedAttempts] = useState<Set<string>>(new Set());

  useEffect(() => {
    const nextResolved = resolveImageUrl(src) || resolveImageUrl(fallbackSrc) || PLACEHOLDER_PRODUCT_IMAGE;
    setCurrentSrc(nextResolved);
    setFailedAttempts(new Set());
  }, [src, fallbackSrc]);

  const handleError = () => {
    setFailedAttempts((prev) => {
      const next = new Set(prev);
      next.add(currentSrc);

      // Try fallback if primary failed and hasn't been tried yet
      if (fallbackResolved && !next.has(fallbackResolved) && currentSrc !== fallbackResolved) {
        setCurrentSrc(fallbackResolved);
      } else if (currentSrc !== PLACEHOLDER_PRODUCT_IMAGE) {
        // Fall back to clean embedded SVG placeholder
        setCurrentSrc(PLACEHOLDER_PRODUCT_IMAGE);
      }

      return next;
    });
  };

  return (
    <img
      src={currentSrc}
      alt={alt}
      onError={handleError}
      className={className}
      style={{
        ...style,
        display: 'block',
      }}
      {...props}
    />
  );
}

export default SafeImage;
