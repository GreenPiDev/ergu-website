import { type Ref, type RefObject, useEffect, useImperativeHandle, useRef } from 'react';
import styles from './Footer.module.css';

/**
 * Darbenin hattı soldan sağa geçme süresi (sn), hızı (px/sn) ve çıktığı yer (px, hattın solunda, ekran dışında).
 * Süre 0 ise darbe yoktur (hareket azaltılmış).
 */
export type SurgeTiming = { duration: number; speed: number; startX: number };

/** Footer'ın hattı enerjilendirmesi için: ilk darbeyi gönderir, sonrakiler kendiliğinden ardı ardına gelir. */
export type PowerLineHandle = {
  surge: () => SurgeTiming;
};

type PowerLineProps = {
  ref?: Ref<PowerLineHandle>;
  /** Dokunma ve tıklamayla dalga çıkaran alan (footer'ın tamamı). */
  areaRef: RefObject<HTMLElement | null>;
  isStatic: boolean;
  /** Her darbe yola çıktığında: öğeler darbe üstlerinden geçerken yansın diye zamanlaması verilir. */
  onSurge?: (timing: SurgeTiming) => void;
};

type Ripple = { x: number; start: number; amplitude: number; decay: number; speed: number; isSurge: boolean };

// Dinlenirken hattın dalgası (px) ve dalga boyu (px). Yükseklik nefes alır gibi bu oranda yavaşça artıp azalır.
const IDLE_AMPLITUDE = 2;
const IDLE_BREATH = 0.35;
const IDLE_BREATH_SPEED = 0.8;
const WAVELENGTH = 140;
// Dalganın hat boyunca akış hızı (radyan/sn).
const PHASE_SPEED = 2.4;
// Fare: dalganın en yüksek hali bandın yarı yüksekliğine oranla, imlecin iki yanına yayılımı (px)
// ve hattın üstünde/altında etkilediği mesafe (px).
const HOVER_AMPLITUDE = 0.85;
const HOVER_SPREAD = 90;
const HOVER_REACH = 140;
// Dokunma ve tıklama dalgası: yayılma hızı (px/sn), genişliği (px), gücü ve sönümü (sn).
const RIPPLE_SPEED = 900;
const RIPPLE_WIDTH = 70;
const RIPPLE_AMPLITUDE = 0.9;
const RIPPLE_DECAY = 0.9;
// Enerji darbesi: daha alçak, sönmeden hattın sonuna kadar gider. Sağdan çıkınca yenisi soldan gelir.
// Ekranın dışında doğar ki hatta kesik değil süzülerek girsin.
const SURGE_AMPLITUDE = 0.55;
const SURGE_SPEED = 550;
const SURGE_START_X = -RIPPLE_WIDTH * 3;
// Bir geçişin en kısa süresi (sn). Dar ekranlarda (telefon) hat kısa olduğu için darbe bu süreye yayılır,
// geniş ekranlarda hız `SURGE_SPEED` kalır.
const SURGE_MIN_DURATION = 2.6;
// 60 fps'te her karede hedefe yaklaşma oranı, durma eşiği ve örnekleme aralığı (px).
const EASE = 0.1;
const SETTLE = 0.002;
const STEP = 3;

function gauss(distance: number, spread: number): number {
  return Math.exp(-(distance * distance) / (2 * spread * spread));
}

const TRANSPARENT = 'rgba(0, 0, 0, 0)';

/**
 * Footer'ın hemen üstündeki bölümün zemin rengi: `main`'in son öğelerinden ekran genişliğinde ve zemini olan en
 * içteki. Dalganın üstü bu renge boyanır ki footer'ın kenarı dalganın kendisi olsun. Bulunamazsa sayfa zemini.
 */
function getColorAbove(footer: HTMLElement): string {
  let color = getComputedStyle(document.body).backgroundColor;
  let element = footer.previousElementSibling;
  const minWidth = footer.getBoundingClientRect().width * 0.9;
  while (element) {
    const background = getComputedStyle(element).backgroundColor;
    if (background !== TRANSPARENT && element.getBoundingClientRect().width >= minWidth) color = background;
    element = element.lastElementChild;
  }
  return color;
}

/** `rgb(218, 126, 33)` → [218, 126, 33]. Canvas'a vurgu rengini saydamlıkla vermek için. */
function parseRgb(color: string): [number, number, number] {
  const [r = 0, g = 0, b = 0] = color.match(/[\d.]+/g)?.map(Number) ?? [];
  return [r, g, b];
}

