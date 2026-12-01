import { useRef, useState } from 'react';
import { gsap, ScrollTrigger, useGSAP } from '../../../animations/gsap';
import styles from './ListProgressBar.module.css';

export type ListProgressItem = {
  /** Sayaçta yazan sıra numarası (ör. 03). */
  number: string;
  /** Sağda yazan kısa ad (ör. belge kısaltması, ülke). */
  label: string;
};

type ListProgressBarProps = {
  /** Bölümdeki öğeler, `items` ile aynı sırada. */
  itemSelector: string;
  items: ListProgressItem[];
  /** Sayaçtaki toplam (ör. 25). */
  total: string;
  /** Değişince ölçüler yeniden alınır (ör. dil). */
  refreshKey?: string;
};

/**
 * Telefonda uzun listelerin altındaki sabit şerit: solda sayaç, sağda bakılan öğenin kısa adı. Kaydırdıkça vurgu
 * rengindeki dolgu soldan dolar. Sayfanın en üstünden listenin sonu ekrana gelene kadar dolar; liste ekrandan çıkarken
 * veya zaten ekrana sığıyorsa gizlenir. Bilgi amaçlıdır, ekran okuyucudan gizlidir.
 *
 * İlerlemesi gösterilen bölümün doğrudan içine konur, bölüm şeridin üst öğesinden bulunur. Bölümün ref'i dışarıdan
 * verilmez: React alt bileşenin efektlerini üst öğenin ref'i bağlanmadan önce çalıştırır, kurulumda ref boş kalırdı.
 *
 * Bakılan öğe, ilk öğenin ortasından son öğenin ortasına kaydırmayla birlikte inen çizgideki öğedir: ekranın orta
 * kısmındadır, sayfanın başında ilk, sonunda son öğeyi gösterir.
 */
export function ListProgressBar({ itemSelector, items, total, refreshKey = '' }: ListProgressBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const fillLabelRef = useRef<HTMLSpanElement>(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  useGSAP(
    () => {
      const bar = barRef.current;
      const target = bar?.parentElement;
      if (!bar || !target) return;

      // Dolgu soldan kayarak gelir; üstündeki beyaz yazı ters yöne aynı miktarda kayıp yerinde kalır.
      const show = (progress: number) => {
        gsap.set(fillRef.current, { x: 0, xPercent: (progress - 1) * 100 });
        gsap.set(fillLabelRef.current, { x: 0, xPercent: (1 - progress) * 100 });

        const elements = Array.from(target.querySelectorAll<HTMLElement>(itemSelector));
        const first = elements[0];
        const last = elements[elements.length - 1];
        if (!first || !last) return;
        const top = (element: HTMLElement) => element.getBoundingClientRect().top + window.scrollY;
        const center = (element: HTMLElement) => top(element) + element.offsetHeight / 2;
        const line = center(first) + (center(last) - center(first)) * progress;
        setCurrentIndex(Math.max(0, elements.findLastIndex((element) => top(element) <= line)));
      };

      const hide = (isHidden: boolean) => bar.toggleAttribute('data-hidden', isHidden);
      show(0);
      ScrollTrigger.create({
        trigger: target,
        start: 0,
        end: 'bottom bottom',
        onUpdate: (self) => show(self.progress),
        onRefresh: (self) => {
          show(self.progress);
          bar.toggleAttribute('data-static', self.end <= self.start);
        },
      });
      ScrollTrigger.create({
        trigger: target,
        start: 'bottom 60%',
        end: 'max',
        onToggle: (self) => hide(self.isActive),
        onRefresh: (self) => hide(self.isActive),
      });

      return () => {
        bar.removeAttribute('data-hidden');
        bar.removeAttribute('data-static');
      };
    },
    { dependencies: [itemSelector, items.length, refreshKey], revertOnUpdate: true },
  );

  const current = items[currentIndex];
  // Aynı içerik iki katmandır: zeminde koyu, dolgunun üstünde beyaz.
  const label = (
    <>
      <span className={styles.counter}>
        <span>{current?.number}</span>
        <span className={styles.total}>/{total}</span>
      </span>
      <span className={styles.name}>{current?.label}</span>
    </>
  );

  return (
    <div ref={barRef} className={styles.bar} aria-hidden="true">
      <span className={styles.label}>{label}</span>
      <span ref={fillRef} className={styles.fill}>
        <span ref={fillLabelRef} className={styles.label}>
          {label}
        </span>
      </span>
    </div>
  );
}
