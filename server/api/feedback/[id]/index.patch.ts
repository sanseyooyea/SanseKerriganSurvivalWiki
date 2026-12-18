import { getDb } from '~/server/utils/db'
import { requireUser } from '~/server/utils/auth'
import { audit } from '~/server/utils/audit'
import { FB_CATEGORIES, FB_STATUSES, setFeedbackStatus } from '~/server/utils/feedback'

/**
 * 更新反馈：
 * - 管理员：status / admin_note（置顶的官方答复）/ category
 * - 提交人：仍为「待处理」时可改 title / content / category
 */
export default defineEventHandler(async (event) => {
  const user = requireUser(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 400, message: '参数错误' })

  const db = getDb()
  const row = db.prepare('SELECT id, user_id, status, title FROM feedback WHERE id = ?').get(id) as any
  if (!row) throw createError({ statusCode: 404, message: '反馈不存在' })

  const isAdmin = user.role === 'admin'
  const isOwner = row.user_id === user.id
  const body = await readBody(event)

  const fields: string[] = []
  const params: any[] = []

  // 提交人编辑
  if (body.title !== undefined || body.content !== undefined) {
    if (!isOwner && !isAdmin) throw createError({ statusCode: 403, message: '只能编辑自己的反馈' })
    if (!isAdmin && row.status !== 'pending') throw createError({ statusCode: 409, message: '管理员已开始处理，不能再编辑' })
    if (body.title !== undefined) {
      const t = String(body.title).trim()
      if (!t) throw createError({ statusCode: 400, message: '标题不能为空' })
      if (t.length > 100) throw createError({ statusCode: 400, message: '标题过长（最多100字）' })
      fields.push('title = ?'); params.push(t)
    }
    if (body.content !== undefined) {
      const c = String(body.content).trim()
      if (c.length > 5000) throw createError({ statusCode: 400, message: '内容过长（最多5000字）' })
      fields.push('content = ?'); params.push(c)
    }
  }
  if (body.category !== undefined) {
    if (!isAdmin && !(isOwner && row.status === 'pending')) throw createError({ statusCode: 403, message: '权限不足' })
    if (!(FB_CATEGORIES as readonly string[]).includes(body.category)) throw createError({ statusCode: 400, message: '无效的分类' })
    fields.push('category = ?'); params.push(body.category)
  }
  if (body.admin_note !== undefined) {
    if (!isAdmin) throw createError({ statusCode: 403, message: '权限不足' })
    fields.push('admin_note = ?'); params.push(String(body.admin_note).slice(0, 2000))
  }

  let statusChanged = false
  if (body.status !== undefined) {
    if (!isAdmin) throw createError({ statusCode: 403, message: '权限不足' })
    // 合并走专门的接口（要指定目标）
    if (!(FB_STATUSES as readonly string[]).includes(body.status) || body.status === 'duplicate') {
      throw createError({ statusCode: 400, message: '无效的状态' })
    }
  }

  if (!fields.length && body.status === undefined) throw createError({ statusCode: 400, message: '无可更新字段' })

  db.transaction(() => {
    if (fields.length) {
      db.prepare(`UPDATE feedback SET ${fields.join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...params, id)
    }
    if (body.status !== undefined) {
      // 从「重复」改回其他状态时解除合并关系
      db.prepare('UPDATE feedback SET duplicate_of = NULL WHERE id = ?').run(id)
      statusChanged = setFeedbackStatus(id, user.id, body.status)
    }
  })()

  if (isAdmin && !isOwner) {
    if (statusChanged) audit(user.id, 'feedback.status', 'feedback', id, { title: row.title, from: row.status, to: body.status })
    if (body.admin_note !== undefined) audit(user.id, 'feedback.note', 'feedback', id, { title: row.title })
    if (body.title !== undefined || body.content !== undefined) audit(user.id, 'feedback.edit', 'feedback', id, { title: row.title })
  }

  return { success: true }
})
