import { getDb } from '~/server/utils/db'
import { requireRole } from '~/server/utils/auth'
import { audit } from '~/server/utils/audit'
import { FB_STATUSES, addReply, setFeedbackStatus } from '~/server/utils/feedback'

/**
 * 反馈批量处理：
 * - { action: 'status', ids, status, reply? } 批量改状态，可附一条统一回复
 * - { action: 'merge', ids, target } 把 ids 合并为 target 的重复项（票数并入目标）
 */
export default defineEventHandler(async (event) => {
  const admin = requireRole(event, ['admin'])
  const body = await readBody(event)
  const ids: number[] = Array.isArray(body?.ids)
    ? [...new Set<number>(body.ids.filter((x: any) => Number.isInteger(x) && x > 0))].slice(0, 100)
    : []
  if (!ids.length) throw createError({ statusCode: 400, message: '未选择反馈' })
  const db = getDb()

  if (body.action === 'status') {
    const status = body.status
    if (!(FB_STATUSES as readonly string[]).includes(status) || status === 'duplicate') {
      throw createError({ statusCode: 400, message: '无效的状态' })
    }
    const reply = typeof body.reply === 'string' ? body.reply.trim().slice(0, 2000) : ''
    let changed = 0
    db.transaction(() => {
      for (const id of ids) {
        const exists = db.prepare('SELECT title, status FROM feedback WHERE id = ?').get(id) as any
        if (!exists) continue
        db.prepare('UPDATE feedback SET duplicate_of = NULL WHERE id = ?').run(id)
        if (setFeedbackStatus(id, admin.id, status)) {
          changed++
          audit(admin.id, 'feedback.status', 'feedback', id, { title: exists.title, from: exists.status, to: status, batch: true })
        }
        if (reply) addReply(id, admin.id, 'comment', reply)
      }
    })()
    return { success: true, changed }
  }

  if (body.action === 'merge') {
    const target = Number(body.target)
    if (!Number.isInteger(target) || target <= 0) throw createError({ statusCode: 400, message: '缺少合并目标' })
    const t = db.prepare('SELECT id, title, status FROM feedback WHERE id = ?').get(target) as any
    if (!t) throw createError({ statusCode: 404, message: '合并目标不存在' })
    if (t.status === 'duplicate') throw createError({ statusCode: 400, message: '目标本身是重复项，请选择原始反馈' })
    const sources = ids.filter(id => id !== target)
    if (!sources.length) throw createError({ statusCode: 400, message: '不能把反馈合并到自己' })
    let merged = 0
    db.transaction(() => {
      for (const id of sources) {
        const s = db.prepare('SELECT title, status FROM feedback WHERE id = ?').get(id) as any
        if (!s) continue
        // 票数并入目标（同一用户已投过目标的自动去重）
        db.prepare(`INSERT OR IGNORE INTO feedback_votes (feedback_id, user_id, created_at)
                    SELECT ?, user_id, created_at FROM feedback_votes WHERE feedback_id = ?`).run(target, id)
        // 已经指向 id 的重复项转指 target
        db.prepare('UPDATE feedback SET duplicate_of = ? WHERE duplicate_of = ?').run(target, id)
        db.prepare('UPDATE feedback SET duplicate_of = ? WHERE id = ?').run(target, id)
        setFeedbackStatus(id, admin.id, 'duplicate', { target })
        addReply(target, admin.id, 'merge', '', { source: id, title: s.title })
        audit(admin.id, 'feedback.merge', 'feedback', id, { title: s.title, target, targetTitle: t.title })
        merged++
      }
    })()
    return { success: true, merged }
  }

  throw createError({ statusCode: 400, message: '未知操作' })
})
