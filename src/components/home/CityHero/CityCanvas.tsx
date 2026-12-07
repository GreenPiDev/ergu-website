import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { type RefObject, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import config from '../../../content/city-config.json';
import { type FacilityId, facilityColorToken } from '../../../content/facilities';
import {
  type Atmosphere,
  type CameraFocus,
  type CityConfig,
  type Quality,
  CameraDirector,
  bakeHeightField,
  createAtmosphere,
  prepareCity,
} from './cityRuntime';
import { CityPostFx } from './cityPostFx';
import { FacilityHighlight, curtainHeight } from './cityHighlight';
import { setCursorInteractive } from '../../ui/CustomCursor/cursorEvents';
import { FACILITY_RECTS, facilityPickBoxes, pickFacility } from './cityLayout';
import { CityPerfProbe } from './CityPerfProbe';
import { CITY_DEBUG, applyCityDebug } from './cityDebug';
import { RESOLUTION_SCALES, ResolutionGovernor } from './cityResolution';

const CITY_CONFIG: CityConfig = config;
const HERO_POSITION = new THREE.Vector3().fromArray(CITY_CONFIG.hero.position);
const MODEL_URL = '/models/smart_city.glb';
// 0 başlangıç görünümü (cityRuntime içindeki BASE_LOOK: alacakaranlık), 1 mavi saat.
const TIME_OF_DAY = 0;

/** Bloom ve renk düzeltme. Öncelikli useFrame çizimi R3F'ten devralır: sahneyi çizer, sonra efektleri uygular. */
function PostFx({ quality }: { quality: Quality }) {
  const { gl, scene, camera, size, viewport } = useThree();
  const fx = useMemo(() => new CityPostFx(gl, { bloom: quality === 'high' ? 1.3 : 1.1 }), [gl, quality]);
  useEffect(() => () => fx.dispose(), [fx]);
  useEffect(() => {
    const buffer = gl.getDrawingBufferSize(new THREE.Vector2());
    fx.setSize(buffer.x, buffer.y);
  }, [fx, gl, size, viewport.dpr]);
  useFrame(() => fx.render(scene, camera), 1);
  return null;
}

/** Sahne ile kare zamanlayıcısı arasındaki ortak durum (her karede okunur, React durumu değildir). */
class LoopState {
  /** Ziyaretçi kamerayı hareket ettiriyor: ekranın tam yenileme hızında çizilir. */
  fullRate = false;
  /** Shader'lar derlenirken çizim bekler: erken çizim derlemeyi ana iş parçacığında senkron bitirmeye zorlardı. */
  paused = true;

  setFullRate(value: boolean) {
    this.fullRate = value;
  }

  setPaused(value: boolean) {
    this.paused = value;
  }
}

// Yenileme hızı tahmini: son karelerin aralıklarından düşük bir yüzdelik (takılan kareler tahmini bozmaz).
const REFRESH_SAMPLES = 60;
const REFRESH_PERCENTILE = 0.2;

/**
 * Kare zamanlayıcısı. Tuval `frameloop="never"` ile çalışır, çizimi bu döngü başlatır. Yüksek yenileme hızlı ekranlarda
 * (120/144 Hz) boşta kareler ekran karesi sırasıyla atlanır, saniyede ~60 kare çizilir: dron dönüşü ve trafik yavaş,
 * fazlası görünmez ama ekran kartının işini katlar. Atlama ekranın karelerine bölünerek yapılır, zaman eşiğiyle değil:
 * aralıklar eşit kalır, takılma görünmez (144 Hz'de 72 kare). Kamera ziyaretçinin eylemiyle hareket ederken tam hız.
 * Safari ProMotion'da da rAF'ı 60'ta tuttuğu için orada bir şey değişmez.
 */
function FrameScheduler({ active, loop }: { active: boolean; loop: LoopState }) {
  const advance = useThree((state) => state.advance);
  const get = useThree((state) => state.get);
  useEffect(() => {
    if (!active) return;
    const deltas: number[] = [];
    let interval = 1000 / 60;
    let last = -1;
    let sinceRender = Infinity;
    let primed = false;
    let raf = requestAnimationFrame(function tick(now) {
      raf = requestAnimationFrame(tick);
      if (last >= 0) {
        const delta = now - last;
        if (delta > 0 && delta < 100) deltas.push(delta);
        if (deltas.length >= REFRESH_SAMPLES) {
          deltas.sort((a, b) => a - b);
          interval = deltas[Math.floor(deltas.length * REFRESH_PERCENTILE)];
          deltas.length = 0;
        }
      }
      last = now;
      if (loop.paused) return;
      // 60 Hz'in kaç katı: 120 Hz'de 2, 144 Hz'de 2, 240 Hz'de 4, 60 ve 90 Hz'de 1 (hiçbir zaman 60'ın altına inilmez).
      const divisor = loop.fullRate ? 1 : Math.max(1, Math.floor(1000 / interval / 60 + 0.1));
      if (++sinceRender < divisor) return;
      sinceRender = 0;
      const seconds = now / 1000;
      if (!primed) {
        // `never` modunda kare süresi saatin son değerinden hesaplanır: ilk karede sayfa açılışından beri geçen süre
        // çıkmasın diye saat bir kare öncesine ayarlanır (çizim durup yeniden başlayınca da).
        get().clock.elapsedTime = seconds - interval / 1000;
        primed = true;
      }
      advance(seconds);
    });
    return () => cancelAnimationFrame(raf);
  }, [active, advance, get, loop]);
  return null;
}

export type FrameInset = { right: number; bottom: number };

interface CitySceneProps {
  quality: Quality;
  reducedMotion: boolean;
  onReady: () => void;
  /** Işık perdesiyle sınırları gösterilen tesisler (seçili ve fareyle üstünde durulan). */
  facilities: readonly FacilityId[];
  /** Kameranın uçup çevresinde döndüğü seçili tesis (null: şehrin geneli). */
  focus: FacilityId | null;
  /** Ekranın sağdan ve alttan panelle kaplanan oranı (0..1); sahne kalan alanın ortasına kayar. */
  frameInset: FrameInset;
  /** Fare şehirde bir tesisin üstüne gelince tesis, ayrılınca null (yalnızca fare). */
  onHoverFacility: (facility: FacilityId | null) => void;
  /** Şehre tıklanınca (dokunma dahil) altındaki tesis, boş yere tıklanınca null. */
  onPickFacility: (facility: FacilityId | null) => void;
  /** Adı tesisin üstünde gösterilen lokasyon (telefondaki tur) ve adın yazıldığı öğe: konumu her karede --x/--y ile verilir. */
  labelFacility: FacilityId | null;
  labelRef: RefObject<HTMLElement | null>;
  /** Ekran kartı yetişemeyince (veya rahatlayınca) yeni çözünürlük seviyesi (RESOLUTION_SCALES indeksi). */
  onResolutionLevel: (level: number) => void;
  loop: LoopState;
}

/** Perde rengi tesisin tasarım token'ından okunur (--color-facility-*). */
function facilityColor(id: FacilityId) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(facilityColorToken(id)).trim();
  return new THREE.Color(value || '#ffffff');
}

