// E-katalog sayfa görsellerini üretir. Kataloglar birer sayfa birer görsel olan PDF'lerdir: her sayfanın görseli
// kayıpsız çıkarılır, okuyucu için tam boy ve küçük resim WebP'ye çevrilir, ölçüler manifest dosyasına yazılır.
//
// Kullanım: PDF'leri `public/catalogs/` altına koy, sonra `npm run catalogs:build`.
// Gerekenler (sistem aracı, npm bağımlılığı değildir): poppler (`pdfimages`) ve libwebp (`cwebp`).
// macOS: `brew install poppler webp`.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const PUBLIC_DIR = join(ROOT, 'public', 'catalogs');
const MANIFEST = join(ROOT, 'src', 'content', 'catalogPages.json');

// Kimlik, `src/content/catalogs.ts` içindeki baskı kimliğiyle aynıdır.
const EDITIONS = [
  { id: 'corporate-tr', file: 'ergu-corporate-catalog-tr.pdf' },
  { id: 'corporate-en', file: 'ergu-corporate-catalog-en.pdf' },
  { id: 'ev-charger-tr', file: 'ergu-ev-charger-catalog-tr.pdf' },
];

const FULL_QUALITY = '80';
const THUMB_QUALITY = '72';
// Küçük resmin uzun kenarı: kapak destesindeki alt sayfalar ve okuyucudaki şerit bunu kullanır.
const THUMB_LONG_SIDE = 640;

/** PDF'teki görsellerin listesi: her satırda sayfa numarası, genişlik ve yükseklik. */
function listImages(pdf) {
  const output = execFileSync('pdfimages', ['-list', pdf], {
    encoding: 'utf8',
  });
  return output
    .split('\n')
    .slice(2)
    .filter((line) => line.trim())
    .map((line) => {
      const [page, , , width, height] = line.trim().split(/\s+/);
      return {
        page: Number(page),
        width: Number(width),
        height: Number(height),
      };
    });
}

const manifest = {};

for (const { id, file } of EDITIONS) {
  const pdf = join(PUBLIC_DIR, file);
  const images = listImages(pdf);
  const pageNumbers = images.map((image) => image.page);
  if (new Set(pageNumbers).size !== pageNumbers.length || pageNumbers.some((page, index) => page !== index + 1)) {
    throw new Error(`${file}: her sayfada tam bir görsel bekleniyordu.`);
  }

  const work = mkdtempSync(join(tmpdir(), `catalog-${id}-`));
  const out = join(PUBLIC_DIR, id);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  try {
    // JPEG'ler yeniden sıkıştırılmadan çıkarılır.
    execFileSync('pdfimages', ['-j', pdf, join(work, 'p')]);
    const extracted = readdirSync(work).sort();

    images.forEach((image, index) => {
      const source = join(work, extracted[index]);
      const name = String(index + 1).padStart(2, '0');
      const isPortrait = image.height > image.width;
      const thumbResize = isPortrait ? ['0', String(THUMB_LONG_SIDE)] : [String(THUMB_LONG_SIDE), '0'];

      execFileSync('cwebp', ['-quiet', '-q', FULL_QUALITY, '-m', '6', source, '-o', join(out, `${name}.webp`)]);
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        THUMB_QUALITY,
        '-m',
        '6',
        '-resize',
        ...thumbResize,
        source,
        '-o',
        join(out, `${name}-thumb.webp`),
      ]);
    });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }

  manifest[id] = {
    fileSize: statSync(pdf).size,
    pages: images.map(({ width, height }) => [width, height]),
  };
  console.log(`${id}: ${images.length} sayfa`);
}

writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Manifest yazıldı: ${MANIFEST}`);
