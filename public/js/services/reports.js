import { sb, ok } from './client.js';
export async function createReport({ reporter, targetType, targetId, reason, description }) {
  ok(await sb.from('reports').insert({
    reporter_user_id: reporter, target_type: targetType, target_id: targetId, reason, description: description || null,
  }));
}
