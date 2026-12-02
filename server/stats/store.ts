/**
 * Sayaçlar Upstash Redis'te durur, REST API ile çağrılır. Her günün tek bir hash'i vardır:
 * `<önek>stats:day:<YYYY-MM-DD>`, alanlar `view:tr:home`, `contact:phone`, `risk:total` gibi.
 *
 * Ortam değişkenleri: `UPSTASH_REDIS_REST_URL` ve `UPSTASH_REDIS_REST_TOKEN` (Vercel Marketplace kurulumunun
 * verdiği `KV_REST_API_URL` / `KV_REST_API_TOKEN` de olur). `STATS_PREFIX` yerelde `dev`, yayında boştur.
 */
export type StatsConfig = { url: string; token: string; prefix: string };

const TIMEOUT_MS = 2500;
/** Panelin en uzun döneminden (90 gün) uzun tutulur; daha eski günler kendiliğinden silinir. */
const RETENTION_SECONDS = 400 * 24 * 60 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;
// `en-CA` tarihi `YYYY-MM-DD` biçiminde yazar.
const DATE_FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' });

/** Ayarlar eksikse `null`: site sayaçsız da çalışır. */
export function readStatsConfig(): StatsConfig | null {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL)?.trim().replace(/\/+$/, '');
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN)?.trim();
  if (!url || !token) return null;
  const prefix = process.env.STATS_PREFIX?.trim().replace(/:+$/, '');
  return { url, token, prefix: prefix ? `${prefix}:` : '' };
}

async function pipeline(config: StatsConfig, commands: (string | number)[][]): Promise<unknown[]> {
  const response = await fetch(`${config.url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Redis isteği başarısız (${response.status}).`);
  const results = (await response.json()) as { result?: unknown; error?: string }[];
  return results.map(({ result, error }) => {
    if (error) throw new Error(`Redis komutu başarısız: ${error}`);
    return result;
  });
}

const dayKey = (config: StatsConfig, date: string) => `${config.prefix}stats:day:${date}`;

/** Bugünün sayaçlarından verilen alanları birer artırır. */
export async function increment(config: StatsConfig, fields: string[]): Promise<void> {
  const key = dayKey(config, DATE_FORMAT.format(new Date()));
  await pipeline(config, [
    ...fields.map((field) => ['HINCRBY', key, field, 1]),
    ['EXPIRE', key, RETENTION_SECONDS],
  ]);
}

export type DayCounters = { date: string; counters: [field: string, count: number][] };

/** Bugün dahil son `range` günün sayaçları, eskiden yeniye. */
export async function readDays(config: StatsConfig, range: number): Promise<DayCounters[]> {
  // Türkiye'de yaz saati uygulanmadığı için 24 saatlik adımlar gün atlamaz.
  const now = Date.now();
  const dates = Array.from({ length: range }, (_, index) =>
    DATE_FORMAT.format(new Date(now - (range - 1 - index) * DAY_MS)),
  );
  const results = await pipeline(
    config,
    dates.map((date) => ['HGETALL', dayKey(config, date)]),
  );
  return dates.map((date, index) => {
    // HGETALL yanıtı düz listedir: [alan, değer, alan, değer, …]
    const flat = (results[index] ?? []) as string[];
    const counters: DayCounters['counters'] = [];
    for (let i = 0; i + 1 < flat.length; i += 2) counters.push([flat[i], Number(flat[i + 1]) || 0]);
    return { date, counters };
  });
}
