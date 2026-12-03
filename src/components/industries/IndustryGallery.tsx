import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatIndustryNumber, type IndustryImage } from '../../content/industries';
import { Lightbox } from '../ui/Lightbox/Lightbox';
import styles from './IndustryGallery.module.css';
import { IndustryPicture } from './IndustryPicture';

// Geniş ekranda geniş kare satırın ~%60'ı, dar kare ~%40'ıdır; telefonda şeritteki kare ekranın ~%80'i.
const IMAGE_SIZES = '(max-width: 47.99rem) 80vw, (max-width: 63.99rem) 60vw, 55vw';

type IndustryGalleryProps = {
  industryName: string;
  images: IndustryImage[];
};

/**
 * Sahadan fotoğraflar. Geniş ekranda iki fotoğraflı satırlar geniş/dar ve dar/geniş diye sırayla değişir, tek kalan
 * fotoğraf satırı doldurur; telefonda yatay kaydırılan şerittir. Fotoğrafa tıklayınca tam ekran açılır.
 */
export function IndustryGallery({ industryName, images }: IndustryGalleryProps) {
  const { t } = useTranslation('industries');
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const total = formatIndustryNumber(images.length);
  const opened = openIndex === null ? null : images[openIndex];

  return (
    <>
      <ul className={styles.grid}>
        {images.map((image, index) => {
          const isLone = index === images.length - 1 && index % 2 === 0;
          // Satır sırası: 0-1 geniş/dar, 2-3 dar/geniş, sonra tekrar.
          const isWide = isLone || (index % 4 === 0 || index % 4 === 3);
          const shape = isLone ? styles.lone : isWide ? styles.wide : styles.narrow;
          return (
            <li key={image.src} className={`${styles.item} ${shape}`} data-reveal-batch>
              <button
                type="button"
                className={styles.button}
                aria-label={t('openPhoto', { index: index + 1 })}
                onClick={() => setOpenIndex(index)}
              >
                <IndustryPicture
                  image={image}
                  sizes={IMAGE_SIZES}
                  className={styles.picture}
                  imageClassName={styles.image}
                  alt={t('photoAlt', { industry: industryName, index: index + 1 })}
                />
                <span className={styles.number} aria-hidden="true">
                  {formatIndustryNumber(index + 1)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {opened && openIndex !== null && (
        <Lightbox
          src={opened.largeSrc}
          alt={t('photoAlt', { industry: industryName, index: openIndex + 1 })}
          caption={`${industryName} · ${formatIndustryNumber(openIndex + 1)} / ${total}`}
          onClose={() => setOpenIndex(null)}
        />
      )}
    </>
  );
}
