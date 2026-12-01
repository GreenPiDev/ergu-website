import { handleApiRequest } from '../server/api.js';

// Sitenin projeler sayfası için herkese açık liste (`GET /api/projects`) ve görsel dosyaları
// (`GET /api/projects/images/*`, `vercel.json` buraya yönlendirir). Mantık `server/imageCollection.ts` içindedir.
export default {
  fetch(request: Request): Promise<Response> {
    return handleApiRequest(request);
  },
};
