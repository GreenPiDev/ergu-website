// Uyarlanabilir çözünürlük. Sahnenin maliyeti piksel başına shader işidir (ölçüm, 2026-12-03: M1'de 2560×1233 pencerede
// ekran kartı ~20 ms, ana iş parçacığı ~4 ms). Ekran kartı yetişemezse çözünürlük bir adım düşer, rahatlarsa geri çıkar.
// Akıcı çalışan cihazlarda (laptop ekranı, güçlü kart) hiçbir şey değişmez.

/**
 * Çözünürlük üst sınırının çarpanları. En düşük %90: %75'te büyük ekranda görüntü belirgin yumuşuyordu, kullanıcı
 * bulanıklık istemedi (2026-12-03). %90'da büyütme gözle seçilmez.
 */
export const RESOLUTION_SCALES = [1, 0.9] as const;

// Karar penceresi (ms) ve eşikler. Ekran 60 Hz'de kilitliyken kare aralığı 16.7 ms'nin altına inmez: "rahat" demek kare
// hızına yetişmek demektir. Ortanca kullanılır, tek tük takılmalar (panel açılışı, görsel çözme) karar değiştirmez.
const WINDOW_MS = 1000;
const SLOW_FRAME_MS = 18.5;
const SMOOTH_FRAME_MS = 17.4;
// Düşmek için art arda yavaş pencere sayısı. Yükselmek için art arda rahat pencere sayısı başta UP_WINDOWS'tur; yükselince
// kısa sürede yeniden düşülürse (o seviye kaldırılamıyor) bekleme ikiye katlanır, gidip gelme olmaz.
const DOWN_WINDOWS = 2;
const UP_WINDOWS = 5;
const MAX_UP_WINDOWS = 60;
const FAILED_UP_MS = 8000;
// Sekme arka plandayken, derleme veya sayfa geçişindeki uzun kareler ölçüme girmez.
const IGNORE_FRAME_MS = 100;

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

export class ResolutionGovernor {
  level = 0;
  private frames: number[] = [];
  private windowStart = 0;
  private slow = 0;
  private smooth = 0;
  private upWindows = UP_WINDOWS;
  private lastUpAt = -Infinity;
  // Değişiklikten sonraki ilk pencere atlanır: tuval yeniden boyutlanırken kareler uzar.
  private skipWindow = false;

  /** Her karede kare aralığıyla (ms) çağrılır. Seviye değişirse yeni seviyeyi döner, yoksa null. */
  frame(now: number, deltaMs: number): number | null {
    if (deltaMs > IGNORE_FRAME_MS) {
      this.frames.length = 0;
      this.windowStart = now;
      return null;
    }
    this.frames.push(deltaMs);
    if (now - this.windowStart < WINDOW_MS) return null;
    this.windowStart = now;
    const value = this.frames.length >= 10 ? median(this.frames) : null;
    this.frames.length = 0;
    if (value === null) return null;
    if (this.skipWindow) {
      this.skipWindow = false;
      return null;
    }

    if (value > SLOW_FRAME_MS) {
      this.smooth = 0;
      this.slow += 1;
      if (this.slow >= DOWN_WINDOWS && this.level < RESOLUTION_SCALES.length - 1) {
        // Yükseldikten hemen sonra düştüyse o seviye bu cihazda fazla: bir sonraki deneme daha geç gelir.
        if (now - this.lastUpAt < FAILED_UP_MS) this.upWindows = Math.min(this.upWindows * 2, MAX_UP_WINDOWS);
        return this.change(this.level + 1);
      }
      return null;
    }
    this.slow = 0;
    if (value <= SMOOTH_FRAME_MS && this.level > 0) {
      this.smooth += 1;
      if (this.smooth >= this.upWindows) {
        this.lastUpAt = now;
        return this.change(this.level - 1);
      }
    } else {
      this.smooth = 0;
    }
    return null;
  }

  private change(level: number) {
    this.level = level;
    this.slow = 0;
    this.smooth = 0;
    this.skipWindow = true;
    return level;
  }
}
