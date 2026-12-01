import type { ReactNode } from 'react';
import styles from './IndexRow.module.css';

type IndexRowContentProps = {
  number: string;
  name: string;
  scope: string;
  /** Satırın solundaki küçük resim (dokunmatik cihazlarda projeler). */
  thumb?: ReactNode;
  /** Satırın sağındaki işaret (ör. fotoğrafı açma oku). */
  trailing?: ReactNode;
};

/** Dizin satırının içi: sıra numarası, ad ve kapsam. Geniş ekranda ad ve kapsam yan yana, dar ekranda alt alta. */
export function IndexRowContent({ number, name, scope, thumb, trailing }: IndexRowContentProps) {
  return (
    <>
      {thumb}
      <span className={styles.number} aria-hidden="true">
        {number}
      </span>
      <span className={styles.text}>
        <span className={styles.name}>{name}</span>
        {scope && <span className={styles.scope}>{scope}</span>}
      </span>
      {trailing}
    </>
  );
}
