import { apiError as error, isSameOrigin, json, methodNotAllowed, readJsonBody } from '../http.js';
import { AdminConfigError, readAdminConfig, type AdminConfig } from './config.js';
import { COLLECTIONS } from '../imageCollection.js';
import { handleAdminProductFacilities, PRODUCT_FACILITIES_NAME } from '../productFacilities.js';
import { handleAdminStats } from '../stats/report.js';
import { TEXT_COLLECTIONS } from '../textCollection.js';
import { handleAdminCollection } from './collection.js';
import { handleAdminTextCollection } from './textCollection.js';
import { verifyPassword } from './password.js';
import {
  clearedSessionCookie,
  createSessionToken,
  getCookie,
  readSessionToken,
  SESSION_COOKIE,
  sessionCookie,
  type Session,
} from './session.js';

/**
 * Yönetim paneli API'si. Tüm `/api/admin/*` istekleri buraya gelir, yol adına göre yönlendirilir.
 *
 * - `POST /api/admin/login`   { email, password } → oturum çerezi
 * - `POST /api/admin/logout`  → çerez silinir
 * - `GET  /api/admin/session` → oturum açıksa kullanıcı, değilse 401
 * - `/api/admin/gallery/*`, `/api/admin/certificates/*`, `/api/admin/projects/*` → görsel koleksiyonları
 *   (`collection.ts`), oturum gerekir
 * - `/api/admin/references/*` → görselsiz koleksiyonlar (`textCollection.ts`), oturum gerekir
 * - `GET  /api/admin/stats` → site istatistikleri (`stats/report.ts`), oturum gerekir
 * - `GET|PUT /api/admin/product-facilities` → ürün ve lokasyon ilişkisi (`productFacilities.ts`), oturum gerekir
 */
const BASE_PATH = '/api/admin';
// Hatalı girişte yanıt geciktirilir: deneme yanılma yavaşlar, doğru ve yanlış e-posta aynı sürede döner.
const FAILED_LOGIN_DELAY_MS = 600;
const MAX_FIELD_LENGTH = 256;
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function currentSession(request: Request, config: AdminConfig): Session | null {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const session = readSessionToken(token, config.sessionSecret);
  // Ortamdaki e-posta değişirse eski oturumlar geçersiz olur.
  return session && session.email === config.email ? session : null;
}

async function readCredentials(request: Request): Promise<{ email: string; password: string } | null> {
  const body = await readJsonBody(request);
  if (typeof body !== 'object' || body === null) return null;
  const { email, password } = body as Record<string, unknown>;
  if (typeof email !== 'string' || typeof password !== 'string') return null;
  if (email.length > MAX_FIELD_LENGTH || password.length > MAX_FIELD_LENGTH) return null;
  return { email: email.trim().toLowerCase(), password };
}

async function login(request: Request, config: AdminConfig): Promise<Response> {
  const credentials = await readCredentials(request);
  if (!credentials) return error('invalid_request', 400);

  // Şifre her durumda doğrulanır: e-postanın doğru olup olmadığı yanıt süresinden anlaşılmasın.
  const isPasswordValid = await verifyPassword(credentials.password, config.passwordHash);
  if (!isPasswordValid || credentials.email !== config.email) {
    await wait(FAILED_LOGIN_DELAY_MS);
    return error('invalid_credentials', 401);
  }

  const token = createSessionToken(config.email, config.sessionSecret);
  return json({ user: { email: config.email } }, 200, {
    'Set-Cookie': sessionCookie(request, token),
  });
}

export async function handleAdminRequest(request: Request): Promise<Response> {
  const route = new URL(request.url).pathname.replace(/\/+$/, '');
  const method = request.method.toUpperCase();

  let config: AdminConfig;
  try {
    config = readAdminConfig();
  } catch (cause) {
    if (cause instanceof AdminConfigError) return error('not_configured', 500);
    throw cause;
  }

  // Çerez `SameSite=Strict` olsa da, durum değiştiren isteklerde başka siteden gelen istekler ayrıca reddedilir.
  if (UNSAFE_METHODS.has(method) && !isSameOrigin(request)) return error('forbidden', 403);

  const isUnder = ({ name }: { name: string }) => {
    const path = `${BASE_PATH}/${name}`;
    return route === path || route.startsWith(`${path}/`);
  };
  const subPath = (name: string) => route.slice(`${BASE_PATH}/${name}`.length);

  const collection = COLLECTIONS.find(isUnder);
  if (collection) {
    if (!currentSession(request, config)) return error('unauthorized', 401);
    return handleAdminCollection(request, collection, method, subPath(collection.name));
  }

  const textCollection = TEXT_COLLECTIONS.find(isUnder);
  if (textCollection) {
    if (!currentSession(request, config)) return error('unauthorized', 401);
    return handleAdminTextCollection(request, textCollection, method, subPath(textCollection.name));
  }

  if (route === `${BASE_PATH}/${PRODUCT_FACILITIES_NAME}`) {
    if (!currentSession(request, config)) return error('unauthorized', 401);
    return handleAdminProductFacilities(request, method);
  }

  if (route === `${BASE_PATH}/stats`) {
    if (!currentSession(request, config)) return error('unauthorized', 401);
    return handleAdminStats(request, method);
  }

  switch (route) {
    case `${BASE_PATH}/login`:
      return method === 'POST' ? login(request, config) : methodNotAllowed(['POST']);

    case `${BASE_PATH}/logout`:
      if (method !== 'POST') return methodNotAllowed(['POST']);
      return json({ ok: true }, 200, {
        'Set-Cookie': clearedSessionCookie(request),
      });

    case `${BASE_PATH}/session`: {
      if (method !== 'GET') return methodNotAllowed(['GET']);
      const session = currentSession(request, config);
      return session ? json({ user: { email: session.email } }) : error('unauthorized', 401);
    }

    default:
      return error('not_found', 404);
  }
}
