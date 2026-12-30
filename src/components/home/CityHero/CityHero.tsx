import { type CSSProperties, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FACILITY_IDS, type FacilityId, facilityColorToken } from '../../../content/facilities';
import { usePageCurtain, usePageRevealHold } from '../../../animations/pageReveal';
import { useIsMobile, usePrefersReducedMotion } from '../../../hooks/useDevice';
import { FacilityBar } from '../FacilityBar/FacilityBar';
import { FacilityProducts } from '../FacilityProducts/FacilityProducts';
import { HomeFilm } from '../HomeFilm/HomeFilm';
import { useProductFacilities } from '../FacilityProducts/useProductFacilities';
import { setCursorLabel } from '../../ui/CustomCursor/cursorEvents';
import type { FrameInset } from './CityCanvas';
import type { Quality } from './cityRuntime';
import styles from './CityHero.module.css';

// three.js ve sahne ana pakete girmez, ayrı parça olarak iner.
const CityCanvas = lazy(() => import('./CityCanvas'));

interface NavigatorWithMemory extends Navigator {
  deviceMemory?: number;
}

function getQuality(isMobile: boolean): Quality {
  const lowMemory = ((navigator as NavigatorWithMemory).deviceMemory ?? 8) <= 4;
  if (isMobile) return lowMemory ? 'low' : 'medium';
  return 'high';
}

/**
 * Çözünürlük üst sınırı. Masaüstünde 1 (imleç akıcılığı için kullanıcı kararı). Telefonların piksel oranı 3 olduğundan
 * 1'de sahne ekranın üçte biri çözünürlükte çizilip büyütülüyor ve bulanık görünüyordu. 2 net ama takılıyordu, 1.5
 * netlik ile akıcılık arasındaki denge (kullanıcı geri bildirimi). Kenarları MSAA düzelttiği için 1.75'e çıkarıldı, yetişemezse
 * ResolutionGovernor %90'a indirir. Zayıf cihazlarda 1.25.
 */
function getMaxDpr(isMobile: boolean, quality: Quality): number {
  if (!isMobile) return 1;
  return quality === 'low' ? 1.25 : 1.75;
}

/** Telefondaki lokasyon turu (ms): ilk vurgudan önce bekleme, bir lokasyonun yanık kalışı, iki vurgu arası boşluk, parmak çekildikten sonra tura dönmeden önce bekleme, dönüşte ilk vurgudan önce bekleme. */
const TOUR_START_MS = 2500;
const TOUR_ON_MS = 2200;
const TOUR_GAP_MS = 500;
const TOUR_IDLE_MS = 1500;
const TOUR_RESUME_MS = 500;

