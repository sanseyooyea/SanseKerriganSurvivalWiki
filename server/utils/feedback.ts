import { getDb } from '~/server/utils/db'
import { createRateWindow } from '~/server/utils/body'

export const FB_CATEGORIES = ['feature', 'bug', 'data', 'other'] as const
/** duplicate = 已合并到另一条（duplicate_of 指向保留的那条） */
export const FB_STATUSES = ['pending', 'accepted', 'done', 'rejected', 'duplicate'] as const

// 频率限制（进程内）：发反馈 10 分钟 5 条；回复 1 分钟 6 条
export const feedbackPostLimit = createRateWindow(10 * 60 * 1000)
export const replyPostLimit = createRateWindow(60 * 1000)

/** 往讨论串追加一条记录，并刷新反馈的 last_activity_at */
export function addReply(feedbackId: number, userId: number | null, kind: 'comment' | 'status' | 'merge', content: string, meta?: Record<string, unknown>) {
  const db = getDb()
  const info = db.prepare(
    'INSERT INTO feedback_replies (feedback_id, user_id, kind, content, meta) VALUES (?, ?, ?, ?, ?)',
  ).run(feedbackId, userId, kind, content, meta ? JSON.stringify(meta) : '')
  db.prepare(`UPDATE feedback SET last_activity_at = datetime('now') WHERE id = ?`).run(feedbackId)
  return Number(info.lastInsertRowid)
}

/** 改状态 + 记时间线事件（同值不记） */
export function setFeedbackStatus(feedbackId: number, adminId: number, to: string, extraMeta?: Record<string, unknown>) {
  const db = getDb()
  const row = db.prepare('SELECT status FROM feedback WHERE id = ?').get(feedbackId) as { status: string } | undefined
  if (!row || row.status === to) return false
  db.prepare(`UPDATE feedback SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(to, feedbackId)
  addReply(feedbackId, adminId, 'status', '', { from: row.status, to, ...extraMeta })
  return true
}
