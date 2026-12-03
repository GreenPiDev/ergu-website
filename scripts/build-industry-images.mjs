// Endüstri sayfalarının görselleri: firmanın eski sitesindeki özgün dosyaları indirir, her birini birkaç genişlikte
// AVIF ve WebP olarak `public/img/industries/<kimlik>/` altına yazar, ölçüleri `src/content/industryImages.json`'a kaydeder.
//
// Kullanım: `npm run industries:images`. İndirilen dosyalar geçici klasörde önbelleğe alınır, tekrar çalıştırınca
// yeniden indirilmez. Gerekenler (sistem aracı, npm bağımlılığı değildir): libwebp (`cwebp`, `dwebp`, `webpinfo`)
// ve libavif (`avifenc`).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const OUT_DIR = join(ROOT, 'public', 'img', 'industries');
const MANIFEST = join(ROOT, 'src', 'content', 'industryImages.json');
const CACHE = join(tmpdir(), 'ergu-industry-sources');
const UPLOADS = 'https://erguenerji.com/wp-content/uploads';

// Kapak tam genişlik bant olduğu için daha geniş üretilir; galeri görseli en çok ekranın yarısını kaplar, büyütülünce
// (Lightbox) en büyük boyut kullanılır. Kaynaktan geniş boyut üretilmez.
const WIDTHS = { cover: [800, 1400, 2200], gallery: [640, 1200, 1800] };
// Bundan dar galeri kaynağı büyük gösterilince bulanık görüneceği için alınmaz (eski sitede 264–518 px'lik birkaç dosya var).
const MIN_GALLERY_WIDTH = 600;
// Görsel kalite ile dosya boyutu dengesi: AVIF aynı görünüşte WebP'nin yaklaşık yarısıdır.
const AVIF_QUALITY = '52';
const WEBP_QUALITY = '72';

/**
 * Kaynaklar. Kapak, eski sitenin `/endustri` kartlarındaki sektöre özgü görseldir (sayfaların kendi ana görselleri
 * bazı sektörlerde tekrar ediyor ve düşük çözünürlüklü). Galeri, sayfaların altındaki fotoğraflardır. Ortak stok görsel
 * (`planning.jpg`) ve tema demo görseli alınmaz.
 */
const SOURCES = {
  solarPlants: {
    cover: '2025/10/e21d439cae_upscayl_2x_realesrgan-x4plus.png',
    gallery: [1, 2, 3, 4, 5, 6].map((n) => `2025/10/ges${n}-1.jpg`),
  },
  biomassPlants: {
    cover: '2025/10/4707e27f05_upscayl_2x_realesrgan-x4plus.png',
    gallery: ['bio1-1.webp', 'bio2-1.png', 'bio3-1.jpeg', 'bio4-1.png', 'bio5-1.png', 'bio6-1.png'].map(
      (name) => `2025/10/${name}`,
    ),
  },
  industrialFacilities: {
    cover: '2025/09/329367ded7_upscayl_2x_realesrgan-x4plus.png',
    gallery: ['end1-1.jpg', 'end2-1.jpg', 'end3-1.jpg', 'end4-1.jpg', 'end5-1.jpg', 'end6-1.webp'].map(
      (name) => `2025/10/${name}`,
    ),
  },
  energyDistribution: {
    cover: '2025/09/picture-power-plant-with-power-lines-background-2048x2048.jpg',
    gallery: ['enerji1.jpg', 'enerji2.webp', 'enerji3.jpg', 'enerji4.jpg', 'enerji5.jpg', 'enerji6.jpg'].map(
      (name) => `2025/10/${name}`,
    ),
  },
  oilGas: {
    cover: '2025/10/0e8b86465c_upscayl_2x_realesrgan-x4plus.png',
    gallery: [
      'petrol1-scaled.jpg',
      'petrol2-scaled.jpg',
      'petrol3.jpg',
      'petrol4.webp',
      'petrol5.jpg',
      'petrol6.jpg',
    ].map((name) => `2025/10/${name}`),
  },
  waterSystems: {
    cover: '2025/09/93-2048x2048.png',
    gallery: ['su1.jpg', 'su2.jpg', 'su3.jpg', 'su4-scaled.jpg', 'su5.jpeg', 'su6.webp'].map(
      (name) => `2025/10/${name}`,
    ),
  },
};

