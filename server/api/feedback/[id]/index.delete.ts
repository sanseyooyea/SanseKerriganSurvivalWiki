import { getDb } from '~/server/utils/db'
import { requireUser } from '~/server/utils/auth'
import { audit } from '~/server/utils/audit'

// 删除反馈：管理员可删任意；提交人仅能撤回自己「待处理」的
export default defineEventHandler(async (event) => {
  const user = requireUser(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, message: '参数错误' })
  }

  const db = getDb()
  const row = db.prepare('SELECT user_id, status, title FROM feedback WHERE id = ?').get(id) as { user_id: number; status: string; title: string } | undefined
  if (!row) throw createError({ statusCode: 404, message: '反馈不存在' })

  const isAdmin = user.role === 'admin'
  if (!isAdmin) {
    if (row.user_id !== user.id) throw createError({ statusCode: 403, message: '只能删除自己的反馈' })
    if (row.status !== 'pending') throw createError({ statusCode: 409, message: '管理员已开始处理，不能撤回' })
  }

  db.transaction(() => {
    // 被合并进来的重复项解除指向，避免悬垂
    db.prepare(`UPDATE feedback SET duplicate_of = NULL, status = 'pending' WHERE duplicate_of = ?`).run(id)
    db.prepare('DELETE FROM feedback_votes WHERE feedback_id = ?').run(id)
    db.prepare('DELETE FROM feedback_replies WHERE feedback_id = ?').run(id)
    db.prepare('DELETE FROM feedback WHERE id = ?').run(id)
  })()
  if (isAdmin && row.user_id !== user.id) audit(user.id, 'feedback.delete', 'feedback', id, { title: row.title })

  return { success: true }
})