/** Tam ekran 3D şehir. Poster yok: sahne hemen yüklenir, ilk kareler hazır olunca koyu zeminden solarak gelir. */
export function CityHero() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();
  const reducedMotion = usePrefersReducedMotion();
  const quality = getQuality(isMobile);
  const [ready, setReady] = useState(false);
  // Perdeyle gelindiyse perde, şehrin ilk kareleri çizilene kadar kalkmaz (ikonun çevresindeki yaylar döner).
  usePageRevealHold(ready);
  // Başka sayfaya gidilirken perde gelince şehir çizilmez: son kare ekranda kalır, ana iş parçacığı ve ekran kartı
  // perdenin hareketine kalır. Açılışta ve ana sayfaya gelirken perde şehrin ilk karelerini bekler, o zaman çizim sürer:
  // yalnızca şehir bir kez göründükten sonra gelen perde gidiş sayılır.
  const isCurtainUp = usePageCurtain();
  const [hasRevealed, setHasRevealed] = useState(false);
  if (ready && !isCurtainUp && !hasRevealed) setHasRevealed(true);
  const isLeaving = hasRevealed && isCurtainUp;
  const [onScreen, setOnScreen] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [facility, setFacility] = useState<FacilityId | null>(null);
  // Video oynatıcısı açıkken şehir çizilmez (oynatıcı ekranın tamamını kaplar).
  const [filmOpen, setFilmOpen] = useState(false);
  // Video kartının genişliği: lokasyon bandı soldan bu kadar yer bırakır (FacilityBar.module.css).
  const [filmReserve, setFilmReserve] = useState(0);
  // Lokasyon butonlarının satır genişliği: video kartı ilk butona kadar bu değerle uzar (HomeFilm.module.css). Satır
  // ölçülmeyen ekranda (telefon bandı) null kalır.
  const [facilityRowWidth, setFacilityRowWidth] = useState<number | null>(null);
  // Fareyle üstünde durulan lokasyon: perdesi seçili perdeyle birlikte açılır, seçimi değiştirmez. Butondan ve şehirden
  // gelen önizleme ayrı tutulur, buton önceliklidir. Tek durumda şehrin tuvali butonun önizlemesini siliyordu: tuvalden
  // butona geçerken React butonun onPointerEnter'ını pointerout sırasında çalıştırır, tuvalin yerel pointerleave'i
  // ondan sonra gelir. Tuval o an bir tesisin üstündeyse null yazıp butonun perdesini kapatıyordu.
  const [barPreview, setBarPreview] = useState<FacilityId | null>(null);
  const [cityPreview, setCityPreview] = useState<FacilityId | null>(null);
  // Telefonda hover yok: haritanın etkileşimli olduğunu hissettirmek için lokasyonlar sırayla kendiliğinden vurgulanır
  // (aşağıdaki tur). Gerçek önizleme (fare, buton) her zaman önceliklidir.
  const [tourPreview, setTourPreview] = useState<FacilityId | null>(null);
  // Turdaki adın solarken de okunması için son vurgulanan lokasyon ayrıca tutulur.
  const [tourLabel, setTourLabel] = useState<FacilityId | null>(null);
  const preview = barPreview ?? cityPreview ?? tourPreview;
  // Seçili lokasyonun ürün paneli: ilişki şehir hazır olunca çekilir. Panelin kapladığı pay kameraya geçer, seçili
  // tesis kalan alanın ortasına süzülür.
  const productFacilities = useProductFacilities(ready);
  const [frameInset, setFrameInset] = useState<FrameInset>({ right: 0, bottom: 0 });
  const updateFrameInset = useCallback(
    (next: FrameInset) =>
      setFrameInset((current) =>
        Math.abs(current.right - next.right) < 1e-3 && Math.abs(current.bottom - next.bottom) < 1e-3 ? current : next,
      ),
    [setFrameInset],
  );
  const closeProducts = useCallback(() => setFacility(null), [setFacility]);
  const { t, i18n } = useTranslation();
  // Şehirde fareyle tesisin üstüne gelince perde açılır ve imlecin yanında tesisin adı, tesisin renginde yazar.
  // Butonlarda etiket yok: adı zaten butonda yazıyor.
  const hoverFromCity = useCallback(
    (hovered: FacilityId | null) => {
      setCityPreview(hovered);
      setCursorLabel(
        hovered ? { text: t(`home.facilities.items.${hovered}`), color: `var(${facilityColorToken(hovered)})` } : null,
      );
    },
    [t, setCityPreview],
  );
  // Şehirde tesise tıklamak butonla aynı: seçer, seçili olana yeniden tıklamak veya boş yere tıklamak seçimi kaldırır.
  const pickFromCity = useCallback(
    (picked: FacilityId | null) => setFacility((current) => (picked === null || picked === current ? null : picked)),
    [setFacility],
  );
  const shown = useMemo(
    () => [facility, preview].filter((id, index, list): id is FacilityId => id !== null && list.indexOf(id) === index),
    [facility, preview],
  );

  // Tur: seçili lokasyon yokken, ekrandayken ve kullanıcı dokunmuyorken her lokasyon sırayla bir süre yanar, kısa bir
  // aradan sonra sıradaki yanar. Kullanıcı şehre dokununca veya bir lokasyon seçince durur, boşta kalınca sürer.
  const rankRef = useRef<(() => FacilityId[]) | null>(null);
  const labelRef = useRef<HTMLParagraphElement>(null);
  const [touching, setTouching] = useState(false);
  const touchTimer = useRef<number>(0);
  // Parmak basılıyken (sürükleme dahil) tur durur. Boşta kalma süresi parmak çekildiği andan sayılır: sürükleme ne kadar
  // uzarsa uzasın bıraktıktan kısa süre sonra tur kendiliğinden devam eder.
  const pauseTour = useCallback(() => {
    window.clearTimeout(touchTimer.current);
    setTouching(true);
  }, []);
  useEffect(() => {
    const release = () => {
      window.clearTimeout(touchTimer.current);
      touchTimer.current = window.setTimeout(() => setTouching(false), TOUR_IDLE_MS);
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.clearTimeout(touchTimer.current);
    };
  }, []);
  const hasToured = useRef(false);
  const tourActive = isMobile && !reducedMotion && ready && onScreen && tabVisible && !isLeaving && !facility && !touching;
  useEffect(() => {
    if (!tourActive) return;
    let last: FacilityId | null = null;
    let timer = 0;
    const show = () => {
      // Sıra bandın akışından gelir: bantta görünür ve sağdan girmekte olan lokasyon yanar, art arda aynısı olmaz.
      const ranked = rankRef.current?.() ?? [...FACILITY_IDS];
      const id = ranked.find((candidate) => candidate !== last) ?? FACILITY_IDS[0];
      last = id;
      setTourPreview(id);
      setTourLabel(id);
      timer = window.setTimeout(hide, TOUR_ON_MS);
    };
    const hide = () => {
      setTourPreview(null);
      timer = window.setTimeout(show, TOUR_GAP_MS);
    };
    timer = window.setTimeout(show, hasToured.current ? TOUR_RESUME_MS : TOUR_START_MS);
    hasToured.current = true;
    return () => {
      window.clearTimeout(timer);
      setTourPreview(null);
    };
  }, [tourActive]);

  // Yalnızca ekranda ve sekme açıkken çizilir.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.01 });
    observer.observe(wrap);
    const onVisibility = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    // Hero'da özel imleç karışımsız çizilir: 3D tuvalin üstündeki karışım kareyi uzatıyordu (CustomCursor).
    <div
      ref={wrapRef}
      className={styles.root}
      style={
        {
          '--home-film-reserve': `${filmReserve}px`,
          ...(facilityRowWidth !== null && { '--facility-row-width': `${facilityRowWidth}px` }),
        } as CSSProperties
      }
      data-cursor-blend="off"
      onPointerDown={pauseTour}
    >
      <Suspense fallback={null}>
        <CityCanvas
          className={styles.canvas}
          active={onScreen && tabVisible && !isLeaving && !filmOpen}
          ready={ready}
          quality={quality}
          maxDpr={getMaxDpr(isMobile, quality)}
          reducedMotion={reducedMotion}
          onReady={() => setReady(true)}
          facilities={shown}
          focus={facility}
          frameInset={frameInset}
          labelFacility={tourLabel}
          labelRef={labelRef}
          onHoverFacility={hoverFromCity}
          onPickFacility={pickFromCity}
        />
      </Suspense>
      <FacilityProducts
        facility={facility}
        data={productFacilities}
        onClose={closeProducts}
        onInsetChange={updateFrameInset}
      />
      {/* Telefonda turun vurguladığı lokasyonun adı, tesisin üstünde durur (fareli cihazda ad imlecin yanında yazar). Süs: butonlar zaten adlı. */}
      {tourLabel && (
        <p
          ref={labelRef}
          className={styles.tourLabel}
          data-visible={tourPreview !== null}
          style={{ '--facility-color': `var(${facilityColorToken(tourLabel)})` } as CSSProperties}
          aria-hidden="true"
        >
          {t(`home.facilities.items.${tourLabel}`).toLocaleUpperCase(i18n.language)}
        </p>
      )}
      {/* Şehir göründükten sonra sol altta video kartı; lokasyon paneli açıkken gizlenir. */}
      <HomeFilm visible={hasRevealed && !isCurtainUp && !facility} open={filmOpen} onOpenChange={setFilmOpen} onReserveChange={setFilmReserve} />
      <FacilityBar
        selected={facility}
        onSelect={setFacility}
        onPreview={setBarPreview}
        tourFacility={tourPreview}
        rankRef={rankRef}
        onRowWidthChange={setFacilityRowWidth}
      />
    </div>
  );
}
