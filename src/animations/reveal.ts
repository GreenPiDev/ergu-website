import { gsap, MOTION, ScrollTrigger, SplitText } from './gsap';

// Öğe ekrana bu kadar girince açılır.
const REVEAL_START = 'top 88%';

/** Başlık kelimeleri maskesinden çıkar. `useGSAP` içinde çağrılır, font ve dil değişiminde yeniden bölünür. */
export function revealWordsOnScroll(target: HTMLElement) {
  SplitText.create(target, {
    type: 'words',
    mask: 'words',
    autoSplit: true,
    onSplit: (self) =>
      gsap.from(self.words, {
        yPercent: 130,
        duration: MOTION.slow,
        ease: MOTION.ease,
        stagger: MOTION.stagger,
        scrollTrigger: { trigger: target, start: REVEAL_START, once: true },
        // Bölünmüş DOM'da kelime arası boşluklar maskenin dışında kalır ve seçim vurgusu taşar: animasyon
        // bitince başlık düz metne döner.
        onComplete: () => {
          self.revert();
        },
      }),
  });
}

/** Öğe ekrana girerken aşağıdan belirir. `useGSAP` içinde çağrılır. */
export function revealUpOnScroll(target: HTMLElement) {
  gsap.from(target, {
    y: 40,
    autoAlpha: 0,
    duration: MOTION.slow,
    ease: MOTION.ease,
    scrollTrigger: { trigger: target, start: REVEAL_START, once: true },
  });
}

/**
 * Liste satırları ekrana girdikçe, aynı anda girenler sırayla aşağıdan belirir. `useGSAP` içinde çağrılır;
 * temizlik `useGSAP` bağlamıyla yapılır.
 */
export function revealBatchOnScroll(targets: HTMLElement[]) {
  if (targets.length === 0) return;
  gsap.set(targets, { y: 24, autoAlpha: 0 });
  ScrollTrigger.batch(targets, {
    start: 'top 94%',
    once: true,
    onEnter: (batch) =>
      gsap.to(batch, { y: 0, autoAlpha: 1, duration: MOTION.slow, ease: MOTION.ease, stagger: MOTION.stagger }),
  });
}