function run(command, args) {
  return execFileSync(command, args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
}

async function download(path) {
  mkdirSync(CACHE, { recursive: true });
  const file = join(CACHE, path.replaceAll('/', '_'));
  if (existsSync(file)) return file;
  const response = await fetch(`${UPLOADS}/${path}`);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  return file;
}

/** cwebp WebP'yi her sürümde okuyamadığı için kaynak WebP önce PNG'ye açılır. */
function toReadable(file) {
  if (extname(file).toLowerCase() !== '.webp') return file;
  const png = `${file}.png`;
  if (!existsSync(png)) run('dwebp', [file, '-o', png]);
  return png;
}

/** Kayıpsız WebP ara dosyasının ölçüleri (`webpinfo` çıktısından). */
function webpSize(file) {
  const out = run('webpinfo', [file]);
  const width = Number(out.match(/Width:\s*(\d+)/)?.[1]);
  const height = Number(out.match(/Height:\s*(\d+)/)?.[1]);
  if (!width || !height) throw new Error(`${file}: ölçü okunamadı`);
  return { width, height };
}

/** Kaynağın genişliği: cwebp ile ölçeklemeden kayıpsız açılıp okunur. */
function sourceSize(file, work) {
  const probe = join(work, 'probe.webp');
  run('cwebp', ['-quiet', '-z', '0', '-lossless', file, '-o', probe]);
  return webpSize(probe);
}

/** Bir görseli verilen genişliklerde AVIF ve WebP olarak yazar; üretilen genişlikleri ve oranı döndürür. */
function encode(file, outBase, widths, work) {
  const readable = toReadable(file);
  const source = sourceSize(readable, work);
  const targets = widths.filter((width) => width < source.width);
  // Kaynak en küçük hedeften de darsa ya da hedeflerin hepsinden genişse, kendi genişliği de eklenir.
  if (targets.length < widths.length) targets.push(source.width);

  for (const width of targets) {
    const webp = `${outBase}-${width}.webp`;
    const avif = `${outBase}-${width}.avif`;
    const resize = width === source.width ? [] : ['-resize', String(width), '0'];
    run('cwebp', ['-quiet', '-q', WEBP_QUALITY, '-m', '6', '-sharp_yuv', '-metadata', 'none', ...resize, readable, '-o', webp]);
    // AVIF için ölçeklenmiş kayıpsız ara görsel PNG'ye açılır, avifenc onu sıkıştırır.
    const lossless = join(work, 'scaled.webp');
    const png = join(work, 'scaled.png');
    run('cwebp', ['-quiet', '-z', '0', '-lossless', ...resize, readable, '-o', lossless]);
    run('dwebp', [lossless, '-o', png]);
    run('avifenc', ['-q', AVIF_QUALITY, '-s', '4', '-y', '420', '--ignore-exif', '--ignore-xmp', png, avif]);
  }

  const height = Math.round((source.height * targets[0]) / source.width);
  return { widths: targets, width: targets[0], height };
}

async function main() {
  const work = join(CACHE, 'work');
  mkdirSync(work, { recursive: true });
  rmSync(OUT_DIR, { recursive: true, force: true });

  const manifest = {};
  let total = 0;
  for (const [id, source] of Object.entries(SOURCES)) {
    const dir = join(OUT_DIR, id);
    mkdirSync(dir, { recursive: true });
    const entry = {};
    entry.cover = encode(await download(source.cover), join(dir, 'cover'), WIDTHS.cover, work);
    entry.gallery = [];
    for (const path of source.gallery) {
      const file = toReadable(await download(path));
      const { width } = sourceSize(file, work);
      if (width < MIN_GALLERY_WIDTH) {
        console.log(`  atlandı (${width} px): ${path}`);
        continue;
      }
      entry.gallery.push(encode(file, join(dir, `gallery-${entry.gallery.length + 1}`), WIDTHS.gallery, work));
    }
    manifest[id] = entry;

    const size = readdirSync(dir).reduce((sum, name) => sum + statSync(join(dir, name)).size, 0);
    total += size;
    console.log(`${id}: ${(size / 1024).toFixed(0)} KB`);
  }

  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Toplam ${(total / 1024 / 1024).toFixed(1)} MB, ölçüler: ${MANIFEST}`);
}

await main();
