import type { SyntheticEvent } from 'react';
import type { IndustryImage } from '../../content/industries';

type IndustryPictureProps = {
  image: IndustryImage;
  sizes: string;
  className?: string;
  imageClassName?: string;
  /** Boşsa görsel dekoratiftir (ad yanında yazıyorsa). */
  alt?: string;
  isPriority?: boolean;
  onSettle?: (event: SyntheticEvent<HTMLImageElement>) => void;
};

/** AVIF, desteklenmezse WebP; tarayıcı ekrana uygun genişliği `sizes` ile seçer. */
export function IndustryPicture({
  image,
  sizes,
  className,
  imageClassName,
  alt = '',
  isPriority = false,
  onSettle,
}: IndustryPictureProps) {
  return (
    <picture className={className}>
      <source type="image/avif" srcSet={image.avifSrcSet} sizes={sizes} />
      <img
        className={imageClassName}
        src={image.src}
        srcSet={image.webpSrcSet}
        sizes={sizes}
        width={image.width}
        height={image.height}
        alt={alt}
        loading={isPriority ? 'eager' : 'lazy'}
        fetchPriority={isPriority ? 'high' : 'auto'}
        decoding="async"
        onLoad={onSettle}
        onError={onSettle}
      />
    </picture>
  );
}
