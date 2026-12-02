import type { StatsRange, StatsReport } from '../../../shared/stats';
import { adminRequest } from '../../components/admin/adminApi';

/** `GET /api/admin/stats` (`server/stats/report.ts`). */
export function fetchStats(range: StatsRange): Promise<StatsReport> {
  return adminRequest<StatsReport>(`/stats?days=${range}`);
}
