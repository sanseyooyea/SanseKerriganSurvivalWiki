import { getDb } from '~/server/utils/db'
import { requireUser } from '~/server/utils/auth'
import { audit } from '~/server/utils/audit'

// 删除回复：本人或管理员；状态事件不可删
export default defineEventHandler((event) => {
  const user = requireUser(event)
  const id = Number(getRouterParam(event, 'id'))
  const rid = Number(getRouterParam(event, 'rid'))
  if (!Number.isInteger(id) || !Number.isInteger(rid) || id <= 0 || rid <= 0) throw createError({ statusCode: 400, message: '参数错误' })
  const db = getDb()
  const row = db.prepare('SELECT user_id, kind, content FROM feedback_replies WHERE id = ? AND feedback_id = ?').get(rid, id) as any
  if (!row) throw createError({ statusCode: 404, message: '回复不存在' })
  if (row.kind !== 'comment') throw createError({ statusCode: 400, message: '状态记录不可删除' })
  if (user.role !== 'admin' && row.user_id !== user.id) throw createError({ statusCode: 403, message: '只能删除自己的回复' })
  db.prepare('DELETE FROM feedback_replies WHERE id = ?').run(rid)
  if (user.role === 'admin' && row.user_id !== user.id) {
    audit(user.id, 'feedback.reply_delete', 'feedback', id, { reply: rid, content: String(row.content).slice(0, 200) })
  }
  return { success: true }
})
