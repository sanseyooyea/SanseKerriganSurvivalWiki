import { getDb } from '~/server/utils/db'
import { verifyToken } from '~/server/utils/auth'

// 反馈详情 + 讨论串（含状态变更时间线）
export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 400, message: '参数错误' })
  const auth = getHeader(event, 'authorization')
  const meId = auth?.startsWith('Bearer ') ? (verifyToken(auth.slice(7))?.userId || 0) : 0

  const db = getDb()
  const item = db.prepare(`
    SELECT f.id, f.category, f.title, f.content, f.status, f.admin_note, f.duplicate_of,
           f.created_at, f.updated_at, f.last_activity_at, f.user_id, u.username, u.role AS user_role,
           (SELECT COUNT(*) FROM feedback_votes v WHERE v.feedback_id = f.id) AS votes,
           EXISTS(SELECT 1 FROM feedback_votes v WHERE v.feedback_id = f.id AND v.user_id = ?) AS voted
    FROM feedback f LEFT JOIN users u ON u.id = f.user_id
    WHERE f.id = ?
  `).get(meId, id) as any
  if (!item) throw createError({ statusCode: 404, message: '反馈不存在' })

  const replies = db.prepare(`
    SELECT r.id, r.kind, r.content, r.meta, r.created_at, r.user_id, u.username, u.role AS user_role
    FROM feedback_replies r LEFT JOIN users u ON u.id = r.user_id
    WHERE r.feedback_id = ? ORDER BY r.created_at, r.id
  `).all(id) as any[]
  for (const r of replies) {
    try { r.meta = r.meta ? JSON.parse(r.meta) : null } catch { r.meta = null }
  }

  // 合并关系：被合并到哪条 / 哪些被合并进来
  const duplicateOf = item.duplicate_of
    ? db.prepare('SELECT id, title, status FROM feedback WHERE id = ?').get(item.duplicate_of)
    : null
  const duplicates = db.prepare('SELECT id, title FROM feedback WHERE duplicate_of = ? ORDER BY id').all(id)

  return { feedback: { ...item, voted: !!item.voted }, replies, duplicateOf, duplicates }
})
