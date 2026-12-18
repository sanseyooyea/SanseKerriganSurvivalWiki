import { getDb } from '~/server/utils/db'
import { requireUser } from '~/server/utils/auth'
import { addReply, replyPostLimit } from '~/server/utils/feedback'

// 在反馈下回复。已关闭（已完成/不采纳/重复）的反馈只有管理员和提交人还能回复。
export default defineEventHandler(async (event) => {
  const user = requireUser(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 400, message: '参数错误' })
  const db = getDb()
  const row = db.prepare('SELECT user_id, status FROM feedback WHERE id = ?').get(id) as any
  if (!row) throw createError({ statusCode: 404, message: '反馈不存在' })

  const body = await readBody(event)
  const content = String(body?.content || '').trim()
  if (!content) throw createError({ statusCode: 400, message: '回复内容不能为空' })
  if (content.length > 2000) throw createError({ statusCode: 400, message: '回复过长（最多2000字）' })

  const closed = ['done', 'rejected', 'duplicate'].includes(row.status)
  if (closed && user.role !== 'admin' && row.user_id !== user.id) {
    throw createError({ statusCode: 403, message: '该反馈已关闭，仅提交人可继续补充' })
  }
  if (user.role !== 'admin' && !replyPostLimit(user.id, 6, true)) {
    throw createError({ statusCode: 429, message: '回复太频繁，请稍后再试' })
  }
  const rid = addReply(id, user.id, 'comment', content)
  return { success: true, id: rid }
})
