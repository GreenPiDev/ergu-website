import { type CSSProperties, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatIndustryNumber, type IndustryImage } from '../../content/industries';
import { Lightbox } from '../ui/Lightbox/Lightbox';
import styles from './IndustryGallery.module.css';
import { IndustryPicture } from './IndustryPicture';

// Satırın ekran genişliğine oranı (kenar boşlukları ve ray payı düşülmüş, yukarı yuvarlanmış).
const ROW_VIEWPORT_PERCENT = 92;

/** Telefonda şeritteki kare ekranın ~%80'i; geniş ekranda fotoğraf satırdan oranı kadar pay alır. */
function getImageSizes(share: number) {
  return `(max-width: 47.99rem) 80vw, ${Math.ceil(share * ROW_VIEWPORT_PERCENT)}vw`;
}

type IndustryGalleryProps = {
  industryName: string;
  images: IndustryImage[];
};

/**
 * Sahadan fotoğraflar. Geniş ekranda fotoğraf sayısı ne olursa olsun hepsi tek satıra sığar: aynı yükseklikte,
 * kırpılmadan, her biri en-boy oranı kadar genişlikte. Telefonda yatay kaydırılan şerittir. Fotoğrafa tıklayınca tam
 * ekran açılır.
 */
export function IndustryGallery({ industryName, images }: IndustryGalleryProps) {
  const { t } = useTranslation('industries');
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const total = formatIndustryNumber(images.length);
  const opened = openIndex === null ? null : images[openIndex];
  const ratioSum = images.reduce((sum, image) => sum + image.width / image.height, 0);

  return (
    <>
      <ul className={styles.grid}>
        {images.map((image, index) => {
          const ratio = image.width / image.height;
          return (
            <li
              key={image.src}
              className={styles.item}
              style={{ '--ratio': ratio } as CSSProperties}
              data-reveal-batch
            >
              <button
                type="button"
                className={styles.button}
                aria-label={t('openPhoto', { index: index + 1 })}
                onClick={() => setOpenIndex(index)}
              >
                <IndustryPicture
                  image={image}
                  sizes={getImageSizes(ratio / ratioSum)}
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
          // Son fotoğraftan sonra ilkine, ilkinden önce sonuncuya geçer.
          onPrevious={() => setOpenIndex((openIndex - 1 + images.length) % images.length)}
          onNext={() => setOpenIndex((openIndex + 1) % images.length)}
        />
      )}
    </>
  );
}