/**
 * Footer'ın üst kenarı olan canlı hat: hafif bir sinüs dalgası. Dalganın altı footer'ın, üstü bir önceki bölümün
 * rengindedir; footer'ın kenarı dalganın kendisidir. Fare yaklaştıkça imlecin olduğu yerde büyür,
 * dokunulan veya tıklanan yerden iki yana dalga yayılır, enerjilendiği yer vurgu rengine döner.
 * Footer görünürken dalga sürekli akar, ekrandan çıkınca döngü durur.
 */
export function PowerLine({ ref, areaRef, isStatic, onSurge }: PowerLineProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const surgeRef = useRef<(() => SurgeTiming) | null>(null);
  // Döngü her render'da yeniden kurulmasın diye son geri çağırma ref'te tutulur.
  const onSurgeRef = useRef(onSurge);
  useEffect(() => {
    onSurgeRef.current = onSurge;
  });

  useImperativeHandle(ref, () => ({
    surge: () => surgeRef.current?.() ?? { duration: 0, speed: SURGE_SPEED, startX: SURGE_START_X },
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    const area = areaRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !area || !context) return;

    let width = 0;
    let height = 0;
    let lineColor = '';
    let fillColor = '';
    let colorAbove = '';
    let accent: [number, number, number] = [0, 0, 0];
    let isVisible = false;
    let frame = 0;
    let lastTime = 0;
    let phase = 0;
    let energy = 0;
    let targetEnergy = 0;
    let focusX = 0;
    let pointerX = 0;
    let ripples: Ripple[] = [];
    // İlk darbeden sonra darbeler ardı ardına gelir.
    let isSurging = false;

    const readColors = () => {
      const style = getComputedStyle(canvas);
      lineColor = style.color;
      // Vurgu rengi CSS'te caret-color'a verilir, tarayıcı onu rgb olarak çözer.
      accent = parseRgb(style.caretColor);
      fillColor = getComputedStyle(area).backgroundColor;
      colorAbove = getColorAbove(area);
    };

    const amplitudeAt = (x: number, now: number, maxAmplitude: number) => {
      let boost = energy * HOVER_AMPLITUDE * gauss(x - focusX, HOVER_SPREAD);
      for (const ripple of ripples) {
        const age = (now - ripple.start) / 1000;
        const front = age * ripple.speed;
        boost += ripple.amplitude * Math.exp(-age / ripple.decay) * gauss(Math.abs(x - ripple.x) - front, RIPPLE_WIDTH);
      }
      return Math.min(boost, 1) * maxAmplitude;
    };

    const draw = (now: number) => {
      context.fillStyle = colorAbove;
      context.fillRect(0, 0, width, height);
      const middle = height / 2;
      const maxAmplitude = Math.max(middle - 2, 0);
      const boosts: number[] = [];
      let peak = 0;
      const idleAmplitude = IDLE_AMPLITUDE * (1 + IDLE_BREATH * Math.sin((now / 1000) * IDLE_BREATH_SPEED));

      const wave = new Path2D();
      for (let x = 0; x <= width + STEP; x += STEP) {
        const boost = isStatic ? 0 : amplitudeAt(x, now, maxAmplitude);
        boosts.push(boost);
        peak = Math.max(peak, boost);
        const amplitude = isStatic ? 0 : idleAmplitude + boost;
        const y = middle + amplitude * Math.sin((x / WAVELENGTH) * Math.PI * 2 - phase);
        if (x === 0) wave.moveTo(x, y);
        else wave.lineTo(x, y);
      }

      // Dalganın altı footer'ın gövdesidir.
      const body = new Path2D(wave);
      body.lineTo(width + STEP, height);
      body.lineTo(0, height);
      body.closePath();
      context.fillStyle = fillColor;
      context.fill(body);

      context.lineWidth = 1;
      context.strokeStyle = lineColor;
      context.stroke(wave);

      // Enerjilenen yerler aynı çizginin üstüne vurgu rengiyle, dalganın yüksekliği kadar opak çizilir.
      if (peak < 0.5 || maxAmplitude === 0) return;
      const gradient = context.createLinearGradient(0, 0, width, 0);
      const [r, g, b] = accent;
      const stops = Math.min(boosts.length, 96);
      for (let index = 0; index < stops; index += 1) {
        const ratio = index / (stops - 1);
        const boost = boosts[Math.round(ratio * (boosts.length - 1))] ?? 0;
        const alpha = Math.min((boost / maxAmplitude) * 2.2, 1);
        gradient.addColorStop(ratio, `rgb(${r} ${g} ${b} / ${alpha.toFixed(3)})`);
      }
      context.lineWidth = 1.5;
      context.strokeStyle = gradient;
      context.stroke(wave);
    };

    const addSurge = (now: number) => {
      ripples.push({
        x: SURGE_START_X,
        start: now,
        amplitude: SURGE_AMPLITUDE,
        decay: Number.POSITIVE_INFINITY,
        speed: getSurgeSpeed(),
        isSurge: true,
      });
      onSurgeRef.current?.(getSurgeTiming());
    };

    /** Darbenin hızı: geniş ekranda sabit, dar ekranda geçiş en az `SURGE_MIN_DURATION` sürecek kadar yavaş. */
    const getSurgeSpeed = () => {
      const distance = width - SURGE_START_X;
      return Math.min(SURGE_SPEED, distance / SURGE_MIN_DURATION);
    };

    const getSurgeTiming = (): SurgeTiming => {
      const speed = getSurgeSpeed();
      return { duration: (width - SURGE_START_X) / speed, speed, startX: SURGE_START_X };
    };

    const tick = (now: number) => {
      const delta = lastTime ? Math.min((now - lastTime) / 1000, 0.1) : 1 / 60;
      lastTime = now;
      const ease = 1 - Math.pow(1 - EASE, delta * 60);
      energy += (targetEnergy - energy) * ease;
      focusX += (pointerX - focusX) * ease;
      phase += delta * PHASE_SPEED;
      // Dalga sönünce veya hattın iki ucundan da çıkınca bırakılır.
      ripples = ripples.filter((ripple) => {
        const age = (now - ripple.start) / 1000;
        const farthestEnd = Math.max(ripple.x, width - ripple.x);
        return Math.exp(-age / ripple.decay) > 0.01 && age * ripple.speed - RIPPLE_WIDTH * 3 < farthestEnd;
      });
      if (isSurging && !ripples.some((ripple) => ripple.isSurge)) addSurge(now);
      if (targetEnergy === 0 && energy < SETTLE) energy = 0;
      draw(now);
      // Görünür olduğu sürece döngü sürer; ekrandan çıkınca IntersectionObserver durdurur.
      frame = requestAnimationFrame(tick);
    };

    const start = () => {
      if (isStatic || frame || !isVisible) return;
      frame = requestAnimationFrame(tick);
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      readColors();
      draw(performance.now());
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !isVisible) return;
      const rect = canvas.getBoundingClientRect();
      const lineY = rect.top + rect.height / 2;
      const distance = Math.abs(event.clientY - lineY);
      const isInside = event.clientX >= rect.left && event.clientX <= rect.right;
      const next = isInside ? Math.max(1 - distance / HOVER_REACH, 0) : 0;
      // İmleç hatta ilk yaklaştığında dalga uzaktan kaymasın, olduğu yerde doğsun.
      if (targetEnergy === 0 && next > 0 && energy < SETTLE) focusX = event.clientX - rect.left;
      pointerX = event.clientX - rect.left;
      targetEnergy = next * next;
      if (targetEnergy > 0) start();
    };

    const handlePointerLeave = () => {
      targetEnergy = 0;
    };

    const handlePointerDown = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      ripples.push({
        x: event.clientX - rect.left,
        start: performance.now(),
        amplitude: RIPPLE_AMPLITUDE,
        decay: RIPPLE_DECAY,
        speed: RIPPLE_SPEED,
        isSurge: false,
      });
      start();
    };

    surgeRef.current = () => {
      if (isStatic || width === 0) return { duration: 0, speed: SURGE_SPEED, startX: SURGE_START_X };
      // Her sayfada çağrılır: üstteki bölümün rengi yeniden okunur, yoldaki darbe bırakılıp baştan başlanır.
      readColors();
      ripples = ripples.filter((ripple) => !ripple.isSurge);
      isSurging = true;
      addSurge(performance.now());
      start();
      return getSurgeTiming();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);

    const visibilityObserver = new IntersectionObserver(([entry]) => {
      isVisible = entry?.isIntersecting ?? false;
      if (isVisible) {
        // Footer sayfalar arasında kalır; üstündeki bölüm değişmiş olabilir.
        readColors();
        draw(performance.now());
        start();
      } else {
        targetEnergy = 0;
        energy = 0;
        ripples = [];
        cancelAnimationFrame(frame);
        frame = 0;
        lastTime = 0;
      }
    });
    visibilityObserver.observe(canvas);

    if (!isStatic) {
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
      document.documentElement.addEventListener('pointerleave', handlePointerLeave);
      area.addEventListener('pointerdown', handlePointerDown);
    }

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      document.documentElement.removeEventListener('pointerleave', handlePointerLeave);
      area.removeEventListener('pointerdown', handlePointerDown);
      surgeRef.current = null;
    };
  }, [areaRef, isStatic]);

  return <canvas ref={canvasRef} className={styles.line} aria-hidden="true" />;
}
