import styles from './IndexStatus.module.css';

/** Liste yüklenirken, boşken veya yüklenemediğinde hero'nun altındaki tek mesaj. */
export function IndexStatus({ message }: { message: string }) {
  return (
    <section className={styles.status} data-surface="light">
      <p className={styles.message} role="status">
        {message}
      </p>
    </section>
  );
}
