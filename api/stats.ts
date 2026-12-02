import { handleApiRequest } from '../server/api.js';

// Vercel Function giriş noktası (`POST /api/stats`). Asıl mantık `server/stats/` altındadır.
export default {
  fetch(request: Request): Promise<Response> {
    return handleApiRequest(request);
  },
};