function CityScene({
  quality,
  reducedMotion,
  onReady,
  facilities,
  focus,
  frameInset,
  labelFacility,
  labelRef,
  onHoverFacility,
  onPickFacility,
  onResolutionLevel,
  loop,
}: CitySceneProps) {
  const { gl, scene, camera, size } = useThree();
  const gltf = useLoader(GLTFLoader, MODEL_URL, (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });

  // Şehir ve kamera sahneye ışık eklemez, ışıklar efektte kurulup temizlenir (StrictMode çift çalıştırır).
  const { city, director } = useMemo(
    () => ({
      city: prepareCity(gltf.scene, CITY_CONFIG, { quality, people: CITY_DEBUG.people }),
      director: new CameraDirector(camera as THREE.PerspectiveCamera, CITY_CONFIG, {
        idleOrbit: !reducedMotion,
        parallax: !reducedMotion,
      }),
    }),
    [gltf, camera, quality, reducedMotion],
  );
  const atmosphereRef = useRef<Atmosphere | null>(null);
  const highlight = useMemo(() => new FacilityHighlight(), []);
  useEffect(() => () => highlight.dispose(), [highlight]);
  useEffect(() => {
    highlight.show(facilities.map((id) => ({ key: id, rect: FACILITY_RECTS[id], color: facilityColor(id) })));
  }, [highlight, facilities]);

  useEffect(() => {
    // Geliştirmedeki ölçüm anahtarı (`?grounds=0`); production'da bir şey yapmaz.
    applyCityDebug(gltf.scene);
    // Yükseklik haritası (ortam gölgesi) ışıklar kurulmadan önce, şehir sahneye eklendikten sonra bir kez çizilir.
    const heightField = bakeHeightField(gl, scene, gltf.scene, quality);
    const atmosphere = createAtmosphere(gl, scene, gltf.scene, { quality, timeOfDay: TIME_OF_DAY });
    atmosphereRef.current = atmosphere;

    // Shader'lar ışıklar, sis ve ortam kurulduktan sonra paralel derlenir (KHR_parallel_shader_compile varsa ana iş
    // parçacığını bloklamaz), bitene kadar çizim bekler. Mesafeye göre gizlenen nesneler (LOD) derleme anında geçici
    // olarak görünür yapılır: yoksa ilk göründükleri uçuşta derlenip takılma yaparlardı. `compileAsync` nesneleri
    // senkron toplar, görünürlük hemen geri alınır.
    let cancelled = false;
    loop.setPaused(true);
    const shown: THREE.Object3D[] = [];
    gltf.scene.traverse((object) => {
      const data = object.userData as { lodMaxDistance?: number; lodMinDistance?: number };
      if (!object.visible && (data.lodMaxDistance || data.lodMinDistance)) shown.push(object);
    });
    for (const object of shown) object.visible = true;
    const compiled = gl.compileAsync(scene, camera);
    for (const object of shown) object.visible = false;
    compiled
      .catch(() => undefined)
      .then(() => {
        if (!cancelled) loop.setPaused(false);
      });

    return () => {
      cancelled = true;
      atmosphere.dispose();
      heightField.dispose();
      atmosphereRef.current = null;
    };
  }, [gl, scene, camera, gltf, quality, city, loop]);

  useEffect(() => {
    director.setAspect(size.width / size.height);
  }, [director, size]);

  // Şehirde tesis seçme: her tesisin görünmez kutularına ışın atılır (şehir hazırlandıktan sonra bir kez kurulur).
  // `city` bağımlılığı sırayı garanti eder: kutular yerleşim ve bina bölmeden sonra hesaplanır.
  const picks = useMemo(() => (city ? facilityPickBoxes(gltf.scene) : []), [gltf, city]);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);

  // Kamera odağı: tesis sınırı ve kadraja girmesi gereken yükseklik (en yüksek yapı veya ışık perdesi).
  const focusTargets = useMemo(() => {
    const targets = new Map<FacilityId, CameraFocus>();
    for (const { id, boxes } of picks) {
      const rect = FACILITY_RECTS[id];
      const height = Math.max(curtainHeight(rect), ...boxes.map((box) => box.max.y));
      targets.set(id, { ...rect, height });
    }
    return targets;
  }, [picks]);
  useEffect(() => {
    director.setFocus(focus ? (focusTargets.get(focus) ?? null) : null, reducedMotion);
  }, [director, focus, focusTargets, reducedMotion]);
  useEffect(() => {
    director.setFrameInset(frameInset.right, frameInset.bottom, reducedMotion);
  }, [director, frameInset, reducedMotion]);
  const pointer = useRef({ ndc: new THREE.Vector2(), inside: false, mouse: false, moved: false });
  // Son tesis aramasındaki kamera: fare de kamera da kıpırdamadıysa arama tekrarlanmaz.
  const lastPickCamera = useRef(new THREE.Matrix4());
  // Sürükleyerek döndürme (fare ve dokunma). Basılan nokta eşiği aşınca sürükleme başlar, sürüklemeden sonraki tıklama
  // seçim sayılmaz. Dokunmada tuval `touch-action: none` taşır: tarayıcı kaydırma ve yenileme çekmesi yapmaz, yatay ve
  // dikey hareketin tamamı fareyle sürüklemedeki gibi şehri çevirir.
  const drag = useRef({ id: -1, startX: 0, startY: 0, lastX: 0, lastY: 0, active: false, moved: false });
  // Ekrandaki parmaklar; iki parmak varken kıstırma yakınlaştırır.
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef({ active: false, distance: 0 });
  const hovered = useRef<FacilityId | null>(null);
  const handlers = useRef({ onHoverFacility, onPickFacility, onResolutionLevel });
  useEffect(() => {
    handlers.current = { onHoverFacility, onPickFacility, onResolutionLevel };
  }, [onHoverFacility, onPickFacility, onResolutionLevel]);
  const governor = useMemo(() => new ResolutionGovernor(), []);

  const pickAt = useCallback(
    (ndc: THREE.Vector2) => {
      raycaster.setFromCamera(ndc, camera);
      return pickFacility(raycaster.ray, picks);
    },
    [raycaster, camera, picks],
  );
  const setHovered = useCallback(
    (facility: FacilityId | null) => {
      if (hovered.current === facility) return;
      hovered.current = facility;
      handlers.current.onHoverFacility(facility);
      // Fare olan cihazlarda yerel imleç gizli, sitenin imleci tıklanabilir haline geçer.
      setCursorInteractive(facility !== null);
    },
    [],
  );

  useEffect(() => {
    const element = gl.domElement;
    const touchMap = touches.current;
    const pinchState = pinch.current;
    const toNdc = (event: PointerEvent | MouseEvent, target: THREE.Vector2) => {
      const rect = element.getBoundingClientRect();
      return target.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    };
    const DRAG_THRESHOLD = 5;
    const touchDistance = () => {
      const [a, b] = [...touches.current.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') {
        if (event.button !== 0) return;
        // Sürükleme sayfada metin seçmesin.
        event.preventDefault();
      } else {
        touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (touches.current.size > 2) return;
        if (touches.current.size === 2) {
          // İkinci parmak: döndürme biter, kıstırma başlar. Hareket tıklama sayılmaz.
          if (drag.current.active && drag.current.moved) director.endDrag();
          drag.current.active = false;
          drag.current.moved = true;
          Object.assign(pinch.current, { active: true, distance: touchDistance() });
          setHovered(null);
          return;
        }
      }
      element.setPointerCapture(event.pointerId);
      drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, lastX: event.clientX, lastY: event.clientY, active: true, moved: false };
    };
    const onUp = (event: PointerEvent) => {
      touches.current.delete(event.pointerId);
      // Kıstırmadan sonra kalan parmak döndürmeye geçmez, şehir sıçramaz.
      if (pinch.current.active && touches.current.size < 2) pinch.current.active = false;
      const state = drag.current;
      if (!state.active || event.pointerId !== state.id) return;
      state.active = false;
      if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
      if (state.moved) director.endDrag();
    };
    const onMove = (event: PointerEvent) => {
      const touch = touches.current.get(event.pointerId);
      if (touch) {
        touch.x = event.clientX;
        touch.y = event.clientY;
        if (pinch.current.active && touches.current.size === 2) {
          const distance = touchDistance();
          const [a, b] = [...touches.current.values()];
          const rect = element.getBoundingClientRect();
          const middle = new THREE.Vector2(
            (((a.x + b.x) / 2 - rect.left) / rect.width) * 2 - 1,
            -(((a.y + b.y) / 2 - rect.top) / rect.height) * 2 + 1,
          );
          director.pinchBy(distance / pinch.current.distance, middle);
          pinch.current.distance = distance;
          return;
        }
      }
      const state = drag.current;
      if (state.active && event.pointerId === state.id) {
        if (!state.moved && Math.hypot(event.clientX - state.startX, event.clientY - state.startY) > DRAG_THRESHOLD) {
          state.moved = true;
          state.lastX = event.clientX;
          state.lastY = event.clientY;
          director.beginDrag();
          setHovered(null);
        }
        if (state.moved) {
          director.dragBy(event.clientX - state.lastX, event.clientY - state.lastY);
          state.lastX = event.clientX;
          state.lastY = event.clientY;
        }
      }
      toNdc(event, pointer.current.ndc);
      pointer.current.moved = true;
      pointer.current.inside = true;
      pointer.current.mouse = event.pointerType === 'mouse';
    };
    const onLeave = () => {
      pointer.current.inside = false;
      setHovered(null);
    };
    const onClick = (event: MouseEvent) => {
      // Sürüklemenin sonundaki bırakma tıklama değildir: seçim değişmez.
      if (drag.current.moved) {
        drag.current.moved = false;
        return;
      }
      handlers.current.onPickFacility(pickAt(toNdc(event, new THREE.Vector2())));
    };
    // Tekerlekle yakınlaşma yalnızca sayfa en üstteyken. Kullanılan hareket sayfayı kaydırmaz: tarayıcıya
    // preventDefault, Lenis'e kendi okuduğu `lenisStopPropagation` işareti (Lenis 1.3, defaultPrevented'a bakmaz).
    // Aşağı hareket imlecin altındaki noktaya yakınlaştırır, yukarı hareket merkeze doğru uzaklaştırır. En yakın noktada
    // aşağı hareket kullanılmaz, sayfa kaymaya devam eder.
    const onWheel = (event: WheelEvent & { lenisStopPropagation?: boolean }) => {
      if (window.scrollY > 1) return;
      const scale = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? 400 : 1;
      if (!director.zoomBy(event.deltaY * scale, toNdc(event, new THREE.Vector2()))) return;
      event.preventDefault();
      event.lenisStopPropagation = true;
    };
    element.addEventListener('pointerdown', onDown);
    element.addEventListener('pointerup', onUp);
    element.addEventListener('pointercancel', onUp);
    element.addEventListener('pointermove', onMove, { passive: true });
    element.addEventListener('pointerleave', onLeave);
    element.addEventListener('click', onClick);
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointerup', onUp);
      element.removeEventListener('pointercancel', onUp);
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerleave', onLeave);
      element.removeEventListener('click', onClick);
      touchMap.clear();
      pinchState.active = false;
      setHovered(null);
    };
  }, [gl, pickAt, setHovered, director]);

  useEffect(() => {
    if (reducedMotion) return;
    // Parallax yalnızca farede: dokunmada parmak konumu sürükleme ve kaydırmayla karışırdı.
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      director.setPointer((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [director, reducedMotion]);

  const frames = useRef(0);
  const labelPoint = useMemo(() => new THREE.Vector3(), []);
  // Öncelik verilmez: çizimi R3F yapar, burada yalnızca kamera ve sahne güncellenir.
  useFrame((_, delta) => {
    const atmosphere = atmosphereRef.current;
    if (!atmosphere) return;
    director.update(delta);
    loop.setFullRate(director.isMoving);
    atmosphere.focusShadows(director.target, director.distance);
    city.update(reducedMotion ? 0 : delta, director.distance);
    highlight.update(Math.min(delta, 0.1), reducedMotion);
    // Tesis adı: ışık perdesinin tepe noktası ekrana izdüşürülür, öğe oraya taşınır (yalnızca transform).
    const label = labelRef.current;
    if (label && labelFacility) {
      const rect = FACILITY_RECTS[labelFacility];
      labelPoint.set((rect.x0 + rect.x1) / 2, curtainHeight(rect), (rect.z0 + rect.z1) / 2).project(camera);
      const x = THREE.MathUtils.clamp((labelPoint.x * 0.5 + 0.5) * size.width, 72, size.width - 72);
      const y = Math.max((0.5 - labelPoint.y * 0.5) * size.height, 96);
      label.style.setProperty('--x', `${x.toFixed(1)}px`);
      label.style.setProperty('--y', `${y.toFixed(1)}px`);
    }
    // Kamera süzülürken fare dursa da altındaki tesis değişebilir: fare veya kamera kıpırdadığı her karede yeniden bakılır
    // (11 tesis, birkaç kutu). Sürüklerken tesis vurgulanmaz, etiket çıkmaz.
    const cameraMoved = !lastPickCamera.current.equals(camera.matrixWorld);
    if (pointer.current.inside && pointer.current.mouse && !drag.current.moved && (pointer.current.moved || cameraMoved)) {
      pointer.current.moved = false;
      lastPickCamera.current.copy(camera.matrixWorld);
      setHovered(pickAt(pointer.current.ndc));
    }
    // Kare aralığına göre çözünürlük (cityResolution.ts). Seviye nadiren değişir, değişince tuval yeniden boyutlanır.
    const level = governor.frame(performance.now(), delta * 1000);
    if (level !== null) {
      if (import.meta.env.DEV && CITY_DEBUG.perfProbe) console.info(`[perf] çözünürlük x${RESOLUTION_SCALES[level]}`);
      handlers.current.onResolutionLevel(level);
    }
    // İlk gerçek kareler ekrandayken poster solar.
    if (++frames.current === 3) onReady();
  });

  return (
    <>
      <primitive object={gltf.scene} />
      <primitive object={highlight.object} />
      {quality !== 'low' && CITY_DEBUG.postFx && <PostFx quality={quality} />}
      {/* DEV koşulu doğrudan burada: derleyici production'da ölçüm kodunu paketten çıkarır. */}
      {import.meta.env.DEV && CITY_DEBUG.perfProbe && <CityPerfProbe />}
    </>
  );
}

interface CityCanvasProps extends Omit<CitySceneProps, 'onResolutionLevel' | 'loop'> {
  /** Sekme veya bölüm görünmüyorsa çizim durur. */
  active: boolean;
  ready: boolean;
  className: string;
  /** Çözünürlük (piksel oranı) üst sınırı. */
  maxDpr: number;
}

export default function CityCanvas({
  active,
  ready,
  className,
  maxDpr,
  quality,
  reducedMotion,
  onReady,
  facilities,
  focus,
  frameInset,
  labelFacility,
  labelRef,
  onHoverFacility,
  onPickFacility,
}: CityCanvasProps) {
  // Çözünürlük üst sınırı, ekran kartı yetişemezse RESOLUTION_SCALES ile küçülür (cityResolution.ts).
  const [resolutionLevel, setResolutionLevel] = useState(0);
  const loop = useMemo(() => new LoopState(), []);
  const dprCap = (CITY_DEBUG.highDpr ? Math.max(maxDpr, 1.25) : maxDpr) * RESOLUTION_SCALES[resolutionLevel];
  return (
    <Canvas
      className={className}
      data-ready={ready}
      // Çizimi FrameScheduler başlatır (yüksek yenileme hızında boşta 60 kare), görünmüyorsa döngü hiç çalışmaz.
      frameloop="never"
      // Retina'da 1.75 piksel sayısını 2.6 katına çıkarıp kare süresini 30 ms üstüne taşıyordu. 1.25'te de imleç diğer
      // sayfalardaki kadar akıcı değildi, MSAA ile 1 (kullanıcı kararı). Telefonda daha yüksek, bkz. CityHero getMaxDpr.
      // Ekran kartı yetişemezse üst sınır %90'a iner (alt sınır da onunla birlikte, yoksa 1'in altına inilemezdi).
      dpr={[Math.min(1, dprCap), dprCap]}
      // Telefonda (medium) yumuşak gölge yerine tek örneklemeli PCF: piksel başına örnek sayısı birkaç kat azalır.
      shadows={quality === 'high' ? 'soft' : quality === 'medium' ? 'percentage' : false}
      gl={{
        // Telefonda yalnızca zayıf cihazlarda (low) MSAA kapalı: tile tabanlı mobil GPU'larda MSAA ucuzdur ve bulanıklık
        // hissini veren kenarları düzeltir.
        antialias: quality !== 'low',
        // Opak tuval: arka planı scene.background tamamen doldurur, tarayıcı her karede sayfayla saydamlık karışımı yapmaz.
        alpha: false,
        powerPreference: 'high-performance',
        // Neutral: ACES beyaz cepheleri kremrengine kaydırıp patlatıyordu, Neutral beyazı beyaz bırakır.
        toneMapping: THREE.NeutralToneMapping,
        outputColorSpace: THREE.SRGBColorSpace,
      }}
      camera={{ fov: CITY_CONFIG.hero.fov, near: 5, far: 20000, position: HERO_POSITION }}
      aria-hidden="true"
    >
      <FrameScheduler active={active} loop={loop} />
      <Suspense fallback={null}>
        <CityScene
          quality={quality}
          reducedMotion={reducedMotion}
          onReady={onReady}
          facilities={facilities}
          focus={focus}
          frameInset={frameInset}
          labelFacility={labelFacility}
          labelRef={labelRef}
          onHoverFacility={onHoverFacility}
          onPickFacility={onPickFacility}
          onResolutionLevel={setResolutionLevel}
          loop={loop}
        />
      </Suspense>
    </Canvas>
  );
}
