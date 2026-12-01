import { handleApiRequest } from '../server/api.js';

// Sitenin referanslar sayfası için herkese açık liste (`GET /api/references`). Mantık `server/textCollection.ts`
// içindedir.
export default {
  fetch(request: Request): Promise<Response> {
    return handleApiRequest(request);
  },
};
