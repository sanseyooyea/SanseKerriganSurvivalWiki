import { getDb } from '~/server/utils/db'

/**
 * 记一条管理操作日志。失败不影响主流程（日志是旁路，不能因为它让管理操作回滚）。
 * action 用 `域.动作` 形式，如 user.ban / feedback.status / comment.delete。
 */
export function audit(adminId: number, action: string, targetType: string, targetId: string | number, detail?: Record<string, unknown>) {
  try {
    getDb().prepare(
      'INSERT INTO admin_audit_log (admin_id, action, target_type, target_id, detail) VALUES (?, ?, ?, ?, ?)',
    ).run(adminId, action, targetType, String(targetId), detail ? JSON.stringify(detail).slice(0, 4000) : '')
  } catch (e) {
    console.error('[audit] 写日志失败', e)
  }
}

/** 统一的分页参数解析：page 从 1 开始，size 限制在 [1, max] */
export function pageParams(q: Record<string, any>, def = 30, max = 100) {
  const page = Math.min(10_000, Math.max(1, Math.floor(Number(q.page)) || 1))
  const size = Math.min(max, Math.max(1, Math.floor(Number(q.size)) || def))
  return { page, size, offset: (page - 1) * size }
}

/** LIKE 关键字转义（配合 ESCAPE '\\'） */
export function likeEscape(s: string) {
  return '%' + s.replace(/[\\%_]/g, m => '\\' + m) + '%'
}
