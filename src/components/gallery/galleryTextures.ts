import * as THREE from 'three';
import { wrapIndex } from './carouselController';
import type { GalleryImage } from './galleryApi';

interface Entry {
  texture: THREE.Texture | null;
  /** loading: iniyor; decoded: çözüldü, GPU'ya yüklenmeyi bekliyor; ready: çizilebilir. */
  status: 'loading' | 'decoded' | 'ready' | 'error';
}

export type TextureSize = 'thumb' | 'full';

// Bellekte tutulan en fazla doku. Fazlası, öndeki fotoğrafa en uzak olandan başlayarak silinir.
// Küçük görsel sınırı silindirdeki panel sayısından büyük olmalıdır.
const MAX_TEXTURES: Record<TextureSize, number> = { thumb: 64, full: 16 };
// Aynı anda inen büyük görsel sayısı: hepsi birden istenirse öndeki fotoğraf bant genişliğini diğerleriyle paylaşır.
const MAX_FULL_DOWNLOADS = 2;
// ImageBitmap varsa fotoğraf ana iş parçacığının dışında çözülür; yoksa (eski tarayıcı) <img> ile yüklenir.
const supportsImageBitmap = typeof createImageBitmap !== 'undefined';

/**
 * Fotoğraf dokularını ihtiyaç oldukça yükler, uzaklaşanları bellekten atar.
 * Her fotoğrafın iki boyu vardır: küçük görsel hızlı iner ve paneli hemen doldurur, büyük görsel gelince yerini alır.
 * Silindir hızla dönerken birden çok fotoğraf aynı anda iner. Hepsi aynı karede GPU'ya yüklenirse kare atlar, bu yüzden
 * her karede en fazla bir doku yüklenir (`uploadNext`) ve doku ancak yüklendikten sonra çizime girer.
 */
export class GalleryTextures {
  private readonly entries: Record<TextureSize, Map<number, Entry>> = { thumb: new Map(), full: new Map() };
  private readonly bitmapLoader = supportsImageBitmap
    ? new THREE.ImageBitmapLoader().setCrossOrigin('anonymous')
    : null;
  private readonly imageLoader = new THREE.TextureLoader().setCrossOrigin('anonymous');
  private disposed = false;
  private readonly images: readonly GalleryImage[];
  private readonly anisotropy: number;

  /**
   * ImageBitmap dokuları GPU'ya çevrilmeden yüklenir (flipY etkisizdir); shader'da dikeyde çevrilmeleri gerekir.
   * Çevirme çözme sırasında yapılmaz, çünkü her tarayıcı `imageOrientation: 'flipY'` seçeneğini desteklemez.
   */
  readonly flipY = supportsImageBitmap;

  constructor(images: readonly GalleryImage[], anisotropy: number) {
    this.images = images;
    this.anisotropy = anisotropy;
  }

  /** Fotoğrafın çizilebilir en iyi dokusu: büyüğü hazırsa o, değilse küçüğü. */
  get(index: number): THREE.Texture | null {
    return this.ready('full', index) ?? this.ready('thumb', index);
  }

  /** Yüklendiyse veya yüklenemediyse true: bekleyecek bir şey kalmamıştır. */
  isSettled(size: TextureSize, index: number): boolean {
    const status = this.entries[size].get(index)?.status;
    return status === 'ready' || status === 'error';
  }

  /** Büyük görsellerde indirme sınırı doluysa istek yapılmaz, çağıran sonraki karede yeniden dener. */
  request(size: TextureSize, index: number) {
    const entries = this.entries[size];
    if (entries.has(index)) return;
    if (size === 'full' && this.loadingCount('full') >= MAX_FULL_DOWNLOADS) return;
    const entry: Entry = { texture: null, status: 'loading' };
    entries.set(index, entry);
    const image = this.images[index];
    const url = size === 'full' ? image.url : image.thumbUrl;
    const onError = () => {
      entry.status = 'error';
    };

    if (this.bitmapLoader) {
      this.bitmapLoader.load(
        url,
        (bitmap) => {
          if (this.isStale(size, index, entry)) {
            bitmap.close();
            return;
          }
          this.decoded(entry, new THREE.Texture(bitmap));
        },
        undefined,
        onError,
      );
      return;
    }

    this.imageLoader.load(
      url,
      (texture) => {
        if (this.isStale(size, index, entry)) {
          texture.dispose();
          return;
        }
        this.decoded(entry, texture);
      },
      undefined,
      onError,
    );
  }

  /** Çözülmüş dokulardan birini GPU'ya yükler; öndeki fotoğrafa en yakın olan önce gelir. */
  uploadNext(renderer: THREE.WebGLRenderer, activeIndex: number) {
    let nearest: Entry | null = null;
    let nearestDistance = Infinity;
    // Eşit uzaklıkta küçük görsel önce yüklenir.
    for (const entries of [this.entries.thumb, this.entries.full]) {
      for (const [index, entry] of entries) {
        if (entry.status !== 'decoded') continue;
        const distance = this.distance(index, activeIndex);
        if (distance < nearestDistance) {
          nearest = entry;
          nearestDistance = distance;
        }
      }
    }
    if (!nearest?.texture) return;
    renderer.initTexture(nearest.texture);
    nearest.status = 'ready';
  }

  /**
   * Sınır aşıldıysa öndeki fotoğrafa (dairesel) en uzak dokuları siler. Paneller dokularını almadan önce çağrılır,
   * yoksa silinen doku aynı karede çizilebilir.
   */
  evict(activeIndex: number) {
    for (const size of ['thumb', 'full'] as const) {
      const entries = this.entries[size];
      if (entries.size <= MAX_TEXTURES[size]) continue;
      const farthest = [...entries.keys()].sort(
        (a, b) => this.distance(b, activeIndex) - this.distance(a, activeIndex),
      );
      for (const index of farthest.slice(0, entries.size - MAX_TEXTURES[size])) {
        const entry = entries.get(index);
        if (entry?.texture) release(entry.texture);
        entries.delete(index);
      }
    }
  }

  dispose() {
    this.disposed = true;
    for (const entries of [this.entries.thumb, this.entries.full]) {
      entries.forEach((entry) => {
        if (entry.texture) release(entry.texture);
      });
      entries.clear();
    }
  }

  private ready(size: TextureSize, index: number): THREE.Texture | null {
    const entry = this.entries[size].get(index);
    return entry?.status === 'ready' ? entry.texture : null;
  }

  private loadingCount(size: TextureSize): number {
    let count = 0;
    for (const entry of this.entries[size].values()) if (entry.status === 'loading') count += 1;
    return count;
  }

  private decoded(entry: Entry, texture: THREE.Texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.anisotropy;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    entry.texture = texture;
    entry.status = 'decoded';
  }

  /** Yüklenirken bellekten atıldıysa doku kullanılmaz. */
  private isStale(size: TextureSize, index: number, entry: Entry): boolean {
    return this.disposed || this.entries[size].get(index) !== entry;
  }

  private distance(index: number, activeIndex: number): number {
    const count = this.images.length;
    const diff = wrapIndex(index - activeIndex, count);
    return Math.min(diff, count - diff);
  }
}

/** Dokuyu GPU'dan, ImageBitmap ise çözülmüş görüntüyü de bellekten siler. */
function release(texture: THREE.Texture) {
  texture.dispose();
  const image: unknown = texture.image;
  if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) image.close();
}
