/**
 * Geliştirme sunucusunda dış servislere (Upstash, R2) ulaşılamaması: Wi-Fi kesintisi veya yavaşlığında konsolu uzun
 * stack trace'lerle doldurmamak için bu hatalar tek satırlık, seyreltilmiş uyarıya dönüşür. Yalnızca ağ hataları
 * (zaman aşımı, bağlantı kurulamaması) kapsanır; yanlış token, 4xx/5xx yanıt veya bozuk veri olduğu gibi raporlanır.
 * Yayında (Vercel) bu yardımcı devreye girmez.
 */

/** `server/vite-api.ts` geliştirme sunucusu açılırken ayarlar. */
export const DEV_API_FLAG = 'ERGU_API_DEV';

const WARN_INTERVAL_MS = 30_000;
const lastWarnedAt = new Map<string, number>();

export function isDevServer(): boolean {
  return process.env[DEV_API_FLAG] === '1';
}

function errorCode(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || !('code' in value)) return undefined;
  return typeof value.code === 'string' ? value.code : undefined;
}

/** `AbortSignal.timeout`, `fetch failed` (undici) ve altındaki bağlantı hataları. */
export function isNetworkError(cause: unknown): boolean {
  if (!(cause instanceof Error)) return false;
  if (cause.name === 'TimeoutError' || cause.name === 'AbortError') return true;
  if (cause instanceof TypeError && cause.message === 'fetch failed') return true;
  const code = errorCode(cause) ?? errorCode(cause.cause);
  return code !== undefined && (code.startsWith('UND_ERR_') || ['ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'EAI_AGAIN'].includes(code));
}

/**
 * Geliştirme sunucusunda ağ hatasıysa kısa uyarı yazar (aynı kaynak için 30 sn'de bir) ve `true` döner;
 * çağıran hatayı yutar. Diğer durumlarda `false`: çağıran hatayı her zamanki gibi ele alır.
 */
export function handleDevNetworkError(source: string, cause: unknown): boolean {
  if (!isDevServer() || !isNetworkError(cause)) return false;
  const now = Date.now();
  if (now - (lastWarnedAt.get(source) ?? 0) >= WARN_INTERVAL_MS) {
    lastWarnedAt.set(source, now);
    const reason = cause instanceof Error && cause.name === 'TimeoutError' ? 'zaman aşımı' : 'bağlantı kurulamadı';
    console.warn(`[dev] ${source}: servise ulaşılamadı (${reason}). Ağ bağlantısını kontrol edin.`);
  }
  return true;
}
