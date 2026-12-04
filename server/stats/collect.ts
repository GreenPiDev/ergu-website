import { z } from 'zod';
import { CONTACT_CHANNELS, ID_PATTERN, STATS_PAGES, type StatsEvent } from '../../shared/stats.js';
import { handleDevNetworkError } from '../devNetwork.js';
import { apiError, isSameOrigin, methodNotAllowed } from '../http.js';
import { increment, readStatsConfig } from './store.js';

const MAX_BODY_LENGTH = 500;
const BOT_PATTERN = /bot|crawl|spider|slurp|headless|lighthouse|preview|curl|wget|python/i;

const eventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('view'), page: z.enum(STATS_PAGES), locale: z.enum(['tr', 'en']) }),
  z.object({ type: z.literal('contact'), channel: z.enum(CONTACT_CHANNELS) }),
  z.object({ type: z.literal('download'), id: z.string().regex(ID_PATTERN) }),
  z.object({ type: z.literal('catalog'), id: z.string().regex(ID_PATTERN) }),
]);

function fieldOf(event: StatsEvent): string {
  switch (event.type) {
    case 'view':
      return `view:${event.locale}:${event.page}`;
    case 'contact':
      return `contact:${event.channel}`;
    default:
      return `${event.type}:${event.id}`;
  }
}

async function readEvent(request: Request): Promise<StatsEvent | null> {
  const text = await request.text();
  if (text.length > MAX_BODY_LENGTH) return null;
  try {
    return eventSchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

/** `POST /api/stats`: tek bir olayı sayar. Yanıt gövdesizdir; sayaç hatası ziyaretçiyi etkilemez. */
export async function handleStatsCollect(request: Request): Promise<Response> {
  if (request.method !== 'POST') return methodNotAllowed(['POST']);
  // Tarayıcı POST isteklerinde `Origin` gönderir; göndermeyen veya başka siteden gelen istek sayılmaz.
  if (!request.headers.get('origin') || !isSameOrigin(request)) return apiError('forbidden', 403);

  const event = await readEvent(request);
  if (!event) return apiError('invalid_request', 400);

  const config = readStatsConfig();
  if (config && !BOT_PATTERN.test(request.headers.get('user-agent') ?? '')) {
    try {
      await increment(config, [fieldOf(event)]);
    } catch (cause) {
      if (!handleDevNetworkError('İstatistik (Upstash)', cause)) console.error('İstatistik yazılamadı:', cause);
    }
  }
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
