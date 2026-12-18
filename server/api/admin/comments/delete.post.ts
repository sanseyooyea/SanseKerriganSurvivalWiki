import { getDb } from '~/server/utils/db'
import { requireRole } from '~/server/utils/auth'
import { audit } from '~/server/utils/audit'

// 批量删除评论：body.ids = number[]（单条也走这里）
export default defineEventHandler(async (event) => {
  const admin = requireRole(event, ['admin'])
  const body = await readBody(event)
  const ids = Array.isArray(body?.ids) ? body.ids.filter((x: any) => Number.isInteger(x) && x > 0).slice(0, 200) : []
  if (!ids.length) throw createError({ statusCode: 400, message: '未选择评论' })
  const db = getDb()
  const ph = ids.map(() => '?').join(',')
  const rows = db.prepare(`
    SELECT c.id, c.page_slug, substr(c.content, 1, 200) AS content, u.username
    FROM comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.id IN (${ph})
  `).all(...ids) as any[]
  db.prepare(`DELETE FROM comments WHERE id IN (${ph})`).run(...ids)
  // 每条单独记，删掉的原文留在日志里，误删时能找回
  for (const r of rows) audit(admin.id, 'comment.delete', 'comment', r.id, { slug: r.page_slug, username: r.username, content: r.content })
  return { success: true, deleted: rows.length }
})
