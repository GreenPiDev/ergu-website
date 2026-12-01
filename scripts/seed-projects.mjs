// Eski sitedeki projeleri ve referansları R2'ye tek seferlik aktarır (`scripts/seed-data/projects-and-references.json`).
// Sonrasında projeler ve referanslar yönetim panelinden (`/admin-panel/projects`, `/admin-panel/references`) yönetilir.
//
//   node scripts/seed-projects.mjs           → deneme: görselleri indirir ve dönüştürür, hiçbir şey yazmaz
//   node scripts/seed-projects.mjs --write   → görselleri ve listeleri R2'ye yazar
//
// Kayıt biçimi panelin oluşturduğuyla aynıdır (`server/imageCollection.ts`, `server/textCollection.ts`). Depoda zaten
// proje veya referans listesi varsa hiçbir şey yazmadan durur: aktarım iki kez çalışıp kopya kayıt üretmez.
// R2 ayarları `.env.local` dosyasından okunur. Gerekenler (sistem aracı, npm bağımlılığı değildir): libwebp (`cwebp`).
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AwsClient } from 'aws4fetch';

const ROOT = join(import.meta.dirname, '..');
const DATA_FILE = join(import.meta.dirname, 'seed-data', 'projects-and-references.json');
const shouldWrite = process.argv.includes('--write');

// Panelin proje koleksiyonuyla aynı boyutlar (`src/components/admin/collection/collectionAdminApi.ts`).
const FULL_MAX_EDGE = 2000;
const THUMB_MAX_EDGE = 720;
const FULL_QUALITY = '86';
const THUMB_QUALITY = '80';
const IMAGE_CACHE_CONTROL = 'public, max-age=31536000, immutable';

/** JPEG dosyasının ölçüleri (SOF işaretinden). */
function jpegSize(buffer) {
  let offset = 2;
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) throw new Error('Geçersiz JPEG');
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    // SOF0–SOF15 (DHT, JPG ve DAC hariç).
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  throw new Error('JPEG ölçüleri bulunamadı');
}

/** Uzun kenarı `maxEdge`'i aşmayacak ölçü. */
function fit({ width, height }, maxEdge) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function toWebp(source, target, size, quality) {
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    quality,
    '-m',
    '6',
    '-resize',
    String(size.width),
    String(size.height),
    source,
    '-o',
    target,
  ]);
}

function createStorage() {
  const envFile = join(ROOT, '.env.local');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    throw new Error('R2 ortam değişkenleri eksik (.env.local).');
  }
  const client = new AwsClient({
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
    service: 's3',
    region: 'auto',
  });
  const endpoint = `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}`;
  const url = (key) => `${endpoint}/${key.split('/').map(encodeURIComponent).join('/')}`;

  async function expectOk(response, action) {
    if (!response.ok) throw new Error(`R2 ${action} başarısız (${response.status}): ${await response.text()}`);
  }

  return {
    async exists(key) {
      const response = await client.fetch(url(key), { method: 'HEAD' });
      if (response.status === 404) return false;
      await expectOk(response, `HEAD ${key}`);
      return true;
    },
    async putFile(key, body, contentType) {
      const response = await client.fetch(url(key), {
        method: 'PUT',
        headers: { 'Content-Type': contentType, 'Cache-Control': IMAGE_CACHE_CONTROL },
        body,
      });
      await expectOk(response, `PUT ${key}`);
    },
    /** Yalnızca dosya yoksa yazar (`If-None-Match: *`). */
    async putNewJson(key, data) {
      const response = await client.fetch(url(key), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-cache',
          'If-None-Match': '*',
        },
        body: JSON.stringify(data),
      });
      if (response.status === 412) throw new Error(`${key} bu arada oluşturulmuş, aktarım durduruldu.`);
      await expectOk(response, `PUT ${key}`);
    },
  };
}

async function main() {
  const data = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
  const storage = shouldWrite ? createStorage() : null;

  if (storage) {
    for (const key of ['projects/index.json', 'references/index.json']) {
      if (await storage.exists(key)) {
        throw new Error(`${key} zaten var. Aktarım yalnızca boş depoya yapılır; mevcut kayıtlar panelden yönetilir.`);
      }
    }
  }

  const work = mkdtempSync(join(tmpdir(), 'ergu-seed-'));
  const now = new Date().toISOString();
  try {
    const projects = [];
    for (const [index, project] of data.projects.entries()) {
      const response = await fetch(project.image);
      if (!response.ok) throw new Error(`${project.image} indirilemedi (${response.status})`);
      const source = join(work, `${index}.jpg`);
      const buffer = Buffer.from(await response.arrayBuffer());
      writeFileSync(source, buffer);

      const original = jpegSize(buffer);
      const fullSize = fit(original, FULL_MAX_EDGE);
      const fullPath = join(work, `${index}-full.webp`);
      const thumbPath = join(work, `${index}-thumb.webp`);
      toWebp(source, fullPath, fullSize, FULL_QUALITY);
      toWebp(source, thumbPath, fit(original, THUMB_MAX_EDGE), THUMB_QUALITY);

      const id = randomUUID();
      const item = {
        id,
        contentType: 'image/webp',
        width: fullSize.width,
        height: fullSize.height,
        size: statSync(fullPath).size,
        title: project.title,
        description: project.description,
        country: project.country,
        createdAt: now,
        updatedAt: now,
      };

      if (storage) {
        const folder = `projects/images/${id}`;
        await storage.putFile(`${folder}/full.webp`, readFileSync(fullPath), 'image/webp');
        await storage.putFile(`${folder}/thumb.webp`, readFileSync(thumbPath), 'image/webp');
      }
      projects.push(item);
      console.log(
        `${String(index + 1).padStart(2, '0')}  ${project.country.tr} · ${project.title.tr}  ` +
          `${item.width}×${item.height}, ${Math.round(item.size / 1024)} KB`,
      );
    }

    const references = data.references.map((reference) => ({
      id: randomUUID(),
      title: reference.title,
      description: reference.description,
      country: reference.country,
      createdAt: now,
      updatedAt: now,
    }));

    if (!storage) {
      console.log(`\nDeneme: ${projects.length} proje ve ${references.length} referans hazır, hiçbir şey yazılmadı.`);
      console.log('Yazmak için: node scripts/seed-projects.mjs --write');
      return;
    }

    await storage.putNewJson('projects/index.json', { version: 1, items: projects });
    await storage.putNewJson('references/index.json', { version: 1, items: references });
    console.log(`\n${projects.length} proje ve ${references.length} referans R2'ye yazıldı.`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
